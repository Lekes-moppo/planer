/* =========================================================
   Bereich „Kalender“: Tag (Zeitleiste) · Woche · Monat
   ========================================================= */
const HOUR_H = 48;                      // Höhe einer Stunde in px
const CAL_MODES = { day:'Tag', week:'Woche', month:'Monat' };
// Tagesring im Format der Anzeige (den = Anzahl, score = Anteil)
const dayRing = k => { const d = dayProgress(k); return { den:d.pause ? 0 : d.total, score:d.p }; };
const isNarrow = () => matchMedia('(max-width:820px)').matches;

/* Blöcke, die sich zeitlich überschneiden, nebeneinander anordnen */
function layoutBlocks(items){
  items.sort((a, b) => a.s - b.s || b.e - a.e);
  let cluster = [], end = -1;
  const flush = () => {
    const cols = [];
    for (const it of cluster) { let c = cols.findIndex(x => x <= it.s); if (c < 0) { c = cols.length; cols.push(0); } cols[c] = it.e; it.col = c; }
    cluster.forEach(it => it.ncol = cols.length); cluster = [];
  };
  for (const it of items) { if (cluster.length && it.s >= end) { flush(); end = -1; } cluster.push(it); end = Math.max(end, it.e); }
  flush();
  return items;
}
/* Alles mit Uhrzeit an einem Tag: Termine, Routinen, Aufgaben */
function timedItems(k){
  const items = [];
  for (const e of eventsOn(k)) if (e.start) {
    const s = toMin(e.start), en = e.end ? toMin(e.end) : s + 60;
    items.push({ s, e:Math.max(en, s + 20), kind:'ev', obj:e });
  }
  for (const r of db.routines) if (r.time && plannedOn(r, k)) { const s = toMin(r.time); items.push({ s, e:s + 30, kind:'rt', obj:r }); }
  for (const t of db.tasks) if (t.time && t.date === k) { const s = toMin(t.time); items.push({ s, e:s + 30, kind:'task', obj:t }); }
  for (const x of deadlinesOn(k)) if (x.g.time) { const s = toMin(x.g.time); items.push({ s, e:s + 45, kind:'dl', obj:x }); }
  return layoutBlocks(items);
}
const dlChip = x => `<button class="chip-ev dl ${goalProgress(x.g) >= 1 ? 'done' : ''}" style="--c:${x.s.color}" data-action="sg-edit" data-sprint="${x.s.id}" data-id="${x.g.id}" title="Deadline · ${esc(x.s.name)}">🎯 ${x.g.time ? x.g.time + ' ' : ''}${esc(x.g.title)}</button>`;
function block(it, k){
  const top = it.s / 60 * HOUR_H, h = Math.max(22, (it.e - it.s) / 60 * HOUR_H - 2);
  const pos = `top:${top}px;height:${h}px;left:calc(${it.col / it.ncol * 100}% + 2px);width:calc(${100 / it.ncol}% - 4px)`;
  if (it.kind === 'ev') { const e = it.obj, c = catOf(e), ex = e.exercises || [];
    if (eventCounts(e) && !ex.length) return `<div class="blk cnt ${e.done ? 'done' : ''}" style="--c:${c.c};${pos}" title="${esc(e.title)} · ${evTime(e)}">
      <div class="cnt-top"><button class="mini-tick" data-action="ev-done" data-id="${e.id}">${e.done ? '✓' : ''}</button><button class="lnk" data-action="item-open" data-key="e:${e.id}" data-d="${e.date}">${esc(e.title)}</button></div>
      ${h > 34 ? `<small>${evTime(e)}</small>` : ''}</div>`;
    const sub = ex.length ? `💪 ${ex.filter(x => x.done).length}/${ex.length} · ${evTime(e)}` : evTime(e);
    return `<button class="blk ${exAllDone(e) ? 'done' : ''}" style="--c:${c.c};${pos}" data-action="item-open" data-key="e:${e.id}" data-d="${e.date}" title="${esc(e.title)} · ${evTime(e)}"><b>${exAllDone(e) ? '✓ ' : ''}${esc(e.title)}</b>${h > 34 ? `<small>${sub}</small>` : ''}</button>`; }
  if (it.kind === 'dl') { const { s, g } = it.obj, done = goalProgress(g) >= 1;
    return `<button class="blk dlb ${done ? 'done' : ''}" style="--c:${s.color};${pos}" data-action="sg-edit" data-sprint="${s.id}" data-id="${g.id}" title="Deadline: ${esc(g.title)}">
      <b>🎯 ${done ? '✓ ' : ''}${esc(g.title)}</b>${h > 34 ? `<small>Deadline ${g.time} · ${esc(s.emoji)} ${esc(s.name)}</small>` : ''}</button>`; }
  if (it.kind === 'rt') { const r = it.obj, done = creditOn(r, k) >= 1;
    return `<div class="blk rtb ${done ? 'done' : ''}" style="--c:${r.color};${pos}" title="Routine: ${esc(r.name)}">
      <button class="mini-tick" data-action="rt-toggle" data-id="${r.id}" data-d="${k}" ${isFutureDay(k) ? 'disabled' : ''}>${done ? '✓' : ''}</button><button class="lnk" data-action="item-open" data-key="r:${r.id}" data-d="${k}">${esc(r.emoji || '↻')} ${esc(r.name)}</button></div>`; }
  const t = it.obj, c = catOf(t);
  return `<div class="blk rtb taskb ${t.done ? 'done' : ''}" style="--c:${c.c};${pos}" title="Aufgabe: ${esc(t.title)}">
    <button class="mini-tick sq" data-action="task-toggle" data-id="${t.id}">${t.done ? '✓' : ''}</button><button class="lnk" data-action="item-open" data-key="t:${t.id}" data-d="${t.date}">${esc(t.title)}</button></div>`;
}
function nowLine(k){
  if (k !== todayKey()) return '';
  const n = new Date(), m = n.getHours() * 60 + n.getMinutes();
  return `<div class="now-line" style="top:${m / 60 * HOUR_H}px"></div>`;
}
const hoursCol = () => `<div class="tl-hours">${[...Array(24)].map((_, h) => h ? `<span style="top:${h * HOUR_H}px">${pad(h)}:00</span>` : '').join('')}</div>`;

