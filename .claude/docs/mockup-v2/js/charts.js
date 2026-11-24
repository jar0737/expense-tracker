/* Chart pieces, drawn as plain SVG in real pixels and redrawn when the width changes. */
const T = (x, y, s, o = '') => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" ${o}>${s}</text>`;
const Ln = (x1, y1, x2, y2, o) => `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" ${o}/>`;
const poly = (p) => 'M' + p.map(([x, y]) => x.toFixed(1) + ' ' + y.toFixed(1)).join('L');
const svg = (w, h, inner, o = '') => `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" ${o}>${inner}</svg>`;
const colPath = (x, w, y, base, r = 4) => { const k = Math.min(r, w / 2, Math.max(0, base - y)); return `M${x} ${base}V${y + k}Q${x} ${y} ${x + k} ${y}H${x + w - k}Q${x + w} ${y} ${x + w} ${y + k}V${base}Z`; };

/* Monatsverlauf: what is spent, the plan pace, the forecast and its spill over the budget. */
function burnChart(el, month, { onScrub, animate = true }) {
  const isOct = month === 'okt';
  const daily = isOct ? DB.oct : DB.sepVar.map((v, i) => v + (i === 0 ? 1088.98 : 0));
  const days = isOct ? 31 : 30, n = daily.length, MAX = 2400, H = 320;
  const cum = []; daily.reduce((s, v, i) => (cum[i] = s + v), 0);
  const pace = 24.6, start = cum[0];
  const proj = (d) => cum[n - 1] + (d - n) * pace;
  const plan = (d) => 1088.98 + (BUDGET - 1088.98) * (d - 1) / (days - 1);
  const crossDay = n + (BUDGET - cum[n - 1]) / pace;
  const val = (d) => (d <= n ? cum[d - 1] : proj(d));
  let geo, sel = null;
  el.innerHTML = '<div class="plot"><div class="base"></div><div class="ink" style="position:absolute;inset:0"></div><div class="cur" style="position:absolute;inset:0;pointer-events:none"></div><div class="scrub" role="slider" tabindex="0" aria-label="Tag im Monatsverlauf" aria-valuemin="1"></div></div>';
  const sc = $('.scrub', el);
  sc.setAttribute('aria-valuemax', days);
  fit($('.plot', el), (w, first) => {
    const L = 46, R = 14, TOP = 26, B = 30;
    const X = (d) => L + (d - 1) / (days - 1) * (w - L - R), Y = (v) => H - B - v / MAX * (H - TOP - B);
    geo = { X, Y, L, R, w };
    const ink = 'var(--on-field)', al = 'var(--field-alert)';
    let g = '';
    [0, 600, 1200, 1800].forEach((v) => { g += Ln(L, Y(v), w - R, Y(v), `stroke="var(--field-line)"`) + T(L - 10, Y(v) + 5, num0(v), 'text-anchor="end"'); });
    const ticks = w < 460 ? [1, n === 30 ? 15 : n, days] : isOct ? [1, 6, 12, 18, 25, 31] : [1, 8, 15, 22, 30];
    ticks.forEach((d) => { const now = isOct && d === n; g += T(X(d), H - 6, now ? (w < 460 ? 'heute' : '12. heute') : d + (d === 1 || d === days ? (isOct ? '. Okt.' : '. Sep.') : '.'), `text-anchor="${d === 1 ? 'start' : d === days ? 'end' : 'middle'}" ${now ? 'class="b"' : ''}`); });
    g += Ln(L, Y(BUDGET), w - R, Y(BUDGET), `stroke="${ink}" stroke-width="2"`) + T(L, Y(BUDGET) - 9, 'Budget 2.100 €', 'class="b"');
    $('.base', el).innerHTML = svg(w, H, g, 'aria-hidden="true"');

    const pts = cum.map((v, i) => [X(i + 1), Y(v)]);
    let m = `<path d="${poly(pts)}L${X(n)} ${Y(0)}L${X(1)} ${Y(0)}Z" fill="var(--field-fill)"/>`;
    m += `<path d="${poly([[X(1), Y(1088.98)], [X(days), Y(BUDGET)]])}" fill="none" stroke="${ink}" stroke-width="2" stroke-dasharray="1 6" stroke-linecap="round"/>`;
    if (isOct) {
      const cx = X(crossDay), cy = Y(BUDGET), ex = X(days), ey = Y(proj(days));
      m += `<path d="${poly([[cx, cy], [ex, ey], [ex, cy]])}Z" fill="var(--field-alert-fill)"/>`;
      m += `<path d="${poly([[X(n), Y(cum[n - 1])], [cx, cy]])}" fill="none" stroke="${ink}" stroke-width="2.5" stroke-dasharray="7 6"/>`;
      m += `<path d="${poly([[cx, cy], [ex, ey]])}" fill="none" stroke="${al}" stroke-width="3.5" stroke-linecap="round"/>`;
    }
    m += `<path d="${poly(pts)}" fill="none" stroke="${ink}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`;
    const go = first && animate;
    const d = (ms) => (go ? `style="animation-delay:${ms}ms"` : '');
    let dots = `<circle ${go ? 'class="pop"' : ''} ${d(650)} cx="${X(n)}" cy="${Y(cum[n - 1])}" r="7" fill="${ink}" stroke="var(--field)" stroke-width="3"/>`;
    if (isOct) dots += `<circle ${go ? 'class="pop"' : ''} ${d(1080)} cx="${X(days)}" cy="${Y(proj(days))}" r="7" fill="${al}" stroke="var(--field)" stroke-width="3"/><g ${go ? 'class="late"' : ''} ${d(1120)}>${T(X(days), Y(proj(days)) - 14, w < 460 ? '2.236 €' : 'Prognose 2.236 €', 'text-anchor="end" class="a"')}</g>`;
    $('.ink', el).innerHTML = `<div class="${go ? 'draw' : ''}">${svg(w, H, m, 'aria-hidden="true"')}</div><div style="position:absolute;inset:0">${svg(w, H, dots, 'aria-hidden="true"')}</div>`;
    if (sel) cursor(sel);
  });
  const cursor = (d) => {
    sel = d;
    const { X, Y, w } = geo;
    if (!d) { $('.cur', el).innerHTML = ''; onScrub(null); return; }
    const v = val(d), over = v > BUDGET;
    $('.cur', el).innerHTML = svg(w, H, Ln(X(d), Y(v), X(d), Y(0), 'stroke="var(--on-field)" stroke-width="1.5"') + `<circle cx="${X(d)}" cy="${Y(v)}" r="7" fill="${over ? 'var(--field-alert)' : 'var(--on-field)'}" stroke="var(--field)" stroke-width="3"/>`);
    sc.setAttribute('aria-valuenow', d);
    sc.setAttribute('aria-valuetext', `${d}. ${isOct ? 'Oktober' : 'September'}: ${eur(v)} ${d > n ? 'erwartet' : 'ausgegeben'}`);
    onScrub({ d, v, left: BUDGET - v, plan: plan(d), future: d > n, month: isOct ? 'Oktober' : 'September' });
  };
  const at = (e) => { const r = sc.getBoundingClientRect(); return clamp(Math.round(1 + (e.clientX - r.left - geo.L) / (geo.w - geo.L - geo.R) * (days - 1)), 1, days); };
  sc.addEventListener('pointermove', (e) => { const d = at(e); if (d !== sel) cursor(d); });
  sc.addEventListener('pointerdown', (e) => cursor(at(e)));
  sc.addEventListener('pointerleave', () => { if (document.activeElement !== sc || !sc.matches(':focus-visible')) cursor(null); });
  sc.addEventListener('blur', () => cursor(null));
  sc.addEventListener('keydown', (e) => {
    const s = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (s) { e.preventDefault(); cursor(clamp((sel || n) + s, 1, days)); } else if (e.key === 'Home') { e.preventDefault(); cursor(1); } else if (e.key === 'End') { e.preventDefault(); cursor(days); } else if (e.key === 'Escape') cursor(null);
  });
  return { start, cum };
}

