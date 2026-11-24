/* Demo data and shared helpers. The figures are the seed data from SPEC.md section 4. */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const eur = (n) => n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
const num0 = (n) => Math.round(n).toLocaleString('de-DE');
const eur0 = (n) => num0(n) + ' €';
const icon = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const sum = (a) => a.reduce((x, y) => x + y, 0);
const parseEur = (s) => {
  const v = parseFloat(String(s).replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.'));
  return isNaN(v) ? 0 : Math.max(0, v);
};
const store = {
  get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, v); } catch { /* private mode */ } },
};

const CAT_ICON = {
  'Wohnen': 'house', 'Lebensmittel': 'shopping-basket', 'Mobilität': 'tram-front', 'Freizeit': 'ticket', 'Abos & Verträge': 'repeat',
  'Gesundheit': 'heart-pulse', 'Sonstiges': 'package', 'Einnahmen': 'wallet', 'Gehalt': 'wallet', 'Nebenjob': 'coins', 'Sonstige Einnahme': 'gift',
};
const BUDGET = 2100;
const row = ([d, t, c, a, rec, receipt, flag], id) => ({ id, d, t, cat: c, a, rec, receipt, flag });
const sepBase = [8, 31, 12, 9, 46, 61, 6, 22, 14, 11, 28, 52, 74, 4, 18, 9, 33, 12, 49, 66, 0, 24, 7, 15, 31, 38, 58, 3, 19, 12];
const DB = {
  thr: 80,
  oct: [1088.98, 49.60, 67.30, 58.15, 13.99, 47.85, 51.70, 24.50, 101.50, 71.40, 129.20, 64.30],
  sepVar: sepBase.map((v) => v / sum(sepBase) * 698.62),
  /* spent = Oktober bis zum 12., sep = September. Die September-Werte je Kategorie sind passend zur Monatssumme ergänzt. */
  cats: [
    ['Wohnen', 950, 950, 950], ['Lebensmittel', 420, 286.40, 301.33], ['Mobilität', 180, 142.90, 130.50], ['Freizeit', 200, 231.50, 194],
    ['Abos & Verträge', 110, 94.97, 94.97], ['Gesundheit', 80, 24.50, 24], ['Sonstiges', 160, 38.20, 92.80],
  ].map(([name, budget, spent, sep]) => ({ name, budget, spent, sep })),
  months: [
    ['Nov.', 'November 2025', 1902, 3250], ['Dez.', 'Dezember 2025', 2264, 3250], ['Jan.', 'Januar 2026', 1856, 3480], ['Feb.', 'Februar 2026', 1811, 3250],
    ['März', 'März 2026', 1948, 3250], ['Apr.', 'April 2026', 2003, 3510], ['Mai', 'Mai 2026', 1934, 3250], ['Juni', 'Juni 2026', 2018, 3420],
    ['Juli', 'Juli 2026', 2187, 3670], ['Aug.', 'August 2026', 1951, 3250], ['Sep.', 'September 2026', 1787.60, 3670], ['Okt.', 'Oktober 2026', 1768.47, 3670],
  ],
  future: [
    ['Nov.', 'November 2026', 1840], ['Dez.', 'Dezember 2026', 2190], ['Jan.', 'Januar 2027', 1810], ['Feb.', 'Februar 2027', 1780], ['März', 'März 2027', 1820],
    ['Apr.', 'April 2027', 1860], ['Mai', 'Mai 2027', 1850], ['Juni', 'Juni 2027', 1880], ['Juli', 'Juli 2027', 2010], ['Aug.', 'August 2027', 1950],
    ['Sep.', 'September 2027', 1830], ['Okt.', 'Oktober 2027', 1800],
  ],
  tx: [
    [12, 'REWE Wocheneinkauf', 'Lebensmittel', -64.30, 0, 1], [11, 'Aldi Süd', 'Lebensmittel', -71.20, 0, 0, 1], [11, 'Kino und Abendessen', 'Freizeit', -58, 0, 0, 1],
    [10, 'Nebenjob Oktober', 'Einnahmen', 420], [10, 'Aral Tankstelle', 'Mobilität', -71.40, 0, 1, 1], [9, 'Konzertkarten', 'Freizeit', -89, 0, 1, 1],
    [9, 'Bäckerei', 'Lebensmittel', -12.50], [8, 'Apotheke', 'Gesundheit', -24.50, 0, 1], [7, 'Parkhaus Innenstadt', 'Mobilität', -13.50],
    [7, 'Drogerie, Geschenk', 'Sonstiges', -38.20], [6, 'Edeka', 'Lebensmittel', -47.85, 0, 1], [5, 'Netflix', 'Abos & Verträge', -13.99, 1],
    [4, 'Lidl', 'Lebensmittel', -58.15], [3, 'Fitnessstudio', 'Freizeit', -34.90, 1], [3, 'Wochenmarkt', 'Lebensmittel', -32.40],
    [2, 'Buchhandlung', 'Freizeit', -49.60, 0, 1], [1, 'Gehalt', 'Einnahmen', 3250, 1], [1, 'Miete', 'Wohnen', -950, 1], [1, 'Deutschlandticket', 'Mobilität', -58, 1],
    [1, 'Handyvertrag', 'Abos & Verträge', -24.99, 1], [1, 'Spotify', 'Abos & Verträge', -10.99, 1], [1, 'Haftpflichtversicherung', 'Abos & Verträge', -45, 1],
  ].map(row),
};
const catOf = (n) => DB.cats.find((c) => c.name === n);
const catStatus = (spent, budget, thr = DB.thr) => {
  const p = budget ? spent / budget * 100 : 0;
  if (p > 100.01) return { k: 'over', t: 'Überschritten', i: 'triangle-alert', p };
  if (p >= 99.5) return { k: 'warn', t: 'Ausgeschöpft', i: 'circle-alert', p };
  if (p >= thr) return { k: 'warn', t: 'Warnschwelle erreicht', i: 'circle-alert', p };
  return { k: 'ok', t: 'Im Rahmen', i: 'check', p };
};
const statHtml = (s) => `<span class="st ${s.k}">${icon(s.i)}${s.t}</span>`;