/* ---------- Tag ---------- */
function calDay(k){
  const allday = eventsOn(k).filter(e => !e.start);
  const tasks = tasksOn(k).filter(t => !(t.time && t.date === k));
  const rts = db.routines.filter(r => isActiveOn(r, k) && !r.time && (plannedOn(r, k) || versionAt(r, k).kind === 'weekly')).sort(byTime);
  const ds = dayStats(k);
  const side = `<div class="side">
    <div class="card">${quickForm(k)}
      <div class="cloud-row" style="margin-top:10px;flex-wrap:wrap"><button class="btn sm" data-action="ev-new" data-d="${k}">+ Termin</button><button class="btn sm" data-action="task-new" data-d="${k}">+ Aufgabe</button>
        <button class="btn sm" data-action="ev-training" data-d="${k}">+ Training</button></div></div>
    ${deadlinesOn(k).length ? `<div class="card"><div class="card-title"><h2>🎯 Deadlines</h2></div><div class="list-gap">${deadlinesOn(k).map(x => deadlineRow(x.s, x.g)).join('')}</div></div>` : ''}
    ${allday.length ? `<div class="card"><div class="card-title"><h2>Ganztägig</h2></div><div class="list-gap">${allday.map(eventRow).join('')}</div></div>` : ''}
    <div class="card"><div class="card-title"><h2>Aufgaben</h2><span class="grow"></span><span class="hint">${tasks.filter(t => t.done).length}/${tasks.length}</span></div>
      ${tasks.length ? `<div class="list-gap">${tasks.map(t => taskRow(t, k)).join('')}</div>` : `<p class="hint">Keine Aufgaben.</p>`}</div>
    ${rts.length ? `<div class="card"><div class="card-title"><h2>Routinen ohne Uhrzeit</h2><span class="grow"></span><span class="hint">${ds.den ? pct(ds.score) : ''}</span></div>
      <div class="list-gap">${rts.map(r => miniRoutine(r, k)).join('')}</div></div>` : ''}
  </div>`;
  const tl = `<div class="card tl-card"><div class="tl-scroll"><div class="tl" style="--hh:${HOUR_H}px;height:${24 * HOUR_H}px">
      ${hoursCol()}<div class="tl-col" data-action="cal-col" data-d="${k}">${timedItems(k).map(it => block(it, k)).join('')}${nowLine(k)}</div></div></div></div>`;
  return `<div class="cal-day">${tl}${side}</div>`;
}
function miniRoutine(r, k){
  const v = versionAt(r, k), done = creditOn(r, k) >= 1, flex = v.kind === 'weekly';
  const fp = flex ? flexProgress(r, wKey(parseD(k))) : null;
  return `<div class="ti ${done ? 'done' : ''}" style="--c:${r.color}">
    <button class="tick-btn sm" data-action="rt-toggle" data-id="${r.id}" data-d="${k}" ${isFutureDay(k) ? 'disabled' : ''}><span>${done ? '✓' : ''}</span></button>
    <button class="ti-body" data-action="item-open" data-key="r:${r.id}" data-d="${k}"><b>${esc(r.emoji ? r.emoji + ' ' : '')}${esc(r.name)}</b>
      <small>${fp ? `${fmtNum(fp.got)}/${fp.target} diese Woche` : rhythmLabel(v)}${v.amount ? ` · ${fmtNum(logVal(k, r.id) || 0)}/${fmtNum(v.amount)} ${esc(r.unit)}` : ''}</small></button></div>`;
}

