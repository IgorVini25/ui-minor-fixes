# ui-minor-fixes

A skill that finds and fixes **small UI/UX defects** by rendering the page, measuring it at several viewport widths, and checking crops of each finding:

- button text that wraps, is clipped or is off-center
- icons too small (or too big) for their label
- buttons in the same row with different sizes
- a single button dropped to the next line
- thin lines over a button's border (pseudo-elements, outlines, shadows)

It is not a redesign or style guide. It only touches what is measurably wrong.

## Install (Claude Code)

```bash
claude plugin marketplace add IgorVini25/ui-minor-fixes
claude plugin install ui-minor-fixes@igorvini25-ui-minor-fixes
```

Then ask: "audit the details of this screen" or run `/ui-minor-fixes:ui-minor-fixes`.

## Use without the plugin

Copy `plugins/ui-minor-fixes/skills/ui-minor-fixes/` into your tool's skills folder
(for Claude Code: `~/.claude/skills/`). The skill is a plain `SKILL.md` plus `scripts/audit.js`.

## Requirements

Playwright (Chromium) or any browser automation that can run JavaScript in the page.

## Measured results

Measured with the plugin's own `audit.js` (4 viewports: 320, 375, 768, 1280 px), Claude Sonnet 5.5, plugin on vs. off.
Everything is reproducible from [`evals/`](evals/).

| Test | Without plugin | With plugin |
|---|---|---|
| Detection: 12 seeded defects + 6 clean controls (`audit.js`) | n/a | **12/12 found, 0 false positives** |
| Building 6 screens x 3 runs: defects per screen | 1.33 | **0.56** |
| Building 6 screens x 3 runs: screens with no defect | 9/18 | **15/18** |
| Held-out: 3 *new* screens x 3 runs: defects per screen | 0.22 | **0.00** |
| Held-out: screens with no defect | 7/9 | **9/9** |
| Polishing a screen that has 11 defects: defects left (avg of 3) | 2.00 | 2.00 (no difference) |

How to read this:

- The plugin helps most **while a screen is being built** (the skill fired in every one of the 45 plugin runs): button text wrapping and off-center content dropped the most.
- **No measurable gain when polishing an existing screen**: Claude fixed the same defects with or without the plugin. The 3 defects left in both cases come from one notification badge that sticks out of its button on purpose.
- The prevention rule was rewritten once after the first round (a `flex-wrap` tip left lone buttons on their own line), and `audit.js` was fixed once (two buttons stacked on purpose were flagged as an orphan). `audit.js` then grew after feedback from a real project (button sticking out of its card, clipped text, overlaps, plus fewer false alarms), and **every number above was re-measured with the current script**. The held-out screens were not used to tune anything.
- Limits: one model, small samples (18 and 9 screens per arm), and the metric is the plugin's own detector, so it only counts defects that detector can see. Treat the numbers as direction, not proof.

Reproduce: `cd evals && npm install`, point `CHROME_PATH` to a Chromium, then `bash run-creation.sh`, `bash run-fix.sh`, `node measure.js <files>` and `node score.js`.

## Status

Early version (v0.3.0). Thresholds in `scripts/audit.js` may need tuning for your UI.

## License

MIT
