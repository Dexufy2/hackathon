# To-do: "Add your own test person"

> Extra task for the Stage 2 build. Start it only after Task 21 of `2026-12-05-stage2-build-plan.md` is done. It uses the same rules, types and design process as that plan.

**Goal:** An officer types a short description of a real case they have in mind, for example "A fisherman in Mukah, 52, earns about RM3,000, no phone signal at home". The AI turns it into fixed facts. The officer checks and edits those facts, then saves. The person joins the saved citizens, is tested at once, and is replayed on every retest like any other citizen.

**Why:** Officers think in real cases. This lets them test the exact person they are worried about, and it makes a strong demo moment.

## Rules

- The AI only drafts facts. The officer must review and press "Add to tests" before anything is saved.
- Every fact from the description gets source `assumed`. The AI can never mark a fact `data`. Facts the description doesn't mention get value `'unknown'` with source `unknown`, and the preview says so.
- Fact values must be valid levels for the fixed fact keys in Task 2. Anything else is dropped and listed as "Couldn't use: ...".
- The outcome comes only from `runJourney`. The AI never says whether the person can claim.
- The description is limited to 500 characters. Raw descriptions are stored with the citizen so the officer can see what they typed.
- Officer-added people are never deleted by a new run, and they are replayed on every retest.

## Changes

**Core, `packages/core/src/types/citizen.ts`:**
- Add `'officer'` to `Citizen['origin']`.
- Add an optional `description?: string` to `Citizen`.

**API:**
- Create `apps/api/src/services/ai/personDrafter.ts` with `draftPerson(input: { model: PolicyModel; description: string }): Promise<Result<{ data: CitizenProposal & { notUsed: string[] }; call: AiCall }>>`. Tier `fast`, `maxTokens` 800. It reuses `CitizenProposalSchema` and adds `notUsed`.
- Create `apps/api/src/features/officerPeople/index.ts` and `officerPeopleRoutes.ts`:
  - `POST /api/projects/:id/people/draft` with `{ description }`. Returns the draft: name, story, facts with sources, `notUsed`, and the list of unknown facts. It saves nothing.
  - `POST /api/projects/:id/people` with the officer-edited draft. Validates facts against the schema, assigns id `CZ-OFF-001` and up, origin `officer`, source rules above, then runs `runJourney` on the latest confirmed version, updates issues with `groupIssues` and coverage with `measureCoverage`, saves, and returns `{ citizen, journey }`.
  - `400` with `{ error: 'Keep the description under 500 characters.' }` when it is too long.
- Modify `revisionWorkflow.ts` `retest` only if needed: officer people are already in `project.suite`, so they should replay with no change. Add a test to prove it.

**Web:**
- Create `apps/web/src/features/officerPeople/` with `index.ts`, `AddPersonButton.tsx` and `AddPersonDialog.tsx`, plus `services/peopleApi.ts`.
- The button "Add your own test person" appears on the Test screen and the Issues screen.
- The dialog has three states:
  1. **Describe:** a text box with the hint "Describe someone you're worried about: age, income, where they live, phone and internet, whether they can travel."
  2. **Check:** the drafted facts, each with its source tag and editable. Unknown facts are listed under "Not mentioned, so unknown". `notUsed` items are listed under "Couldn't use". The draft is marked "Suggested by AI". Buttons: "Add to tests" and "Back".
  3. **Result:** the person's `CitizenCard` with their journey and outcome, plus a link to the issue they now witness, if any.
- Officer-added people are marked "Added by you" wherever citizens are listed.

## Tests

- [ ] **Core:** `Citizen` with origin `officer` and a `description` passes the schema.
- [ ] **API, draft:** the AI mock returns a fact with source `data` and a fact `appAccess: 'maybe'`. Expect the source stored as `assumed`, and `'maybe'` moved to `notUsed`.
- [ ] **API, draft:** a description that never mentions travel gives `counterReachable` value `'unknown'`, source `unknown`.
- [ ] **API, save:** with the SKAS fixture V1, a person with income RM3,000, `appAccess: 'not_usable'` and `counterReachable: true` saves as `CZ-OFF-001`, the outcome is `blocked`, and they appear as a witness of issue key `10:step:acknowledge:channel`.
- [ ] **API, save:** a 501-character description returns `400` with the exact message above.
- [ ] **API, retest:** after creating V3 "app or counter", the officer person is replayed and the transition is `fixed`.
- [ ] **Web:** "Add to tests" is not shown until the draft has loaded, and the draft shows the "Suggested by AI" mark.
- [ ] **Web:** after saving, the result state shows the `CitizenCard` with the outcome word, not just a colour.

## Done when

All tests above pass, `npm run lint` shows no boundary violations, the layout was approved through the plan's Section 2 design process, and the demo can add "Pak Hamid, 64, fisherman in Mukah, no phone signal" live and see him blocked at clause 10, then fixed in V3.
