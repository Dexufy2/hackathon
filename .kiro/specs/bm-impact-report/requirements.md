# Requirements: impact report in Bahasa Malaysia

> **Status: Built on branch `feat/bm-impact-report` (17 December 2026), for the Day 2 judging on 18 December 2026.** Waiting for review and merge into `development`.

## One-page plan

| | |
| --- | --- |
| **Problem** | The impact report only comes out in English. Malaysian government briefs to a head of department or a minister must be in Bahasa Malaysia, so today an officer has to translate the report by hand, and a hand translation can change a figure. |
| **User** | An assistant secretary checking draft BUDI MADANI eligibility rules before launch. They need a brief in Bahasa Malaysia whose figures match the English working copy. |
| **What will change** | The Report step gets an **English / Bahasa Malaysia** switch. In Bahasa Malaysia the AI summary is written in formal Malaysian government Bahasa Malaysia, and the report's headings, table labels and captions are in Bahasa Malaysia. Every number, count, citizen and clause reference still comes from `@civic/core` and the API's code-built sections, never from the AI. The printed A4 report works in both languages. |
| **How we will show it** | Finish the BUDI MADANI check, open Report, switch to Bahasa Malaysia, see the same figures under Bahasa Malaysia headings, write the summary in Bahasa Malaysia, press **Simpan sebagai PDF**. |
| **Done when** | (1) The English report is unchanged and its tests and e2e pass. (2) The Bahasa Malaysia report shows its summary and labels in Bahasa Malaysia with figures identical to the English report for the same run, proven by a test, and prints on A4 without layout breakage. (3) The guardrail still screens the Bahasa Malaysia summary. (4) `npm run lint`, `npm run typecheck`, `npm test` and `npm run e2e` pass. (5) After merge, the three usual uses still work on the dev deploy: the SKAS example and its report print; BUDI MADANI upload, confirm and test; Ask AI, normal and a blocked prompt. |

## Glossary

- **Report language:** `en` (English) or `ms` (Bahasa Malaysia, ISO 639-1). Declared once as `REPORT_LANGUAGES` in `@civic/core`.
- **Summary:** the only AI-written section of the impact report: one paragraph and up to five recommendations, written by `reportWriter.ts`.
- **Code-built sections:** the other eight sections, built by `reportSections.ts` from the project. Their text comes from the API in English.
- **Fixed words:** the headings, table column names, closed-vocabulary cells (outcomes, severities, statuses, moves), captions and template sentences the API always writes the same way.

## Requirements

### Requirement 1: the officer chooses the report's language

**User story:** As an assistant secretary, I want to pick English or Bahasa Malaysia on the Report step, so that I can brief my head of department in the language the brief must be in.

#### Acceptance criteria

1. THE Report step SHALL show a language switch with two choices, "English" and "Bahasa Malaysia", each named in its own language.
2. THE switch SHALL appear on the Report step only, in the strip above the A4 sheet. THE dashboard, the left sidebar and every other step SHALL NOT change.
3. WHEN the officer picks a language, THE SYSTEM SHALL keep the choice in the address (`?lang=ms`), so it survives a reload and the print.
4. THE switch SHALL NOT print.

### Requirement 2: the AI summary is written in the chosen language

**User story:** As an assistant secretary, I want the summary itself in formal Bahasa Malaysia, so that I do not have to translate it.

#### Acceptance criteria

1. `POST /api/projects/:id/report` SHALL accept `{ "language": "en" | "ms" }`, validated with zod. A missing body or language SHALL mean English. Any other value SHALL be refused with HTTP 400 and no AI call.
2. `GET /api/projects/:id/report` SHALL accept `?language=en|ms` the same way.
3. WHEN the language is `ms`, THE report writer SHALL ask for formal Malaysian government Bahasa Malaysia, with Malaysian (not Indonesian) terms, and SHALL give the AI exactly the same facts as for English.
4. THE number check SHALL still hold: every digit sequence in a Bahasa Malaysia summary must be one of the facts' numbers, and "kritikal" counts as "critical".
5. THE guardrail SHALL screen the Bahasa Malaysia summary and recommendations as `OUTPUT`, as it screens the English ones, and SHALL refuse a blocked one.

### Requirement 3: one saved summary per language

**User story:** As an assistant secretary, I want switching language to show a summary already written without waiting or paying for it again, and never to show the wrong language's summary.

#### Acceptance criteria

1. THE SYSTEM SHALL save the Bahasa Malaysia summary apart from the English one (`project.reportMs` beside `project.report`), each with its own facts hash.
2. WHEN a Bahasa Malaysia summary was already written for this run, reading the report in Bahasa Malaysia SHALL show it without calling Bedrock.
3. THE SYSTEM SHALL NOT show the English summary on the Bahasa Malaysia report or the Bahasa Malaysia summary on the English report, including while the other language is loading.
4. A Bahasa Malaysia summary SHALL read as out of date when the results change, the same way the English one does.

### Requirement 4: the rest of the report reads in Bahasa Malaysia with the same figures

**User story:** As an assistant secretary, I want the headings, table labels and captions in Bahasa Malaysia too, with every figure exactly as in the English report.

#### Acceptance criteria

1. THE API SHALL send the same eight code-built sections in both languages.
2. ON the Bahasa Malaysia report, THE web SHALL show the fixed words in formal Bahasa Malaysia, from one Bahasa Malaysia source beside the English one in the constants layer. No component SHALL hard-code report words.
3. THE Bahasa Malaysia text SHALL keep every figure of the English text unchanged: a translation pattern keeps the digits it matched and never rebuilds a number.
4. Text that is the policy's own data (issue titles, step names, clause text, file and data table names, the officer's notes) SHALL stay as written.
5. THE existing "AI may be wrong" notices SHALL show their Bahasa Malaysia equivalent on the Bahasa Malaysia report, on screen and in print.
6. THE Report step SHALL NOT say that any action uses AI tokens, credits or cost.

### Requirement 5: the Bahasa Malaysia report prints on A4

#### Acceptance criteria

1. WHEN the officer presses **Simpan sebagai PDF**, THE print SHALL show only the A4 sheet, in Bahasa Malaysia, with no table wider than the page.
2. THE sheet SHALL carry `lang="ms"` so the browser and screen readers treat it as Bahasa Malaysia.

## Out of scope

- Translating the rest of the app, the Ask AI chat, or the dashboard and sidebar (locked).
- Changing models or infrastructure.
- Translating the policy's own words (issue titles, step names, clause text), which come from the policy reader.
