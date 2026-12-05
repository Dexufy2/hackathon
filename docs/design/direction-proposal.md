# Civic Zero web app: design direction

The design direction for Task 16. Signboard is the chosen direction (decided 6 Dec 2026), and it is complete enough to build from. Nothing is built yet. `direction-preview.html` shows the swatches, the type, and one-viewport mocks of the Issues and Retest screens at 1440 × 900.
Process note: I chose these directions myself from the brief. The Impeccable concept-seed roll did not run, because the project has no PRODUCT.md yet.

## Chosen direction: Signboard

### Feel

Malaysian road signs tell millions of people where they can go at a glance. They use blue boards, plain lettering and shapes everyone has known since childhood: a circle, a stop octagon, a warning diamond. Civic Zero asks the same question of a draft policy: can this person get through, and if not, where is the road closed? The direction borrows that public, calm clarity. A light, cool ground suits a bright office and A4 printing. One committed blue fills the step rail. Every status pairs a sign shape with its word, so meaning survives greyscale print and colour blindness. Quoted policy text sits on its own paper with a clause tab, so the officer always knows which words are the policy's and which are the app's. Nothing glows and nothing bounces. The officer has to defend every screen to a director, so each screen should read as evidence, not a pitch.
*Use scene:* an officer at a JKM Sarawak desk in Kuching, or in a ministry office in Putrajaya, works under bright overhead light on a 14-inch laptop or a shared 24-inch monitor, with printed drafts beside the keyboard. That scene sets a light theme.

### Palette

The six named colours below are the whole palette. Ratios are WCAG 2.2 contrast ratios.

| Name | Hex | Role | Contrast with its pair |
|---|---|---|---|
| Paper ground | `#F3F5F8` | App background | Ink 15.05:1 (AAA); Muted ink 8.22:1 (AAA) |
| Panel white | `#FFFFFF` | Work panels, tables, inputs | Ink 16.43:1 (AAA); Muted ink 8.98:1 (AAA) |
| Ink | `#15202E` | Text and icons | See the two rows above |
| Signboard blue | `#0C4A8C` | Step rail, primary buttons, links, focus ring on light surfaces | White text 8.85:1 (AAA); rail secondary text `#C9D8EC` 6.12:1 (AA); ring against Paper ground 8.10:1 |
| Policy paper | `#FAF7F0` | Background of quoted policy text, and nothing else | Ink 15.36:1 (AAA); quote frame `#8C8064` 3.64:1 (non-text, at least 3:1) |
| Draft violet | `#5B3FA6` | "Suggested by AI" label and its dashed frame | Against white 7.76:1 (AAA); against its tint `#F3F0FA` 6.89:1 (AA); dashed frame `#7C66C2` 4.63:1 |

These tokens derive from the six above:
- Muted ink `#3F4A5A`
- Control border `#7A8494`: 3.78:1 against white and 3.46:1 against Paper ground, so control edges meet 3:1.
- Hairline `#D5DAE1`: decorative dividers only.
- Clause tab `#E8E0CC`: Ink on it measures 12.49:1.
- Focus ring on the blue rail `#FFD34D`: 6.18:1.

**Status set.** Every status shows its shape and its word. Colour is the third signal, never the only one. Status words use weight 600. Status text on a tint passes AA but not AAA.

| Status | Text and icon | Tint | Against white / tint | Shape plus word |
|---|---|---|---|---|
| Can claim | `#17693D` | `#E6F2EA` | 6.72 / 5.84 | Solid circle with a tick, "Can claim" |
| Blocked | `#B3261E` | `#FCECEA` | 6.54 / 5.70 | Stop-sign octagon with a cross, "Blocked" |
| Unknown | `#4F5B76` | `#EDF0F6` | 6.80 / 5.95 | Dashed circle with a question mark, "Unknown" |
| Not covered by this policy | `#5C636E` | `#F0F1F3` | 6.06 / 5.36 | Square with a dash, "Not covered by this policy". It reads as neutral, not as a failure. |
| Side effect of your change | `#8A4F00` | `#FFF3DC` | 6.56 / 5.97 | Warning diamond with "!", "Side effect of your change" |

