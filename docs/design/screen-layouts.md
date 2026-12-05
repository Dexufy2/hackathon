# Civic Zero screen layouts (Tasks 17 to 22)

Layout sketches for Home and the seven step screens, in the Signboard direction (`direction-proposal.md`, `direction-preview.html`). They fix where things go. The proposal fixes how things look. Nothing here is built. Where a brief and the proposal or mock disagree, the brief wins and the sketch says so in one line.

## Shell, shared by every screen

```
+-- rail 248 --+----------------------------- work 1192 --------------------------------------+
| Civic Zero   | Title  one-line status     [Policy version 2] [This run USD 0.03] [Spent so far |
| SKAS 2026    |                                                  USD 0.41 of USD 1.00 . data] | 56
| v Prepare    +-------------------------------------------------------------------------------+
| v Population |  16 padding   +-- panel --------------+ 16 +-- panel ------------------------+  |
| > Test       |               | pinned header         |    | pinned header                   |  |
| o Issues     |               | body (only scroller)  |    | body                            |  |
| # Refine     |               | pinned action bar     |    | pinned action bar               |  |
|   Find an... |               +-----------------------+    +---------------------------------+  |
| local note   |  panel area 1160 x 812                                                         |
+--------------+-------------------------------------------------------------------------------+
```
- **Sizes.** At 1440 × 900: rail 248, top bar 56, panel area 1160 × 812 inside 16 px padding, gaps 16. At 1280 × 800: rail 208, panel area 1048 × 720 inside 12 px padding, gaps 12. Every column set below adds up to 1160 (and 1048 in its 1280 line).
- **Rail.** The real rail always shows all seven steps; the sketches leave some out to save rows. In the sketches `v` is done, `>` current, `o` ready and `#` locked. Each locked step gives the line that unlocks it: Population "Confirm the reading to unlock" (Task 16); Test "Choose who to test to unlock"; Issues "Run a test to unlock"; Refine "Find an issue to unlock"; Retest "Change a clause to unlock"; Report "Retest a fix to unlock" (proposal). The Test, Issues and Refine lines are new here and need approval.
- **Top bar.** The screen title (24/30) and a one-line status sit on the left. "Policy version N" and "Spent so far USD x of USD y" with a From data tag, from `GET /api/spend`, are always on the right. While a job runs or has just ended, its cost sits beside them.
- **Source tags (rule 3).** Figures about people and the world carry a `FactTag`: DOSM evidence, citizen facts, money spent, and the RM rate (Assumed for this test). The app's own counts of this test (situations, test citizens, issues) stay untagged, as in the approved mock. This needs approval.
- **Leaving mid-job.** Jobs run on the local API server (`startJob`) and stream over SSE, so leaving a screen doesn't stop one and asks nothing. Keep the `jobId` in project state so the screen picks the stream up again when the officer comes back. Leaving with unsaved typed text (a Clarify answer, or new clause wording) asks first, beside the rail link: "Leave without saving? Your new wording for clause 10 isn't saved." [Leave without saving] [Cancel].
- **Confirmations** use the proposal's inline pattern: a panel opens under its button and says what will change, with a specific verb and Cancel. Focus moves into it and Esc cancels. A result line then says who did what and when, plus Undo where the API allows.
- **Motion** numbers refer to the proposal's Motion list: 1 Situation Map cell, 2 Blocked to Can claim, 3 inline confirmation opens, 4 record changes, 5 step unlocks. Under reduced motion each one jumps to its end state.

## 1. Home (Task 17)

