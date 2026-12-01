/* =========================================================
   Bereich „Fortschritt“: Woche / Monat / Jahr
   Karussell: der gewählte Zeitraum scharf in der Mitte, davor und
   danach verschwommen im Hintergrund. Pfeile, Klick auf eine
   Nachbarkarte oder Wischen schieben animiert weiter.
   ========================================================= */
const PMODES = { week:['Woche','var(--c-week)'], month:['Monat','var(--c-month)'], year:['Jahr','var(--c-year)'] };

function shiftRef(mode, ref, n){
  if (mode === 'week') return addDaysKey(ref, 7 * n);
  if (mode === 'month') { const d = parseD(ref); d.setDate(1); d.setMonth(d.getMonth() + n); return dKey(d); }
  return `${+ref.slice(0, 4) + n}-01-01`;
}
function periodOf(mode, ref){
  if (mode === 'week') {
    const wk = wKey(parseD(ref)), s = weekStart(wk), e = addDays(s, 6);
    return { st:weekScore(wk), kicker:`Woche · ${e.getFullYear()}`, title:`KW ${+wk.split('-W')[1]}`,
      sub:`${s.getDate()}.${s.getMonth() + 1}. – ${e.getDate()}.${e.getMonth() + 1}.`, isNow: wk === wKey(today()), label:weekLabel(wk) };
  }
  if (mode === 'month') {
    const mk = ref.slice(0, 7), [y, m] = mk.split('-').map(Number);
    return { st:monthScore(mk), kicker:`Monat · ${y}`, title:MONTHS[m - 1], sub:`${monthDays(mk)} Tage`, isNow: mk === mKey(today()), label:monthLabel(mk) };
  }
  const y = ref.slice(0, 4);
  return { st:yearScore(y), kicker:'Jahr', title:y, sub:'', isNow: y === String(today().getFullYear()), label:y };
}

// Erfüllung pro Routine im Zeitraum (Summe über die Wochen)
function perRoutine(st){
  const acc = new Map();
  for (const w of (st.weeks || [st])) for (const [id, v] of w.per) {
    const a = acc.get(id) || { num:0, den:0 }; a.num += v.num; a.den += v.den; acc.set(id, a);
  }
  return [...acc.entries()].map(([id, v]) => ({ r:routineById(id), p:v.den ? v.num / v.den : 0 })).filter(x => x.r).sort((a, b) => b.p - a.p);
}

function histCard(mode, ref, pos){
  const col = PMODES[mode][1], P = periodOf(mode, ref), st = P.st, s = scoreStatus(st);
  const future = st.start > todayKey();
  const facts = st.score == null ? `<span class="badge">nichts eingetragen</span>`
    : future ? `<span class="badge">liegt in der Zukunft</span>`
    : P.isNow ? `<span class="status ${s.cls}">${s.txt}</span><span class="hc-soll">Soll ${pct(st.expected)} · max. ${pct(st.possible)}</span>`
    : `<span class="status ${s.cls === 'done' ? 'done' : st.score >= .8 ? 'ahead' : st.score >= .5 ? 'ok' : 'behind'}">${st.score >= .999 ? 'Perfekt' : st.score >= .8 ? 'Stark' : st.score >= .5 ? 'Solide' : 'Ausbaufähig'}</span>`;
  return `<div class="hc ${P.isNow ? 'is-now' : ''}" data-pos="${pos}" ${pos ? `data-action="hist-go" data-dir="${pos}" role="button" title="${P.label}"` : `data-action="prog-detail" role="button" title="Details anzeigen"`} style="--c:${col}">
    <small class="hc-kicker">${P.kicker}${P.isNow ? ' · aktuell' : ''}</small>
    <h3>${P.title}</h3>${P.sub ? `<small class="hc-sub">${P.sub}</small>` : ''}
    ${ring(st.score, col, 190, 16, '', P.isNow ? st.expected : null)}
    <div class="hc-facts">${facts}${pos === 0 && st.start <= todayKey() && bonusInRange(st.start, st.end) ? `<span class="hc-soll">⭐ ${bonusInRange(st.start, st.end)}× Bonus</span>` : ''}</div>
    ${pos === 0 ? `<small class="hc-tap">Antippen für Details</small>` : ''}</div>`;
}

