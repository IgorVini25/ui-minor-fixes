---
name: ui-minor-fixes
description: Find and fix small UI/UX defects (wrapped or off-center button text, tiny icons, mismatched button sizes, stray hairlines over borders) by measuring a rendered page at several viewport widths. Use before writing any HTML/CSS or UI component (screens, pages, forms, nav bars, app bars, toolbars, cards, dialogs, menus, buttons, icons), after building or changing a screen, or when asked to polish, QA, or "check the details" of a screen. Scale the effort, so a small edit only gets the writing rules; the rendered audit is for new or reworked screens, or when asked.
---

# UI minor fixes

Small layout defects are easy to miss when reading code and obvious when looking at the screen. This skill finds them by **rendering the page, measuring it, and looking at crops**, never by guessing from the source alone.

Scope: tiny, local defects. It is not a redesign, a style guide, or an accessibility audit. Do not change colors, fonts, spacing scale or layout structure unless a defect requires it.

## How much to do

Match the effort to the change. The user's task comes first; this skill must not turn a quick fix into a long session.

- **Small edit** (a label, a color, an attribute, a prop, a bug fix, one tweak to an existing component): apply the rules below to the lines you touch, then finish. Do not render, measure or take screenshots. If the edit could break the layout (a much longer label in a row of buttons, a new button in a row), say so in one line and offer a narrow-screen check; do not run it.
- **New screen or component, a layout change, or a request to polish, QA or check the details**: follow the rules while writing, then run the workflow below.
- Never install a browser, start a dev server or write a test harness only for this skill unless the user asked for a QA/polish. If nothing can render the page cheaply, skip the audit and say so.

## While building (prevention)

When you write buttons, icons or button rows, write them so the defects below never appear. This does not replace the audit.

- Short labels: `white-space: nowrap`. Rows of buttons: `display: flex; gap`.
- **Every row with `nowrap` labels needs a plan for when it stops fitting.** `nowrap` makes the row wider, so it can stop fitting at a width you did not think about, for example next to a page title on a 1024–1280 px laptop. Find the width where the row (and whatever shares its line) no longer fits, and below it stack the whole row (`flex-direction: column`, buttons `width: 100%`) or move the row under the title. Never `flex-wrap` a short row: it drops one button alone onto the next line.
- A text field sharing a row with buttons gets `flex: 1 1 160px; min-width: 0`; on narrow screens put the buttons on their own line rather than let the field shrink below about 120 px.
- Buttons: `display: inline-flex; align-items: center; justify-content: center; gap`, a shared `min-height` and padding, and the same border width on every variant (transparent border on filled ones).
- Icons: size in `em` (about `1.1em`), `flex-shrink: 0`; never a fixed px that ignores the font size.
- Rings and pseudo-elements: `outline-offset` and `border-radius` that match the border box; no thin absolutely positioned decorations over a border.
- Reuse the project's existing button component or tokens instead of writing new button CSS.

After a new or reworked screen is built, run the workflow below (not after a small edit; see "How much to do"). If this environment cannot run a browser or Node, do not keep trying: apply the rules above, re-read the CSS against them once, and say in the final answer that the rendered audit was not run.

## Workflow

1. **Get the page rendering.** Use the project's dev server, or a static file. Playwright (Chromium) is the default tool.
2. **Pick viewports.** At minimum 320, 375, 768, 1024, 1152 and 1280 px wide, plus 1 px below each of the project's own breakpoints (Tailwind: 639, 767, 1023, 1279). A defect often appears just above or below one, and laptop widths (1024–1280) are where a header row with a title and several buttons runs out of room.
3. **Run the audit before changing anything** and keep the result as the baseline. Then **run the audit script** `scripts/audit.js` (next to this file) with `page.evaluate` at each viewport, on the screens you built or changed (not the whole app), in the states that change their layout (long text, error, open modal/menu).
   The script returns `{ scanned, findings }`. **Read `scanned` first** (`title`, `url`, `buttons`, `width`): if it is not the screen you meant (a login page after the session expired, an empty state) or `buttons` is 0, the empty list means nothing; fix the setup and run again.
4. **Look at every finding.** Take an element screenshot with ~16 px padding for each flagged element and view it. Discard false positives. Keep a short list: selector, viewport, defect, evidence (measured numbers).
5. **Fix at the root.** Prefer a fix that holds for all widths over a per-width patch (see the table below).
6. **Check for regressions.** Re-run the audit at the same widths and also sweep from 320 to 1440 px in 80 px steps. Compare with the baseline: **if a fix created any new finding at any width, undo that fix** and find another one. The task is done only when there are no new findings and the crops look right. Report what changed and what was left alone.