- **Fixed and Still fixed:** green as for Can claim. Fixed is a square with a tick. Still fixed is a double tick.
- **Severity:** a three-bar meter plus its word. Critical fills 3 bars in the Blocked red, Medium fills 2 in the side-effect amber, and Low fills 1 in grey. The bar count reads without colour.
- **Fact tags:** From data is a filled dot. Assumed for this test is a half-filled dot. Unknown is a dashed hollow dot. The word always shows.
- **Print:** A4 print drops background tints. Shapes, words, the 1 px frames and the clause tab's outline carry every meaning in greyscale.

### Type

| Use | Face | Source | Why |
|---|---|---|---|
| UI text | Atkinson Hyperlegible Next, 400/600 | Google Fonts; `@fontsource-variable/atkinson-hyperlegible-next` | Built by the Braille Institute so that I, l, 1, O and 0 never get mixed up. It is friendly and public-spirited without being bland. |
| Quoted policy text | Source Serif 4, opsz axis, 400 and italic | Google Fonts; `@fontsource-variable/source-serif-4` | It gives the policy a document voice. Used only for quotes, proposed wording and the clause diff. |
| Numbers | Atkinson Hyperlegible Mono, 400/600 | Google Fonts; `@fontsource-variable/atkinson-hyperlegible-mono` | Used for IDs (CZ-001, H2), Situation Map counts, RM columns and money spent. Fixed width keeps columns aligned. Inside sentences, numbers stay in the UI face. |

**Size scale** (fixed rem, ratio about 1.2; px size / line height): tags and captions 12/16 · meta 13/18 · tables 14/20 · body 15/22 · panel, card and confirmation titles 17/24 at 600 · policy text 17/26 (at most 68ch), or 15/22 in a compact quote such as the CitizenCard journey · section titles 20/26 · screen titles 24/30 · report title 30/36 · Situation Map counts 28 in the mono face. Weights are 400 and 600 only. All text is sentence case, with no all-caps labels and no letter-spaced eyebrows. These fonts replace Geist, which the web scaffold installs today.

### Layout: desktop first, one viewport per screen

- **Target:** 1440 × 900 is the design size, and every screen must still work at 1280 × 800. Each screen fits one viewport. Work is split into columns, side panels, tabs or collapsible sections instead of a long page. The page itself never scrolls; only a panel's own list or body does, and only when its content can't fit. Both mocks in the preview fit 1440 × 900 with nothing scrolling; at 1280 × 800 only the issue list scrolls. Tested with 12 witnesses: the witness list scrolls, the card still fits at 1440 × 900, and at 1280 × 800 the card scrolls 57 px.
- **Shell:** three fixed regions.
  - **Rail:** Signboard blue, 248 px wide at 1440 and 208 px at 1360 and below. Civic Zero and the project name sit at the top. Below them, the seven steps from the build plan's Section 2 (Prepare, Population, Test, Issues, Refine, Retest, Report) are stops on a vertical line. Each stop shows an icon plus a word: Done (tick), Current (white pill, `aria-current="step"`), Ready (open circle) or Locked (padlock plus the one line that unlocks it, such as "Change a clause to unlock" or "Retest a fix to unlock").
  - **Top bar:** 56 px. The screen title and a one-line status sit on the left. "Policy version N" and "Spent so far USD x of USD y" are always on the right, from `GET /api/spend` (`{ spentUsd, limitUsd }`). While a run is going or just finished, its cost sits beside them, such as "This retest USD 0.03".
  - **Panel area:** 16 px padding and gaps, or 12 px at 1280. Each panel is white with a hairline and 10 px radius. It has a pinned header, a body, and a pinned action bar when it has actions.
