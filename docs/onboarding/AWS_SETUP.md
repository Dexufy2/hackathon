# AWS Setup & Architecture Reference

This guide covers AWS CLI v2 SSO setup for the **Elite Academy Innovation Sandbox** and the verified Civic Zero AWS architecture.

*(Note: Frontend-only work does not require AWS access — see [ONBOARD.md](./ONBOARD.md).)*

---

## 1. Install AWS CLI v2 & Configure SSO

1. **Install AWS CLI v2** (if not already installed):
   - Follow the official AWS CLI v2 installer for your OS and verify with `aws --version`.
2. **Configure SSO profile `civic-zero`**:
   Run:
   ```sh
   aws configure sso
   ```
   Or add this profile directly to `~/.aws/config` (replace `<AWS_ACCOUNT_ID>` and `<SSO_ROLE_NAME>` with your sandbox values):
   ```ini
   [profile civic-zero]
   sso_session = elite-academy
   sso_account_id = <AWS_ACCOUNT_ID>
   sso_role_name = <SSO_ROLE_NAME>
   region = ap-southeast-5
   output = json

   [sso-session elite-academy]
   sso_start_url = https://eliteacademy.awsapps.com/start
   sso_region = ap-southeast-1
   sso_registration_scopes = sso:account:access
   ```
   - **SSO start URL**: `https://eliteacademy.awsapps.com/start`
   - **SSO region**: `ap-southeast-1`
   - **Profile name**: `civic-zero`
   - **Default workload region**: `ap-southeast-5`

---

## 2. Sign In & Verify Identity

- **Standard browser login**:
  ```sh
  aws sso login --profile civic-zero
  ```
- **Headless / WSL / phone approval** (prints a verification URL & device code without opening a local browser):
  ```sh
  aws sso login --profile civic-zero --use-device-code --no-browser
  ```
- **Verify active credentials**:
  ```sh
  aws sts get-caller-identity --profile civic-zero
  ```

---

## 3. Verified Civic Zero AWS Architecture

Defined in `infra/template.yaml`, `.github/workflows/deploy-dev.yml`, and `.github/workflows/deploy.yml`:

| Environment | Branch | Stack Name | Budget Caps (`GlobalBudgetUsd` / `UserBudgetUsd`) |
| --- | --- | --- | --- |
| **Live Dev** | `development` | `civic-zero-dev` | `$6` global / `$3` per user (`$1.00`/run cap in `env.ts`) |
| **Production** | `main` | `civic-zero` | `$10` global / `$2` per user (`$1.00`/run cap in `env.ts`) |

- **Live Dev URL (`civic-zero-dev`)**: `https://dy4y2fwxqhkns.cloudfront.net`
- **Frontend Delivery**:
  - `Assets` S3 bucket (private, AES256, OAC-restricted) -> `Frontend` CloudFront distribution (`SpaRouter` CloudFront Function rewrites `/` and `/projects/*` to `/index.html`).
- **Auth & API Gateway**:
  - `UserPool` + `LoginDomain` + `WebClient` (Amazon Cognito OAuth2 Authorization Code + PKCE, `openid email`, 15-minute ID/access tokens).
  - `Api` (Regional API Gateway, stage `prod`, Cognito Authorizer `Users` on `/api/{proxy+}`).
  - Public unauthenticated routes: `GET /health`, `GET /api/health`, `GET /api/auth/config`, `GET /api/datapack`.
- **Compute (`nodejs22.x`, 1024 MB)**:
  - `ApiFunction` (`apps/api/dist/lambda.handler`, `Timeout: 28`s): Synchronous API routes + least-privilege `bedrock:InvokeModel` + `lambda:InvokeFunction` on `Worker`.
  - `Worker` (`apps/api/dist/worker.handler`, `Timeout: 900`s, `MaximumRetryAttempts: 1`): Async long-running jobs backed by S3 durable job payloads (`jobs/<id>.json` in `apps/api/src/services/durableJobs.ts`).
- **Storage**:
  - `State` DynamoDB table (`PAY_PER_REQUEST`, PITR enabled, TTL `expires`): Partition key `pk = USER#<sub>`, sort key `sk` (and `GLOBAL` / `SPEND` tracking).
  - `PrivateData` S3 bucket (private, versioned, 30-day lifecycle on `retention=temporary` tags and noncurrent versions): User objects scoped to `users/<sub>/`.
- **AI Models (`apps/api/src/config/env.ts` & `infra/template.yaml`)**:
  - Reasoning: `global.anthropic.claude-sonnet-4-6`
  - Fast: `global.anthropic.claude-haiku-4-5-20251001-v1:0`
- **CI/CD Pipeline**:
  - Push/PR to `development` or `main` runs `.github/workflows/ci.yml` (`lint`, `typecheck`, `test`, `build`, `smoke:prod`, `sam validate --lint`, `sam build`, `smokeLambda.mjs`).
  - On CI success for `development` (or `main`), `deploy-dev.yml` (or `deploy.yml`) runs on a CodeBuild runner in `ap-southeast-5`, deploys the SAM stack, builds `apps/web` with `VITE_API_URL`, syncs `dist/` to S3, and invalidates CloudFront (`/*`).

---

## 4. Power-User Troubleshooting

- **Tail Lambda CloudWatch Logs**:
  CloudFormation appends a physical suffix to each Lambda log group name. Find the exact names first, then tail:
  ```sh
  aws logs describe-log-groups --log-group-name-prefix /aws/lambda/civic-zero-dev- \
    --query 'logGroups[].logGroupName' --output text --profile civic-zero --region ap-southeast-5
  aws logs tail /aws/lambda/civic-zero-dev-ApiFunction-<SUFFIX> --follow --profile civic-zero --region ap-southeast-5
  aws logs tail /aws/lambda/civic-zero-dev-Worker-<SUFFIX> --follow --profile civic-zero --region ap-southeast-5
  ```
- **Expired SSO token**:
  Run `aws sso login --profile civic-zero` again whenever CLI commands fail with `Token has expired` or `UnauthorizedException`.
- **Bedrock `AccessDeniedException`**:
  `infra/template.yaml` scopes `bedrock:InvokeModel` strictly to the `global.anthropic.claude-sonnet-4-6` and `global.anthropic.claude-haiku-4-5-20251001-v1:0` inference profiles. If calling Bedrock from a different model ID or without the inference profile ARN, IAM denies the request.
- **Spend limit reached (`429`)**:
  `apps/api` enforces `CIVIC_USER_LIMIT_USD`, `CIVIC_SPEND_LIMIT_USD`, and `runCostCapUsd` (`$1.00`). Once reached, AI routes return HTTP `429` without invoking Bedrock.
- **Stale SPA after deploy**:
  Deploys upload `index.html` with `--cache-control no-cache` and invalidate `/*` on CloudFront. If testing manually, hard-refresh or check the CloudFront invalidation status.