/* ---------- Woche ---------- */
function calWeek(k){
  const wk = wKey(parseD(k)), days = weekDays(wk), tk = todayKey();
  if (isNarrow()) {   // Handy: Wochen-Agenda statt Zeitraster
    return `<div class="agenda">${days.map((d, i) => {
      const evs = eventsOn(d), tasks = db.tasks.filter(t => t.date === d), rts = db.routines.filter(r => r.time && plannedOn(r, d)), ds = dayRing(d), dls = deadlinesOn(d);
      const empty = !evs.length && !tasks.length && !rts.length && !dls.length;
      return `<div class="card ag-day ${d === tk ? 'is-today' : ''}"><button class="ag-head" data-action="cal-goday" data-d="${d}"><b>${WDS[i]} ${parseD(d).getDate()}.${parseD(d).getMonth() + 1}.</b>
          ${ds.den ? `<span class="ag-score">${bar(ds.score, 'var(--c-day)')}<small>${pct(ds.score)}</small></span>` : ''}</button>
        ${empty ? `<p class="hint">Nichts eingetragen</p>` : `<div class="list-gap">${dls.map(x => deadlineRow(x.s, x.g)).join('')}${evs.map(eventRow).join('')}${rts.sort(byTime).map(r => miniRoutine(r, d)).join('')}${tasks.map(t => taskRow(t, d)).join('')}</div>`}</div>`; }).join('')}</div>`;
  }
  const head = days.map((d, i) => { const ds = dayRing(d);
    return `<button class="wk-dh ${d === tk ? 'is-today' : ''}" data-action="cal-goday" data-d="${d}"><small>${WDS[i]}</small><b>${parseD(d).getDate()}</b>
      <span class="wk-score">${ds.den ? `<i style="width:${(ds.score || 0) * 100}%"></i>` : ''}</span></button>`; }).join('');
  const allday = days.map(d => { const evs = eventsOn(d).filter(e => !e.start), tasks = db.tasks.filter(t => t.date === d && !t.time);
    return `<div class="wk-ad">${deadlinesOn(d).filter(x => !x.g.time).map(dlChip).join('')}${evs.map(e => `<button class="chip-ev" style="--c:${catOf(e).c}" data-action="item-open" data-key="e:${e.id}" data-d="${e.date}">${esc(e.title)}</button>`).join('')}
      ${tasks.map(t => `<button class="chip-ev task ${t.done ? 'done' : ''}" style="--c:${catOf(t).c}" data-action="item-open" data-key="t:${t.id}" data-d="${t.date}">☐ ${esc(t.title)}</button>`).join('')}</div>`; }).join('');
  const cols = days.map(d => `<div class="tl-col" data-action="cal-col" data-d="${d}">${timedItems(d).map(it => block(it, d)).join('')}${nowLine(d)}</div>`).join('');
  return `<div class="card tl-card wk">
    <div class="wk-grid wk-top"><span></span>${head}</div>
    <div class="wk-grid wk-allday"><span class="hint" style="font-size:11px;text-align:right;padding-right:8px">ganztägig</span>${allday}</div>
    <div class="tl-scroll"><div class="tl wk-grid" style="--hh:${HOUR_H}px;height:${24 * HOUR_H}px">${hoursCol()}${cols}</div></div></div>`;
}

