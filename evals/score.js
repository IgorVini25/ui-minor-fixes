// Resume os testes. Uso: node score.js   (lê runs/creation-measure.jsonl e runs/fix-measure.jsonl, gerados por measure.js)
const fs = require('fs');
const read = (f) => fs.readFileSync(f, 'utf8').trim().split('\n').map(JSON.parse);
const norm = (p) => p.split(String.fromCharCode(92)).join('/');

// ---- Teste A: o audit.js acha os 8 defeitos plantados?
const A = read('runs/fix-measure.jsonl').find((r) => norm(r.file).endsWith('fixtures/defects.html'));
const seeded = { '#d-wrap': 'wrap', '#d-overflow': 'overflow-x', '#d-offcenter': 'off-center', '#d-icon': 'icon-size',
  '#d-hairline': 'hairline-pseudo', '#d-child': 'child-outside', '#d-sibling': 'sibling-height', '#d-orphan': 'orphan-item',
  '#d-outside': 'outside-container', '#d-offscreen': 'outside-viewport', '#d-clipped': 'clipped-text', '#d-ov-a': 'overlap' };
const hit = Object.entries(seeded).filter(([id, t]) => A.items.some((i) => i === t + '|' + id)).length;
const fp = A.items.filter((i) => i.includes('|#c-'));
console.log(`A) audit.js: ${hit}/${Object.keys(seeded).length} defeitos plantados detectados; controles sinalizados: ${fp.length}`);

// ---- Teste B: criação de telas (6 prompts x 3 repetições por braço)
const arms = {};
for (const r of read('runs/creation-measure.jsonl')) {
  const m = norm(r.file).match(/creation\/([\w-]+)\/(b\d)-(\d)/);
  if (m && !r.error) (arms[m[1]] = arms[m[1]] || []).push({ p: m[2], ...r });
}
const show = (label, filt) => {
  console.log('\nB) ' + label);
  for (const [name, list] of Object.entries(arms)) {
    const a = list.filter(filt);
    const tot = a.reduce((s, x) => s + x.defects, 0);
    const ty = {}; a.forEach((x) => Object.entries(x.byType).forEach(([t, n]) => (ty[t] = (ty[t] || 0) + n)));
    console.log(name.padEnd(10), 'telas', a.length, '| defeitos/tela', (tot / a.length).toFixed(2),
      '| sem defeito', a.filter((x) => x.defects === 0).length + '/' + a.length, '|', JSON.stringify(ty));
  }
};
show('todas as telas', () => true);
show('sem o prompt b5 (bolinha de contagem intencional e sinalizada)', (x) => x.p !== 'b5');

// ---- Teste C: correção de uma tela com defeitos (versão cega)
console.log('\nC) correção (entrada cega, 3 repetições por braço)');
const C = {};
for (const r of read('runs/fix-measure.jsonl')) {
  const p = norm(r.file);
  if (p.endsWith('fixtures/blind.html')) console.log('entrada'.padEnd(10), 'defeitos', r.defects);
  const m = p.match(/runs\/fix\/(\w+)-(\d)\//);
  if (m && !r.error) (C[m[1]] = C[m[1]] || []).push(r.defects);
}
for (const [k, v] of Object.entries(C)) console.log(k.padEnd(10), 'defeitos restantes por rodada', JSON.stringify(v), '| média', (v.reduce((a, b) => a + b, 0) / v.length).toFixed(2));
