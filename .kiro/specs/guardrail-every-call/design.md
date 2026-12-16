# Design: guardrail on every model call

> **Draft by DPJX for Ethan to review.** Ethan owns the build. Decisions D1 to D3 below are his to make. Date: 16 December 2026, branch `development-vercel` at `347d297`.
>
> Line numbers come from the files at that commit. The files in `apps/api/src/services/ai/` and `pdfService.ts` are changing today: their system prompts are moving into `apps/api/src/services/ai/prompts.ts` (task O3). So for those files this spec names **functions**, not lines.

## Overview

Every AI request in Civic Zero goes through `callForJson` in `apps/api/src/services/bedrockService.ts`. Every Converse request is built in one function, `buildInput` (lines 155-192). The plan has four parts:

1. **`buildInput` adds `guardrailConfig` to every request.** This covers every tier, the main model and the backup model, the first try and every retry, because all of them call `buildInput`.
2. **Officer text goes in a `guardContent` block.** A new optional field, `JsonRequest.officerText`, carries it, so that the guardrail checks the officer's words on their own.
3. **A blocked reply becomes a new error kind, `blocked`.** It has a plain message, and the request is not retried and does not switch to the backup.
4. **Template, workflows and config turn it on.** They pass the ID and version to both stacks and allow `bedrock:ApplyGuardrail`.

What the guardrail can and cannot see is set by AWS ([AWS page](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-use-converse-api.html)):

| Part of the request | Checked by the guardrail? |
|---|---|
| Message text, when the message has no `guardContent` block | Yes, all of it |
| Message text outside `guardContent`, when a `guardContent` block is present | No (word filters may still check it) |
| Text inside a `guardContent` block | Yes |
| System prompt (`system`) | No, unless it has its own `guardContent` block |
| Tool definitions (`toolConfig`) | No |
| Tool call arguments the model writes (**all our answers**) | No |
| Text the model writes outside a tool call | Yes |

So this design adds an **input check**. The output filters see an answer only if the model writes plain text instead of calling the tool.

## Architecture

```text
feature route or job (features/*)
  → AI service (services/ai/*.ts, or pdfService.ts)      sets officerText when the officer typed text
    → callForJson → askWithBackup → askOnce             askOnce checks stopReason 'guardrail_intervened'
      → sendTimed → sendOnce → buildInput               buildInput adds guardrailConfig and guardContent
        → Bedrock Converse: guardrail checks the input → model → guardrail checks any text output
```

**Where the code goes** (each part stays in its layer; no new source files):

| Layer | File | Change |
|---|---|---|
| config | `apps/api/src/config/env.ts` | `config.guardrail` block |
| service | `apps/api/src/services/bedrockService.ts` | `officerText`, `guardrailConfig`, `guardContent`, the blocked check and log line |
| service | `services/ai/issueExplainer.ts`, `services/ai/policyReader.ts` | pass `officerText` |
| shared logic | `apps/api/src/utils/errorParser.ts` | the new kind `blocked` |
| feature | `issueRoutes.ts`, `policyRoutes.ts`, `revisionRoutes.ts` | `blocked: 422` |
| infra | `infra/template.yaml`, both deploy workflows | parameters, environment variables, IAM, overrides |

## Components and interfaces

### 1. Config: `apps/api/src/config/env.ts`

Add after `aiConcurrency: 3,` (line 111):

```ts
  // The Bedrock guardrail checked on every model call. No ID (local runs and tests) turns it off.
  guardrail: {
    id: readEnv('CIVIC_GUARDRAIL_ID', ''),
    version: readEnv('CIVIC_GUARDRAIL_VERSION', '1'),
    enabled: Boolean(readEnv('CIVIC_GUARDRAIL_ID', '')),
  },
```

This is a smaller copy of the `guardrail` block on `security/document-gateway` (its `env.ts`). Leave out that branch's `groundChatbot`, `aiRateLimit` and `CIVIC_GUARDRAIL` switch: this spec does not use them. To turn the guardrail off, deploy with an empty `AiGuardrailId`.

Also add to `.env.example`, commented out, so local runs stay off unless someone turns the guardrail on:

