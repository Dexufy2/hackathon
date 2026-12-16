# Well-Architected fixes for DPJX: UwU Cialloo (UTS), Civic Zero

Date: 2026-12-16 16:00 MYT · Based on: [initial review](../wa-review.md) · Commit: ac059bf · Account: 086848359830 · Region: ap-southeast-5

The team has three task files: [Ethan](ethan.md), [Razi](razi.md) and [DPJX](dpjx.md). This is the first split. Nothing in the code or in AWS was changed to make it.

## Summary
- Your items: **T3** (Must), the **S3** prod release (Must, Met in code), **S5, C4, O3** (Should), and leading the team's **T4** run
- Must items you close: 1 of the 4 still open (T3). The prod release also makes S3 hold on the live link.
- Start: Step 0 (save your uncommitted Kimi K3 work) and C4 now. Land the Kimi K3 work after Razi's merge. Release and tag last, after Ethan's guardrail.
- Others wait for you: everyone's fixes reach prod only through your release
- Live checks for 14.30 you own: **S3** on the prod link (empty and very long input are refused), and **S1** (the link starts with https)

## Your fixes (in order)
1. **Step 0: Save and land your own work** (setup, effort S)
   - Problem: 8 files of uncommitted Kimi K3 backup work overlap with Razi's merge.
   - Fix: commit them to a branch now, then merge it on top of Razi's PR and resolve the conflicts yourself.
2. **S5: IAM lists only the models we use** (Should, effort S)
   - Problem: the roles allow Sonnet 5.5, which the account refuses and the app does not use.
   - Fix: after the merges, check the IAM list matches `env.ts` exactly (Sonnet 4.6, Haiku 4.5, Nova 2 Lite, Kimi K3).
3. **C4: Model choice note** (Should, effort S)
   - Problem: the blind comparison sits in a git-ignored folder, so nobody can see it.
   - Fix: write a short `docs/model-choice.md` from `apps/api/.data/model-compare/results.md` and commit it.
4. **O3: Kiro spec and prompts in one place** (Should, effort M)
   - Problem: there is no `.kiro/specs/`, and prompts are spread over 10 files.
   - Fix: add a Day 2 spec in `.kiro/specs/`, and move every system prompt into one named file.
5. **S3 and T3: Release to prod, then tag it** (Must, effort S)
   - Problem: prod runs old code (`main` lacks 21 commits), and there is no named last working version.
   - Fix: move everything `development-vercel` → `development` → `main`, check prod, then push the tag `last-working-2026-12-17`.
6. **T4: Lead the three-use recording** (Should, effort S, Day 2 16.15-16.30)

Also needed to pass (other members): S2 (Ethan), T1 and O2 (Razi)

## Safe
| ID | Level | Status | Evidence | Fix | Since last |
|---|---|---|---|---|---|
| S1 | Must | Met | CloudFront `d1rivuayqi1a5o.cloudfront.net` redirects to HTTPS; API on HTTPS | - (show the padlock at 14.30) | first |
| S3 | Must | Met | `issueRoutes.ts:29-34` (empty, 500 chars); `documentService.ts:32` (300,000 chars) | Deploy to prod; caps dda0746, 5a0a088 not on `main` | first |
| S5 | Should | Partial | No `*` actions or admin; unused Sonnet 5.5 model ARNs | Remove Sonnet 5.5 ARNs from both roles | first |

## Stable
| ID | Level | Status | Evidence | Fix | Since last |
|---|---|---|---|---|---|
| T3 | Must | Partial | SAM deploy from `deploy.yml`; no tag, alias or version | Tag the last working `main` commit; add README steps | first |
| T4 | Should | Unknown | No recorded run yet; due 16.15-16.30 on Day 2 | Record three uses, with the time | first |

## Cost-controlled
| ID | Level | Status | Evidence | Fix | Since last |
|---|---|---|---|---|---|
| C4 | Should | Partial | Blind comparison in git-ignored `apps/api/.data/model-compare/results.md` | Commit a short `docs/model-choice.md` | first |

## Documented
| ID | Level | Status | Evidence | Fix | Since last |
|---|---|---|---|---|---|
| O3 | Should | Partial | Commits mostly small; prompts in 10 files; no `.kiro/specs/` | Add a Day 2 Kiro spec; gather prompts in one place | first |

## Full detail

