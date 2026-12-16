// How a headline figure is set on every step: the count or percentage a card leads with, such as "25,464" or "15.4%".
// The app's face (Atkinson Hyperlegible Next) and its mono draw every zero slashed, which reads as code output, so a
// figure is set in the system sans, bold, with lining, equal-width digits, as the How it works pages set theirs.
// Pair it with a size class (text-title, text-screen, text-count, …); colour stays with the caller.

/** The classes for a headline figure: system sans, bold, lining tabular digits, a touch tighter. */
export const figureClass = 'font-[family-name:system-ui,sans-serif] font-bold tabular-nums lining-nums tracking-[-0.02em]';

/** The same digits at body weight, for a figure inside a sentence or a small label that must not look like code. */
export const figureTextClass = 'font-[family-name:system-ui,sans-serif] tabular-nums lining-nums';