```
+-----------+---------------------------------------------------------------------------------+
|Civic Zero | Test a policy before it reaches people   [No policy yet] [Spent so far USD 0.38..]|
|No project +-------------------- Start 744 -------------------+------- Your tests 400 --------+
|o Prepare  |  +--------------------------------------------+  | 3 tests                       |
|# Populat. |  |                                            |  |-------------------------------|
|# Test     |  |  Drop a policy PDF here, or choose a file  |  | SKAS 2026 example             |
|# Issues   |  |  [Choose a file]      (UploadDropzone 360) |  | 6 Dec 2026 . > Retest         |
|# Refine   |  +--------------------------------------------+  |-------------------------------|
|# Retest   |  [Open the SKAS 2026 example]                    | Another draft                 |
|# Report   |  A finished example to look around in.           | 2 Dec 2026 . > Issues         |
+-----------+--------------------------------------------------+-------------------------------+
```
- **Rail and top bar.** With no project open, the rail reads "No project open". Prepare is ready and the other six are locked, with their lines. The policy pill reads "No policy yet". The spend pill stays, because spend is global.
- **Start (744).** The heading "Test a policy before it reaches people" is the top bar title. `UploadDropzone` is the main action, 360 tall: "Drop a policy PDF here, or choose a file", where "choose a file" is a real button. Under it sits the secondary button "Open the SKAS 2026 example".
- **Your tests (400).** The header shows the count. Rows are 56 px, with name, date and current step (using the rail icon). A row opens the project at its current step. Only the list scrolls.
- **States.** Empty: "Your tests will appear here.", and the dropzone beside it is the next step. Loading: three static grey rows. Uploading: the dropzone reads "Uploading policy.pdf", then Prepare opens. Wrong type, inside the dropzone: "Only PDF files can be tested for now." Upload failed: "We couldn't upload this file. Check the app is running, then try again." Locked: never.
- **Confirms:** none. **At 1280:** 676 | 360, and the dropzone is 300 tall. **Motion:** none.

## 2. Prepare (Task 17)

```
+-----------+---------------------------------------------------------------------------------+
|Civic Zero | Prepare  2 questions to answer     [Policy version 1, not confirmed] [Spent ...] |
|SKAS 2026  +---------------------- ReadingCheckBar 1160 x 72 -------------------------------+
|> Prepare  | 13 of 13 clauses read  [1v][2v][3o][4?][5v] ... [13v]       2 questions left    |
|# Populat. | v Turned into a rule  o No rule needed  ? Needs your answer  [Confirm this reading]|
|# Test     +------- PDF page 400 ---------+------------ What I understood 744 --------------+
|# Issues   | Page 1 of 2  < >  Replace PDF | 13 clauses              [All | Questions (2)]    |
|# Refine   | +--------------------------+  | ClauseRow: [ClauseQuote cl.3 400] | plainSummary  |
|# Retest   | | rendered page, focused   |  |                                   | rule . From   |
|# Report   | | clause outlined          |  |                                   | the document  |
|           | +--------------------------+  | QuestionCard: [ClauseQuote cl.4]  | question      |
|           |                               | [Yes, that's right] [Clarify] [Not sure]          |
+-----------+-------------------------------+---------------------------------------------------+
```
- **Reading check bar (1160 × 72, `ReadingCheckBar`).** It holds "13 of 13 clauses read" and one 32 px chip per clause: ✓ "Turned into a rule", ○ "No rule needed", ? "Needs your answer". The legend sits under the chips. Clicking a chip scrolls the reading panel to that clause and focuses it, switching the filter to All if needed. The bar also holds the always-reachable "2 questions left" and the primary button "Confirm this reading", disabled until 0 are left, with "Answer the 2 questions first." beside it.
- **PDF page (400).** The uploaded page, with page arrows. The focused clause is outlined. "Replace the PDF" sits in the header.
- **What I understood (744).** One `ClauseRow` per clause, in two columns: the `ClauseQuote` in compact 15/22 type (400), then `plainSummary` plus one plain line per rule. Each rule line has a FactTag-style tag, "From the document" or "From your answer". These are the same dot shapes with these words, not the FactTag words. A clause that needs an answer renders as a `QuestionCard` in the same grid: the clause quote, the question, then "Yes, that's right" (only when there is a `proposedReading`), "Clarify" (opens a text field and "Save answer") and "Not sure". The header filter is "All | Questions (2)".
- **States.** Reading: the bar reads "Reading clauses 1 to 12" from job events, chips and rows appear as clauses are read, and Confirm says "Wait for the reading to finish." Scanned PDF: an `EmptyState` in the reading panel shows "This PDF looks like a scan. Please upload a PDF with selectable text." with "Choose another file". Other failure: "The reading stopped: <message>." with "Try again". Empty (no PDF yet): "Start from Home by dropping a policy PDF." Locked: never.
- **Confirms.** "Replace the PDF": "Replace the policy PDF? The reading, your answers and every later step of this project are cleared." [Replace the PDF] [Cancel]. "Choose another file" after a scan asks nothing, because nothing would be lost.
- **At 1280.** PDF 336 | reading 700, with a 376 px quote column. Chips shrink to 28 px. A policy with more than about 20 clauses wraps the chips onto a second row, and the bar grows to 96. **Motion.** A chip's tint fades in as its clause is read (like 1). ? cross-fades to ✓ when answered (4). Inline confirmations open (3). Population unlocks on Confirm (5).

