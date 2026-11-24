/* Übersicht, Buchungen, Erfassen */
const P = {};
const tankLabel = (c, spent) => {
  const s = catStatus(spent, c.budget), left = c.budget - spent;
  const txt = s.k === 'over' ? `${eur(-left)} drüber` : left < 0.005 ? 'ausgeschöpft' : `noch ${eur(left)}`;
  return `<b>${icon(CAT_ICON[c.name])}<span>${c.name}</span></b><span class="num">${eur0(spent)}</span><small class="${s.k === 'over' || s.k === 'warn' ? 'alert-t' : ''}">${s.k === 'ok' ? '' : `<span class="vh">${s.t}: </span>`}${txt}${s.k === 'warn' && left > 0 ? `, ${Math.round(s.p)} %` : ''}</small>`;
};

P.uebersicht = {
  title: 'Übersicht',
  html: () => `
    <header class="head">
      <div><div class="mon"><h1 class="js-month">Oktober 2026</h1><button class="ib" type="button" data-m="sep" aria-label="Vorheriger Monat">${icon('chevron-left')}</button><button class="ib" type="button" data-m="okt" aria-label="Nächster Monat" disabled>${icon('chevron-right')}</button></div><p class="js-sub">Hallo Jaro, Stand 12. Oktober, noch 19 Tage</p></div>
      <div class="acts">
        <a class="btn d-only" href="#prognose">${icon('download')}Exportieren</a>
      </div>
    </header>
    <section class="notes" aria-label="Hinweise">
      <div class="note">${icon('triangle-alert')}<span><strong>Freizeit überschritten</strong>, 231,50 € von 200 € ausgegeben</span><button type="button" class="go link js-more" aria-expanded="false">1 weiterer Hinweis</button></div>
      <div class="wrap2"><div><a class="note" href="#budgets">${icon('circle-alert')}<span><strong>Abos &amp; Verträge</strong> bei 86 %, deine Warnschwelle liegt bei 80 %</span><span class="go">Budgets öffnen</span></a></div></div>
      <div class="peek" aria-hidden="true"></div>
    </section>
    <section class="field hero" aria-labelledby="burnT">
      <div class="say">
        <div><h2 id="burnT" class="lead js-lead">Noch</h2><div class="num big js-big"></div><p class="lead js-tail">bis zum Budget.</p></div>
        <p class="s2 js-text"></p>
      </div>
      <div><div class="js-burn"></div>
        <ul class="leg" aria-label="Legende" style="margin-top:12px;justify-content:flex-end"><li><span class="k ln"></span>Ausgegeben</li><li><span class="k dash"></span>Prognose</li><li><span class="k" style="height:3px;background:radial-gradient(circle,currentColor 1.2px,transparent 1.5px) 0 0/6px 3px"></span>Plan-Tempo</li></ul>
      </div>
    </section>
    <section class="panel" aria-labelledby="pegT">
      <div class="ph"><h2 id="pegT">Füllstand je Kategorie</h2><div style="display:flex;gap:20px;align-items:baseline;flex-wrap:wrap"><p>Linie: 100 % Budget</p><a class="link" href="#budgets">Budgets verwalten</a></div></div>
      <div class="tanks js-tanks"></div>
    </section>
    <div class="g2">
      <section class="panel" aria-labelledby="flowT"><div class="ph"><h2 id="flowT">Was im Oktober übrig ist</h2><a class="link" href="#auswertung">Auswertung</a></div>
        <div class="eq"><div><span>Eingenommen, Gehalt und Nebenjob</span><span class="num">3.670,00 €</span></div><div><span>Ausgegeben bis 12. Oktober</span><span class="num">−1.768,47 €</span></div><div class="sum"><span>Saldo, 1,0 % mehr als im September</span><span class="num">1.901,53 €</span></div></div>
        <p class="sm mut">Zwölf Monate: unten die Ausgaben, oben die Einnahmen. Je länger, desto mehr blieb übrig. Koralle markiert Monate über Budget.</p>
        <div class="js-flow" style="margin-top:12px"></div>
      </section>
      <section class="panel fillcol" aria-labelledby="mixT"><div class="ph"><h2 id="mixT">Wohin das Geld geht</h2><p>1.768,47 € im Oktober</p></div><div class="js-tree" role="img" aria-label="Anteile: Wohnen 54 Prozent, Lebensmittel 16, Freizeit 13, Mobilität 8, Abos und Verträge 5, Sonstiges 2, Gesundheit 1"></div>
        <div class="ph" style="margin:24px 0 4px"><h2>Sparziel Notgroschen</h2><a class="link" href="#sparziele">Alle Ziele</a></div>
        <div class="hb" style="grid-template-columns:auto minmax(0,1fr) auto"><span class="num" style="font-size:2.5rem">63 %</span><div class="trk" style="height:22px" role="img" aria-label="63 Prozent von 5.000 Euro erreicht"><i style="--v:.628"></i></div><span class="s2">3.140 € von 5.000 €</span></div>
        <p class="sm mut">Letzter Übertrag 218,68 €. Voraussichtlich erreicht im Oktober 2027.</p>
      </section>
    </div>
    <section class="panel" aria-labelledby="recT"><div class="ph"><h2 id="recT">Letzte Buchungen</h2><a class="link" href="#buchungen">Alle Buchungen</a></div>
      <div class="recent">${DB.tx.slice(0, 6).map((t) => `<div class="li"><span class="ic">${icon(CAT_ICON[t.cat])}</span><div><div style="font-weight:600">${t.t}</div><div class="sm mut">${t.cat}, ${t.d}. Oktober</div></div><span class="amt ${t.a > 0 ? 'in-c' : ''}">${t.a > 0 ? '+' : '−'}${eur(Math.abs(t.a))}</span></div>`).join('')}</div>
    </section>`,
  mount(root) {
    const first = !store.get('seen');
    store.set('seen', '1');
    const big = $('.js-big', root), lead = $('.js-lead', root), tail = $('.js-tail', root), text = $('.js-text', root);
    let month = 'okt';
    const rest = () => {
      if (month === 'okt') {
        lead.textContent = 'Noch'; tail.textContent = 'bis zum Budget.'; roll(big, eur(331.53));
        text.innerHTML = 'Bei deinem üblichen Tempo landest du am 31. Oktober bei etwa 2.236 €. Das sind <strong>136 € über Budget</strong>.';
      } else {
        lead.textContent = 'Im September blieben'; tail.textContent = 'vom Budget übrig.'; roll(big, eur(312.40));
        text.textContent = 'Davon gingen 218,68 € in den Notgroschen und 93,72 € in den Urlaub.';
      }
    };
    const scrub = (s) => {
      if (!s) return rest();
      lead.textContent = `${s.d}. ${s.month}${s.future ? ', erwartet' : ''}`;
      tail.textContent = s.left >= 0 ? 'bis zum Budget.' : 'über Budget.';
      roll(big, eur(Math.abs(s.left)));
      text.textContent = `${s.future ? 'Voraussichtlich' : 'Bis hier'} ${eur(s.v)} ausgegeben. ${s.future ? 'Prognose bei üblichem Tempo.' : `Plan-Tempo ${eur(s.plan)}.`}`;
    };
    if (first && !reduced()) { roll(big, '000,00 €', true); requestAnimationFrame(() => requestAnimationFrame(rest)); } else { rest(); }
    burnChart($('.js-burn', root), 'okt', { onScrub: scrub, animate: first });

    const box = $('.js-tanks', root);
    box.innerHTML = DB.cats.map((c) => `<a class="tank-c" href="#budgets" aria-label="${c.name}: ${eur(c.spent)} von ${eur0(c.budget)}, ${Math.round(c.spent / c.budget * 100)} Prozent"><div class="tank"><div class="mk"></div></div><div class="tl">${tankLabel(c, c.spent)}</div></a>`).join('');
    const ts = $$('.tank-c', box).map((el, i) => {
      const t = $('.tank', el), c = DB.cats[i];
      const mk = () => { $('.mk', t).style.transform = `translateY(${(t.clientHeight * (1 - 1 / 1.3) - 1).toFixed(1)}px)`; };
      new ResizeObserver(mk).observe(t);
      return tank(t, { level: c.spent / c.budget, from: first ? 0 : c.spent / c.budget, delay: 250 + i * 60 });
    });
    $$('[data-m]', root).forEach((b) => b.addEventListener('click', () => {
      month = b.dataset.m;
      $$('[data-m]', root).forEach((x) => { x.disabled = x.dataset.m === month; });
      const oct = month === 'okt';
      $('.js-month', root).textContent = oct ? 'Oktober 2026' : 'September 2026';
      $('.js-sub', root).textContent = oct ? 'Hallo Jaro, Stand 12. Oktober, noch 19 Tage' : 'Abgeschlossen, 1.787,60 € von 2.100 € ausgegeben';
      $('.notes', root).hidden = !oct;
      rest();
      burnChart($('.js-burn', root), month, { onScrub: scrub });
      DB.cats.forEach((c, i) => { const v = oct ? c.spent : c.sep; ts[i].set(v / c.budget, i * 40); $$('.tl', box)[i].innerHTML = tankLabel(c, v); });
    }));
    const more = $('.js-more', root);
    more.addEventListener('click', () => { const o = $('.notes', root).classList.toggle('open'); more.setAttribute('aria-expanded', o); more.textContent = o ? 'Weniger zeigen' : '1 weiterer Hinweis'; });
    flowChart($('.js-flow', root));
    treeMap($('.js-tree', root), DB.cats.map((c) => ({ n: c.name, v: c.spent })).sort((a, b) => b.v - a.v));
  },
};

