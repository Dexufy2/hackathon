# Well-Architected review: Civic Zero (final)

Team UwU Cialloo (UTS) · reviewed 17 December 2026 · account 086848359830 · ap-southeast-5 (Malaysia)

**Must items: 12 of 12 Met · Should items: 7 of 7 Met**

The full checklist, with all evidence inside, is the team's `CA26_UwUCialloo_UTS_Checklist.pdf`. AWS outputs and screenshots are in [`evidence/`](evidence/README.md). Where we started: [`wa-review-initial.md`](wa-review-initial.md).

## Safe
| ID | Level | Status | Evidence |
|---|---|---|---|
| S1 | Must | Met | CloudFront sends every http:// visitor to https:// (both app links). |
| S2 | Must | Met | Guardrail dyrceqp95huc v2 passed on every model call; the app will not start on AWS without it. |
| S3 | Must | Met | Empty and over-long input refused on the server before the AI is called. |
| S4 | Must | Met | Whole Git history searched: no real keys or passwords; .env ignored. |
| S5 | Should | Met | AI function: 4 named models, its own guardrail, its own logs; no * or admin rights. |
| S6 | Should | Met | "Answers are written by AI and may be wrong" shown beside AI answers. |
| S7 | Should | Met | No IAM users or access keys; temporary roles, removed 18 January 2027. |

## Stable
| ID | Level | Status | Evidence |
|---|---|---|---|
| T1 | Must | Met | 90 s AI time limit, 3 retries, plain messages when the AI is slow or down. |
| T2 | Must | Met | API Gateway: 25 req/s on all routes, 2 req/s on AI routes; reserved concurrency. |
| T3 | Must | Met | Git tag last-working-2026-12-17-v5; README rollback steps; drill took 220 s. |
| T4 | Should | Met | 89-second recording of the typical uses, 17 December 22:23. |

## Cost-controlled
| ID | Level | Status | Evidence |
|---|---|---|---|
| C1 | Must | Met | USD 20 whole-account budget; email alerts at 50%, 75%, 100%. |
| C2 | Must | Met | Every model call sets maxTokens. |
| C3 | Must | Met | Serverless only: no EC2, NAT, database server or load balancer. |
| C4 | Should | Met | Models compared blind on 3 sample policies; docs/model-choice.md. |
| C5 | Should | Met | All 11 log groups keep logs 7 days; no personal data logged. |

## Documented
| ID | Level | Status | Evidence |
|---|---|---|---|
| O1 | Must | Met | 11 CloudWatch alarms to SNS; 3 confirmed email subscriptions. |
| O2 | Must | Met | README: purpose, architecture diagram, redeploy and rollback steps. |
| O3 | Should | Met | Prompts in apps/api/src/services/ai/prompts.ts; Kiro spec .kiro/specs/policy-world. |
