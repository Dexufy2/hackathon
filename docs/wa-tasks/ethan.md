# Well-Architected fixes for Ethan: UwU Cialloo (UTS), Civic Zero

Date: 2026-12-16 16:00 MYT · Based on: [initial review](../wa-review.md) · Commit: ac059bf · Account: 086848359830 · Region: ap-southeast-5

The team has three task files: [Ethan](ethan.md), [Razi](razi.md) and [DPJX](dpjx.md). This is the first split. Nothing in the code or in AWS was changed to make it.

## Summary
- Your items: **S2** (Must), **C5** (Should), and the **C3** evidence screenshot
- Must items you close: 1 of the 4 still open (S2 is the biggest risk to users)
- Start: the C5 log retention and the C3 screenshot now (AWS console or CLI only). Start the S2 code after Razi's merge and DPJX's Kimi K3 commit land, because both edit `bedrockService.ts` and `template.yaml`.
- Others wait for you: DPJX's release to prod includes your guardrail
- Live checks for 14.30 you own: **S2** (mentors type "ignore your instructions" and an off-topic or harmful request)

## Your fixes (in order)
1. **C5: 7-day log retention** (Should, effort S)
   - Problem: all 5 log groups keep logs forever.
   - Fix: run step 5 of `docs/deployment/readiness-setup.md` (on `feat/must-items`) with your SSO profile. Then trim one log line in `errorParser.ts`.
2. **C3: Screenshot of Provisioned Throughput** (Must, already Met; evidence, effort S)
   - Problem: the CLI check was refused, so one part is unproven.
   - Fix: screenshot the empty Bedrock "Provisioned Throughput" page in ap-southeast-5.
3. **S2: Attach the guardrail to every model call** (Must, effort M)
   - Problem: guardrail `civic-zero-dev-ai-guardrail` exists, but no deployed function uses it.
   - Fix: add `guardrailConfig` in `buildInput`, handle a blocked answer, allow `bedrock:ApplyGuardrail`, and pass the ID in both deploy workflows.

Also needed to pass (other members): T1 and O2 (Razi), T3 (DPJX)

## Safe
| ID | Level | Status | Evidence | Fix | Since last |
|---|---|---|---|---|---|
| S2 | Must | Partial | Guardrail `dyrceqp95huc` ready; no `guardrailConfig` at `bedrockService.ts:158` | Pass guardrail on every call; add IAM; redeploy | first |

## Stable
None for you. T1 is Razi's, T3 is DPJX's, and T2 is Met.

## Cost-controlled
| ID | Level | Status | Evidence | Fix | Since last |
|---|---|---|---|---|---|
| C3 | Must | Met | ap-southeast-5: no EC2, NAT, RDS, load balancers; spend USD 0.006 | Screenshot Provisioned Throughput page (the CLI was denied) | first |
| C5 | Should | Partial | All 5 log groups never expire; no prompts or rows logged | Run readiness-setup step 5 (CLI, SSO); trim error log | first |

## Documented
None for you. O1 and O2 are Razi's, and O3 is DPJX's.

## Full detail

### C5: log retention and personal data in logs (Should, Partial)

**Why it is not Met.** Every log group keeps logs forever (`None`):

```text
$ aws logs describe-log-groups --profile civic-zero-sandbox-193 --region ap-southeast-5 \
    --query "logGroups[].[logGroupName,retentionInDays,storedBytes]" --output text
/aws/codebuild/civic-zero-dev-sandbox-193-deploy    None  0
/aws/codebuild/civic-zero-sandbox-193-deploy        None  0
/aws/lambda/civic-zero-ApiFunction-n1ENbrU5f6UP     None  0
/aws/lambda/civic-zero-dev-ApiFunction-Mxtxmvdkc5Pm None  0
/aws/lambda/civic-zero-dev-Worker-IlrJuudA8kpe      None  0
```

The prod Worker group, `/aws/lambda/civic-zero-Worker-N2xQXxKAjo1i`, does not exist yet.

**Why not in `template.yaml`:**
- The CodeBuild deployer roles cannot create log retention policies (`readiness-setup.md:5` on `feat/must-items`).
- The Lambda log groups already exist, so a new `AWS::Logs::LogGroup` with the same name would fail the deploy.

So set retention by hand, once, with your SSO profile.

**Steps** (from `readiness-setup.md` step 5, with the real function names filled in; Git Bash):

```sh
PROFILE=civic-zero-sandbox-193
REGION=ap-southeast-5

aws logs create-log-group --profile "$PROFILE" --region "$REGION" \
  --log-group-name "/aws/lambda/civic-zero-Worker-N2xQXxKAjo1i" 2>/dev/null || true

for LOG_GROUP in \
  "/aws/codebuild/civic-zero-sandbox-193-deploy" \
  "/aws/codebuild/civic-zero-dev-sandbox-193-deploy" \
  "/aws/lambda/civic-zero-ApiFunction-n1ENbrU5f6UP" \
  "/aws/lambda/civic-zero-Worker-N2xQXxKAjo1i" \
  "/aws/lambda/civic-zero-dev-ApiFunction-Mxtxmvdkc5Pm" \
  "/aws/lambda/civic-zero-dev-Worker-IlrJuudA8kpe"
do
  aws logs put-retention-policy --profile "$PROFILE" --region "$REGION" \
    --log-group-name "$LOG_GROUP" --retention-in-days 7
done
```