/* ---------- Monat ---------- */
function calMonth(k){
  const mk = k.slice(0, 7), [y, mo] = mk.split('-').map(Number), tk = todayKey();
  const start = monday(new Date(y, mo - 1, 1)), end = addDays(monday(new Date(y, mo, 0)), 6);
  let cells = '';
  for (let d = new Date(start); d <= end; d = addDays(d, 1)) {
    const dk = dKey(d), evs = eventsOn(dk), nTasks = db.tasks.filter(t => t.date === dk && !t.done).length, ds = dayRing(dk), dls = deadlinesOn(dk);
    cells += `<button class="cal-cell ${d.getMonth() !== mo - 1 ? 'other' : ''} ${dk === tk ? 'today' : ''} ${dls.length ? 'has-dl' : ''}" data-action="cal-goday" data-d="${dk}">
      <span class="num">${d.getDate()}</span>
      <span class="cal-evs">${dls.map(x => `<span class="cev dl" style="--c:${x.s.color}">🎯 ${esc(x.g.title)}</span>`).join('')}${evs.slice(0, Math.max(1, 3 - dls.length)).map(e => `<span class="cev" style="--c:${catOf(e).c}">${e.start ? `<b>${e.start}</b> ` : ''}${esc(e.title)}</span>`).join('')}${evs.length > Math.max(1, 3 - dls.length) ? `<span class="more">+${evs.length - Math.max(1, 3 - dls.length)} weitere</span>` : ''}${nTasks ? `<span class="more">☐ ${nTasks} Aufgabe${nTasks > 1 ? 'n' : ''}</span>` : ''}</span>
      <span class="cal-dots">${dls.map(x => `<i class="dl" style="background:${x.s.color}"></i>`).join('')}${evs.slice(0, 4).map(e => `<i style="background:${catOf(e).c}"></i>`).join('')}${nTasks ? '<i style="background:var(--muted)"></i>' : ''}</span>
      ${ds.den && dk <= tk ? `<span class="day-ring" title="Tagesring ${pct(ds.score)}">${ring(ds.score, 'var(--good)', 22, 4)}</span>` : ''}</button>`;
  }
  return `<div class="card cal"><div class="cal-head">${WDS.map(w => `<span>${w}</span>`).join('')}</div><div class="cal-grid">${cells}</div>
    <div class="cal-legend">${Object.values(CATS).map(c => `<span><i style="background:${c.c}"></i>${c.name}</span>`).join('')}<span><i style="background:var(--good)"></i>Tagesring</span></div></div>`;
}