/* Rolling number: every digit is a column, matched from the right so cents stay cents. */
function roll(el, str, instant) {
  if (el.dataset.v === str) return;
  el.dataset.v = str;
  if (!el.querySelector('.roll')) el.innerHTML = '<span class="vh"></span><span class="roll" aria-hidden="true"></span>';
  const vis = el.querySelector('.roll');
  el.querySelector('.vh').textContent = str;
  const chars = [...str];
  const diff = chars.length - vis.children.length;
  for (let i = 0; i < diff; i++) vis.prepend(document.createElement('span'));
  for (let i = 0; i < -diff; i++) vis.firstChild.remove();
  [...vis.children].forEach((s, i) => {
    const c = chars[i];
    if (!/\d/.test(c)) { s.className = ''; s.textContent = c === ' ' ? ' ' : c; return; }
    if (!s.classList.contains('d')) {
      s.className = 'd';
      s.innerHTML = '<i style="--n:0">' + Array.from({ length: 10 }, (_, n) => `<em>${n}</em>`).join('') + '</i>';
      s.getBoundingClientRect();
    }
    const col = s.firstChild;
    if (instant) col.style.transition = 'none';
    col.style.setProperty('--n', c);
    if (instant) { col.getBoundingClientRect(); col.style.transition = ''; }
  });
}

/* Segmented control with a clipped overlay. */
function seg(el, opts, val, on) {
  el.classList.add('seg');
  el.setAttribute('role', 'group');
  el.innerHTML = opts.map(([v, l]) => `<button type="button" data-v="${v}">${l}</button>`).join('') + `<div class="ov" aria-hidden="true">${opts.map(([, l]) => `<span>${l}</span>`).join('')}</div>`;
  const ov = $('.ov', el), btns = $$('button', el);
  const place = () => {
    const b = btns.find((x) => x.dataset.v === String(val));
    btns.forEach((x) => x.setAttribute('aria-pressed', x === b));
    if (!b || !b.offsetWidth) return;
    const L = b.offsetLeft - 3, W = el.clientWidth - 6;
    ov.style.clipPath = `inset(0 ${(W - L - b.offsetWidth).toFixed(1)}px 0 ${L.toFixed(1)}px round 10px)`;
  };
  btns.forEach((b) => b.addEventListener('click', () => { if (String(val) === b.dataset.v) return; val = b.dataset.v; place(); on(val); }));
  place();
  new ResizeObserver(() => {
    $$('.ov span', el).forEach((s, i) => { s.style.flex = `0 0 ${btns[i].offsetWidth}px`; s.style.padding = '0'; });
    place();
    requestAnimationFrame(() => el.classList.add('ready'));
  }).observe(el);
  return { set(v) { val = v; place(); } };
}
const toggles = (root, on) => $$('.sw', root).forEach((s) => s.addEventListener('click', () => {
  const v = s.getAttribute('aria-checked') !== 'true';
  s.setAttribute('aria-checked', v);
  on && on(s, v);
}));
function radios(box, on) {
  const bs = $$('[role=radio]', box);
  const pick = (b, focus) => {
    bs.forEach((x) => { x.setAttribute('aria-checked', x === b); x.tabIndex = x === b ? 0 : -1; });
    if (focus) b.focus();
    on(b.dataset.v, b);
  };
  bs.forEach((b) => {
    b.tabIndex = b.getAttribute('aria-checked') === 'true' ? 0 : -1;
    b.addEventListener('click', () => pick(b));
    b.addEventListener('keydown', (e) => {
      const s = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (s) { e.preventDefault(); pick(bs[(bs.indexOf(b) + s + bs.length) % bs.length], true); }
    });
  });
  return (v) => { const b = bs.find((x) => x.dataset.v === v); if (b) pick(b); };
}

