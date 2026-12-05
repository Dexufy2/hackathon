# Civic Zero

A local web app where a Malaysian policy officer uploads a draft aid policy as a PDF, checks how the AI read it, tests it against synthetic citizens grounded in DOSM data or their own list, investigates who gets blocked and why, fixes clauses, and replays the same citizens to catch fixes that work and side effects that hurt.

The AI (Amazon Bedrock) reads the policy and proposes edge cases. It never decides an outcome: every outcome comes from the rules engine in `@civic/core`, so results are repeatable.

## How to run it

Needs Node 22 or newer and the AWS CLI with the `civic-zero` SSO profile.

```sh
aws sso login --profile civic-zero   # repeat when Bedrock calls fail with auth_expired
npm install
npm run datapack                     # fetches DOSM tables into apps/api/data (Task 7)
npm run dev                          # API on :8787, web on :5173
npm test                             # Vitest in every workspace
npm run lint                         # ESLint, including layer boundaries
```

Copy `.env.example` to `.env` to change the profile, region or ports. No AWS access keys are ever stored in this repo.

## Folder map

| Folder | Holds |
|---|---|
| `packages/core` | `@civic/core`: every rule that decides an outcome. Pure TypeScript, no AI, no I/O. `src/types` for shapes and schemas, `src/utils` for logic. |
| `apps/api` | Hono server on Node. `src/config` reads env, `src/services` owns Bedrock, PDF, storage and jobs, `src/features` holds one folder per feature with an `index.ts` door. |
| `apps/web` | React + Vite. `src/features` per screen, `src/components` shared UI, `src/services` API calls, `src/hooks`, `src/constants`, `src/config`. |
| `scripts` | One-off tooling such as the DOSM data pack builder. |
| `docs/plans` | The build plan. |

## Where new code goes

- A rule that decides an outcome: `packages/core/src/utils`, with a test beside it.
- A Bedrock, file or HTTP call: a service in `apps/api/src/services`.
- A new API endpoint: the feature folder it belongs to, exported through that feature's `index.ts`.
- A new screen: `apps/web/src/features/<name>`, exported through its `index.ts`.

A feature never imports a sibling feature; `npm run lint` fails if one does.