### Step 0: save and land your own work

Your checkout (`development-vercel` at ac059bf) has uncommitted work:

```text
$ git status -sb
## development-vercel...origin/development-vercel
 M apps/api/src/config/env.ts
 M apps/api/src/features/testRuns/judgementIssues.test.ts
 M apps/api/src/features/testRuns/judgementIssues.ts
 M apps/api/src/services/bedrockService.test.ts
 M apps/api/src/services/bedrockService.ts
 M apps/api/src/utils/errorParser.ts
 M infra/template.yaml
 M packages/core/src/types/project.ts
?? .claude/  apps/api/scripts/modelCompare/  apps/web/src/fileNames.test.ts
?? docs/allinject.pdf  docs/reviews/2026-12-08-*.md (6 files)  docs/status-log-2026-12-06.md
?? bash.exe.stackdump  grep.exe.stackdump  lint-out.txt  test-out.txt
```

The work adds the Kimi K3 and Nova 2 Lite backup routes. Examples:
- `env.ts:90`: "Chosen by a blind comparison on the 3 sample policies (Dec 2026): Kimi K3 read more accurately than Sonnet 4.6."
- `env.ts:92-100`: the Kimi K3 model IDs, `noPromptCacheModels`, and `minOutputTokens` of 16,000.
- `template.yaml`: Kimi K3 ARNs on both roles.

**These files overlap with Razi's merge.** His branch changes `bedrockService.ts`, `bedrockService.test.ts`, `env.ts`, `errorParser.ts` and `template.yaml` too.

Steps:
1. `git fetch origin`. GitHub's `development-vercel` is at `69b9a49`, newer than your local `ac059bf`.
2. Commit your work to its own branch now, so it is safe, for example `feat/kimi-backup`. Do not commit the `*.stackdump`, `lint-out.txt` or `test-out.txt` files. Decide whether `docs/allinject.pdf` and `docs/reviews/*` belong in git.
3. While you are in `env.ts`, change the default profile at line 73, `readEnv('AWS_PROFILE', 'civic-zero')`, to `civic-zero-sandbox-193`. The old profile returns "No access". This helps Razi's O2.
4. After Razi's PR is merged into `development-vercel`, merge your branch on top and resolve the conflicts. Keep his 25 s total AI time limit and his plain error messages.
5. Run `npm run lint`, `npm run typecheck` and `npm test`. The tests mock Bedrock (USD 20 budget).
6. Tell Ethan when it is in. His guardrail change goes on top of yours.

### S5: least privilege (Should, Partial)

**What the roles allow today:**

```text
Prod API role civic-zero-ApiFunctionRole-1sPlyXWgiJwL
  inline ApiFunctionRolePolicy1:
    lambda:InvokeFunction  → function:civic-zero-Worker-N2xQXxKAjo1i
    bedrock:InvokeModel    → inference-profile/global.anthropic.claude-sonnet-4-6
                             inference-profile/global.anthropic.claude-sonnet-5-5        ← not used
                             inference-profile/global.anthropic.claude-haiku-4-5-20251001-v1:0
                             inference-profile/global.amazon.nova-2-lite-v1:0
    bedrock:InvokeModel    → the matching foundation-model ARNs (8)
  attached: AWSLambdaBasicExecutionRole (logs),
            civic-zero-AppDataAccess-y90OaXv0OWQg:
              dynamodb Get/Put/Update/Delete/Query → table/civic-zero-State-RRABTMV9MX6N
              s3 GetObject/PutObject/PutObjectTagging → civic-zero-privatedata-uky9olvncsne/users/*
Prod Worker role civic-zero-WorkerRole-wTR1hKIu9bV5: the same InvokeModel lists (4 + 8 ARNs) and the same attached policies
```

There are no `*` actions and no admin or FullAccess policy. The only extra is **Sonnet 5.5**, which this account refuses (`results.md`: "Refused 'not available for this account'"). Kimi K3 is missing from the deployed roles because your template change is not committed yet.

**What the merges do:**
- Razi's c5b6e82 removes the Sonnet 5.5 ARNs.
- Your commit adds the Kimi K3 ARNs.
- Ethan adds `bedrock:ApplyGuardrail`.