/* Toasts: newest in front, older ones shrink behind it, hover fans them out, a swipe throws them away. */
const Toast = (() => {
  let box, list = [];
  const lay = () => list.forEach((t, i) => { t.el.style.setProperty('--o', i); t.el.style.zIndex = 10 - i; t.el.classList.toggle('hid', i > 2); });
  const kill = (t) => {
    if (t.dead) return;
    t.dead = true;
    clearTimeout(t.tm);
    list = list.filter((x) => x !== t);
    t.el.classList.add('out');
    setTimeout(() => t.el.remove(), 220);
    lay();
  };
  return (msg, act, fn) => {
    box ||= $('.toasts');
    const el = document.createElement('div');
    el.className = 'toast';
    el.style.setProperty('--o', 0);
    const s = document.createElement('span');
    s.textContent = msg;
    el.append(s);
    const t = { el };
    if (act) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = act;
      b.onclick = () => { fn(); kill(t); };
      el.append(b);
    }
    box.append(el);
    list.unshift(t);
    el.getBoundingClientRect();
    el.classList.add('shown');
    lay();
    const arm = (ms) => { clearTimeout(t.tm); t.tm = setTimeout(() => kill(t), ms); };
    arm(4500);
    box.onmouseenter = () => list.forEach((x) => clearTimeout(x.tm));
    box.onmouseleave = () => list.forEach((x) => { clearTimeout(x.tm); x.tm = setTimeout(() => kill(x), 2500); });
    let x0 = null, t0 = 0;
    el.onpointerdown = (e) => {
      if (e.target.closest('button') || x0 !== null) return;
      x0 = e.clientX; t0 = performance.now();
      el.setPointerCapture(e.pointerId);
      el.style.transition = 'none';
    };
    el.onpointermove = (e) => { if (x0 !== null) el.style.transform = `translateX(${Math.max(-12, e.clientX - x0)}px)`; };
    el.onpointerup = el.onpointercancel = (e) => {
      if (x0 === null) return;
      const dx = e.clientX - x0, v = dx / (performance.now() - t0);
      x0 = null;
      el.style.transition = '';
      if (dx > 90 || v > 0.25) { el.style.transform = 'translateX(110%)'; el.style.opacity = 0; kill(t); } else el.style.transform = '';
    };
  };
})();

