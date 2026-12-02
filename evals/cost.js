// Custo, duração, turnos e disparo da skill por braço. Uso: node cost.js runs/<pasta> [...]
const fs = require('fs'), path = require('path');
for (const dir of process.argv.slice(2)) {
  for (const arm of fs.readdirSync(dir).filter((a) => fs.statSync(path.join(dir, a)).isDirectory())) {
    const s = { n: 0, cost: 0, ms: 0, turns: 0, fired: 0, failed: 0 };
    for (const run of fs.readdirSync(path.join(dir, arm))) {
      const f = path.join(dir, arm, run, 'log.jsonl');
      if (!fs.existsSync(f)) continue;
      const lines = fs.readFileSync(f, 'utf8').split('\n');
      const res = lines.map((l) => { try { return JSON.parse(l); } catch { return null; } }).find((j) => j && j.type === 'result');
      if (!res || res.is_error) { s.failed++; continue; } // erro de API/limite: fora da média
      s.n++; s.cost += res.total_cost_usd || 0; s.ms += res.duration_ms || 0; s.turns += res.num_turns || 0;
      if (lines.some((l) => l.includes('"name":"Skill"') && l.includes('ui-minor-fixes'))) s.fired++;
    }
    if (!s.n) continue;
    console.log(`${dir.padEnd(16)} ${arm.padEnd(9)} runs ${s.n} | custo médio $${(s.cost / s.n).toFixed(3)} | tempo médio ${(s.ms / s.n / 1000).toFixed(0)}s | turnos ${(s.turns / s.n).toFixed(1)} | skill disparou ${s.fired}/${s.n}${s.failed ? ' | sem resultado ' + s.failed : ''}`);
  }
}