After all three, the list should be exactly the models in `env.ts`: Sonnet 4.6, Haiku 4.5, Nova 2 Lite and Kimi K3, plus the guardrail. If you switch back to Sonnet 5.5 when the account allows it, add its ARNs in that same commit.

**Check it is done:**

```sh
aws iam get-role-policy --role-name civic-zero-ApiFunctionRole-1sPlyXWgiJwL \
  --policy-name ApiFunctionRolePolicy1 --profile civic-zero-sandbox-193 \
  --query "PolicyDocument.Statement[].Resource"
```

The output should have no `sonnet-5-5` and one Kimi K3 entry. Do the same for `WorkerRolePolicy1` on the Worker role.

### C4: model choice note (Should, Partial)

**Why it is not Met.** The real comparison exists, but git ignores it:

```text
.gitignore:20                                     apps/api/.data
apps/api/.data/model-compare/results.md           blind-graded comparison (not in git)
docs/reviews/2026-12-08-skas-sample-run.md:80-85  Haiku vs Sonnet cost (untracked)
docs/model-choice.md                              does not exist
```

**Write `docs/model-choice.md`** (about one page). Use the numbers from `results.md`:

| Model | Quality (SKAS / BUDI / STR, 0 is perfect) | Total | Silent errors (critical) | USD per policy | Time per policy |
|---|---|---|---|---|---|
| Kimi K3 | -0.5 / -3 / 0 | -3.5 | 1 (0) | 0.19 | 23-62 s |
| Kimi K3.1 | -0.5 / -3 / -1 | -4.5 | 1 (0) | 0.40 (estimated) | 27-74 s |
| Claude Sonnet 4.6 | -6.5 / -3 / -4.5 | -14 | 4 (2) | 0.05 | 16-19 s |
| Nova 2 Lite | -15 / -11 / -10 | -36 | 13 (6) | 0.01 | 8-9 s |
| Nova Pro | failed / -5 / failed | - | - | 0.025 | ~31 s |

Also include:
- **How it was tested:** the 3 sample policies, the app's own reading prompt, one run per model, graded blind against an answer key written first.
- **What the account cannot call:** Claude Sonnet 5.5, GLM, Grok.
- **The role results (round 3):**
  - Reasoning: Sonnet 4.6 → Kimi K3 is "Acceptable / Good", USD 0.067 → 0.25
  - Fast: Haiku 4.5 → Nova 2 Lite is "Acceptable / Weak"
  - Simulation: Nova 2 Lite → Haiku 4.5 is "Acceptable / Weak"
- **The choice and the reason for each role.**

**Make the note match what `env.ts` actually ships.** Today Sonnet 4.6 reads and Kimi K3 is the backup, but the comment at `env.ts:90` reads as if Kimi K3 was chosen to read. Say which is the main model, which is the backup, and why: cost, speed and throttling against accuracy.

**Done when:** `docs/model-choice.md` is committed and linked from the README.

### O3: commits, prompts in one place, Kiro spec (Should, Partial)

**(a) Commits: mostly fine.** 33 of the last 40 non-merge commits are small and use `type(scope):`. Avoid what happened here:
- the same commit twice: 5a0a088 and 26ee7a6, 4419254 and b5ba6aa
- very large commits: d5b30a2 (141 files) and 2dc450e (32 files, +4,842 lines)

**(b) Prompts are not in one named place.** The system prompts are spread over 10 files:

```text
apps/api/src/services/ai/amendmentProposer.ts:38   SYSTEM
apps/api/src/services/ai/citizenReasoner.ts:23     SYSTEM
apps/api/src/services/ai/citizenSimulator.ts:51    SYSTEM
apps/api/src/services/ai/fixProposer.ts:33         SYSTEM
apps/api/src/services/ai/issueExplainer.ts:31      SYSTEM
apps/api/src/services/ai/policyReader.ts:41,56     READ_SYSTEM, APPLY_SYSTEM
apps/api/src/services/ai/reportWriter.ts:53        SYSTEM_EN
apps/api/src/services/ai/sectionFilter.ts:53       FILTER_SYSTEM
apps/api/src/services/ai/testArchitect.ts:28       SYSTEM
apps/api/src/services/pdfService.ts:64             VISION_SYSTEM   ← outside services/ai/
```

`docs/prompt-lab/README.md:42` says "All AI prompts live in `apps/api/src/services/ai/`", but `VISION_SYSTEM` breaks that.

