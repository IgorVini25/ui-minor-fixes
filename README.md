<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
    <img src="assets/logo.svg" width="420" alt="ui-minor-fixes">
  </picture>
</h1>

<p align="center">
  <em>The button label that wraps at 320 px. The icon 3 px too small. The card that a button pokes out of.<br>
  Your agent measures them and fixes them.</em>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-0.7.0-111111?style=flat-square" alt="Version 0.7.0">
  <img src="https://img.shields.io/badge/Claude%20Code-plugin-111111?style=flat-square" alt="Claude Code plugin">
  <img src="https://img.shields.io/badge/needs-Playwright-111111?style=flat-square" alt="Needs Playwright">
  <img src="https://img.shields.io/badge/license-MIT-111111?style=flat-square" alt="MIT license">
</p>

<p align="center">
  <strong>Finds 14/14 seeded defects &middot; 94% precision on blind-labeled findings &middot; 114 issues found in 18 real projects &middot; 0 of 38 false triggers</strong><br>
  <sub>Measured with Claude Sonnet 5.5. <a href="evals/RESULTS.md">Full results</a> &middot; <a href="evals/">reproduce them</a>.</sub>
</p>

---

AI agents write UI that looks right in the code and slightly wrong on the screen. The label wraps on a phone, the icon sits 2 px low, one button in the row is taller than the others. None of it shows up in a code review, and all of it shows up to the user.

**ui-minor-fixes** is a skill that makes the agent **render the page, measure it at 320, 375, 768 and 1280 px, and look at a crop of every finding** before calling a screen done. It also gives the agent a short set of rules so most of these defects are never written in the first place.

It is not a redesign or a style guide. It only touches what is measurably wrong.

## Before / after

You ask for a toolbar with a search field and three buttons. It looks fine at 1280 px. At 320 px the audit returns:

```json
{ "scanned": { "title": "Tarefas", "buttons": 3, "width": 320 },
  "findings": [
    { "type": "wrap",              "el": "button.btn-export", "lines": 2, "w": 74 },
    { "type": "squeezed-input",    "el": "input#busca", "w": 61 },
    { "type": "outside-container", "el": "button.btn-new", "container": "div.toolbar", "px": 38 }
  ] }
```

The agent checks the crops, then fixes the root cause instead of patching each width:

```css
.toolbar .btn   { white-space: nowrap; }
.toolbar input  { flex: 1 1 160px; min-width: 0; }
@media (max-width: 400px) {
  .toolbar      { flex-direction: column; }
  .toolbar .btn { width: 100%; }
}
```

It re-runs the audit at all four widths and reports a before/after table. *(Example simplified for this page.)*

## Install

```bash
claude plugin marketplace add IgorVini25/ui-minor-fixes
claude plugin install ui-minor-fixes@igorvini25-ui-minor-fixes
```

The rendered audit needs Playwright with Chromium (`npm i -D playwright && npx playwright install chromium`) or any browser automation that can run JavaScript in the page. Without a browser the skill still applies its prevention rules and says the audit was not run.

**Without the plugin system:** copy `plugins/ui-minor-fixes/skills/ui-minor-fixes/` into your skills folder (`~/.claude/skills/` for Claude Code). It is a plain `SKILL.md` plus `scripts/audit.js`.

## Usage

It loads by itself when the agent builds or changes UI. You can also ask for it directly:

```
"Build the settings screen"                  → prevention rules while writing, audit at the end
"Check the details of this screen"           → audit, crops, fixes, re-audit
"Polish the checkout page, mobile first"     → same, starting at the narrow widths
/ui-minor-fixes:ui-minor-fixes               → run it explicitly
```

## What it catches

| Finding | What it means |
|---|---|
| `wrap` | A short button label breaks onto two lines |
| `overflow-x` | Button text is wider than the button |
| `off-center` | Label/icon is more than 2 px off the button's center |
| `icon-size` | Icon under 0.8x or over 1.8x the label's font size |
| `sibling-height` | Buttons in the same row with different heights |
| `orphan-item` | A row of buttons leaves one button alone on the next line |
| `outside-container` / `outside-viewport` | A button sticks out of its card or off the screen |
| `clipped-text` | Text cut by `overflow: hidden` without an ellipsis |
| `squeezed-input` | A text field crushed below 100 px by its neighbors |
| `overlap` | Two floating (absolute/fixed) elements on top of each other |
| `hairline-pseudo` / `child-outside` | A thin pseudo-element or child poking over a border |

Deliberate patterns are skipped: counter badges on icon buttons, ellipsis truncation, icon-only buttons, photos, short last rows in grids, a full-width last button, hidden layers. The script also reports what it scanned (`title`, `url`, `buttons`), so a login redirect or an empty page is not mistaken for a clean screen.

