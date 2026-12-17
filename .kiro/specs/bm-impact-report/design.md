# Design: impact report in Bahasa Malaysia

> **Status: Built on branch `feat/bm-impact-report` (17 December 2026).** See [requirements.md](requirements.md) for the one-page plan.

## Overview

Only one part of the report is written by the AI: the Summary. Everything else is built by code in `apps/api/src/features/reports/reportSections.ts` from the project, so its numbers come from `@civic/core`. The design keeps that split:

1. **The AI summary is written in the chosen language** by `reportWriter.ts`, from the same facts, with the same number check and the same guardrail screen.
2. **The code-built sections are not rebuilt per language.** The API sends the same English sections for both languages. On the Bahasa Malaysia report the web reads their fixed words through one Bahasa Malaysia table, keeping every figure it was given.
3. **Each language keeps its own saved summary** (`project.report` and `project.reportMs`), so neither is ever shown for the other and switching back reuses what was written.

```text
Report step (web)                                 API
  ReportRoute  ?lang=ms ──► useReport(lang) ──► GET /report?language=ms ──► loadReport(id, 'ms')
                                                      sections (same as English) + Summary from project.reportMs
  ReportScreen
    ReportLanguageContext = reportLanguagePack('ms')
      words      reportWordsMs, reportUiWordsMs     (constants/copy.ts, features/report/reportCopy.ts)
      title/cell/text/list → toMalay()              (features/report/reportTranslate.ts
                                                     + constants/reportTextMs.ts)
      population card words, outcome words          (constants/copy.ts)
  "Tulis ringkasan" ──► useSummaryJob(lang) ──► POST /report { language: 'ms' } ──► reportJob
                                                      writeReport(facts, onSpend, 'ms')
                                                        system = REPORT_WRITER_SYSTEM + REPORT_WRITER_MALAY_RULE
                                                        schema: digits ⊆ facts, "kritikal" check
                                                        screenWithGuardrail(..., 'OUTPUT')
                                                      storeReport → project.reportMs
```

## Decisions

### D1: translate the fixed words on the web, not in the API

The API's sections are English sentences built around numbers. Rebuilding them in a second language on the API would mean a second copy of every template in `reportSections.ts` and `reportFacts.ts`, a larger change to the English path that must stay unchanged, and a second place a number could be formatted differently.

Instead the web reads the English text on the Bahasa Malaysia report through `toMalay` (`apps/web/src/features/report/reportTranslate.ts`):

- a whole string by its entry in `reportExactMs` (headings, column names, outcomes, severities, statuses, moves, captions, limits);
- a `"; "` list whose every item has an entry (a version's changes, a test person's facts);
- a situation sentence ("Someone who … and …") from `situationLevelsMs`;
- otherwise each known sentence inside the text, from `reportPatternsMs`. Each pattern's replacement uses only `$1`, `$2` … for its figures, so it cannot change a number.

