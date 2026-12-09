// Gera evals/RESULTS.md a partir das medições (runs/*-measure.jsonl), dos logs e dos resumos JSON.
// Uso: node report.js   (rode measure.js antes; runs/ não vai para o git, RESULTS.md vai)
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const R = (f) => path.join(__dirname, f);
const read = (f) => fs.readFileSync(R(f), 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
const norm = (p) => p.split(path.sep).join('/').split(String.fromCharCode(92)).join('/');

function arms(measure) { // braço -> { prompt -> [defeitos] }, e lista de linhas
  const out = {};
  for (const r of read(measure)) {
    const m = norm(r.file).match(/runs\/[^/]+\/([\w-]+)\/(\w+)-(\d+)\//);
    if (!m || r.error) continue;
    const a = (out[m[1]] = out[m[1]] || { rows: [], byPrompt: {} });
    a.rows.push(r); (a.byPrompt[m[2]] = a.byPrompt[m[2]] || []).push(r.defects);
  }
  return out;
}
function cost(dir, arm) {
  const d = R(path.join('runs', dir, arm)); const s = { n: 0, cost: 0, ms: 0, fired: 0 };
  if (!fs.existsSync(d)) return s;
  for (const run of fs.readdirSync(d)) {
    const f = path.join(d, run, 'log.jsonl'); if (!fs.existsSync(f)) continue;
    const lines = fs.readFileSync(f, 'utf8').split('\n');
    const res = lines.map((l) => { try { return JSON.parse(l); } catch { return null; } }).find((j) => j && j.type === 'result');
    if (!res || res.is_error) continue;
    s.n++; s.cost += res.total_cost_usd || 0; s.ms += res.duration_ms || 0;
    if (lines.some((l) => l.includes('"name":"Skill"') && l.includes('ui-minor-fixes'))) s.fired++;
  }
  return s;
}
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
function row(label, measure, dir, baseArm, plugArm, plugDir) {
  const A = arms(measure), B = A[baseArm], P = plugDir ? arms(plugDir.measure)[plugArm] : A[plugArm];
  if (!B || !P) return `| ${label} | (sem dados) |||||||`;
  let w = 0, t = 0, l = 0;
  for (const p of Object.keys(B.byPrompt)) { if (!P.byPrompt[p]) continue; const b = mean(B.byPrompt[p]), q = mean(P.byPrompt[p]); q < b ? w++ : q > b ? l++ : t++; }
  const cb = cost(dir, baseArm), cp = cost(plugDir ? plugDir.dir : dir, plugArm);
  const f = (s) => s.n ? `$${(s.cost / s.n).toFixed(3)} / ${(s.ms / s.n / 1000).toFixed(0)}s` : '-';
  const d = (rows) => mean(rows.map((x) => x.defects)).toFixed(2), c = (rows) => `${rows.filter((x) => !x.defects).length}/${rows.length}`;
  return `| ${label} | ${d(B.rows)} | **${d(P.rows)}** | ${c(B.rows)} | **${c(P.rows)}** | ${w} / ${t} / ${l} | ${f(cb)} | ${f(cp)} | ${cp.fired}/${cp.n} |`;
}

const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(R(f))).digest('hex').slice(0, 12);
const skill = '../plugins/ui-minor-fixes/skills/ui-minor-fixes/';
const version = JSON.parse(fs.readFileSync(R('../plugins/ui-minor-fixes/.claude-plugin/plugin.json'), 'utf8')).version;

// detector no arquivo de teste
const fx = read('runs/fix-measure.jsonl').find((r) => norm(r.file).endsWith('fixtures/defects.html'));
const seeded = fx.items.filter((i) => i.includes('|#d-'));
const seededIds = new Set(seeded.map((i) => i.split('|')[1]));
const html = fs.readFileSync(R('fixtures/defects.html'), 'utf8');
const wrappers = ['d-ovbox', 'd-squeeze', 'd-ov-b']; // contêineres e o par do overlap, não são casos próprios
const seededTotal = (html.match(/id="d-[\w-]+"/g) || []).map((x) => x.slice(4, -1)).filter((x) => !wrappers.includes(x)).length;
const controls = new Set((html.match(/id="c-[\w-]+"/g) || []).map((x) => x.slice(4, -1)));
const flaggedControls = fx.items.filter((i) => !i.includes('#d-')).length;

const labels = JSON.parse(fs.readFileSync(R('labels-summary.json'), 'utf8'));
const lab = Object.entries(labels.types).map(([t, v]) => {
  const p = (o) => (o.T + o.F ? Math.round((100 * o.T) / (o.T + o.F)) + '%' : '-');
  return `| \`${t}\` | ${v.before.T} | ${v.before.F} | ${p(v.before)} | ${v.after.F} | ${p(v.after)} |`;
});
const tot = Object.values(labels.types).reduce((s, v) => ({ bT: s.bT + v.before.T, bF: s.bF + v.before.F, aT: s.aT + v.after.T, aF: s.aF + v.after.F }), { bT: 0, bF: 0, aT: 0, aF: 0 });
const real = fs.existsSync(R('real-projects-summary.json')) ? JSON.parse(fs.readFileSync(R('real-projects-summary.json'), 'utf8')) : null;
const fixC = read('runs/fix-measure.jsonl');
const fixIn = fixC.find((r) => norm(r.file).endsWith('fixtures/blind.html'));
const fixArm = (a) => fixC.filter((r) => norm(r.file).includes(`runs/fix/${a}-`)).map((r) => r.defects);
// pequenas edições: custo, tempo, turnos, se abriu navegador, se a edição pedida foi feita, defeitos depois
const checks = { s1: /Adicionar cliente/, s2: /Pesquisar por nome ou CNPJ/, s3: />\s*Data\s*</, s4: /aria-label="Buscar clientes"/i, s5: /#0a7d4f/i };
function small(dir, arm, measure) {
  const d = R(path.join('runs', dir, arm)), o = { n: 0, cost: 0, ms: 0, turns: 0, browser: 0, done: 0, defects: [] };
  if (!fs.existsSync(d)) return o;
  const m = fs.existsSync(R(measure)) ? read(measure) : [];
  for (const run of fs.readdirSync(d)) {
    const lines = fs.readFileSync(path.join(d, run, 'log.jsonl'), 'utf8').split('\n');
    const res = lines.map((l) => { try { return JSON.parse(l); } catch { return null; } }).find((j) => j && j.type === 'result');
    if (!res || res.is_error) continue;
    o.n++; o.cost += res.total_cost_usd || 0; o.ms += res.duration_ms || 0; o.turns += res.num_turns || 0;
    if (lines.some((l) => l.includes('"tool_use"') && /playwright|chromium/i.test(l))) o.browser++;
    if (checks[run.split('-')[0]].test(fs.readFileSync(path.join(d, run, 'index.html'), 'utf8'))) o.done++;
    const r = m.find((x) => norm(x.file).includes(`runs/${dir}/${arm}/${run}/`)); if (r) o.defects.push(r.defects);
  }
  return o;
}
const smallRow = (label, o) => o.n
  ? `| ${label} | ${o.n} | $${(o.cost / o.n).toFixed(3)} | ${(o.ms / o.n / 1000).toFixed(0)}s | ${(o.turns / o.n).toFixed(1)} | ${o.browser}/${o.n} | ${o.done}/${o.n} | ${o.defects.length ? mean(o.defects).toFixed(2) : '-'} |`
  : `| ${label} | (no data) |||||||`;
const nonui7 = cost('r7-nonui', 'plugin');
const nonui = cost('r3-nonui', 'plugin'), nonui5 = cost('r5-nonui', 'plugin'), x01 = cost('r5-x01', 'plugin');

const md = `# Measured results

Generated by \`node evals/report.js\` on ${new Date().toISOString().slice(0, 10)}. Plugin v${version}
(SKILL.md \`${sha(skill + 'SKILL.md')}\`, audit.js \`${sha(skill + 'scripts/audit.js')}\`). All numbers below are measured with this audit.js, at 320, 375, 768, 1024, 1152 and 1280 px (1024 and 1152 were added in v0.7 after a lone button at a laptop width went unnoticed; re-scoring every round with them changed no number).
Model: Claude Sonnet 5.5 (\`--model sonnet\`), headless \`claude -p\`, plugin loaded with \`--plugin-dir\` vs. not loaded; no other plugins, hooks or user settings.

## 1. The detector (\`audit.js\`)

- **Seeded defects:** ${seededIds.size}/${seededTotal} found on [\`fixtures/defects.html\`](fixtures/defects.html); **${flaggedControls} of ${controls.size}** elements in the clean controls flagged (badges, truncation, icon-only buttons, photos, grids, full-width last button, hidden layers, a normal text field...).
- **Blind labels** of ${Object.values(labels.types).reduce((s, v) => s + v.before.T + v.before.F + v.before.U, 0)} findings (${Object.values(labels.types).reduce((s, v) => s + v.before.U, 0)} unclear, left out) (generated screens + ${real ? real.projects : 18} local projects), crops shuffled so the arm was hidden:

| Type | real | false (as labeled) | precision then | false left with final detector | precision now |
|---|---|---|---|---|---|
${lab.join('\n')}
| **all** | ${tot.bT} | ${tot.bF} | ${Math.round((100 * tot.bT) / (tot.bT + tot.bF))}% | ${tot.aF} | **${Math.round((100 * tot.aT) / (tot.aT + tot.aF))}%** |

  The final detector still flags all ${tot.aT} real ones. "Precision now" is in-sample: the false-alarm fixes were made looking at these labels.
- **Misses:** on 12 screens the detector called clean (6 per arm, shuffled), 3 had a visible defect it did not flag (2 without the plugin, 1 with it): a text field squeezed by buttons (now detected as \`squeezed-input\`) and a menu button dropped below the logo (not detected). The detector is a floor, not a full inspection.

## 2. Building screens: plugin vs. no plugin

Defects per screen (lower is better), screens with no defect, per-prompt wins/ties/losses for the plugin, mean cost and time per run.
*Prevention* = the agent can only read/write files. *Full* = it can also run Node + Playwright (both arms get the same note that Playwright is available).

| Round | no plugin | plugin | clean (no plugin) | clean (plugin) | W / T / L | cost, time (no plugin) | cost, time (plugin) | skill fired |
|---|---|---|---|---|---|---|---|---|
${row('Round 1, 6 prompts, v0.1 rules (tuning set)', 'runs/creation-measure.jsonl', 'creation', 'base', 'plugin-v1')}
${row('Round 1, same prompts, v0.2 rules (tuned on them)', 'runs/creation-measure.jsonl', 'creation', 'base', 'plugin-v2')}
${row('Round 1 held-out, 3 new prompts, v0.2', 'runs/holdout-measure.jsonl', 'holdout', 'base', 'plugin')}
${row('Round 3 dev, 10 prompts, v0.3, prevention', 'runs/r3-prev-measure.jsonl', 'r3-prev', 'base', 'plugin')}
${row('Round 3 dev, 10 prompts, v0.3, full', 'runs/r3-full-measure.jsonl', 'r3-full', 'base', 'plugin')}
${row('Round 3 dev, v0.4 (1 run per prompt) vs. same no-plugin runs', 'runs/r3-prev-measure.jsonl', 'r3-prev', 'base', 'plugin', { measure: 'runs/r3-prev-v04-measure.jsonl', dir: 'r3-prev-v04' })}
${row('Round 3 held-out (x), 6 prompts, v0.4, prevention', 'runs/r3x-prev-measure.jsonl', 'r3x-prev', 'base', 'plugin')}
${row('Round 3 held-out (x), 6 prompts, v0.4, full', 'runs/r3x-full-measure.jsonl', 'r3x-full', 'base', 'plugin')}
${row('Round 5 held-out (y), 6 prompts, v0.5, prevention', 'runs/r5y-prev-measure.jsonl', 'r5y-prev', 'base', 'plugin')}
${row('Round 5 held-out (y), 6 prompts, v0.5, full', 'runs/r5y-full-measure.jsonl', 'r5y-full', 'base', 'plugin')}
${row('**Round 7 held-out (z), 6 new prompts, v0.6.1, prevention**', 'runs/r7z-prev-measure.jsonl', 'r7z-prev', 'base', 'plugin')}
${row('**Round 7 held-out (z), 6 new prompts, v0.6.1, full**', 'runs/r7z-full-measure.jsonl', 'r7z-full', 'base', 'plugin')}

Held-out rows were not looked at until the skill version was final. After the x round, its results drove the two v0.5 changes: the detector now skips inputs with \`maxlength\` up to 4 (the 6 one-digit code fields of one x prompt were all flagged, in both arms), and the description was widened because the skill never loaded for one x prompt (a bottom nav bar). The x rows above are re-scored with the v0.5 detector, so treat them as dev data now; the y prompts were written before those changes. One more detector fix came from the y round: a counter badge ("3") inside an icon button made the button look labeled, so its icon was compared with the badge's font (flagged in both arms). The y prompts also turned out easy: without the plugin the agent already built almost clean screens, so that round shows little difference. The z prompts were written to be harder (long button labels, crowded toolbars, button rows next to a field), and still the no-plugin arm built 30/30 clean screens; spot checks at 320 px confirmed it (rows stacked correctly). With this model, the gain shows on the earlier rounds, not on the last two. The z round also produced one more detector fix: a wrapper with \`display: contents\` has no box, but the CSS still lists its border, so the buttons inside were reported as sticking out of it (one plugin screen, all icon buttons of a toolbar). With v0.5 the skill loaded in ${x01.fired}/${x01.n} runs of that nav-bar prompt (it was 0/3 with v0.4). In *full* mode the plugin arm runs this same detector while working, so it is partly optimizing the metric; the blind labels and the miss check above are the guard against that.

## 3. Small edits to an existing screen

A finished screen and a one-line request (rename a button, change a placeholder, a filter label, an \`aria-label\`, the primary colour), 5 requests x 2 runs, Playwright available to every arm. v0.6 added "match the effort to the change": small edits get the writing rules only, no rendered audit. "Edit done" checks that the requested change is in the file.

| Arm | runs | cost | time | turns | opened a browser | edit done | defects after |
|---|---|---|---|---|---|---|---|
${smallRow('no plugin', small('r7-small', 'base', 'runs/r7-small-measure.jsonl'))}
${smallRow('v0.5', small('r7-small-v05', 'plugin', 'runs/r7-small-v05-measure.jsonl'))}
${smallRow('**v0.6.1**', small('r7-small', 'plugin', 'runs/r7-small-measure.jsonl'))}

## 4. Polishing an existing screen

A screen with ${fixIn ? fixIn.defects : '?'} defects (blind version, no hints in ids or comments), "polish the small UI details", 3 runs per arm, both arms with Playwright:
defects left ${JSON.stringify(fixArm('base'))} without the plugin vs. ${JSON.stringify(fixArm('plugin'))} with it. **No measurable difference.**

## 5. Not firing where it should not

With the plugin loaded, non-UI tasks (Python script, SQL schema, README, JSON config, bash script; v0.5 adds a Node CLI script and a CI workflow) x 2 runs: **the skill fired ${nonui.fired}/${nonui.n} times with v0.4, ${nonui5.fired}/${nonui5.n} with v0.5 and ${nonui7.fired}/${nonui7.n} with v0.6.1.**

## 6. Real projects (read-only)

${real ? `${real.projects} local projects, ${real.pages} static pages audited at 320/375/768/1280 px without changing any file. ${real.redirected} pages (${Math.round((100 * real.redirected) / real.pages)}%) redirected to a login screen, so the intended screen was not audited (\`scanned\` reports this). ${real.withFindings} pages had findings, ${real.findings} in total: ${Object.entries(real.types).map(([t, n]) => `${t} ${n}`).join(', ')}. Project names are withheld. Audited with the v0.4 detector; later versions only add three false-alarm skips (\`maxlength\`, counter badges, \`display: contents\`).` : 'Not included.'}

## Limits

- One model, small samples (6–30 screens per arm per round). Read the W/T/L column, not only the means.
- The metric is the plugin's own detector, so it only counts what that detector can see (see Misses).
- Generated screens are single static HTML files; real apps add state, data and frameworks.
`;
fs.writeFileSync(R('RESULTS.md'), md);
console.log(md);