/* Twelve months: each capsule runs from what went out up to what came in. Its length is the balance. */
function flowChart(el) {
  el.innerHTML = '<div class="plot"></div>';
  const box = el.firstChild, H = 250;
  fit(box, (w, first) => {
    const L = 42, B = 28, TOP = 10, LO = 1500, HI = 4000, n = DB.months.length, step = (w - L) / n, bw = Math.min(18, step * 0.5);
    const Y = (v) => H - B - (v - LO) / (HI - LO) * (H - TOP - B);
    let g = '';
    [2000, 3000, 4000].forEach((v) => { g += Ln(L, Y(v), w, Y(v), 'stroke="var(--line)"') + T(L - 8, Y(v) + 5, num0(v), 'text-anchor="end"'); });
    DB.months.forEach(([s, name, ex, inc], i) => {
      const cx = L + step * (i + 0.5), now = i === n - 1, r = bw / 2;
      g += `<g tabindex="0" role="img" aria-label="${name}: ${eur(inc)} eingenommen, ${eur(ex)} ausgegeben, Saldo ${eur(inc - ex)}" data-tip="${name}|${eur(inc)} rein, ${eur(ex)} raus, ${eur(inc - ex)} übrig"><rect x="${cx - step / 2}" y="0" width="${step}" height="${H - B}" fill="transparent"/><rect class="${first ? 'grow' : ''}" style="animation-delay:${i * 28}ms" x="${cx - r}" y="${Y(inc)}" width="${bw}" height="${Y(ex) - Y(inc)}" rx="${r}" fill="${now ? 'var(--data)' : 'var(--data-2)'}"/>`;
      if (ex > BUDGET) g += `<circle cx="${cx}" cy="${Y(ex) - r}" r="${r}" fill="var(--alert)"/>`;
      g += '</g>';
      if (w > 420 || i % 2 === 1) g += T(cx, H - 6, s, `text-anchor="middle" ${now ? 'class="b"' : ''}`);
    });
    box.innerHTML = svg(w, H, g);
  });
}

