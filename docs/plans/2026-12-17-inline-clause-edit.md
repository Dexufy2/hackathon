# Inline clause edit on Refine (2026-12-17)

## Goal

On Refine's "Version N is retested" screen, the officer edits a clause in place instead of opening the separate
per-issue editor. Edits are kept on screen with **Done**; **Save & retest** in the bottom bar makes version N+1 from all
of them at once and retests it. The "Change a clause yourself" button goes, and "Start version N+1" on Results opens Refine
(where the clauses are now edited in place) instead of the old editor. Not Issues: the same bar already has "Back to
Issues", so two buttons would go to one place.

Skills: the web UI follows `impeccable` (in full) and `gsap-react` (motion via `useGSAP`, subtle, reduced-motion
safe); all code follows `coding-structure` (Changing Existing Code mode, Law 0).

## User flow

1. Each changed clause frame on the retested screen has an **Edit** button in its top-right corner, always visible
   (not hover-only: touch and keyboard users must see it; WCAG 2.2 AA).
2. Edit opens a text box under the clause, filled with the clause's current wording, with **Cancel** and **Done**.
   - Done keeps the edit on screen only. No API call, no AI.
   - Done with empty wording shows a problem line and keeps the box open.
   - Done with the wording unchanged just closes the box (no edit kept).
   - Cancel closes the box; if the officer typed something, it asks first (destructive action).
3. An edited clause shows the change from version N to the edit (struck / underlined), an "Edited, not saved" tag,
   and **Edit** / **Undo**.
4. The bottom bar, while at least one clause is edited: lead says how many clauses are edited and that saving makes
   version N+1 and retests it; **Save & retest** is the primary button, Go to Report turns outline. Save & retest is
   disabled while a text box is still open (lead says to press Done first).
5. Save & retest starts the existing approval job (save, check rules, replay, issues, regressions, impact) and shows the
   existing VerificationProgress screen, which opens Results when done.
6. Leaving the page with unsaved edits asks first (existing `useLeaveGuard`), but never once Save & retest started.

## API (apps/api)

`POST /:id/amendments/approve` accepts `{ edits, note?, officer: true }`: the officer's own wording, no AI draft needed.

- Same guard as the draft path: the latest version is confirmed and retested (`draftBase`).
- Edits checked like any version's edits (`readVersionInput`, `checkEditable`); an edit whose wording equals the
  clause's current wording is refused, so a version always changes something.
- Intents: carried from the version being edited (`cleanIntents(base.intent ?? [])`). The officer is refining that
  version's change, so its purpose still holds; this is data, not a guess. Intents decide whether a newly excluded
  citizen is an intended change or a side effect, and appear in the report.
- Amendments: each edited clause keeps the issue ids the base version's amendment to that clause addressed, but only
  those still open, with `edited: true`. The rationale is always "Edited by the officer.": the AI's reason for the
  earlier change described words the officer has replaced, and Results shows it as "Why". `aiSuggested: false`.
- Queues the existing `approveJob` (one AI reread of the edited clauses, confirm as read, retest). Same running-job
  conflict check.

## Web (apps/web)

- `RetestedRefine.tsx`: the inline editor, Edited state, bar changes; "Change a clause yourself" removed.
- `ClauseDiff.tsx`: optional top-right action slot for the Edit button (other users unchanged).
- `RefineRoute.tsx`: edits state lives in `BatchRefine` (so a failed start keeps them), wires Save & retest to
  `batch.approve.start({ edits, officer: true })`, the leave guard and the start error.
- `types/revisions.ts`: `ApproveInput.officer?: boolean`.
- New copy in a feature-local file (`retestedEditCopy.ts`), to stay out of shared copy files another session is editing.
- `ResultsScreen.tsx`: "Start version N+1" links to Refine (`refineHref()`), no longer to the per-issue editor.
- The per-issue editor (`ManualRefine` / `RefineScreen`) is unlinked but kept: it still handles a version that is
  being read or waits for its retest, and old `?issue=` addresses.

## Tests (no live AI: Bedrock budget)

- API: officer approval without a draft makes the version (wording, intents carried, amendments carried with
  `edited: true`, `aiSuggested` false); refused when the latest is not retested, for an unknown clause, for unchanged
  wording, for an empty list.
- Web: Edit → Done → bar shows Save & retest → press sends `{ edits, officer: true }`; Cancel and Undo; Change a clause
  yourself gone; Start version N+1 links to Refine.
- Gates: `npm run typecheck`, `npm run lint`, `npm test`.

## Not in scope

- Editing clauses the version did not change (use Issues → Fix).
- Removing the per-issue editor code.