## 3. Population (Task 18)

The proposal's one-liner ("test-citizen list and CitizenCard") doesn't match Task 18, which has no citizen list ("Citizens: decided automatically"). This sketch follows the brief. Citizens appear on Test when the officer clicks a map cell.

```
+-----------+---------------------------------------------------------------------------------+
|Civic Zero | Population  Choose who to test                [Policy version 1] [Spent ...]      |
|SKAS 2026  +------------------------- mode choice 1160 x 72 --------------------------------+
|v Prepare  | (o) Public data                           ( ) Our own list                        |
|> Populat. |     Test against official DOSM ...            Upload your organisation's list ... |
|# Test     +------------------- Places 744 ------------------+------- Evidence 400 ----------+
|# Issues   | [Whole Malaysia] [West] [East] [Clear]           | Sarawak (SWK)                 |
|# Refine   |  [PLS][KDH]                     [LBN][SBH]       | Households  n . year . source |
|# Retest   |  [PNG][PRK][KTN]           [SWK]                 | About 4 in 10 households ...  |
|# Report   |  [SGR][KUL][PHG][TRG]                            | Internet access n . yr . src  |
|           |  [PJY][NSN][MLK][JHR]                            | What we don't know: ...       |
|           | 3 places selected. Citizens: ... [Start testing] |                               |
+-----------+--------------------------------------------------+-------------------------------+
```
- **Mode choice (1160 × 72).** Two radio cards. "Public data": "Test against official DOSM statistics for the places you choose." "Our own list": "Upload your organisation's list as a CSV. Rows stay on this computer."
- **Places (744, `PlacePicker`).** A tile map drawn in code (no GeoJSON). It has 16 toggle tiles, 88 × 56, each showing a code and a name, laid out roughly by geography in a West block (PLS KDH PNG PRK KTN TRG PHG SGR KUL PJY NSN MLK JHR) and an East block (LBN SBH SWK). "Whole Malaysia", "West", "East" and "Clear" sit in the header and share the same selection state. The action bar holds the count line, "3 places selected. Citizens: decided automatically.", and the primary button "Start testing".
- **Evidence (400, `EvidencePanel`).** Shows the focused place: the tile last hovered, keyboard-focused or clicked. It keeps the last one and starts on the first selected place. It lists households, with year and source; "About 4 in 10 households here earn under RM4,670 a month", with the range and source; internet access, with year and source; and "What we don't know". Every number carries `FactTag source="data"`.
- **Own list mode.** The left panel becomes `CsvMapping`. The dropzone collapses to a file line once the file is loaded. Below it is the mapping table, with a sticky header and the columns column, sample values, and a dropdown of fact names in plain words pre-filled by `guessMapping`. The right panel becomes "Quality check". It shows "1,240 rows. 12 rows can't be used", an expandable list of row numbers and reasons, and "Use this list". "Start testing" stays disabled until the list is used, with "Press Use this list first."
- **States.** Locked: "Confirm the reading to unlock." Empty: "No places selected. Choose places on the map, or press Whole Malaysia." The evidence panel reads "Point at a place to see its official figures." Loading: "Loading figures for Sarawak", or for a CSV, "Checking 1,240 rows". Error: "We couldn't read this file as a CSV. Save it as CSV and upload it again." If the figures fail to load: "We couldn't load figures for Sarawak. Press Try again."
- **Confirms.** Switching mode when the other mode has a choice: "Switch to Our own list? Your 3 chosen places are cleared." [Switch to Our own list] [Cancel]. In the other direction: "Switch to Public data? households.csv and its mapping are cleared from this project." Re-uploading a CSV: "Replace households.csv? Its 1,240 rows and your column mapping are removed from this computer." [Replace the list] [Cancel]. "Start testing" when results already exist, if a new test replaces `project.suite` (Task 11; if it adds to it, ask nothing): "Start a new test? It replaces the current results: 38 test citizens and 4 issues." [Replace and start testing] [Cancel].
- **At 1280.** 676 | 360. Tiles shrink to 80 × 52. In the mapping table, long samples truncate and show in full on focus. **Motion.** Tiles toggle instantly. Inline confirmations open (3). Test unlocks (5).