- **Issues:** three panels side by side.
  - **Issue list:** 288 px wide, or 248 px at 1280. The severity, type and status filters are pinned at the top, and the rows scroll inside.
  - **Selected issue:** takes the remaining width. The header pins severity, ID, title and counts. The body holds the evidence-limit line, the ClauseQuote and the Suggested by AI fix, with "Ask about this issue" collapsed at the end. The pinned action bar holds "Fix clause 10 and retest" and "Mark as fixed" with its reason.
  - **Who this affects:** 336 px wide, or 304 px at 1280. Witness rows are one line (name, home and town, status tag). The list is capped at 166 px, three and a half rows, so the cut-off row shows it scrolls. Below it is the selected citizen's CitizenCard: facts with source tags, then the vertical journey with the failing step and its clause.
- **Refine and Retest:** one two-panel split, shared by both steps.
  - **Change** (left, about 46%): the original ClauseQuote above the new wording, so both are visible at once. In Refine the new wording is editable, the AI suggestion appears in place of the editable copy until it is used, and the right panel shows the issue's test citizens and the expected effect. Below them sit the approval line and "What should this change do?". The pinned action is "Create version N and retest". In Retest this panel is read-only.
  - **Retest results** (right, about 54%): the side-effect banner comes first when there is one. Then the four counts in one strip (two lines at 1280), the transition table with a sticky header, and each settled issue with "Mark as fixed" and its inline confirmation. The pinned action is "Look for new issues". A long table shows the first 8 changed citizens and a "Show all N" section, and unchanged citizens are one summary line, so "Mark as fixed" stays in view.
- **Other screens** follow the same rule.
  - **Prepare:** the PDF page sits on the left and the reading with its questions on the right.
  - **Population:** the test-citizen list on the left and the selected CitizenCard on the right.
  - **Test:** the Situation Map sits in the centre with live progress in a side panel.
  - **Report:** an A4 page preview scrolls page by page inside its panel. Printing is separate.
- **Density:** desktop density that is still easy to read. Body text is 15/22. List rows are at least 44 px (most issue rows are about 140 px tall with two-line titles). Table rows are 40 px. Controls are 32 px, primary buttons 40 px, and panel padding is 16–20 px. Spacing follows 4, 8, 12, 16, 24, 32, 48, 64, with more space above a heading than below. Radius is 4 px for tags, 6 for controls and 10 for panels. There are no cards inside cards and no coloured side bars. Shadows appear only on overlays and inline confirmations.
- **Scrolling inside panels:**
  - One scroll area per panel, never nested, and no horizontal scrolling. The one exception is Who this affects, which stacks two: the capped witness list, then the CitizenCard.
  - Headers, filters, table headers and action bars stay pinned.
  - The panel header shows the count ("12 test citizens"), so the length is clear before scrolling.
  - The selected row is kept in view. Rows are focusable, so a list scrolls with the keyboard.
  - Scrollbars are thin and use Control border `#7A8494`.
- **Below 1200 (not a target):** panels stack and the page may scroll. Below 900 px the rail becomes a top band, and the steps wrap onto two rows so all stay visible.
- **Quoted policy text:** Source Serif 4 on Policy paper, inside a full 1 px `#8C8064` frame, with a hanging open-quote mark. A clause tab always sits on the top-left edge, for example "Clause 10 · page 1 · version 1". Quotes are never edited in place; in Refine, the editable copy sits directly below the quote.
- **Suggested by AI:** a dashed 1.5 px Draft violet frame on a `#F3F0FA` tint. Its header label is a pencil icon plus "Suggested by AI", with "Not approved yet" beside it. The actions are always explicit: "Use this wording", "Edit it" and "Dismiss". Once a person approves it, the frame turns solid grey and the line reads "Approved by <name>, <date>". The dashed frame means "not yet a person's decision", even in greyscale.
- **Signature move, the route line:** each citizen's journey is a line through the clauses they meet. A Blocked step is an octagon closure on the line, with its clause quote attached. On retest the same line is redrawn, so Fixed reads as the road reopening. It appears full size on the CitizenCard and as a mini line in the report.