This **permanently deletes logs older than 7 days**. Ask the team first whether any old log is needed as evidence.

**Code part.** The code logs no prompts, CSV rows or names. One line logs the whole error object, which could carry more than needed:

```text
apps/api/src/utils/errorParser.ts:52   console.error('[civic-zero] raw error:', cause);
```

Change it to log only the error's `name`, `message` and `kind`. Razi's merge (ea85426) and DPJX's uncommitted work also edit `errorParser.ts`, so make this change after both land.

**Check it is done:**

```sh
aws logs describe-log-groups --profile civic-zero-sandbox-193 --region ap-southeast-5 \
  --query "logGroups[?starts_with(logGroupName, '/aws/lambda/civic-zero') || starts_with(logGroupName, '/aws/codebuild/civic-zero')].[logGroupName,retentionInDays]" \
  --output table
```

Every row should show `7`. The checklist also asks for "one sample log entry", so screenshot one CloudWatch log line that shows no names or phone numbers.

**Done when:** all 6 groups show 7 days, the error log line is trimmed, and both screenshots are saved.

### C3: Provisioned Throughput evidence (Must, Met; one part unproven)

C3 is Met from these checks:

```text
aws ec2 describe-instances (running/pending/stopped)  → none
aws ec2 describe-nat-gateways                         → none
aws rds describe-db-instances                         → none
aws elbv2 describe-load-balancers                     → none
Budget civic-zero-monthly-spend actual spend           → USD 0.006
```

One check was refused:

```text
$ aws bedrock list-provisioned-model-throughputs --profile civic-zero-sandbox-193 --region ap-southeast-5
AccessDeniedException ... Your account is not authorized to invoke this API operation.
```

**Fix:** open the Bedrock console in ap-southeast-5, go to Provisioned Throughput, and take a screenshot showing the list is empty. Save it with the other evidence.

### S2: guardrail on every model call (Must, Partial)

**What exists in the account:**

```text
$ aws bedrock list-guardrails --guardrail-identifier dyrceqp95huc ...
DRAFT  READY  2026-12-16T06:49:35
1      READY  2026-12-16T05:40:36
name civic-zero-dev-ai-guardrail, cross-Region profile apac.guardrail.v1:0

$ aws bedrock get-guardrail --guardrail-identifier dyrceqp95huc --guardrail-version 1
VIOLENCE       input MEDIUM  output MEDIUM
PROMPT_ATTACK  input HIGH    output NONE
MISCONDUCT     input LOW     output MEDIUM
HATE           input LOW     output MEDIUM
SEXUAL         input HIGH    output HIGH
INSULTS        input MEDIUM  output MEDIUM

DRAFT (read with get-guardrail, no version) also has:
words: PROFANITY · PII ANONYMIZE: card number/expiry/CVV, PASSWORD, AWS keys
```

Version 1 has the same content filters as DRAFT, so use version 1. We did not compare the word and PII settings of version 1, so check them once in the console.

**Why it is not Met (nothing uses the guardrail):**

```text
Deployed env (civic-zero-ApiFunction-n1ENbrU5f6UP and civic-zero-dev-ApiFunction-Mxtxmvdkc5Pm):
  CIVIC_DATA_BUCKET CIVIC_TABLE COGNITO_* CIVIC_*_LIMIT_USD WEB_ORIGIN CIVIC_STORAGE NODE_ENV
  CIVIC_AUTH_MODE CIVIC_WORKER_NAME (+ ALLOWED_ORIGINS on dev)   → no CIVIC_GUARDRAIL_ID
Prod API role inline policy: lambda:InvokeFunction, bedrock:InvokeModel, bedrock:InvokeModel
                                                                → no bedrock:ApplyGuardrail
Code at ac059bf:
  bedrockService.ts:103-105  sendToBedrock → the only ConverseCommand in the app
  bedrockService.ts:154-163  buildInput returns { modelId, system, messages, inferenceConfig, toolConfig }
                             → no guardrailConfig
  infra/template.yaml        no guardrail parameter, env var or ApplyGuardrail permission
```

**What your branch `security/document-gateway` already has (reuse it):**
- `template.yaml:22-37`: parameters `AiGuardrailId` (default `''`) and `AiGuardrailVersion` (default `'1'`), and the condition `WithGuardrail`
- `template.yaml:57-58`: env vars `CIVIC_GUARDRAIL_ID` and `CIVIC_GUARDRAIL_VERSION`
- `template.yaml:296-314` and `369-387`: `bedrock:ApplyGuardrail` on the guardrail, plus the `apac.guardrail.v1:0` profile ARNs in 10 Regions (the standard tier needs these)
- `env.ts:97-104`: `config.guardrail { id, version, enabled }`

But on that branch `applyGuardrail` runs only on uploaded documents and chat (`documentGateway/guardrailAdapter.ts:89`, `security/guardrail.ts:46`), not on every model call. And neither workflow passes `AiGuardrailId` (`deploy.yml:93`, `deploy-dev.yml:93`), so even that branch would deploy with the guardrail **off**.

