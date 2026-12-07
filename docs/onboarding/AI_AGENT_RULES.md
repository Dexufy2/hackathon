# AI Agent Rules (Civic Zero)

Copy-paste these rules into your AI coding assistant's system prompt or project instructions before generating code in `Dexufy2/hackathon`.

---

## Hard Verified Facts (Do Not Hallucinate)

1. **Monorepo Layout**:
   - `packages/core` (`@civic/core`): Pure TypeScript + Zod domain types/utils. No Node built-ins, `@aws-sdk/*`, `hono`, or `react`.
   - `apps/api` (`@civic/api`): Hono + `@hono/node-server` + Zod + AWS SDK v3 (`app.ts`, `main.ts`, `lambda.ts`, `worker.ts`, `features/`, `services/`). **NOT Express or Fastify.**
   - `apps/web` (`@civic/web`): React 19 + Vite 8 + React Router 7 + Tailwind CSS v4 + shadcn/ui (`App.tsx`, `features/`, `components/`, `services/`). **NOT Next.js.**
   - `scripts/`: Data pack builder (`buildDataPack.ts`), Lambda packaging (`packageLambda.sh`), and smoke checks (`smokeProd.mjs`, `smokeLambda.mjs`).
   - `infra/`: AWS SAM template (`infra/template.yaml`) for CloudFront, S3, Cognito, API Gateway, Lambdas, and DynamoDB.
2. **Auth**: `oidc-client-ts` + Amazon Cognito Hosted UI (`apps/web/src/services/auth.ts`). **NOT** AWS Amplify Auth, Firebase, Auth0, or NextAuth.
3. **No Password Endpoint**: There is **NO** `/api/login`, `/api/signup`, or custom password form. Sign-in redirects to Cognito Hosted UI via `signIn()`.
4. **Local Dev Needs Zero AWS**: `npm run dev` runs API (`127.0.0.1:8787`) and Web (`localhost:5173`) with `CIVIC_AUTH_MODE=local` and `CIVIC_STORAGE=local`. No `.env` or AWS credentials are needed for local UI work.
5. **ESLint Layer & Feature Boundaries (`eslint.config.js`)**:
   - **Web**: Never import using `@/*`. Use layer aliases from `apps/web/tsconfig.app.json` (`@components/...`, `@constants/...`, `@services/...`, `@utils/...`, `@features/...`, `@hooks/...`, `@config/...`, `@domain/...`, `@navigation/...`). `components/**` cannot import `features`, `services`, `hooks`, `navigation`, or `config`.
   - **API**: Import features only through their `index.ts`; only `services` read `config`; `services` never import `features`.
   - **Cross-feature**: Neither `apps/web/src/features/*` nor `apps/api/src/features/*` may import sibling features directly.
6. **Single Env Readers**: Only `apps/api/src/config/env.ts` reads `process.env`; read custom `VITE_*` env vars only in `apps/web/src/config/env.ts` (Vite's built-in `import.meta.env.DEV` is fine for dev-only UI preview guards).

---

## Starter Task Scope (First PR Only)

For your **first starter assignment** (Login Page Upgrade), keep changes within these task-specific boundaries (these apply only to this starter PR, not future full-stack tasks):

- **Allowed**:
  - `apps/web/src/App.tsx`
  - `apps/web/src/components/**` (new `LoginScreen` component & `.test.tsx`)
  - `apps/web/src/constants/copy.ts` (only if adding UI copy)
- **Leave untouched in this starter PR**:
  - `apps/web/src/services/auth.ts` (preserve OAuth2/PKCE, `sessionStorage`, and `/logout` contract)
  - `apps/api/**`, `packages/core/**`, `infra/**`, `scripts/**`, `.github/workflows/**`

---

## Mandatory Verification Before Reporting Done

Run the full monorepo checks from the repository root and report exact results (use `npm -w apps/web run test` for quick frontend-only iteration, and `npm test` before opening a PR):

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

---

## Strict Git & PR Discipline

- Branch **only** from `origin/development`.
- Open PRs targeting **`development`**.
- **NEVER** commit to, push to, or branch from `main`.
- **NEVER** commit `.env`, AWS account IDs, tokens, or credentials.