// Fortschritt: nur das Karussell. Die mittlere Karte antippen → Detailseite des Zeitraums.
views.progress = () => {
  const m = ui.progMode in PMODES ? ui.progMode : 'week';
  if (ui.progDetail) return progressDetail(m);
  const P = periodOf(m, ui.progRef);
  return `<div class="view-head"><div><h1>Fortschritt</h1><div class="sub">Durchschnitt deiner Tagesringe · <button class="link" data-action="open-history" data-m="${m}">🏅 Medaillen →</button></div></div>
      <div class="seg2" style="margin-left:auto">${Object.entries(PMODES).map(([k, [n]]) => `<button class="${k === m ? 'on' : ''}" data-action="prog-mode" data-m="${k}">${n}</button>`).join('')}</div></div>
    <div class="hist-stage" data-mode="${m}">
      <button class="hist-arrow l" data-action="hist-go" data-dir="-1" title="Zurück">‹</button>
      <div class="hist-track">${[-2, -1, 0, 1, 2].map(p => histCard(m, shiftRef(m, ui.progRef, p), p)).join('')}</div>
      <button class="hist-arrow r" data-action="hist-go" data-dir="1" title="Weiter">›</button>
    </div>
    <div class="hist-now"><button class="btn sm" data-action="prog-now" style="${P.isNow ? 'visibility:hidden' : ''}">Zurück zu ${m === 'week' ? 'dieser Woche' : m === 'month' ? 'diesem Monat' : 'diesem Jahr'}</button></div>`;
};