## 4. Test (Task 19)

```
+-----------+---------------------------------------------------------------------------------+
|Civic Zero | Test  Testing version 1        [Policy version 1] [This run USD 0.12] [Spent ...] |
|SKAS 2026  +------------------- Map 784 ---------------------------+------ Progress 360 ------+
|v Prepare  | Round 2 of 3: looking for edge cases                   | 46 of 52 situations tested|
|v Populat. |                 App works  No app,   No app,  Access   | 5 with no data            |
|> Test     |                            counter   no       unknown  | 38 citizens tested        |
|# Issues   | Under the income [ 12 ]    [ 4  ]    [ 2  ]   [Not     | Issues: 3 confirmed,      |
|# Refine   | line             v Can     # Blocked # Block   tested] |  1 needs your judgement   |
|# Retest   | At the line      [ 8  ]    [ 3  ]    [ 1  ]   [ 2  ]   | RM 0.56 spent             |
|# Report   | Over the line    [ 5  ]    [ 2  ]    [ 1  ]   [ 1  ]   |--- ActivityFeed ----------|
|           |--------------------------------------------------------| Aminah, 67, Kuching:      |
|           | Under the income line . No app, no counter . 2 citizens|  Blocked at clause 10.    |
|           |  Aminah, 67, Kuching                       # Blocked   | ... (newest first, 50)    |
|           |  Kong Ah Seng, 71, Sibu                    # Blocked   | [Stop test]               |
+-----------+--------------------------------------------------------+---------------------------+
```
- **Map (784).** The header reads "Round 2 of 3: looking for edge cases", or "Round 1 of 3: checking every combination". The `SituationMap` has a 160 px row-header column and four 140 × 128 cells per row, with 8 px gaps and the Task 16 header words. Each cell shows its count (28 mono) and its worst outcome as icon plus word, or "Not tested yet". Nothing else in this panel uses colour. Below the map, the selected-situation region (about 240 tall, with its own scroll) lists the clicked cell's citizens, each with an `OutcomeTag`. With no cell chosen it reads "Choose a situation on the map to see who's in it."
- **Progress (360, `RunCounters`, `ActivityFeed`).** The pinned counters are "46 of 52 situations tested", "5 with no data", "38 citizens tested", "Issues: 3 confirmed, 1 needs your judgement", and RM spent, worked out as USD × 4.7 from `constants`, with the rate tagged Assumed for this test. The feed body below has plain sentences from progress events, such as "Aminah, 67, Kuching: Blocked at clause 10.", newest at the top, keeping the last 50, in muted 14/20. The action bar shows "Stop test" while running, "See issues" (primary) when done, and "Resume" when incomplete.
- **States.** Locked: "Choose who to test to unlock." Empty (no run yet): every cell reads "Not tested yet", and the feed reads "Nothing tested yet. Go to Population and press Start testing." Running: as drawn. Incomplete or error: a 48 px banner across both panels (the panels shrink to 748 tall) shows the `stopReason` text as given, for example "Your AWS sign-in has expired. Run aws sso login --profile civic-zero, then press Resume." Resume is enabled. The message shows only in the banner, not again in the feed.
- **Confirms.** "Stop test": "Stop the test? The 46 situations tested so far are kept, and you can resume later." [Stop the test] [Cancel]. "Resume" asks nothing: an incomplete run keeps every finished journey (Task 11), so the new run loses nothing, and its cost shows in the top bar.
- **At 1280.** 716 | 320, with a 136 px row-header column and 128 × 104 cells. The selected-situation region is about 230 tall. Counters may wrap to two lines. **Motion.** Only 1, on cells, at most once a second. Feed rows and counters change without motion, so the map is the only thing that moves. Inline confirmations open (3). Issues unlocks (5).

