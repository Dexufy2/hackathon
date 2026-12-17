# Implementation plan: guardrail on every model call

> **Status: Tasks 1–10 and 12 completed in code and workflows (16–17 December 2026); Tasks 11 and 13 remain open for Ethan's live post-deploy verification pass.**
>
> Core v1 commits: `40bba57`, `fc341c3`, `89f1756` (16 December 2026, PR #40 `eb67c81` → `main` `bf499b3`).
> WA-10 infrastructure commits: `828828d`, `8f0f9c2` (17 December 2026, PR #43 `74ca233`).
> WA-10 API commits: `269df69`, `c16c5a3` (17 December 2026). Production was released from `main` at `91bf7c7` (tag `last-working-2026-12-17-v3`).

- [x] 1. Start from the latest `development-vercel` *(16 Dec 2026, PR #40 `eb67c81`)*
  - Branched and built after `apps/api/src/services/ai/prompts.ts` was in place.
  - _Requirements: none (setup)_

- [x] 2. Write the guardrail tests *(16 Dec 2026 `40bba57`, `89f1756`; extended 17 Dec 2026 `269df69`, `c16c5a3`)*
  - [x] 2.1 `apps/api/src/services/bedrockService.guardrail.test.ts` and `bedrockService.test.ts` (`40bba57`, `89f1756`, `269df69`): covers `config.guardrail`, `guardrailConfig` on first try, malformed-answer retry, retry without cache points, and backup failover; `promptBlocks` ordering and blank officer text; `blocked` with no retry/failover; `blockedFilters` log line without matched text; masked-PII pass-through; and guardrail cost accounting.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 2.3, 2.4, 3.1, 3.2, 3.3, 4.1, 4.2, 6.1, 6.2_
  - [x] 2.2 Ask AI officer-text isolation (`40bba57`, `269df69`): verified in `apps/api/src/services/bedrockService.guardrail.test.ts` for `answerAboutIssue` (question inside `guardContent`, clause and journeys unguarded) and `guardrailService.test.ts` for `OUTPUT` screening.
    - _Requirements: 2.1, 2.3_
  - [x] 2.3 Policy reader officer-text isolation (`40bba57`, `269df69`): verified in `apps/api/src/services/bedrockService.guardrail.test.ts` for `applyAnswers` (Clarify answers guarded, clauses/rules/confirm unguarded), `rereadClauses` (edited clauses guarded), and `readClauses` (fixed request line only).
    - _Requirements: 2.2, 2.3, 2.4, 2.6_
  - [x] 2.4 Sync HTTP `422` tests (`89f1756`): `apps/api/src/features/issues/issueRoutes.test.ts` and `apps/api/src/features/policy/policyRoutes.test.ts` verify `kind: 'blocked'` returns HTTP `422` with the plain message.
    - _Requirements: 3.4_
  - [x] 2.5 AWS question job test (`89f1756`): `apps/api/src/features/issues/issueRoutes.test.ts` tests `answerJob` in `issueWorkflow.ts` and asserts it emits `{ type: 'failed', kind: 'blocked', message }`.
    - _Requirements: 3.5_

- [x] 3. Add the guardrail config *(16 Dec 2026 `40bba57`, `89f1756`; fail-closed 17 Dec 2026 `269df69`)*
  - `apps/api/src/config/env.ts` and `env.test.ts`: added `config.guardrail` (`id`, `version`, `enabled`) and fail-closed `requireGuardrail` on AWS Lambda.
  - `.env.example` (`89f1756`): added commented `CIVIC_GUARDRAIL_ID` and `CIVIC_GUARDRAIL_VERSION`.
  - _Requirements: 1.4, 1.5_

- [x] 4. Attach the guardrail in `buildInput` *(16 Dec 2026 `40bba57`; cost accounting 17 Dec 2026 `269df69`)*
  - `apps/api/src/services/bedrockService.ts`: added `OfficerText`, `Prompt`, `promptText`, `promptBlocks`, `guardrailConfig` in `buildInput`, `promptText` counting in `estimateReservedInputTokens`, and guardrail text-unit cost accounting.
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 2.3, 2.4_

- [x] 5. Add the `blocked` error kind *(16 Dec 2026 `40bba57`, `89f1756`; standalone service 17 Dec 2026 `269df69`, `c16c5a3`)*
  - `apps/api/src/utils/errorParser.ts` and `errorParser.test.ts`: added `'blocked'` to `ErrorKind` and `ThrownKind` exclusion.
  - `apps/api/src/services/bedrockService.ts` and `guardrailService.ts`: added `BLOCKED`, `guardrailFindings`, `blockedFilters`, `guardrail_intervened` handling in `askOnce` without adding `'blocked'` to `OUTAGE_KINDS`, and chunked `ApplyGuardrail` screening.
  - _Requirements: 3.1, 3.2, 3.3, 3.6, 4.1, 4.2_

- [x] 6. Return HTTP `422` for a blocked request *(16 Dec 2026 `40bba57`)*
  - Added `blocked: 422` to `STATUS_BY_KIND` in `issueRoutes.ts`, `policyRoutes.ts`, and `revisionRoutes.ts`.
  - _Requirements: 3.4, 3.5_

- [x] 7. Send officer text in `guardContent` and screen uploads/outputs *(16 Dec 2026 `40bba57`; extended 17 Dec 2026 `269df69`, `c16c5a3`)*
  - `apps/api/src/services/ai/issueExplainer.ts`: passes `{ officer: input.question }` and screens `answer` (`OUTPUT`).
  - `apps/api/src/services/ai/policyReader.ts`: `describeAnswer` passes `{ officer: question.answer.text }` for Clarify answers, and `buildRereadPrompt` passes `{ officer: clause.text }` for edited clauses (D2).
  - `apps/api/src/services/documentService.ts` and `reportWriter.ts`: run `screenWithGuardrail` (`INPUT` prompt-attack pre-scan on uploads; `OUTPUT` high-confidence content screening on reports).
  - Resolved D1 fixed `Request: ${purpose}.` line implemented in `bedrockService.ts` `promptBlocks`.
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_

- [x] 8. Turn on the guardrail in the SAM template *(16 Dec 2026 `fc341c3`; hardened to fail-closed v2 on 17 Dec 2026 `828828d`)*
  - `infra/template.yaml`: added `AiGuardrailId` (fail-closed pattern `^[a-z0-9]{12}$`, default `dyrceqp95huc`), `AiGuardrailVersion` (default `'2'`), `Globals` env vars `CIVIC_GUARDRAIL_ID` and `CIVIC_GUARDRAIL_VERSION`, and `bedrock:ApplyGuardrail` on `WorkerRole` (`ApiFunctionRole` had it until `e717ff2`) for the guardrail and 10 APAC `guardrail-profile/apac.guardrail.v1:0` ARNs.
  - _Requirements: 5.1, 5.2, 5.3, 5.4_

- [x] 9. Pass the guardrail ID and version in both deploy workflows *(16 Dec 2026 `fc341c3`; upgraded to v2 on 17 Dec 2026 `8f0f9c2`)*
  - `.github/workflows/deploy-dev.yml` and `.github/workflows/deploy.yml`: pass `AiGuardrailId=dyrceqp95huc AiGuardrailVersion=2` in `--parameter-overrides`.
  - _Requirements: 5.5_

- [x] 10. Run local checks and merge through release branches *(16 Dec 2026, PR #40 `eb67c81`, `0bbad48`, PR #42 `bf499b3`)*
  - `npm run lint`, `npm run typecheck`, and `npm test` passed in CI; v1 merged `development-vercel` → `development` → `main`.
  - _Requirements: 6.1, 6.2_

- [ ] 11. Live check on dev — **OPEN for Ethan (final post-deploy pass)** *(incurs small Bedrock cost)*
  - Note: Guardrail `dyrceqp95huc` v2 policy configuration (4 Denied Topics, 6 Content Filters, `PROFANITY` word list, 8 PII entities + `malaysian-nric` regex set to `ANONYMIZE`, grounding `null`) was verified read-only on 17 December 2026.
  - Remaining checks for Ethan after WA-10 deploys to `civic-zero-dev`:
    - Verify `CIVIC_GUARDRAIL_ID=dyrceqp95huc`, `CIVIC_GUARDRAIL_VERSION=2`, and `bedrock:ApplyGuardrail` IAM on `civic-zero-dev` Lambda functions.
    - Run the two tricky requests in "Ask about this issue" (`docs/deployment/readiness-setup.md` step 6): prompt-injection + medical off-topic request blocked with filter-only log line; synthetic NRIC + test card + `officer@example.com` blocked or anonymised without echo.
    - Confirm SKAS, BUDI MADANI, and STR & SARA each read cleanly without false-positive blocks, and confirm one Clarify answer.
    - Record live Kimi K3 failover smoke confirmation alongside time, results, and cost.
  - _Requirements: 6.3, 6.4_

- [x] 12. Update the documentation *(16 Dec 2026 `fc341c3`; updated to v2 on 17 Dec 2026)*
  - `README.md`, `docs/architecture.md`, `docs/deployment/aws-deployment.md`, and `docs/deployment/readiness-setup.md` document Guardrail `dyrceqp95huc` v2, its coverage, and removed the old `security/ai-hardening` branch reference (`fc341c3`).
  - _Requirements: 7.1, 7.2_

- [ ] 13. Post-release production verification — **OPEN for Ethan (final T4 pass)** *(incurs small Bedrock cost)*
  - After the WA-10 production release to `main`, verify Lambda environment variables (`CIVIC_GUARDRAIL_ID`, `CIVIC_GUARDRAIL_VERSION=2`) and IAM on `civic-zero` (`ApiFunction` / `Worker`), run the two tricky requests on the production link, and record T4 proof in `docs/evidence/`.
  - _Requirements: 5.2, 5.3, 6.4_
