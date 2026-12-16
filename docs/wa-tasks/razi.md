# Well-Architected fixes for Razi: UwU Cialloo (UTS), Civic Zero

Date: 2026-12-16 16:00 MYT · Based on: [initial review](../wa-review.md) · Commit: ac059bf · Account: 086848359830 · Region: ap-southeast-5

The team has three task files: [Ethan](ethan.md), [Razi](razi.md) and [DPJX](dpjx.md). This is the first split. Nothing in the code or in AWS was changed to make it.

## Summary
- Your items: **T1, O2** (Must), **S6** (Should), plus **S7** and **O1**, which are already Met but need your branch merged
- Must items you close: 2 of the 4 still open (S2 Ethan, T1 you, T3 DPJX, O2 you)
- Start: now. You go first, because Ethan and DPJX edit the same files after you.
- Others wait for you: DPJX (adds the Kimi K3 work on top), Ethan (guardrail edits `bedrockService.ts` and `template.yaml`)
- Live checks for 14.30 you own: none (S1, S2, S3 are owned by Ethan and DPJX)
- Almost everything is already written on your branch `feat/must-items`. Your main job is **one clean merge**.

## Your fixes (in order)
1. **T1: Make the AI time limit work in the API function** (Must, effort S)
   - Problem: the AI limit is 90 s, but the API function stops at 28 s, so "Confirm reading" shows a vague error. Two messages give developer instructions.
   - Fix: merge 4f2467b, c5b6e82 and ea85426 from `feat/must-items`. They are already written and tested.
2. **O2: README with a diagram and the right profile** (Must, effort S)
   - Problem: the README has no picture, and its run steps use the `civic-zero` profile, which returns "No access".
   - Fix: merge your README and `docs/architecture.md`. Also fix `.env.example:13`.
3. **S6: Tell users the AI may be wrong** (Should, effort S)
   - Problem: screens say "Suggested by AI" but never "may be wrong".
   - Fix: merge 7686c07 (`AiNotice`).
4. **S7 and O1: keep them in code** (already Met, effort S)
   - Fix: the same merge brings the removal date (18 January 2027) and `infra/readiness.yaml` into `development`.

Also needed to pass (other members): S2 (Ethan), T3 (DPJX)

## Safe
| ID | Level | Status | Evidence | Fix | Since last |
|---|---|---|---|---|---|
| S6 | Should | Partial | "Suggested by AI" (`copy.ts:135`); no "may be wrong" | Merge `AiNotice` (7686c07) | first |
| S7 | Should | Met | No IAM users; SSO plus CodeBuild runner roles | Merge README removal date (18 Jan 2027) | first |

## Stable
| ID | Level | Status | Evidence | Fix | Since last |
|---|---|---|---|---|---|
| T1 | Must | Partial | 90 s limit, 1 attempt (`bedrockService.ts:92-97`); API function stops at 28 s | Merge 4f2467b, c5b6e82 and ea85426 | first |

## Cost-controlled
None for you. C1 to C3 are Met. C4 is DPJX's and C5 is Ethan's.

## Documented
| ID | Level | Status | Evidence | Fix | Since last |
|---|---|---|---|---|---|
| O1 | Must | Met | 6 `civic-zero-readiness-*` alarms; email subscription confirmed | Merge `infra/readiness.yaml` so it lives in code | first |
| O2 | Must | Partial | README covers what it does and links the deploy guide; no diagram | Merge `feat/must-items` README; fix profile name | first |

## Full detail

### Step 1: one pull request from `feat/must-items`

All your fixes are already on `feat/must-items`. It has 9 commits that `development` does not have:

```text
$ git log --oneline ac059bf..origin/feat/must-items
d2f0c89 docs(readme): state why each model is used and that the guardrail is not in use
c5b6e82 fix(infra): set per-Lambda AI timeouts, drop Sonnet 5.5 ARNs, and fix SPA routing
4f2467b feat(ai): enforce total AI timeout and bounded throttle retries
ea85426 fix(api): remove developer instructions from error messages
f9c7a1c fix(infra): create the budget outside CloudFormation and record the real setup state
eff5eb4 docs(readiness): add readiness setup, architecture guide, and updated README
12b9d1d feat(infra): add manual readiness stack for budget, SNS alerts, and alarms
7686c07 feat(web): add reusable AI notice across AI-assisted screens
c3bd425 chore(kiro): add the Lab 3 best-practice review prompt
```

