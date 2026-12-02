// Audita páginas HTML de projetos existentes, SOMENTE LEITURA (nada é gravado dentro dos projetos).
// Uso: node audit-projects.js <saida.jsonl> <pasta-projeto> [<pasta-projeto> ...]
// Cada projeto é servido por um servidor local temporário (raiz do projeto, com fallback para public/),
// para que caminhos como /css/app.css funcionem. Chamadas de API ficam sem resposta; é esperado.
const fs = require('fs');
const path = require('path');
const http = require('http');
const { chromium } = require('playwright');

const AUDIT = fs.readFileSync(
  path.join(__dirname, '..', 'plugins', 'ui-minor-fixes', 'skills', 'ui-minor-fixes', 'scripts', 'audit.js'), 'utf8');
const VIEWPORTS = [320, 375, 768, 1280];
const SKIP = new Set(['node_modules', '.git', 'dist', 'build', '.next', 'vendor', 'coverage']);
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };

function htmlFiles(root, limit = 40) {
  const out = [];
  (function walk(d) {
    if (out.length >= limit) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) { if (!SKIP.has(e.name)) walk(path.join(d, e.name)); }
      else if (e.name.toLowerCase().endsWith('.html') && out.length < limit) out.push(path.join(d, e.name));
    }
  })(root);
  return out;
}

function serve(root) {
  const bases = [root, path.join(root, 'public'), path.join(root, 'frontend'), path.join(root, 'src')].filter(fs.existsSync);
  const srv = http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split('?')[0]);
    for (const b of bases) {
      const p = path.join(b, rel);
      if (!p.startsWith(b)) continue; // sem path traversal
      if (fs.existsSync(p) && fs.statSync(p).isFile()) {
        res.writeHead(200, { 'Content-Type': MIME[path.extname(p).toLowerCase()] || 'application/octet-stream' });
        return fs.createReadStream(p).pipe(res);
      }
    }
    res.writeHead(404); res.end();
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok({ srv, port: srv.address().port, bases })));
}

(async () => {
  const [outFile, ...projects] = process.argv.slice(2);
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  fs.writeFileSync(outFile, '');
  for (const proj of projects) {
    const root = path.resolve(proj);
    const { srv, port, bases } = await serve(root);
    for (const file of htmlFiles(root)) {
      // URL relativa à primeira base que contém o arquivo
      const base = bases.find((b) => file.startsWith(b + path.sep)) || root;
      const urlPath = '/' + path.relative(base, file).split(path.sep).map(encodeURIComponent).join('/');
      const distinct = new Map();
      let scanned = null, error = null;
      try {
        for (const w of VIEWPORTS) {
          const page = await browser.newPage({ viewport: { width: w, height: 900 } });
          try {
            try { await page.goto(`http://127.0.0.1:${port}${urlPath}`, { waitUntil: 'load', timeout: 12000 }); }
            catch (e) { /* segue com o que carregou */ }
            await page.waitForTimeout(600);
            const res = await page.evaluate(AUDIT);
            if (w === 1280) scanned = res.scanned;
            for (const f of res.findings) {
              const k = f.type + '|' + (f.el || f.parent);
              if (!distinct.has(k)) distinct.set(k, []);
              distinct.get(k).push(w);
            }
          } finally { await page.close(); }
        }
      } catch (e) { error = String(e.message || e).split('\n')[0]; }
      const byType = {};
      for (const k of distinct.keys()) { const t = k.split('|')[0]; byType[t] = (byType[t] || 0) + 1; }
      const redirected = scanned && !scanned.url.endsWith(urlPath) && !decodeURIComponent(scanned.url).endsWith(decodeURIComponent(urlPath));
      fs.appendFileSync(outFile, JSON.stringify({ project: path.basename(root), file: path.relative(root, file), buttons: scanned && scanned.buttons,
        redirected: !!redirected, finalUrl: scanned && scanned.url.replace(/^http:\/\/127\.0\.0\.1:\d+/, ''),
        defects: distinct.size, byType, items: [...distinct.entries()].map(([k, v]) => k + ' @' + v.join(',')), error }) + '\n');
    }
    srv.close();
  }
  await browser.close();
})();