/* ---------- Ansicht ---------- */
views.calendar = () => {
  // Nur Monatsansicht; ein Tag öffnet sich per Antippen, „← Monat“ führt zurück
  const m = ui.calView === 'day' ? 'day' : 'month', k = ui.calDate, tk = todayKey();
  const label = m === 'day' ? (k === tk ? 'Heute' : shortDate(k)) : monthLabel(k.slice(0, 7));
  const isNow = m === 'day' ? k === tk : k.slice(0, 7) === tk.slice(0, 7);
  return `${m === 'day' ? `<button class="link" data-action="cal-view" data-v="month" style="margin-bottom:12px">← ${monthLabel(k.slice(0, 7))}</button>` : ''}
    <div class="view-head"><div><h1>${m === 'day' ? (k === tk ? 'Heute' : WD_FULL[wdIdx(parseD(k))][0].toUpperCase() + WD_FULL[wdIdx(parseD(k))].slice(1)) : 'Kalender'}</h1><div class="sub">${m === 'day' ? longDate(k) : 'Tag antippen, um ihn zu öffnen'}</div></div></div>
    <div class="pnav" style="margin:-6px 0 16px auto;width:max-content;max-width:100%"><button class="btn" data-action="cal-today" style="${isNow ? 'visibility:hidden' : ''}">Heute</button>
      <button class="btn" data-action="cal-prev">‹</button><span class="lbl">${label}</span><button class="btn" data-action="cal-next">›</button></div>
    ${m === 'day' ? calDay(k) : m === 'week' ? calWeek(k) : calMonth(k)}`;
};
// nach dem Rendern: Zeitleiste auf sinnvolle Uhrzeit scrollen (oder Position behalten)
views.calendar.after = prevScroll => {
  const sc = $('.tl-scroll'); if (!sc) return;
  if (prevScroll != null) { sc.scrollTop = prevScroll; return; }
  const n = new Date(), showsToday = ui.calView === 'week' ? wKey(parseD(ui.calDate)) === wKey(n) : ui.calDate === todayKey();
  sc.scrollTop = Math.max(0, (showsToday ? n.getHours() - 1.5 : 7) * HOUR_H);
};

function calShift(dir){
  const m = ui.calView === 'day' ? 'day' : 'month';
  if (m === 'day') ui.calDate = addDaysKey(ui.calDate, dir);
  else if (m === 'week') ui.calDate = addDaysKey(ui.calDate, 7 * dir);
  else { const d = parseD(ui.calDate); d.setDate(1); d.setMonth(d.getMonth() + dir); ui.calDate = dKey(d); }
  ui.keepScroll = true; render();
}
// „+ Training“: Termin mit Kategorie Sport (und Programm, falls es nur eines gibt)
actions['ev-training'] = el => {
  if (!db.programs.length) { toast('Leg zuerst unter „Mehr“ ein Trainingsprogramm an.'); return openProgramModal(null); }
  openEventModal({ date: el.dataset.d || ui.calDate, category:'sport', programId: db.programs.length === 1 ? db.programs[0].id : '' });
};
actions['cal-view']  = el => { ui.calView = el.dataset.v; saveUI(); render(); scrollTo({ top:0 }); };
actions['cal-prev']  = () => calShift(-1);
actions['cal-next']  = () => calShift(1);
actions['cal-today'] = () => { ui.calDate = todayKey(); render(); };
actions['cal-goday'] = el => { ui.view = 'calendar'; ui.calView = 'day'; ui.calDate = el.dataset.d; saveUI(); render(); scrollTo({ top:0 }); };
// Klick in eine freie Stelle der Zeitleiste → neuer Termin zu dieser Uhrzeit
actions['cal-col'] = (el, e) => {
  if (e.target !== el) return;
  const y = e.clientY - el.getBoundingClientRect().top, h = clamp(Math.floor(y / HOUR_H), 0, 23);
  const half = (y / HOUR_H) % 1 >= .5 ? '30' : '00';
  openEventModal({ date: el.dataset.d, start: pad(h) + ':' + half });
};