Your branch started at 95300e9. Since then, `development` has changed only these 6 files:

```text
$ git merge-base ac059bf origin/feat/must-items
95300e9458e6f98f00bfff8ead91b4bb33790006
$ git diff --name-only 95300e9 ac059bf
apps/api/src/features/policy/policyRoutes.test.ts
apps/api/src/services/documentService.ts
apps/api/src/services/pdfService.test.ts
apps/api/src/services/pdfService.ts
apps/web/PRODUCT.md
docs/prompt-lab/security-tests.md
```

None of these 6 files is on your branch, so the merge **should have no conflicts**. This is an expectation; nobody has run the merge yet.

**Careful:** on GitHub, `development-vercel` has moved to `69b9a49`, which this review did not see. Fetch first, and check for conflicts against that commit.

Steps:
1. Fetch, then merge your branch onto the newest `development-vercel`:
   ```sh
   git fetch origin
   git switch -c merge/must-items origin/development-vercel
   git merge origin/feat/must-items
   ```
2. Run the gates. The tests mock Bedrock, so they cost nothing:
   ```sh
   npm ci
   npm run lint
   npm run typecheck
   npm test
   ```
3. Open a PR into `development-vercel`. The team's push order is `development-vercel` (Vercel) → `development` (dev AWS) → `main` (prod), and each push happens only when the gates pass.
4. When it is merged and the Vercel preview works, tell DPJX. DPJX moves it on to `development` and `main`.
5. Do not merge the uncommitted Kimi K3 work yourself. DPJX lands it after you (see [DPJX's file](dpjx.md)).

### T1: AI time limit and friendly error (Must, Partial)

**Why it is not Met.** The model call has a time limit, but it is longer than the function it runs in:

```text
apps/api/src/services/bedrockService.ts:59   const REQUEST_TIMEOUT_MS = 90_000;
apps/api/src/services/bedrockService.ts:95   maxAttempts: config.storage === 'aws' ? 1 : 4,
apps/api/src/services/bedrockService.ts:97   requestHandler: { requestTimeout: REQUEST_TIMEOUT_MS, ... }
infra/template.yaml:246                      ApiFunction  Timeout: 28   (API Gateway stops at 29 s)
infra/template.yaml:306                      Worker       Timeout: 900
```

"Confirm reading" calls the AI inside the 28-second API function, not the Worker:

```text
apps/api/src/features/policy/policyRoutes.ts:75     policyRoutes.post('/:id/policy/confirm', ...)
apps/api/src/features/policy/confirmWorkflow.ts:155 const rewritten = await rewriteModel(ready.data.model, calls);
```

So when the AI is slow, the Lambda is killed at 28 s, before the 90 s limit fires. The officer then sees the general "server ran into a problem" line, not "The AI took too long".

Two error messages give developer instructions to officers (`errorParser.ts`, at ac059bf):

```text
:36 auth_expired: 'Your AWS sign-in has expired. Run aws sso login --profile civic-zero, then press Resume.'
:38 model_denied: "This AWS account can't use the AI model yet. Turn on model access in the Amazon Bedrock console, then press Resume."
```

**What your commits already change:**
- **4f2467b** adds a total time limit for each AI request, including retries and waits, and caps throttle retries. In `env.ts` it adds `aiTimeoutMs: readPositiveNumber('CIVIC_AI_TIMEOUT_MS', 90_000)`, with tests in `bedrockService.test.ts`.
- **c5b6e82** sets `CIVIC_AI_TIMEOUT_MS: '25000'` on ApiFunction and `'90000'` on Worker, drops the unused Sonnet 5.5 ARNs, and fixes SPA routing (the CloudFront function now sends every path except `/api` and real files to `index.html`).
- **ea85426** changes the two messages to:
  - `auth_expired`: "The AI service connection expired. Wait a moment, then press Resume. If this continues, contact your Civic Zero administrator."
  - `model_denied`: "The AI service is not available right now. Wait a moment, then press Resume, or contact your Civic Zero administrator."

**Check it is done:**
- `npm test` passes, including `bedrockService.test.ts` and `errorParser.test.ts`.
- After the dev deploy, this should print `"25000"`:
  ```sh
  aws lambda get-function-configuration --function-name civic-zero-dev-ApiFunction-Mxtxmvdkc5Pm \
    --profile civic-zero-sandbox-193 --region ap-southeast-5 \
    --query "Environment.Variables.CIVIC_AI_TIMEOUT_MS"
  ```
- The checklist asks you to "show the message users see". To capture it at no cost, run the app locally with an AWS profile that is not signed in, then start a reading. The friendly "AI service connection expired" message appears. Take a screenshot with the time showing.

**Done when:** `CIVIC_AI_TIMEOUT_MS=25000` is on both API functions (dev and prod), no message tells officers to run commands, and the screenshot is saved.

### O2: README (Must, Partial)

**Why it is not Met:**
- What the app does: yes (`README.md:3-5`).
- How it is built: no picture. The README only links `docs/deployment/aws-deployment.md` (line 23), which has no diagram either.
- How to redeploy: only in the linked guide. The README has no steps of its own.
- A newcomer gets stuck at once: the profile in `README.md:9` and `:12` no longer works.
  ```text
  $ aws sts get-caller-identity --profile civic-zero
  aws: [ERROR]: An error occurred (ForbiddenException) when calling the GetRoleCredentials operation: No access
  ```

**Already on your branch:**
- `README.md`: a mermaid diagram (lines 13-25), a Redeploy section (58) and a Roll back section (71)
- the profile `civic-zero-sandbox-193` (lines 43, 46, 56)
- `docs/architecture.md`: a mermaid flowchart (lines 7-23)

**Still to fix, not on your branch:**
- `.env.example:13` still says `# AWS_PROFILE=civic-zero`. Change it to `civic-zero-sandbox-193`.
- `apps/api/src/config/env.ts:73` defaults to `'civic-zero'`. DPJX changes this, because DPJX is editing `env.ts` anyway.
- Your Roll back section names the tag `last-working-2026-12-17`, which does not exist yet (`git ls-remote --tags origin` is empty). DPJX creates it (T3). Keep the name the same.
- Your README says "Bedrock guardrail (not in use)". That is true today. Ethan updates the line when the guardrail is on.

**Check it is done:** open `README.md` on GitHub on `development` and see the diagram drawn. Then follow "How to run it locally" on a clean clone.

**Done when:** the README on `development` shows the diagram, the Redeploy and Roll back sections, and the working profile name.

### S6: AI notice (Should, Partial)

**Why it is not Met.** AI content is labelled, but nothing says it may be wrong:

```text
apps/web/src/constants/copy.ts:135   suggestedByAi: 'Suggested by AI',
$ rg -n -i 'may be wrong|mistake|double-check|might be wrong' apps/web/src
(only two test names match; no screen text)
```

**On your branch (7686c07):** the new `aiNoticeWords.notice` reads "Answers are written by AI and may be wrong. Check the clause in the original policy." It shows on `AskAboutIssue`, `PrepareScreen`, `ReportPaper`, `AmendmentReview` and `RefineScreen`, and each has tests.

**Done when:** the notice shows on the dev link under the "Ask about this issue" box and on the report.

### S7 and O1: already Met, keep them in code

- **S7:** the account has no IAM users (`aws iam list-users` returned nothing), and deploys run as CodeBuild runner roles. Your README adds the removal date, 18 January 2027, which the checklist asks for. Two old roles, `civic-zero-codebuild-deployer` and `civic-zero-dev-codebuild-deployer`, still exist in the account; your README already says an operator removes them.
- **O1:** live in the account today:
  ```text
  civic-zero-readiness-{dev,prod}-api-lambda-errors     Errors     AWS/Lambda      OK
  civic-zero-readiness-{dev,prod}-worker-lambda-errors  Errors     AWS/Lambda      OK
  civic-zero-readiness-{dev,prod}-apigw-5xx             5XXError   AWS/ApiGateway  OK
  → SNS civic-zero-readiness-alerts, email subscription confirmed (not PendingConfirmation)
  ```
  `infra/readiness.yaml` exists only on your branch. Merging it puts the alarm setup in code. It keeps the email as a parameter, so no real address goes into git. Keep it that way.

## Unknown items: what to show us
- T1: a screenshot of the friendly error message, with the time.

## Questions for Razi
- Step 1: will you merge into `development-vercel` first? That is the team's push order.
- T1: is 25 s right for "Confirm reading" on long policies, or should that step move to the Worker later?

## History
| Date | Commit | Your Must Met | Your Should Met |
|---|---|---|---|
| 2026-12-16 16:00 | ac059bf | 0/2 (T1, O2) | 1/2 (S6 Partial, S7 Met); O1 Met |
