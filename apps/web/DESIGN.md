---
name: Civic Zero
description: Test a draft aid policy on simulated citizens before it reaches the public.
colors:
  paper: "#F3F5F8"
  panel: "#FFFFFF"
  ink: "#15202E"
  signboard: "#0C4A8C"
  policy-paper: "#FAF7F0"
  draft-violet: "#5B3FA6"
  ink-muted: "#3F4A5A"
  control: "#7A8494"
  hairline: "#D5DAE1"
  clause-tab: "#E8E0CC"
  quote-frame: "#8C8064"
  violet-tint: "#F3F0FA"
  violet-frame: "#7C66C2"
  rail-soft: "#C9D8EC"
  rail-hover: "#145AA5"
  rail-line: "#3A6BA6"
  rail-focus: "#FFD34D"
  signboard-hover: "#093C72"
  selected: "#EEF3FA"
  selected-soft: "#F4F8FD"
  subtle: "#F8F9FB"
  panel-hover: "#F6F8FA"
  disabled: "#E9ECF0"
  disabled-ink: "#5A6474"
  selection: "#CFE0F5"
  can: "#17693D"
  can-tint: "#E6F2EA"
  blocked: "#B3261E"
  blocked-tint: "#FCECEA"
  unknown: "#4F5B76"
  unknown-tint: "#EDF0F6"
  not-covered: "#5C636E"
  not-covered-tint: "#F0F1F3"
  flow-kept: "#E9ECF0"
  side-effect: "#8A4F00"
  side-effect-tint: "#FFF3DC"
typography:
  report:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 600
    lineHeight: "2.25rem"
  screen:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: "1.875rem"
    letterSpacing: "-0.015em"
  section:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: "1.625rem"
  title:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 600
    lineHeight: "1.5rem"
  body:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: "1.375rem"
  button:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 600
    lineHeight: "1.375rem"
  table:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: "1.25rem"
  button-small:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: "1.25rem"
  meta:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: "1.125rem"
  tag:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 600
    lineHeight: "1.125rem"
  caption:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: "1rem"
  tab:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: "1rem"
  policy:
    fontFamily: "Source Serif 4 Variable, Georgia, serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: "1.625rem"
  policy-compact:
    fontFamily: "Source Serif 4 Variable, Georgia, serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: "1.375rem"
  count:
    fontFamily: "Atkinson Hyperlegible Mono Variable, ui-monospace, monospace"
    fontSize: "1.75rem"
    fontWeight: 600
    lineHeight: "2rem"
rounded:
  tag: "4px"
  control: "6px"
  panel: "10px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "20px"
  "6": "24px"
  "8": "32px"
  "12": "48px"
  "16": "64px"
  gutter: "clamp(16px, 1.5vw, 24px)"
  topbar: "84px"