/* Dialogs and the drag-to-dismiss drawer share one open and close path. */
function openDialog(d) { d.showModal(); d.getBoundingClientRect(); d.classList.add('shown'); }
function closeDialog(d) {
  if (!d.open || d.classList.contains('closing')) return;
  d.classList.remove('shown', 'drag');
  d.classList.add('closing');
  setTimeout(() => { d.classList.remove('closing'); d.style.removeProperty('--drag'); d.close(); }, reduced() ? 0 : d.classList.contains('drawer') ? 260 : 180);
}
function wireDialog(d) {
  d.addEventListener('cancel', (e) => { e.preventDefault(); closeDialog(d); });
  d.addEventListener('pointerdown', (e) => { if (e.target === d) closeDialog(d); });
  d.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeDialog(d); });
  const g = $('.grip', d);
  if (!g) return;
  let y0 = null, t0 = 0;
  g.onpointerdown = (e) => {
    if (y0 !== null) return;
    y0 = e.clientY; t0 = performance.now();
    g.setPointerCapture(e.pointerId);
    d.classList.add('drag');
  };
  g.onpointermove = (e) => {
    if (y0 === null) return;
    const dy = e.clientY - y0;
    d.style.setProperty('--drag', (dy > 0 ? dy : -Math.sqrt(-dy) * 1.5) + 'px');
  };
  g.onpointerup = g.onpointercancel = (e) => {
    if (y0 === null) return;
    const dy = e.clientY - y0, v = dy / (performance.now() - t0);
    y0 = null;
    d.classList.remove('drag');
    if (dy > 160 || v > 0.4) closeDialog(d); else d.style.setProperty('--drag', '0px');
  };
}
/* Hold to confirm. Assistive tech sends a bare click, which asks once more instead. */
function holdButton(b, label, fn) {
  b.classList.add('hold');
  b.innerHTML = `<span>${label}</span><span class="over" aria-hidden="true">${label}</span>`;
  let tm = null, armed = false;
  const start = () => { if (b.disabled || tm) return; b.classList.add('on'); tm = setTimeout(() => { tm = null; b.classList.remove('on'); fn(); }, 1400); };
  const stop = () => { clearTimeout(tm); tm = null; b.classList.remove('on'); };
  b.addEventListener('pointerdown', start);
  ['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach((e) => b.addEventListener(e, stop));
  b.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) start(); } });
  b.addEventListener('keyup', stop);
  b.addEventListener('click', (e) => {
    if (e.detail !== 0 || tm) return;
    if (armed) fn(); else { armed = true; b.firstChild.textContent = 'Noch einmal drücken zum Bestätigen'; }
  });
}
function busy(b, doing, done, then) {
  if (b.dataset.busy) return;
  b.dataset.busy = 1;
  const html = b.innerHTML;
  b.innerHTML = `<span class="lab">${html}</span><span class="alt">${doing}</span>`;
  b.getBoundingClientRect();
  b.classList.add('flip');
  setTimeout(() => { $('.alt', b).innerHTML = icon('check') + done; }, 900);
  setTimeout(() => { b.classList.remove('flip'); then && then(); setTimeout(() => { b.innerHTML = html; delete b.dataset.busy; }, 240); }, 1900);
}

/* Tooltip: the first one waits, its neighbours follow at once. */
const Tip = (() => {
  let el, warm = 0, tm;
  const show = (x, y, head, body, now) => {
    clearTimeout(tm);
    const go = () => {
      el ||= $('.tip');
      el.replaceChildren();
      const b = document.createElement('b');
      b.textContent = head;
      el.append(b);
      if (body) el.append(body);
      const r = el.getBoundingClientRect();
      const px = clamp(x - r.width / 2, 8, innerWidth - r.width - 8);
      const py = y - r.height - 12 < 8 ? y + 18 : y - r.height - 12;
      el.style.transform = `translate(${px.toFixed(0)}px, ${py.toFixed(0)}px)`;
      el.classList.add('open');
      warm = Date.now();
    };
    if (now || Date.now() - warm < 400) go(); else tm = setTimeout(go, 260);
  };
  const hide = () => { clearTimeout(tm); if (!el) return; if (el.classList.contains('open')) warm = Date.now(); el.classList.remove('open'); };
  const from = (t, now) => { const r = t.getBoundingClientRect(); const [h, b] = t.dataset.tip.split('|'); show(r.left + r.width / 2, r.top, h, b, now); };
  document.addEventListener('pointerover', (e) => { const t = e.target.closest?.('[data-tip]'); if (t && e.pointerType !== 'touch') from(t); });
  document.addEventListener('pointerout', (e) => { if (e.target.closest?.('[data-tip]')) hide(); });
  document.addEventListener('focusin', (e) => { const t = e.target.closest?.('[data-tip]'); if (t && t.matches(':focus-visible')) from(t, true); });
  document.addEventListener('focusout', hide);
  addEventListener('scroll', hide, { passive: true });
  return { show, hide };
})();

/* Run fn now and on every width change; stops when the node leaves the page. */
function fit(el, fn) {
  let w = 0;
  const ro = new ResizeObserver(() => {
    if (!el.isConnected) return ro.disconnect();
    const n = Math.round(el.clientWidth);
    if (n && n !== w) { const first = !w; w = n; fn(n, first); }
  });
  ro.observe(el);
  return () => w && fn(w, false);
}
function tween(ms, fn) {
  if (reduced() || document.hidden) { fn(1); return () => {}; }
  const t0 = performance.now();
  let id = 0, dead = false;
  const step = (t) => {
    if (dead) return;
    const p = clamp((t - t0) / ms, 0, 1);
    fn(1 - Math.pow(1 - p, 4));
    if (p < 1) id = requestAnimationFrame(step);
  };
  id = requestAnimationFrame(step);
  return () => { dead = true; cancelAnimationFrame(id); };
}
