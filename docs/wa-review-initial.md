# Well-Architected review: Civic Zero (first review)

Team UwU Cialloo (UTS) · reviewed 16 December 2026, 16:00 · commit ac059bf · account 086848359830 · ap-southeast-5 (Malaysia)

**Must items: 8 of 12 Met (not yet passing) · Should items: 1 of 7 Met**

Open Must items: S2 guardrail not attached, T1 unclear timeout message, T3 no named last working version, O2 no diagram in the README. All four were fixed on 17 December: see [`wa-review.md`](wa-review.md).

## Safe
| ID | Level | Status | What we found |
|---|---|---|---|
| S1 | Must | Met | CloudFront sends every visitor to HTTPS; the API is HTTPS. |
| S2 | Must | Partial | The guardrail existed, but no model call used it yet. |
| S3 | Must | Met | Empty questions refused; 500- and 300,000-character limits. |
| S4 | Must | Met | 307 commits searched: only AWS example keys and fake test values. |
| S5 | Should | Partial | No * actions or admin rights, but unused model permissions remained. |
| S6 | Should | Partial | Screens said "Suggested by AI" but not "may be wrong". |
| S7 | Should | Met | No IAM users; temporary sign-in and deploy roles only. |

## Stable
| ID | Level | Status | What we found |
|---|---|---|---|
| T1 | Must | Partial | The API stopped at 28 s, before the 90 s AI limit, with a vague error. |
| T2 | Must | Met | API Gateway stage: 25 requests per second, burst 50. |
| T3 | Must | Partial | Deployed from code, but no named last working version. |
| T4 | Should | Not yet | Planned for after the final update. |

## Cost-controlled
| ID | Level | Status | What we found |
|---|---|---|---|
| C1 | Must | Met | USD 20 budget with email alerts at 50%, 75% and 100%. |
| C2 | Must | Met | Every model call sets maxTokens. |
| C3 | Must | Met | No EC2, NAT gateway, database server or load balancer. |
| C4 | Should | Partial | A blind comparison was run, but its note was not in the repository. |
| C5 | Should | Partial | No personal data logged, but logs never expired. |

## Documented
| ID | Level | Status | What we found |
|---|---|---|---|
| O1 | Must | Met | 6 CloudWatch alarms with a confirmed email subscription. |
| O2 | Must | Partial | README had no architecture diagram. |
| O3 | Should | Partial | Prompts were spread over 10 files; no Kiro spec yet. |
