# T3: timed rollback drill on the dev stack

Run on 17 December 2026 against `civic-zero-dev` only (account `086848359830`, region `ap-southeast-5`). Production was not touched. Times are Malaysia time (MYT, UTC+8).

## What the drill covers

The drill re-deployed the **last known-good commit** through the normal development workflow and timed it from the start of the run to a passing health check.

The deploy workflows cannot deploy an older commit. Their stale-commit guard deploys only the current head of `development` (dev) or `main` (production). So a real rollback is:

1. revert the bad change in a pull request;
2. merge it, which makes the reverted code the new head;
3. the same workflow deploys it.

This drill timed step 3, the part that touches AWS. Steps 1 and 2 are a normal reviewed pull request.

- **Commit deployed:** `bf499b3` (head of `development`, the same commit as `main` and the tag `last-working-2026-12-17`).
- **Workflow run:** [Deploy Civic Zero Development #49858797764](https://github.com/Dexufy2/hackathon/actions/runs/49858797764), started with `gh workflow run deploy-dev.yml --ref development`, on the CodeBuild runner `civic-zero-dev-sandbox-193-deploy`.
- **Deployer permissions:** the run used the tightened `civic-zero-dev-sandbox-193-codebuild-deployer` policy, applied about 01:15 the same night. So the drill also shows the tightened role still deploys the current template.

## Timeline

| Time (MYT) | Event |
|---|---|
| 01:24:45 | Before snapshot: health `200`, stack `UPDATE_COMPLETE`, data counts below |
| **01:25:02** | **Start:** workflow dispatched |
| 01:25:25 | Job started on the CodeBuild runner |
| 01:25:34 | Stale-commit guard: `Verified target SHA bf499b3… matches origin/development` |
| 01:26:36 – 01:27:30 | `npm ci`, build, offline smoke, `packageLambda.sh`, `sam validate --lint`, `sam build`, Lambda smoke (54 s) |
| 01:27:30 – 01:27:41 | `sam deploy`: `No changes to deploy. Stack civic-zero-dev is up to date` (11 s) |
| 01:27:41 – 01:28:23 | SPA upload to S3, CloudFront invalidation, route checks (42 s) |
| 01:28:30 | Workflow finished: **success** |
| **01:28:42** | **End:** health check below returned `200` |
| 01:28:52 | After snapshot finished |

**Elapsed: 220 s (3 min 40 s)** from dispatch to a confirmed healthy API. The workflow alone took 208 s (dispatch to green).

The stack was already on this commit, so CloudFormation had nothing to change. A rollback that also changes the template adds the stack update time. The last two template updates of `civic-zero-dev` took 63 s (16 Dec, 22:58:20 to 22:59:23) and 26 s (16 Dec, 23:17:48 to 23:18:14).

## Health check at the end

```console
$ curl -sS -w ' [HTTP %{http_code}]' "$API_URL/api/health"
{"status":"ok","checks":{"datapack":true,"storage":true}} [HTTP 200]
$ curl -sS -o /dev/null -w 'HTTP %{http_code}' "$FRONTEND_URL/"
HTTP 200
```

`$API_URL` and `$FRONTEND_URL` are the `ApiUrl` and `FrontendUrl` outputs of `civic-zero-dev`. The workflow also passed its own checks: the SPA root, `/api/health`, `/api/auth/config`, `/api/datapack`, and `401` on `/api/projects` without a sign-in.

## Data kept

Counts only. No item, key or file name was read out.

| Check | Before (01:24:45) | After (01:28:42) |
|---|---|---|
| DynamoDB table `civic-zero-dev-State-4JQ78LJRTE4P` | `ACTIVE`, created 2026-12-16 10:55:16 | `ACTIVE`, created 2026-12-16 10:55:16 |
| Items in that table (`scan --select COUNT`) | 66 | 66 |
| Private data bucket: object versions, total bytes | 15, 2,730,772 | 15, 2,730,772 |
| Frontend bucket: objects | 304 | 304 |
| Stack `civic-zero-dev` last updated (UTC) | 2026-12-16 15:17:48 | 2026-12-16 15:17:48 (unchanged) |

The table and the private data bucket have `DeletionPolicy: Retain` in `infra/template.yaml`, and a deploy never writes to them.

## Other rollback safeguards

- **Failed updates roll back on their own.** CloudFormation's default rollback is on: neither deploy workflow passes `--disable-rollback`, so a failed `sam deploy` returns the stack to its last good state. The workflows then check the site, and a failed check fails the run.
- **Earlier frontend files are kept.** From WA-10 on, the frontend bucket is versioned: previous `index.html` and bundle versions are kept for 30 days and can be restored by hand.
- **A known-good tag.** `last-working-2026-12-17` marks the last verified production commit. After the WA-10 release, a new tag `last-working-2026-12-17-v2` is added instead of moving the old one.

To run the drill again (dev only):

```sh
gh workflow run deploy-dev.yml --repo Dexufy2/hackathon --ref development
gh run watch <run-id> --repo Dexufy2/hackathon --exit-status
```
