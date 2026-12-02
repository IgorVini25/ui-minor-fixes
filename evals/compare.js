// Compara braços de uma rodada medida. Uso: node compare.js runs/<rodada>-measure.jsonl [--json]
// Espera caminhos runs/<rodada>/<braço>/<prompt>-<rep>/index.html (saída do measure.js).
const fs = require('fs');
const [file, flag] = process.argv.slice(2);
const rows = fs.readFileSync(file, 'utf8').trim().split('\n').map(JSON.parse);
const arms = {}, byPrompt = {};
for (const r of rows) {
  const m = r.file.split(String.fromCharCode(92)).join('/').match(/runs\/[^/]+\/([\w-]+)\/(\w+)-(\d+)\//);
  if (!m || r.error) continue;
  const [, arm, p] = m;
  (arms[arm] = arms[arm] || []).push(r);
  ((byPrompt[p] = byPrompt[p] || {})[arm] = byPrompt[p][arm] || []).push(r.defects);
}
const out = { arms: {}, prompts: {} };
for (const [arm, a] of Object.entries(arms)) {
  const types = {};
  a.forEach((x) => Object.entries(x.byType).forEach(([t, n]) => (types[t] = (types[t] || 0) + n)));
  out.arms[arm] = { screens: a.length, perScreen: +(a.reduce((s, x) => s + x.defects, 0) / a.length).toFixed(2),
    clean: a.filter((x) => x.defects === 0).length, types };
}
const names = Object.keys(arms);
if (names.length === 2) {
  const [b, p] = names.includes('base') ? ['base', names.find((n) => n !== 'base')] : names;
  const wtl = { better: 0, tie: 0, worse: 0 };
  for (const [pr, v] of Object.entries(byPrompt)) {
    const mb = (v[b] || []).reduce((s, x) => s + x, 0) / (v[b] || [1]).length, mp = (v[p] || []).reduce((s, x) => s + x, 0) / (v[p] || [1]).length;
    out.prompts[pr] = { [b]: +mb.toFixed(2), [p]: +mp.toFixed(2) };
    wtl[mp < mb ? 'better' : mp > mb ? 'worse' : 'tie']++;
  }
  out.pluginVsBase = wtl;
}
if (flag === '--json') console.log(JSON.stringify(out));
else {
  for (const [arm, s] of Object.entries(out.arms))
    console.log(arm.padEnd(10), 'telas', s.screens, '| defeitos/tela', s.perScreen.toFixed(2), '| sem defeito', s.clean + '/' + s.screens, JSON.stringify(s.types));
  if (out.pluginVsBase) console.log('por prompt (plugin vs sem plugin): melhor', out.pluginVsBase.better, '| empate', out.pluginVsBase.tie, '| pior', out.pluginVsBase.worse);
}
