/* =========================================================
   Bereich „Heute“: nur der Tag zählt
   - großer Tagesring: wie viel von heute ist erledigt
     (Routinen + Aufgaben + Trainings; Mengen anteilig)
   - eine Liste für den ganzen Tag: erst alles mit Uhrzeit
     (chronologisch, mit „jetzt“-Markierung), dann ohne Uhrzeit
   ========================================================= */
const byTime = (a, b) => (a.time || '99') < (b.time || '99') ? -1 : (a.time || '99') > (b.time || '99') ? 1 : a.createdAt - b.createdAt;

function dayTitle(k){
  const tk = todayKey();
  if (k === tk) return 'Heute';
  if (k === addDaysKey(tk, -1)) return 'Gestern';
  if (k === addDaysKey(tk, 1)) return 'Morgen';
  return shortDate(k);
}

function rtRow(r, k, flexMode){
  const v = versionAt(r, k), c = creditOn(r, k), done = c >= 1, val = logVal(k, r.id), future = isFutureDay(k);
  const sp = r.sprintId ? sprintById(r.sprintId) : null, prog = r.programId ? programById(r.programId) : null;
  const goals = (r.goalIds || []).map(goalById).filter(Boolean);
  const meta = [flexMode ? null : rhythmLabel(v), v.weight > 1 ? '×' + v.weight + ' wichtig' : null, sp ? sp.emoji + ' ' + sp.name : null,
    goals.length ? '🎯 ' + goals.map(g => g.title).join(', ') : null].filter(Boolean);
  let amt = '';
  if (v.amount) {
    amt = ui.editAmt === r.id
      ? `<form class="amt-form" data-form="amt" data-id="${r.id}" data-d="${k}"><input name="v" inputmode="decimal" value="${val != null ? fmtNum(val) : ''}" placeholder="0" autocomplete="off"><button class="btn sm primary">OK</button><button type="button" class="btn sm ghost" data-action="amt-cancel">✕</button></form>`
      : `<button class="rt-amt" data-action="rt-amount" data-id="${r.id}" data-d="${k}" title="Menge eintragen">${fmtNum(val || 0)} / ${fmtNum(v.amount)}${r.unit ? ' ' + esc(r.unit) : ''}</button>`;
  }
  let pill = '';
  if (flexMode) {
    const fp = flexProgress(r, wKey(parseD(k)));
    if (fp) pill = `<span class="wk-pill ${fp.got >= fp.target ? 'full' : ''}" title="Diese Woche">${fmtNum(fp.got)}/${fp.target} Woche</span>`;
  }
  const st = streakOf(r);
  return `<div class="rt ${done ? 'done' : ''}" style="--c:${r.color}">
    <button class="tick-btn" data-action="rt-toggle" data-id="${r.id}" data-d="${k}" ${future ? 'disabled' : ''} title="${done ? 'Abhaken rückgängig' : 'Erledigt'}">
      ${c > 0 && c < 1 ? `<span class="fill" style="height:${c * 100}%"></span>` : ''}<span style="position:relative">${done ? '✓' : ''}</span></button>
    <button class="rt-body" data-action="item-open" data-key="r:${r.id}" data-d="${k}"><b><span class="nm">${esc(r.emoji ? r.emoji + ' ' : '')}${esc(r.name)}</span>${itemMarks(k, 'r:' + r.id)}</b>${meta.length ? `<small>↻ ${esc(meta.join(' · '))}</small>` : ''}</button>
    ${prog ? `<button class="btn sm" data-action="pg-view" data-id="${prog.id}" title="Übungen von „${esc(prog.name)}“">${esc(prog.emoji || '🏋️')} Übungen</button>` : ''}
    ${amt}${pill}${st.n >= 2 ? `<span class="streak" title="${st.n} ${st.unit} in Folge${st.jokers ? ` · ${st.jokers}× Joker genutzt (1 verpasster Tag pro Woche ist erlaubt)` : ''}">🔥 ${st.n}${st.jokers ? ' 🛡' : ''}</span>` : ''}
    <button class="icon-btn" data-action="rt-edit" data-id="${r.id}" title="Bearbeiten">✎</button>
  </div>`;
}