## 5. Issues (Task 20), aligned with the preview mock

```
+-----------+---------------------------------------------------------------------------------+
|Civic Zero | Issues  5 issues in version 1                  [Policy version 1] [Spent ...]     |
|SKAS 2026  +-- list 288 ----+------------ detail 504 --------------+------ Who this affects 336 -+
|v Test     | [Severity][Type]| ||| Critical CZ-001 New Confirmed..  | 2 test citizens, both       |
|> Issues   | [Status]        | No way to acknowledge the claim     |  blocked at clause 10       |
|o Refine   |-----------------| without the app        [Copy link]  | Bob  H2 Kuching  # Blocked  |
|# Retest   | ||| Critical    | Affects 2 test citizens             | Kong Ah Seng H3 Sibu # Bl.. |
|  Change a | CZ-001  New     |-------------------------------------|  (list capped at 166)       |
|  clause.. | No way to ack.. | Impact line (public mode) . data    |-----------------------------|
|# Report   | [Clause 10]     | Evidence-limit line                 | CitizenCard, stacked:       |
|           | Affects 2 test  | [ClauseQuote  Clause 10 . p1 . v1]  |  facts with tags            |
|           | citizens        | [AiSuggestion: AI note] (judgement) |  journey, blocked step and  |
|           | Confirmed by .. | > Ask about this issue              |  its ClauseQuote            |
|           | (rows scroll)   | [Suggest a fix] [Mark as fixed] why |                             |
+-----------+-----------------+-------------------------------------+-----------------------------+
```
- **Issue list (288, `IssueRow`).** The filters are pinned: severity, type ("Confirmed by rules", "Needs your judgement") and status. Each row has a `SeverityBadge`, the ID, a status tag, the title, a clause chip, "Affects 12 test citizens" and a type tag.
- **Selected issue (504, `IssueDetail`).** It has its own route, `/projects/:id/issues/:issueId`, so it can be shared. The header holds severity, ID, status, type, title, "Affects 2 test citizens", and a ghost "Copy link" button. The body runs in this order: (1) the impact line (public mode only; API text; From data tag); (2) the mock's evidence-limit line; (3) the `ClauseQuote`; (4) for judgement issues, the AI note in `AiSuggestion` with "This is the AI's view. Rules couldn't decide this case."; (5) "Ask about this issue" (`AskAboutIssue`), collapsed: a text box and "Ask", with the answer below inside `AiSuggestion`. In the action bar, the primary button "Suggest a fix" opens Refine with this issue preloaded. "Mark as fixed" is disabled, with "Retest a new version first."
- **Who this affects (336).** The witness list, capped at 166 px, then the selected witness's `CitizenCard` in its stacked form.
- **Mock vs brief.** The mock's "Fix clause 10 and retest" and its embedded wording suggestion are replaced by "Suggest a fix", and the wording suggestion moves to Refine. The mock lacks the impact line, Copy link and the detail route, the judgement note, "Ask about this issue", the empty state, and the "Affects N" wording. `impact` is drawn per issue, because the API example says "This issue blocks…". If the API returns one text for the whole list, it becomes a 40 px strip above the panels. In own-list mode there is no impact line, so the evidence-limit line comes first.
- **States.** Locked: "Run a test to unlock." Empty, spanning the list and detail panels: "No issues found in what we tested. Check What we did not test before you rely on this." Keep that sentence as one unbroken text node (Task 20's test matches it whole), with a separate link button below it, "Open What we did not test", leading to that Report section. No filter matches: "No issues match these filters. Press Clear filters to see all 5." Loading: static rows. An Ask in progress shows "Thinking about your question". Error: "We couldn't load the issues. Reload the page to try again." A failed Ask shows "We couldn't get an answer: <message>. Try asking again."
- **Confirms.** "Mark as fixed", once a retest enables it, uses the same wording as Retest. **At 1280:** 248 | 472 | 304. Only the issue list scrolls, and the CitizenCard scrolls when it's long. **Motion:** 3 and 4.

## 6. Refine (Task 21)

```
+-----------+---------------------------------------------------------------------------------+
|Civic Zero | Refine  Changing clause 10 for CZ-001          [Policy version 1] [Spent ...]     |
|SKAS 2026  +------------------ Change 532 ------------------+---- Who this change is for 612 --+
|v Issues   | Change to clause 10                            | 2 test citizens blocked at cl. 10|
|> Refine   | For issue CZ-001 . No way to acknowledge ...   | Bob  H2 Kuching        # Blocked |
|# Retest   | Version 1  [ClauseQuote  Clause 10 . v1]       | Kong Ah Seng  H3 Sibu  # Blocked |
|  Change a | Your new wording [ClauseEditor, serif field]   |----------------------------------|
|  clause.. |  or, after Suggest a wording: [AiSuggestion:   | CitizenCard, two columns:        |
|# Report   |  wording, Expected effect, Tradeoff,           |  facts | journey, blocked step   |
|           |  Use this wording | Edit it | Dismiss]         |----------------------------------|
|           | [Suggest a wording]                            | Expected effect: Bob can claim   |
|           | What should this change do?  [ ] [ ] [ ]  Note |  at a counter. (from suggestion) |
|           | [Create version 2 and retest]  reason  Discard |                                  |
+-----------+------------------------------------------------+----------------------------------+
```
- **Change (532, `ClauseEditor`, `IntentPicker`).** The "Version 1" `ClauseQuote` sits directly above the editable copy, "Your new wording", so both are visible at once. The editable copy is Source Serif 17/26 in a white field with a control border and the tab "Clause 10 · version 2 draft". "Suggest a wording" calls the fix job. The result appears in `AiSuggestion` in place of the editable copy until it's used: the wording, its expected effect and its tradeoff, with "Use this wording", "Edit it" and "Dismiss". Using it fills the editor and shows "Edited from a suggestion by AI. Not approved yet."
- **Intent and actions.** `IntentPicker` asks "What should this change do?" with "Add another way to complete a step", "Change who qualifies" and "Make the wording clearer". One is required. A note is optional. Action bar: the primary button "Create version 2 and retest", disabled with "Change the wording and pick what it should do.", plus a ghost "Discard draft".
- **Who this change is for (612).** The issue's test citizens, the selected one's `CitizenCard` in two columns, and the expected effect: from the suggestion if it was used, otherwise "The retest will show what changes."
- **Reread questions.** After "Create version 2 and retest", the action bar reads "Reading version 2". Any questions appear as `QuestionCard`s right under the new wording, focus moves to the first one, and the button becomes "Retest version 2", disabled until they're answered. Then Retest opens.
- **States.** Locked: "Find an issue to unlock." Empty (no issue chosen): "No issue chosen. Open an issue and press Suggest a fix." Running: "Writing a suggestion for clause 10" fills the AiSuggestion slot, and the editor stays usable. Error: "We couldn't get a suggestion: <message>. Write your own wording, or try again."
- **Confirms.** "Dismiss": "Dismiss this suggestion? You can press Suggest a wording again." [Dismiss the suggestion] [Cancel]. "Discard draft": "Discard your new wording for clause 10? Version 1 stays as it is." [Discard the draft] [Cancel]. Leaving with unsaved wording follows the shell rule.
- **At 1280:** 482 | 554, and the CitizenCard stacks (it uses two columns only at 560 px and wider). **Motion:** 3, and Retest unlocks (5).

## 7. Retest (Task 21)

```
+-----------+---------------------------------------------------------------------------------+
|Civic Zero | Retest  Clause 10 changed  [Policy version 2] [This retest USD 0.03] [Spent ...]  |
|SKAS 2026  +------------- Change 532 (read-only) ------------+---- Retest of version 2 612 ----+
|v Refine   | Change to clause 10 . for CZ-001                | Replayed the same 7 test citizens|
|> Retest   | [Clause diff  Clause 10 . v1 to v2:             |<!> This change removes 1 house-  |
|o Report   |  ...the app -deleted- +, at an authorised       |    hold that could claim before. |
|           |  counter+ ...]                                  |    Siti H5  Can claim -> Blocked |
|           | > Show both versions                            |    [This is intended] [Undo this |
|           | Approved by <name>, <date>                      |    change]                       |
|           | What should this change do? (read-only) + note  | [2 Fixed][0 Still broken]        |
|           |                                                 | [1 Side effects][0 New issues]   |
|           |                                                 | TransitionTable, side effects 1st|
|           |                                                 | CZ-001 Both can claim now [Mark  |
|           | [Start version 3]                               | as fixed]  [Look for new issues] |
+-----------+-------------------------------------------------+----------------------------------+
```
- **Change (532, read-only).** The clause diff is inline in the policy-text style, with deleted words struck through (`del`) and added words underlined (`ins`), under the tab "Clause 10 · version 1 to 2". "Show both versions" expands the mock's two quotes. Below are the approval line and the read-only intents and note. The action bar holds "Start version 3".
- **Retest results (612, `TransitionTable`).** Under the header "Retest of version 2" ("Replayed the same 7 test citizens. Retests make no AI calls."), the body runs in this order: (1) the side-effect banner (`role="alert"`, warning diamond), when any side effects or intended changes exist, for example "This change removes 1 household that could claim before.", listing each citizen with before → after, "This is intended" and "Undo this change"; (2) the four counts in one strip: Fixed, Still broken, Side effects of your change, New issues; (3) the `TransitionTable`: citizen, before `OutcomeTag`, arrow, after `OutcomeTag`, kind, with side effects first, a sticky header, the first 8 changed rows, then "Show all N", and unchanged citizens as one line; (4) each settled issue, with "Mark as fixed" and its inline confirmation. The action bar holds "Look for new issues", which runs the discovery job and shows its progress line with "Stop".
- **Mock vs brief.** The mock lacks the side-effect banner and its buttons, the inline diff (it shows two separate quotes), and the side-effects-first sort. The brief says "Mark fixed", but this sketch uses the proposal's "Mark as fixed" everywhere. That needs one decision.
- **States.** Locked: "Change a clause to unlock." Running: "Replaying 7 test citizens on version 2". While the discovery job runs, "Looking for new issues: round 1 of 3". Nothing changed: "No test citizen's outcome changed. Check the new wording, then start version 3." Error: "The retest stopped: <message>. Press Try again."
- **Confirms.** "Mark as fixed": the mock's wording, "Mark CZ-001 as fixed?" with the evidence sentence. [Mark CZ-001 as fixed] [Cancel]. "This is intended": "Record this as intended? The report will say you chose this: Siti can no longer claim. We'll record your name and the time." [Record as intended] [Cancel]. "Undo this change": "Undo this change for Siti? We'll record that she should still be able to claim, and version 3 will need to put it right." [Undo this change] [Cancel]. These two record `approve` and `reject` through `POST /retests/:index/decide` (Task 13). Neither changes version 2, so keep the wording matched to that API. "Look for new issues" asks nothing: discovery adds citizens to the suite and replaces nothing (Task 13), and its cost shows in the top bar.
- **At 1280:** 482 | 554, the count strip wraps to 2 × 2, and "Mark as fixed" stays in view. **Motion:** 2 on the first 8 table rows (and on an open CitizenCard's route line), 3, 4 after a decision or "Mark as fixed", and 5 when Report unlocks. Under reduced motion, changed rows keep a "Changed in this retest" label.

## 8. Report (Task 22)

```
+-----------+---------------------------------------------------------------------------------+
|Civic Zero | Report  SKAS 2026, version 2                   [Policy version 2] [Spent ...]     |
|SKAS 2026  +----- Contents 264 ----+------------------------ Paper 880 ------------------------+
|v Retest   | 9 sections            |      +------------- A4 sheet 794 ---------------+         |
|> Report   | 1 Summary        (AI) |      | SKAS 2026 policy test (30/36)            |         |
|           | 2 Policy and versions |      | 1 Summary  [AiSuggestion mark, dashed]   |         |
|           | 3 Who was tested      |      | 2 Policy and versions                    |         |
|           | 4 Issues by severity  |      | 3 Who was tested                         |         |
|           | ... 9 Sign-off record |      | 4 Issues by severity  (table, no split)  |         |
|           |-----------------------|      +------------------------------------------+         |
|           | [Write the summary]   |      sheet scrolls page by page inside the panel          |
|           | [Save as PDF]         |                                                           |
+-----------+-----------------------+-----------------------------------------------------------+
```
- **Contents (264).** The 9 sections from Task 14, in order: Summary, Policy and versions, Who was tested, Issues by severity, Examples, Changes and retest results, What we did not test, Limits of the evidence, Sign-off record. Clicking one jumps to it. A section with `aiWritten` shows a pencil icon only, with a visually hidden "Written by AI", so "Suggested by AI" appears once per section, on the sheet. The action bar holds "Write the summary" (runs the report job) and "Save as PDF" (`window.print()`). Write the summary is primary until the summary exists, then Save as PDF is.
- **Paper (880, no frame).** One A4 sheet, 794 px wide, white with a hairline. Sections with `aiWritten: true` sit inside the `AiSuggestion` mark. Key this on the flag, not on section names. The sheet scrolls inside the panel and snaps page by page.
- **Print (`print.css`).** It hides the rail, top bar and contents, sets A4 with 18 mm margins, keeps tables from splitting across pages, prints outcome icons with their words, and drops tints. AI-written sections print "Written by AI from the verified results above". Summary is section 1, so "above" points at nothing; suggest the brief owner considers "in this report".
- **States.** Locked: "Retest a fix to unlock." Open question: with zero issues there is nothing to retest, so Report should also unlock when a test ends with no issues, which the Issues empty-state link needs. Empty (no summary yet): "The summary isn't written yet. Press Write the summary." Running: "Writing the summary from the verified results", and Save as PDF says "Wait for the summary to finish." Error: "We couldn't write the summary: <message>. The rest of the report is ready to save."
- **Confirms.** Writing the summary again: "Write the summary again? The current summary and recommendations are replaced, and the AI call adds to Spent so far." [Write it again] [Cancel].
- **At 1280:** 224 | 812, and the sheet narrows to 780 on screen (print stays A4). **Motion:** 3 only.

## Shared components

Beyond Task 16's AppShell, StepNav, OutcomeTag, SeverityBadge, FactTag, ClauseQuote, CitizenCard, SituationMap, AiSuggestion and EmptyState:
- `Pane`: pinned header, one scrolling body, pinned action bar. Used on every screen.
- `InlineConfirm`: the confirmation panel. Used on Prepare, Population, Test, Issues, Refine, Retest and Report.
- `ActionWithReason`: a button plus the reason it's disabled. Used for Confirm this reading, Start testing, Mark as fixed, Create version 2 and retest, and Save as PDF.
- `JobProgressLine`: turns job events into one plain line, with Stop where the job can be cancelled. Used on Prepare, Test, Issues (Ask), Refine, Retest and Report.
- `Banner`: a full-width notice with a sign shape and `role="alert"`. Used for the Test incomplete banner and the Retest side-effect banner.
- `CitizenRow`: one line with name, home, town and `OutcomeTag`. Used on Test (selected situation), Issues, Refine and the Retest banner.
- `FileDropzone`: used for the Home PDF and the Population CSV. Promote it, with `home/UploadDropzone` as a thin wrapper, so population doesn't import from home.
- `QuestionCard`: used on Prepare and in the Refine reread. Export it from `features/prepare/index.ts`, or promote it.
- `ClauseDiff` and `TransitionTable`: used on Retest and in the Report's "Changes and retest results".
- `ApprovalLine`: used on Refine, Retest and the Report sign-off.
- `CitizenCard` needs a stacked form below 560 px (Issues; Refine at 1280) and two columns at 560 px and wider.

Screen-local components, from the plan's file structure:
- home: `UploadDropzone`
- prepare: `ReadingCheckBar`, `ClauseRow`, `QuestionCard`
- population: `PlacePicker`, `EvidencePanel`, `CsvMapping`
- testRun: `ActivityFeed`, `RunCounters`
- issues: `IssueRow`, `IssueDetail`, `AskAboutIssue`
- revisions: `ClauseEditor`, `IntentPicker`, `TransitionTable`
