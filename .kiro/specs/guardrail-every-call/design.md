# Design: guardrail on every model call

> **Status: Implemented and synced to codebase (16–17 December 2026).** Core v1 landed in commits `40bba57`, `fc341c3`, and `89f1756` (PR #40 `eb67c81`); WA-10 infrastructure hardening landed in `828828d` and `8f0f9c2` (PR #43); WA-10 API hardening landed in `269df69` and `c16c5a3` (`rereadClauses` `guardContent`, `guardrailService.ts` document `INPUT` pre-scan and `OUTPUT` screening, guardrail cost counting, fail-closed AWS Lambda env). Production was released from `main` at `91bf7c7` (tag `last-working-2026-12-17-v3`).

## Overview

Every AI Converse request in Civic Zero goes through `callForJson` in `apps/api/src/services/bedrockService.ts`, and every Converse payload is built in `buildInput`. Standalone `ApplyGuardrail` checks run through `screenWithGuardrail` in `apps/api/src/services/guardrailService.ts`. The implementation has four parts:

1. **`buildInput` attaches `guardrailConfig` to every Converse request.** This covers every tier, main and backup models, the initial attempt, and every retry (malformed-answer and cache-fallback retries), because all paths call `buildInput`.
2. **Officer text goes in `guardContent` blocks via typed `Prompt` parts.** Callers pass `Prompt` (`string | readonly (string | OfficerText)[]`) so `promptBlocks` places only officer-typed strings in `guardContent` blocks while keeping surrounding app and policy text intact.
3. **Standalone `ApplyGuardrail` screens uploads and free-text tool outputs.** `documentService.ts` pre-scans extracted policy uploads (`source: 'INPUT'`, blocking on `PROMPT_ATTACK`); `issueExplainer.ts` and `reportWriter.ts` screen generated free text (`source: 'OUTPUT'`, blocking on high-confidence content-filter matches).
4. **Template, workflows, and config enforce Guardrail v2 fail-closed.** `infra/template.yaml` requires `AiGuardrailId` (default `dyrceqp95huc`), defaults `AiGuardrailVersion` to `'2'`, grants `bedrock:ApplyGuardrail`, and `requireGuardrail` in `env.ts` blocks Lambda startup if the ID is missing.

What Bedrock Converse guardrails check ([AWS Converse guardrails guide](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-use-converse-api.html)):

| Part of the Converse request | Checked by Converse guardrail? |
| --- | --- |
| Message text with no `guardContent` block | Yes, all text |
| Message text outside `guardContent` when `guardContent` is present | No (managed word filters may still scan it) |
| Text inside a `guardContent` block | Yes |
| System prompt (`system`) | No, unless given its own `guardContent` block |
| Tool definitions (`toolConfig`) | No |
| Tool call arguments (`toolUse.input`, used by all app responses) | No (covered by `guardrailService.ts` `OUTPUT` screening on `issueExplainer` and `reportWriter`) |
| Plain text written outside a tool call | Yes |

## Architecture

```text
feature route or job (features/*)
  → documentService.ts → screenWithGuardrail ('INPUT')    screens uploaded policy text for prompt attacks
  → AI service (services/ai/*.ts, or pdfService.ts)       marks officer-typed segments as { officer: string }
    → callForJson → askWithBackup → askOnce               askOnce checks stopReason 'guardrail_intervened'
      → sendTimed → sendOnce → buildInput                 buildInput calls promptBlocks and adds guardrailConfig
        → Bedrock Converse: guardrail checks input → model → guardrail checks text output
    → issueExplainer / reportWriter → screenWithGuardrail ('OUTPUT')  screens free-text tool outputs
```

**Implemented files by layer:**

| Layer | File | Change |
| --- | --- | --- |
| Config | `apps/api/src/config/env.ts`, `.env.example` | `config.guardrail` block and fail-closed `requireGuardrail` on AWS Lambda (`40bba57`, `89f1756`, `269df69`) |
| Service | `apps/api/src/services/bedrockService.ts` | `OfficerText`, `Prompt`, `promptBlocks`, `guardrailConfig`, `guardrailFindings`, `blockedFilters`, `guardrailRequestCost`, `askOnce` block handling (`40bba57`, `89f1756`, `269df69`) |
| Service | `apps/api/src/services/guardrailService.ts`, `documentService.ts` | Chunked `ApplyGuardrail` screening (`INPUT` prompt-attack pre-scan, `OUTPUT` high-confidence content screening) and spend accounting (`269df69`, `c16c5a3`) |
| AI services | `services/ai/issueExplainer.ts`, `policyReader.ts`, `reportWriter.ts` | `{ officer }` blocks (`answerAboutIssue`, `applyAnswers`, `rereadClauses`) and `OUTPUT` screening (`40bba57`, `269df69`) |
| Shared utils | `apps/api/src/utils/errorParser.ts` | Added `'blocked'` to `ErrorKind` and `ThrownKind` exclusion (`40bba57`) |
| Features | `issueRoutes.ts`, `policyRoutes.ts`, `revisionRoutes.ts` | Added `blocked: 422` in `STATUS_BY_KIND` (`40bba57`) |
| Infra & CI | `infra/template.yaml`, `.github/workflows/deploy.yml`, `deploy-dev.yml` | Fail-closed `AiGuardrailId`, `AiGuardrailVersion=2`, env vars, `bedrock:ApplyGuardrail` IAM (`fc341c3`, `828828d`, `8f0f9c2`) |

## Components and interfaces (synced to code)

### 1. Config: `apps/api/src/config/env.ts`

```ts
export function requireGuardrail(env: NodeJS.ProcessEnv): boolean {
  return Boolean(env.AWS_LAMBDA_RUNTIME_API?.trim())
    || Boolean(env.AWS_EXECUTION_ENV?.trim().startsWith('AWS_Lambda_'))
    || env.CIVIC_REQUIRE_GUARDRAIL?.trim() === 'true';
}
const guardrailId = required('CIVIC_GUARDRAIL_ID', requireGuardrail(process.env));
```

Local `.env.example` keeps `CIVIC_GUARDRAIL_ID` and `CIVIC_GUARDRAIL_VERSION` commented out so local development and offline unit tests stay off by default. On AWS Lambda, `infra/template.yaml` (`828828d`) and `requireGuardrail` (`269df69`) enforce a non-empty ID fail-closed.

### 2. Request types: `OfficerText` and `Prompt` (`bedrockService.ts`)

```ts
export interface OfficerText { officer: string }
export type Prompt = string | readonly (string | OfficerText)[];
```

`JsonRequest<T>.prompt` has type `Prompt`. `promptText(prompt)` joins all string and `{ officer }` segments for `estimateReservedInputTokens`, and `guardrailRequestCost` reserves and records USD 0.0004 (400 microdollars) per 1,000-character text unit alongside model token costs.

### 3. Content block builder: `promptBlocks` and `buildInput` (`bedrockService.ts`)

- `promptBlocks(prompt, purpose)` iterates over `Prompt`:
  - When `config.guardrail.enabled` is false, it concatenates everything into plain `{ text }` blocks.
  - When enabled, consecutive app strings merge into `{ text }` blocks, while each non-blank `{ officer }` part becomes `{ guardContent: { text: { text: part.officer } } }`.
  - If no `guardContent` block was emitted, `promptBlocks` appends `{ guardContent: { text: { text: \`Request: ${purpose}.\` } } }`.
- `buildInput` places `document`, `cachedContext` (+ optional `cachePoint`), and `...promptBlocks(prompt, req.purpose)` into `messages[0].content`, and spreads `guardrailConfig: { guardrailIdentifier: config.guardrail.id, guardrailVersion: config.guardrail.version, trace: 'enabled' }` when enabled.
- Both cache-fallback retries (`sendOnce`) and malformed-answer retries (`addRetryNote`) preserve `guardrailConfig` and all `{ officer }` spans.

### 4. Officer text and standalone screening in the callers

| Call | File and function | Tier | Guardrail coverage | Implementation |
| --- | --- | --- | --- | --- |
| Policy upload pre-scan | `documentService.ts` `ingestPolicyDocument` → `guardrailService.ts` | None (`ApplyGuardrail`) | Extracted document text (`INPUT`, 18,000-char chunks, 200-char overlap) | Refuses only on `PROMPT_ATTACK`; logs other findings unblocked (`269df69`). |
| Ask about this issue | `issueExplainer.ts` `buildPrompt` & `answerAboutIssue` | `fast` | `input.question` in `guardContent` + `OUTPUT` scan on `answer` | `{ officer: input.question }` (`40bba57`) + `screenWithGuardrail(..., 'OUTPUT', ...)` (`269df69`, `c16c5a3`). |
| Apply Clarify answers | `policyReader.ts` `describeAnswer` | `reading` | Each Clarify `question.answer.text` in `guardContent` | `{ officer: question.answer.text }`; `confirm` / `not_sure` stay plain (`40bba57`). |
| Reread rewritten clauses | `policyReader.ts` `buildRereadPrompt` (`rereadClauses`) | `reading` | Each edited `clause.text` in `guardContent` | Resolved Decision **D2**: `{ officer: clause.text }` (`269df69`). |
| Impact report | `reportWriter.ts` `writeReport` | `reasoning` | Fixed `Request` line + `OUTPUT` scan on `summary` and `recommendations` | `screenWithGuardrail(..., 'OUTPUT', 'impact report')` (`269df69`, `c16c5a3`). |
| All other Converse calls | Reading, filter, PDF vision, architect, simulator, reasoner, fix, amendment | All | Fixed `Request: ${purpose}.` `guardContent` | Resolved Decision **D1** (`40bba57`). |

### 5. Blocked replies and trace logging (`bedrockService.ts` & `guardrailService.ts`)

- `BLOCKED` (`bedrockService.ts`): `'The AI safety check stopped this request. Keep what you type about the policy and its test results, then try again.'`
- `askOnce`: checks `attempt.response.stopReason === 'guardrail_intervened' && toolInputOf(attempt.response) === undefined`.
  - When a PII rule only anonymises text and the model still emits a tool call, `toolInputOf` is defined and the call succeeds normally.
  - When blocked, `askOnce` logs one warning line via `blockedFilters(attempt.response)` and returns `fail(BLOCKED, 'blocked')`.
- `guardrailFindings` and `blockedFilters` inspect `trace.guardrail` across content, topic, word, PII, regex, and contextual grounding policies, emitting only deduplicated `source name [confidence]` labels — never matched text.
- `blocked` is omitted from `OUTAGE_KINDS` and sets no `retryIssue`, so blocked calls never retry and never trigger backup failover.

### 6. Error kind and HTTP status

- `apps/api/src/utils/errorParser.ts`: `'blocked'` is part of `ErrorKind` and excluded from `ThrownKind` (`40bba57`).
- `blocked: 422` is mapped in `STATUS_BY_KIND` in `issueRoutes.ts`, `policyRoutes.ts`, and `revisionRoutes.ts` (`40bba57`). On AWS, a blocked background job (such as `answerJob` in `issueWorkflow.ts`, or confirming a reading with Clarify or Not-sure answers, `4e44b31`) ends with `{ type: 'failed', kind: 'blocked', message }` (`89f1756`).

### 7. Template and deploy workflows (`fc341c3`, hardened in `828828d` and `8f0f9c2`)

- `infra/template.yaml`: `AiGuardrailId` defaults to `dyrceqp95huc` with pattern `^[a-z0-9]{12}$` (fail-closed, non-empty); `AiGuardrailVersion` defaults to `'2'`.
- `Globals.Function.Environment.Variables` sets `CIVIC_GUARDRAIL_ID` and `CIVIC_GUARDRAIL_VERSION` on both functions.
- `WorkerRole` allows `bedrock:ApplyGuardrail` on `guardrail/${AiGuardrailId}` and the 10 APAC destination Region ARNs for `guardrail-profile/apac.guardrail.v1:0`.
- `.github/workflows/deploy.yml` and `deploy-dev.yml` pass `AiGuardrailId=dyrceqp95huc AiGuardrailVersion=2`.

## Data models

| Name | Shape | Notes |
| --- | --- | --- |
| `config.guardrail` | `{ id: string; version: string; enabled: boolean }` | Required non-empty on AWS Lambda via `requireGuardrail` |
| `OfficerText` | `{ officer: string }` | Inline guarded segment inside `Prompt` |
| `Prompt` | `string \| readonly (string \| OfficerText)[]` | Split into `{ text }` and `{ guardContent }` by `promptBlocks` |
| `ConverseCommandInput.guardrailConfig` | `{ guardrailIdentifier, guardrailVersion, trace: 'enabled' }` | Attached on every Converse call when enabled |
| `GuardrailFinding` | `{ action?: string; label: string }` | Label holds policy/filter type + confidence, never matched text |
| `ErrorKind` | includes `'blocked'` | HTTP `422` on sync routes and `kind: 'blocked'` on jobs |
| `AiCall.output` on block | `{ failed: 'blocked', raw: null }` | Recorded via `reportSpend` / `onSpend` |

## Resolved decisions (D1–D3)

- **D1 — Calls with no officer text (Resolved):** **Option B for Converse calls** (`40bba57`: `promptBlocks` emits `Request: ${purpose}.` inside `guardContent` so legitimate Malaysian policy wording does not false-block Converse) **combined with** `guardrailService.ts` `INPUT` pre-scan on uploaded documents (`documentService.ts`, refusing only on `PROMPT_ATTACK`) and `OUTPUT` post-tool-call screening on `issueExplainer` and `reportWriter` (refusing only on high-confidence content-filter blocks) (`269df69`, `c16c5a3`).
- **D2 — Clause wording the officer rewrites in `rereadClauses` (Resolved):** **Guarded.** `rereadClauses` (`policyReader.ts` `buildRereadPrompt`) wraps officer-edited clause text in `{ officer: clause.text }` (`269df69`).
- **D3 — Production guardrail resource (Resolved):** **Reuse `dyrceqp95huc` upgraded in place to version 2.** Both `civic-zero` and `civic-zero-dev` share `civic-zero-dev-ai-guardrail` (`dyrceqp95huc`), upgraded to v2 on 17 December 2026 with 4 Denied Topics, `EMAIL` and `PHONE` PII added, and inert contextual grounding removed.

## Error handling

| Caller (service → feature) | Tier | Effect of a `blocked` result |
| --- | --- | --- |
| `ingestPolicyDocument` → `readingWorkflow.ts` | `ApplyGuardrail` (`INPUT`) | Upload reading job fails with kind `blocked` on `PROMPT_ATTACK` |
| `readClauses` → `readingWorkflow.ts` | `reading` | Reading job fails with kind `blocked` and plain message |
| `filterRelevantClauses` (section filter) | `fast` | Keeps every clause; reading continues and logs the block |
| `pdfService.ts` `transcribeFlaggedPages` | `fast` | Scanned PDF upload job fails with kind `blocked` |
| `rereadClauses` → `revisionWorkflow.ts` | `reading` | Revision reading job fails with kind `blocked` |
| `applyAnswers` → `confirmWorkflow.ts` (`Worker` on AWS) | `reading` | AWS: `202 { jobId }`, failed job event with kind `blocked`; local: HTTP `422` |
| `answerAboutIssue` → `issueWorkflow.ts` | `fast` + `ApplyGuardrail` (`OUTPUT`) | AWS: failed job event with kind `blocked`; local: HTTP `422` |
| `proposeEdgeCases` → `testRunLoop.ts` | `reasoning` | Test run discovery step fails with kind `blocked` |
| `simulateCitizens` → test run | `sim` | Falls back to deterministic rule outcome (`markFallback`); logs the block |
| `judgeUnknown` → `judgementIssues.ts` | `fast` (`allowBackup: false`) | Judgement step stops cleanly; deterministic `unknown` stays intact |
| `proposeFix`, `proposeAmendments` | `reasoning` | Respective background job fails with kind `blocked` |
| `writeReport` → `reportWorkflow.ts` | `reasoning` + `ApplyGuardrail` (`OUTPUT`) | Report job fails with kind `blocked` |

Other guardrail errors:
- **Missing IAM permission (`AccessDeniedException`):** maps to `model_denied`. `infra/template.yaml` always pairs `CIVIC_GUARDRAIL_ID` with `bedrock:ApplyGuardrail` to prevent this.
- **Guardrail throttling (`ThrottlingException`):** uses the existing `throttled` retry/failover path.

## Testing strategy

Unit tests run offline in Vitest via `setSendForTests` and `setApplyGuardrailForTests` with zero AWS cost:
- `apps/api/src/services/bedrockService.guardrail.test.ts` (`40bba57`, `89f1756`, `269df69`): tests `config.guardrail`, `guardrailConfig` on initial/malformed-retry/cache-retry/backup calls, `promptBlocks` ordering and blank-text handling, `document` + `cachedContext` + `cachePoint` placement, `blocked` with no retry/failover, `blockedFilters` log line without matched text, masked-PII pass-through, `answerAboutIssue`, `applyAnswers`, `rereadClauses`, `readClauses`, and guardrail spend accounting.
- `apps/api/src/services/guardrailService.test.ts` (`269df69`, `c16c5a3`): tests chunking, overlap, `INPUT` prompt-attack blocking vs logging other findings, `OUTPUT` high-confidence content blocking vs letting policy answers through, retries, and spend accounting.
- `apps/api/src/features/issues/issueRoutes.test.ts` (`89f1756`): tests HTTP `422` on sync ask and `kind: 'blocked'` failed event on AWS `answerJob`.
- `apps/api/src/features/policy/policyRoutes.test.ts` (`89f1756`): tests HTTP `422` when a Clarify answer is blocked during confirm.

## Open questions (resolved)

1. **Do all four models accept `guardrailConfig` and `guardContent` through their `global.*` profiles?**
   - *Resolution:* All four configured models (`Sonnet 4.6`, `Haiku 4.5`, `Nova 2 Lite`, `Kimi K3`) are covered in unit tests (`bedrockService.guardrail.test.ts`). Live Kimi K3 failover smoke confirmation is tracked in Ethan's final post-deploy pass (Task 11 in [tasks.md](tasks.md)).
2. **Does the guardrail check PDF `document` blocks?**
   - *Resolution:* Bedrock Converse guardrails evaluate text blocks only, not binary PDF `document` blocks. Extracted PDF text is screened through `ApplyGuardrail` (`source: 'INPUT'`) in `documentService.ts` and `guardrailService.ts` (`269df69`).
3. **Does `guardContent` work after a prompt `cachePoint` (`applyAnswers` uses `cacheSystem: true`)?**
   - *Resolution:* Yes. `buildInput` places `cachePoint` on `system`, `tools`, and `cachedContext` ahead of `promptBlocks`, and `bedrockService.guardrail.test.ts` verifies the block order (`document` → `cachedContext` → `cachePoint` → `{ text }` → `{ guardContent }`).
4. **What are the guardrail's word and PII settings?**
   - *Resolution:* Verified directly via read-only AWS Bedrock inspection (`get-guardrail`, 17 December 2026) for `dyrceqp95huc` v2: managed word list `PROFANITY`; 8 PII entities (`EMAIL`, `PHONE`, `CREDIT_DEBIT_CARD_NUMBER`, `CREDIT_DEBIT_CARD_EXPIRY`, `CREDIT_DEBIT_CARD_CVV`, `PASSWORD`, `AWS_ACCESS_KEY`, `AWS_SECRET_KEY`) and regex `malaysian-nric` (`\b\d{6}-?\d{2}-?\d{4}\b`) set to `ANONYMIZE` on input and output; 4 Denied Topics (`medical-diagnosis-prescription`, `personal-legal-representation`, `personal-financial-investment`, `unrelated-general-coding`); contextual grounding removed (`null`).
