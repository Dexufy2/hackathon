# Text and logic fixes: report (2026-12-08)

Branch `fix/text-logic-skas`, cut from `development-vercel` at b964571. One commit per task or item, with files staged
by explicit path. No AI calls: every test ran with AWS switched off (`AWS_PROFILE=civic-zero-offline
AWS_CONFIG_FILE=/dev/null AWS_SHARED_CREDENTIALS_FILE=/dev/null`). No model IDs or tiers changed.

The coordinator set a time box (cut-off 20:50), so the work followed its priority list from the top down. Items it
marked DEFER, and items that did not fit in the time, are listed under "Deferred" with the reason.

## Commits

| Commit | Task | What changed |
| --- | --- | --- |
| 4441e29 | 1 | Each step's channels are checked against that step's own quote (core `channelEvidence.ts`, `guardStepChannels`). |
| ac4a9e1 | 2 | Citizenship and state conditions in the schema and engine, plus a "not modelled" list for requirements no rule can check (core `unmodelledRules.ts`, `splitUnmodelled`). |
| cbf7abb | 3 | Page footers and the reference list stay out of clauses (core `clauseSplitter.ts`). |
| f7029c7 | 4 | Report wording: severity and "New" follow the facts (`FACT_WORDS_RULE`, the `miscalledCritical` check, `statusFact`). The Malay writer it added was removed again in 3f1e4a4. |
| 9f694e0, b8046fd | 5 | Amendment prompt: chase a barrier into other clauses and name any clause that still blocks; copy untouched text word for word; name only agencies the policy already names. Core `namesNotInPolicy` flags new acronyms in the rationale. |
| 9620334 | 6 | An issue that more test citizens hit after a retest counts as worse (core `isWorse`). |
| 8db155f | 7 | Web wording: readings without "We read this as:" (`readingText`), place-aware household lines (`householdsIn`), and "Fixed" wording. |
| 6c3da49 | 1 (follow-up) | "application" means the claim form, not an app; a step that is only a deadline, in a clause with no deadline rule, becomes a Prepare question. |
| 62ec5e2 | Generality | Sample policy names removed from code comments. |
| ba163c3 | Splitter | A section's numbered list (for example "1. Households…" under "2. ELIGIBILITY CRITERIA") stays inside its section and no longer starts new clauses. Tested on the real text of all 3 sample PDFs and a sentence-case case. |
| 72fd9b4 | Priority 2 / Task 10 | One shared "got worse" fact (core `retestSummary`) for the Results headline, the worse block and the Report. |
| 7aafd86 | Priority 3 / item 8 | Issues: one "Fix all open issues (N)" button with "Uses AI." under it. The critical button, checkboxes, "Select critical" and "Clear selection" are deleted. |
| 76e92b3, ebee034 | Priority 6 / A2 | Issues opens the first issue the list shows, never a hidden fixed one. When every issue is fixed it opens none, so the empty list shows on its own. |
| 8ee6213 | Priority 4 | Results: Version history and More checks ("Look for new issues") deleted, with their components and copy. |
| 3f1e4a4 | User decision | The Report summary and recommendations are always written in English. |
| a09ac35 | Report | This report (first version). |
| cc39b7f | (a) / A1 | Refine's empty state: one "Fix all open issues (N)" button sending every open issue (`fixCritical` deleted), and "Go to Report" with no fix button once the latest fix version is retested. |
| f2b700a | Priority 2 follow-up | The Report reads a retest's household change from the report's delta when the retest has none, so it never says "nothing got worse" above a line showing more blocked households. |
| 865d7c3 | A1 | Core `fixRetested` is the one rule for "the latest fix version has been retested". Issues hides the fix panel from the route (BatchFixPanel itself untouched) and Refine shows Go to Report. |
| 5dd2b72 | (b) / F1, A3 | Approve & retest no longer stops on reread questions. Each open question takes the AI's proposed reading as a Confirm answer, with no AI call, and is recorded as "Read as (clause N): …" in the sign-off record, which the Report shows. |
| b3e4c8f | (c) / priority 8 | Each Refine amendment card shows its issue IDs (already there), "Covers N test citizens" and "Trade-off: …". The amendment prompt and schema ask for `tradeoff` (optional, so older drafts load), and core's plan check carries it through. |