function progressDetail(m){
  const col = PMODES[m][1];
  const P = periodOf(m, ui.progRef), st = P.st;
  let html = `<button class="link" data-action="prog-back" style="margin-bottom:12px">← Fortschritt</button>
    <div class="view-head"><div><h1>${P.title}</h1><div class="sub">${P.kicker}${P.sub ? ' · ' + P.sub : ''}</div></div>
      <div class="pnav" style="margin-left:auto"><button class="btn" data-action="pd-shift" data-dir="-1" title="Vorheriger Zeitraum">‹</button><button class="btn" data-action="pd-shift" data-dir="1" title="Nächster Zeitraum">›</button></div></div>
    <div class="card pd-head" style="--c:${col}">${ring(st.score, col, 96, 10, '', P.isNow ? st.expected : null)}
      <div class="pd-facts">${st.score == null ? '<span class="hint">Nichts eingetragen</span>' : `<b>${P.isNow ? scoreStatus(st).txt : MEDALS[medalOf(st.score)] + '-Medaille'}</b>
        ${P.isNow ? `<span class="hint">Soll bis jetzt ${pct(st.expected)} · maximal noch ${pct(st.possible)}</span>` : ''}`}
        ${st.start <= todayKey() && bonusInRange(st.start, st.end) ? `<span class="hint">⭐ ${bonusInRange(st.start, st.end)}× Bonus</span>` : ''}</div></div>`;
  if (m === 'year') {   // Jahresziele: Kurzüberblick, Antippen öffnet die Seite
    const ys = yearSet(P.title, false), top = ys ? topGoals(ys) : [];
    html += `<button class="card yg-card" data-action="year-open" data-y="${P.title}" style="--c:var(--c-year)">
      <span class="yg-ic">🎯</span><span class="yg-body"><b>Jahresziele ${P.title}</b>
      <small>${top.length ? `${top.filter(g => goalProgress(g) >= 1).length} von ${top.length} geschafft · Ø ${pct(goalsAvg(ys))}` : 'Noch keine Ziele – antippen zum Anlegen'}</small>
      ${top.length ? bar(goalsAvg(ys), 'var(--c-year)') : ''}</span><span class="yg-go">›</span></button>`;
  }

  if (st.score == null) return html + `<div class="empty"><div class="big">📭</div><h3>Nichts eingetragen</h3>
      <p>In diesem Zeitraum war nichts geplant. Er zählt deshalb auch nicht in deinen Score.</p></div>`;

  const tk = todayKey();
  if (m === 'week') {
    const wk = wKey(parseD(st.start));
    if (st.end < tk || (P.isNow && wdIdx(today()) === 6) || (db.reviews || {})[wk]) html += weekReviewCard(wk);
    html += `<div class="card"><div class="card-title"><h2>Tagesringe</h2><span class="grow"></span><span class="hint">Antippen zum Nachtragen</span></div>
      <div class="cols" style="grid-template-columns:repeat(7,1fr)">${st.days.map((d, i) => {
        return `<button class="col ${d.k === tk ? 'now' : ''}" data-action="goto-day" data-d="${d.k}" style="--c:${col}">
          <b>${d.pause ? '🌴' : d.total ? pct(d.p) : '–'}</b><span class="tube ${d.pause ? 'pause' : ''} ${d.k > tk ? 'future' : ''}"><i style="height:${(d.p || 0) * 100}%"></i></span>
          <small>${WDS[i]} ${parseD(d.k).getDate()}.</small></button>`; }).join('')}</div>
      ${st.flex.length ? `<div class="wk-goals"><div class="card-title" style="margin-bottom:4px"><h2 style="font-size:14px">Wochenziele</h2><span class="grow"></span><span class="hint">zählen jeweils wie ein Tag</span></div>
        <div class="wrows">${st.flex.map(f => f.kind === 'deadline'
          ? `<div class="wrow"><span class="t"><b>⏳ ${esc(f.t.title)}</b><small>Deadline ${shortDate(f.t.date)} · ${f.f ? 'erledigt' : f.t.date < tk ? 'verpasst' : 'noch offen'}${f.w > 1 ? ` · zählt ×${f.w}` : ''}</small></span>
            ${bar(f.f, catOf(f.t).c)}<span class="p">${pct(f.f)}</span></div>`
          : `<div class="wrow"><span class="t"><b>${esc(f.r.emoji ? f.r.emoji + ' ' : '')}${esc(f.r.name)}</b><small>${fmtNum(f.got)} von ${f.perWeek}× diese Woche${f.w > 1 ? ` · zählt ×${f.w}` : ''}</small></span>
            ${bar(f.f, f.r.color)}<span class="p">${pct(f.f)}</span></div>`).join('')}</div></div>` : ''}
      ${bonusInRange(st.start, st.end) ? `<p class="bonus-line">⭐ <b>${bonusInRange(st.start, st.end)}× Bonus</b> diese Woche – mehr gemacht als geplant</p>` : ''}
      <p class="hint" style="margin-top:10px">Die Woche ist der Durchschnitt der Tage${st.flex.length ? ' plus deiner Wochenziele und Deadline-Aufgaben' : ''}. Tage ohne Einträge und Pausentage zählen nicht.</p></div>`;
  } else if (m === 'month') {
    const mk = ui.progRef.slice(0, 7), first = mk + '-01', last = mk + '-' + pad(monthDays(mk));
    const weeks = [];
    for (let wk = wKey(parseD(first)), g = 0; g < 7; g++) { weeks.push(wk); if (wk === wKey(parseD(last))) break; wk = wKey(addDays(weekStart(wk), 7)); }
    html += `<div class="card"><div class="card-title"><h2>Wochen</h2><span class="grow"></span><span class="hint">Der Monat zählt jeden seiner Tage gleich</span></div>
      <div class="wrows">${weeks.map(wk => { const w = weekScore(wk), inMonth = st.days.filter(d => d.counted && weekDays(wk).includes(d.k)).length;
        return `<button class="wrow" data-action="goto-week" data-d="${weekDays(wk)[0]}">
        <span class="t"><b>${weekLabel(wk)}</b><small>${inMonth ? `${inMonth} Tag${inMonth === 1 ? '' : 'e'} davon im ${MONTHS[+mk.slice(5) - 1]}` : 'zählt nicht für diesen Monat'}</small></span>
        ${bar(w.score, col)}<span class="p">${pct(w.score)}</span></button>`; }).join('')}</div></div>`;
  } else {
    const y = ui.progRef.slice(0, 4), nowM = mKey(today());
    html += `<div class="card"><div class="card-title"><h2>Monate</h2><span class="grow"></span><span class="hint">Antippen für Details</span></div>
      <div class="cols" style="grid-template-columns:repeat(12,1fr)">${MONTHS_SHORT.map((n, i) => { const mk = `${y}-${pad(i + 1)}`, ms = monthScore(mk);
        return `<button class="col ${mk === nowM ? 'now' : ''}" data-action="goto-month" data-d="${mk}-01" style="--c:${col}">
          <b>${ms.score == null ? '–' : Math.round(ms.score * 100)}</b><span class="tube ${mk > nowM ? 'future' : ''}"><i style="height:${(ms.score || 0) * 100}%"></i></span><small>${n}</small></button>`; }).join('')}</div></div>`;
  }
  const pr = perRoutine(periodStats(st.start, st.end));
  if (pr.length) html += `<div class="card"><div class="card-title"><h2>Routinen</h2><span class="grow"></span><span class="hint">Erfüllung im Zeitraum</span></div>
    <table class="rtable">${pr.map(({ r, p }) => `<tr style="--c:${r.color}"><td><span class="dot"></span>${esc(r.emoji ? r.emoji + ' ' : '')}${esc(r.name)}</td>
      <td class="barc">${bar(p, r.color)}</td><td class="pc">${pct(p)}</td></tr>`).join('')}</table></div>`;
  return html;
}
actions['prog-detail'] = () => { ui.progDetail = true; render(); scrollTo({ top:0 }); };
actions['prog-back']   = () => { ui.progDetail = false; render(); scrollTo({ top:0 }); };
actions['pd-shift']    = el => { ui.progRef = shiftRef(ui.progMode, ui.progRef, +el.dataset.dir); render(); };

