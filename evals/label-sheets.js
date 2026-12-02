// Monta folhas de recortes para rotular achados às cegas (o braço não aparece na folha).
// Uso: node label-sheets.js <itens.jsonl> <pasta-saida> [por-folha=8]
// Cada linha de itens.jsonl: { id, width, key: "tipo|seletor-do-audit", file: "caminho.html" }
//   ou, para páginas que precisam de servidor: { id, width, key, root: "pasta-projeto", rel: "arquivo relativo" }
// Saída: sheet-NN.png + index.json (folha/posição -> id). Nada é gravado fora da pasta de saída.
const fs = require('fs'), path = require('path'), http = require('http');
const { chromium } = require('playwright');
const AUDIT = fs.readFileSync(process.env.AUDIT_JS || // AUDIT_JS: testar uma versão candidata do script
  path.join(__dirname, '..', 'plugins', 'ui-minor-fixes', 'skills', 'ui-minor-fixes', 'scripts', 'audit.js'), 'utf8');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.json': 'application/json' };

const servers = new Map(); // raiz -> porta (servidor somente leitura, igual ao audit-projects.js)
async function urlFor(it) {
  if (it.file) return 'file:///' + path.resolve(it.file).split(path.sep).join('/');
  const root = path.resolve(it.root);
  const bases = [root, path.join(root, 'public'), path.join(root, 'frontend'), path.join(root, 'src')].filter(fs.existsSync);
  if (!servers.has(root)) {
    const srv = http.createServer((req, res) => {
      const r = decodeURIComponent(req.url.split('?')[0]);
      for (const b of bases) { const p = path.join(b, r); if (p.startsWith(b) && fs.existsSync(p) && fs.statSync(p).isFile()) {
        res.writeHead(200, { 'Content-Type': MIME[path.extname(p).toLowerCase()] || 'application/octet-stream' }); return fs.createReadStream(p).pipe(res); } }
      res.writeHead(404); res.end();
    });
    await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
    servers.set(root, srv);
  }
  const file = path.join(root, it.rel);
  const base = bases.find((b) => file.startsWith(b + path.sep)) || root;
  return `http://127.0.0.1:${servers.get(root).address().port}/` + path.relative(base, file).split(path.sep).map(encodeURIComponent).join('/');
}

(async () => {
  const [inFile, outDir, perArg] = process.argv.slice(2);
  const per = +(perArg || 8);
  fs.mkdirSync(outDir, { recursive: true });
  const items = fs.readFileSync(inFile, 'utf8').trim().split('\n').map(JSON.parse);
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const crops = [];
  for (const it of items) {
    const page = await browser.newPage({ viewport: { width: it.width, height: 900 } });
    let img = null, note = '';
    try {
      await page.goto(await urlFor(it), { waitUntil: 'load', timeout: 12000 }).catch(() => {});
      await page.waitForTimeout(500);
      await page.evaluate(AUDIT); // mesmo estado de página que a auditoria viu
      const key = it.key.slice(it.key.indexOf('|') + 1);
      const box = await page.evaluate((k) => {
        const sel = (el) => { if (el.id) return '#' + el.id; const cls = [...el.classList].slice(0, 2).join('.');
          return el.tagName.toLowerCase() + (cls ? '.' + cls : '') + ':' + (el.textContent || '').trim().slice(0, 24); };
        const el = [...document.querySelectorAll('body *')].find((e) => sel(e) === k);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const o = document.createElement('div');
        Object.assign(o.style, { position: 'absolute', left: r.left + scrollX - 3 + 'px', top: r.top + scrollY - 3 + 'px', width: r.width + 6 + 'px',
          height: r.height + 6 + 'px', outline: '3px solid #e5004c', zIndex: 2147483647, pointerEvents: 'none' });
        document.body.appendChild(o);
        return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height };
      }, key);
      if (!box) note = 'elemento não encontrado';
      else {
        const y = Math.max(0, box.y - 70), h = Math.min(240, box.h + 140);
        img = (await page.screenshot({ fullPage: true, clip: { x: 0, y, width: it.width, height: h } })).toString('base64');
      }
    } catch (e) { note = String(e.message || e).split('\n')[0].slice(0, 80); }
    await page.close();
    crops.push({ id: it.id, label: it.key.split('|')[0] + ' @' + it.width, img, note });
  }
  const index = [];
  for (let s = 0; s * per < crops.length; s++) {
    const part = crops.slice(s * per, (s + 1) * per);
    const html = `<body style="margin:0;font:13px system-ui;background:#fff;display:grid;grid-template-columns:repeat(4,340px);gap:8px;padding:8px">` +
      part.map((c, i) => `<div style="border:1px solid #999"><div style="background:#222;color:#fff;padding:3px 6px">#${s * per + i + 1} · ${c.label}</div>` +
        (c.img ? `<img style="display:block;max-width:340px" src="data:image/png;base64,${c.img}">` : `<div style="padding:20px">${c.note}</div>`) + '</div>').join('') + '</body>';
    const page = await browser.newPage({ viewport: { width: 1400, height: 600 } });
    await page.setContent(html);
    await page.screenshot({ path: path.join(outDir, `sheet-${String(s + 1).padStart(2, '0')}.png`), fullPage: true });
    await page.close();
    part.forEach((c, i) => index.push({ n: s * per + i + 1, id: c.id, label: c.label, note: c.note }));
  }
  fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify(index, null, 1));
  await browser.close();
  for (const srv of servers.values()) srv.close();
  console.log('itens', crops.length, '| folhas', Math.ceil(crops.length / per));
})();