components:
  button-primary:
    backgroundColor: "{colors.signboard}"
    textColor: "{colors.panel}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    height: "40px"
    padding: "0 16px"
  button-primary-hover:
    backgroundColor: "{colors.signboard-hover}"
  button-outline:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    height: "40px"
    padding: "0 16px"
  button-outline-hover:
    backgroundColor: "{colors.panel-hover}"
  button-small:
    typography: "{typography.button-small}"
    rounded: "{rounded.control}"
    height: "32px"
    padding: "0 12px"
  button-disabled:
    backgroundColor: "{colors.disabled}"
    textColor: "{colors.disabled-ink}"
  panel:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: "20px"
  status-tag-can:
    backgroundColor: "{colors.can-tint}"
    textColor: "{colors.can}"
    typography: "{typography.tag}"
    rounded: "{rounded.tag}"
    height: "24px"
    padding: "0 8px"
  status-tag-blocked:
    backgroundColor: "{colors.blocked-tint}"
    textColor: "{colors.blocked}"
    typography: "{typography.tag}"
    rounded: "{rounded.tag}"
    height: "24px"
    padding: "0 8px"
  status-tag-unknown:
    backgroundColor: "{colors.unknown-tint}"
    textColor: "{colors.unknown}"
    typography: "{typography.tag}"
    rounded: "{rounded.tag}"
    height: "24px"
    padding: "0 8px"
  status-tag-not-covered:
    backgroundColor: "{colors.not-covered-tint}"
    textColor: "{colors.not-covered}"
    typography: "{typography.tag}"
    rounded: "{rounded.tag}"
    height: "24px"
    padding: "0 8px"
  status-tag-side-effect:
    backgroundColor: "{colors.side-effect-tint}"
    textColor: "{colors.side-effect}"
    typography: "{typography.tag}"
    rounded: "{rounded.tag}"
    height: "24px"
    padding: "0 8px"
  clause-quote:
    backgroundColor: "{colors.policy-paper}"
    textColor: "{colors.ink}"
    typography: "{typography.policy}"
    rounded: "{rounded.control}"
  clause-tab:
    backgroundColor: "{colors.clause-tab}"
    textColor: "{colors.ink}"
    typography: "{typography.tab}"
    rounded: "{rounded.tag}"
    height: "22px"
    padding: "0 8px"
  ai-suggestion:
    backgroundColor: "{colors.violet-tint}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: "12px 14px"
  ai-label:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.draft-violet}"
    typography: "{typography.tag}"
    rounded: "{rounded.tag}"
    height: "24px"
    padding: "0 8px"
  inline-confirm:
    backgroundColor: "{colors.selected-soft}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: "14px 16px"
  inline-confirm-destructive:
    backgroundColor: "{colors.blocked-tint}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: "14px 16px"
  step-rail:
    backgroundColor: "{colors.signboard}"
    textColor: "{colors.panel}"
    width: "clamp(212px, 17vw, 248px)"
  top-bar:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    typography: "{typography.screen}"
    height: "84px"
---

# Design System: Civic Zero

This file records the Signboard system **as it ships** in this web app. The tokens come from `src/index.css` (`@theme static`), mirrored for GSAP and SVG in `src/constants/theme.ts`; `theme.test.ts` fails if the two drift. Where the shipped code differs from the original direction note (`../../docs/design/direction-proposal.md`, written before the build), this file follows the code and lists the difference under **Known drift**.

## Overview

**Creative North Star: "The Signboard"**

Malaysian road signs tell millions of people where they can go at a glance: blue boards, plain lettering, and shapes everyone has known since childhood. Civic Zero asks the same of a draft policy: can this person get through, and if not, where is the road closed? The interface borrows that public, calm clarity. One committed blue fills the step rail. Every status pairs a sign shape with its word, so meaning survives greyscale A4 print and colour blindness. Quoted policy text sits on its own paper with a clause tab, so the officer always knows which words are the policy's and which are the app's.

The workspace is an Operate surface: dense enough for real desk work, quiet enough to defend to a director. Nothing glows and nothing bounces. Each screen should read as evidence, not a pitch. Motion exists only to show that something changed.

The home showcase (`src/features/home/showcase/`) is the one Persuade surface. It keeps the Signboard tokens but adds its own deep-navy accents and CSS keyframe entrances, scoped to that folder.

**Key Characteristics:**
- One light theme, chosen for bright offices and A4 printing.
- One committed accent, Signboard blue, on the rail, primary actions, links and focus.
- Status always means shape + word + colour, in that order of importance.
- Quoted policy text is visually separate: serif face, warm paper, framed, with a clause tab.
- AI output is visibly provisional: a dashed violet frame until a person approves it.
- Flat panels on a cool grey ground; shadows only where something floats.

## Colors

A cool, civic palette: grey-blue paper, white panels, near-black ink and one road-sign blue, with warm paper reserved for the policy's own words and violet reserved for the AI's.

### Primary
- **Signboard Blue** (`signboard`): the step rail, primary buttons, links and the focus ring on light surfaces. White text on it measures 8.85:1. Its hover is **Deep Signboard** (`signboard-hover`). On the rail, secondary text uses **Rail Mist** (`rail-soft`, 6.12:1), the step line uses `rail-line`, a hovered stop uses `rail-hover`, and the focus ring turns **Rail Amber** (`rail-focus`) so it still shows on blue.