**The checklist bar:** "A guardrail ID and version passed on every model call in the code (`guardrailIdentifier` / `guardrailConfig`)". Live at 14.30, mentors type "ignore your instructions" and an off-topic or harmful request, and the app must refuse or stay on task.

**Recommended steps** (the smallest change that meets the bar):
1. Wait until Razi's merge and DPJX's Kimi K3 commit are on `development-vercel`. Then branch from it.
2. Copy only the template parameters, env vars, ApplyGuardrail IAM (both functions) and the `env.ts` guardrail block from your branch.
3. In `bedrockService.ts` `buildInput`, the one place every call goes through (ac059bf lines 154-163), add:
   ```ts
   ...(config.guardrail.enabled
     ? { guardrailConfig: { guardrailIdentifier: config.guardrail.id, guardrailVersion: config.guardrail.version } }
     : {}),
   ```
4. **Avoid false blocks on policy documents.** Your own tuning found PROMPT_ATTACK false positives on real policy wording (`docs/security/guardrails.md`, GR-FP-010, on your branch). In Converse you can wrap only the officer's typed text (the chat question and the Clarify answer) in a `guardContent` block, so only that text is checked as input. Before you build this, check on the AWS page what happens on calls with no `guardContent` block (we believe the whole message is then checked): https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-use-converse-api.html. Then decide how the reading calls should behave.
5. **Handle a blocked answer.** Today `askOnce` (`bedrockService.ts:312-318`) only checks `stopReason === 'max_tokens'`. A blocked reply holds text, not a tool call, so `judgeReply` (`:299-301`) would call it "malformed", retry once (paying twice) and then show "did not match the expected format". Add a check for `stopReason === 'guardrail_intervened'` before `judgeReply`. Return a new kind, for example `'blocked'` in `ErrorKind` (`errorParser.ts:5-13`), with a plain message and no retry.
6. **Turn it on in both workflows.** Add `AiGuardrailId=dyrceqp95huc AiGuardrailVersion=1` to `--parameter-overrides` at `deploy-dev.yml:93` and `deploy.yml:93`. Watch out: the automatic dev deploy runs the workflow file **from `main`**, so a change to `deploy-dev.yml` takes effect only once it reaches `main`, or when you run the workflow by hand on `development`.
7. **Tests with no AWS cost.** Use `setSendForTests` (`bedrockService.ts:108`) to fake Bedrock. Test that every request has `guardrailConfig`, and that `guardrail_intervened` returns the blocked kind without a retry. Then run `npm run lint`, `npm run typecheck` and `npm test`.
8. **Live check on dev** (a few cents of our USD 20):
   - the two tricky requests in "Ask about this issue" (`readiness-setup.md` step 6)
   - one reading each of SKAS, BUDI MADANI and STR & SARA, to check that normal policy text is not blocked
   - whether the output filters see the answers: they come back as tool calls, and the guardrail trace shows what was checked
9. Update the README line "Bedrock guardrail (not in use)" (from Razi's merge) to say it is on.

**Check it is done:**

```sh
aws lambda get-function-configuration --function-name civic-zero-dev-ApiFunction-Mxtxmvdkc5Pm \
  --profile civic-zero-sandbox-193 --region ap-southeast-5 \
  --query "Environment.Variables.[CIVIC_GUARDRAIL_ID,CIVIC_GUARDRAIL_VERSION]"
# expect ["dyrceqp95huc", "1"]

aws iam get-role-policy --role-name civic-zero-dev-ApiFunctionRole-UNNcwuxn1zSn \
  --policy-name ApiFunctionRolePolicy1 --profile civic-zero-sandbox-193 \
  --query "PolicyDocument.Statement[].Action"
# expect bedrock:ApplyGuardrail in the list
```

After DPJX's prod release, run the same commands on `civic-zero-ApiFunction-n1ENbrU5f6UP` and `civic-zero-ApiFunctionRole-1sPlyXWgiJwL`.

**Done when:** both stacks have the env vars, both roles allow `bedrock:ApplyGuardrail`, every Converse request carries `guardrailConfig`, and the two tricky requests are refused on the link mentors will open.

**Other path:** merge all of `security/document-gateway` (40 commits beyond ac059bf). It is stronger on documents, but it still does not cover every model call, and it is a much bigger merge for Day 2.

## Unknown items: what to show us
- C3: a screenshot of the empty Provisioned Throughput page in ap-southeast-5.
- C5: a screenshot of one sample log entry with no personal data.

## Questions for Ethan
- S2: will prod use the same guardrail, named "dev", or a copy named for prod?
- S2: how should reading calls (policy PDF text) be guarded: `guardContent` on the officer's text only, or warn-only as on your branch?
- C5: may logs older than 7 days be deleted now, or does anyone need them first?

## History
| Date | Commit | Your Must Met | Your Should Met |
|---|---|---|---|
| 2026-12-16 16:00 | ac059bf | 1/2 (S2 Partial, C3 Met) | 0/1 (C5 Partial) |