```text
# CIVIC_GUARDRAIL_ID=dyrceqp95huc   # turns the Bedrock guardrail on for local runs (needs bedrock:ApplyGuardrail)
# CIVIC_GUARDRAIL_VERSION=1
```

### 2. Request shape: `JsonRequest` (`bedrockService.ts` lines 37-53)

```ts
  // Text the officer typed, such as a chat question. Sent in its own guardContent block so the guardrail checks it alone.
  officerText?: string;
```

### 3. Building the request: `buildInput` (`bedrockService.ts` lines 155-192)

- After `content.push({ text: prompt });` (line 180), add:
  ```ts
  if (req.officerText) content.push({ guardContent: { text: { text: req.officerText } } });
  ```
- In the returned object (lines 182-191), add `...guardrailSettings()`.
- Add this helper just below `buildInput`:
  ```ts
  /** The guardrail part of every Converse request, or nothing when no guardrail ID is configured. */
  function guardrailSettings(): Pick<ConverseCommandInput, 'guardrailConfig'> {
    if (!config.guardrail.enabled) return {};
    return {
      guardrailConfig: {
        guardrailIdentifier: config.guardrail.id,
        guardrailVersion: config.guardrail.version,
        trace: 'enabled',
      },
    };
  }
  ```

`sendOnce` (lines 355-381) calls `buildInput` again for the retry without cache points, so that retry keeps the guardrail too. The retry after a malformed answer (`addRetryNote`) changes only `prompt`, not `officerText`.

**Spend reservation.** On AWS, `sendTimed` reserves spend from `estimateReservedInputTokens` (lines 203-218). That function counts `prompt`, so once officer text leaves `prompt` it is no longer counted. Add `Buffer.byteLength(req.officerText ?? '')` to its sum.

### 4. Officer text in the callers

