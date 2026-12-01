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

## Status

Early draft (v0.1.0). Thresholds in `scripts/audit.js` may need tuning for your UI.

## License

MIT
