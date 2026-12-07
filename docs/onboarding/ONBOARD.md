# Civic Zero Teammate Onboarding

Welcome to **Civic Zero** (`Dexufy2/hackathon`). This pack gets you running locally in minutes and defines the exact boundaries for frontend, AWS, and AI-assisted work.

## Documentation Index

| Guide | Purpose |
| --- | --- |
| [ONBOARD.md](./ONBOARD.md) | Tech stack, Git workflow, zero-AWS local quickstart, and pre-PR checks |
| [LOGIN_PAGE_BRIEF.md](./LOGIN_PAGE_BRIEF.md) | First Assignment (Starter Task): upgrading the Civic Zero Login Page |
| [AWS_SETUP.md](./AWS_SETUP.md) | AWS CLI SSO setup, live `civic-zero-dev` architecture, and CloudWatch debugging |
| [AI_AGENT_RULES.md](./AI_AGENT_RULES.md) | Copy-paste anti-hallucination ruleset for AI coding agents |

---

## Verified Tech Stack

- **Runtime & Monorepo**: Node.js `22+`, npm workspaces (`packages/*`, `apps/*`) defined in `package.json`.
- **Shared Core (`packages/core`, `@civic/core`)**: Pure TypeScript + Zod (`zod`). No Node built-ins, AWS SDK, Hono, or React imports (enforced by `eslint.config.js`).
- **Backend API (`apps/api`, `@civic/api`)**: Hono (`hono`, `@hono/node-server`), Zod, AWS SDK v3 (`@aws-sdk/client-bedrock-runtime`, `@aws-sdk/client-dynamodb`, `@aws-sdk/lib-dynamodb`, `@aws-sdk/client-s3`, `@aws-sdk/client-lambda`), and `aws-jwt-verify`.
- **Frontend SPA (`apps/web`, `@civic/web`)**: React 19 (`react`, `react-dom`), Vite 8 (`vite`), React Router 7 (`react-router`), Tailwind CSS v4 (`@tailwindcss/vite`, `tailwindcss`), shadcn/ui primitives (`radix-ui`, `lucide-react`), and `oidc-client-ts` for Amazon Cognito Hosted UI OAuth2.
- **Testing & Quality**: ESLint 9 (`eslint.config.js`), TypeScript (`tsc`), Vitest + React Testing Library (`vitest`, `@testing-library/react`), and Playwright (`playwright.config.ts`).

---

## Repository Map (Full-Repo Orientation)

Civic Zero is a full-stack TypeScript monorepo. Your first starter task focuses on the Login Page in `apps/web`, and you will work across the broader codebase in subsequent tasks:

| Path | Role | Key Entry Points |
| --- | --- | --- |
| `packages/core` | Pure domain types, schemas, and shared logic (`@civic/core`) | `packages/core/src/index.ts`, `types/`, `utils/` |
| `apps/api` | Hono REST API, local/AWS storage, Bedrock AI & durable worker | `apps/api/src/app.ts`, `main.ts`, `lambda.ts`, `worker.ts`, `config/env.ts`, `features/` |
| `apps/web` | React 19 + Vite SPA, Signboard design system, Cognito OIDC client | `apps/web/src/App.tsx`, `services/auth.ts`, `navigation/`, `features/`, `components/ui/` |
| `scripts/` | Data pack builder, Lambda packaging, and production/Lambda smoke checks | `buildDataPack.ts`, `packageLambda.sh`, `smokeProd.mjs`, `smokeLambda.mjs` |
| `infra/` | AWS SAM template defining CloudFront, S3, Cognito, API Gateway, Lambdas, DynamoDB | `infra/template.yaml` |
| `e2e/` | Playwright end-to-end tests | `playwright.config.ts`, `e2e/` |

---

## Git & Branch Workflow

- **`main` is production**: Pushing or merging to `main` triggers `.github/workflows/ci.yml` and auto-deploys the `civic-zero` stack via `.github/workflows/deploy.yml`. **Never push directly to `main` or branch from `main`.**
- **`development` is integration**: Merging to `development` triggers CI and auto-deploys the `civic-zero-dev` stack via `.github/workflows/deploy-dev.yml`.
- **Your workflow**:
  1. Always branch from `development`:
     ```sh
     git fetch origin
     git checkout -b feat/<your-branch> origin/development
     ```
  2. Open Pull Requests targeting **`development`** (never `main`).

---

## Zero-AWS Local Dev Quickstart

You do **not** need AWS credentials, Cognito, or a `.env` file to run the app or work on frontend UI locally.

1. **Install dependencies**:
   ```sh
   npm ci
   ```
2. **Start API + Web dev servers**:
   ```sh
   npm run dev
   ```
   From `package.json`, `apps/api/src/config/env.ts`, and `apps/web/vite.config.ts`:
   - **Web (Vite)**: `http://localhost:5173` (`WEB_PORT=5173`, `strictPort: true`)
   - **API (Hono)**: `http://127.0.0.1:8787` (`API_HOST=127.0.0.1`, `API_PORT=8787`)
   - **Local storage**: `apps/api/.data` (`CIVIC_DATA_DIR`)

### Why local dev skips login automatically

In `apps/api/src/config/env.ts`, `CIVIC_AUTH_MODE` defaults to `'local'` outside production/Lambda (requires loopback `API_HOST` and `NODE_ENV !== 'production'`). When `GET /api/auth/config` returns `{ enabled: false }`, `apps/web/src/services/auth.ts` returns `'local'` and `apps/web/src/App.tsx` renders `<RouterProvider router={router} />` directly without a sign-in gate.

*(Optional)* Reference `.env.example` at the repo root if you need to override ports (`API_PORT`, `WEB_PORT`) or point to an AWS profile (`AWS_PROFILE=civic-zero`, `AWS_REGION=ap-southeast-5`). Never commit `.env`.

---

## Required Pre-PR Verification

Run the full monorepo checks from the repo root before opening a PR against `development`:

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

For fast frontend-only iteration during UI work, you can also run `npm -w apps/web run test`. All four root checks are enforced in `.github/workflows/ci.yml` alongside `npm run smoke:prod` and SAM build/smoke checks.
