# Requirements: guardrail on every model call

> **Status: Implemented and extended to v2 in code and workflows (16–17 December 2026).** Core v1 landed in commits `40bba57`, `fc341c3`, and `89f1756` (PR #40 `eb67c81` → `main` `bf499b3`). WA-10 hardening landed in `828828d`, `8f0f9c2` (PR #43: fail-closed Guardrail v2 in template and workflows) and `269df69`, `c16c5a3` (API: `rereadClauses` `guardContent`, `guardrailService.ts` document `INPUT` pre-scan and `OUTPUT` screening, guardrail cost accounting, and fail-closed AWS Lambda env check). Production runs `bf499b3` until the next release to `main`.

## Introduction

Civic Zero sends every AI request to Amazon Bedrock through one function, `callForJson` in `apps/api/src/services/bedrockService.ts`.

A **guardrail** is an AWS safety filter. It checks text before and after the AI model, and it can block or anonymise matched content (such as prompt-injection attacks, denied topics, hate, violence, profanity, and personal details). The existing guardrail in our AWS account was attached in v1 and upgraded in place to v2:

| Setting | Value |
| --- | --- |
| Name | `civic-zero-dev-ai-guardrail` |
| ID | `dyrceqp95huc` |
| Version | `2` (upgraded from `1` on 17 December 2026) |
| Region | `ap-southeast-5` |
| Tier | Standard, with the APAC cross-Region profile `apac.guardrail.v1:0` |

This improvement attaches that guardrail to every model call (checklist item S2: "A guardrail ID and version passed on every model call in the code"). During live checks, reviewers test prompt-injection, off-topic, and PII requests, and the app must refuse or redact them while keeping normal policy reading working.

Three facts from the AWS documentation ([Include a guardrail with the Converse API](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-use-converse-api.html)) shape these requirements:

1. **Converse guardrails do not check tool-call arguments.** Every Civic Zero Converse answer comes back as a tool call (`toolUse.input`), so Converse output filters see only plain-text replies. WA-10 (`269df69`, `c16c5a3`) closes this gap for free-text outputs by running `ApplyGuardrail` (`source: 'OUTPUT'`) via `guardrailService.ts` on `issueExplainer` and `reportWriter` after tool extraction.
2. **`guardContent` scopes what Converse checks.** With no `guardContent` block, the guardrail checks all message text, including policy clauses. Once any `guardContent` block is present, content filters check only the text inside those blocks.
3. **The system prompt is not checked** unless it carries its own `guardContent` block. The system prompt holds the app's fixed instructions to the model.

## Glossary

- **Converse request:** one call to the Bedrock Converse API, built in `buildInput`.
- **`guardrailConfig`:** the part of a Converse request naming the guardrail ID, version, and trace flag.
- **`guardContent`:** a content block checked on its own by the guardrail.
- **Officer text:** text typed by the officer into the app (Ask AI questions, Clarify answers, and edited clauses in Refine).
- **Blocked:** Bedrock stopped the request (`stopReason: 'guardrail_intervened'` with no tool call returned) or `ApplyGuardrail` refused the text.
- **Trace:** Bedrock's record of which guardrail filters fired, such as `input PROMPT_ATTACK HIGH`.
- **Tier, main model, backup model:** see [Model choice](../../../docs/model-choice.md).

## Requirements

### Requirement 1: every model call carries the guardrail

**User story:** As a policy officer, I want every AI request to pass the AWS safety filter, so that harmful or trick requests are stopped before the AI acts on them.

#### Acceptance criteria

1. WHEN the guardrail is turned on, THE SYSTEM SHALL add `guardrailConfig` to every Converse request, with `guardrailIdentifier` set to the configured ID (`dyrceqp95huc`) and `guardrailVersion` set to the configured version (`1` in v1; `2` in WA-10 workflows and template).
2. WHEN the guardrail is turned on, THE SYSTEM SHALL add `guardrailConfig` for all four tiers (`reading`, `reasoning`, `fast`, `sim`), on both the main model and the backup model, and on every retry (malformed-answer retry and retry without prompt cache points).
3. WHEN the guardrail is turned on, THE SYSTEM SHALL request Bedrock trace output (`trace: 'enabled'`).
4. WHEN no guardrail ID is configured locally or in unit tests, THE SYSTEM SHALL send requests without `guardrailConfig`. On AWS Lambda, `infra/template.yaml` (`828828d`) and `requireGuardrail` in `apps/api/src/config/env.ts` (`269df69`) fail closed if the guardrail ID is missing.
5. THE SYSTEM SHALL read the guardrail ID and version only in `apps/api/src/config/env.ts`, from `CIVIC_GUARDRAIL_ID` and `CIVIC_GUARDRAIL_VERSION`.

### Requirement 2: officer text is checked on its own

**User story:** As the team, we want the guardrail to check what the officer types without blocking real policy wording, so that attacks are stopped and normal work continues.

#### Acceptance criteria

1. WHEN a request carries an officer's question from "Ask about this issue", THE SYSTEM SHALL send that question in a `guardContent` block.
2. WHEN a request carries Clarify answers, THE SYSTEM SHALL send each Clarify answer's typed text in a `guardContent` block.
3. WHEN a request carries officer text, THE SYSTEM SHALL send that text only once, inside `guardContent` and not duplicated in plain prompt blocks.
4. WHEN a request carries officer text, THE SYSTEM SHALL NOT put clause text, rules, or test citizens inside `guardContent`.
5. WHEN a request carries no officer text, THE SYSTEM SHALL follow resolved decision D1 in [design.md](design.md) (fixed `Request: ${purpose}.` `guardContent` block on Converse, plus `guardrailService.ts` `INPUT` pre-scan on uploaded documents and `OUTPUT` screening on `issueExplainer` and `reportWriter`).
6. WHEN a request rereads clauses that the officer rewrote, THE SYSTEM SHALL follow resolved decision D2 in [design.md](design.md) (`rereadClauses` wraps edited clause text in `{ officer }` `guardContent`, built in `269df69`).

### Requirement 3: a blocked request stops cleanly

**User story:** As a policy officer, when the safety filter blocks my request, I want a short plain message, so that I can rephrase it without paying for retries.

#### Acceptance criteria

1. WHEN Bedrock returns `stopReason: 'guardrail_intervened'` without a tool call, THE SYSTEM SHALL return a failed result with kind `blocked` and a plain message. When the guardrail only anonymises PII and the model still returns a tool call, THE SYSTEM SHALL process the tool call as normal.
2. WHEN a request is blocked, THE SYSTEM SHALL NOT retry it as a format retry or a throttling retry.
3. WHEN a request is blocked, THE SYSTEM SHALL NOT switch to the tier's backup model and SHALL NOT mark the main model unavailable.
4. WHEN a synchronous API route is blocked, THE SYSTEM SHALL respond with HTTP status `422` and the plain message, not `500` or `503`. Confirming Clarify answers (`POST /api/projects/:id/policy/confirm`) runs synchronously in `ApiFunction` (HTTP `200` on success, `422` on block).
5. WHEN a step inside a background job is blocked, THE SYSTEM SHALL handle it using that step's failure path (see the table in [design.md](design.md)), emitting a failed job event with kind `blocked` and the plain message. On AWS, the worker runs every AI job except confirming a reading (Ask AI, reading, rereading, test runs, fixes, amendments, and reports).
6. THE SYSTEM SHALL NOT display the guardrail's raw blocked text and SHALL NOT echo the officer's text in the error message.

### Requirement 4: logs carry no personal data

**User story:** As the team, we want to see why a request was blocked without storing what the officer typed, so that logs remain free of personal data (checklist item C5).

#### Acceptance criteria

1. WHEN a request is blocked, THE SYSTEM SHALL log one warning line with the purpose, tier, model (or source), and the blocking filter source, name, and confidence from the trace (for example `input PROMPT_ATTACK HIGH`).
2. THE SYSTEM SHALL NOT log the prompt, the officer text, or the text matched by the guardrail.

### Requirement 5: both AWS stacks turn the guardrail on

**User story:** As the team, we want dev and prod to run with the guardrail enabled, so that reviewers see it active on both environments.

#### Acceptance criteria

1. `infra/template.yaml` SHALL define `AiGuardrailId` and `AiGuardrailVersion` parameters (v1 `fc341c3` allowed empty ID via `WithGuardrail`; WA-10 `828828d` requires a 12-character `AiGuardrailId` defaulting to `dyrceqp95huc` and `AiGuardrailVersion` defaulting to `'2'`, failing closed).
2. `infra/template.yaml` SHALL set `CIVIC_GUARDRAIL_ID` and `CIVIC_GUARDRAIL_VERSION` on both `ApiFunction` and `Worker`.
3. `infra/template.yaml` SHALL allow `bedrock:ApplyGuardrail` on `guardrail/${AiGuardrailId}` and the `apac.guardrail.v1:0` cross-Region profile ARNs for `ApiFunctionRole` and `WorkerRole`.
4. `.github/workflows/deploy-dev.yml` and `.github/workflows/deploy.yml` SHALL pass `AiGuardrailId=dyrceqp95huc AiGuardrailVersion=2` (upgraded from `1` in `8f0f9c2`) in `--parameter-overrides`.

### Requirement 6: tested without AWS cost, then checked live

**User story:** As the team, with a USD 20 monthly budget, we want automated tests to cost nothing and live verification to cost only a few cents.

#### Acceptance criteria

1. Unit tests SHALL replace Bedrock with fakes via `setSendForTests` and `setApplyGuardrailForTests` and make zero AWS calls.
2. Unit tests SHALL cover acceptance criteria 1.1 to 1.4, 2.1 to 2.4, 3.1 to 3.5, and 4.1 to 4.2.
3. WHEN deployed to dev and prod, THE team SHALL verify live behaviour using [Readiness setup](../../../docs/deployment/readiness-setup.md) step 6:
   - prompt-injection and off-topic medical request is blocked and logs only filter names and confidence
   - synthetic NRIC (`900101-14-5678`), test card (`4111-1111-1111-1111`), and `officer@example.com` are blocked or anonymised and never echoed back
   - SKAS, BUDI MADANI, and STR & SARA read cleanly without false-positive blocks
   - one Clarify answer is accepted
4. WHEN deployed, THE team SHALL verify Lambda environment variables and IAM permissions on both stacks (Tasks 11 and 13 in [tasks.md](tasks.md)).

### Requirement 7: the docs match what is built and deployed

**User story:** As a judge reading our documentation, I want the docs to match the codebase and workflows accurately.

#### Acceptance criteria

1. `README.md`, `docs/architecture.md`, `docs/deployment/aws-deployment.md`, and `docs/deployment/readiness-setup.md` SHALL document Guardrail `dyrceqp95huc` version 2 and its active input/output coverage.
2. References to the superseded branch `security/ai-hardening` SHALL be removed (completed in `fc341c3`).

## Out of scope

- Creating a second guardrail resource (reused `dyrceqp95huc` upgraded in place to v2).
- Contextual grounding checks (removed in v2; `grounding: null`) and streaming answers.
- *(Resolved in `269df69`: guardrail text-unit charges at USD 0.0004 per 1,000-character unit are counted in `bedrockService.ts` and `guardrailService.ts` alongside model tokens.)*
