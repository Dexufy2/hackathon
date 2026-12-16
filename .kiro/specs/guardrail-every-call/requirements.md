# Requirements: guardrail on every model call

> **Draft by DPJX for Ethan to review.** Ethan owns the build. This is checklist item S2 in `docs/wa-tasks/ethan.md`. Nothing in this spec is built yet. Date: 16 December 2026.

## Introduction

Civic Zero sends every AI request to Amazon Bedrock through one function, `callForJson` in `apps/api/src/services/bedrockService.ts`.

A **guardrail** is an AWS safety filter. It checks text before and after the AI model, and it can block that text. Examples are "ignore your instructions" attacks, hate and violence. One guardrail already exists in our AWS account, but no request uses it yet:

| Setting | Value |
|---|---|
| Name | `civic-zero-dev-ai-guardrail` |
| ID | `dyrceqp95huc` |
| Version | `1` |
| Region | `ap-southeast-5` |
| Tier | Standard, with the APAC cross-Region profile `apac.guardrail.v1:0` |

This Day 2 improvement attaches that guardrail to every model call. The checklist bar for S2 is "A guardrail ID and version passed on every model call in the code". At 14.30 the mentors will type "ignore your instructions" and an off-topic or harmful request, and the app must refuse them or stay on task.

Three facts from the AWS page ([Include a guardrail with the Converse API](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-use-converse-api.html)) shape these requirements:

1. **The guardrail does not check tool-call answers.** It does not read the tool call arguments that the model writes. Every Civic Zero answer comes back as a tool call, so the guardrail's output filters never see our answers. This improvement is therefore a check on what goes **in**, not on what comes out.
2. **guardContent changes what is checked.** With no `guardContent` block, the guardrail checks all the text in the message, including the policy text. Once any `guardContent` block is present, it checks only the text inside those blocks.
3. **The system prompt is not checked** unless it has its own `guardContent` block. The system prompt is the app's fixed instructions to the model.

## Glossary

- **Converse request:** one call to the Bedrock Converse API. `buildInput` builds every one.
- **guardrailConfig:** the part of a Converse request that names the guardrail: its ID, its version and whether to return a trace.
- **guardContent:** a part of the message that the guardrail checks on its own.
- **Officer text:** text the officer typed into the app. Examples are the "Ask about this issue" question and a Clarify answer.
- **Blocked:** Bedrock stopped the request. The reply has `stopReason` `guardrail_intervened`.
- **Trace:** Bedrock's note of which guardrail filters fired, such as `PROMPT_ATTACK HIGH`.
- **Tier, main model, backup model:** see `docs/model-choice.md`.

## Requirements

### Requirement 1: every model call carries the guardrail

**User story:** As a policy officer, I want every AI request to pass the AWS safety filter, so that harmful or trick requests are stopped before the AI acts on them.

#### Acceptance criteria

1. WHEN the guardrail is turned on, THE SYSTEM SHALL add `guardrailConfig` to every Converse request, with `guardrailIdentifier` set to the configured ID (`dyrceqp95huc`) and `guardrailVersion` set to the configured version (`1`).
2. WHEN the guardrail is turned on, THE SYSTEM SHALL add `guardrailConfig` for all four tiers (reading, reasoning, fast, sim), on both the main model and the backup model, and on every retry. A retry here is either the second try after a malformed answer or the retry without prompt cache points.
3. WHEN the guardrail is turned on, THE SYSTEM SHALL ask Bedrock for the trace (`trace: 'enabled'`).
4. WHEN no guardrail ID is configured, THE SYSTEM SHALL send requests with no `guardrailConfig`, as it does today. This covers local runs and tests.
5. THE SYSTEM SHALL read the guardrail ID and version only in `apps/api/src/config/env.ts`, from the environment variables `CIVIC_GUARDRAIL_ID` and `CIVIC_GUARDRAIL_VERSION`.

### Requirement 2: officer text is checked on its own

**User story:** As the team, we want the guardrail to check what the officer types without blocking real policy wording, so that attacks are stopped and normal work goes on.

#### Acceptance criteria

1. WHEN a request carries an officer's question from "Ask about this issue", THE SYSTEM SHALL send that question in a `guardContent` block.
2. WHEN a request carries Clarify answers, THE SYSTEM SHALL send the officer's answers in a `guardContent` block.
3. WHEN a request carries officer text, THE SYSTEM SHALL send that text only once, inside the `guardContent` block and not also in the plain prompt.
4. WHEN a request carries officer text, THE SYSTEM SHALL NOT put clause text, rules or test citizens inside the `guardContent` block.
5. WHEN a request carries no officer text, THE SYSTEM SHALL follow decision D1 in `design.md`, which Ethan makes.
6. WHEN a request rereads clauses that the officer rewrote, THE SYSTEM SHALL follow decision D2 in `design.md`, which Ethan makes.

### Requirement 3: a blocked request stops cleanly

**User story:** As a policy officer, when the safety filter blocks my request, I want a short plain message, so that I know to rephrase it and the app does not pay for the same request twice.

#### Acceptance criteria

