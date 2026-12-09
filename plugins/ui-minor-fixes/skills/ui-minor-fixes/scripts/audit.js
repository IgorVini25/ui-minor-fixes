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
    if (!(r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none')) return false;
    // inside a visually-hidden (sr-only) ancestor: 1px box with overflow hidden/clip, e.g. a table header on mobile cards
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const pr = p.getBoundingClientRect();
      const ps = getComputedStyle(p);
      if (ps.opacity === '0') return false; // closed modal / faded-out layer
      if ((pr.width <= 2 || pr.height <= 2) && /hidden|clip/.test(ps.overflow)) return false;
    }
    return true;
  };
  // links styled as buttons (utility CSS such as Tailwind has no "btn" class): a fill or border, side padding, button-sized
  const looksLikeButton = (a) => {
    const s = getComputedStyle(a), r = a.getBoundingClientRect();
    const painted = s.backgroundColor !== 'rgba(0, 0, 0, 0)' || parseFloat(s.borderTopWidth) > 0;
    return painted && parseFloat(s.paddingLeft) >= 8 && r.height <= 64 && (a.textContent || '').trim().length <= 40;
  };
  const buttons = [...new Set([
    ...document.querySelectorAll('button, a[class*=btn], a[class*=button], [role=button], input[type=button], input[type=submit]'),
    ...[...document.querySelectorAll('a[href]')].filter(looksLikeButton),
  ])].filter(visible);
  const vw = document.documentElement.clientWidth;
  // a counter badge or status dot pinned to a corner sticks out on purpose
  const isBadge = (c) => {
    const s = getComputedStyle(c), b = c.getBoundingClientRect();
    return /absolute|fixed/.test(s.position) && b.height <= 24 && b.width <= 48 && (c.textContent || '').trim().length <= 3;
  };

  // nearest ancestor that clips or draws a card (border / shadow); a scrollable ancestor means "skip"
  const boxOf = (el) => {
    for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.display === 'contents') continue; // no box of its own, even if the CSS still lists a border
      if (/auto|scroll/.test(s.overflowX)) return { scroll: true };
      if (/hidden|clip/.test(s.overflowX) || parseFloat(s.borderLeftWidth) + parseFloat(s.borderRightWidth) > 0 || s.boxShadow !== 'none')
        return { box: p };
      if (s.position === 'fixed') return {}; // fixed layers (drawers, modals) are not inside the cards above them
    }
    return {};
  };

  for (const el of buttons) {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const fs = parseFloat(cs.fontSize);
    const lh = parseFloat(cs.lineHeight) || fs * 1.2;

    // 1. wrapping / clipping
    // lines = most line boxes in any single piece of text (several columns/spans side by side are not a wrap;
    // an <img>/<svg> inside the button is not a text line)
    const lines = (() => {
      let max = 0;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (!n.textContent.trim()) continue;
        const rg = document.createRange(); rg.selectNodeContents(n);
        const tops = [];
        for (const q of rg.getClientRects()) if (q.width > 0 && !tops.some(t => Math.abs(t - q.top) < lh / 2)) tops.push(q.top);
        max = Math.max(max, tops.length);
      }
      return max;
    })();
    if (lines > 1 && (el.textContent || '').trim().length < 28)
      out.push({ type: 'wrap', el: sel(el), lines, w: Math.round(r.width) });
    // text cut with an ellipsis is deliberate (truncate); anything else that spills is a candidate
    const badges = [...el.children].filter(isBadge);
    const spills = badges.length
      ? [...el.children].some(c => !isBadge(c) && visible(c) && c.getBoundingClientRect().right > r.right + 1) ||
        (() => { // text outside the badges that passes the button edge
          const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          for (let n = w.nextNode(); n; n = w.nextNode()) {
            if (!n.textContent.trim() || badges.some(bd => bd.contains(n))) continue;
            const rg = document.createRange(); rg.selectNodeContents(n);
            for (const q of rg.getClientRects()) if (q.width > 0 && (q.right > r.right + 1 || q.left < r.left - 1)) return true;
          }
          return false;
        })()
      : el.scrollWidth > el.clientWidth + 1;
    if (spills && !(/hidden|clip/.test(cs.overflowX) && cs.textOverflow === 'ellipsis'))
      out.push({ type: 'overflow-x', el: sel(el), scrollW: el.scrollWidth, clientW: el.clientWidth });

    // 2. centering (content vs. element)
    const kids = [...el.childNodes].filter(n =>
      (n.nodeType === 1 && visible(n)) || (n.nodeType === 3 && n.textContent.trim()));
    // (skipped when the label spills: a truncated label is not "off-center")
    const kidsNoBadge = kids.filter(n => !(n.nodeType === 1 && isBadge(n)));
    if (kidsNoBadge.length && !spills) {
      let l = Infinity, rr = -Infinity;
      for (const n of kidsNoBadge) {
        let b;
        if (n.nodeType === 3) {
          const rg = document.createRange(); rg.selectNodeContents(n); b = rg.getBoundingClientRect();
        } else b = n.getBoundingClientRect();
        l = Math.min(l, b.left); rr = Math.max(rr, b.right);
      }
      const off = (l + rr) / 2 - (r.left + r.right) / 2;
      if (Math.abs(off) > 2 && !/^(left|start)$/.test(cs.textAlign) && cs.justifyContent !== 'flex-start' && cs.justifyContent !== 'space-between')
        out.push({ type: 'off-center', el: sel(el), offsetPx: +off.toFixed(1) });
    }

    // 3. icon size vs. font size (ratio only; photos inside the button are content, not icons)
    // (icon-only buttons have no label to compare with, so they are skipped)
    const label = badges.reduce((t, b) => t.replace(b.textContent, ''), el.textContent || '').trim(); // a counter badge is not a label
    for (const ic of label ? el.querySelectorAll('svg, img, i, [class*=icon]') : []) {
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
      if (visible(c) && !isBadge(c) && (cb.left < r.left - 1 || cb.right > r.right + 1 || cb.top < r.top - 1 || cb.bottom > r.bottom + 1))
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
    const b = e.getBoundingClientRect(); // a closed off-canvas menu (outside the screen) overlaps nothing
    return /absolute|fixed/.test(s.position) && s.opacity !== '0' && b.right > 0 && b.left < vw && visible(e) &&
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

  // 8. text field squeezed by the buttons next to it (placeholder cut, nowhere to type)
  for (const inp of document.querySelectorAll('input:not([type]), input[type=text], input[type=search], input[type=email], input[type=tel], input[type=url], input[type=password], textarea')) {
    if (!visible(inp)) continue;
    if (inp.maxLength > 0 && inp.maxLength <= 4) continue; // narrow on purpose: code digits, state, CVV
    const w = inp.getBoundingClientRect().width;
    if (w < 100) out.push({ type: 'squeezed-input', el: sel(inp), w: Math.round(w) });
  }

  // 9. siblings in the same row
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
      if (Math.max(...hs) - Math.min(...hs) > 4)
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
    const pcs = getComputedStyle(p);
    const inner = p.clientWidth - parseFloat(pcs.paddingLeft) - parseFloat(pcs.paddingRight);
    const lone = rows.length === 2 ? rects[rows[1].items[0]] : null;
    if (rows.length === 2 && rows[0].items.length >= 2 && rows[1].items.length === 1 && lone.width < inner * 0.9)
      out.push({ type: 'orphan-item', parent: sel(p), item: sel(els[rows[1].items[0]]) });
  }

  return {
    scanned: { buttons: buttons.length, title: document.title, url: location.href, width: vw },
    findings: out,
  };
})()
