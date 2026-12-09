// Mede páginas HTML com o audit.js do plugin, em vários viewports.
// Uso: node measure.js arquivo.html [outro.html ...]   -> imprime JSON (uma linha por arquivo)
// Métrica: "defeitos distintos" = pares (tipo, elemento) únicos entre todos os viewports.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const AUDIT = fs.readFileSync(process.env.AUDIT_JS || // AUDIT_JS: testar uma versão candidata do script
  path.join(__dirname, '..', 'plugins', 'ui-minor-fixes', 'skills', 'ui-minor-fixes', 'scripts', 'audit.js'), 'utf8');
const VIEWPORTS = [320, 375, 768, 1024, 1152, 1280];

async function measure(browser, file) {
  const distinct = new Map(); // "tipo|elemento" -> viewports onde apareceu
  let buttons = 0;
  for (const w of VIEWPORTS) {
    const page = await browser.newPage({ viewport: { width: w, height: 900 } });
    await page.goto('file:///' + path.resolve(file).replace(/\\/g, '/'));
    await page.waitForTimeout(150);
    const { scanned, findings } = await page.evaluate(AUDIT);
    if (w === 1280) buttons = scanned.buttons;
    for (const f of findings) {
      const key = f.type + '|' + (f.el || f.parent);
      if (!distinct.has(key)) distinct.set(key, []);
      distinct.get(key).push(w);
    }
    await page.close();
  }
  const byType = {};
  for (const k of distinct.keys()) { const t = k.split('|')[0]; byType[t] = (byType[t] || 0) + 1; }
  return { file, buttons, defects: distinct.size, byType, items: [...distinct.keys()], where: Object.fromEntries(distinct) };
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined }) // CHROME_PATH: usa um Chromium já instalado;
  for (const f of process.argv.slice(2)) {
    try { console.log(JSON.stringify(await measure(browser, f))); }
    catch (e) { console.log(JSON.stringify({ file: f, error: String(e.message || e).split('\n')[0] })); }
  }
  await browser.close();
})();
