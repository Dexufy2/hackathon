# Tasks: Policy World (step 8, Explore)

All tasks were done on 17 December 2026 and released to production through `main`.

- [x] 1. Add the shared `WorldData` contract (`types.ts`). _Requirements: 2.1_
- [x] 2. Build the world from a project's saved tests with no AI call (`data/buildWorldData.ts`), with the 200-citizen cap that keeps every newly helped and newly blocked person. _Requirements: 1.3, 2.1, 2.2, 2.3_
- [x] 3. Add deterministic Malaysian-plausible names (`data/displayName.ts`). _Requirements: 2.4_
- [x] 4. Read each journey step, its clause and the stated aid amount (`data/journeySteps.ts`), for both versions. _Requirements: 3.2, 4.1_
- [x] 5. Add fixtures and tests for SKAS, BUDI MADANI, STR & SARA, and an amendment side effect. _Requirements: 2.1, 4.3_
- [x] 6. Add the HUD: citizen picker, stop card, policy switch, live counter, change tags, ending card, pause card and sound toggle (`ui/`). _Requirements: 3.1, 3.4, 4.1-4.4, 5.1, 5.3_
- [x] 7. Add English and Bahasa Malaysia words, districts and quests (`story/`). _Requirements: 5.2_
- [x] 8. Build the 3D town engine: plaza, buildings, guided walk, car, camera (`engine/`), and map each step to a building (`engine/stops.ts`). _Requirements: 3.1, 3.3_
- [x] 9. Open the town as step 8 at `/projects/:id/explore`, locked before a test and with a plain empty state (`ExploreRoute.tsx`). _Requirements: 1.1, 1.2_
- [x] 10. Wrap the game in `GameBoundary` and load the engine only on this screen. _Requirements: 5.4_
- [x] 11. Add "Play as this citizen" links from the results into the town. _Requirements: 3.1_
- [x] 12. Add the Playwright e2e suite for Explore and a citizen's journey at 1440 and 1280 pixels. _Requirements: 1-5_
- [x] 13. Release through `development` to `main` and deploy to production.