## Shared "got worse" fact (72fd9b4)

- Core `summarizeOutcomes` now also gives `moreBlockedHouseholds` and `fewerEligibleHouseholds`, from the retest's
  `impactDelta`. `gotWorse` is true when any of these holds:
  - a test citizen lost their claim;
  - an issue got worse;
  - more modelled households are blocked;
  - fewer modelled households are eligible.
- People, issues and households stay in separate fields and are never added together.
- `retestOutcomes` and `retestSummary` are the one summary that every screen and the Report read:
  - Web: `resultsFacts.ts` builds the headline and the worse detail from it.
  - API: `reportFacts.retestWorse` builds the facts the AI sees (`retests[].gotWorse`).
  - API: `reportSections.worseLine` builds one Report line per retest, for example "V1 to V2: CZ-002 got worse; an
    estimated 279,489 more households now face a barrier.", or "V1 to V2: nothing got worse."
- When only the population got worse, the headline says: "No test citizen lost their claim, but an estimated 279,489
  more households now face a barrier." It never says "No regressions" in that case.
- A fall in the number who can claim reaches the headline through `fewerEligibleHouseholds`.
- The writer prompt says never to write that nothing got worse when `gotWorse` lists anything.
- Tests:
  - core `issueResolution.test.ts` uses the STR & SARA retest rebuilt from the live run (`strSara.retestV2`), with
    blocked households +279,489 and no citizen regressions, plus a case where eligible households fall.
  - web `resultsFacts.test.ts` checks the headline wording.
  - API `reportRoutes.test.ts` checks the Report line and the AI facts, and asserts the text never says "nothing got
    worse" or "no regressions".

How this stays general: the rule lives in one core function, `summarizeOutcomes`. It reads only verdicts, witness
counts and the modelled delta, never a policy's words. The SKAS fixtures (CZ-002 5 to 9) and the STR & SARA fixture
(population only) both test it.

## English-only Report (3f1e4a4)

- Reason: Malay output is not supported yet.
- `reportWriter.ts` keeps only the English system prompt and request. The Malay prompt, the `WRITERS` table and the
  `language` fact are removed.
- Core `policyLanguage.ts` and its test are deleted (git keeps them), and so is the export from core's index.
- A mocked route test gives a policy whose clauses are written in Bahasa Melayu. It checks that the system prompt
  and the request are English and that no `language` fact is sent.
- The reader, section filter and PDF prompts are unchanged and still accept Malay input.

## Issues: one fix button (7aafd86) and A2 (76e92b3)

- `batchSelection.fixAllAction` sends every open issue (new, open or reopened). The open counts stay above it.
- N counts every open issue. No field records an issue as an intended or expected exclusion yet, so there is nothing
  to subtract. When such a field exists, `fixAllAction` is the one place to filter it out.
- Results no longer sends a preselection (`{ select }`), so the Issues route no longer reads one.
- A2: `firstShownIssue` in `IssuesRoute.tsx` skips fixed issues, which the "All" list hides.

## Results removals (8ee6213)