const WD = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
P.buchungen = {
  title: 'Buchungen',
  html: () => `
    <header class="head"><div><h1>Buchungen</h1><p>Oktober 2026, bis zum 12.</p></div><div class="acts"><button type="button" class="btn js-csv">${icon('download')}CSV exportieren</button></div></header>
    <div class="fold js-warn"><div><section class="warnbox" role="alert">${icon('shield-alert')}<div><strong>Ungewöhnliches Ausgabeverhalten</strong><div class="sm s2">4 Ausgaben über 50 € innerhalb von 72 Stunden, vom 9. bis 11. Oktober, zusammen 289,60 €. Sie sind unten markiert.</div></div><div class="acts"><button type="button" class="btn js-me">Das war ich</button><button type="button" class="btn js-check">Buchungen prüfen</button></div></section></div></div>
    <section class="panel" aria-labelledby="dayT"><div class="ph"><h2 id="dayT">Ausgaben pro Tag</h2><p>Im Schnitt 56,62 € pro Tag ohne Fixkosten</p></div><div class="js-days"></div><p class="sm mut" style="margin-top:10px">Der 1. Oktober enthält die Fixkosten (1.088,98 €) und ist gekappt. Korallenrote Tage gehören zur Sicherheitswarnung.</p></section>
    <section aria-label="Filter" class="grid-f filters">
      <label class="lbl">Suche<span class="ico-in">${icon('search')}<input id="q" class="in" type="search" placeholder="Beschreibung oder Betrag"></span></label>
      <label class="lbl">Kategorie<select id="fc" class="in"><option value="">Alle Kategorien</option>${[...DB.cats.map((c) => c.name), 'Einnahmen'].map((n) => `<option>${n.replace('&', '&amp;')}</option>`).join('')}</select></label>
      <label class="lbl">Monat<select id="fm" class="in"><option>Oktober 2026</option></select></label>
      <div class="lbl"><span>Typ</span><div class="js-type"></div></div>
    </section>
    <section class="panel" aria-label="Buchungsliste"><div class="sumline js-sum" aria-live="polite" style="margin-bottom:20px"></div><div class="txs js-list"></div></section>`,
  mount(root) {
    let type = 'alle', q = '', cat = '', rows = DB.tx.slice(), cleared = false;
    const list = $('.js-list', root), sumBox = $('.js-sum', root);
    sumBox.innerHTML = '<span><b class="c"></b> Buchungen</span><span>Einnahmen <b class="i"></b></span><span>Ausgaben <b class="o"></b></span><span>Saldo <b class="s"></b></span>';
    const render = (flip) => {
      const before = new Map($$('[data-key]', list).map((e) => [e.dataset.key, e.getBoundingClientRect().top]));
      const hit = rows.filter((r) => (type === 'alle' || (type === 'aus' ? r.a < 0 : r.a > 0)) && (!cat || r.cat === cat) && (!q || (r.t + ' ' + r.cat + ' ' + eur(Math.abs(r.a))).toLowerCase().includes(q)));
      const inc = sum(hit.filter((r) => r.a > 0).map((r) => r.a)), out = Math.abs(sum(hit.filter((r) => r.a < 0).map((r) => r.a)));
      $('.c', sumBox).textContent = hit.length; $('.i', sumBox).textContent = '+' + eur(inc); $('.o', sumBox).textContent = '−' + eur(out); $('.s', sumBox).textContent = (inc - out < 0 ? '−' : '+') + eur(Math.abs(inc - out));
      let h = '', day = 0;
      hit.forEach((r) => {
        if (r.d !== day) { day = r.d; const ex = -sum(hit.filter((x) => x.d === day && x.a < 0).map((x) => x.a)); h += `<div class="day" data-key="d${day}"><span>${WD[new Date(2026, 9, day).getDay()]}, ${day}. Oktober</span><span>${ex ? '−' + eur(ex) : ''}</span></div>`; }
        const f = r.flag && !cleared;
        h += `<div class="tx ${f ? 'flag' : ''}" data-key="t${r.id}"><span class="ic">${icon(CAT_ICON[r.cat])}</span><div class="t"><span>${r.t}</span>${r.rec ? `<span class="tag">${icon('repeat')}monatlich</span>` : ''}${r.receipt ? `<span class="tag">${icon('receipt-text')}Beleg</span>` : ''}${f ? `<span class="tag hot">${icon('shield-alert')}auffällig</span>` : ''}</div><span class="c sm s2">${r.cat}</span><span class="amt ${r.a > 0 ? 'in-c' : ''}">${r.a > 0 ? '+' : '−'}${eur(Math.abs(r.a))}</span><span class="a"><button type="button" class="ib" data-edit="${r.id}" aria-label="${r.t} bearbeiten">${icon('pencil')}</button><button type="button" class="ib" data-del="${r.id}" aria-label="${r.t} löschen">${icon('trash-2')}</button></span></div>`;
      });
      list.innerHTML = h || `<div class="empty"><strong>Keine Buchung passt zu diesem Filter.</strong><span class="s2">Suche nach einem anderen Wort oder zeige wieder alle Buchungen.</span><button type="button" class="btn js-reset">Filter zurücksetzen</button></div>`;
      if (flip && !reduced()) $$('[data-key]', list).forEach((e) => {
        const was = before.get(e.dataset.key);
        if (was === undefined) e.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.23,1,.32,1)' });
        else { const dy = was - e.getBoundingClientRect().top; if (dy && Math.abs(dy) < 1400) e.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.23,1,.32,1)' }); }
      });
    };
    const ty = seg($('.js-type', root), [['alle', 'Alle'], ['aus', 'Ausgaben'], ['ein', 'Einnahmen']], 'alle', (v) => { type = v; render(true); });
    $('#q', root).addEventListener('input', (e) => { q = e.target.value.trim().toLowerCase(); render(false); });
    $('#fc', root).addEventListener('change', (e) => { cat = e.target.value; render(true); });
    list.addEventListener('click', (e) => {
      if (e.target.closest('.js-reset')) { type = 'alle'; q = cat = ''; $('#q', root).value = ''; $('#fc', root).value = ''; ty.set('alle'); return render(true); }
      const del = e.target.closest('[data-del]'), ed = e.target.closest('[data-edit]');
      if (ed) return Quick.open(rows.find((x) => x.id === +ed.dataset.edit));
      if (!del) return;
      const i = rows.findIndex((x) => x.id === +del.dataset.del), r = rows[i];
      rows.splice(i, 1);
      render(true);
      Toast(`„${r.t}“ gelöscht`, 'Rückgängig', () => { rows.splice(i, 0, r); if (list.isConnected) render(true); });
    });
    $('.js-me', root).addEventListener('click', () => { $('.js-warn', root).classList.add('shut'); cleared = true; render(false); bars(); Toast('Warnung bestätigt', 'Rückgängig', () => { if (!list.isConnected) return; cleared = false; $('.js-warn', root).classList.remove('shut'); render(false); bars(); }); });
    $('.js-check', root).addEventListener('click', () => { const t = $('.tx.flag', list); t && t.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' }); });
    $('.js-csv', root).addEventListener('click', (e) => busy(e.currentTarget, 'Wird erstellt', 'CSV fertig'));
    const dayBox = $('.js-days', root);
    dayBox.innerHTML = '<div class="plot"></div>';
    let again;
    const drawDays = (w, first) => {
      const H = 170, B = 26, L = 34, CAP = 150, step = (w - L) / 31, bw = Math.min(20, step * 0.62), base = H - B, Y = (v) => base - v / CAP * (base - 10);
      let g = '';
      [0, 50, 100, 150].forEach((v) => { g += Ln(L, Y(v), w, Y(v), 'stroke="var(--line)"') + T(L - 8, Y(v) + 5, v, 'text-anchor="end"'); });
      for (let d = 1; d <= 31; d++) {
        const v = DB.oct[d - 1] || 0, cx = L + step * (d - 0.5), hot = !cleared && d >= 9 && d <= 11;
        g += `<g data-tip="${d}. Oktober|${v ? eur(v) : 'noch keine Buchungen'}"><rect x="${cx - step / 2}" y="0" width="${step}" height="${base}" fill="transparent"/>${v ? `<path class="${first ? 'grow' : ''}" style="animation-delay:${d * 22}ms" d="${colPath(cx - bw / 2, bw, Y(Math.min(v, CAP)), base, 3)}" fill="${hot ? 'var(--alert)' : 'var(--data)'}"/>${v > CAP ? `<path d="M${cx - bw / 2 - 3} 22l${bw + 6} -7" stroke="var(--panel)" stroke-width="5"/>` : ''}` : `<rect x="${cx - bw / 2}" y="${base - 3}" width="${bw}" height="3" fill="var(--raised)"/>`}</g>`;
        if ([1, 8, 15, 22, 31].includes(d)) g += T(cx, H - 5, d + '.', 'text-anchor="middle"');
      }
      dayBox.firstChild.innerHTML = svg(w, H, g, 'role="img" aria-label="Ausgaben pro Tag im Oktober bis zum 12., höchster Tag ohne Fixkosten: 11. Oktober mit 129,20 Euro"');
    };
    const bars = () => again && again();
    again = fit(dayBox.firstChild, drawDays);
    render(false);
  },
};

/* The capture form lives on its own page and, on phones, in the drawer. */
const TEMPLATES = [['Wocheneinkauf', 'Lebensmittel', 65], ['Bäckerei', 'Lebensmittel', 12.5], ['Tanken', 'Mobilität', 70], ['Mittagessen', 'Freizeit', 9.9]];
const captureForm = (id) => `
  <div class="js-kind"></div>
  <label class="lbl" for="${id}amt">Betrag<span class="amount"><input id="${id}amt" inputmode="decimal" value="24,50" autocomplete="off"><span aria-hidden="true">€</span></span></label>
  <div><div class="lbl" id="${id}cl" style="margin-bottom:8px">Kategorie</div><div class="chips js-cats" role="radiogroup" aria-labelledby="${id}cl"></div></div>`;
const captureRest = (id) => `
  <div class="grid-f"><label class="lbl">Datum<input id="${id}date" class="in" type="date" value="2026-10-12"></label><label class="lbl">Beschreibung<input id="${id}desc" class="in" placeholder="z. B. Kinokarten" autocomplete="off"></label></div>`;
function wireCapture(root, id, onChange) {
  const st = { kind: 'aus', cat: 'Freizeit', amount: 24.5 };
  const amt = $(`#${id}amt`, root), cats = $('.js-cats', root);
  let pick = () => {};
  const names = () => (st.kind === 'aus' ? DB.cats.map((c) => c.name) : ['Gehalt', 'Nebenjob', 'Sonstige Einnahme']);
  const draw = () => {
    cats.innerHTML = names().map((n) => `<button type="button" role="radio" class="chip" data-v="${n}" aria-checked="${n === st.cat}">${icon(CAT_ICON[n])}${n}</button>`).join('');
    pick = radios(cats, (v) => { st.cat = v; onChange(st); });
  };
  const kind = seg($('.js-kind', root), [['aus', 'Ausgabe'], ['ein', 'Einnahme']], 'aus', (v) => { st.kind = v; st.cat = names()[v === 'aus' ? 3 : 0]; draw(); onChange(st); });
  amt.addEventListener('input', () => { st.amount = parseEur(amt.value); onChange(st); });
  amt.addEventListener('focus', () => amt.select());
  draw();
  onChange(st);
  return {
    st,
    fill(v) {
      const k = v.kind || 'aus';
      if (k !== st.kind) { st.kind = k; kind.set(k); st.cat = v.cat; draw(); }
      if (v.cat) pick(v.cat);
      if (v.amount != null) { st.amount = v.amount; amt.value = eur(v.amount).replace(/\s?€/, '').trim(); }
      if (v.desc != null) $(`#${id}desc`, root).value = v.desc;
      onChange(st);
    },
  };
}
const impactOf = (st) => {
  const c = catOf(st.cat);
  if (!c) return null;
  const after = c.spent + st.amount, left = c.budget - after;
  return { c, after, left, over: left < -0.004, txt: left >= -0.004 ? `noch ${eur(Math.max(0, left))} frei` : `${eur(-left)} über Budget` };
};

P.erfassen = {
  title: 'Buchung erfassen',
  html: () => `
    <header class="head"><div><h1>Buchung erfassen</h1><p>Ausgabe oder Einnahme nachtragen</p></div></header>
    <div class="g2 w">
      <form class="panel stack" style="gap:22px" aria-label="Neue Buchung">${captureForm('e')}${captureRest('e')}
        <div class="lbl"><span>Wiederholung</span><div class="js-rec"></div><span class="js-rect s2" style="font-weight:400;min-height:1lh"></span></div>
        <label class="lbl">Notiz, optional<textarea id="enote" class="in" rows="2" placeholder="Wofür war das?"></textarea></label>
        <div class="acts form-acts" style="justify-content:flex-end"><a class="btn" href="#uebersicht">Abbrechen</a><button type="button" class="btn js-again">Speichern und weitere erfassen</button><button type="submit" class="btn p">Speichern</button></div>
      </form>
      <div class="stack" style="gap:24px">
        <section class="panel" aria-labelledby="impT"><div class="ph"><h2 id="impT">Wirkung auf <span class="js-cn">Freizeit</span></h2></div>
          <div class="impact js-imp"><div class="tank"><div class="mk"></div></div><dl><dt>Bisher</dt><dd class="js-sp"></dd><dt>Diese Buchung</dt><dd class="js-nw"></dd><dt>Budget</dt><dd class="js-bd"></dd><dd class="after js-af"></dd></dl></div>
          <p class="s2 js-inc" hidden>Einnahmen erhöhen deinen Saldo. Dein Budget bleibt unverändert.</p>
        </section>
        <section class="panel stack" aria-labelledby="belT"><h2 id="belT">Beleg hinzufügen</h2>
          <label class="drop js-drop">${icon('scan-line')}<strong>Foto oder PDF hier ablegen</strong><span class="sm mut">oder klicken zum Hochladen, bis 10 MB</span><input class="vh" id="efile" type="file" accept="image/*,application/pdf"></label>
          <div class="scan js-scan"><div class="slip" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><span class="beam"></span></div><div class="res"><strong class="sm">beleg_rewe_12-10.jpg</strong><span class="sm s2">REWE, 12.10.2026, 64,30 €, Lebensmittel</span><button type="button" class="btn js-take">Werte übernehmen</button></div></div>
        </section>
      </div>
    </div>
    <section class="panel" aria-labelledby="tplT"><div class="ph"><h2 id="tplT">Vorlagen</h2><button type="button" class="btn js-savetpl">Aktuelle Eingabe als Vorlage speichern</button></div><div class="tpls js-tpls"></div></section>
    <section class="panel" aria-labelledby="bulkT"><div class="ph"><h2 id="bulkT">Monatserfassung für September</h2><p>Mehrere Buchungen auf einmal nachtragen, mit Tab von Feld zu Feld</p></div>
      <div class="x"><div class="bulk js-bulk"><div class="hd"><span>Datum</span><span>Beschreibung</span><span>Kategorie</span><span>Betrag in €</span><span>Monatlich</span></div></div></div>
      <div class="acts" style="justify-content:space-between;margin-top:16px"><button type="button" class="btn js-add">${icon('plus')}Zeile hinzufügen</button><button type="button" class="btn p js-bsave">4 Buchungen speichern</button></div>
    </section>`,
  mount(root) {
    const t = $('.impact .tank', root);
    new ResizeObserver(() => { $('.mk', t).style.transform = `translateY(${(t.clientHeight * (1 - 1 / 1.6) - 1).toFixed(1)}px)`; }).observe(t);
    const tk = tank(t, { level: 1.1575, from: 1.1575, max: 1.6 });
    const cap = wireCapture(root, 'e', (st) => {
      const im = impactOf(st);
      $('.js-imp', root).hidden = !im; $('.js-inc', root).hidden = !!im;
      $('.js-cn', root).textContent = st.cat;
      if (!im) return;
      $('.js-sp', root).textContent = eur(im.c.spent); $('.js-nw', root).textContent = '+' + eur(st.amount); $('.js-bd', root).textContent = eur(im.c.budget);
      const af = $('.js-af', root);
      af.textContent = im.txt; af.classList.toggle('alert-t', im.over);
      tk.set(Math.min(im.after / im.c.budget, 1.57));
    });
    const recs = { e: '', w: 'jede Woche', m: 'jeden Monat', q: 'jedes Quartal', j: 'jedes Jahr' };
    seg($('.js-rec', root), [['e', 'Einmalig'], ['w', 'Woche'], ['m', 'Monat'], ['q', 'Quartal'], ['j', 'Jahr']], 'e', (v) => { $('.js-rect', root).textContent = recs[v] ? `Wird ${recs[v]} automatisch gebucht, zuerst am gewählten Datum.` : ''; });
    const save = (stay) => { const { st } = cap; if (!st.amount) { $('#eamt', root).focus(); return Toast('Trage zuerst einen Betrag ein.'); } Toast(`${eur(st.amount)} in ${st.cat} gespeichert`, 'Rückgängig', () => {}); if (stay) { cap.fill({ amount: 0, desc: '' }); $('#eamt', root).focus(); } else location.hash = 'uebersicht'; };
    $('form', root).addEventListener('submit', (e) => { e.preventDefault(); save(false); });
    $('.js-again', root).addEventListener('click', () => save(true));
    const scan = $('.js-scan', root), run = () => { scan.classList.remove('run'); scan.getBoundingClientRect(); scan.classList.add('run'); setTimeout(() => scan.classList.remove('run'), reduced() ? 0 : 1300); };
    const drop = $('.js-drop', root);
    ['dragover', 'dragenter'].forEach((n) => drop.addEventListener(n, (e) => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((n) => drop.addEventListener(n, (e) => { e.preventDefault(); drop.classList.remove('over'); if (n === 'drop') run(); }));
    $('#efile', root).addEventListener('change', run);
    $('.js-take', root).addEventListener('click', () => { cap.fill({ cat: 'Lebensmittel', amount: 64.3, desc: 'REWE Wocheneinkauf' }); Toast('Werte aus dem Beleg übernommen'); });
    const tpls = TEMPLATES.slice(), tb = $('.js-tpls', root);
    const drawT = () => { tb.innerHTML = ''; tpls.forEach(([n, c, a], i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'tpl' + (i > 3 ? ' rowin' : ''); b.innerHTML = `<span class="ic">${icon(CAT_ICON[c])}</span><b></b><span>${c}, ${eur(a)}</span>`; $('b', b).textContent = n; b.onclick = () => { cap.fill({ cat: c, amount: a, desc: n }); $('#eamt', root).scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' }); }; tb.append(b); }); };
    drawT();
    $('.js-savetpl', root).addEventListener('click', () => { const { st } = cap; if (st.kind !== 'aus') return Toast('Vorlagen gibt es für Ausgaben.'); tpls.push([$('#edesc', root).value.trim() || st.cat, st.cat, st.amount]); drawT(); Toast('Vorlage gespeichert', 'Rückgängig', () => { tpls.pop(); if (tb.isConnected) drawT(); }); });
    const bulk = $('.js-bulk', root), opts = DB.cats.map((c) => `<option>${c.name.replace('&', '&amp;')}</option>`).join('');
    const add = (d = '', tx = '', c = 'Lebensmittel', a = '', r = false, anim) => { const e = document.createElement('div'); if (anim) e.className = 'rowin'; e.innerHTML = `<input class="in" aria-label="Datum" placeholder="TT.MM." value="${d}"><input class="in" aria-label="Beschreibung" value="${tx}"><select class="in" aria-label="Kategorie">${opts}</select><input class="in" aria-label="Betrag in Euro" inputmode="decimal" placeholder="0,00" value="${a}" style="text-align:right"><input type="checkbox" aria-label="Monatlich wiederkehrend" ${r ? 'checked' : ''}>`; $('select', e).value = c; bulk.append(e); $('.js-bsave', root).textContent = `${bulk.children.length - 1} Buchungen speichern`; return e; };
    add('02.09.', 'REWE', 'Lebensmittel', '58,20'); add('05.09.', 'Netflix', 'Abos & Verträge', '13,99', true); add('06.09.', 'Zahnreinigung', 'Gesundheit', '90,00'); add('08.09.', 'Tankstelle', 'Mobilität', '66,10');
    $('.js-add', root).addEventListener('click', () => $('input', add('', '', 'Lebensmittel', '', false, true)).focus());
    $('.js-bsave', root).addEventListener('click', (e) => busy(e.currentTarget, 'Wird gespeichert', 'Gespeichert'));
  },
};