Anything no table knows (the policy's own words) is left as written. The English report never goes through `toMalay`: its pack uses the readers it used before (`readableReportText`, `readableCell`, `readableListLines`, `formatWhen`).

### D2: one language pack, through React context

`reportLanguage.ts` builds one `ReportLanguagePack` per language: the screen words, the readers above, the outcome words and the population card's words. `ReportScreen` provides it through `ReportLanguageContext`; each report component reads it with `useReportLanguage()`. Shared components (`AiSuggestion`, `OutcomeTag`, `FactTag`, `PopulationImpactCard`) take an optional label or words prop that defaults to English, so every other screen renders exactly as before.

### D3: the language lives in the address

`ReportRoute` reads `?lang=ms` and writes it with `replace`, keeping `?section=`. A reload, a shared link and the print all keep the language. English removes the parameter, so the English address is unchanged.

### D4: one saved summary per language; reuse by reading

`SavedReport` (`@civic/core`) is the saved summary's shape. `storeReport` writes `report` or `reportMs` and leaves the other alone. `loadReport(id, language)` builds the Summary from the matching one only, and its `stale` flag from that summary's own facts hash.

Reuse happens when reading: switching to Bahasa Malaysia shows a Bahasa Malaysia summary already written for this run without calling Bedrock. Pressing **Tulis semula** (write again) still asks first and then writes a new one, as in English. On the web, `useReport` keeps one answer per language, so the English summary is never shown under Bahasa Malaysia headings while the Bahasa Malaysia report loads.

### D5: the prompt

`REPORT_WRITER_MALAY_RULE` (in `prompts.ts`) is added after `REPORT_WRITER_SYSTEM` for `ms`. It overrides only the language: formal Malaysian government Bahasa Malaysia, Malaysian rather than Indonesian terms, the Bahasa Malaysia outcome and severity words the report shows, "Fasal" with the exact clause number, and every ID, number, percentage and year exactly as in the facts. The facts JSON is identical for both languages; only the closing request changes. The English system prompt and request are unchanged.

### D6: what stays English on the Bahasa Malaysia report

Issue titles, journey step names, clause text, the policy's file name, DOSM table names, vulnerable-group labels without a Bahasa Malaysia name, and the officer's own notes. They are the policy's data, not the report's words, and translating them would put AI or guesswork between the officer and the source text.

## Interfaces

| Layer | File | Change |
| --- | --- | --- |
| Core | `packages/core/src/types/project.ts` | `REPORT_LANGUAGES`, `ReportLanguage`, `SavedReport`, `Project.reportMs` |
| API prompt | `apps/api/src/services/ai/prompts.ts` | `REPORT_WRITER_MALAY_RULE` |
| API service | `apps/api/src/services/ai/reportWriter.ts` | `writeReport(facts, onSpend, language = 'en')` |
| API feature | `apps/api/src/features/reports/reportWorkflow.ts`, `reportRoutes.ts`, `reportSections.ts` | zod `readLanguage` / `readWriteBody`, `savedReport`, `loadReport(id, language)`, `startReport(id, language)`, `reportJob` with `language`, 400 on a bad language |
| Web service | `apps/web/src/services/reportApi.ts` | `getReport(id, language)`, `startReport(id, language)`; English requests unchanged |
| Web copy | `apps/web/src/constants/copy.ts`, `constants/reportTextMs.ts`, `features/report/reportCopy.ts` | `reportWordsMs`, `outcomeWordsMs`, `populationImpactWordsMs`, `assumedCoverageWordsMs`, `aiNoticeWords.noticeMs`, `reportLanguageNames`, `reportUiWordsMs`, the API-text tables |
| Web feature | `apps/web/src/features/report/*` | `reportLanguage.ts`, `reportTranslate.ts`, `ReportLanguageSwitch.tsx`; route, hooks and components read the pack |

## Testing

| Test | Proves |
| --- | --- |
| `apps/web/src/features/report/ReportLanguage.test.tsx` | The Bahasa Malaysia sheet's figures equal the English sheet's, one for one and in order, for all nine sections and the population card; headings, columns and captions are in Bahasa Malaysia; the BM "AI may be wrong" lines show; the English report is unchanged; no token, credit or cost words. |
| `apps/web/src/features/report/ReportRoute.test.tsx` | Switching reads the BM report and keeps `?lang=ms`; the English summary never shows while BM loads; a BM summary is written with `language: 'ms'`. |
| `apps/api/src/features/reports/reportRoutes.test.ts` | BM prompt and identical facts; summaries kept apart; reuse without a Bedrock call; identical code-built sections; BM staleness; 400 on an unknown language. |
| `apps/api/src/services/bedrockService.guardrail.test.ts` | The BM summary is screened as `OUTPUT` and a blocked one is refused. |
| `e2e/fullFlow.spec.ts` | In a real browser: switch, identical figures, reload keeps BM, print shows only the BM sheet with no table wider than the page. |
