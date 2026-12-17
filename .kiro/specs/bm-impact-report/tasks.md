# Implementation plan: impact report in Bahasa Malaysia

> **Status: Tasks 1–8 done on branch `feat/bm-impact-report` (17 December 2026). Task 9 waits for the merge into `development` and the dev deploy.**

- [x] 1. Start from the latest `development`
  - Branched from `origin/development` at `75b7df8`.
  - _Requirements: none (setup)_

- [x] 2. Add the report language to `@civic/core`
  - `REPORT_LANGUAGES`, `ReportLanguage`, `SavedReport`, and `Project.reportMs` beside `Project.report`.
  - _Requirements: 3.1_

- [x] 3. Write the summary in the chosen language
  - `REPORT_WRITER_MALAY_RULE` in `prompts.ts`; `writeReport(facts, onSpend, language)` picks the system prompt and closing request; the facts, number check and guardrail `OUTPUT` screen are unchanged.
  - _Requirements: 2.3, 2.4, 2.5_

- [x] 4. Take the language on the report routes and keep one summary per language
  - zod `readLanguage` (GET `?language=`) and `readWriteBody` (POST body), 400 on anything else; `loadReport`, `startReport`, `reportJob` and `storeReport` work per language; `buildSections` takes the saved summary to show.
  - Tests in `reportRoutes.test.ts` and `bedrockService.guardrail.test.ts`.
  - _Requirements: 2.1, 2.2, 3.1, 3.2, 3.4, 4.1_

- [x] 5. Put the report's words in Bahasa Malaysia in the copy layer
  - `reportWordsMs`, `outcomeWordsMs`, `populationImpactWordsMs`, `assumedCoverageWordsMs`, `aiNoticeWords.noticeMs`, `reportLanguageNames` in `constants/copy.ts`; `reportUiWordsMs` in `features/report/reportCopy.ts`; the API-text tables in `constants/reportTextMs.ts`.
  - Shared components take optional labels or words, English by default.
  - _Requirements: 4.2, 4.4, 4.5, 4.6_

- [x] 6. Show the report in the chosen language
  - `reportLanguage.ts` (pack and context), `reportTranslate.ts` (`toMalay`), `ReportLanguageSwitch.tsx`; `ReportRoute` keeps `?lang=ms`; `useReport` keeps one answer per language; `useSummaryJob` writes in the language on screen; the sheet carries `lang`.
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 3.3, 4.3, 5.2_

- [x] 7. Prove the figures match and the print works
  - `ReportLanguage.test.tsx` (figures one for one, BM words, English unchanged), `ReportRoute.test.tsx` (switching, no cross-language summary, writing in BM), `reportApi.test.ts`, and the e2e flow in `fullFlow.spec.ts` (switch, reload, print on A4).
  - _Requirements: 4.3, 5.1, Done when 1–4_

- [x] 8. Update the docs and evidence
  - `README.md` and `docs/architecture.md` name the new prompt rule and the second language; screenshots in `docs/evidence/bm-report/`.
  - _Requirements: none (docs)_

- [ ] 9. Check the three usual uses on the dev deploy after merge
  - SKAS example and report print (also in Bahasa Malaysia); BUDI MADANI upload, confirm and test; Ask AI with a normal and a blocked prompt.
  - _Requirements: Done when 5_
