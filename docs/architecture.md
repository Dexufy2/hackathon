# Civic Zero Architecture

Civic Zero runs in AWS Asia Pacific (Malaysia) (`ap-southeast-5`) as two isolated SAM stacks — `civic-zero` (production) and `civic-zero-dev` (development) — plus a manually deployed operational readiness stack (`infra/readiness.yaml`). All policy outcomes are computed deterministically in `@civic/core`; Amazon Bedrock is used only for policy reading, edge-case generation, explanations, wording suggestions, simulation, and executive report prose.

## System diagram

```mermaid
flowchart LR
  Browser["Browser (React 19 SPA)"] -->|HTTPS| CF["CloudFront + OAC"]
  CF --> WebS3["Assets S3 (Private)"]
  Browser -->|OIDC PKCE| Cognito["Cognito User Pool"]
  Browser -->|Bearer ID Token| APIGW["API Gateway (REST /prod)"]
  APIGW --> ApiLambda["API Lambda (Hono, 28s)"]
  ApiLambda -->|Async invoke| WorkerLambda["Worker Lambda (900s)"]
  ApiLambda --> DDB["DynamoDB State Table"]
  ApiLambda --> DataS3["PrivateData S3 Bucket"]
  WorkerLambda --> DDB
  WorkerLambda --> DataS3
  WorkerLambda --> Core["@civic/core (Deterministic Rules)"]
  WorkerLambda --> Bedrock["Amazon Bedrock (Global Profiles + Guardrail)"]
  ApiLambda --> Bedrock
  CW["CloudWatch Alarms + AWS Budget"] --> SNS["SNS Email Alerts"]
```

## Components

| Component | Implementation | Role |
| --- | --- | --- |
| **Web SPA** | `apps/web` (React 19, Vite, Tailwind 4) on private S3 + CloudFront OAC + SPA viewer-request function | 7-step officer workflow (`Prepare → Population → Test → Issues → Refine → Results → Report`) with visible AI disclaimer notices on every AI-assisted screen. |
| **Identity** | Amazon Cognito User Pool + Hosted UI (public client, Authorization Code + S256 PKCE) | Authenticates users; issues 15-minute ID/access tokens and 1-day refresh tokens. |
| **API Layer** | Regional API Gateway REST (`prod`) + `ApiFunction` Lambda (Node 22, Hono, 28 s timeout) | Validates JWTs, enforces CORS/CSRF, validates uploads synchronously, reserves project leases, serves fast reads/polls, and invokes the Worker asynchronously for long jobs. |
| **Worker** | `Worker` Lambda (Node 22, 900 s timeout, 1 retry max) | Runs policy ingestion/reading, multi-round test runs, fix/amendment proposals, and report summary generation. |
| **Rules Engine** | `packages/core` (`@civic/core`, pure TypeScript) | Deterministic eligibility evaluation (`runJourney`), issue grouping (`groupIssues`), version comparison (`compareVersions`), coverage (`measureCoverage`), DOSM weighting, and CSV parsing. Zero AI and zero I/O. |
| **AI Layer** | Amazon Bedrock (`ap-southeast-5`) via global inference profiles | Sonnet 4.6 (reading, reasoning, fixes, reports), Haiku 4.5 (PDF vision fallback, boilerplate filter, unclear judgement, Ask AI Q&A), Nova 2 Lite (citizen simulation). |
| **Readiness Stack** | `infra/readiness.yaml` (manual deploy) | USD 20 monthly AWS Budget (credits excluded, 50%/75%/100% actual email alerts), SNS email topic, and 6 CloudWatch error alarms across both `civic-zero` and `civic-zero-dev`. |

## How one request flows

Example: starting a policy test run (`POST /api/projects/:id/runs`) in AWS:

