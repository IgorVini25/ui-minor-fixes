// UI minor fixes: flags candidate defects in the rendered page.
// Usage (Playwright): const findings = await page.evaluate(fs.readFileSync('scripts/audit.js', 'utf8'));
// It returns a list of findings. It flags candidates; it does not prove a defect.
(() => {
  const out = [];
  const sel = (el) => {
    if (el.id) return '#' + el.id;
    const cls = [...el.classList].slice(0, 2).join('.');
    return el.tagName.toLowerCase() + (cls ? '.' + cls : '') +
      ':' + (el.textContent || '').trim().slice(0, 24);
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
  };
  const buttons = [...document.querySelectorAll(
    'button, a[class*=btn], a[class*=button], [role=button], input[type=button], input[type=submit]'
  )].filter(visible);

  for (const el of buttons) {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const fs = parseFloat(cs.fontSize);
    const lh = parseFloat(cs.lineHeight) || fs * 1.2;

    // 1. wrapping / clipping
    const textH = (() => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return range.getBoundingClientRect().height;
    })();
    const lines = Math.round(textH / lh);
    if (lines > 1 && (el.textContent || '').trim().length < 28)
      out.push({ type: 'wrap', el: sel(el), lines, w: Math.round(r.width) });
    if (el.scrollWidth > el.clientWidth + 1)
      out.push({ type: 'overflow-x', el: sel(el), scrollW: el.scrollWidth, clientW: el.clientWidth });

    // 2. centering (content vs. element)
    const kids = [...el.childNodes].filter(n =>
      (n.nodeType === 1 && visible(n)) || (n.nodeType === 3 && n.textContent.trim()));
    if (kids.length) {
      let l = Infinity, rr = -Infinity;
      for (const n of kids) {
        let b;
        if (n.nodeType === 3) {
          const rg = document.createRange(); rg.selectNodeContents(n); b = rg.getBoundingClientRect();
        } else b = n.getBoundingClientRect();
        l = Math.min(l, b.left); rr = Math.max(rr, b.right);
      }
      const off = (l + rr) / 2 - (r.left + r.right) / 2;
      if (Math.abs(off) > 2 && cs.textAlign !== 'left' && cs.justifyContent !== 'flex-start' && cs.justifyContent !== 'space-between')
        out.push({ type: 'off-center', el: sel(el), offsetPx: +off.toFixed(1) });
    }

    // 3. icon size vs. font size
    for (const ic of el.querySelectorAll('svg, img, i, [class*=icon]')) {
      if (!visible(ic)) continue;
      const h = ic.getBoundingClientRect().height;
      if (h < 14 || h < fs * 0.8 || h > fs * 1.8)
        out.push({ type: 'icon-size', el: sel(el), iconPx: Math.round(h), fontPx: fs });
    }

    // 4. thin pseudo-elements / children poking out of the border box
    for (const p of ['::before', '::after']) {
      const ps = getComputedStyle(el, p);
      if (ps.content !== 'none' && ps.position === 'absolute') {
        const w = parseFloat(ps.width), h = parseFloat(ps.height);
        if ((w && w <= 3) || (h && h <= 3))
          out.push({ type: 'hairline-pseudo', el: sel(el), pseudo: p, w, h });
      }
    }
    for (const c of el.children) {
      const cb = c.getBoundingClientRect();
      if (visible(c) && (cb.left < r.left - 1 || cb.right > r.right + 1 || cb.top < r.top - 1 || cb.bottom > r.bottom + 1))
        out.push({ type: 'child-outside', el: sel(el), child: sel(c) });
    }
  }

  // 5. siblings in the same row
  const byParent = new Map();
  for (const el of buttons) {
    const p = el.parentElement;
    if (!byParent.has(p)) byParent.set(p, []);
    byParent.get(p).push(el);
  }
  for (const [p, els] of byParent) {
    if (els.length < 2) continue;
    const rects = els.map(e => e.getBoundingClientRect());
    const rows = [];
    rects.forEach((r, i) => {
      const row = rows.find(x => Math.abs(x.top - r.top) < 4);
      row ? row.items.push(i) : rows.push({ top: r.top, items: [i] });
    });
    for (const row of rows) {
      if (row.items.length < 2) continue;
      const hs = row.items.map(i => rects[i].height);
      if (Math.max(...hs) - Math.min(...hs) > 2)
        out.push({ type: 'sibling-height', parent: sel(p), heights: hs.map(Math.round) });
    }
    // órfão = a 2ª linha tem 1 botão E a 1ª linha tem 2+ (dois botões empilhados de propósito não contam)
    if (rows.length === 2 && rows[0].items.length >= 2 && rows[1].items.length === 1)
      out.push({ type: 'orphan-item', parent: sel(p), item: sel(els[rows[1].items[0]]) });
  }
  return out;
})()