/* Treemap of where the money went: plain binary split, largest first. */
function treeMap(el, items) {
  el.className = 'tree';
  const draw = (w) => {
    const h = el.clientHeight, out = [];
    const split = (list, x, y, ww, hh) => {
      if (list.length === 1) return out.push([list[0], x, y, ww, hh]);
      const tot = sum(list.map((i) => i.v));
      let k = 1, acc = list[0].v;
      while (k < list.length - 1 && acc + list[k].v / 2 < tot / 2) acc += list[k++].v;
      const f = acc / tot;
      if (ww >= hh) { split(list.slice(0, k), x, y, ww * f, hh); split(list.slice(k), x + ww * f, y, ww * (1 - f), hh); } else { split(list.slice(0, k), x, y, ww, hh * f); split(list.slice(k), x, y + hh * f, ww, hh * (1 - f)); }
    };
    split(items, 0, 0, w, h);
    const tot = sum(items.map((i) => i.v)), tone = ['h4', 'h4', 'h3', 'h2', 'h1', 'h1', 'h0'];
    el.innerHTML = out.map(([it, x, y, ww, hh], i) => {
      const pct = Math.round(it.v / tot * 100) + ' %', mini = ww < 64 || hh < 66, named = ww > it.n.length * 7.6 + 30, lg = ww > 190 && hh > 150;
      return `<div class="tile ${tone[i]} ${mini ? 'mini' : ''} ${lg ? 'lg' : ''}" style="left:${x}px;top:${y}px;width:${Math.max(0, ww - 3)}px;height:${Math.max(0, hh - 3)}px" data-tip="${it.n}|${eur(it.v)}, ${pct}">${mini ? (ww > 26 && hh > 26 ? icon(CAT_ICON[it.n]) : '') : `<b>${!named || ww > it.n.length * 7.6 + 58 ? icon(CAT_ICON[it.n]) : ''}${named ? `<span>${it.n}</span>` : ''}</b><span class="num">${pct}</span>`}</div>`;
    }).join('');
  };
  new ResizeObserver(() => el.isConnected && el.clientWidth && draw(el.clientWidth)).observe(el);
}

