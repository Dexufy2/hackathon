# Deploy Civic Zero on AWS

The release targets are isolated SAM stacks in Malaysia (`ap-southeast-5`): `civic-zero` for production (`main`) and `civic-zero-dev` for development (`development`). Each stack provisions its own CloudFront HTTPS landing page, private frontend S3 bucket, Cognito User Pool/Client/Hosted UI, regional API Gateway REST API (`prod` stage), API/Worker Lambdas, DynamoDB State table, and PrivateData S3 bucket with zero cross-environment resource sharing. A visitor signs in with Cognito before opening a private workspace. Only the worker Lambda can invoke Bedrock. [PartyRock to AWS tutorial](https://docs.eliteacademy.id/tutorials/partyrock-to-aws/tutorial.html)

## Deviations from the tutorial

| Tutorial component | Civic Zero implementation and reason |
| --- | --- |
| S3 and CloudFront | The private frontend bucket uses the S3 REST origin, Block Public Access, and OAC restricted to this distribution ARN. A viewer-request function rewrites project deep links to the SPA entry. The API uses its own origin, which keeps API errors outside the SPA fallback. SAM allows the exact CloudFront origin for CORS and CSRF. |
| Python request Lambda behind REST | A Node.js 22.x handler adapts the existing Hono routers and compiled core. REST supports the Cognito authorizer, stage throttles, and optional regional WAF in Malaysia. The DOSM datapack and SKAS example ship in the zip. |
| Browser quota key | Cognito Hosted UI uses a public client, authorization code flow, and S256 PKCE. The browser keeps its OIDC session in session storage and sends the ID token. Gateway checks the pool and the backend verifies the signature, issuer, token use, expiry and app client before deriving an owner from the subject. |
| Single request/response | Reading, runs, discovery, issue questions and fixes, revisions, and report summaries can exceed the API integration window. The API takes a conditional project lease, stores the prepared input privately, and invokes a 900-second worker asynchronously. The invocation contains the verified owner and job ID. Authenticated polling retrieves ordered progress or a terminal result. |
| Temporary files or optional chat history | DynamoDB persists owner-scoped project records, leases, job events, cancellation, and spend counters. Large project revisions and private CSV uploads use an encrypted private data bucket separate from the frontend. |
| Push-to-deploy | PRs and pushes to `main` and `development` run offline checks in `CI`. After `CI` succeeds on a `main` push, `Deploy Civic Zero` automatically updates `civic-zero` on an ephemeral `civic-zero-sandbox-193-deploy` AWS CodeBuild-hosted GitHub Actions runner (`ap-southeast-5`). After `CI` succeeds on a `development` push, `Deploy Civic Zero Development` automatically updates `civic-zero-dev` on a separate scoped `civic-zero-dev-sandbox-193-deploy` CodeBuild runner. Both runners authenticate via AWS CodeConnections (GitHub App) with separate least-privilege deployer roles, separate concurrency groups, stale-SHA guards, and post-deploy public HTTPS smoke checks. Manual `workflow_dispatch` and local SSO `sam deploy` remain supported fallbacks. |

## Local development and verification

Use current Node 22 LTS. `npm ci && npm run dev` starts Vite and Hono on loopback. Local AI work uses the `civic-zero-sandbox-193` SSO profile, selectable with `AWS_PROFILE`. The server uses the SDK credential chain on Lambda, when workload credentials are present, or in production without an explicit profile. `AWS_CREDENTIAL_SOURCE=default|profile` overrides selection. See the configuration example for origin, port, and bind settings. [Environment example](../../.env.example)

For a single-process preview run `npm run build`, then `WEB_ORIGIN=http://127.0.0.1:8787 CIVIC_SERVE_WEB=true npm start` and open that origin. Use a web build with `VITE_API_URL` unset for same-origin requests. Setting `NODE_ENV=production` requires Cognito configuration. Local auth requires a development process bound to loopback.

The file adapter preserves the existing `apps/api/.data` structure. Project updates queue per project and use same-directory temp-file renames. Raw CSV rows live in separate upload files. The file spend ledger persists estimated usage. Local jobs and SSE replay buffers live in memory. On ordinary local startup, `stopRunsLeftRunning` marks interrupted runs incomplete. [File projects](../../apps/api/src/services/fileProjects.ts) · [Uploads](../../apps/api/src/services/uploadStore.ts) · [Spend](../../apps/api/src/services/spendLedger.ts) · [Atomic writes](../../apps/api/src/services/atomicFile.ts)

Run the same checks as CI with the SAM CLI available. These commands need no AWS credentials.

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

The compiled smoke starts plain Node from a temporary directory, verifies offline-signed users, seeds a SKAS project, and checks health failure, origin rejection, tenant isolation, SPA assets, and SIGTERM. The SAM smoke loads the actual zip contents outside the checkout. It exercises REST proxy events without using a live user pool, table, or model.

## State, privacy and cost

- DynamoDB keys begin with the authenticated owner's partition. Summary and body updates compare a revision before committing. Bodies above 300,000 bytes use an immutable S3 revision referenced by the row. Restore the table and its corresponding objects together. [Project storage](../../apps/api/src/services/cloudProjects.ts)
- Raw CSV data uses `users/<ownerId>/uploads/<projectId>.json`. Its upload ID is the owning project ID. The web bucket policy grants CloudFront access only to frontend files. Project JSON and Bedrock prompts use derived factors and counts. Temporary input objects expire after 30 days, and overwritten object versions expire after a further 30 days. Delete or archive obsolete large project snapshots under a retention policy that covers the DynamoDB restore window. [Privacy regression tests](../../apps/api/src/features/testRuns/testRunPrivacy.test.ts)
- One active cloud job per project prevents competing rounds. An atomic claim suppresses duplicate async deliveries. Workers check persisted cancellation and save completed rounds. Job and event records have a one-day TTL. A missing or timed-out worker releases its lease by expiry after 16 minutes, and a saved active run then reads as incomplete. An officer can resume. Long jobs need to fit within Lambda's 15-minute execution limit. [Durable jobs](../../apps/api/src/services/durableJobs.ts)
- Before each model attempt, a DynamoDB transaction reserves estimated microdollars against the global, owner, and operation budgets. Defaults are USD 10, USD 2, and USD 1 respectively. Accounting uses a conservative input allowance and the requested maximum output. Usage reconciles the reservation. An ambiguous timeout retains the reservation. Set an AWS Budget notification and compare these estimates against billing when model pricing changes. Throttling limits request rates and WAF can limit repeated requests per IP. [Spend reservations](../../apps/api/src/services/cloudSpend.ts)
- The worker role permits `bedrock:InvokeModel` for the two configured global Claude inference profiles and their regional and regionless foundation model ARNs. A global profile can process permissible inputs outside Malaysia. Confirm the data residency decision before using real policy data. [AWS global inference IAM requirements](https://docs.aws.amazon.com/bedrock/latest/userguide/global-cross-region-inference.html)

## Account prerequisites

1. Enable the Malaysia Region. Complete the Anthropic first-time use-case form and confirm access to `global.anthropic.claude-sonnet-4-6` and `global.anthropic.claude-haiku-4-5-20251001-v1:0` from the target account. Deploy the manual readiness stack (`infra/readiness.yaml`) for the USD 20 monthly budget, SNS email topic, CloudWatch error alarms across both stacks, and 7-day log retention before enabling paid work. [Readiness setup](readiness-setup.md)
2. Provide a private, encrypted SAM artifact bucket in Malaysia. Reserve the `civic-zero/` prefix for production and the `civic-zero-dev/` prefix for development. Configure artifact retention to include previous releases.
3. Configure automatic `main` and `development` deployment using **AWS CodeConnections (GitHub App) + separate scoped CodeBuild runners** (no static AWS keys, no GitHub PAT, and no IAM OIDC provider required):
   - Create a GitHub CodeConnections connection in a supported non-opt-in region (for example `civic-zero-github` in `ap-southeast-1`) and complete the console GitHub App authorization for **AWS Connector for GitHub** scoped exclusively to `Dexufy2/hackathon` with Webhooks and Administration permissions.
   - **Production runner (`main` → `civic-zero`)**:
     - Create the scoped CodeBuild service role `civic-zero-sandbox-193-codebuild-deployer` trusting `codebuild.amazonaws.com` with `aws:SourceAccount` restricted to the target account. Substitute the account and resource placeholders in [CodeBuild deployer permissions](../../infra/codebuild-deployer-policy.json) before attaching it.
     - Create the `ap-southeast-5` CodeBuild project `civic-zero-sandbox-193-deploy` (`LINUX_CONTAINER`, `BUILD_GENERAL1_SMALL`, `aws/codebuild/standard:7.0`, `source.auth.type=CODECONNECTIONS`, CloudWatch logs `/aws/codebuild/civic-zero-sandbox-193-deploy`) and register a `WORKFLOW_JOB_QUEUED` webhook filtered by `WORKFLOW_NAME: ^Deploy Civic Zero$`.
   - **Development runner (`development` → `civic-zero-dev`)**:
     - Create a separate scoped CodeBuild service role `civic-zero-dev-sandbox-193-codebuild-deployer` trusting `codebuild.amazonaws.com` with `aws:SourceAccount` restricted to the target account. Substitute the account and `civic-zero-dev` resource placeholders in [Dev CodeBuild deployer permissions](../../infra/codebuild-dev-deployer-policy.json) before attaching it. It grants zero permissions on production `civic-zero` resources, zero `PrivateData` object access, zero `State` DynamoDB item access, zero `wafv2:*`, zero `bedrock:*`, and zero SSO/ISB IAM access.
     - Create the separate `ap-southeast-5` CodeBuild project `civic-zero-dev-sandbox-193-deploy` (`LINUX_CONTAINER`, `BUILD_GENERAL1_SMALL`, `aws/codebuild/standard:7.0`, `source.auth.type=CODECONNECTIONS` reusing the same GitHub App connection ARN, CloudWatch logs `/aws/codebuild/civic-zero-dev-sandbox-193-deploy`) and register a separate `WORKFLOW_JOB_QUEUED` webhook filtered by `WORKFLOW_NAME: ^Deploy Civic Zero Development$`.
   - If you instead prefer an OIDC-based setup in a standard AWS account, keep [OIDC deployer permissions](../../infra/deploy-role-policy.json) as a reference template.

## Release and verify

### Environments and branch mapping

| Environment | Branch | Stack name | SAM S3 prefix | Budget defaults | Concurrency group | Workflow / CodeBuild runner |
| --- | --- | --- | --- | --- | --- | --- |
| Production | `main` | `civic-zero` | `civic-zero` | `GlobalBudgetUsd=10`, `UserBudgetUsd=2` | `civic-zero-production` | `Deploy Civic Zero` / `civic-zero-sandbox-193-deploy` |
| Development | `development` | `civic-zero-dev` | `civic-zero-dev` | `GlobalBudgetUsd=8`, `UserBudgetUsd=5` | `civic-zero-development` | `Deploy Civic Zero Development` / `civic-zero-dev-sandbox-193-deploy` |

### Automatic release on `main` (production) and `development` (dev)

Merging a reviewed PR into `main` or `development` triggers `CI`. When `CI` completes with `conclusion == 'success'` for a `push` event:
- On `main`, `Deploy Civic Zero` runs automatically on the ephemeral `codebuild-civic-zero-sandbox-193-deploy-*` runner (`civic-zero`, `EnableWaf=false GlobalBudgetUsd=10 UserBudgetUsd=2`).
- On `development`, `Deploy Civic Zero Development` runs automatically on the ephemeral `codebuild-civic-zero-dev-sandbox-193-deploy-*` runner (`civic-zero-dev`, `EnableWaf=false GlobalBudgetUsd=8 UserBudgetUsd=5`). Note that GitHub evaluates `on: workflow_run` definitions from the default branch (`main`) while `ci.yml` runs from the pushed branch (`development`), so `deploy-dev.yml` must remain present on `main` and `ci.yml` must include `development` on `development`.

Both workflows run with `permissions: { contents: read }`, check out the exact validated `head_sha`, verify the target branch has not advanced past that commit (skipping stale commits safely), build and smoke-test both Lambda packages offline, run `sam deploy`, rebuild and sync the SPA to `FrontendBucket`, invalidate CloudFront, and run live public HTTPS smoke checks.

You can also trigger manual workflow runs:

```sh
gh workflow run deploy.yml --ref main -f waf=false
gh workflow run deploy-dev.yml --ref development -f waf=false
```

### Manual local SSO release fallback

If automated runners are unavailable or paused, deploy directly from a clean branch checkout using the `civic-zero-sandbox-193` AWS SSO profile. For production (`main`), use `--stack-name civic-zero --s3-prefix civic-zero` with `GlobalBudgetUsd=10 UserBudgetUsd=2`; for development (`development`), use `--stack-name civic-zero-dev --s3-prefix civic-zero-dev` with `GlobalBudgetUsd=8 UserBudgetUsd=5`:

```sh
aws sts get-caller-identity --profile civic-zero-sandbox-193
npm ci && npm run build && npm run smoke:prod
bash scripts/packageLambda.sh
SAM_CLI_TELEMETRY=0 sam validate --lint --region ap-southeast-5 -t infra/template.yaml
SAM_CLI_TELEMETRY=0 sam build -t infra/template.yaml
node scripts/smokeLambda.mjs

# Production (main):
SAM_CLI_TELEMETRY=0 sam deploy --profile civic-zero-sandbox-193 --region ap-southeast-5 \
  --stack-name civic-zero --s3-bucket civic-zero-sam-deploy-086848359830-ap-southeast-5 \
  --s3-prefix civic-zero --capabilities CAPABILITY_IAM \
  --parameter-overrides EnableWaf=false GlobalBudgetUsd=10 UserBudgetUsd=2 \
  --no-confirm-changeset --no-fail-on-empty-changeset

# Development (development):
SAM_CLI_TELEMETRY=0 sam deploy --profile civic-zero-sandbox-193 --region ap-southeast-5 \
  --stack-name civic-zero-dev --s3-bucket civic-zero-sam-deploy-086848359830-ap-southeast-5 \
  --s3-prefix civic-zero-dev --capabilities CAPABILITY_IAM \
  --parameter-overrides EnableWaf=false GlobalBudgetUsd=8 UserBudgetUsd=5 \
    ExtraAllowedOrigin=https://civic-zero-dev.vercel.app \
  --no-confirm-changeset --no-fail-on-empty-changeset
```

Then build the SPA with `VITE_API_URL` set to that stack's `ApiUrl` output, sync `apps/web/dist/` (assets first, then `index.html` with `--cache-control no-cache`), create and wait on that stack's CloudFront `/*` invalidation, and verify the public routes below.

The automated and manual paths verify HTML at the frontend root (`id="root"`), healthy JSON at `ApiUrl/api/health`, committed states at `ApiUrl/api/datapack`, enabled auth at `ApiUrl/api/auth/config`, and HTTP 401 on unsigned `ApiUrl/api/projects`. [Production workflow](../../.github/workflows/deploy.yml) · [Development workflow](../../.github/workflows/deploy-dev.yml)

Before inviting users, open the HTTPS landing page in a clean browser and complete Cognito sign-in. Open the SKAS example and reload its deep link. Use a second account to verify that it cannot open that project, then sign out. A separately approved paid canary should verify Bedrock access and worker progress, since offline checks cannot establish account-level model entitlement.

## Rollback, teardown and operations

- CloudFormation rolls back failed stack updates by default. If an update rollback stalls, resolve the resource in the stack events and run `aws cloudformation continue-update-rollback --stack-name civic-zero --region ap-southeast-5`. To roll back a successful release, revert the release change on main through review, then dispatch the workflow. It republishes matching HTML/assets and invalidates CloudFront. Keep old hashed assets available while earlier clients are open.
- To retire an environment (`civic-zero` or `civic-zero-dev`), stop releases and record the stack's physical IDs and outputs. Back up required data and identity records. Using an authorized operator role, empty that stack's **frontend** bucket reported by `FrontendBucket`, then run `sam delete --stack-name <stack-name> --region ap-southeast-5 --s3-bucket "$SAM_DEPLOY_BUCKET" --s3-prefix <stack-name>` and review the confirmation. When retiring `civic-zero-dev`, also delete its webhook (`aws codebuild delete-webhook --project-name civic-zero-dev-sandbox-193-deploy`), CodeBuild project (`civic-zero-dev-sandbox-193-deploy`), and scoped IAM role (`civic-zero-dev-sandbox-193-codebuild-deployer`) without touching `civic-zero-sandbox-193-deploy` or `civic-zero-sandbox-193-codebuild-deployer`. The data bucket, table and user pool are retained. Delete retained data, versions, logs, and unused bootstrap roles/artifacts only after the owner approves the retention decision.
- For a private demo, restrict invitations (for example, admin-created Cognito users only) and gate ingress as required. Default self-registration is intended for a public landing page with private workspaces. Before public launch, rehearse user removal and data export/deletion, deploy `infra/readiness.yaml` for CloudWatch alarms and the USD 20 monthly budget, apply 7-day log retention (see [Readiness setup](readiness-setup.md)), and test restoring both project metadata and blobs. Keep audit logs free of uploaded rows, tokens and prompts.
- Once `security/ai-hardening` is merged (not deployed yet), pass `AiGuardrailId=dyrceqp95huc AiGuardrailVersion=1` in `--parameter-overrides` in `.github/workflows/deploy.yml` and `.github/workflows/deploy-dev.yml` to attach the existing `civic-zero-dev-ai-guardrail` (Standard tier, APAC cross-Region profile).
- For a custom domain, attach an ACM certificate in `us-east-1` to CloudFront, then update DNS, the Cognito callback/logout URLs, and allowed web origin together. REST proxy uploads and responses must fit the synchronous Lambda payload quota. Keep hosted uploads below 4 MiB including room for multipart/base64 overhead. Larger documents need a private presigned upload flow and paginated reads for large project responses.
