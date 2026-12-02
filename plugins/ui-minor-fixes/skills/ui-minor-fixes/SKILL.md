---
name: ui-minor-fixes
description: Find and fix small UI/UX defects (wrapped or off-center button text, tiny icons, mismatched button sizes, stray hairlines over borders) by measuring a rendered page at several viewport widths. Use when writing or changing UI markup and CSS (buttons, icons, button rows), after building or changing a screen, or when asked to polish, QA, or "check the details" of a screen.
---

# UI minor fixes

Small layout defects are easy to miss when reading code and obvious when looking at the screen. This skill finds them by **rendering the page, measuring it, and looking at crops**, never by guessing from the source alone.

Scope: tiny, local defects. It is not a redesign, a style guide, or an accessibility audit. Do not change colors, fonts, spacing scale or layout structure unless a defect requires it.

## While building (prevention)

When you write buttons, icons or button rows, write them so the defects below never appear. This does not replace the audit.

- Short labels: `white-space: nowrap`. Rows of buttons: `display: flex; gap`. If the row does not fit at 320 px, stack all its buttons (`flex-direction: column` under a narrow breakpoint, or `flex: 1 1 100%` on each); never `flex-wrap` a short row, because it drops one button alone onto the next line.
- Buttons: `display: inline-flex; align-items: center; justify-content: center; gap`, a shared `min-height` and padding, and the same border width on every variant (transparent border on filled ones).
- Icons: size in `em` (about `1.1em`), `flex-shrink: 0`; never a fixed px that ignores the font size.
- Rings and pseudo-elements: `outline-offset` and `border-radius` that match the border box; no thin absolutely positioned decorations over a border.
- Reuse the project's existing button component or tokens instead of writing new button CSS.

After the screen is built, run the workflow below.

## Workflow

1. **Get the page rendering.** Use the project's dev server, or a static file. Playwright (Chromium) is the default tool.
2. **Pick viewports.** At minimum 320, 375, 768 and 1280 px wide. Add the widths where the project's own breakpoints switch (a defect often appears just above or below one).
3. **Run the audit script** `scripts/audit.js` (next to this file) with `page.evaluate` at each viewport, on each important screen and each important state (default, hover, focus, loading, error, long text, open modal/menu).
   The script returns `{ scanned, findings }`. **Read `scanned` first** (`title`, `url`, `buttons`, `width`): if it is not the screen you meant (a login page after the session expired, an empty state) or `buttons` is 0, the empty list means nothing; fix the setup and run again.
4. **Look at every finding.** Take an element screenshot with ~16 px padding for each flagged element and view it. Discard false positives. Keep a short list: selector, viewport, defect, evidence (measured numbers).
5. **Fix at the root.** Prefer a fix that holds for all widths over a per-width patch (see the table below).
6. **Re-run steps 3-4.** The task is done only when the same audit is clean and the crops look right. Report what changed and what was left alone.

## What to detect

| Defect | Signal | Typical fix |
|---|---|---|
| Button text wraps or is clipped | Text has more than one line while siblings have one; `scrollWidth > clientWidth` | `white-space: nowrap` on short labels, allow the control to grow (`min-width: max-content`), or let the row wrap (`flex-wrap: wrap; gap`) instead of squeezing one item |
| Single item dropped to the next line | Last flex child has a larger `offsetTop` than the others by about one control height | Same as above; decide deliberately between stacking all items full-width or keeping one row |
| Text/icon not centered | Center of the content differs from the center of the element by more than 2 px | `display: inline-flex; align-items: center; justify-content: center; gap`; remove asymmetric padding or fixed line-height tricks |
| Icon too small or too big for its label | Icon height under 0.8x or over 1.8x the font size, or under 14 px | Size icons in `em` (e.g. `1.1em`), not px; keep `flex-shrink: 0` |
| Buttons in one row with different sizes | Same row (tops within 2 px), heights differ by more than 2 px, or widths differ without a reason | Same `min-height`, same padding, same `box-sizing`; make variants (primary/outline) share a border width (use a transparent border on the filled one) |
| Hairline over a border | Thin absolutely positioned pseudo-element, `outline`/`box-shadow` ring that does not follow `border-radius` or is offset from the border box, or a child poking out of the parent | Remove or align the pseudo-element, set `outline-offset`, match `border-radius`, use `overflow: clip` only if the overflow is not intentional |
| Button sticks out of its card or off the screen (`outside-container`, `outside-viewport`) | Button box passes the edge of the nearest clipping or bordered parent, or the viewport width, often at 320-360 px | Let the row wrap or stack, `min-width: 0` on flex children, shorter label; check at 320, 340 and 360 px |
| Text cut without an ellipsis (`clipped-text`) | `overflow: hidden` element whose text is wider than the box and has no `text-overflow: ellipsis` | Allow wrapping, widen the box, or add the ellipsis on purpose |
| Elements on top of each other (`overlap`) | Two absolute/fixed elements whose boxes intersect (a notice under a map button) | Move one, or give them a shared layout (flex/grid) instead of independent offsets |
| Clipped focus ring or shadow | Ring is cut off by a parent with `overflow: hidden` | Add padding to the parent or move the ring inward with `outline-offset: -2px` |

Also look at, by eye, in the crops: uneven padding between a label and its icon, buttons touching each other without a gap, misaligned baselines in a row, and text touching an edge.

## Rules

- Always verify a finding visually before fixing it. Always re-render after fixing.
- Measure at the widths where the problem was reported, then at the others, to avoid fixing one width and breaking another.
- One defect, one minimal change. Do not reformat unrelated CSS.
- Do not "fix" intentional differences (a primary button that is wider on purpose, a pill next to a square icon button). When unsure, list it as a question instead of changing it.
- Prefer relative units (`em`, `rem`, `%`, `min-height`) over per-breakpoint pixel patches.
- If the project uses a component library or design tokens, fix the shared component or token, not each call site.
- If the script returns an empty list, that is not proof the screen is fine: check `scanned`, and still look at the screenshots. The script cannot see everything (it did not catch a button sticking out of a card until `outside-container` was added), so measure suspicious elements by hand too.
- Ignore findings that are deliberate: a badge on an icon button (`child-outside`), text truncated with an ellipsis, a grid with a short last row.
- Final report: a table of findings (before/after), what was left untouched, and the viewports tested.