## What to detect

| Defect | Signal | Typical fix |
|---|---|---|
| Button text wraps or is clipped | Text has more than one line while siblings have one; `scrollWidth > clientWidth` | `white-space: nowrap` on short labels **only together with** a plan for the width where the row stops fitting (stack the whole row there); never add `flex-wrap` to the row |
| Single item dropped to the next line (`orphan-item`) | A row of 2+ buttons leaves exactly one button alone on a second line (grids are skipped) | Stack all items full-width on narrow screens, or keep one row; never let one button drop alone |
| Text/icon not centered | Center of the content differs from the center of the element by more than 2 px | `display: inline-flex; align-items: center; justify-content: center; gap`; remove asymmetric padding or fixed line-height tricks |
| Icon too small or too big for its label | Icon height under 0.8x or over 1.8x the label's font size (icon-only buttons and photos are skipped) | Size icons in `em` (e.g. `1.1em`), not px; keep `flex-shrink: 0` |
| Buttons in one row with different sizes | Same row (tops within 4 px), heights differ by more than 4 px, or widths differ without a reason | Same `min-height`, same padding, same `box-sizing`; make variants (primary/outline) share a border width (use a transparent border on the filled one) |
| Hairline over a border | Thin absolutely positioned pseudo-element, `outline`/`box-shadow` ring that does not follow `border-radius` or is offset from the border box, or a child poking out of the parent | Remove or align the pseudo-element, set `outline-offset`, match `border-radius`, use `overflow: clip` only if the overflow is not intentional |
| Button sticks out of its card or off the screen (`outside-container`, `outside-viewport`) | Button box passes the edge of the nearest clipping or bordered parent, or the viewport width, often at 320-360 px | Stack the whole row below the width where it stops fitting, `min-width: 0` on flex children, shorter label; check at 320, 340 and 360 px |
| Text cut without an ellipsis (`clipped-text`) | `overflow: hidden` element whose text is wider than the box and has no `text-overflow: ellipsis` | Allow wrapping, widen the box, or add the ellipsis on purpose |
| Text field squeezed by buttons (`squeezed-input`) | A text input or textarea narrower than 100 px, usually in a row with buttons (fields with `maxlength` up to 4, such as code digits, are skipped) | `flex: 1 1 160px; min-width: 0` on the field; move the buttons to their own line on narrow screens |
| Elements on top of each other (`overlap`) | Two absolute/fixed elements whose boxes intersect (a notice under a map button) | Move one, or give them a shared layout (flex/grid) instead of independent offsets |
| Clipped focus ring or shadow | Ring is cut off by a parent with `overflow: hidden` | Add padding to the parent or move the ring inward with `outline-offset: -2px` |

Also look at, by eye, in the crops: uneven padding between a label and its icon, buttons touching each other without a gap, misaligned baselines in a row, and text touching an edge.

## Rules

- Always verify a finding visually before fixing it. Always re-render after fixing.
- Measure at the widths where the problem was reported, then at the others, to avoid fixing one width and breaking another.
- One defect, one minimal change. Do not reformat unrelated CSS.
- **A fix must not create a new defect anywhere.** Never add `flex-wrap` to a row of buttons as a fix; that is how a lone button ends up on its own line at laptop widths.
- Fix one page, audit it, then move to the next. Do not paste the same fix into many files at once: each page has its own layout around the buttons.
- Do not "fix" intentional differences (a primary button that is wider on purpose, a pill next to a square icon button). When unsure, list it as a question instead of changing it.
- Prefer relative units (`em`, `rem`, `%`, `min-height`) over per-breakpoint pixel patches.
- If the project uses a component library or design tokens, fix the shared component or token, not each call site.
- If the script returns an empty list, that is not proof the screen is fine: check `scanned`, and still look at the screenshots. The script cannot see everything (it did not catch a button sticking out of a card until `outside-container` was added), so measure suspicious elements by hand too.
- The script already skips what is usually deliberate: counter badges on icon buttons, text truncated with an ellipsis, a short last row in a grid, a last button that spans the full row, hidden layers. If something deliberate is still flagged, say why and leave it.
- Final report: a table of findings (before/after), what was left untouched, and the viewports tested.