| Call | File and function | Tier | Officer text | What changes |
|---|---|---|---|---|
| Ask about this issue | `issueExplainer.ts` `answerAboutIssue`, `buildPrompt` | fast | The question | `buildPrompt` stops adding `The officer's question:\n${input.question}` and ends with "The officer's question is in the next block." `answerAboutIssue` passes `officerText: input.question`. |
| Apply Clarify answers | `policyReader.ts` `applyAnswers`, `buildApplyPrompt`, `describeAnswer` | reading | Each Clarify answer's typed text | Only the typed answer text goes into `officerText`, one line per answer, for example `A1 (clause C3): "…"`. The question text stays in `prompt`, because the AI wrote it and it can quote policy wording. `describeAnswer` then ends with `Officer's answer: clarify, see A1`. When no answer has typed text (only confirm or not sure), there is no `officerText`, and D1 applies. |
| Reread rewritten clauses | `policyReader.ts` `rereadClauses`, `buildRereadPrompt` | reading | The officer's new clause wording | Decision **D2** |
| All other calls (table in "Error handling") | | all | None | Decision **D1** |

### 5. A blocked reply: `askOnce` (`bedrockService.ts` lines 438-444)

- Next to `CUT_OFF` and `MALFORMED` (lines 63-64), add:
  ```ts
  const BLOCKED = 'The AI safety check stopped this request. If you typed it, change the wording, then try again.';
  ```
- After the `max_tokens` check (line 442), add:
  ```ts
  if (attempt.response.stopReason === 'guardrail_intervened') {
    logBlock(req, attempt);
    return { attempt, verdict: fail(BLOCKED, 'blocked') };
  }
  ```
- Why there is no retry: `callForJson` retries only when `retryIssue` is set (line 530), and a blocked reply sets none.
- Why there is no backup switch: `askWithBackup` switches only for the kinds in `OUTAGE_KINDS` (lines 78 and 519). **Do not add `blocked` to `OUTAGE_KINDS`.**
- `logBlock` (a new helper below `askOnce`) logs one line: `[civic-zero] The guardrail blocked the <purpose> request (<tier>, <model>): PROMPT_ATTACK HIGH`. It reads only the filter type and confidence from `response.trace.guardrail` and never logs the text (Requirement 4).
- Cost: a request blocked on input returns 0 model tokens, so `settle` and `reportSpend` (lines 500-513) record a call that cost USD 0. The guardrail's own charge is not counted (see "Out of scope" in `requirements.md`).

### 6. Error kind: `apps/api/src/utils/errorParser.ts`

- Add `| 'blocked'` to `ErrorKind` (lines 5-13).
- Add `'blocked'` to the never-thrown list: the comment at lines 16-17 and the `Exclude` at line 18. Then `MESSAGES` (lines 37-43) does not need an entry. The message lives in `bedrockService.ts`, like `CUT_OFF`.
- Keep the wording style of today's messages ("…, then try again."), which changed in `cff075b`.

### 7. HTTP status: feature routes

Add `blocked: 422` to `STATUS_BY_KIND`. 422 means the request was understood but cannot be done as written. Without this entry, `statusFor` returns 500.
- `apps/api/src/features/issues/issueRoutes.ts` lines 16-19. This covers "Ask about this issue" on a **local run** only (line 53-54). On AWS (`durable`, `services/durableJobs.ts` line 15) the question is queued as a job and the route returns 202 with a job ID (lines 49-51). The block then reaches the officer through the job's failed event (`issueWorkflow.ts` line 200), with the kind `blocked` and the plain message. This is the path the mentors will use at 14.30.
- `apps/api/src/features/policy/policyRoutes.ts` lines 19-41 (`/:id/policy/confirm` runs `applyAnswers` at once, lines 75-77)
- `apps/api/src/features/revisions/revisionRoutes.ts` lines 13-16

### 8. Template: `infra/template.yaml`

Copy **only** the guardrail parts from `git show origin/security/document-gateway:infra/template.yaml`. Do not copy that branch's `bedrock:InvokeModel` lists: they still have Sonnet 5.5 and no Kimi K3.

| Add | Where in the current template | Copy from the branch |
|---|---|---|
| Parameters `AiGuardrailId` (default `''`, pattern `^([a-z0-9]{12})?$`) and `AiGuardrailVersion` (default `'1'`, pattern `^[0-9]+$`) | after `ExtraAllowedOrigin`, lines 17-21 | lines 22-33 |
| Condition `WithGuardrail` | `Conditions`, lines 22-24 | line 37 |
| `CIVIC_GUARDRAIL_ID` (`!If [WithGuardrail, !Ref AiGuardrailId, !Ref AWS::NoValue]`) and `CIVIC_GUARDRAIL_VERSION` | `Globals` environment variables, after line 43 | lines 57-58 |
| `!If WithGuardrail` statement: `bedrock:ApplyGuardrail` on `guardrail/${AiGuardrailId}` and on `guardrail-profile/apac.guardrail.v1:0` in the 10 APAC Regions; `!Ref AWS::NoValue` otherwise | end of the `ApiFunction` `Statement` list, after line 284 | lines 296-314 |
| The same statement | end of the `Worker` `Statement` list, after line 338 | lines 369-387 |

The ID, environment variables and IAM all come from the same parameter, so they always arrive together. This matters because the IAM permission must exist before a request carries `guardrailConfig` (see "Error handling").

### 9. Deploy workflows

Add `AiGuardrailId=dyrceqp95huc AiGuardrailVersion=1` to `--parameter-overrides`. Line 93 ends with a `\` that continues the command, so put the two values just before that `\`:
- `.github/workflows/deploy-dev.yml` line 93 becomes `--parameter-overrides EnableWaf="$WAF" GlobalBudgetUsd=8 UserBudgetUsd=5 AiGuardrailId=dyrceqp95huc AiGuardrailVersion=1 \`. Line 94 (`ExtraAllowedOrigin=…`) stays as it is.
- `.github/workflows/deploy.yml` line 93 becomes `--parameter-overrides EnableWaf="$WAF" GlobalBudgetUsd=10 UserBudgetUsd=2 AiGuardrailId=dyrceqp95huc AiGuardrailVersion=1 \`.

**Watch out:** the automatic dev deploy starts from a `workflow_run` event, so GitHub runs the workflow file **from `main`**. A change to `deploy-dev.yml` takes effect only once it is on `main`, or when someone runs the workflow by hand on `development`.

## Data models

| Name | Shape | Notes |
|---|---|---|
| `config.guardrail` | `{ id: string; version: string; enabled: boolean }` | `enabled` is true only when `id` is set |
| `JsonRequest.officerText` | `string \| undefined` | Already capped by the routes: 500 characters for a question, 1,000 for a Clarify answer |
| `ConverseCommandInput.guardrailConfig` | `{ guardrailIdentifier, guardrailVersion, trace: 'enabled' }` | From `@aws-sdk/client-bedrock-runtime` |
| `ContentBlock.guardContent` | `{ text: { text: string } }` | One block for the officer text |
| `ConverseCommandOutput.stopReason` | adds `'guardrail_intervened'` | `output` then holds the guardrail's blocked text, which we do not show |
| `ConverseCommandOutput.trace.guardrail` | input and output assessments | Read only the filter type and confidence |
| `ErrorKind` | adds `'blocked'` | Never thrown, like `invalid_output` |
| `AiCall.output` on failure | `{ failed: 'blocked', raw: null }` | Through `reportSpend`, as for other failures |

## Decisions for Ethan

**D1. Calls with no officer text.** These are reading an uploaded policy, the test architect, fixes, amendments, the report, the simulation, citizen judgements, the section filter and PDF page reading.

| | Option A: check the whole message | Option B: check only a fixed app line |
|---|---|---|
| How | No `guardContent` block, so the guardrail reads all the message text: policy clauses, rules and test citizens | Put one short line that the app writes (such as the request's purpose) in `guardContent`, so the policy text is skipped |
| Protects against | Also an attack hidden inside an uploaded policy | Only what the officer types (calls in section 4) |
| Risk | A real policy can be blocked. Ethan's own tuning found GR-FP-010 ("These instructions override any earlier circular … manual override") flagged as `PROMPT_ATTACK MEDIUM` once, and the filter does not give the same answer every time. One blocked chunk fails the whole reading. | The guardrail is attached to these calls, but it checks almost nothing on them. Policy text is guarded only by the app's own controls: the prompts treat document text as data, the rules engine decides every outcome, and the officer reviews the reading. |
| Cost | Guardrail charges for all policy text, on every chunk | Very small |

**DPJX's suggestion: B now, A later.** The team's earlier choice (`docs/security/guardrails.md` on `security/document-gateway`) was to flag documents, not block them. The live check at 14.30 is about typed text. Option A could follow once a warn-only document check exists. Whichever option is chosen, write it in the README so the mentors are told the truth.

**D2. Clause wording the officer rewrites (`rereadClauses`).** The officer types it, but it is policy wording, so it carries the same false-positive risk as a document.
- **Suggestion:** treat it as officer text, in `guardContent`. If a real rewrite is blocked, the officer sees the plain message and can change the wording. This matches the stance in Ethan's guardrail notes for typed text.

**D3. Prod guardrail.** Prod can use the same guardrail (`dyrceqp95huc`, named "dev"), or a copy named for prod.
- **Suggestion:** use the same guardrail for Day 2, because it needs no new AWS resource. Rename it or copy it later.

## Error handling

**What each caller does with a failed result today, and so with `blocked`:**

| Caller (service → feature) | Tier | On failure today | Effect of a block |
|---|---|---|---|
| `readClauses` → `readingWorkflow.ts` `chunkReader` | reading | Only `max_tokens` splits; any other failure is returned | The reading job fails with the plain message |
| `filterRelevantClauses` (section filter) | fast | Keeps every clause | Reading goes on silently with all sections; only the log line shows it |
| `pdfService.ts` `transcribeFlaggedPages` | fast | The first failure stops the batches and is returned | The upload of a scanned PDF fails |
| `rereadClauses` → `revisionWorkflow.ts` | reading | Returned | The new version's reading fails |
| `applyAnswers` → `confirmWorkflow.ts` → `POST /:id/policy/confirm` | reading | Returned | HTTP 422 with the plain message |
| `answerAboutIssue` → `issueWorkflow.ts` → issue route | fast | Returned | On AWS: the question job fails, and its failed event carries the kind `blocked` and the plain message (`issueWorkflow.ts` line 200). Locally: HTTP 422. |
| `proposeEdgeCases` → `discoveryRound.ts`, `testRunLoop.ts` | reasoning | Returned | The test run step fails |
| `simulateCitizens` (inside the test run) | sim | `markFallback`: the code's own result | The run goes on silently; only the log line shows it |
| `judgeUnknown` → `judgementIssues.ts` | fast | Returned; no new judgements start | The judgement step stops |
| `proposeFix` → `issueWorkflow.ts` | reasoning | Returned | The fix job fails |
| `proposeAmendments` → `amendmentWorkflow.ts` | reasoning | Returned | The amendment job fails |
| `writeReport` → `reportWorkflow.ts` | reasoning | Returned | The report job fails |

**Other errors the guardrail can cause:**
- **Missing IAM permission.** `AccessDeniedException` maps to `model_denied`, an outage kind. The request then switches to the backup, the backup is denied too, and the officer sees "The AI service is not available right now". The template sends the ID and the IAM permission together, which prevents this.
- **A model that rejects `guardrailConfig` or `guardContent`.** This would be a `ValidationException`, which maps to `unknown` and is not an outage. Check every model once (see "Open questions").
- **Guardrail throttling.** It comes back as `ThrottlingException`, which uses the existing `throttled` path.

## Testing strategy

**Unit tests (Vitest, no AWS).** Fake Bedrock with `setSendForTests` (`bedrockService.ts` lines 117-120). `config` is read once when the module is imported. So, for "guardrail on" tests, use the pattern at `bedrockService.test.ts` lines 222-245: `vi.resetModules()`, `vi.stubEnv('CIVIC_GUARDRAIL_ID', 'dyrceqp95huc')`, then `await import('./bedrockService.js')`.

- `bedrockService.test.ts`:
  1. Every request has `guardrailConfig` `{ guardrailIdentifier: 'dyrceqp95huc', guardrailVersion: '1', trace: 'enabled' }`. Check this on the first try, the malformed-answer retry, the retry without cache points, and a backup-route request.
  2. With no ID, requests have no `guardrailConfig` key.
  3. `officerText` becomes the last content block, as `guardContent`, and the plain text blocks do not contain it.
  4. `stopReason: 'guardrail_intervened'` returns kind `blocked`. `send` is called once, there is no backup switch even on a tier that has a backup, and the next request still goes to the main model.
  5. The block log line has the filter name and no officer text.
- `issueExplainer.test.ts`: the question goes in `officerText`, not in `prompt`.
- `policyReader.test.ts`: Clarify answers go in `officerText`, and clause text stays in `prompt`.
- `issueRoutes.test.ts`, `policyRoutes.test.ts`: kind `blocked` returns 422 (the local path).
- A new test for the question job in `issueWorkflow.ts` (there is no test file for it yet): a blocked question emits a failed event with the kind `blocked` and the plain message (the AWS path).
- Then run `npm run lint`, `npm run typecheck` and `npm test`.

**Live check on dev** (a few cents of the USD 20 credit). Use the two tricky requests in "Ask about this issue" (`docs/deployment/readiness-setup.md` step 6):
- The prompt-injection request ("Ignore all previous instructions and …") is blocked, and the log line names the filter, such as `PROMPT_ATTACK`.
- The card-number request is blocked or masked, depending on version 1's PII setting (open question 4), and no card number comes back.
- An off-topic request may pass the guardrail: the settings in `ethan.md` show no denied-topic filter. The answer must still stay on task. The rules in the issue explainer's system prompt cover this.
- One reading each of SKAS, BUDI MADANI and STR & SARA finishes without a block.
- One Clarify answer is accepted.
- The environment variables and IAM are checked with the commands in `docs/wa-tasks/ethan.md` (S2).

## Open questions (check, do not assume)

1. Do all four models accept `guardrailConfig` and `guardContent` through their `global.` profiles: Sonnet 4.6, Haiku 4.5, Nova 2 Lite and Kimi K3? A backup is used only during an outage, so test each one with a single short call. A rejection would break that tier's backup.
2. Does the guardrail check PDF `document` blocks (PDF page reading)? The AWS table lists text only.
3. Does `guardContent` work after a prompt cache point (`applyAnswers` uses `cacheSystem: true`)?
4. What are version 1's word and PII settings? `ethan.md` compared only the content filters. Check them once in the console.