### Secondary
- **Draft Violet** (`draft-violet`): only for AI suggestions, as the "Suggested by AI" label and the dashed frame (`violet-frame`) on its tint (`violet-tint`). It never marks anything a person decided.

### Neutral
- **Paper Ground** (`paper`): the app background behind panels.
- **Panel White** (`panel`): work panels, tables and inputs. Ink on it measures 16.43:1.
- **Ink** (`ink`): all body text and icons. **Muted Ink** (`ink-muted`) is secondary text, 8.98:1 on white.
- **Control Edge** (`control`): the borders of inputs, outline buttons and scrollbars, at least 3:1 against white and paper.
- **Hairline** (`hairline`): decorative dividers and panel borders only, never the only edge of a control.
- **Policy Paper** (`policy-paper`) with **Quote Frame** (`quote-frame`) and **Clause Tab** (`clause-tab`): behind quoted policy text, its frame and its tab.
- **Selection tints:** `selected` for the selected row, `selected-soft` for a pressed choice or an inline confirmation, `subtle` for table headers and action bars, `panel-hover` for outline-button hover, `selection` for selected text.
- **Disabled:** `disabled` fill with `disabled-ink` text.

### Status set
Each status has an ink for text and icon, and a tint behind it. Ink on its tint passes AA (5.36 to 5.97:1).

| Status | Ink / tint | Sign shape | Word |
|---|---|---|---|
| Can claim | `can` / `can-tint` | Solid circle with a tick | "Can claim" |
| Blocked | `blocked` / `blocked-tint` | Stop-sign octagon with a cross | "Blocked" |
| Unknown | `unknown` / `unknown-tint` | Dashed circle with a question mark, on a dashed tag edge | "Unknown" |
| Not covered by this policy | `not-covered` / `not-covered-tint` | Square with a dash | "Not covered by this policy" |
| Side effect of your change | `side-effect` / `side-effect-tint` | Warning diamond with "!" | "Side effect of your change" |

The first four are journey outcomes, drawn by the outcome tag. A side effect is not an outcome: it appears in banners, with the warning diamond.

**Severity** is a three-bar meter plus its word: Critical fills 3 bars in Blocked red, Medium 2 in side-effect amber, Low 1 in grey. **Fact tags** use a filled dot (From data), a half-filled dot (Assumed for this test) or a dashed hollow dot (Unknown), always with the word.

### Named Rules
**The Third Signal Rule.** Colour is never the only signal. Every status shows its sign shape and its word first; it must still read in greyscale A4 print.

**The Policy Paper Rule.** Policy Paper sits behind quoted policy text and nothing else. If it is warm paper, the words on it are the policy's own.

**The Dashed Draft Rule.** A dashed violet frame means "suggested by AI, not yet a person's decision". A person's decision is shown differently: an approval line (hairline border on `subtle`, a person-with-tick icon) says who decided what, and when.

## Typography

**UI Font:** Atkinson Hyperlegible Next (with system-ui)
**Policy Font:** Source Serif 4, optical-size axis (with Georgia)
**Number Font:** Atkinson Hyperlegible Mono (with ui-monospace)

**Character:** Atkinson Hyperlegible was drawn by the Braille Institute so I, l, 1, O and 0 never get confused, which suits a public-service tool. Source Serif 4 gives the policy a document voice that the app's own words never use. All three faces are self-hosted through Fontsource.

### Hierarchy
- **Report** (600, 30/36): the impact report title only.
- **Screen** (600, 24/30, −0.015em): each step's screen title in the top bar.
- **Section** (600, 20/26): section titles and the loading stage's heading.
- **Title** (600, 17/24): panel, card and confirmation titles.
- **Body** (400, 15/22): running text. Buttons use the same size at 600.
- **Table** (400, 14/20): tables, with tabular figures. Small buttons use the same size at 600.
- **Meta** (400, 13/18): secondary lines. Status tags and the AI label use it at 600.
- **Caption** (400, 12/16): captions and fact tags. The clause tab uses it at 600.
- **Policy** (400, 17/26, at most 68ch): quoted policy text; **Policy compact** (15/22) inside a citizen's journey.
- **Count** (mono 600, 28/32): Situation Map counts. IDs (CZ-001), RM columns and money spent also use the mono face; numbers inside sentences stay in the UI face.

