# Implementation plan: guardrail on every model call

> **Draft by DPJX for Ethan to review.** Ethan owns the build. Read `requirements.md` and `design.md` first. Before task 3, decide D1, D2 and D3 in `design.md`.
>
> Rules for every task:
> - Make one small commit per task with a `type(scope):` message, and never the same commit twice.
> - The tests fake Bedrock, so they cost nothing.
> - Only task 11 calls AWS.

- [ ] 1. Start from the latest `development-vercel`
  - `git fetch origin`, then branch from `origin/development-vercel` (at least `347d297`), for example `feat/guardrail-every-call`.
  - Check that the prompt move (O3, `apps/api/src/services/ai/prompts.ts`) has landed. If it has not, agree the order with DPJX, because both tasks edit `issueExplainer.ts` and `policyReader.ts`.
  - _Requirements: none (setup)_

- [ ] 2. Write the failing tests first
  - [ ] 2.1 `apps/api/src/services/bedrockService.test.ts`: a new `describe('guardrail')`. Use `vi.resetModules()` and `vi.stubEnv('CIVIC_GUARDRAIL_ID', 'dyrceqp95huc')` before `await import('./bedrockService.js')`, as at lines 222-245. Test these:
    - `guardrailConfig` is present on the first try, the malformed-answer retry, the retry without cache points and a backup-route request
    - there is no `guardrailConfig` when no ID is set
    - `officerText` is sent as the last block, inside `guardContent`, and not in the plain text
    - `stopReason: 'guardrail_intervened'` gives kind `blocked`, with one `send` call and no backup switch
    - the block log line has the filter name and no officer text
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 2.3, 2.4, 3.1, 3.2, 3.3, 4.1, 4.2, 6.1, 6.2_
  - [ ] 2.2 `apps/api/src/services/ai/issueExplainer.test.ts`: the question is passed as `officerText` and is not in `prompt`.
    - _Requirements: 2.1, 2.3_
  - [ ] 2.3 `apps/api/src/services/ai/policyReader.test.ts`: `applyAnswers` passes the Clarify answers as `officerText`, and the clause text stays in `prompt`. Add a test for `rereadClauses` if D2 says to check it.
    - _Requirements: 2.2, 2.3, 2.4, 2.6_
  - [ ] 2.4 `apps/api/src/features/issues/issueRoutes.test.ts` and `apps/api/src/features/policy/policyRoutes.test.ts`: kind `blocked` returns HTTP 422 (the local path).
    - _Requirements: 3.4_
  - [ ] 2.5 A new test for the question job in `apps/api/src/features/issues/issueWorkflow.ts`: a blocked question emits a failed event with the kind `blocked` and the plain message. On AWS the question runs as this job, so this is the path the mentors will use.
    - _Requirements: 3.5_
  - Run `npm test` and check that the new tests fail for the right reason.

- [ ] 3. Add the guardrail config
  - `apps/api/src/config/env.ts`: add the `guardrail` block after line 111 (design section 1).
  - `.env.example`: add the two commented lines (design section 1).
  - _Requirements: 1.4, 1.5_

- [ ] 4. Attach the guardrail in `buildInput`
  - `apps/api/src/services/bedrockService.ts`:
    - add `officerText` to `JsonRequest` (lines 37-53)
    - add the `guardContent` block after line 180
    - add `...guardrailSettings()` to the object returned at lines 182-191, with the helper just below `buildInput` (design section 3)
    - add `officerText` to the byte count in `estimateReservedInputTokens` (lines 203-218), so the spend reservation still counts it
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 2.3, 2.4_

- [ ] 5. Add the `blocked` error kind
  - `apps/api/src/utils/errorParser.ts`: add `'blocked'` to `ErrorKind` (lines 5-13), and to the never-thrown comment and `Exclude` (lines 16-18).
  - `apps/api/src/services/bedrockService.ts`:
    - add the `BLOCKED` message next to `CUT_OFF` (lines 63-64)
    - add the `guardrail_intervened` check in `askOnce` after line 442
    - add the `logBlock` helper below `askOnce` (design section 5)
    - do **not** add `blocked` to `OUTAGE_KINDS` (line 78)
  - _Requirements: 3.1, 3.2, 3.3, 3.6, 4.1, 4.2_