views.today = () => {
  const k = ui.day, tk = todayKey(), isToday = k === tk, paused = isPause(k);
  const head = `<div class="view-head"><div><h1>${dayTitle(k)}</h1><div class="sub">${longDate(k)} · KW ${isoWeek(parseD(k)).w}</div></div>
    <div class="pnav"><button class="btn" data-action="day-today" style="${isToday ? 'visibility:hidden' : ''}">Heute</button>
      <button class="btn" data-action="day-prev" title="Tag zurück">‹</button><span class="lbl">${shortDate(k)}</span><button class="btn" data-action="day-next" title="Tag vor">›</button></div></div>`;

  // Ganz am Anfang: Einstieg mit Vorschlägen
  if (!db.routines.length && !db.events.length && !db.tasks.length) return `<div class="day-wrap">${head}
    <div class="card" style="text-align:center;padding:34px 22px">
      <div style="font-size:42px">🌱</div><h2 style="font-family:var(--serif);font-size:24px;margin:6px 0 8px">Was steht an?</h2>
      <p class="hint" style="max-width:520px;margin:0 auto 18px;font-size:14px">Hier siehst du jeden Tag alles, was zu tun ist: Routinen, Termine, Aufgaben und Trainings. Starte mit ein paar Routinen, die du regelmäßig machen willst, oder trag einfach etwas ein.</p>
      <div class="chips">${TEMPLATES.map((t, i) => `<button class="chip-btn" data-action="rt-new" data-tpl="${i}">${t.emoji} ${esc(t.name)}</button>`).join('')}</div>
      <button class="btn primary" data-action="rt-new" style="margin-top:18px">+ Eigene Routine</button>
      <div style="max-width:520px;margin:22px auto 0">${quickForm(k)}</div></div></div>`;

  const dp = dayProgress(k), open = dp.nTotal - dp.nDone;
  const partTxt = [['rt', '↻ Routinen'], ['task', '☑ Aufgaben'], ['train', '💪 Training']]
    .filter(([key]) => dp.count[key][1]).map(([key, l]) => `<span class="badge">${l} ${dp.count[key][0]}/${dp.count[key][1]}</span>`).join('');
  const msg = !dp.total ? (paused ? '🌴 Pausentag' : 'Heute ist nichts geplant. Genieß den Tag!')
    : dp.p >= .999 ? 'Alles geschafft – stark! 🎉'
    : `Noch ${open} ${open === 1 ? 'Task' : 'Tasks'} offen`;
  const weighted = db.routines.some(r => plannedOn(r, k) && (versionAt(r, k).weight || 1) > 1);
  const hero = `<div class="card day-hero">
      ${ring(dp.p, 'var(--good)', 170, 14, dp.total ? 'erledigt' : '')}
      <div class="dh-text"><b class="dh-big">${dp.total ? `${dp.nDone} von ${dp.nTotal}` : '–'}</b><span class="dh-msg">${msg}</span>
        ${weighted && dp.total && dp.p < .999 ? `<span class="hint">Wichtige Routinen (×2, ×3) zählen in den Prozent mehrfach.</span>` : ''}
        <div class="dh-parts">${partTxt}${dayBonus(k) ? `<button class="badge bonus" data-action="day-bonus" data-d="${k}" title="Bonus ansehen">⭐ ${dayBonus(k)}× Bonus</button>` : ''}${k <= tk ? `<button class="badge add-bonus" data-action="day-bonus" data-d="${k}" title="Etwas gemacht, das nicht auf dem Plan stand">+ Bonus</button>` : ''}</div></div>
      <div class="dh-quick">${quickForm(k)}</div></div>`;

  // Einträge sammeln
  const active = paused ? [] : db.routines.filter(r => isActiveOn(r, k));
  const fixed = active.filter(r => plannedOn(r, k)).sort(byTime);
  const flex = active.filter(r => versionAt(r, k).kind === 'weekly').sort(byTime);
  const notToday = active.filter(r => !plannedOn(r, k) && versionAt(r, k).kind !== 'weekly');
  const evs = eventsOn(k), tks = tasksOn(k).filter(t => t.kind !== 'deadline'), dls = deadlinesOn(k);
  // „bis Deadline“: stehen ab dem Anlegen täglich optional auf dem Plan, bis sie erledigt sind
  const dlTasks = db.tasks.filter(t => t.kind === 'deadline' && (t.from || t.date) <= k && (t.done ? t.doneAt === k : (k <= t.date || k === tk)))
    .sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt - b.createdAt);
  const timed = [
    ...dls.filter(x => x.g.time).map(x => ({ t:x.g.time, html:deadlineRow(x.s, x.g) })),
    ...fixed.filter(r => r.time).map(r => ({ t:r.time, html:rtRow(r, k, false) })),
    ...evs.filter(e => e.start).map(e => ({ t:e.start, html:eventRow(e) })),
    ...tks.filter(t => t.time && t.date === k).map(t => ({ t:t.time, html:taskRow(t, k) })),
  ].sort((a, b) => a.t < b.t ? -1 : a.t > b.t ? 1 : 0);
  const untimed = [
    ...dls.filter(x => !x.g.time).map(x => deadlineRow(x.s, x.g)),
    ...evs.filter(e => !e.start).map(eventRow),
    ...fixed.filter(r => !r.time).map(r => rtRow(r, k, false)),
    ...tks.filter(t => !(t.time && t.date === k)).map(t => taskRow(t, k)),
  ];

  let list = '';
  if (timed.length) {
    const now = new Date(), nowT = pad(now.getHours()) + ':' + pad(now.getMinutes());
    let nowShown = !isToday;
    list += `<div class="section-title">Zeitplan<span class="grow"></span></div><div class="day-list">`;
    for (const it of timed) {
      if (!nowShown && it.t > nowT) { list += `<div class="now-mark"><span>${nowT}</span>jetzt</div>`; nowShown = true; }
      list += `<div class="dl-row ${isToday && it.t < nowT ? 'past' : ''}"><span class="dl-time">${it.t}</span>${it.html}</div>`;
    }
    if (!nowShown) list += `<div class="now-mark"><span>${nowT}</span>jetzt</div>`;
    list += `</div>`;
  }
  if (untimed.length) list += `<div class="section-title">${timed.length ? 'Ohne Uhrzeit' : 'Heute zu tun'}<span class="grow"></span></div><div class="day-list">${untimed.join('')}</div>`;
  if (paused) list += `<div class="pause-card" style="margin-top:20px"><span class="big">🌴</span><div class="grow"><b>Pausentag</b><p class="hint">Routinen zählen heute nicht. „X-mal pro Woche“-Ziele werden anteilig gekürzt.</p></div><button class="btn sm" data-action="pause-toggle">Aufheben</button></div>`;
  if (dlTasks.length) list += `<div class="section-title">⏳ Bis Deadline<span class="grow"></span><span style="text-transform:none;letter-spacing:0;font-weight:500">optional, zählt erst in der Deadline-Woche</span></div><div class="day-list">${dlTasks.map(t => taskRow(t, k)).join('')}</div>`;
  if (flex.length) list += `<div class="section-title">Wochenziele<span class="grow"></span><span style="text-transform:none;letter-spacing:0;font-weight:500">zählen für die Woche</span></div><div class="day-list">${flex.map(r => rtRow(r, k, true)).join('')}</div>`;
  if (!timed.length && !untimed.length && !flex.length && !dlTasks.length && !paused) list += `<p class="hint" style="text-align:center;margin-top:26px">Nichts eingetragen. Oben kannst du schnell etwas hinzufügen.</p>`;
  if (notToday.length) list += `<p class="hint" style="margin-top:16px">Heute nicht dran: ${notToday.map(r => esc((r.emoji ? r.emoji + ' ' : '') + r.name)).join(', ')}</p>`;

  // Laufende Sprints klein am Ende
  const sprints = activeSprints();
  const spHtml = sprints.length ? `<div class="sp-chips">${sprints.map(s => { const st = sprintStats(s), d = sprintDays(s);
    return `<button class="sp-chip" style="--c:${s.color}" data-action="sprint-open" data-id="${s.id}">${ring(st.score, s.color, 44, 5, '')}
      <span class="sp-body"><b>${esc(s.emoji)} ${esc(s.name)}</b><small>Tag ${d.day} von ${d.total}${s.goals.length ? ` · 🎯 ${s.goals.filter(g => goalProgress(g) >= 1).length}/${s.goals.length}` : ''}${nextDeadline(s) ? ` · 📅 ${esc(nextDeadline(s).title)} ${dueText(nextDeadline(s).deadline)}` : ''}</small></span><span class="hint">→</span></button>`; }).join('')}</div>` : '';

  const foot = `<div class="day-foot">
    ${paused ? '' : `<button class="link" data-action="pause-toggle">🌴 Pausentag</button>`}${inboxHint(k)}</div>
    ${k < tk ? `<p class="hint" style="text-align:center;margin-top:8px">Du kannst vergangene Tage nachtragen.</p>` : ''}`;
  return `<div class="day-wrap">${head}${hero}${intentCard(k)}${backupBanner(k)}${focusCard(k)}${todayReview(k)}${list}${pausedRoutinesLine(k)}${eveningCard(k)}${spHtml}${foot}</div>`;
};

actions['day-prev']  = () => { ui.day = addDaysKey(ui.day, -1); ui.editAmt = null; render(); };
actions['day-next']  = () => { ui.day = addDaysKey(ui.day, 1); ui.editAmt = null; render(); };
actions['day-today'] = () => { ui.day = todayKey(); ui.editAmt = null; render(); };
actions['goto-day']  = el => { ui.view = 'today'; ui.day = el.dataset.d; saveUI(); render(); scrollTo({ top:0 }); };
