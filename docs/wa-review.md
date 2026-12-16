# Well-Architected review: UwU Cialloo (UTS), Civic Zero

Date: 2026-12-16 16:00 MYT · Commit: ac059bf (+ 8 uncommitted files, not scored) · Account: 086848359830 · Region: ap-southeast-5

Civic Zero tests a draft aid policy on synthetic citizens. Models: Sonnet 4.6, Haiku 4.5, Nova 2 Lite (global inference profiles).

## Summary
- Must items: 8 of 12 Met · Passes: Not yet
- Should items: 1 of 7 Met
- Since the last review: first review
- Live checks for 14.30: S1, S2, S3 (mentors try the app); T4 is run by the team

## Who does what
| Member | Task file | Must items | Should items | When |
|---|---|---|---|---|
| Razi | [wa-tasks/razi.md](wa-tasks/razi.md) | T1, O2 | S6; keeps S7, O1 in code | 1st: merge `feat/must-items` |
| DPJX | [wa-tasks/dpjx.md](wa-tasks/dpjx.md) | T3; S3 prod release; S1 at 14.30 | S5, C4, O3; leads T4 | 2nd: Kimi K3 work; last: release and tag |
| Ethan | [wa-tasks/ethan.md](wa-tasks/ethan.md) | S2; C3 screenshot | C5 | C5 now; S2 after Razi and DPJX |

## Top 5 fixes
1. **S2: Attach the guardrail to every model call** (Must, effort M) · Owner: Ethan
   - Problem: guardrail `civic-zero-dev-ai-guardrail` exists, but no model call uses it.
   - Fix: add `guardrailConfig` (ID `dyrceqp95huc`, version 1) in `buildInput` in `bedrockService.ts`, which every call uses. Allow `bedrock:ApplyGuardrail` on it in both roles, then redeploy.
2. **T1: Make the time limit work in the API function** (Must, effort S) · Owner: Razi
   - Problem: the AI limit is 90 s, but the API function stops at 28 s, so "Confirm reading" shows a vague error. Two messages give developer instructions.
   - Fix: merge 4f2467b, c5b6e82 (25 s AI limit) and ea85426 (plain messages) from `feat/must-items`.
3. **T3: Name a last working version** (Must, effort S) · Owner: DPJX
   - Problem: there are no Git tags and no Lambda version or alias, only `$LATEST`.
   - Fix: tag the verified `main` commit (for example `last-working-2026-12-17`), push it, and add "Roll back" steps to the README.
4. **O2: Add a diagram and fix the README** (Must, effort S) · Owner: Razi
   - Problem: the README has no picture. Its run steps use the `civic-zero` profile, which returned "No access" on this machine.
   - Fix: merge the README and `docs/architecture.md` from `feat/must-items`, and change the profile to `civic-zero-sandbox-193`.
5. **S6: Tell users the AI may be wrong** (Should, effort S) · Owner: Razi
   - Problem: screens say "Suggested by AI" but never "may be wrong, please check".
   - Fix: merge the `AiNotice` component (commit 7686c07 on `feat/must-items`).

Also needed to pass: none

## Safe
| ID | Level | Status | Evidence | Fix | Owner | Since last |
|---|---|---|---|---|---|---|
| S1 | Must | Met | CloudFront `d1rivuayqi1a5o.cloudfront.net` redirects to HTTPS; API on HTTPS | - | DPJX (14.30 demo) | first |
| S2 | Must | Partial | Guardrail `dyrceqp95huc` ready; no `guardrailConfig` at `bedrockService.ts:158` | Pass guardrail on every call; add IAM; redeploy | Ethan | first |
| S3 | Must | Met | `issueRoutes.ts:29-34` (empty, 500 chars); `documentService.ts:32` (300,000 chars) | Deploy to prod; caps dda0746, 5a0a088 not on `main` | DPJX | first |
| S4 | Must | Met | 307 commits searched: AWS example keys, fake test values only | - | - | first |
| S5 | Should | Partial | No `*` actions or admin; unused Sonnet 5.5 model ARNs | Remove Sonnet 5.5 ARNs from both roles | DPJX | first |
| S6 | Should | Partial | "Suggested by AI" (`copy.ts:135`); no "may be wrong" | Merge `AiNotice` from `feat/must-items` | Razi | first |
| S7 | Should | Met | No IAM users; SSO plus CodeBuild runner roles | Merge README removal date (18 Jan 2027) | Razi | first |