### Motion

All motion uses GSAP with `useGSAP({ scope })`. Handlers are wrapped in `contextSafe`, and modes are switched with `gsap.matchMedia()`. Tweens touch only transform and opacity; colour changes fade in a tint layer rather than animating the colour itself. Nothing animates on page load.

1. **A Situation Map cell updates:** the cell's tint layer fades in over 240 ms (`power2.out`) and the new count cross-fades over 160 ms. Each cell animates at most once per second while events stream in.
2. **Retest, from Blocked to Can claim:** the closure fades and scales down over 160 ms (`power2.in`), the line draws through the stop (scaleY 0 to 1) over 360 ms (`power3.out`), and the outcome tag cross-fades over 160 ms. Rows stagger by 60 ms. Only the first 8 rows animate; the rest switch instantly.
3. **An inline confirmation opens:** its space opens at once; the panel fades in and slides down 8 px (y -8 to 0, opacity 0 to 1) over 200 ms (`power2.out`). Focus moves into it as the animation starts, not when it ends.
4. **A record changes,** for example Marked as fixed: the status tag cross-fades over 160 ms and the "Undo" line fades in. Nothing moves.
5. **A step unlocks:** the padlock cross-fades to an open circle over 200 ms.

**Reduced motion:** under `prefers-reduced-motion: reduce`, `gsap.set` jumps straight to the end state. Rows that changed in a retest instead keep a static "Changed in this retest" label.

### Confirmations

- **Inline confirmations.** Any action that deletes, discards or changes the record asks first, inline, next to its button: Mark as fixed, Dismiss a suggestion, Undo this change, Remove a citizen list, Discard a draft version. The panel says what will happen and names the evidence. It offers a specific verb, such as "Mark CZ-001 as fixed", and "Cancel". Focus moves into the panel, and Esc cancels.
- **Deletes that can't be undone,** such as deleting a project or an uploaded list, use the shadcn AlertDialog. The confirm button names the thing, for example "Delete the SKAS 2026 project", and Cancel has the default focus.
- **After confirming,** a result line says who did what and when, plus "Undo" wherever the API allows it.
- **Mark as fixed** stays disabled until a retest shows that none of the issue's test citizens is still blocked. The reason shows next to the button.

## Alternative direction: Marked-up draft

The printed draft on the officer's desk, marked up with a highlighter and a red pen. Compared with Signboard it has a charcoal shell instead of a blue one, a pure white page instead of a cool grey ground, and highlighter yellow carrying the colour instead of blue.

- Graphite `#202328`: rail and text; 15.76:1 against white.
- Print white `#FFFFFF`: ground.
- Margin grey `#E9EAEC`: panels; Graphite on it 13.09:1.
- Highlighter `#FFE14D`: quoted clauses and the current step; Graphite on it 12.10:1.
- Red pen `#B8231F`: Blocked and Critical; 6.37:1 against white.
- Ballpoint `#1F3FAE`: actions and links; 8.82:1 against white.
- Type: Hanken Grotesk for the UI, with its tabular figures for numbers; Tinos (metrics of Times New Roman, as in typed government drafts) for policy text.

## Decisions (made 6 Dec 2026, approval gate waived)

1. **Steps:** seven, per the build plan's Section 2: Prepare, Population, Test, Issues, Refine, Retest, Report. Each shows done, current, ready or locked, and a locked step gives the one line that unlocks it.
2. **Direction:** Signboard. Marked-up draft stays on record only.
3. **Money:** USD, from `GET /api/spend` (`{ spentUsd, limitUsd }`), with the current run's cost beside it where relevant.
