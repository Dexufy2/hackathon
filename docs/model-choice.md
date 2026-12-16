# Which AI model does which job, and why

Date: 16 December 2026. What ships is set in `apps/api/src/config/env.ts` (the `models` and `backups` blocks). The numbers below come from our blind model comparison of 16 December 2026 and the SKAS sample run review of 8 December 2026. The raw answers and grades stay outside git, in `apps/api/.data/model-compare/`.

## The models we use

The app sends each AI job to a **tier**, a group of jobs that use the same model. Each tier has a **main model** and may have a **backup model**. The app uses the backup only when the main model is down: busy (throttled), refused, or too slow. After a switch, that tier stays on the backup for 60 seconds, then tries the main model again. The backups come from other companies, so one company's outage does not stop the app.

| Tier | Jobs | Main model | Backup model |
|---|---|---|---|
| reading | Reads the policy into rules, rereads changed clauses, applies the officer's answers | Claude Sonnet 4.6 | Kimi K3 |
| reasoning | Finds edge-case test citizens, proposes fixes and amendments, writes the report summary | Claude Sonnet 4.6 | Kimi K3 |
| fast | Reads scanned PDF pages, skips boilerplate sections, judges unclear journeys, answers "Ask about this issue" | Claude Haiku 4.5 | Amazon Nova 2 Lite (disabled for citizen judgements) |
| sim | Simulates the test citizens | Amazon Nova 2 Lite | None |

## How we tested

- **Same input for every model:** the 3 sample policies (SKAS, BUDI MADANI, STR & SARA), with the app's own prompt, answer format and tool call.
- **Answer key first:** we wrote the correct answers before we saw any model output.
- **Blind grading:** the answers were shuffled and labelled with letters, with no model names.
- **Score:** 0 is perfect. Points are taken off for each mistake:
  - critical silent error: -3. A "silent error" is a wrong answer that comes with no question or warning, so the officer may not notice it.
  - other silent error: -2
  - safe miss: -1
  - needless question to the officer: -0.5
- **One run per model per policy (`n=1`).** This is the main limit of the test (see the end of this page).
- **Rubric and policy criteria:** See [Blind grading rubric and policy criteria](model-choice-rubric.md) for the protocol, penalty rules, sample-policy criteria, and tier decision matrix.

**Who this AWS account (Sandbox-193) can call:**
- **Works:** Claude Sonnet 4.6, Claude Haiku 4.5, Kimi K3, Kimi K3.1, Amazon Nova Pro and Amazon Nova 2 Lite. Amazon Ergo 1.0 also ran in round 2, but Bedrock often refused it as too busy.
- **Refused** ("not available for this account"): Claude Sonnet 5.5, GLM 5.4, GLM 5.3, Grok 4.7 and Grok 4.6.
- **Not tried** (we have not accepted their model agreements): the OpenAI GPT models and Claude Opus.

## Results: reading a policy (rounds 1 and 2)

| Model | Finished | Score (SKAS / BUDI / STR) | Total | Silent errors (critical) | USD per policy | Time per policy |
|---|---|---|---|---|---|---|
| Kimi K3 | 3/3 | -0.5 / -3 / 0 | -3.5 | 1 (0) | 0.19 | 23-62 s |
| Kimi K3.1 | 3/3 | -0.5 / -3 / -1 | -4.5 | 1 (0) | 0.40 (estimated) | 27-74 s |
| Claude Sonnet 4.6 | 3/3 | -6.5 / -3 / -4.5 | -14 | 4 (2) | 0.05 | 16-19 s |
| Nova 2 Lite | 3/3 | -15 / -11 / -10 | -36 | 13 (6) | 0.01 | 8-9 s |
| Nova Pro | 1/3 | failed / -5 / failed | - | - | 0.025 | about 31 s |
| Ergo 1.0 (round 2) | 2/3 | failed / -1 / -2.5 | - | 1 (0), on the 2 it finished | about 0.06 (estimated) | 47-56 s |

Kimi K3 "thinks" before it answers. This hidden reasoning used 7,000 to 22,000 output tokens. On long parts of a policy it reached the 8,192-token output limit, so the app split the part in half and read each half again. Kimi K3 also cannot use Bedrock prompt caching (saving repeated text so it costs less). Ergo failed SKAS in 4 tries: Bedrock refused it as too busy (throttling), and it was cut off at 8,192 tokens.

