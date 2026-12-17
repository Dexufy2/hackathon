# Well-Architected review: UwU Cialloo (UTS), Civic Zero

Date: 2026-12-17 13:20 MYT · Commit: prod `main` 24b810a (deployed 10:58) · dev `development` a860c77, same files as `development-vercel` 95cc37d (deployed 12:29) · 3 uncommitted files, not scored · Account: 086848359830 · Region: ap-southeast-5

Civic Zero tests a draft aid policy on synthetic citizens. Models: Sonnet 4.6, Haiku 4.5, Nova 2 Lite; backup Kimi K3 (global inference profiles).

## Summary
- Must items: 12 of 12 Met on prod and dev · Passes: Yes
- Should items: 6 of 7 Met on prod and dev (T4 still to do)
- Since the last review: 9 improved (S2, S5, S6, T1, T3, C4, C5, O2, O3), none worse
- Prod and dev score the same. Infra, workflows and AI code are identical; only feature code differs (dev has 46 more commits, such as Policy World).
- Live checks for 14.30: S1, S2, S3 (mentors try the app); T4 is run by the team

## Who does what
| Member | Task file | Must items | Should items | When |
|---|---|---|---|---|
| DPJX | [wa-tasks/dpjx.md](wa-tasks/dpjx.md) | T3 re-tag after final release | Leads T4; S6 sidebar notice | Now to 16.30 |
| Ethan | [wa-tasks/ethan.md](wa-tasks/ethan.md) | C1 spend watch | - | Now to 16.30 |
| Razi | [wa-tasks/razi.md](wa-tasks/razi.md) | - | Joins T4 | 16.15-16.30 |
| Darren | `wa-tasks/darren.md` (not committed yet) | - | Joins T4 | 16.15-16.30 |

## Top 5 fixes
1. **T4: Record three typical uses** (Should, effort S) · Owner: team, DPJX leads. After the final release, record three uses on the link mentors use, with the time, in `docs/evidence/t4-prod-uses/`.
2. **C1: Watch the AI spend** (Must, already Met, effort S) · Owner: Ethan. USD 12.48 of 20 is used. Run no extra live AI tests or model comparisons before 16.30.
3. **T3: Tag the final release** (Must, already Met, effort S) · Owner: DPJX. Tag the final `main` commit `last-working-2026-12-17-v4`. Then update `README.md:72-80`.
4. **S6: Finish the sidebar notice** (Should, already Met, effort S) · Owner: DPJX. Commit and push the AppShell notice. Push it development-vercel → development → main.
5. **Commit `docs/wa-tasks/darren.md`** (setup, effort S) · Owner: DPJX. It is untracked, so the team cannot see it.

Also needed to pass: none

## Safe
| ID | Level | Status | Evidence | Fix | Owner | Since last |
|---|---|---|---|---|---|---|
| S1 | Must | Met | Both CloudFront links: HTTP 301 to HTTPS, HTTPS 200 | - | DPJX (14.30 demo) | same |
| S2 | Must | Met | `bedrockService.ts:271-273`; Lambdas use `dyrceqp95huc` v2; prompt-attack HIGH | - | Ethan | improved |
| S3 | Must | Met | `issueRoutes.ts:32-33` (empty, 500); `documentService.ts:104` (300,000) | - | DPJX | same |
| S4 | Must | Met | 466 commits: only AWS example keys (AKIA…EXAMPLE), fake test values | - | - | same |
| S5 | Should | Met | Worker: 4 models, own guardrail, logs; no `*`, no Sonnet 5.5 | - | DPJX | improved |
| S6 | Should | Met | `AiNotice`; "may be wrong" (`copy.ts:246` dev, `:239` prod) | Sidebar notice in progress, uncommitted | DPJX | improved |
| S7 | Should | Met | `list-users` empty; SSO only; removal 18 Jan 2027 (`README.md:68`) | - | - | same |

## Stable
| ID | Level | Status | Evidence | Fix | Owner | Since last |
|---|---|---|---|---|---|---|
| T1 | Must | Met | 25 s API, 90 s Worker; retries 1/2/4 s; plain messages (`errorParser.ts:40-44`) | - | Razi | improved |
| T2 | Must | Met | Stage `prod` on both APIs: 25 req/s, burst 50; reserved concurrency | - | - | same |
| T3 | Must | Met | SAM deploy from workflows; tag `last-working-2026-12-17-v3`; `README.md:70-86` | Re-tag final `main`; update README | DPJX | improved |
| T4 | Should | Missing | No `docs/evidence/t4-prod-uses/`; `evidence/README.md:15` says waiting | Record three uses, with the time | Team (DPJX leads) | same (still to do) |

## Cost-controlled
| ID | Level | Status | Evidence | Fix | Owner | Since last |
|---|---|---|---|---|---|---|
| C1 | Must | Met | `civic-zero-monthly-spend` USD 20; email 50/75/100%; USD 12.48 used | No extra live AI tests | Ethan | same |
| C2 | Must | Met | Every call sets `maxTokens` (`bedrockService.ts:265`) | - | - | same |
| C3 | Must | Met | No EC2, NAT, RDS, load balancers; `c3-provisioned-throughput.png` | Confirm WAF `Firewall-JxdDo0FOzhGS` (monthly fee) | Ethan | same |
| C4 | Should | Met | `docs/model-choice.md` (f4589f0, 18b8b0c) | - | DPJX | improved |
| C5 | Should | Met | All 11 log groups: 7 days; logs name only (`errorParser.ts:73`) | - | Ethan | improved |

## Documented
| ID | Level | Status | Evidence | Fix | Owner | Since last |
|---|---|---|---|---|---|---|
| O1 | Must | Met | 11 alarms → alert Lambda → SNS; 3 emails confirmed | - | Razi | same |
| O2 | Must | Met | `README.md`: purpose (3-5), diagram (13-24), redeploy (57-68) | - | Razi | improved |
| O3 | Should | Met | Prompts in `ai/prompts.ts`; `.kiro/specs/guardrail-every-call`; small commits | - | DPJX | improved |

## Unknown items: what to show us
- None Unknown. C3 is closed by the screenshot and the account-level refusal of `ListProvisionedModelThroughputs`.
- T4 (Missing, team): screenshots or a recording of three typical uses after the final update, with the time.

## Questions for the team
- S1, S3 (DPJX): which link will mentors open at 14.30? Prod (`main` 24b810a) lacks Policy World. Dev (CloudFront) has it. `civic-zero-dev.vercel.app` does not: Vercel deploys are rate-limited since 12:44 and it still serves 4d11770.
- C1 (Ethan): about USD 10 of Bedrock spend is outside the app ledgers (prod USD 0.07, dev USD 2.78). Were these local runs or model comparisons? The app caps (prod 10, dev 8) allow more than the USD 7.52 left.
- C3 (Ethan): the prod WAF web ACL has a fixed monthly fee. Is it kept on purpose?

## History
| Date | Commit | Must Met | Should Met |
|---|---|---|---|
| 2026-12-17 13:20 | prod 24b810a · dev a860c77 (= 95cc37d) | 12/12 | 6/7 |
| 2026-12-16 16:00 | ac059bf | 8/12 | 1/7 |
