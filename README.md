<h1 align="center">ui-minor-fixes</h1>

<p align="center">
  <em>The button label that wraps at 320 px. The icon 3 px too small. The card that a button pokes out of.<br>
  Your agent measures them and fixes them.</em>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-0.4.0-111111?style=flat-square" alt="Version 0.4.0">
  <img src="https://img.shields.io/badge/Claude%20Code-plugin-111111?style=flat-square" alt="Claude Code plugin">
  <img src="https://img.shields.io/badge/needs-Playwright-111111?style=flat-square" alt="Needs Playwright">
  <img src="https://img.shields.io/badge/license-MIT-111111?style=flat-square" alt="MIT license">
</p>

<p align="center">
  <strong>~60% fewer small UI defects on new screens &middot; 0 of 10 false triggers on non-UI tasks &middot; +$0.03 per run</strong><br>
  <sub>Held-out prompts, Claude Sonnet 5.5, plugin on vs. off, prevention mode (0.72 → 0.28 defects per screen).
  Small samples: read it as direction, not proof. <a href="evals/RESULTS.md">Full results</a> &middot; <a href="evals/">reproduce them</a>.</sub>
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

Measured with headless Claude Code sessions (Claude Sonnet 5.5) building single-file screens from the same prompts, with and without the plugin, scored by `audit.js` at four widths. The held-out prompts were written after the skill was frozen.

| Held-out, 6 new prompts | Defects per screen | Screens with no defect | Per prompt: better / tie / worse | Extra cost, time |
|---|--:|--:|--:|--:|
| **Prevention** (agent can only read/write files) | 0.72 → **0.28** | 7/18 → **13/18** | 3 / 3 / 0 | +$0.03, +6 s |
| **Full** (agent can also run Playwright) | 0.33 → **0.17** | 8/12 → **10/12** | 1 / 5 / 0 | +$0.07, +18 s |

**The detector itself:**

- Finds 13/13 seeded defects; flags 0 of 37 elements in the deliberate-pattern controls.
- In a blind labeling of 115 findings, precision went from 71% to **94%** after the false-alarm fixes, and it still catches all 76 real defects. That figure is in-sample, since the fixes were made looking at these labels.
- Of 12 screens it called clean, 3 had a visible defect it missed (one is now detected). An empty report is not proof that a screen is fine.

**What it does not do (yet):**

- **Polishing an existing screen:** no measurable gain. With or without the plugin, the agent fixed all 8 seeded defects.
- **Triggering:** on the held-out prompts in prevention mode it loaded in 14 of 18 runs. That compares with 30/30 on the dev prompts and 12/12 in full mode.
- **Squeezed text fields** are most of what is left on plugin screens. This is the next thing to improve.

**Other checks:** it fired 0/10 times on non-UI tasks (Python, SQL, README, JSON, bash). A read-only audit of 105 pages across 18 local projects found 114 issues on 45 pages, mostly wrapped labels, off-center content and buttons sticking out of cards at 320–375 px.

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

Early version (v0.4.0). Thresholds in `scripts/audit.js` may need tuning for your UI. Issues and false-positive reports are welcome.

## License

MIT
