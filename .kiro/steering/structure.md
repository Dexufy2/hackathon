# Structure: Civic Zero

| Folder | What goes there |
|---|---|
| `packages/core` | Rules and calculations that decide an outcome. No AI, no network |
| `apps/api/src/features` | One folder per API feature, opened only through its `index.ts` |
| `apps/api/src/services` | Bedrock, storage, documents and jobs. They return a `Result` and do not throw |
| `apps/web/src/features` | One folder per screen |
| `apps/web/src/components` | Parts shared by screens |
| `apps/web/src/constants/copy.ts` | Words shown on screen |
| `infra` | AWS templates and permissions |
| `docs` | Architecture, setup guides, model choice, evidence |
| `.kiro/specs` | One spec for each improvement |

- A feature never imports another feature. Only services read `config`. `npm run lint` checks both.
- Tests sit beside the code as `*.test.ts` or `*.test.tsx`.
- Commits are small: `type(scope): what changed`.