## Stable
| ID | Level | Status | Evidence | Fix | Owner | Since last |
|---|---|---|---|---|---|---|
| T1 | Must | Partial | 90 s limit, 1 attempt (`bedrockService.ts:92-97`); API function stops at 28 s | Merge 4f2467b, c5b6e82 and ea85426 | Razi | first |
| T2 | Must | Met | Stage `prod` on both APIs: 25 req/s, burst 50 | - | - | first |
| T3 | Must | Partial | SAM deploy from `deploy.yml`; no tag, alias or version | Tag the last working `main` commit; add README steps | DPJX | first |
| T4 | Should | Unknown | No recorded run yet; due 16.15-16.30 on Day 2 | Record three uses, with the time | Team (DPJX leads) | first |

## Cost-controlled
| ID | Level | Status | Evidence | Fix | Owner | Since last |
|---|---|---|---|---|---|---|
| C1 | Must | Met | `civic-zero-monthly-spend` USD 20; email alerts at 50/75/100% | - | - | first |
| C2 | Must | Met | One builder sets `maxTokens` (`bedrockService.ts:158`); caps 700-8192 | - | - | first |
| C3 | Must | Met | ap-southeast-5: no EC2, NAT, RDS, load balancers; spend USD 0.006 | - | Ethan (screenshot) | first |
| C4 | Should | Partial | Blind comparison in git-ignored `apps/api/.data/model-compare/results.md` | Commit a short `docs/model-choice.md` | DPJX | first |
| C5 | Should | Partial | All 5 log groups never expire; no prompts or rows logged | Run readiness-setup step 5 (CLI, SSO); deployer role cannot | Ethan | first |

## Documented
| ID | Level | Status | Evidence | Fix | Owner | Since last |
|---|---|---|---|---|---|---|
| O1 | Must | Met | 6 `civic-zero-readiness-*` alarms; email subscription confirmed | Merge `infra/readiness.yaml` so it lives in code | Razi | first |
| O2 | Must | Partial | README covers what it does and links the deploy guide; no diagram | Merge `feat/must-items` README; fix profile name | Razi | first |
| O3 | Should | Partial | Commits mostly small; prompts in 10 files; no `.kiro/specs/` | Add a Day 2 Kiro spec; gather prompts in one place | DPJX | first |

## Unknown items: what to show us
- C3 (Ethan): `bedrock:ListProvisionedModelThroughputs` was denied. A screenshot of the empty Bedrock "Provisioned Throughput" page settles it.
- T4 (team, DPJX leads): screenshots or a recording of three typical uses after the final update, with the time.

## Questions for the team
- S2, T1, O2 (DPJX): which branch is final? We scored `development` (ac059bf, deployed to `civic-zero-dev`). Prod Lambdas date from 02:59 UTC, and `main` lacks 21 of its commits. `feat/must-items`, `security/document-gateway` and the newer `development-vercel` (69b9a49) were not scored. Uncommitted `bedrockService.ts` changes overlap with `feat/must-items`.
- S1, S3 (DPJX): which link will mentors open at 14.30: prod, dev, or `civic-zero-dev.vercel.app`?
- S2 (Ethan): the `feat/must-items` README says the guardrail is "not in use". Why? Will prod use this "dev" guardrail?

## History
| Date | Commit | Must Met | Should Met |
|---|---|---|---|
| 2026-12-16 16:00 | ac059bf | 8/12 | 1/7 |
