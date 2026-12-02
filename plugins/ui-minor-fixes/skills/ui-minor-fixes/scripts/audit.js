// UI minor fixes: flags candidate defects in the rendered page.
// Usage (Playwright): const { scanned, findings } = await page.evaluate(fs.readFileSync('scripts/audit.js', 'utf8'));
// `scanned` says what was looked at (check it is the intended screen: an empty list on a login page or a
// 0-button page is not "all clear"). `findings` are candidates; they are not proof of a defect.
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
  const vw = document.documentElement.clientWidth;

  // nearest ancestor that clips or draws a card (border / shadow); a scrollable ancestor means "skip"
  const boxOf = (el) => {
    for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (/auto|scroll/.test(s.overflowX)) return { scroll: true };
      if (/hidden|clip/.test(s.overflowX) || parseFloat(s.borderLeftWidth) + parseFloat(s.borderRightWidth) > 0 || s.boxShadow !== 'none')
        return { box: p };
    }
    return {};
  };

  for (const el of buttons) {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const fs = parseFloat(cs.fontSize);
    const lh = parseFloat(cs.lineHeight) || fs * 1.2;

    // 1. wrapping / clipping
    // height of the text only (an <img>/<svg> inside the button is not a text line)
    const textH = (() => {
      let top = Infinity, bottom = -Infinity;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (!n.textContent.trim()) continue;
        const rg = document.createRange(); rg.selectNodeContents(n);
        const b = rg.getBoundingClientRect();
        top = Math.min(top, b.top); bottom = Math.max(bottom, b.bottom);
      }
      return bottom > top ? bottom - top : 0;
    })();
    const lines = Math.round(textH / lh);
    if (lines > 1 && (el.textContent || '').trim().length < 28)
      out.push({ type: 'wrap', el: sel(el), lines, w: Math.round(r.width) });
    // text cut with an ellipsis is deliberate (truncate); anything else that spills is a candidate
    if (el.scrollWidth > el.clientWidth + 1 && !(/hidden|clip/.test(cs.overflowX) && cs.textOverflow === 'ellipsis'))
      out.push({ type: 'overflow-x', el: sel(el), scrollW: el.scrollWidth, clientW: el.clientWidth });

    // 2. centering (content vs. element)
    const kids = [...el.childNodes].filter(n =>
      (n.nodeType === 1 && visible(n)) || (n.nodeType === 3 && n.textContent.trim()));
    // (skipped when the label spills: a truncated label is not "off-center")
    if (kids.length && el.scrollWidth <= el.clientWidth + 1) {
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

    // 3. icon size vs. font size (ratio only; photos inside the button are content, not icons)
    for (const ic of el.querySelectorAll('svg, img, i, [class*=icon]')) {
      if (!visible(ic)) continue;
      const ib = ic.getBoundingClientRect();
      if (ib.height > fs * 4 || ib.width > fs * 4) continue;
      if (ib.height < fs * 0.8 || ib.height > fs * 1.8)
        out.push({ type: 'icon-size', el: sel(el), iconPx: Math.round(ib.height), fontPx: fs });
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

    // 5. the button itself sticks out of its card / clipping parent, or off the screen
    const { box } = boxOf(el);
    const scrolls = boxOf(el).scroll;
    if (box) {
      const b = box.getBoundingClientRect();
      const px = Math.max(r.right - b.right, b.left - r.left);
      if (px > 1) out.push({ type: 'outside-container', el: sel(el), container: sel(box), px: Math.round(px) });
    } else if (!scrolls) {
      const visibleBit = r.right > 0 && r.left < vw;
      if (visibleBit && (r.right > vw + 1 || r.left < -1))
        out.push({ type: 'outside-viewport', el: sel(el), px: Math.round(Math.max(r.right - vw, -r.left)) });
    }
  }

  // 6. text clipped without an ellipsis (any element, not only buttons)
  for (const e of document.querySelectorAll('body *')) {
    if (buttons.includes(e) || !visible(e)) continue;
    const eb = e.getBoundingClientRect();
    if (eb.width <= 2 || eb.height <= 2) continue; // visually-hidden (sr-only) labels are not defects
    const s = getComputedStyle(e);
    if (!/hidden|clip/.test(s.overflowX) || s.textOverflow === 'ellipsis') continue;
    if (e.scrollWidth > e.clientWidth + 1 && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()))
      out.push({ type: 'clipped-text', el: sel(e), scrollW: e.scrollWidth, clientW: e.clientWidth });
  }

  // 7. positioned elements (absolute / fixed) that overlap each other
  const positioned = [...document.querySelectorAll('body *')].filter(e => {
    const s = getComputedStyle(e);
    return /absolute|fixed/.test(s.position) && s.opacity !== '0' && visible(e) &&
      ((e.textContent || '').trim() || buttons.includes(e));
  }).slice(0, 150);
  for (let i = 0; i < positioned.length; i++) {
    for (let j = i + 1; j < positioned.length; j++) {
      const a = positioned[i], b = positioned[j];
      if (a.contains(b) || b.contains(a)) continue;
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      const ow = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
      const oh = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      if (ow > 4 && oh > 4)
        out.push({ type: 'overlap', el: sel(a), other: sel(b), px: [Math.round(ow), Math.round(oh)] });
    }
  }

  // 8. siblings in the same row
  const byParent = new Map();
  for (const el of buttons) {
    const p = el.parentElement;
    if (!byParent.has(p)) byParent.set(p, []);
    byParent.get(p).push(el);
  }
  for (const [p, els] of byParent) {
    if (els.length < 2) continue;
    const rects = els.map(e => e.getBoundingClientRect());

    // same height in a row (rows = same top)
    const tops = [];
    rects.forEach((r, i) => {
      const row = tops.find(x => Math.abs(x.top - r.top) < 4);
      row ? row.items.push(i) : tops.push({ top: r.top, items: [i] });
    });
    for (const row of tops) {
      if (row.items.length < 2) continue;
      const hs = row.items.map(i => rects[i].height);
      if (Math.max(...hs) - Math.min(...hs) > 2)
        out.push({ type: 'sibling-height', parent: sel(p), heights: hs.map(Math.round) });
    }

    // lone item on a second row (rows = vertical overlap, so items-center with different heights is one row;
    // grids are skipped because a 2-column grid with 3 items is expected)
    if (/grid/.test(getComputedStyle(p).display)) continue;
    const rows = [];
    rects.forEach((r, i) => {
      const c = (r.top + r.bottom) / 2;
      const row = rows.find(x => c >= x.top && c <= x.bottom);
      if (row) { row.items.push(i); row.top = Math.min(row.top, r.top); row.bottom = Math.max(row.bottom, r.bottom); }
      else rows.push({ top: r.top, bottom: r.bottom, items: [i] });
    });
    // orphan = 2nd row has 1 item AND 1st row has 2+ (two buttons stacked on purpose do not count)
    if (rows.length === 2 && rows[0].items.length >= 2 && rows[1].items.length === 1)
      out.push({ type: 'orphan-item', parent: sel(p), item: sel(els[rows[1].items[0]]) });
  }

  return {
    scanned: { buttons: buttons.length, title: document.title, url: location.href, width: vw },
    findings: out,
  };
})()