- Deleted `VersionHistoryTable.tsx`, `DiscoveryBar.tsx` and `useDiscovery.ts`, with their copy (`historyTitle`, the
  version-history column words, `moreChecksTitle`, the `look*` and `stopLooking` words, and the dead "Fix remaining
  issues" and "Next actions" words).
- The version record is still on the Report: "Policy and versions" lists every version, and "Sign-off record" lists
  each confirmation.
- The API's discovery endpoint and the `startDiscovery` client stay, unused by the UI.
- The Methodology tab stays for now. Moving it to the Report is part of item 9, which is deferred.

## Splitter (ba163c3)

- Root cause: a numbered list inside a section ("1. Households…", "2. Senior citizens…") was read as new top-level
  clauses.
- The fix: `isNestedItem` and `followList` track the list's numbering and compare each item's heading style (`caps`,
  `title` or `item`) with the section headings. A nested "1." that continues a list no longer starts a clause.
- Effects:
  - Stored projects keep their clause ids. New readings follow the PDF's own numbering.
  - Report and issue citations follow the stored clauses.
  - `skasReplay.test.ts` re-splits the PDF text on purpose. Its new test shows the income rules now sit in clause 2.
- The coordinator's offline replay of SKAS version 1 after this fix:

  | Outcome | Before | After |
  | --- | --- | --- |
  | Can claim | 0% | 22.8% |
  | Blocked | 14.1% | 2.4% |
  | Unclear | 20.4% | 9.3% |
  | Not covered | 65.4% | 65.4% |

How this stays general: there is one rule, in core `clauseSplitter.ts` (`headingStyle`, `isNestedItem`,
`followList`). The tests run on all 3 samples (SKAS, BUDI MADANI, STR & SARA) from offline fixtures
(`budiMadaniFixture.ts`, `strSaraFixture.ts`), plus a sentence-case case.

## Earlier tasks: how they stay general

- Channel guard: one rule, in core `channelEvidence.ts`. Words are kept in one EN/BM table (`app` covers "application"
  only as the claim form), and deadline-only steps go through `timedClauses`. The tests use SKAS fixtures.
- Citizenship, state and not-modelled requirements: one function, core `splitUnmodelled`, routes anything a rule
  cannot check to the not-modelled list. It is never silently Not covered. The tests use SKAS fixtures.
- Footers and references: handled in the splitter. All 3 sample PDFs are tested.
- New agency names: one function, core `namesNotInPolicy`. It compares acronyms in the draft with the policy's own
  text, so it needs no word list.
- Wording: one helper, web `readingText`, and one copy function, `householdsIn`.

## Lead's list, A1–A7 and items 7–9: state

- Done:
  - A1: Refine and Issues offer no fix after a retest; Refine shows Go to Report (cc39b7f, 865d7c3). The "Start
    version 3 after a confirmation" button is not built.
  - A2: 76e92b3, ebee034.
  - A3 and F1: 5dd2b72. The "Read as" line is on the Report sign-off record; it is not yet shown on Results.
  - Item 8: the single fix button (7aafd86).
  - The Results removals (8ee6213).
  - The Refine fixes and trade-off line (b3e4c8f).
- Already in place on this branch:
  - I1: "All" hides fixed issues; the Fixed status option shows them.
  - D2: Results has no "Fix remaining issues".
  - D1: left as it is, as asked.
- Not done:
  - A4 and A5.
  - R1–R3, F2, F3.
  - I2, I3 (removing the Critical, Needs judgement and Open filters), I4, I5.
- Deferred by the coordinator:
  - A6, the version labels.
  - A7, Ask AI as a drawer.
  - Item 7, merging near-duplicate issues.
  - Item 9, the repeated-block cuts beyond Version history and More checks.
  - The Prepare question cap.
  - Priority 7, the quote-qualifier check. It moved to the agent that now owns reading accuracy.

## Deferred, with reasons

- Time box, so these were not started:
  - Task 8: policy area exclusions.
  - Task 9: the placeholder guard (conditions that can never fail), the singles category and the list-gate prompt
    rules.
  - The rest of Task 10: one "New issues" count across screens, and Report figures that match the named version.
  - Three-sample tests for the earlier fixes. The channel guard, the citizenship and state conditions and
    `namesNotInPolicy` are still tested on SKAS fixtures only; the generality condition asks for all three samples.
  - Removing the dead discovery code: `startDiscovery`, the `/versions/:v/discover` route, the 'discovery' job kind
    and core's `versionHistory`.
- Typed own readings ("Your answer: C") were not pursued, as instructed.

## Known gaps and flakes

- The `testRunLoop.test.ts` flake failed once in a full run, then passed alone and on rerun.
- `RefineScreen.test.tsx` timed out once at 5 s while the machine was busy, then passed on rerun.
- The Playwright specs in `e2e/` are not part of `npm test` and were not run. `e2e/remediation.spec.ts` still expects
  the removed "Fix all critical issues", "Fix remaining issues", Version history and checkbox controls. It needs
  updating before the next e2e run.
- The report facts changed shape (`gotWorse` added, `language` removed). Every saved Report summary will therefore
  read as stale until it is written again.

## Checks at the final commit

These ran at b3e4c8f, the last code commit. The report commit adds no code.

| Check | Result |
| --- | --- |
| `npm test` (AWS off) | core 325 passed (26 files), api 505 passed (45 files), web 689 passed (88 files) |
| `npm run typecheck` | clean |
| `npm run lint` | clean |