1. **Auth & Edge:** The browser sends the Cognito ID token to API Gateway. The Cognito authorizer validates pool membership; `ApiFunction` independently verifies the JWT signature, issuer, audience, token use, and expiry, deriving `ownerId` solely from `sub`.
2. **Lease & Queue:** `ApiFunction` checks the project exists under `ownerId`, acquires an atomic DynamoDB project lease (preventing concurrent runs), persists the prepared job input, invokes `Worker` asynchronously with `{ ownerId, jobId }`, and returns `{ jobId }` within API Gateway's 28 s window.
3. **Deterministic + AI Execution:** `Worker` claims the job atomically (suppressing duplicate async deliveries) and runs up to 3 rounds:
   - Round 1 evaluates pairwise synthetic citizens (or private CSV rows loaded from `PrivateData`) locally through `@civic/core`'s `runJourney`.
   - Rounds 2–3 reserve estimated microdollars in DynamoDB, call Bedrock with aggregate counts and rule text only (never raw CSV rows) to propose edge-case citizens, and re-run `runJourney`.
4. **Persist & Poll:** After each round, `Worker` writes updated project state to DynamoDB (spilling bodies > 300 KB to immutable S3 objects), appends job progress events, and reconciles actual token cost. The browser polls authenticated job status until terminal completion.

*(In local development, the same Hono app runs on loopback with in-memory SSE jobs and atomic file storage in `apps/api/.data`.)*

## Where data lives

- **Frontend bundle:** Private S3 bucket (`Assets`, AES-256, Block Public Access, HTTPS-only, OAC scoped to the distribution ARN).
- **Project state, leases, jobs, and spend counters:** DynamoDB `State` table (`PAY_PER_REQUEST`, SSE enabled, Point-in-Time Recovery enabled, `Retain` deletion policy). Every item key is prefixed by the verified Cognito `sub`. Job and event items expire automatically after 1 day via TTL (`expires`).
- **Large project snapshots & private CSV uploads:** Private S3 bucket (`PrivateData`, AES-256, versioning enabled, HTTPS-only, `Retain` policy). Raw CSV uploads stay isolated at `users/<ownerId>/uploads/<projectId>.json` and are never sent to Bedrock. Temporary job inputs expire after 30 days; non-current versions expire after 30 days.
- **Cross-Region AI inference note:** Bedrock uses global inference profiles (`global.*`) and the existing Standard-tier guardrail uses the APAC cross-Region profile (`apac.guardrail.v1:0`), so prompt evaluation may traverse supported AWS Regions outside Malaysia. Confirm data residency approval before uploading live personal data.

## Security and cost controls

- **Tenant isolation & web security:** Owner identity always comes from verified JWT `sub`, never client parameters. Strict CORS allowlist (`WEB_ORIGIN` / `ALLOWED_ORIGINS`), CSRF origin checks on writes, safe React plain-text rendering (no raw HTML injection), and short-lived Cognito tokens.
- **Upload & input guards:** Hosted uploads are capped at 4 MB; local parser caps enforce 10 MB (PDF/DOCX) and 5 MB (text/Markdown), real magic-byte signatures, `.docx` uncompressed size checks against zip bombs before opening, a 300,000-character extracted-text cap before any AI call, and strict length limits on Ask AI (500 chars) and Clarify answers (1,000 chars).
- **AI safeguards:** Existing Bedrock guardrail `civic-zero-dev-ai-guardrail` (ID `dyrceqp95huc`, version `1`, `ap-southeast-5`, Standard tier + APAC cross-Region profile) is wired via SAM template parameters `AiGuardrailId` and `AiGuardrailVersion` on `security/ai-hardening` (not yet deployed to `civic-zero-dev` or `civic-zero`). Every AI-assisted screen displays the standard AI disclaimer notice.
- **Spend limits & throttling:** Every Bedrock call atomically reserves estimated microdollars in DynamoDB against three simultaneous caps — global (prod $10, dev $8), per-user (prod $2, dev $5), and per-run ($1) — rejecting calls with HTTP `429` before invocation if any cap would be exceeded. API Gateway throttles at 25 req/s (burst 50), with optional regional WAF (`EnableWaf=true`, 600 req/5 min per IP).
- **Observability & credentials:** `infra/readiness.yaml` adds a USD 20 monthly AWS Budget (credits excluded; alerts at 50%/75%/100% actual) and 6 CloudWatch alarms (`>= 1` Lambda error or API Gateway 5XX in 5 minutes across prod and dev). All 6 CloudWatch log groups (CodeBuild + Lambda) use 7-day retention ([readiness-setup.md](deployment/readiness-setup.md)). Deployments use temporary least-privilege IAM roles via CodeBuild (no static keys), scheduled for removal on **18 January 2027**.