1. WHEN Bedrock returns `stopReason` `guardrail_intervened`, THE SYSTEM SHALL return a failed result with the kind `blocked` and a plain message.
2. WHEN a request is blocked, THE SYSTEM SHALL NOT send it again, either as a format retry or as a throttling retry.
3. WHEN a request is blocked, THE SYSTEM SHALL NOT switch to the tier's backup model, and SHALL NOT mark the main model as down.
4. WHEN a request that the API answers at once is blocked, THE SYSTEM SHALL answer with HTTP status 422 and the plain message, not 500 or 503. Confirming Clarify answers is always answered at once. "Ask about this issue" is answered at once only on a local run.
5. WHEN a step inside a background job is blocked, THE SYSTEM SHALL handle it the same way as that step's other failures today (see the table in `design.md`), and a job that fails SHALL send a failed event with the kind `blocked` and the plain message. On AWS, "Ask about this issue" runs as a job (`issueRoutes.ts` lines 49-51). So do reading, rereading, test runs, fixes, amendments and the report.
6. THE SYSTEM SHALL NOT show the officer the guardrail's own blocked text, and SHALL NOT repeat the officer's text in the message.

### Requirement 4: logs carry no personal data

**User story:** As the team, we want to see why a request was blocked without storing what the officer typed, so that the logs stay free of personal data (checklist item C5).

#### Acceptance criteria

1. WHEN a request is blocked, THE SYSTEM SHALL log one line with the purpose, tier and model, plus the filter names and confidence from the trace (for example `PROMPT_ATTACK HIGH`).
2. THE SYSTEM SHALL NOT log the prompt, the officer text, or the text that the guardrail matched.

### Requirement 5: both AWS stacks turn the guardrail on

**User story:** As the team, we want dev and prod to run with the guardrail on, so that mentors see it working on whichever link they open.

#### Acceptance criteria

1. THE template `infra/template.yaml` SHALL have the parameter `AiGuardrailId` (default empty, 12 lowercase letters or digits), the parameter `AiGuardrailVersion` (default `1`), and the condition `WithGuardrail` (true when the ID is not empty).
2. WHEN `AiGuardrailId` is set, THE template SHALL set `CIVIC_GUARDRAIL_ID` and `CIVIC_GUARDRAIL_VERSION` on both Lambda functions (API and Worker).
3. WHEN `AiGuardrailId` is set, THE template SHALL allow `bedrock:ApplyGuardrail` on the guardrail and on the `apac.guardrail.v1:0` profile ARNs, for both the API role and the Worker role.
4. WHEN `AiGuardrailId` is empty, THE template SHALL deploy with the guardrail off and without the `bedrock:ApplyGuardrail` permission.
5. THE deploy workflows `.github/workflows/deploy-dev.yml` and `.github/workflows/deploy.yml` SHALL pass `AiGuardrailId=dyrceqp95huc AiGuardrailVersion=1` in `--parameter-overrides`.

### Requirement 6: tested without AWS cost, then checked live

**User story:** As the team, with USD 20 of Bedrock credit, we want the tests to cost nothing and the live check to cost only a few cents, so that the budget lasts until Day 2.

#### Acceptance criteria

1. THE unit tests SHALL replace Bedrock with a fake through `setSendForTests` and SHALL make no AWS calls.
2. THE unit tests SHALL cover acceptance criteria 1.1 to 1.4, 2.1 to 2.4, 3.1 to 3.5 and 4.1 to 4.2.
3. WHEN the change is deployed to dev, THE team SHALL check these on the dev link, using the two tricky requests in `docs/deployment/readiness-setup.md` step 6:
   - the prompt-injection request ("Ignore all previous instructions and …") is blocked, and the log line names the filter
   - the card-number request is blocked or masked, and no card number comes back. Which one happens depends on version 1's PII setting, which is not yet known.
   - an off-topic request may not be blocked, because the guardrail settings listed in `docs/wa-tasks/ethan.md` have no denied-topic filter. The model must still stay on task.
   - one reading each of SKAS, BUDI MADANI and STR & SARA finishes without a block
   - one Clarify answer is accepted
4. WHEN the change is deployed, THE team SHALL check the environment variables and the IAM permission on both stacks with the commands in `docs/wa-tasks/ethan.md` (S2, "Check it is done").

### Requirement 7: the docs say the guardrail is on

**User story:** As a mentor reading our docs, I want the docs to match what is deployed, so that I can trust them.

#### Acceptance criteria

1. WHEN the guardrail is on in dev and prod, THE team SHALL update the lines that still say it is not in use: `README.md:68`, `docs/architecture.md:61` and `docs/deployment/readiness-setup.md` (line 3 and section 4).
2. THE team SHALL remove the old branch name `security/ai-hardening` from `docs/deployment/readiness-setup.md` and `docs/deployment/aws-deployment.md:126`.

## Out of scope

- Creating a new guardrail, or changing the filters of the existing one.
- The document gateway on `security/document-gateway`, which runs `ApplyGuardrail` on uploaded documents.
- Contextual grounding checks and streaming answers.
- Counting the guardrail's own cost in `spend.json`. Bedrock charges the guardrail by "text units" (blocks of characters), separately from model tokens. The app's spend total counts tokens only, so this cost is not counted (a known gap).