/* Columns against one budget line. The part above the line is coral, everywhere in the app. */
function columns(el, { H = 260, max, ticks, line, lineText, animate = true, values }) {
  el.innerHTML = '<div class="plot"></div>';
  const box = el.firstChild;
  let data = [], first = true, uid = 'c' + Math.random().toString(36).slice(2, 7);
  const draw = (w) => {
    const L = 46, B = 28, TOP = 22, n = data.length || 1, step = (w - L) / n, bw = Math.min(values ? 56 : 44, step * 0.6), base = H - B;
    const Y = (v) => base - v / max * (base - TOP);
    let g = `<defs><pattern id="${uid}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill="var(--raised)"/><rect width="3.5" height="7" fill="var(--data)"/></pattern></defs>`;
    ticks.forEach((v) => { g += Ln(L, Y(v), w, Y(v), `stroke="var(--line)"`) + T(L - 10, Y(v) + 5, num0(v), 'text-anchor="end"'); });
    data.forEach((d, i) => {
      const cx = L + step * (i + 0.5), x = cx - bw / 2, v = d.v, over = line && v > line;
      g += `<g tabindex="0" role="img" aria-label="${d.aria}" data-tip="${d.tip}"><rect x="${cx - step / 2}" y="${TOP - 10}" width="${step}" height="${base - TOP + 10}" fill="transparent"/><g class="${first && animate ? 'grow' : ''}" style="animation-delay:${i * 40}ms"><path d="${colPath(x, bw, over ? Y(line) : Y(v), base, over ? 0 : 4)}" fill="${d.open ? `url(#${uid})` : 'var(--data)'}"/>${over ? `<path d="${colPath(x, bw, Y(v), Y(line) - 2)}" fill="var(--alert)"/>` : ''}</g>`;
      if (d.r) g += Ln(cx, Y(v - d.r), cx, Y(v + d.r), 'stroke="var(--text)" stroke-width="2"') + Ln(cx - 6, Y(v + d.r), cx + 6, Y(v + d.r), 'stroke="var(--text)" stroke-width="2"') + Ln(cx - 6, Y(v - d.r), cx + 6, Y(v - d.r), `stroke="var(--ground)" stroke-width="2"`);
      g += '</g>';
      if (values && bw > 44) g += T(cx, base - 10, num0(v), `text-anchor="middle" style="fill:var(--on-action);font-weight:700"`);
      if (d.l && (step > 34 || i % 2 === n % 2)) g += T(cx, H - 6, d.l, 'text-anchor="middle"');
    });
    if (line) g += Ln(L, Y(line), w, Y(line), 'stroke="var(--text)" stroke-width="2" style="pointer-events:none"') + T(w, Y(line) - 8, lineText, 'text-anchor="end" class="b"');
    box.innerHTML = svg(w, H, g);
    first = false;
  };
  const again = fit(box, draw);
  return {
    set(next) {
      const was = data;
      if (!was.length) { data = next; again(); return; }
      /* columns keep their place from the right, so a longer range grows in from the left */
      const from = next.map((d, i) => { const o = was[was.length - next.length + i]; return o ? o.v : 0; });
      this.stop && this.stop();
      this.stop = tween(450, (p) => { data = next.map((d, i) => ({ ...d, v: from[i] + (d.v - from[i]) * p })); again(); });
    },
  };
}