**Fix:** move every prompt into one named file, for example `apps/api/src/services/ai/prompts.ts`, and import it where needed. `npm run lint` checks the layer rules, so run it. Then update `docs/prompt-lab/README.md:42`. Ethan's and Razi's work does not touch these files.

**(c) Kiro spec: missing.**
- No `.kiro/specs/` folder exists on any branch. `.kiro/` holds only `skills/` (153 files).
- `docs/prompt-lab/README.md:3` says "We don't use Kiro".

**Fix:** create `.kiro/specs/<day2-improvement>/requirements.md`, `design.md` and `tasks.md`. The guardrail (S2) is a good choice for the Day 2 improvement. Agree it with Ethan, since he builds it. Then update line 3 of the prompt-lab README.

**Done when:** one prompts file exists, the lint passes, and a Day 2 spec is in `.kiro/specs/`.

### S3 and T3: release to prod, then name the last working version (Must)

**Why S3 needs a release.** S3 is Met in the code:
- chat question: empty or over 500 characters is refused (`issueRoutes.ts:29-34`)
- Clarify answer: capped at 1,000 characters
- uploads: size limits and a 300,000-character text cap (`documentService.ts:32`, `:83`)

But prod is older than that code:

```text
$ git merge-base --is-ancestor dda0746 origin/main   → NOT in main (upload limits, 300,000-char cap)
$ git merge-base --is-ancestor 5a0a088 origin/main   → NOT in main (Clarify 1,000-char cap)
$ git log --oneline origin/main..ac059bf | wc -l     → 21 commits not on main
Prod Lambdas last changed: 2026-12-16 02:59 UTC
```

If mentors open the prod link at 14.30, they test the old code.

**Why T3 is not Met.** There is nothing named to go back to:

```text
$ git tag -l                                   → (empty)
$ git ls-remote --tags origin                  → (empty)
$ aws lambda list-versions-by-function ...     → $LATEST only
$ aws lambda list-aliases ...                  → (empty)
deploy.yml:25-26  manual dispatch accepts only refs/heads/main
```

**Steps:**
1. Wait for three PRs on `development-vercel`: Razi's merge, your Kimi K3 work and Ethan's guardrail.
2. Push order: `development-vercel` (check on Vercel) → `development` (dev AWS deploy; check `civic-zero-dev`) → `main` (prod deploy by `deploy.yml` after CI). Push only when the gates pass.
3. Check prod: the link opens on https, sign-in works, an empty question is refused, a very long question is refused, and the two guardrail requests are refused (with Ethan).
4. Tag the checked `main` commit. Razi's README "Roll back" section already names this tag:
   ```sh
   git switch main
   git pull
   git tag -a last-working-2026-12-17 -m "Last working version: prod checked at <time>"
   git push origin last-working-2026-12-17
   ```
5. In one sentence for mentors: "To roll back, open a PR that restores tag `last-working-2026-12-17` on `main`; the deploy workflow redeploys it."

**Check it is done:** `git ls-remote --tags origin` shows the tag, and the README Roll back section names the same tag.

**Done when:** prod runs the final code, the tag exists on GitHub, and the README rollback steps match.

### T4: three typical uses after the final update (Should, Unknown)

This is done by the team in the Day 2 buffer (16.15-16.30), after the last deploy. Record the screen with a clock visible:
1. Upload a sample policy (SKAS) and confirm the reading.
2. Run a test, open an issue and ask a question in "Ask about this issue".
3. Write the impact report.

One full run costs about USD 0.08 to 0.24 (`skas-sample-run.md`). Save the recording where mentors can see it.

## Unknown items: what to show us
- T4: the recording or screenshots of the three uses, with the time.

## Questions for DPJX
- S1, S3: which link will mentors open at 14.30: prod, dev, or `civic-zero-dev.vercel.app`?
- Step 0: is `development-vercel` at `69b9a49` part of the final version? This review did not see it.
- S5: will you switch reading back to Sonnet 5.5 before Day 2, or keep Sonnet 4.6 with the Kimi K3 backup?

## History
| Date | Commit | Your Must Met | Your Should Met |
|---|---|---|---|
| 2026-12-16 16:00 | ac059bf | 2/3 (S1 Met, S3 Met, T3 Partial) | 0/4 (S5, C4, O3 Partial; T4 Unknown) |