### Named Rules
**The Two Weights Rule.** Weights are 400 and 600 only. Hierarchy comes from size and space, not from extra weights.

**The Sentence Case Rule.** All text is sentence case. The one exception in the code, the uppercase eyebrow above a screen title, is listed under Known drift.

## Layout

The shell has three regions: the blue **step rail** (fluid, `clamp(212px, 17vw, 248px)`, narrower below 1361 px), the white **top bar** (84 px, sticky, with a light backdrop blur, holding the screen title, a one-line status and the policy version, whose dot is green once the reading is confirmed and amber until then) and the **panel area** on Paper Ground with a fluid gutter (`clamp(16px, 1.5vw, 24px)`).

- **Desktop target:** 1440 × 900 is the design size, and every screen must still work at 1280 × 800. Each screen aims to fit one viewport: work splits into columns, side panels, tabs or collapsible sections, and only a panel's own body scrolls.
- **Breakpoints:** `rail` from 901 px (steps run down a side rail; below it the rail becomes a top band and the steps wrap), `split` from 1200 px (panels sit side by side; below it they stack and the page may scroll), `design` from 1361 px (full 1440 sizes).
- **Panels:** white, hairline border, 10 px radius, a pinned header, a body that scrolls on its own, and a pinned action bar on `subtle` when it has actions. Padding is 20 px, 24 px from 1361 px.
- **Density:** body 15/22, small controls 32 px, primary buttons and search fields 40 px, panel padding 20 px. Spacing follows 4, 8, 12, 16, 20, 24, 32, 48, 64, with more space above a heading than below it.
- **Scrolling:** one scroll area per panel, never nested, never horizontal. Headers, filters, table headers and action bars stay pinned. The panel header shows the count so the length is clear before scrolling.
- **Phones:** PRODUCT.md makes phones a full target (WCAG 2.2 AA). The build is desktop-first: below 1200 px panels stack, and below 901 px the rail becomes a wrapping top band. Phone layouts at 375 px have **not been verified** against that target yet.
- **Print:** `src/features/report/print.css` prints only the A4 report sheet (18 mm margins). Tints drop out; shapes, words, 1 px frames and the clause tab's outline carry every meaning.

## Elevation & Depth

Flat by default. Panels sit on Paper Ground with a hairline border, and depth comes from the paper/panel contrast, not from shadows.

### Shadow Vocabulary
- **Overlay** (`box-shadow: 0 6px 18px rgb(21 32 46 / 0.1)`): inline confirmations, the loading stage card and other floating layers.
- **Panel lift** (`box-shadow: 0 1px 2px rgb(21 32 46 / 0.04), 0 2px 8px -2px rgb(21 32 46 / 0.05)`): a faint lift, used today only on the summary tiles at the top of Prepare.
- **Tooltip:** the locked-step hint on the rail also uses the overlay shadow, on an Ink tooltip.

### Named Rules
**The Floating-Only Rule.** A shadow means "this sits above the page". Working panels stay flat; the Prepare summary tiles are the one lifted exception.

## Shapes

Three radii and nothing else: 4 px for tags, 6 px for controls and quotes, 10 px for panels. Circles appear only as step markers, status signs and the progress track's pill ends. Status signs borrow road-sign geometry: a circle, a stop octagon, a dashed circle, a square and a warning diamond. Frames are 1 px; the AI suggestion's dashed frame is 1.5 px. There are no cards inside cards and no coloured side bars, with one exception: the outcome boxes of the "How test citizens moved" chart on Results carry a 4 px left edge in their outcome colour, approved on 17 December so the white boxes still read as their outcome. Bands for test citizens who kept their outcome use `flow-kept`, a plain grey.

## Components

### Buttons
Plain, firm and readable.
- **Shape:** 6 px radius; 40 px tall for primary actions, 32 px for controls; text at 600 weight.
- **Primary:** Signboard Blue with white text; hover deepens to `signboard-hover`. One primary action per panel.
- **Outline:** white with a Control Edge border and Ink text; hover `panel-hover`.
- **Destructive:** a Blocked-red tint with red text; inside a destructive confirmation the confirm button is solid Blocked red.
- **Focus:** the app-wide 2 px Signboard outline, offset 2 px; yellow (`rail-focus`) on the rail.
- **Pressed:** moves down 1 px. **Disabled:** `disabled` fill, `disabled-ink` text, hairline border.
- A button is `type="button"` unless told otherwise.

