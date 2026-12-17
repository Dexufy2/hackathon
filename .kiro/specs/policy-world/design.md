# Design: Policy World (step 8, Explore)

## Overview

Policy World turns a finished test run into a small 3D town. It is a front-end feature only: it reads the project the app has already loaded, replays the saved test suite through the rules engine, and draws the result. It adds **no new API route, no new AWS resource and no AI call**, so it adds no Bedrock cost and no new safety risk.

```mermaid
flowchart LR
  Project["Project already loaded (versions, suite, runs)"] --> Build["buildWorldData (rules engine replay, no AI)"]
  Build --> World["WorldData: citizens, journeys, totals"]
  World --> HUD["React HUD: citizen picker, stop card, policy switch, counter, ending card"]
  World --> Engine["3D town engine (Three.js), loaded only on this screen"]
  Engine --> Stops["stops.ts: which building checks each step"]
```

## Where the code lives

All code is in `apps/web/src/features/policyWorld/`.

| Folder / file | Job |
| --- | --- |
| `types.ts` | The `WorldData` contract shared by the data, the HUD and the engine. |
| `data/buildWorldData.ts` | Picks the original and amended versions, replays every test citizen through `@civic/core` (`runJourney`), and builds outcomes, reasons, journeys, change tags and totals. Caps the town at 200 citizens, always keeping newly helped and newly blocked people. |
| `data/displayName.ts` | Deterministic, Malaysian-plausible names, never a real person. |
| `data/journeySteps.ts` | Turns engine steps into readable stops, with the clause and the stated aid amount. |
| `engine/` | The 3D town: layout, buildings round a plaza, the guided walk, the drivable car, camera, audio, and `stops.ts`, which maps each step to a building from its words. |
| `story/` | Districts, quests and the English and Bahasa Malaysia words. |
| `ui/` | HUD pieces: `CitizenSelect`, `StopCard`, `PolicyPanel` (switch and counter), `EndingCard`, `PauseCard`, `SoundToggle`, badges. |
| `ExploreRoute.tsx`, `ExploreScreen.tsx`, `GameBoundary.tsx` | Step 8 at `/projects/:id/explore`: the locked and empty states, and an error boundary so a failed 3D load never breaks the app. |

## Key decisions

1. **No AI in the town.** Outcomes, clauses, counts and amounts come only from the rules engine, the same replay as the Refine step's retest. This keeps the numbers right and costs nothing.
2. **Original and amended.** The original is the first tested confirmed version; the amended is the latest confirmed version after it. Steps of the two versions are paired by kind and order, since an amendment can reword a label.
3. **Deterministic town.** `stops.ts` and the seeded random generator (`engine/rng.ts`) make the same policy always build the same town, so the demo is repeatable.
4. **Lazy load.** The 3D engine loads only when Explore opens, so the rest of the app stays fast.
5. **Safe failure.** `GameBoundary` catches a WebGL or engine error and shows a plain message.

## Testing

- Unit tests: `buildWorldData.test.ts`, `journeySteps.test.ts`, `displayName.test.ts`, `worldFixtures.test.ts`, `useWorldData.test.ts`, `engine.test.ts`, `stops.test.ts`, `guidedWalk.test.ts`, `audio.test.ts`, `story.test.ts`, `PolicyWorldHud.test.tsx`, `ExploreRoute.test.tsx`, `ExploreRoute.playAs.test.tsx`.
- Fixtures for the three sample policies: `skasWorldFixture.ts`, `budiMadaniWorldFixture.ts`, `strSaraWorldFixture.ts`, plus `sideEffectWorldFixture.ts` for an amendment that blocks someone new.
- Playwright e2e: the Explore step and a citizen's journey, at 1440 and 1280 pixels wide.

## Security and cost

- No new permission, route, table, bucket or model call.
- Only synthetic test citizens are shown; names are generated.
- The guardrail, input limits and spending caps of the rest of the app are unchanged.