## Results: the other tiers (round 3, SKAS, one run each, graded blind)

| Tier | Main → backup tested | USD, main → backup | Blind verdict, main / backup | What we saw |
|---|---|---|---|---|
| reasoning | Sonnet 4.6 → Kimi K3 | 0.067 → 0.25 | Acceptable / **Good** | Kimi K3 was better on all 3 tasks. Sonnet's test citizens had stories that did not match their levels. Kimi K3 needed a 16,000-token output limit and was throttled 4 times. |
| fast | Haiku 4.5 → Nova 2 Lite | 0.014 → 0.007 | Acceptable / **Weak** | Nova said a route exists in 2 of 3 citizen judgements (critical). Nova read the scanned PDF better: Haiku garbled 4 key names. |
| sim | Nova 2 Lite → Haiku 4.5 | 0.013 → 0.036 | Acceptable / **Weak** | Haiku left the clause IDs empty for all 23 citizens, invented a deadline, and wrongly treated age 16 as an exclusion. |

## The choice for each tier, and why

- **Reading: Sonnet 4.6 is the main model, Kimi K3 is only the backup.**
  - Kimi K3 read most accurately: -3.5 against -14, with no critical silent errors against Sonnet's 2.
  - The trade-off: Kimi K3 costs about 4 times as much per policy (USD 0.19 against 0.05) and is slower (23-62 s against 16-19 s).
  - It also cannot use prompt caching, and the app gives it a flat floor of 16,000 output tokens per request (`minOutputTokens` in `apps/api/src/config/env.ts`) to leave room for hidden reasoning. In the reasoning test (round 3) it was throttled 4 times.
  - As the backup, it lets a reading still finish when Sonnet 4.6 is down.
  - Sonnet 4.6 is a stand-in. We planned to read with Sonnet 5.5, but this account refuses it. `env.ts` notes that reading should switch back when the account can call Sonnet 5.5.
  - **Before Sonnet 4.6:** reading used to run on Haiku 4.5. The SKAS sample run review (8 December) traced the two most damaging errors to Haiku misreading. It estimated that moving reading to Sonnet 4.6 would add about USD 0.16 per run (about USD 0.08 to 0.24). Reading runs on Sonnet 4.6.
- **Reasoning: Sonnet 4.6 main, Kimi K3 backup.** This is the same trade-off. Kimi K3 was rated better, but it cost about 4 times as much (USD 0.25 against 0.067) and was throttled 4 times.
- **Fast: Haiku 4.5 main, Nova 2 Lite backup (disabled for citizen judgements).**
  - Haiku was rated Acceptable and Nova Weak.
  - Nova runs only while Haiku is down. It costs half as much and reads scanned pages better.
  - When a backup judgement is recorded, `apps/api/src/features/testRuns/judgementIssues.ts` (`BACKUP_NOTE`) appends `"Written by the backup AI model while the main one was unavailable, so check it with extra care."` to `issue.aiNote`, and `apps/web/src/features/issues/IssueDetail.tsx` displays that note directly on screen.
  - Because Nova 2 Lite was rated Weak on citizen judgements (2 of 3 critical errors), `citizenReasoner` (`apps/api/src/services/ai/citizenReasoner.ts`) disables `fast` backup failover (`allowBackup: false`), keeping the deterministic `unknown` result rather than showing a weak fallback judgement.
- **Sim: Nova 2 Lite main, no backup.** Nova 2 Lite is the cheapest, and the many citizen calls need a cheap model. Haiku 4.5 was tested as the backup: it was rated Weak and cost almost 3 times as much. So there is no backup. When the simulation AI fails, the simulator keeps the code's own result for those citizens. The simulation AI can only make a result stricter (Blocked or Unclear). It can never make anyone eligible.
- **Not used:**
  - Nova 2 Lite for reading: 13 silent errors.
  - Kimi K3.1: no more accurate than Kimi K3, at about double the price.
  - Nova Pro and Ergo 1.0: each failed at least one policy.

## Limits of this test

- **One run per model per policy.** AI answers vary from run to run, so small score gaps may be chance.
- **Graders made judgement calls.** Under a softer ruling on "married couples need a child", Sonnet 4.6 scores -3.5 on SKAS instead of -6.5.
- **Sonnet's STR & SARA score changed** from -4.5 in round 1 to -3 in round 2.
- **Some prices are estimates:** those for Kimi K3.1 and Ergo.