### Status tags, severity and fact tags
- **Status tag:** 24 px tall, 4 px radius, the status tint behind, the status ink for the word and a 16 px sign icon, with a border in the current colour at 40%. Unknown uses a dashed edge.
- **Severity:** the three-bar meter plus its word.
- **Fact tag:** 12 px dot plus its word in Muted Ink, at caption size.

### Panels
- **Corner style:** 10 px. **Background:** Panel White on Paper Ground. **Border:** hairline. **Shadow:** none.
- **Structure:** pinned header (bottom hairline), body, and an optional pinned action bar with a top hairline on `subtle`.

### Inputs / Fields
- **Style:** white fill, Control Edge border, 6 px radius, Ink text, Muted Ink placeholder.
- **Search field:** 40 px tall at table size, with a leading search icon and a clear button.
- **Text area:** body size, 14 × 10 px padding, resizable vertically. Where a box has a length limit, a hint line in Muted Ink sits below it.
- **Focus:** the 2 px Signboard outline.
- **Error:** the field is marked `aria-invalid` and a message line explains what to fix. There is no shared red-border style yet.

### Navigation: the step rail
- Seven steps (Prepare, Population, Test, Issues, Refine, Results, Report) are stops on a vertical line (`rail-line`) on Signboard Blue.
- Each stop shows its state twice, as a 24 px marker and as a caption word under the step name:
  - **Done:** a white disc with a blue tick.
  - **Active:** a white disc with a blue arrow and a `rail-line` ring. Its link sits on a faint white wash with an inset white ring, and carries `aria-current="step"`.
  - **Ready:** an open ring.
  - **Locked:** a padlock and the word "Locked". What unlocks it is a tooltip on hover and keyboard focus: an Ink box with the overlay shadow, opening just past the rail's edge. Screen readers get it as the description.
- Done, Active and Ready steps link to their screens; hover darkens to `rail-hover` and underlines. Keyboard focus shows the yellow `rail-focus` ring.
- On Home, the rail is a quiet preview: numbered step names, no state words, no links.
- Below 901 px the rail becomes a top band and the steps wrap; the locked-step tooltip shows on the desktop rail only.
- **Motion:** when a step unlocks, the padlock fades out and the new marker fades in over 200 ms (`power2.out`).

### Clause quote (signature)
The policy's own words, never edited in place.
- Source Serif 4 on Policy Paper, inside a 1 px Quote Frame with a 6 px radius, at most 68ch wide.
- A clause tab on the top-left edge (Clause Tab fill, caption at 600), such as "Clause 10 · page 1 · version 1".
- A hanging open-quote mark in Quote Frame colour.
- In Refine, the editable copy sits directly below the quote.

### AI suggestion (signature)
- A 1.5 px dashed Violet Frame on Violet Tint, 10 px radius.
- Header: a pencil icon plus "Suggested by AI" in a white 24 px tag with violet text, and "Not approved yet" beside it in Muted Ink.
- Actions are always explicit: "Use this wording", "Edit it", "Dismiss".

### Inline confirmation
- Opens beside the button that asked. Every action that deletes, discards or changes the record asks first.
- **Default:** a Signboard border on `selected-soft`. **Destructive:** a Blocked border on `blocked-tint` with a stop-octagon sign and a solid red confirm button.
- The overlay shadow; a title, a one-line body naming the evidence, a specific verb ("Mark CZ-001 as fixed") and Cancel.
- Focus moves in when it opens; Esc cancels.
- **Motion:** its space opens at once; the panel fades in and slides down 8 px over 200 ms (`power2.out`). Nothing moves on first render.

