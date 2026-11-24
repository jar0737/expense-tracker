/* Budgets, Auswertung, Prognose, Sparziele, Konto, Anmelden */
P.budgets = {
  title: 'Budgets',
  html: () => `
    <header class="head"><div><h1>Budgets</h1><p>Oktober 2026</p></div><div class="pop-w"><button type="button" class="btn js-what" aria-expanded="false" aria-controls="what">${icon('info')}Was ist ein Budget?</button><div class="popo s2" id="what">Der Betrag, den du pro Monat für eine Kategorie einplanst. Was am Monatsende übrig bleibt, fließt automatisch in deine Sparziele.</div></div></header>
    <section class="panel" aria-labelledby="allocT">
      <div class="ph" style="align-items:center"><div><h2 id="allocT">So ist dein Monatsbudget verteilt</h2><p><span class="js-tot" style="color:var(--text);font-weight:600"></span></p></div>
        <label class="lbl" style="width:min(320px,100%)"><span>Warnung ab <b class="js-thr">80 %</b> Auslastung</span><input id="thr" type="range" min="50" max="100" step="5" value="80"></label></div>
      <div class="mekko js-mek"></div><div class="mlabels js-ml" aria-hidden="true"></div>
      <p class="sm mut">Die Breite zeigt das Budget, der Füllstand das Ausgegebene. Durchgezogene Linie: 100 %. Gestrichelte Linie: deine Warnschwelle.</p>
    </section>
    <div class="fold js-reco"><div><section class="panel reco" aria-labelledby="recoT"><div class="stack"><h2 id="recoT" style="font-size:var(--t-xl)">40 € von Sonstiges zu Freizeit verschieben</h2><p class="s2">Freizeit lag in 3 der letzten 6 Monate über Budget. Sonstiges nutzt im Schnitt nur 55 %. Dein Gesamtbudget bleibt gleich. Gilt ab November.</p><div class="acts"><button type="button" class="btn p js-take">Übernehmen</button><button type="button" class="btn js-adj">Anpassen</button><button type="button" class="btn js-ign">Ignorieren</button></div></div>
      <div><h3 style="margin-bottom:12px">Auslastung in den letzten 6 Monaten</h3><div class="heat js-heat" role="table" aria-label="Auslastung je Monat für Freizeit und Sonstiges in Prozent"></div><p class="sm mut" style="margin-top:12px">Werte in Prozent. Koralle: über 100 %.</p></div></section></div></div>
    <section class="panel" aria-labelledby="catT"><div class="ph"><h2 id="catT">Kategorien</h2><p>Änderungen am Budget siehst du oben sofort im Füllstand</p></div>
      <table class="tbl stk"><thead><tr><th>Kategorie</th><th class="r">Budget in €</th><th class="r">Ausgegeben</th><th style="width:26%">Auslastung</th><th>Status</th><th><span class="vh">Aktionen</span></th></tr></thead><tbody class="js-body"></tbody></table></section>
    <section class="panel stack" aria-labelledby="newT"><h2 id="newT">Neue Kategorie</h2><form class="stack js-new" novalidate><div class="grid-f"><label class="lbl">Name<input id="nname" class="in" placeholder="z. B. Haustier" autocomplete="off"><span class="err" role="alert"></span></label><label class="lbl">Monatliches Budget<input id="nbud" class="in" inputmode="decimal" placeholder="0,00 €"></label></div><div><div class="lbl" id="syl" style="margin-bottom:8px">Symbol</div><div class="symb" role="radiogroup" aria-labelledby="syl">${[['paw-print', 'Tier'], ['baby', 'Kind'], ['plane', 'Reise'], ['gift', 'Geschenk'], ['dumbbell', 'Sport'], ['book-open', 'Buch'], ['coins', 'Geld'], ['package', 'Paket']].map(([k, l], i) => `<button type="button" role="radio" data-v="${k}" aria-label="${l}" aria-checked="${!i}">${icon(k)}</button>`).join('')}</div></div><div><button type="submit" class="btn p">Kategorie anlegen</button></div></form></section>
    <dialog class="dlg js-dlg" aria-labelledby="dlgT"><div><h2 id="dlgT"></h2><p class="s2 js-dt"></p><label class="lbl">Buchungen verschieben nach<select id="mv" class="in"></select></label><p class="sm mut js-db"></p><div class="acts"><button type="button" class="btn" data-close>Abbrechen</button><button type="button" class="btn js-hold"></button></div></div></dialog>`,
  mount(root) {
    const cats = DB.cats.map((c) => ({ ...c, w: c.budget })), mek = $('.js-mek', root), ml = $('.js-ml', root), body = $('.js-body', root);
    let thr = DB.thr, tks = [], W = 0;
    const MAX = 1.3, pos = (l, h) => `translateY(${(h * (1 - l / MAX) - 1).toFixed(1)}px)`;
    const lay = () => {
      W = mek.clientWidth;
      const gap = parseFloat(getComputedStyle(mek).columnGap) || 4, tot = sum(cats.map((c) => c.w)) || 1;
      let x = 0;
      $$('.tank', mek).forEach((el, i) => {
        const w = cats[i].w / tot * (W - gap * (cats.length - 1));
        el.style.width = w + 'px';
        const lab = ml.children[i];
        lab.style.transform = `translateX(${x.toFixed(1)}px)`;
        lab.querySelector('b').hidden = w < 84; lab.querySelector('.bv').hidden = w < 44;
        x += w + gap;
      });
    };
    const marks = () => $$('.tank', mek).forEach((el) => { $('.mk:not(.th)', el).style.transform = pos(1, el.clientHeight); $('.th', el).style.transform = pos(thr / 100, el.clientHeight); });
    const head = () => { const t = sum(cats.map((c) => c.budget)), d = BUDGET - t; $('.js-tot', root).textContent = Math.abs(d) < 0.005 ? '2.100,00 € vollständig verteilt' : d > 0 ? `${eur(t)} verteilt, ${eur(d)} frei` : `${eur(t)} verteilt, ${eur(-d)} mehr als geplant`; };
    const status = () => $$('tr', body).forEach((tr, i) => {
      const c = cats[i], s = catStatus(c.spent, c.budget, thr);
      $('.js-st', tr).innerHTML = statHtml(s); $('.js-p', tr).textContent = Math.round(s.p) + ' %';
      const [a, b, th] = $$('.trk > *', tr);
      a.style.setProperty('--v', Math.min(1, s.p / 100) / MAX); b.style.setProperty('--v', 1 / MAX); th.style.setProperty('--v', thr / 100 / MAX);
      $('.js-ov', tr).style.setProperty('--v', Math.max(0, Math.min(s.p / 100, MAX) - 1) / MAX);
    });
    const build = (from) => {
      mek.innerHTML = cats.map((c) => `<div class="tank" role="img" aria-label="${c.name}: Budget ${eur0(c.budget)}, ${Math.round(c.spent / c.budget * 100)} Prozent ausgegeben" data-tip="${c.name}|${eur(c.spent)} von ${eur0(c.budget)}, ${Math.round(c.spent / c.budget * 100)} %"><div class="mk th"></div><div class="mk"></div></div>`).join('');
      ml.innerHTML = cats.map((c) => `<div class="ml">${icon(CAT_ICON[c.name] || c.icon)}<b>${c.name}</b><span class="bv">${eur0(c.budget)}</span></div>`).join('');
      tks = $$('.tank', mek).map((el, i) => { const l = Math.min(cats[i].spent / cats[i].budget || 0, MAX); return tank(el, { level: l, from: from ?? l, delay: 100 + i * 50 }); });
      body.innerHTML = cats.map((c, i) => `<tr><td><span class="cat">${icon(CAT_ICON[c.name] || c.icon)}${c.name}</span></td><td class="r"><input class="in" style="width:116px;text-align:right" inputmode="decimal" aria-label="Budget ${c.name} in Euro" data-b="${i}" value="${eur(c.budget).replace(/\s?€/, '')}"></td><td class="r" data-l="Ausgegeben">${eur(c.spent)}</td><td class="full"><div style="display:grid;grid-template-columns:minmax(0,1fr) 52px;gap:12px;align-items:center"><div class="trk"><i></i><u></u><u class="th"></u><span style="position:absolute;inset:0;transform:translateX(${(100 / MAX).toFixed(2)}%)"><i class="al js-ov"></i></span></div><span class="js-p r"></span></div></td><td class="js-st"></td><td class="r"><button type="button" class="ib" data-del="${i}" aria-label="${c.name} löschen">${icon('trash-2')}</button></td></tr>`).join('');
      lay(); marks(); head(); status();
    };
    build(store.get('mek') ? null : 0);
    store.set('mek', '1');
    new ResizeObserver(() => { lay(); marks(); }).observe(mek);
    $('#thr', root).addEventListener('input', (e) => { thr = +e.target.value; $('.js-thr', root).textContent = thr + ' %'; marks(); status(); });
    let stop;
    body.addEventListener('input', (e) => {
      const i = e.target.dataset.b;
      if (i === undefined) return;
      const c = cats[i], from = cats.map((x) => x.w);
      c.budget = Math.max(1, parseEur(e.target.value));
      tks[i].set(Math.min(c.spent / c.budget, MAX));
      ml.children[i].querySelector('.bv').textContent = eur0(c.budget);
      stop && stop();
      stop = tween(420, (p) => { cats.forEach((x, k) => { x.w = from[k] + (x.budget - from[k]) * p; }); lay(); });
      head(); status();
    });
    const dlg = $('.js-dlg', root);
    wireDialog(dlg);
    body.addEventListener('click', (e) => {
      const b = e.target.closest('[data-del]');
      if (!b) return;
      const i = +b.dataset.del, c = cats[i], n = { 'Gesundheit': 15 }[c.name] || DB.tx.filter((t) => t.cat === c.name).length;
      $('#dlgT', dlg).textContent = `Kategorie ${c.name} löschen?`;
      $('.js-dt', dlg).textContent = n ? `${n} Buchungen sind dieser Kategorie zugeordnet. Wähle, wohin sie verschoben werden.` : 'Dieser Kategorie ist keine Buchung zugeordnet.';
      $('.js-db', dlg).textContent = `Das Budget von ${eur(c.budget)} wird frei und kann neu verteilt werden.`;
      $('#mv', dlg).innerHTML = cats.filter((x) => x !== c).map((x) => `<option>${x.name.replace('&', '&amp;')}</option>`).join('');
      const old = $('.js-hold', dlg), h = old.cloneNode(false);
      old.replaceWith(h); h.className = 'btn js-hold';
      holdButton(h, 'Zum Löschen gedrückt halten', () => { closeDialog(dlg); cats.splice(i, 1); build(); Toast(`${c.name} gelöscht, Buchungen verschoben`, 'Rückgängig', () => { cats.splice(i, 0, c); if (mek.isConnected) build(); }); });
      openDialog(dlg);
    });
    $('.js-heat', root).innerHTML = '<span></span>' + ['Mai', 'Juni', 'Juli', 'Aug.', 'Sep.', 'Okt.'].map((m) => `<span class="hd" role="columnheader">${m}</span>`).join('') + [['Freizeit', [92, 104, 88, 121, 97, 116]], ['Sonstiges', [64, 52, 74, 58, 58, 24]]].map(([n, v]) => `<span role="rowheader">${n}</span>` + v.map((x) => `<span role="cell" class="c ${x > 100 ? 'over' : x >= 85 ? 'h4' : x >= 65 ? 'h3' : x >= 45 ? 'h2' : 'h1'}">${x}</span>`).join('')).join('');
    const reco = $('.js-reco', root), shut = (msg) => { reco.classList.add('shut'); Toast(msg, 'Rückgängig', () => reco.classList.remove('shut')); };
    $('.js-take', root).addEventListener('click', () => shut('Ab November: Freizeit 240 €, Sonstiges 120 €'));
    $('.js-ign', root).addEventListener('click', () => shut('Empfehlung 3 Monate lang ausgeblendet'));
    $('.js-adj', root).addEventListener('click', () => { const f = $('[data-b="3"]', body); f.focus(); f.select(); });
    const what = $('.js-what', root), pop = $('#what', root), set = (o) => { pop.classList.toggle('open', o); what.setAttribute('aria-expanded', o); };
    what.addEventListener('click', () => set(!pop.classList.contains('open')));
    root.addEventListener('keydown', (e) => e.key === 'Escape' && set(false));
    root.addEventListener('pointerdown', (e) => { if (!e.target.closest('.pop-w')) set(false); });
    let sym = 'paw-print';
    radios($('.symb', root), (v) => { sym = v; });
    $('.js-new', root).addEventListener('submit', (e) => {
      e.preventDefault();
      const n = $('#nname', root), name = n.value.trim().replace(/[<>&"]/g, ''), err = $('.err', e.target);
      n.setAttribute('aria-invalid', !name);
      err.textContent = name ? '' : 'Gib der Kategorie einen Namen.';
      if (!name) return n.focus();
      const b = parseEur($('#nbud', root).value) || 50;
      cats.push({ name, budget: b, spent: 0, w: b, icon: sym });
      build();
      e.target.reset();
      Toast(`Kategorie ${name} angelegt`, 'Rückgängig', () => { cats.pop(); if (mek.isConnected) build(); });
    });
  },
};

P.auswertung = {
  title: 'Auswertung',
  html: () => `
    <header class="head"><div><h1>Auswertung</h1><p class="js-range"></p></div><div class="acts"><div class="js-per" aria-label="Zeitraum"></div></div></header>
    <p class="s2 js-nod" hidden>Für 24 Monate fehlen noch Daten. Angezeigt werden alle Monate seit Beginn der Erfassung im November 2025.</p>
    <dl class="facts" aria-label="Kennzahlen"><div><dt>September</dt><dd class="num">1.787,60 €</dd><dd class="n">163,40 € weniger als im August</dd></div><div><dt>Durchschnitt pro Monat</dt><dd class="num js-avg"></dd><dd class="n">abgeschlossene Monate</dd></div><div><dt>Teuerster Monat</dt><dd class="num js-max"></dd><dd class="n js-maxn"></dd></div><div><dt>Ins Sparziel übertragen</dt><dd class="num js-sav"></dd><dd class="n">ungenutztes Budget im Zeitraum</dd></div></dl>
    <section class="panel" aria-labelledby="monT"><div class="ph"><h2 id="monT">Ausgaben pro Monat</h2><ul class="leg"><li><span class="k"></span>im Budget</li><li><span class="k al"></span>über Budget</li><li><span class="k hat"></span>laufender Monat</li></ul></div><div class="js-col"></div></section>
    <div class="g2 w">
      <section class="panel" aria-labelledby="calT"><div class="ph"><h2 id="calT">Ausgaben pro Tag im September</h2><p>ohne Fixkosten, in Euro</p></div><div class="cal js-cal" role="img" aria-label="Kalender der täglichen Ausgaben im September. Die höchsten Tage liegen am Wochenende."></div><div class="ramp" aria-hidden="true">0 €<i class="h0"></i><i class="h1"></i><i class="h2"></i><i class="h3"></i><i class="h4"></i>80 € und mehr</div></section>
      <section class="panel" aria-labelledby="wdT"><div class="ph"><h2 id="wdT">Durchschnitt nach Wochentag</h2><p>September, ohne Fixkosten</p></div><div class="js-wd"></div><p class="s2 sm" style="margin-top:16px">Am Wochenende gibst du fast viermal so viel aus wie unter der Woche, vor allem sonntags für Freizeit.</p></section>
    </div>
    <div class="g2">
      <section class="panel" aria-labelledby="chT"><div class="ph"><h2 id="chT">Veränderung nach Kategorie</h2><p>September gegenüber August</p></div><div class="js-ch"></div><ul class="leg" style="margin-top:14px"><li><span class="k"></span>weniger ausgegeben</li><li><span class="k up"></span>mehr ausgegeben</li></ul></section>
      <section class="panel" aria-labelledby="detT"><div class="ph"><h2 id="detT">Monate im Detail</h2></div><div class="x" tabindex="0" role="region" aria-label="Monate im Detail, seitlich verschiebbar"><table class="tbl"><thead><tr><th>Monat</th><th class="r">Einnahmen</th><th class="r">Ausgaben</th><th class="r">Saldo</th><th class="r">Übertrag</th></tr></thead><tbody class="js-det"></tbody></table></div></section>
    </div>`,
  mount(root) {
    const col = columns($('.js-col', root), { H: 290, max: 2400, ticks: [0, 800, 1600, 2400], line: BUDGET, lineText: 'Budget 2.100 €' });
    const show = (p, now) => {
      const win = DB.months.slice(-Math.min(p, 12)), done = win.slice(0, -1), hi = done.reduce((a, m) => (m[2] > a[2] ? m : a));
      $('.js-range', root).textContent = `${win[0][1]} bis ${win.at(-1)[1]}`;
      $('.js-nod', root).hidden = p <= 12;
      roll($('.js-avg', root), eur(sum(done.map((m) => m[2])) / done.length), now); roll($('.js-max', root), eur(hi[2]), now); $('.js-maxn', root).textContent = hi[1]; roll($('.js-sav', root), eur(sum(done.map((m) => Math.max(0, BUDGET - m[2])))), now);
      col.set(win.map((m, i) => { const open = i === win.length - 1, d = m[2] - BUDGET, t = open ? 'Monat läuft noch' : d > 0 ? `${eur(d)} über Budget` : `${eur(-d)} unter Budget`; return { v: m[2], l: m[0], open, tip: `${m[1]}|${eur(m[2])}, ${t}`, aria: `${m[1]}: ${eur(m[2])}, ${t}` }; }));
      $('.js-det', root).innerHTML = win.slice().reverse().map((m, i) => { const r = Math.max(0, BUDGET - m[2]); return `<tr><td style="white-space:nowrap">${m[1]}${i ? '' : ', laufend'}</td><td class="r">${eur(m[3])}</td><td class="r">${eur(m[2])}</td><td class="r">+${eur(m[3] - m[2])}</td><td class="r ${i && r ? '' : 'mut'}">${i ? (r ? '+' + eur(r) : eur(0)) : 'offen'}</td></tr>`; }).join('');
    };
    seg($('.js-per', root), [3, 6, 12, 24].map((n) => [n, n + (innerWidth < 500 ? ' Mon.' : ' Monate')]), 6, (v) => show(+v));
    show(6, true);
    const wd = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'], sep = DB.sepVar, lev = (v) => (v >= 80 ? 4 : v >= 50 ? 3 : v >= 25 ? 2 : v >= 8 ? 1 : 0);
    $('.js-cal', root).innerHTML = wd.map((d) => `<span>${d}</span>`).join('') + '<div></div>' + sep.map((v, i) => `<div class="cell h${lev(v)}" data-tip="${i + 1}. September|${eur(v)}"><span>${i + 1}</span><b>${Math.round(v)}</b></div>`).join('');
    const tot = Array(7).fill(0), cnt = Array(7).fill(0);
    sep.forEach((v, i) => { const k = (i + 1) % 7; tot[k] += v; cnt[k]++; });
    const av = tot.map((t, i) => t / cnt[i]), mx = Math.max(...av);
    const grow = (sel) => { const is = $$(sel, root); is.forEach((b, i) => { const v = b.style.getPropertyValue('--v'); b.style.setProperty('--v', 0); b.style.transitionDelay = i * 40 + 'ms'; requestAnimationFrame(() => requestAnimationFrame(() => b.style.setProperty('--v', v))); }); };
    $('.js-wd', root).innerHTML = av.map((v, i) => `<div class="hb" style="grid-template-columns:32px minmax(0,1fr) 56px"><span class="s2">${wd[i]}</span><div class="trk"><i style="--v:${(v / mx).toFixed(3)}"></i></div><span class="v">${eur0(v)}</span></div>`).join('');
    $('.js-ch', root).innerHTML = [['Freizeit', 18], ['Mobilität', 9], ['Wohnen', 0], ['Abos & Verträge', 0], ['Lebensmittel', -6], ['Gesundheit', -22], ['Sonstiges', -35]].map(([n, v]) => `<div class="hb"><span class="cat">${icon(CAT_ICON[n])}${n}</span><div style="display:grid;grid-template-columns:1fr 1fr;gap:2px"><div class="trk"><i style="--v:${v < 0 ? -v / 40 : 0};transform-origin:100% 50%"></i></div><div class="trk"><i class="up" style="--v:${v > 0 ? v / 40 : 0}"></i></div></div><span class="v">${v === 0 ? '±0 %' : (v > 0 ? '+' : '−') + Math.abs(v) + ' %'}</span></div>`).join('');
    if (!reduced()) grow('.js-wd i, .js-ch i');
  },
};

P.prognose = {
  title: 'Prognose',
  html: () => `
    <header class="head"><div><h1>Prognose</h1><p>Hochgerechnet aus den letzten 12 Monaten und deinen wiederkehrenden Buchungen</p></div><div class="acts"><div class="js-hor" aria-label="Prognosezeitraum"></div></div></header>
    <section class="field" aria-labelledby="fanH"><div class="ph"><div><h2 id="fanH" class="js-h" style="font:700 var(--t-3xl)/1 var(--f-display)"></h2><p class="s2 js-s" style="margin-top:10px;font-size:var(--t-md);color:var(--on-field-2);max-width:64ch"></p></div></div><div class="js-fan"></div><ul class="leg" style="margin-top:12px"><li><span class="k ln"></span>Notgroschen, wahrscheinlicher Verlauf</li><li><span class="k" style="background:var(--field-fill);outline:1px solid var(--field-line)"></span>Spanne</li></ul></section>
    <dl class="facts three"><div><dt>Erwartete Ausgaben</dt><dd class="num js-e"></dd><dd class="n js-ea"></dd></div><div><dt>Monate über Budget</dt><dd class="num js-o"></dd><dd class="n js-on"></dd></div><div><dt>Sparsumme aller Ziele am Ende</dt><dd class="num js-z"></dd><dd class="n">heute 3.620,00 €</dd></div></dl>
    <section class="panel" aria-labelledby="expT"><div class="ph"><h2 id="expT">Erwartete Ausgaben pro Monat</h2><ul class="leg"><li><span class="k"></span>im Budget</li><li><span class="k al"></span>über Budget</li><li><span class="k ln" style="width:2px;height:14px"></span>mögliche Spanne</li></ul></div><div class="js-col"></div></section>
    <div class="g2 w">
      <section class="panel" aria-labelledby="recT"><div class="ph"><h2 id="recT">Empfehlungen je Kategorie</h2><p>Prognose pro Monat gegenüber dem Budget</p></div><table class="tbl stk"><thead><tr><th>Kategorie</th><th style="width:34%">Budget und Prognose</th><th class="r">Differenz</th><th>Empfehlung</th></tr></thead><tbody class="js-rec"></tbody></table><div class="acts" style="margin-top:16px;justify-content:flex-end"><a class="btn" href="#budgets">Budgets öffnen</a><button type="button" class="btn p js-apply">Empfehlungen übernehmen</button></div></section>
      <section class="panel stack" aria-labelledby="exT"><h2 id="exT">Übersicht exportieren</h2><p class="s2">Eine kompakte Finanzübersicht, zum Beispiel als Nachweis für eine Kreditanfrage.</p><fieldset><legend class="vh">Inhalt</legend>${[['Einnahmen und Ausgaben, 12 Monate', 1], ['<span class="js-ht">Prognose für 12 Monate</span>', 1], ['Budgets und Kategorien', 1], ['Einzelbuchungen', 0], ['Sparziele', 0]].map(([l, c], i) => `<label class="chk"><input id="x${i}" type="checkbox" ${c ? 'checked' : ''}><span>${l}</span></label>`).join('')}</fieldset><div class="acts"><button type="button" class="btn js-pdf">${icon('file-text')}Als PDF</button><button type="button" class="btn js-csv">${icon('download')}Als CSV</button></div><p class="sm mut">Die Prognose ist eine Hochrechnung deiner bisherigen Buchungen und keine Finanzberatung.</p></section>
    </div>`,
  mount(root) {
    const GOAL = 5000, mid = [3140];
    let total = [3620];
    DB.future.forEach(([, , e]) => { const r = Math.max(0, BUDGET - e); mid.push(mid.at(-1) + r * 0.7); total.push(total.at(-1) + r); });
    const cross = mid.findIndex((v) => v >= GOAL), sp = (i) => 70 * Math.sqrt(i);
    const fan = $('.js-fan', root);
    fan.innerHTML = '<div class="plot"><div class="js-f1"></div></div>';
    const box = $('.plot', fan), H = 300;
    let dom = 12, firstDraw = true, hor = 12, stop;
    const draw = (w) => {
      const L = 46, R = 16, TOP = 30, B = 30, LO = 3000, HI = 5600;
      const X = (i) => L + i / dom * (w - L - R), Y = (v) => H - B - (v - LO) / (HI - LO) * (H - TOP - B), id = 'fanclip';
      let g = `<defs><clipPath id="${id}"><rect x="${L - 8}" y="0" width="${w - L - R + 18}" height="${H}"/></clipPath></defs>`;
      [3000, 4000, 5000].forEach((v) => { g += Ln(L, Y(v), w - R, Y(v), `stroke="${v === GOAL ? 'var(--on-field)' : 'var(--field-line)'}" ${v === GOAL ? 'stroke-width="2"' : ''}`) + T(L - 10, Y(v) + 5, num0(v), 'text-anchor="end"'); });
      g += T(L, Y(GOAL) - 9, 'Ziel 5.000 €', 'class="b"');
      const pts = mid.map((v, i) => [X(i), Y(v)]), up = mid.map((v, i) => [X(i), Y(v + sp(i))]), lo = mid.map((v, i) => [X(i), Y(v - sp(i))]).reverse();
      let m = `<path d="${poly(up.concat(lo))}Z" fill="var(--field-fill)"/><path d="${poly(pts)}" fill="none" stroke="var(--on-field)" stroke-width="3" stroke-linejoin="round"/>`;
      if (dom >= 7.9) m += Ln(X(8), TOP, X(8), H - B, 'stroke="var(--on-field)" stroke-width="1.5" stroke-dasharray="4 5"') + T(X(8) - 8, H - B - 12, 'Zieldatum 30.06.2027', 'text-anchor="end"');
      g += `<g clip-path="url(#${id})">${m}</g>`;
      g += `<circle cx="${X(0)}" cy="${Y(3140)}" r="7" fill="var(--on-field)" stroke="var(--field)" stroke-width="3"/>`;
      if (cross > 0 && cross <= dom + 0.01) g += `<circle class="${firstDraw ? 'pop' : ''}" style="animation-delay:1000ms" cx="${X(cross)}" cy="${Y(mid[cross])}" r="8" fill="var(--on-field)" stroke="var(--field)" stroke-width="3"/>`;
      const step = dom > 8 ? (w < 460 ? 4 : 2) : dom > 4 ? 2 : 1;
      for (let i = 0; i <= Math.floor(dom + 0.01); i += step) g += T(X(i), H - 6, i ? DB.future[i - 1][0] + (i >= 3 ? ' 27' : ' 26') : 'Heute', `text-anchor="${i === 0 ? 'start' : i === Math.floor(dom + 0.01) ? 'end' : 'middle'}"`);
      $('.js-f1', fan).className = 'js-f1' + (firstDraw ? ' draw' : '');
      $('.js-f1', fan).innerHTML = svg(w, H, g, `role="img" aria-label="Prognose des Notgroschens von 3.140 Euro heute bis ${num0(mid[hor])} Euro, Ziel 5.000 Euro"`);
      firstDraw = false;
    };
    const again = fit(box, draw);
    const col = columns($('.js-col', root), { H: 260, max: 2500, ticks: [0, 800, 1600, 2400], line: BUDGET, lineText: 'Budget 2.100 €', values: true });
    const show = (h, now) => {
      const win = DB.future.slice(0, h), end = mid[h], over = win.filter((x) => x[2] > BUDGET), all = sum(win.map((x) => x[2]));
      hor = h;
      if (cross > 0 && cross <= h) { $('.js-h', root).textContent = `Ziel erreicht im ${DB.future[cross - 1][1]}.`; $('.js-s', root).textContent = `Das ist 4 Monate nach deinem Zieldatum. Zum 30. Juni stehen voraussichtlich ${eur0(mid[8])} bereit, 89 % des Ziels.`; } else { $('.js-h', root).textContent = `Ende ${win.at(-1)[1]} voraussichtlich ${eur0(end)}.`; $('.js-s', root).textContent = `Es fehlen dann noch ${eur0(GOAL - end)}. Wähle 12 Monate, um den ganzen Weg zum Ziel zu sehen.`; }
      roll($('.js-e', root), eur(all), now); $('.js-ea', root).textContent = `im Schnitt ${eur(all / h)} pro Monat`;
      roll($('.js-o', root), String(over.length), now); $('.js-o', root).classList.toggle('alert-t', !!over.length); $('.js-on', root).textContent = over.length ? over.map((x) => x[1]).join(', ') : 'alle Monate im Rahmen';
      roll($('.js-z', root), eur(total[h]), now);
      $('.js-ht', root).textContent = `Prognose für ${h} Monate`;
      col.set(win.map(([s, n, e]) => ({ v: e, r: e * 0.06, l: s, tip: `${n}|${eur0(e)}, Spanne ${num0(e * 0.94)} bis ${eur0(e * 1.06)}`, aria: `${n}: ${eur0(e)}` })));
      if (!now) { const d0 = dom; stop && stop(); stop = tween(520, (p) => { dom = d0 + (h - d0) * p; again(); }); }
    };
    seg($('.js-hor', root), [3, 6, 12].map((n) => [n, n + ' Monate']), 12, (v) => show(+v));
    show(12, true);
    $('.js-rec', root).innerHTML = [['Wohnen', 950, 950, 'passt'], ['Lebensmittel', 420, 405, 'passt'], ['Mobilität', 180, 172, 'knapp, beibehalten'], ['Freizeit', 200, 236, 'auf 240 € erhöhen'], ['Abos & Verträge', 110, 95, 'passt'], ['Gesundheit', 80, 42, 'auf 50 € senken'], ['Sonstiges', 160, 88, 'auf 100 € senken']].map(([n, b, p, r]) => { const d = p - b, s = Math.max(b, p) * 1.15; return `<tr><td><span class="cat">${icon(CAT_ICON[n])}${n}</span></td><td class="full"><div class="trk" role="img" aria-label="${n}: Prognose ${p} Euro bei Budget ${b} Euro"><i style="--v:${(Math.min(p, b) / s).toFixed(3)}"></i>${d > 0 ? `<span style="position:absolute;inset:0;transform:translateX(${(b / s * 100).toFixed(1)}%)"><i class="al" style="--v:${(d / s).toFixed(3)}"></i></span>` : ''}<u style="--v:${(b / s).toFixed(3)}"></u></div></td><td class="r ${d > 0 ? 'alert-t' : ''}" style="white-space:nowrap;font-weight:600">${d === 0 ? '±0 €' : (d > 0 ? '+' : '−') + Math.abs(d) + ' €'}</td><td class="s2">${r}</td></tr>`; }).join('');
    $('.js-apply', root).addEventListener('click', (e) => busy(e.currentTarget, 'Wird übernommen', 'Gilt ab November'));
    $('.js-pdf', root).addEventListener('click', (e) => busy(e.currentTarget, 'Erstellt', 'Fertig'));
    $('.js-csv', root).addEventListener('click', (e) => busy(e.currentTarget, 'Erstellt', 'Fertig'));
  },
};

P.sparziele = {
  title: 'Sparziele',
  html: () => `
    <header class="head"><div><h1>Sparziele</h1><p>3.620,00 € insgesamt gespart</p></div><div class="acts"><button type="button" class="btn p js-go">${icon('plus')}Neues Sparziel</button></div></header>
    <div class="g2">${[['Notgroschen', '30.06.2027', '3.140 €', '5.000 €', .628, .888, '63 %', '4.442 €', 'Verzögert', 'Bei aktuellem Tempo erreichst du das Ziel im Oktober 2027. Setzt du die Budget-Empfehlungen um, werden 50 € pro Monat frei. Als feste Sparrate eingeplant, schaffst du es bis Juni 2027.'], ['Urlaub Portugal', '31.05.2027', '480 €', '1.200 €', .4, .83, '40 %', '996 €', 'Knapp', 'Voraussichtlich fehlen 204 €. Erhöhe den Anteil für den Urlaub auf 40 %, dann reicht es rechtzeitig.']].map((g) => `
      <section class="panel goal"><div class="tank" data-l="${g[4]}" data-p="${g[5]}" role="img" aria-label="${g[0]}: ${g[6]} erreicht, Prognose zum Zieldatum ${g[7]}"><div class="mk"></div><div class="mk th"></div></div><div class="body"><div style="display:flex;flex-wrap:wrap;gap:4px 14px;justify-content:space-between;width:100%;align-items:baseline"><h2 style="font-size:var(--t-xl)">${g[0]}</h2><span class="st warn">${icon('circle-alert')}${g[8]}</span></div><div class="num xl">${g[2]}</div><div class="s2">von ${g[3]}, ${g[6]} erreicht, Ziel bis ${g[1]}</div><p class="sm mut">Gestrichelt: ${g[7]} bis zum Zieldatum. Durchgezogen: das Ziel.</p><p class="s2">${g[9]}</p><div class="acts" style="width:100%"><a class="btn" href="#prognose">Prognose ansehen</a><button type="button" class="btn js-edit">Bearbeiten</button></div></div></section>`).join('')}</div>
    <div class="g2">
      <section class="panel stack" aria-labelledby="spT"><h2 id="spT">Verteilung des Restbudgets</h2><p class="s2">Am Monatsende wird ungenutztes Budget automatisch auf deine Ziele verteilt. Ziehe an der Trennung.</p><div class="pipe" style="--v:70"><span class="rr js-r">Urlaub 30 %</span><div class="l"><span class="js-l">Notgroschen 70 %</span></div><div class="hd"></div><input id="split" type="range" min="10" max="90" step="5" value="70" aria-label="Anteil für den Notgroschen in Prozent"></div>
        <dl class="facts" style="border-bottom:0;padding-bottom:0;grid-template-columns:1fr 1fr"><div><dt>Notgroschen</dt><dd class="num js-a"></dd></div><div style="border-left:1px solid var(--line);padding-left:24px"><dt>Urlaub Portugal</dt><dd class="num js-b"></dd></div></dl><p class="sm mut">Am Beispiel September mit 312,40 € Restbudget.</p></section>
      <section class="panel" aria-labelledby="hiT"><div class="ph"><h2 id="hiT">Automatische Überträge</h2><ul class="leg"><li><span class="k"></span>Notgroschen</li><li><span class="k b"></span>Urlaub</li></ul></div><div class="js-h"></div><p class="s2 sm" style="margin-top:12px">Im Juli wurde das Budget um 87 € überschritten, deshalb gab es keinen Übertrag.</p></section>
    </div>
    <section class="panel stack" aria-labelledby="ngT"><h2 id="ngT">Neues Sparziel anlegen</h2><form class="stack js-new" novalidate><div class="grid-f"><label class="lbl">Name<input id="gn" class="in" placeholder="z. B. Neues Fahrrad" autocomplete="off"><span class="err" role="alert"></span></label><label class="lbl">Zielbetrag<input id="gz" class="in" inputmode="decimal" placeholder="0,00 €"><span class="err" role="alert"></span></label><label class="lbl">Zieldatum<input id="gd" class="in" type="date"></label><label class="lbl">Startbetrag, optional<input id="gs" class="in" inputmode="decimal" placeholder="0,00 €"></label></div><div><button type="submit" class="btn p">Sparziel anlegen</button></div></form></section>`,
  mount(root) {
    const seen = store.get('goals');
    store.set('goals', '1');
    $$('.goal .tank', root).forEach((el, i) => {
      const l = +el.dataset.l, [g, pr] = $$('.mk', el);
      new ResizeObserver(() => { const h = el.clientHeight, at = (v) => `translateY(${(h * (1 - v / 1.12) - 1).toFixed(1)}px)`; g.style.transform = at(1); pr.style.transform = at(+el.dataset.p); }).observe(el);
      tank(el, { level: l, from: seen ? l : 0, max: 1.12, line: null, delay: 100 + i * 120 });
    });
    const pipe = $('.pipe', root), set = (v, now) => { pipe.style.setProperty('--v', v); $('.js-l', root).textContent = v >= 30 ? `Notgroschen ${v} %` : `${v} %`; $('.js-r', root).textContent = (100 - v) / 100 * pipe.clientWidth > 120 ? `Urlaub ${100 - v} %` : `${100 - v} %`; const a = Math.round(312.40 * v) / 100; roll($('.js-a', root), eur(a), now); roll($('.js-b', root), eur(312.40 - a), now); };
    $('#split', root).addEventListener('input', (e) => set(+e.target.value));
    set(70, true);
    const hb = $('.js-h', root);
    hb.innerHTML = '<div class="plot"></div>';
    fit(hb.firstChild, (w, first) => {
      const H = 200, B = 28, base = H - B, raw = [['Mai', 116.20, 49.80], ['Juni', 57.40, 24.60], ['Juli', 0, 0], ['Aug.', 104.30, 44.70], ['Sep.', 218.68, 93.72]], step = w / 5, bw = Math.min(56, step * 0.5), Y = (v) => v / 340 * (base - 20);
      let g = Ln(0, base, w, base, 'stroke="var(--line-2)"');
      raw.forEach(([m, a, b], i) => { const cx = step * (i + 0.5), x = cx - bw / 2, ya = Y(a), yb = Y(b); g += `<g data-tip="${m}|${a + b ? eur(a) + ' Notgroschen, ' + eur(b) + ' Urlaub' : 'kein Übertrag'}"><rect x="${cx - step / 2}" y="0" width="${step}" height="${base}" fill="transparent"/><g class="${first ? 'grow' : ''}" style="animation-delay:${i * 60}ms">${a ? `<rect x="${x}" y="${base - ya}" width="${bw}" height="${ya}" fill="var(--data)"/><path d="${colPath(x, bw, base - ya - 2 - yb, base - ya - 2)}" fill="var(--data-2)"/>` : ''}</g></g>` + T(cx, base - ya - yb - 12, a + b ? eur0(a + b) : '0 €', `text-anchor="middle" class="b"`) + T(cx, H - 6, m, 'text-anchor="middle"'); });
      hb.firstChild.innerHTML = svg(w, H, g, 'role="img" aria-label="Überträge: Mai 166 Euro, Juni 82, Juli 0, August 149, September 312"');
    });
    $('.js-go', root).addEventListener('click', () => { $('#gn', root).scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' }); $('#gn', root).focus({ preventScroll: true }); });
    $$('.js-edit', root).forEach((b) => b.addEventListener('click', () => Toast('Bearbeiten öffnet das Formular mit den Werten des Ziels.')));
    $('.js-new', root).addEventListener('submit', (e) => {
      e.preventDefault();
      const n = $('#gn', root), z = $('#gz', root), bad = [[n, !n.value.trim(), 'Gib dem Ziel einen Namen.'], [z, !parseEur(z.value), 'Trage einen Betrag über 0 € ein.']];
      bad.forEach(([el, b, t]) => { el.setAttribute('aria-invalid', b); el.nextElementSibling.textContent = b ? t : ''; });
      const f = bad.find((b) => b[1]);
      if (f) return f[0].focus();
      Toast(`Sparziel „${n.value.trim()}“ angelegt`);
      e.target.reset();
    });
  },
};

const swHtml = (label, on) => `<button type="button" class="sw" role="switch" aria-checked="${on}" aria-label="${label}"></button>`;
P.konto = {
  title: 'Konto',
  html: () => `
    <header class="head"><div><h1>Konto</h1><p>Profil, Darstellung und Sicherheit</p></div></header>
    <section class="panel stack" aria-labelledby="pT"><div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap"><span class="ava" style="width:56px;height:56px;font-size:1.25rem" aria-hidden="true">J</span><div style="margin-right:auto"><h2 id="pT">Profil</h2><span class="sm mut">Dabei seit November 2025</span></div><span class="st ok">${icon('check')}E-Mail bestätigt</span></div><div class="grid-f"><label class="lbl">Vorname<input id="kv" class="in" value="Jaro" autocomplete="given-name"></label><label class="lbl">Nachname<input id="kn" class="in" placeholder="Nachname" autocomplete="family-name"></label><label class="lbl">E-Mail<input id="ke" class="in" type="email" value="jaro@beispiel.de" autocomplete="email"></label><label class="lbl">Währung<select id="kw" class="in" disabled><option>Euro (€)</option></select></label></div><label class="lbl">Notizen zum Konto, nur für dich sichtbar<textarea id="kno" class="in" rows="2" placeholder="z. B. Vertragsnummern"></textarea></label><div><button type="button" class="btn p js-save">Änderungen speichern</button></div></section>
    <section class="panel" aria-labelledby="dT"><h2 id="dT" style="margin-bottom:14px">Darstellung</h2><div class="row"><div><strong>Design</strong><div class="sm mut">Dunkel ist Standard. Hell oder passend zum Gerät ist möglich.</div></div><div class="js-theme" aria-label="Design"></div></div><div class="row"><div><strong>Erklärungen anzeigen</strong><div class="sm mut">Kurze Hilfetexte zu Begriffen wie Budget oder Prognose</div></div>${swHtml('Erklärungen anzeigen', true)}</div></section>
    <section class="panel" aria-labelledby="wT"><h2 id="wT" style="margin-bottom:14px">Warnungen</h2><div class="row"><div><strong>Budget-Warnschwelle</strong><div class="sm mut">Hinweis, sobald eine Kategorie diesen Wert erreicht</div></div><select id="kt" class="in" style="width:120px" aria-label="Budget-Warnschwelle">${[50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100].map((n) => `<option ${n === 80 ? 'selected' : ''}>${n} %</option>`).join('')}</select></div><div class="row"><div><strong>Warnung bei ungewöhnlichen Ausgaben</strong><div class="sm mut">Hinweis, wenn in kurzer Zeit viele oder hohe Ausgaben erfasst werden</div></div><button type="button" class="sw js-sec" role="switch" aria-checked="true" aria-label="Warnung bei ungewöhnlichen Ausgaben"></button></div><div class="fold js-fold" style="margin:0"><div><div class="grid-f" style="padding:4px 2px 18px"><label class="lbl">Ausgaben über<input id="k1" class="in" value="50,00 €" inputmode="decimal"></label><label class="lbl">Anzahl<input id="k2" class="in" value="4" inputmode="numeric"></label><label class="lbl">innerhalb von<select id="k3" class="in"><option>24 Stunden</option><option selected>72 Stunden</option><option>7 Tagen</option></select></label></div></div></div><p class="sm mut" style="border-top:1px solid var(--line);padding-top:14px">Hinweise erscheinen nur in der App. E-Mails bekommst du nur zur Kontobestätigung und zum Zurücksetzen des Passworts.</p></section>
    <section class="panel" aria-labelledby="sT"><h2 id="sT" style="margin-bottom:14px">Sicherheit und Daten</h2><div class="row"><div><strong>Passwort</strong><div class="sm mut">Zuletzt geändert am 14.03.2026</div></div><div class="acts"><button type="button" class="btn">Passwort ändern</button><button type="button" class="btn js-mail">Link zum Zurücksetzen senden</button></div></div><div class="row"><div><strong>Meine Daten exportieren</strong><div class="sm mut">Alle Buchungen, Kategorien und Sparziele, nach DSGVO Art. 20</div></div><button type="button" class="btn js-dat">Datenexport anfordern</button></div><div class="row"><div><strong>Abmelden</strong><div class="sm mut">Auf diesem Gerät</div></div><a class="btn" href="#anmelden">Abmelden</a></div></section>
    <section class="warnbox stack" style="display:grid;gap:14px" aria-labelledby="xT"><h2 id="xT">Konto löschen</h2><p class="s2">Dein Konto und alle Daten werden endgültig gelöscht: Buchungen, Belege, Kategorien, Budgets und Sparziele. Das lässt sich nicht rückgängig machen.</p><label class="lbl" style="max-width:320px">Gib zur Bestätigung LÖSCHEN ein<input id="kx" class="in" placeholder="LÖSCHEN" autocomplete="off"></label><div><button type="button" class="btn js-kill" disabled></button></div></section>`,
  mount(root) {
    const th = seg($('.js-theme', root), [['dark', icon('moon') + 'Dunkel'], ['light', icon('sun') + 'Hell'], ['system', icon('monitor') + 'System']], Theme.get(), (v) => Theme.set(v, $('.js-theme', root)));
    document.addEventListener('mk-theme', function f() { if (!root.isConnected) return document.removeEventListener('mk-theme', f); th.set(Theme.get()); });
    toggles(root, (s, v) => { if (s.classList.contains('js-sec')) $('.js-fold', root).classList.toggle('shut', !v); });
    $('.js-save', root).addEventListener('click', (e) => busy(e.currentTarget, 'Wird gespeichert', 'Gespeichert'));
    $('.js-mail', root).addEventListener('click', (e) => busy(e.currentTarget, 'Wird gesendet', 'Link gesendet'));
    $('.js-dat', root).addEventListener('click', (e) => busy(e.currentTarget, 'Wird erstellt', 'Export fertig'));
    const k = $('.js-kill', root);
    holdButton(k, 'Zum Löschen gedrückt halten', () => { Toast('Im Mockup bleibt das Konto bestehen.'); });
    $('#kx', root).addEventListener('input', (e) => { k.disabled = e.target.value !== 'LÖSCHEN'; });
  },
};

P.anmelden = {
  title: 'Anmelden', bare: true,
  html: () => `<div class="auth"><section class="left"><div class="mark">${MARK}<span>Expenses<br>Tracker</span></div><div><h1>Sieh heute, wo dein Monat endet.</h1><p class="s2" style="font-size:var(--t-lg)">Erfasse Einnahmen und Ausgaben, verteile dein Budget auf eigene Kategorien und erkenne früh, ob es bis zum Monatsende reicht.</p></div><figure class="fig"><div class="plot js-demo"></div><ul class="leg" style="margin-top:10px"><li><span class="k ln"></span>Ausgegeben</li><li><span class="k dash"></span>Prognose</li><li>Beispieldaten</li></ul></figure><p class="sm mut">Deine Daten bleiben privat und werden nach DSGVO verarbeitet. Eine Bankanbindung ist nicht nötig.</p></section>
    <section class="right"><form novalidate aria-label="Anmeldung"><div class="js-tab"></div><h2 class="js-h"></h2><div class="fold js-reg" style="margin:0"><div><label class="lbl" style="padding:3px">Vorname<input id="lv" class="in" autocomplete="given-name" placeholder="Dein Vorname"></label></div></div><label class="lbl">E-Mail<input id="lm" class="in" type="email" autocomplete="email" placeholder="name@beispiel.de"><span class="err" role="alert"></span></label><label class="lbl"><span class="pwl"><span>Passwort</span><a class="link js-fg" href="#anmelden">Passwort vergessen?</a></span><input id="lp" class="in" type="password" autocomplete="current-password" placeholder="Passwort"></label><div class="fold js-reg" style="margin:0"><div><div class="stack" style="padding:3px"><div class="meter" aria-hidden="true"><i></i><i></i><i></i><i></i></div><span class="sm mut">Mindestens 12 Zeichen mit Groß- und Kleinbuchstaben und einer Zahl</span><label class="lbl">Passwort wiederholen<input id="lq" class="in" type="password" autocomplete="new-password" placeholder="Passwort"></label><label class="chk" style="align-items:flex-start"><input id="lc" type="checkbox"><span class="sm">Ich akzeptiere die <a href="#anmelden">Datenschutzerklärung</a> und die <a href="#anmelden">Nutzungsbedingungen</a>.</span></label></div></div></div><button type="submit" class="btn p js-go"></button><p class="sm mut js-n"></p></form></section></div>`,
  mount(root) {
    const set = (m) => {
      const reg = m === 'reg';
      $$('.js-reg', root).forEach((f) => f.classList.toggle('shut', !reg));
      $('.js-h', root).textContent = reg ? 'Konto erstellen' : 'Willkommen zurück';
      $('.js-go', root).textContent = reg ? 'Konto erstellen' : 'Anmelden';
      $('.js-fg', root).hidden = reg;
      $('.js-n', root).textContent = reg ? 'Danach bekommst du eine Bestätigungsmail. Dein Konto ist aktiv, sobald du den Link darin öffnest.' : 'Noch kein Konto? Wechsle oben zu Registrieren.';
    };
    seg($('.js-tab', root), [['login', 'Anmelden'], ['reg', 'Registrieren']], 'login', set);
    set('login');
    $('#lp', root).addEventListener('input', (e) => { const v = e.target.value, n = [v.length >= 12, /[a-z]/.test(v) && /[A-Z]/.test(v), /\d/.test(v), v.length >= 16].filter(Boolean).length; $$('.meter i', root).forEach((i, k) => i.classList.toggle('on', k < n)); });
    $('form', root).addEventListener('submit', (e) => { e.preventDefault(); const m = $('#lm', root), bad = !!m.value && !/.+@.+\..+/.test(m.value); m.setAttribute('aria-invalid', bad); $('.err', root).textContent = bad ? 'Prüfe die E-Mail-Adresse, zum Beispiel name@beispiel.de.' : ''; if (bad) return m.focus(); location.hash = 'uebersicht'; });
    fit($('.js-demo', root), (w, first) => {
      const H = 220, B = 8, Y = (v) => H - B - v / 100 * (H - 30), x = (p) => p * w, raw = [44, 47, 50, 52, 57, 60, 64, 69], p = raw.map((v, i) => [x(i / 15), Y(v)]), ex = x(1), cx = x(0.84);
      let m = `<path d="${poly(p)}L${p.at(-1)[0]} ${H}L0 ${H}Z" fill="var(--field-fill)"/><path d="${poly([p.at(-1), [cx, Y(88)]])}" fill="none" stroke="var(--on-field)" stroke-width="2.5" stroke-dasharray="7 6"/><path d="${poly([[cx, Y(88)], [ex, Y(95)]])}" fill="none" stroke="var(--field-alert)" stroke-width="3.5" stroke-linecap="round"/><path d="${poly(p)}" fill="none" stroke="var(--on-field)" stroke-width="3" stroke-linejoin="round"/>`;
      $('.js-demo', root).innerHTML = `<div style="position:absolute;inset:0">${svg(w, H, Ln(0, Y(88), w, Y(88), 'stroke="var(--on-field)" stroke-width="2"') + T(0, Y(88) - 9, 'Budget', 'class="b"'))}</div><div class="${first ? 'draw' : ''}">${svg(w, H, m, 'role="img" aria-label="Beispielverlauf: Die Ausgaben steigen über den Monat, die Prognose endet knapp über dem Budget"')}</div>`;
    });
  },
};
