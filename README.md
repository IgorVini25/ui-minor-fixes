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
  <img src="https://img.shields.io/badge/version-0.6.2-111111?style=flat-square" alt="Version 0.6.2">
  <img src="https://img.shields.io/badge/Claude%20Code-plugin-111111?style=flat-square" alt="Claude Code plugin">
  <img src="https://img.shields.io/badge/needs-Playwright-111111?style=flat-square" alt="Needs Playwright">
  <img src="https://img.shields.io/badge/license-MIT-111111?style=flat-square" alt="MIT license">
</p>

<p align="center">
  <strong>15 → 2 small UI defects on 99 new screens &middot; 0 of 38 false triggers on non-UI tasks &middot; small edits stay small</strong><br>
  <sub>Four held-out rounds (prompts written after each skill version was frozen), Claude Sonnet 5.5, plugin on vs. off: 6 prompts better, 33 tied, 0 worse. In the last two rounds the agent already built clean screens without the plugin.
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

Measured with headless Claude Code sessions (Claude Sonnet 5.5) building single-file screens from the same prompts, with and without the plugin, scored by `audit.js` at four widths. Each held-out set was written after the skill version it tests was frozen.

| Held-out round | Defects per screen (without → with) | Screens with no defect | Per prompt: better / tie / worse | Extra cost, time |
|---|--:|--:|--:|--:|
| x, v0.4, **prevention** (agent can only read/write files) | 0.56 → **0.11** | 10/18 → **16/18** | 3 / 3 / 0 | +$0.03, +6 s |
| x, v0.4, **full** (agent can also run Playwright) | 0.17 → **0.00** | 10/12 → **12/12** | 1 / 5 / 0 | +$0.07, +18 s |
| y, v0.5, prevention | 0.06 → **0.00** | 17/18 → **18/18** | 1 / 5 / 0 | +$0.04, +10 s |
| y, v0.5, full | 0.00 → 0.00 | 12/12 → 12/12 | 0 / 6 / 0 | +$0.06, +14 s |
| z, v0.6.1, prevention | 0.00 → 0.00 | 18/18 → 18/18 | 0 / 6 / 0 | +$0.03, +5 s |
| z, v0.6.1, full | 0.00 → 0.00 | 12/12 → 12/12 | 0 / 6 / 0 | +$0.03, +2 s |

The y and z rounds show no difference: without the plugin the agent already built clean screens, even on the z prompts, which were written to be harder (long labels, crowded toolbars). Spot checks at 320 px confirmed those screens are clean. So with this model the gain shows on the earlier rounds; on the last two the plugin mostly shows it does no harm. All rows are re-scored with the current detector, whose three latest false-alarm fixes came from looking at x, y and z (they apply to both arms).

**Small edits stay small (v0.6):** on 10 one-line requests to a finished screen (rename a button, change a colour...), the agent with v0.6.1 never opened a browser (0/10, v0.5: 2/10), took the same time as without the plugin (6 s) and made every requested edit.

**The detector itself:**

- Finds 13/13 seeded defects; flags 0 of 41 elements in the deliberate-pattern controls.
- In a blind labeling of 115 findings, precision went from 71% to **94%** after the false-alarm fixes, and it still catches all 76 real defects. That figure is in-sample, since the fixes were made looking at these labels.
- Of 12 screens it called clean, 3 had a visible defect it missed (one is now detected). An empty report is not proof that a screen is fine.

**Triggering:** the skill loaded in 18/18 held-out prevention runs with v0.5, up from 14/18 with v0.4. The one prompt it skipped before, a bottom nav bar, now loads it 3/3. It fired **0/38** times on non-UI tasks (Python, SQL, README, JSON, bash, a Node CLI, a CI workflow).

**What it does not do (yet):** polishing an existing screen shows **no measurable gain**. With or without the plugin, the agent fixed all 8 seeded defects.

**Real projects:** a read-only audit of 105 pages across 18 local projects found 114 issues on 45 pages, mostly wrapped labels, off-center content and buttons sticking out of cards at 320–375 px.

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

Early version (v0.6.2). Thresholds in `scripts/audit.js` may need tuning for your UI. Issues and false-positive reports are welcome.

## License

MIT