### Loading stage
One component for every long AI phase: reading, testing, retesting and writing the report.
- A white card with the overlay shadow (max 680 px) holding a title, an optional badge, a live status sentence, a progress bar (determinate or indeterminate), the backend steps, live metrics and a one-line ticker.
- **Motion:**
  - The card enters over 340 ms (`power3.out`).
  - An orbit emblem turns continuously (1.5 s per turn) and a pulse ring expands and fades on repeat.
  - The status line and ticker cross-fade with a 4–6 px rise.
  - The active step settles in from 6 px to the left.
  - The progress bar eases to its new width over 420 ms.

### Situation Map
- A grid of situation cells with counts in the mono Count face.
- **Motion:** when a cell updates, its tint layer fades in over 240 ms and the new count cross-fades over 160 ms, at most once a second per cell.

### Retest table: the road reopening
- **Motion:** on a retest the officer has just run, the arrow between "before" and "after" draws left to right over 360 ms (`power3.out`). The after-outcome then fades in over 160 ms. Rows are 60 ms apart, and only the first 8 animate. A saved retest opens with no motion.

### Screen change
- **Motion:** when the route changes, the workspace fades in and settles 6 px upward over 220 ms (`power2.out`). The first page load is instant.

### Motion engineering
- GSAP for every UI moment. Timing constants live in `motion` in `src/constants/theme.ts`.
- Each tween runs inside `useGSAP({ scope })`. A tween made in an event handler goes through `contextSafe`.
- Tweens touch transform and opacity, then clear their inline props when done, so sticky children are never trapped by a lingering transform.
- **Full motion is the rule** (chosen 7 Dec 2026, confirmed 16 Dec 2026): workspace motion plays even when the device asks for reduced motion. `prefersReducedMotion()` returns false and `motionQueries.reduced` is `'not all'`; don't add a reduced-motion branch. Only the home showcase's CSS respects `prefers-reduced-motion`.

### Known drift
Places where the code differs from its own stated rules. These are recorded, not fixed.
- **Motion not in `theme.ts`:**
  - `useIssuesMotion` (200 ms, 5 px) and `useRefineMotion` (220 ms, 8 px) hard-code their timing instead of reading `motion`.
  - The loading stage breaks three motion rules: its card animates as it first appears (340 ms), it runs infinite loops (orbit and pulse), and its bar animates `width` over 420 ms, not only transform and opacity within 360 ms.
- **CSS loops:** the `civic-shimmer` and `civic-progress-slide` keyframes run while content loads.
- **Uppercase eyebrow:** the top bar's optional eyebrow is uppercase with 0.06em tracking, against the sentence-case rule.
- **Shadows:** the Prepare summary tiles use the faint panel-lift shadow, though the direction said shadows appear only on floating layers.

## Do's and Don'ts

### Do:
- **Do** show every status as sign shape + word + colour, using the status ink on its tint.
- **Do** put the policy's own words in a clause quote: Source Serif 4 on Policy Paper, 1 px Quote Frame, a clause tab, at most 68ch.
- **Do** mark every AI contribution with the dashed 1.5 px violet frame and "Suggested by AI", with explicit actions to use, edit or dismiss it.
- **Do** ask before any destructive or record-changing action with an inline confirmation that names the evidence and uses a specific verb.
- **Do** use the mono face for IDs, Situation Map counts and money columns, with tabular figures in tables.
- **Do** keep each panel's header and action bar pinned and give it one scroll area.
- **Do** take motion timing from `motion` in `src/constants/theme.ts`, run tweens inside `useGSAP` with a scope, and wrap handler-made tweens in `contextSafe`.
- **Do** keep tweens between 160 and 360 ms with `power2`/`power3` eases, animate transform and opacity, and clear inline props when done.

### Don't:
- **Don't** use colour as the only way to tell statuses apart.
- **Don't** use Policy Paper, Draft Violet or the dashed frame for anything else.
- **Don't** use weights other than 400 and 600, or all-caps labels in the workspace.
- **Don't** nest cards inside cards or add coloured side bars (the who-moved chart's outcome boxes are the one exception).
- **Don't** put shadows on working panels; shadows mean something floats.
- **Don't** animate on first render or page load, and don't add motion that doesn't mark a real change.
- **Don't** add a dark theme. Signboard has one light theme, and the `dark:` classes never switch on.
