# Tech: Civic Zero

- **Language:** TypeScript on Node.js 22.12 or newer, npm workspaces.
- **Web:** React 19, Vite, Tailwind 4. **API:** Hono on AWS Lambda. **Rules:** pure TypeScript in `packages/core`.
- **AWS:** Bedrock, Lambda (API and Worker), API Gateway, Cognito, DynamoDB, S3, CloudFront, CloudWatch. Region `ap-southeast-5`. Built with AWS SAM in `infra/template.yaml`.
- **Models:** set in `apps/api/src/config/env.ts`. See `docs/model-choice.md`.
- **AI calls:** only through `callForJson` in `apps/api/src/services/bedrockService.ts`, which adds the guardrail, time limit, retries, token cap and spend limit. Never call Bedrock another way.
- **Prompts:** only in `apps/api/src/services/ai/prompts.ts`.
- **Checks before a commit:** `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`. Tests use fake AI replies and never call AWS.
- **Deploys:** a merge into `development` or `main` deploys by itself. Do not deploy by hand.
- **Secrets:** none in the repository. Local sign-in uses the AWS SSO profile in the README.