- [ ] 6. Return HTTP 422 for a blocked request
  - Add `blocked: 422` to `STATUS_BY_KIND` in these files:
    - `apps/api/src/features/issues/issueRoutes.ts` (lines 16-19)
    - `apps/api/src/features/policy/policyRoutes.ts` (lines 19-41)
    - `apps/api/src/features/revisions/revisionRoutes.ts` (lines 13-16)
  - _Requirements: 3.4, 3.5_

- [ ] 7. Send officer text as `officerText`
  - `apps/api/src/services/ai/issueExplainer.ts`: `buildPrompt` no longer adds the question, and `answerAboutIssue` passes `officerText: input.question`.
  - `apps/api/src/services/ai/policyReader.ts`: `buildApplyPrompt` and `describeAnswer` move the answers into one `officerText` block, and `applyAnswers` passes it.
  - `rereadClauses` and every other call: follow D1 and D2 (design, "Decisions for Ethan").
  - Then run `npm test`: the tests from task 2 should pass.
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_

- [ ] 8. Turn on the guardrail in the template
  - `infra/template.yaml` (insert points in design section 8):
    - parameters `AiGuardrailId` and `AiGuardrailVersion`
    - condition `WithGuardrail`
    - the two `Globals` environment variables
    - the `bedrock:ApplyGuardrail` statement on both `ApiFunction` and `Worker`
  - Copy only these parts from `security/document-gateway`, not its model lists.
  - Run `sam validate --lint`, if it is installed.
  - _Requirements: 5.1, 5.2, 5.3, 5.4_

- [ ] 9. Pass the guardrail ID in both deploy workflows
  - `.github/workflows/deploy-dev.yml` line 93 and `.github/workflows/deploy.yml` line 93: add `AiGuardrailId=dyrceqp95huc AiGuardrailVersion=1` to `--parameter-overrides`, just before the `\` at the end of the line (exact lines in design section 9).
  - Remember: the automatic dev deploy runs the workflow file from `main`. Until this reaches `main`, run "Deploy Civic Zero Development" by hand on `development`.
  - _Requirements: 5.5_

- [ ] 10. Run all checks locally
  - `npm run lint`, `npm run typecheck`, `npm test`. All must pass.
  - Open a PR into `development-vercel`. After review, follow the push order: `development-vercel` → `development` → `main`.
  - _Requirements: 6.1, 6.2_

- [ ] 11. Live check on dev (costs a few cents)
  - Check the environment variables and IAM with the two commands in `docs/wa-tasks/ethan.md` (S2, "Check it is done").
  - Type the two tricky requests in "Ask about this issue" (`docs/deployment/readiness-setup.md` step 6):
    - the prompt-injection request must be blocked with the plain message, and the log line must name the filter
    - the card-number request must be blocked or masked, with no card number in the answer
    - an off-topic request may pass the guardrail, but the answer must stay on task
  - Read SKAS, BUDI MADANI and STR & SARA once each. None may be blocked.
  - Confirm one Clarify answer.
  - Answer the open questions in `design.md`: one short call per model (Sonnet 4.6, Haiku 4.5, Nova 2 Lite, Kimi K3) with `guardrailConfig`, PDF `document` blocks, `guardContent` after a cache point, and version 1's word and PII settings.
  - Write down the time, the results and the cost.
  - _Requirements: 6.3, 6.4_

- [ ] 12. Update the docs
  - `README.md:68`, `docs/architecture.md:61`, `docs/deployment/readiness-setup.md` (line 3 and section 4): say that the guardrail is on, and say what it checks (decision D1).
  - Remove the old branch name `security/ai-hardening` from `docs/deployment/readiness-setup.md` and `docs/deployment/aws-deployment.md:126`.
  - _Requirements: 7.1, 7.2_

- [ ] 13. After DPJX's prod release, check prod
  - Run the same environment and IAM commands on `civic-zero-ApiFunction-n1ENbrU5f6UP` and `civic-zero-ApiFunctionRole-1sPlyXWgiJwL`. Then type the two tricky requests on the prod link and check them as in task 11.
  - _Requirements: 5.2, 5.3, 6.4_