/* ---------- Karussell bewegen ---------- */
let histBusy = false;
function progShift(dir){
  if (histBusy) return;
  const cards = $$('.hc');
  if (!cards.length || matchMedia('(prefers-reduced-motion: reduce)').matches) { ui.progRef = shiftRef(ui.progMode, ui.progRef, dir); return render(); }
  histBusy = true;
  cards.forEach(c => c.dataset.pos = +c.dataset.pos - dir);          // alle Karten rutschen eine Position weiter
  setTimeout(() => { ui.progRef = shiftRef(ui.progMode, ui.progRef, dir); histBusy = false; render(); }, 430);
}
actions['hist-go']    = el => progShift(+el.dataset.dir > 0 ? 1 : -1);
actions['prog-mode']  = el => { ui.progMode = el.dataset.m; saveUI(); render(); };
actions['prog-now']   = () => { ui.progRef = todayKey(); render(); };
const openProgress = (mode, ref, detail) => { ui.view = 'progress'; ui.progMode = mode; ui.progRef = ref; ui.progDetail = !!detail; saveUI(); render(); scrollTo({ top:0 }); };
actions['goto-week']  = el => openProgress('week', el.dataset.d, true);
actions['goto-month'] = el => openProgress('month', el.dataset.d, true);
actions['goto-period'] = el => openProgress(el.dataset.m, el.dataset.d, true);

// Wischen auf dem Karussell (Handy)
let swipeX = null;
document.addEventListener('pointerdown', e => { swipeX = e.target.closest('.hist-stage') ? e.clientX : null; });
document.addEventListener('pointerup', e => {
  if (swipeX == null) return;
  const dx = e.clientX - swipeX; swipeX = null;
  if (Math.abs(dx) > 50) { progShift(dx < 0 ? 1 : -1); suppressClick = true; setTimeout(() => suppressClick = false, 350); }
});
let suppressClick = false;
document.addEventListener('click', e => { if (suppressClick && e.target.closest('.hist-stage')) { e.stopPropagation(); e.preventDefault(); } }, true);
