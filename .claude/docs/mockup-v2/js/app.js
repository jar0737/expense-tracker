/* Shell, routing, theme, quick capture */
const NAV = [['uebersicht', 'Übersicht', 'layout-dashboard'], ['buchungen', 'Buchungen', 'list'], ['erfassen', 'Erfassen & Belege', 'receipt-text'], ['budgets', 'Budgets', 'sliders-horizontal'], ['auswertung', 'Auswertung', 'chart-column'], ['prognose', 'Prognose', 'trending-up'], ['sparziele', 'Sparziele', 'target'], ['konto', 'Konto', 'user']];

const Theme = (() => {
  let mode = store.get('theme') || 'dark';
  const apply = () => { const light = mode === 'light' || (mode === 'system' && matchMedia('(prefers-color-scheme: light)').matches); document.documentElement.dataset.theme = light ? 'light' : 'dark'; document.dispatchEvent(new Event('mk-theme')); };
  apply();
  return {
    get: () => mode,
    isLight: () => document.documentElement.dataset.theme === 'light',
    set(m, from) {
      mode = m;
      store.set('theme', m);
      const root = document.documentElement;
      if (!document.startViewTransition || reduced()) return apply();
      const r = from.getBoundingClientRect();
      root.style.setProperty('--tx', r.left + r.width / 2 + 'px');
      root.style.setProperty('--ty', r.top + r.height / 2 + 'px');
      root.classList.add('theming');
      document.startViewTransition(apply).finished.finally(() => root.classList.remove('theming'));
    },
  };
})();

const Quick = (() => {
  let d, cap, tk;
  const init = () => {
    d = $('.js-quick');
    wireDialog(d);
    const body = $('.js-qb', d);
    body.innerHTML = `<form class="stack" style="gap:20px">${captureForm('q')}<div class="js-qi" style="display:grid;gap:8px"><div style="display:flex;justify-content:space-between;gap:12px" class="sm"><span class="s2"><span class="js-qc"></span> nach dieser Buchung</span><strong class="js-qt"></strong></div><div class="tank" style="height:84px;border-radius:10px"><div class="mk"></div></div></div>${captureRest('q')}<div class="acts form-acts"><button type="submit" class="btn p" style="flex:1">Speichern</button></div></form>`;
    const el = $('.tank', body);
    new ResizeObserver(() => { $('.mk', el).style.transform = `translateY(${(el.clientHeight * (1 - 1 / 1.4) - 1).toFixed(1)}px)`; }).observe(el);
    tk = tank(el, { level: 1, from: 1, max: 1.4 });
    cap = wireCapture(body, 'q', (st) => {
      const im = impactOf(st);
      $('.js-qi', body).hidden = !im;
      if (!im) return;
      $('.js-qc', body).textContent = st.cat;
      const t = $('.js-qt', body);
      t.textContent = im.txt;
      t.classList.toggle('alert-t', im.over);
      tk.set(Math.min(im.after / im.c.budget, 1.38));
    });
    $('form', body).addEventListener('submit', (e) => { e.preventDefault(); closeDialog(d); Toast(`${eur(cap.st.amount)} in ${cap.st.cat} gespeichert`, 'Rückgängig', () => {}); });
  };
  return {
    open(tx) {
      if (!d) init();
      $('h2', d).textContent = tx ? 'Buchung bearbeiten' : 'Neue Buchung';
      cap.fill(tx ? { kind: tx.a > 0 ? 'ein' : 'aus', cat: tx.cat === 'Einnahmen' ? (tx.t === 'Gehalt' ? 'Gehalt' : 'Nebenjob') : tx.cat, amount: Math.abs(tx.a), desc: tx.t } : { kind: 'aus', cat: 'Freizeit', amount: 24.5, desc: '' });
      openDialog(d);
    },
  };
})();

(() => {
  const shell = $('.shell'), main = $('main'), auth = $('.js-auth');
  $('.js-mark').innerHTML = MARK + '<span>Expenses<br>Tracker</span>';
  $('.nav').innerHTML = '<span class="nav-pill" aria-hidden="true"></span>' + NAV.map(([k, l, i]) => `<a href="#${k}">${icon(i)}${l.replace('&', '&amp;')}</a>`).join('');
  $('.js-cap').innerHTML = icon('plus') + 'Buchung erfassen';
  $('.bottom').innerHTML = `<a href="#uebersicht">${icon('layout-dashboard')}Übersicht</a><a href="#buchungen">${icon('list')}Buchungen</a><button type="button" class="add" aria-label="Buchung erfassen">${icon('plus')}</button><a href="#prognose">${icon('trending-up')}Prognose</a><button type="button" class="js-more">${icon('ellipsis')}Mehr</button>`;
  $('.bottom .add').addEventListener('click', () => Quick.open());
  const more = $('.js-moredlg');
  $('.js-ml', more).innerHTML = NAV.filter(([k]) => ['erfassen', 'budgets', 'auswertung', 'sparziele', 'konto'].includes(k)).map(([k, l, i]) => `<a href="#${k}" data-close>${icon(i)}${l.replace('&', '&amp;')}${icon('chevron-right')}</a>`).join('') + `<a href="#anmelden" data-close>${icon('log-out')}Abmelden${icon('chevron-right')}</a>`;
  wireDialog(more);
  $('.bottom .js-more').addEventListener('click', () => openDialog(more));
  const tb = $('.js-tb'), tbDraw = () => { tb.innerHTML = icon(Theme.isLight() ? 'moon' : 'sun'); tb.setAttribute('aria-label', Theme.isLight() ? 'Dunkles Design' : 'Helles Design'); };
  tbDraw();
  document.addEventListener('mk-theme', tbDraw);
  tb.addEventListener('click', () => Theme.set(Theme.isLight() ? 'dark' : 'light', tb));

  let cur = null;
  const render = (key) => {
    const p = P[key], bare = !!p.bare;
    document.title = p.title + ' – Expenses Tracker';
    shell.hidden = bare;
    auth.hidden = !bare;
    const host = bare ? auth : main;
    main.replaceChildren();
    auth.replaceChildren();
    const page = document.createElement('div');
    page.className = bare ? '' : 'page';
    page.innerHTML = p.html().replace(/(\d) (€|%)/g, '$1\u00a0$2');
    host.append(page);
    const i = NAV.findIndex(([k]) => k === key), pill = $('.nav-pill');
    $$('.nav a').forEach((a, n) => (n === i ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    $$('.bottom a').forEach((a) => (a.hash === '#' + key ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    pill.style.opacity = i < 0 ? 0 : 1;
    if (i >= 0) pill.style.transform = `translateY(${i * 46}px)`;
    p.mount(page);
    scrollTo(0, 0);
  };
  const go = () => {
    const key = P[location.hash.slice(1)] ? location.hash.slice(1) : 'uebersicht';
    if (key === cur) return;
    const first = cur === null;
    cur = key;
    Tip.hide();
    if (first || !document.startViewTransition || reduced()) render(key); else document.startViewTransition(() => render(key));
    if (!first) (P[key].bare ? auth : main).focus({ preventScroll: true });
  };
  addEventListener('hashchange', go);
  const start = () => go();
  if (document.fonts && document.fonts.load) Promise.race([Promise.all([document.fonts.load('700 40px "Sofia Sans Extra Condensed"'), document.fonts.load('400 16px "Sofia Sans"')]), new Promise((r) => setTimeout(r, 900))]).then(start, start); else start();
})();
