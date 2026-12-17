# Deploy Civic Zero on AWS

The release targets are isolated SAM stacks in Malaysia (`ap-southeast-5`): `civic-zero` for production (`main`) and `civic-zero-dev` for development (`development`). Each stack provisions its own CloudFront HTTPS landing page, private frontend S3 bucket, Cognito User Pool/Client/Hosted UI, regional API Gateway REST API (`prod` stage), API/Worker Lambdas, DynamoDB State table, and PrivateData S3 bucket with zero cross-environment resource sharing. A visitor signs in with Cognito before opening a private workspace. On AWS, the worker runs every AI job. Confirming a reading (`POST /api/projects/:id/policy/confirm`) with Clarify or Not-sure answers is checked at once, then queued for the worker (HTTP `202` with `{ jobId }`). With only confirm answers it needs no AI and returns HTTP `200`. [PartyRock to AWS tutorial](https://docs.eliteacademy.id/tutorials/partyrock-to-aws/tutorial.html)

## Deviations from the tutorial

| Tutorial component | Civic Zero implementation and reason |
| --- | --- |
| S3 and CloudFront | Private versioned frontend bucket (`Assets`, 30-day non-current versions, 90-day old hashed bundles) behind S3 REST origin, Block Public Access, and OAC scoped to the distribution ARN. A viewer-request function rewrites deep links to `index.html`. A custom response-headers policy sets HSTS, `X-Frame-Options: DENY`, `nosniff`, and CSP (`connect-src` restricted to API Gateway and Cognito). SAM allows only that CloudFront origin for CORS and CSRF. |
| Python request Lambda behind REST | Node.js 22.x handler adapting Hono routers and `@civic/core`, with `ReservedConcurrentExecutions: 100` (`ApiFunction`, twice the stage burst of 50) and `10` (`Worker`). REST API supports Cognito authoriser, stage/method throttles (25 req/s stage; 2 req/s burst 5 on AI POST routes), and regional WAF (`CivicRate` 600 req/5 min and `CivicAiWriteRate` 100 POST/5 min per IP). DOSM datapack and SKAS example ship in the zip. |
| Browser quota key | Cognito Hosted UI uses a public client, Authorization Code flow, and S256 PKCE. Session storage holds the OIDC session and sends the ID token (15-minute validity). Gateway checks pool membership and the backend verifies signature, issuer, token use, expiry, and client ID before deriving `ownerId` from `sub`. |
| Single request/response | Reading, confirming a reading with Clarify or Not-sure answers, test runs, Ask AI, fixes, amendments, and reports can exceed API Gateway's 28 s window. `ApiFunction` takes a conditional DynamoDB lease, stores prepared input privately, and invokes the 900 s `Worker` asynchronously; authenticated polling retrieves progress and terminal results. A confirm that needs no AI still answers at once. |
| Temporary files or optional chat history | DynamoDB persists owner-scoped project records, leases, job events, cancellation, and spend counters. Large project revisions (> 300 KB) and private CSV uploads use an encrypted `PrivateData` bucket separate from the frontend. |
| Push-to-deploy | PRs and pushes to `main` and `development` run offline checks and `gitleaks` secret scanning in `CI`. On `main`, `Deploy Civic Zero` deploys `civic-zero` via `civic-zero-sandbox-193-deploy` CodeBuild runner. On `development`, `Deploy Civic Zero Development` deploys `civic-zero-dev` via `civic-zero-dev-sandbox-193-deploy`. Both use AWS CodeConnections, separate least-privilege deployer roles, stale-SHA guards, and live HTTPS + security-header smoke checks. |

## Local development and verification

Use current Node 22 LTS. `npm ci && npm run dev` starts Vite and Hono on loopback. Local AI work uses the `civic-zero-sandbox-193` SSO profile, selectable with `AWS_PROFILE`. The server uses the SDK credential chain on Lambda, when workload credentials are present, or in production without an explicit profile. `AWS_CREDENTIAL_SOURCE=default|profile` overrides selection. See the configuration example for origin, port, and bind settings. [Environment example](../../.env.example)

For a single-process preview run `npm run build`, then `WEB_ORIGIN=http://127.0.0.1:8787 CIVIC_SERVE_WEB=true npm start` and open that origin. Use a web build with `VITE_API_URL` unset for same-origin requests. Setting `NODE_ENV=production` requires Cognito configuration. Local auth requires a development process bound to loopback.

The file adapter preserves the `apps/api/.data` structure. Project updates queue per project and use same-directory temp-file renames. Raw CSV rows live in separate upload files. The file spend ledger persists estimated usage. Local jobs and SSE replay buffers live in memory. On ordinary local startup, `stopRunsLeftRunning` marks interrupted runs incomplete. [File projects](../../apps/api/src/services/fileProjects.ts) · [Uploads](../../apps/api/src/services/uploadStore.ts) · [Spend](../../apps/api/src/services/spendLedger.ts) · [Atomic writes](../../apps/api/src/services/atomicFile.ts)

Run the same offline checks as CI with the SAM CLI available (read-only, no AWS credentials needed):

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npm run smoke:prod
SAM_CLI_TELEMETRY=0 sam validate --lint --region ap-southeast-5 -t infra/template.yaml
bash scripts/packageLambda.sh
SAM_CLI_TELEMETRY=0 sam build -t infra/template.yaml
node scripts/smokeLambda.mjs
```

The compiled smoke starts plain Node from a temporary directory, verifies offline-signed users, seeds a SKAS project, and checks health failure, origin rejection, tenant isolation, SPA assets, and SIGTERM. The SAM smoke loads the packaged zip contents outside the checkout and exercises REST proxy events without calling a live user pool, table, or model.

## State, privacy and cost

- DynamoDB keys begin with the authenticated owner's partition. Summary and body updates compare a revision before committing. Bodies above 300,000 bytes use an immutable S3 revision referenced by the row. Restore the table and its corresponding objects together. [Project storage](../../apps/api/src/services/cloudProjects.ts)
- Raw CSV data uses `users/<ownerId>/uploads/<projectId>.json`. Its upload ID is the owning project ID. The web bucket policy grants CloudFront access only to frontend files. Project JSON and Bedrock prompts use derived factors and counts. Temporary input objects expire after 30 days, and overwritten object versions expire after a further 30 days. Delete or archive obsolete large project snapshots under a retention policy that covers the DynamoDB restore window. [Privacy regression tests](../../apps/api/src/features/testRuns/testRunPrivacy.test.ts)
- One active cloud job per project prevents competing rounds. An atomic claim suppresses duplicate async deliveries. Workers check persisted cancellation and save completed rounds. Job and event records have a one-day TTL. A missing or timed-out worker releases its lease by expiry after 16 minutes (`960` s), and a saved active run then reads as incomplete so an officer can resume. Long jobs must fit within Lambda's 15-minute execution limit. [Durable jobs](../../apps/api/src/services/durableJobs.ts)
- Before each model attempt or standalone guardrail check, a DynamoDB transaction reserves estimated microdollars (model tokens plus guardrail text-unit charges) against the global, owner, and operation budgets. Defaults are USD 10 (dev USD 8), USD 2 (dev USD 5), and USD 1 respectively. Accounting uses a conservative input allowance and the requested maximum output. Usage reconciles the reservation; an ambiguous timeout retains it. All Bedrock usage is on demand ([C3 evidence](../evidence/README.md#c3-no-provisioned-throughput)). Set an AWS Budget notification and compare estimates against billing when model pricing changes. [Spend reservations](../../apps/api/src/services/cloudSpend.ts)
- `WorkerRole` permits `bedrock:InvokeModel` for all four configured global inference profiles (`global.anthropic.claude-sonnet-4-6`, `global.anthropic.claude-haiku-4-5-20251001-v1:0`, `global.amazon.nova-2-lite-v1:0`, and `global.moonshotai.kimi-k3`) and their regional and regionless foundation model ARNs, plus `bedrock:ApplyGuardrail` on `dyrceqp95huc` and its APAC cross-Region guardrail profile. `ApiFunctionRole` permits `bedrock:InvokeModel` for the reading tier only (`global.anthropic.claude-sonnet-4-6` and `global.moonshotai.kimi-k3`) plus `bedrock:ApplyGuardrail`, although no AI job runs in `ApiFunction` on AWS any more. This permission can be removed. A global profile can process permissible inputs outside Malaysia. Confirm the data residency decision before using real policy data. [AWS global inference IAM requirements](https://docs.aws.amazon.com/bedrock/latest/userguide/global-cross-region-inference.html)

## Account prerequisites

1. Enable the Malaysia Region (`ap-southeast-5`). Complete the Anthropic first-time use-case form and confirm access to the four configured global inference profiles (`global.anthropic.claude-sonnet-4-6`, `global.anthropic.claude-haiku-4-5-20251001-v1:0`, `global.amazon.nova-2-lite-v1:0`, `global.moonshotai.kimi-k3`). Create the 11 CloudWatch alarms (`infra/readiness.yaml`), the USD 20 monthly budget (`infra/budget.json`), and 7-day log retention before enabling paid work. [Readiness setup](readiness-setup.md)
2. Provide a private, encrypted SAM artifact bucket in Malaysia. Reserve the `civic-zero/` prefix for production and the `civic-zero-dev/` prefix for development. Configure artifact retention to include previous releases.
3. Configure automatic `main` and `development` deployment using **AWS CodeConnections (GitHub App) + separate scoped CodeBuild runners** (no static AWS keys, no GitHub PAT, and no IAM OIDC provider required):
   - Create a GitHub CodeConnections connection in a supported non-opt-in region (for example `civic-zero-github` in `ap-southeast-1`) and complete the console GitHub App authorisation for **AWS Connector for GitHub** scoped exclusively to `Dexufy2/hackathon` with Webhooks and Administration permissions.
   - **Production runner (`main` → `civic-zero`):**
     - Create the scoped CodeBuild service role `civic-zero-sandbox-193-codebuild-deployer` trusting `codebuild.amazonaws.com` with `aws:SourceAccount` restricted to the target account. Substitute the account and resource placeholders in [CodeBuild deployer permissions](../../infra/codebuild-deployer-policy.json) before attaching it.
     - Create the `ap-southeast-5` CodeBuild project `civic-zero-sandbox-193-deploy` (`LINUX_CONTAINER`, `BUILD_GENERAL1_SMALL`, `aws/codebuild/standard:7.0`, `source.auth.type=CODECONNECTIONS`, CloudWatch logs `/aws/codebuild/civic-zero-sandbox-193-deploy`) and register a `WORKFLOW_JOB_QUEUED` webhook filtered by `WORKFLOW_NAME: ^Deploy Civic Zero$`.
   - **Development runner (`development` → `civic-zero-dev`):**
     - Create a separate scoped CodeBuild service role `civic-zero-dev-sandbox-193-codebuild-deployer` trusting `codebuild.amazonaws.com` with `aws:SourceAccount` restricted to the target account. Substitute the account and `civic-zero-dev` resource placeholders in [Dev CodeBuild deployer permissions](../../infra/codebuild-dev-deployer-policy.json) before attaching it. It grants zero permissions on production `civic-zero` resources, zero `PrivateData` object access, zero `State` DynamoDB item access, zero `wafv2:*`, zero `bedrock:*`, and zero SSO/ISB IAM access.
     - Create the separate `ap-southeast-5` CodeBuild project `civic-zero-dev-sandbox-193-deploy` (`LINUX_CONTAINER`, `BUILD_GENERAL1_SMALL`, `aws/codebuild/standard:7.0`, `source.auth.type=CODECONNECTIONS` reusing the same GitHub App connection ARN, CloudWatch logs `/aws/codebuild/civic-zero-dev-sandbox-193-deploy`) and register a separate `WORKFLOW_JOB_QUEUED` webhook filtered by `WORKFLOW_NAME: ^Deploy Civic Zero Development$`.
   - If you instead prefer an OIDC-based setup in a standard AWS account, keep [OIDC deployer permissions](../../infra/deploy-role-policy.json) as a reference template.

## Release and verify

### Environments and branch mapping

| Environment | Branch | Stack | S3 prefix | Budget defaults | WAF default | Workflow / CodeBuild runner |
| --- | --- | --- | --- | --- | --- | --- |
| Production | `main` | `civic-zero` | `civic-zero` | Global $10, User $2 | `true` | `Deploy Civic Zero` / `civic-zero-sandbox-193-deploy` |
| Development | `development` | `civic-zero-dev` | `civic-zero-dev` | Global $8, User $5 | `false` | `Deploy Civic Zero Development` / `civic-zero-dev-sandbox-193-deploy` |

### Automatic release on `main` (production) and `development` (dev)

Merging a reviewed PR into `main` or `development` triggers `CI`. When `CI` completes with `conclusion == 'success'` for a `push` event:

- In `.github/workflows/deploy.yml` (`main`), `Deploy Civic Zero` runs automatically on the ephemeral `codebuild-civic-zero-sandbox-193-deploy-*` runner (`civic-zero`, `EnableWaf=true GlobalBudgetUsd=10 UserBudgetUsd=2 AiGuardrailId=dyrceqp95huc AiGuardrailVersion=2 AlertTopicArn=arn:aws:sns:ap-southeast-5:086848359830:civic-zero-readiness-alerts`).
- In `.github/workflows/deploy-dev.yml` (`development`), `Deploy Civic Zero Development` runs automatically on the ephemeral `codebuild-civic-zero-dev-sandbox-193-deploy-*` runner (`civic-zero-dev`, `EnableWaf=false GlobalBudgetUsd=8 UserBudgetUsd=5 ExtraAllowedOrigin=https://civic-zero-dev.vercel.app AiGuardrailId=dyrceqp95huc AiGuardrailVersion=2 AlertTopicArn=arn:aws:sns:ap-southeast-5:086848359830:civic-zero-readiness-alerts`). GitHub evaluates `on: workflow_run` definitions from the default branch (`main`) while `ci.yml` runs from the pushed branch (`development`), so `deploy-dev.yml` must remain present on `main` and `ci.yml` must include `development` on `development`.

Both workflows run with `permissions: { contents: read }`, check out the validated `head_sha`, verify the target branch has not advanced past that commit (skipping stale commits safely), build and smoke-test both Lambda packages offline, run `sam deploy`, rebuild and sync the SPA to `FrontendBucket`, invalidate CloudFront, and run live HTTPS and security-header smoke checks.

You can also trigger manual workflow runs (`[Changes AWS]`):

```sh
gh workflow run deploy.yml --ref main -f waf=true
gh workflow run deploy-dev.yml --ref development -f waf=false
```

To lock or unlock Cognito self sign-up in production (`[Changes AWS]`):

```sh
gh workflow run deploy.yml --ref main -f lock_signup=lock
gh workflow run deploy.yml --ref main -f lock_signup=unlock
```

### Manual local SSO release fallback

If automated runners are unavailable or paused, deploy directly from a clean branch checkout using the `civic-zero-sandbox-193` AWS SSO profile (`[Changes AWS]`). Always include `AiGuardrailId`, `AiGuardrailVersion` (matched to the latest published version of `dyrceqp95huc`, version `2`), and `AlertTopicArn` so a manual deploy never drops the guardrail or failure destination. `infra/template.yaml` enforces a non-empty `AiGuardrailId` fail-closed.

```sh
# Offline build and checks (no AWS changes):
aws sts get-caller-identity --profile civic-zero-sandbox-193
npm ci && npm run build && npm run smoke:prod
bash scripts/packageLambda.sh
SAM_CLI_TELEMETRY=0 sam validate --lint --region ap-southeast-5 -t infra/template.yaml
SAM_CLI_TELEMETRY=0 sam build -t infra/template.yaml
node scripts/smokeLambda.mjs

# Production (main) [Changes AWS; enables regional WAF]:
SAM_CLI_TELEMETRY=0 sam deploy --profile civic-zero-sandbox-193 --region ap-southeast-5 \
  --stack-name civic-zero --s3-bucket civic-zero-sam-deploy-086848359830-ap-southeast-5 \
  --s3-prefix civic-zero --capabilities CAPABILITY_IAM \
  --parameter-overrides EnableWaf=true GlobalBudgetUsd=10 UserBudgetUsd=2 \
    AiGuardrailId=dyrceqp95huc AiGuardrailVersion=2 \
    AlertTopicArn=arn:aws:sns:ap-southeast-5:086848359830:civic-zero-readiness-alerts \
  --no-confirm-changeset --no-fail-on-empty-changeset

# Development (development) [Changes AWS]:
SAM_CLI_TELEMETRY=0 sam deploy --profile civic-zero-sandbox-193 --region ap-southeast-5 \
  --stack-name civic-zero-dev --s3-bucket civic-zero-sam-deploy-086848359830-ap-southeast-5 \
  --s3-prefix civic-zero-dev --capabilities CAPABILITY_IAM \
  --parameter-overrides EnableWaf=false GlobalBudgetUsd=8 UserBudgetUsd=5 \
    ExtraAllowedOrigin=https://civic-zero-dev.vercel.app \
    AiGuardrailId=dyrceqp95huc AiGuardrailVersion=2 \
    AlertTopicArn=arn:aws:sns:ap-southeast-5:086848359830:civic-zero-readiness-alerts \
  --no-confirm-changeset --no-fail-on-empty-changeset
```

Note: match `AiGuardrailVersion` to the latest published version of `dyrceqp95huc` (version 2). `AlertTopicArn=arn:aws:sns:ap-southeast-5:086848359830:civic-zero-readiness-alerts` wires the Worker `OnFailure` SNS destination.

Then build the SPA with `VITE_API_URL` set to that stack's `ApiUrl` output, sync `apps/web/dist/` (assets first, then `index.html` with `--cache-control no-cache`), create and wait on that stack's CloudFront `/*` invalidation, and verify the public routes below.

The automated and manual paths verify HTML at the frontend root (`id="root"`), security headers (`Content-Security-Policy`, `X-Frame-Options: DENY`, `Strict-Transport-Security`), healthy JSON at `ApiUrl/api/health`, committed states at `ApiUrl/api/datapack`, enabled auth at `ApiUrl/api/auth/config`, and HTTP `401` on unsigned `ApiUrl/api/projects` and AI POST paths. [Production workflow](../../.github/workflows/deploy.yml) · [Development workflow](../../.github/workflows/deploy-dev.yml)

Before inviting users, open the HTTPS landing page in a clean browser and complete Cognito sign-in. Open the SKAS example and reload its deep link. Use a second account to verify that it cannot open that project, then sign out. A separately approved paid canary should verify Bedrock access and worker progress, since offline checks cannot establish account-level model entitlement.

## Rollback, teardown and operations

- CloudFormation rolls back failed stack updates by default. If an update rollback stalls, resolve the resource in the stack events and run `aws cloudformation continue-update-rollback --stack-name civic-zero --region ap-southeast-5` (`[Changes AWS]`). To roll back a successful release, revert the release change on `main` through a reviewed PR using tag `last-working-2026-12-17-v2` (see [README rollback steps](../../README.md#roll-back) and the timed 220 s dev drill in [T3 rollback drill](../evidence/t3-rollback-drill.md)). The workflow republishes matching HTML/assets and invalidates CloudFront while retaining DynamoDB and `PrivateData` items.
- To retire an environment (`civic-zero` or `civic-zero-dev`), stop releases and record the stack's physical IDs and outputs. Back up required data and identity records. Using an authorised operator role, empty that stack's **frontend** bucket reported by `FrontendBucket`, then run `sam delete --stack-name <stack-name> --region ap-southeast-5 --s3-bucket "$SAM_DEPLOY_BUCKET" --s3-prefix <stack-name>` (`[Changes AWS]`) and review the confirmation. When retiring `civic-zero-dev`, also delete its webhook (`aws codebuild delete-webhook --project-name civic-zero-dev-sandbox-193-deploy`), CodeBuild project (`civic-zero-dev-sandbox-193-deploy`), and scoped IAM role (`civic-zero-dev-sandbox-193-codebuild-deployer`) without touching `civic-zero-sandbox-193-deploy` or `civic-zero-sandbox-193-codebuild-deployer`. The data bucket, table, and user pool are retained (`DeletionPolicy: Retain`). Delete retained data, versions, logs, and unused bootstrap roles/artifacts only after the owner approves the retention decision.
- For a private demo or judging session, lock self-registration via `gh workflow run deploy.yml --ref main -f lock_signup=lock` (`LockSelfSignup=true` sets `AdminCreateUserConfig.AllowAdminCreateUserOnly`). Before public launch, rehearse user removal and data export/deletion, verify all 11 CloudWatch alarms (`infra/readiness.yaml`), the USD 20 monthly budget (`infra/budget.json`), and 7-day log retention (see [Readiness setup](readiness-setup.md) and [C5 log evidence](../evidence/c5-sample-log.txt)), and test restoring both project metadata and blobs. Keep audit logs free of uploaded rows, tokens, and prompts.
- In both deploy workflows (`.github/workflows/deploy.yml` and `.github/workflows/deploy-dev.yml`), `--parameter-overrides` passes `AiGuardrailId=dyrceqp95huc AiGuardrailVersion=2` to attach `civic-zero-dev-ai-guardrail` (Standard tier, APAC cross-Region profile `apac.guardrail.v1:0`) to every AI call.
- For a custom domain, attach an ACM certificate in `us-east-1` to CloudFront, then update DNS, Cognito callback/logout URLs, and allowed web origin together. REST proxy uploads and responses must fit the synchronous Lambda payload quota. Keep hosted uploads below 4 MiB including multipart/base64 overhead. Larger documents need a private presigned upload flow and paginated reads for large project responses.