## Numbers

Measured with headless Claude Code sessions (Claude Sonnet 5.5), plugin loaded vs. not loaded, scored by `audit.js` at 320, 375, 768, 1024, 1152 and 1280 px.

### Building new screens

All held-out rounds added up: prompts written after the skill version they test was frozen, the same prompts for both arms.

| Mode | Screens per arm | Defects (without → with) | Screens with no defect | Per prompt: better / tie / worse | Extra cost, time per run |
|---|--:|--:|--:|--:|--:|
| **Prevention** (agent can only read/write files) | 63 | 13 → **2** | 52 → **61** | 5 / 16 / 0 | +$0.04, +8 s |
| **Full** (agent can also run Playwright) | 36 | 2 → **0** | 34 → **36** | 1 / 17 / 0 | +$0.05, +11 s |

What the plugin prevented: lone buttons dropped to a second line (7), buttons sticking out of their card (2), a wrapped label (1), mismatched button heights (1). The gain came from the earlier rounds; in the latest two, the model already built clean screens on its own. Per-round tables: [evals/RESULTS.md](evals/RESULTS.md).

### Small edits stay small

One-line requests to a finished screen (rename a button, change a placeholder or a colour), 10 runs per arm, Playwright available to all:

| Arm | Opened a browser | Time | Turns | Edit done |
|---|--:|--:|--:|--:|
| No plugin | 2/10 | 6 s | 3.7 | 10/10 |
| v0.5 | 2/10 | 8 s | 4.3 | 10/10 |
| **v0.6** | **0/10** | **6 s** | 4.2 | 10/10 |

### The detector

Blind labeling of 115 findings from generated screens and real projects (crops shuffled, arm hidden):

| Finding | Real | False alarms before the fixes | False alarms now | Precision now |
|---|--:|--:|--:|--:|
| `wrap` | 31 | 0 | 0 | 100% |
| `orphan-item` | 14 | 5 | 1 | 93% |
| `outside-container` | 14 | 0 | 0 | 100% |
| `off-center` | 12 | 4 | 4 | 75% |
| `outside-viewport` | 3 | 0 | 0 | 100% |
| `overflow-x` / `child-outside` | 2 | 19 | 0 | 100% |
| `sibling-height` | 0 | 3 | 0 | - |
| **All** | **76** | **31** | **5** | **94%** |

Precision went from 71% to 94%; the 94% is in-sample (the fixes were made looking at these labels). It also finds 14/14 seeded defects and flags 0 of 41 deliberate-pattern controls, but it is a floor: 3 of 12 screens it called clean had a visible defect it missed.

### Real projects (read-only)

105 pages in 18 local projects, audited without changing a file: **114 findings on 45 pages**.

| Finding | Count |
|---|--:|
| Button label wraps (`wrap`) | 54 |
| Content off-center (`off-center`) | 23 |
| Button sticks out of its card (`outside-container`) | 22 |
| Lone button on a second line (`orphan-item`) | 8 |
| Text field squeezed by buttons (`squeezed-input`) | 3 |
| Button off the screen (`outside-viewport`) | 2 |
| Other | 2 |

**Also measured:** the skill fired 0/38 times on non-UI tasks; polishing an existing screen showed no measurable gain (both arms fixed every seeded defect).

Full method, every round, per-type precision and limits: [evals/RESULTS.md](evals/RESULTS.md).

## Reproduce

```bash
cd evals && npm install
export CHROME_PATH=/path/to/chromium          # any Chromium build
bash run-creation.sh 3 3                      # build screens, both arms (MODE=prevention|full)
node measure.js $(find runs -name index.html) > runs/my-measure.jsonl
node compare.js runs/my-measure.jsonl         # defects per screen, wins/ties/losses
node cost.js runs/<round>                     # cost, time, how often the skill fired
node report.js                                # regenerates evals/RESULTS.md
```

## FAQ

**Will it restyle my app?**
No. It does not change colors, fonts, the spacing scale or layout structure unless a defect requires it. Intentional differences, such as a wider primary button, are left alone or listed as questions.

**Does it work with React / Vue / Tailwind?**
It measures the rendered page, not the source, so it does not depend on the framework: point it at the dev server or a static build. Fixes go to the shared component or token, not to each call site. The published numbers come from static pages; framework apps have not been benchmarked yet.

**Is it an accessibility audit?**
No. It catches visual and layout defects. Use a dedicated a11y tool for contrast, focus order and screen readers.

**Why not just ask the agent to "check the UI"?**
Without measurements the agent reads its own CSS and agrees with it. This skill makes it render the page, measure it and look at the crops.

## Status

Early version (v0.7.0). Thresholds in `scripts/audit.js` may need tuning for your UI. Issues and false-positive reports are welcome.

## License

MIT
