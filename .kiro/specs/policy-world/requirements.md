# Requirements: Policy World (step 8, Explore)

> **Status: Built and released to production on 17 December 2026** (PRs #68, #70, #71, #73, then `main`). This is the Day 2 improvement shown at the Grand Finale on 18 December 2026.

## One-page plan

| | |
| --- | --- |
| **Problem** | In Round 1 the test results were tables and counts. A policy officer could read "12 blocked", but could not easily see *who* is blocked, *where* in the process they get stuck, or how an amendment changes that for one real-looking person. A non-technical head of department could not follow the tables. |
| **User** | An assistant secretary checking draft BUDI MADANI eligibility rules before launch, who must brief a head of department who does not read rule tables. |
| **What will change** | After a test run, a new step 8, **Explore**, opens a small 3D Malaysian town built from the same test citizens. The officer picks one citizen and walks their journey through the policy, stop by stop: registration office, assessment office, documents counter, payment counter and so on. Each stop shows the clause that decided it and whether the citizen passed, was blocked or is unclear. A switch flips the town between the original and the amended policy, and a live counter shows how many are helped or blocked under each. |
| **How we will show it** | Finish the BUDI MADANI test, open Explore, pick a blocked citizen, walk to the stop where they are blocked and read the clause, then switch to the amended policy and see the same citizen get through and the counter change. |
| **Done when** | (1) Explore opens only after a test has run, and asks the API and the AI for nothing new. (2) Every outcome, clause and amount in the town is exactly what the rules engine gave in the test run. (3) The original/amended switch and the counter match the Refine step's retest. (4) Lint, type check, unit tests and the Playwright e2e suite pass. (5) The three usual uses still work: the SKAS example and its report; BUDI MADANI upload, confirm and test; Ask AI, normal and a blocked prompt. |

## Glossary

- **Test citizens:** the synthetic people saved in the project's test suite. Not real people.
- **Journey:** the ordered checks one citizen goes through under one policy version, from the rules engine (`@civic/core`).
- **Original / amended:** the first tested confirmed version, and the latest confirmed version after it.
- **Stop:** a building in town where one journey step is checked.

## Requirement 1: open the town only when there is something to show

**User story:** As an assistant secretary, I want Explore to open only after I have tested the policy, so that I never see an empty or wrong town.

1. WHILE no test has run on the project, THE Explore step SHALL be locked with a plain line saying what to do first.
2. WHEN the test suite is empty, THE Explore step SHALL show a plain line and SHALL NOT show another policy's town.
3. WHEN Explore opens, THE app SHALL build the town from the project already loaded and SHALL NOT call the API or the AI again.

## Requirement 2: every fact comes from the rules engine

**User story:** As an assistant secretary, I want the town to show the same results as my test, so that I can trust what I brief.

1. THE town SHALL take each citizen's outcome, deciding clause, reason and stated aid amount from the rules engine's replay of the saved test suite.
2. THE town SHALL NOT use AI to decide any outcome, count or amount.
3. THE town SHALL show at most 200 citizens, and SHALL always keep every citizen who is newly helped or newly blocked by the amendment.
4. Citizen names SHALL be generated, deterministic and Malaysian-plausible, and SHALL never be a real person.

## Requirement 3: walk one citizen's journey

**User story:** As an assistant secretary, I want to follow one citizen through the policy, so that I can see where they get stuck.

1. WHEN the officer picks a citizen, THE town SHALL guide them to each stop of that citizen's journey in order.
2. EACH stop SHALL show the step, the clause reference and the result: passed, blocked or unclear.
3. THE same policy SHALL always build the same town, so each step is always checked at the same building.
4. WHEN the journey ends, AN ending card SHALL show the outcome and offer a way back to the Report.

## Requirement 4: compare the original and the amended policy

**User story:** As an assistant secretary, I want to flip between the original and the amended policy, so that I can show what my fix changes.

1. WHEN the project has an amended version, THE switch SHALL change every citizen, journey and counter in the town to that version.
2. WHEN there is no amended version, THE switch SHALL be disabled with a plain hint.
3. THE counter SHALL show eligible, blocked, unclear and not covered totals for the chosen version, matching the Refine step's retest.
4. Citizens SHALL be tagged as newly helped, newly blocked, still helped or still blocked.

## Requirement 5: easy and safe to use

**User story:** As an officer who does not play games, I want the town to be simple, so that I can use it without help.

1. THE town SHALL work by keyboard, with the keys listed on a pause card.
2. THE words SHALL be available in English and Bahasa Malaysia.
3. Sound SHALL be quiet by default, and the officer SHALL be able to mute it; the choice is remembered.
4. IF the 3D view fails to load, THEN THE screen SHALL show a plain message and the rest of the app SHALL keep working.
