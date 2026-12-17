# Evidence for the readiness check

Every file in this folder, and what it proves. AWS evidence comes from account `086848359830`, region `ap-southeast-5` (Asia Pacific, Malaysia). Times are Malaysia time (MYT) unless marked UTC.

## Index

| File | Item | What it proves | Status |
|---|---|---|---|
| [t1-ai-too-slow.png](t1-ai-too-slow.png) | T1 | Officers see a clear message when the AI takes too long. | Done |
| [t1-ai-unavailable.png](t1-ai-unavailable.png) | T1 | Officers see a clear message when the AI cannot be reached. | Done |
| [c3-provisioned-throughput.png](c3-provisioned-throughput.png) | C3 | The Bedrock console in ap-southeast-5 has no Provisioned Throughput page, so there are no throughput commitments. The CLI check is under [C3](#c3-no-provisioned-throughput). | Done |
| [c5-sample-log.txt](c5-sample-log.txt) | C5 | All 11 log groups keep logs for 7 days, and the production API logs hold no personal data. | Done |
| [o1-alarm-email.png](o1-alarm-email.png) | O1 | A CloudWatch alarm reaches the team by email: the test alert of 17 December 2026, 00:46 MYT, arrived naming the alarm and the test reason. Test alarm details are under [O1](#o1-alarm-email). | Done |
| [t3-rollback-drill.md](t3-rollback-drill.md) | T3 | Timed re-deploy of the last known-good commit on the dev stack: healthy again 220 s after the start, data unchanged. | Done |
| [bm-report/](bm-report/) | Day 2 | The Report step in English before and after, in Bahasa Malaysia, on a phone, and its Bahasa Malaysia A4 print preview. Local run with the e2e mocks; the summaries in these shots are mock text, not AI output. Spec: [bm-impact-report](../../.kiro/specs/bm-impact-report/requirements.md). | Done |
| `t4-prod-uses/` | T4 | Three signed-in uses of the live site after the production release. | Waiting for the owner's prod recordings |

## T1: what officers see when the AI fails

Taken on 16 December 2026 on a local copy of the app, from code that will be merged with this file. No AWS call was made.

| Screenshot | Time (MYT) | How it was triggered |
|---|---|---|
| [AI too slow](t1-ai-too-slow.png) | 16:41:25 | API started with `AWS_PROFILE=not-signed-in-demo CIVIC_AI_TIMEOUT_MS=1` |
| [AI not reachable](t1-ai-unavailable.png) | 16:41:39 | API started with `AWS_PROFILE=not-signed-in-demo` |

To show it again: start the API with those settings, upload a sample policy and press **Prepare policy**.

## C3: no provisioned throughput

**Screenshot** (16 December 2026, 23:10): Bedrock console, region Asia Pacific (Malaysia). The **Infer** menu lists only *Inference profiles* and *Batch inference*. There is no *Provisioned Throughput* page to buy from.

**CLI check** (17 December 2026, 00:46):

```console
$ aws bedrock list-provisioned-model-throughputs --profile civic-zero-sandbox-193 --region ap-southeast-5
aws: [ERROR]: An error occurred (AccessDeniedException) when calling the ListProvisionedModelThroughputs operation: Your account is not authorized to invoke this API operation.
```

AWS returns this error at the account level. It is not a missing IAM permission: an IAM refusal names the role and action, and `aws bedrock list-guardrails` works with the same sign-in. AWS does not offer Provisioned Throughput to this account in this region, so none can exist or be bought. The app calls Bedrock on demand only.

## C5: log retention and a sample log line

See [c5-sample-log.txt](c5-sample-log.txt). It was captured on 17 December 2026 at 10:23 MYT and holds:

- the `describe-log-groups` table: all 11 log groups in the region keep logs for 7 days;
- one production API log line from `/aws/lambda/civic-zero-api` (a Lambda `REPORT` line with timing and memory only);
- the latest production API log stream (`2026/12/17/civic-zero-ApiFunction-n1ENbrU5f6UP[$LATEST]4b3bc07b410846b4834061fa5228051d`): 13 events, all Lambda platform lines, none from the app.

The file was checked for email addresses, NRIC numbers, tokens, access keys and citizen data. None were found.

## O1: alarm email

The alerts stack `civic-zero-readiness` (template: `infra/readiness.yaml`) has 11 alarms. Each sends an email through the alert-email function, and a separate alarm (`alert-email-failed`) watches that function.

Test run on 17 December 2026:

| Time (MYT) | Event |
|---|---|
| 00:46:10 | `civic-zero-readiness-dev-worker-lambda-errors` set to ALARM by hand, reason `Readiness test: WA readiness proof test` |
| 00:46:10 | CloudWatch ran the alert-email function: "Successfully executed Lambda action" |
| 00:46:45 | The alarm went back to OK by itself |

The email's subject is `[TEST] Civic Zero alert: test website needs attention`. `o1-alarm-email.png` is a screenshot of that email from the owner's inbox, with email addresses hidden.

To run the test again:

```sh
aws cloudwatch set-alarm-state --profile civic-zero-sandbox-193 --region ap-southeast-5 \
  --alarm-name civic-zero-readiness-dev-worker-lambda-errors \
  --state-value ALARM --state-reason "Readiness test: WA readiness proof test"
```

A reason that starts with `Readiness test` marks the email as a test.
