/* =========================================================
   Bereich „Sprints“: Übersicht + Detailseite
   ========================================================= */
function sprintMeta(s){
  const ph = sprintPhase(s), d = sprintDays(s);
  if (ph === 'planned') { const n = daysBetween(todayKey(), s.start); return `startet ${n === 1 ? 'morgen' : `in ${n} Tagen`}`; }
  if (ph === 'done') return 'abgeschlossen';
  return `Tag ${d.day} von ${d.total} · noch ${d.left} Tag${d.left === 1 ? '' : 'e'}`;
}
const sprintRange = s => `${parseD(s.start).getDate()}.${parseD(s.start).getMonth() + 1}. – ${parseD(s.end).getDate()}.${parseD(s.end).getMonth() + 1}.${s.end.slice(0, 4)}`;

function sprintCard(s){
  const st = sprintStats(s), ga = goalsAvg(s), ph = sprintPhase(s), d = sprintDays(s);
  return `<button class="card sp-card" style="--c:${s.color}" data-action="sprint-open" data-id="${s.id}">
    ${ring(st.score, s.color, 96, 10, '', ph === 'active' ? st.expected : null)}
    <div class="sp-body"><b>${esc(s.emoji)} ${esc(s.name)}</b><small>${sprintRange(s)} · ${sprintMeta(s)}</small>
      ${ph === 'active' ? `<div class="sp-time"><span class="hint">Zeit</span>${bar(d.timeP, 'var(--muted)')}</div>` : ''}
      <div class="meta">${st.score == null ? `<span class="badge">keine Routinen</span>` : `<span class="badge">↻ ${sprintRoutines(s).length} Routinen</span>`}
        ${s.goals.length ? `<span class="badge">🎯 ${topGoals(s).filter(g => goalProgress(g) >= 1).length}/${topGoals(s).length} Ziele · ${pct(ga)}</span>` : ''}</div>
      ${nextDeadline(s) ? `<small class="sp-next">📅 ${esc(nextDeadline(s).title)} · ${dueText(nextDeadline(s).deadline)}</small>` : ''}</div></button>`;
}

function sprintList(){
  const all = sortedSprints();
  const groups = [['active', 'Läuft gerade'], ['planned', 'Geplant'], ['done', 'Abgeschlossen']];
  let html = `<div class="view-head"><div><h1>Sprints</h1><div class="sub">Zeiträume mit eigenen Zielen und Routinen</div></div>
    <button class="btn primary" data-action="sprint-new" style="margin-left:auto">+ Neuer Sprint</button></div>`;
  if (!all.length) return html + `<div class="empty"><div class="big">🚩</div><h3>Noch keine Sprints</h3>
      <p>Ein Sprint ist eine Phase mit klarem Fokus, z. B. „Prüfungsphase 1.1.–15.3.“ oder „Marathon-Vorbereitung“. Er bekommt eigene Ziele und Routinen und einen Ring, der sich über die Zeit füllt.</p>
      <button class="btn primary" data-action="sprint-new">+ Ersten Sprint anlegen</button></div>`;
  for (const [ph, label] of groups) {
    const list = all.filter(s => sprintPhase(s) === ph);
    if (list.length) html += `<div class="section-title">${label}<span class="grow"></span></div><div class="sp-grid">${list.map(sprintCard).join('')}</div>`;
  }
  return html;
}

function goalRow(s, g){
  if (g.color) s = { ...s, color:g.color };            // eigene Ziel-Farbe (Unterziele erben sie)
  const p = goalProgress(g), done = p >= 1;
  const dl = g.deadline ? `<span class="goal-dl ${!done && g.deadline < todayKey() ? 'late' : ''}">📅 ${shortDate(g.deadline)}${g.time ? ' · ' + g.time : ''} · ${done ? 'geschafft' : dueText(g.deadline)}</span>` : '';
  const edit = `<button class="icon-btn" data-action="sg-edit" data-sprint="${s.id}" data-id="${g.id}" title="Bearbeiten">✎</button>`;
  // „dafür gemacht“: Routinen, Aufgaben, Termine, die zu diesem Ziel gehören (ändert nicht den Fortschritt)
  const act = goalActivity(g);
  const actLine = act.linked ? `<div class="goal-act">💪 <b>${act.total}×</b> dafür gemacht${act.week ? ` · diese Woche ${act.week}×` : ''}${act.last ? ` · zuletzt ${act.last === todayKey() ? 'heute' : shortDate(act.last)}` : ''}
    <span class="grow"></span><button class="link" data-action="task-new" data-goal="${g.id}" data-d="${todayKey()}">+ Aufgabe dafür</button></div>`
    : `<div class="goal-act muted"><span class="grow"></span><button class="link" data-action="task-new" data-goal="${g.id}" data-d="${todayKey()}">+ Aufgabe dafür</button></div>`;
  // Unterziele: stehen eingerückt im Oberziel; das Oberziel zeigt dann nur den Durchschnitt
  const subs = goalSubs(g);
  const addSub = g.parentId ? '' : `<button class="link" data-action="sg-new" data-sprint="${s.id}" data-parent="${g.id}">+ Unterziel</button>`;
  const subBox = g.parentId ? '' : `${subs.length ? `<div class="goals subgoals">${subs.map(x => goalRow(s, x)).join('')}</div>` : ''}<div class="sub-add">${addSub}</div>`;
  const wrap = (inner, cls = '') => `<div class="goal ${done ? 'done' : ''} ${g.parentId ? 'is-sub' : ''} ${cls}" style="--c:${s.color}">${inner}${actLine}${subBox}</div>`;
  if (subs.length) return wrap(`<div class="goal-top"><span class="goal-pc">${pct(p)}</span><b>${goalName(g)}${dl}<small class="hint" style="font-weight:500">${subs.filter(x => goalProgress(x) >= 1).length} von ${subs.length} Unterzielen geschafft</small></b>${edit}</div>
      ${bar(p, s.color)}`);
  if (g.type === 'routine') {
    const st = routineGoalStats(g), names = routinesForGoal(g), active = sprintPhase(s) === 'active';
    return wrap(`<div class="goal-top"><span class="goal-pc">${pct(p)}</span><b>${goalName(g)}</b>${edit}</div>
      ${bar(p, s.color, active && st ? st.expected : null)}
      <p class="hint">${names.length ? names.map(r => esc((r.emoji ? r.emoji + ' ' : '') + r.name)).join(' · ') : 'Keine Routine verknüpft'}${active && st && st.score != null ? ` · Soll bis gestern ${pct(st.expected)}` : ''}</p>`);
  }
  if (g.type === 'check') return wrap(`<div class="goal-top"><button class="tick-btn" data-action="sg-toggle" data-sprint="${s.id}" data-id="${g.id}"><span>${done ? '✓' : ''}</span></button>
      <b>${goalName(g)}${dl}</b>${edit}</div>`);
  if (g.type === 'manual') return wrap(`<div class="goal-top"><span class="goal-pc">${pct(p)}</span><b>${goalName(g)}${dl}</b>${edit}</div>
      <div class="manual-row"><input type="range" min="0" max="100" step="5" value="${+g.manual || 0}" data-range="goal-manual" data-id="${g.id}"><b data-out="${g.id}">${+g.manual || 0}%</b></div>
      <p class="hint">Deine Einschätzung: Wie weit bist du? Schieb den Regler, wenn du Fortschritte merkst.</p>${goalSpark(g, s.color)}`);
  if (g.type === 'steps') return wrap(`<div class="goal-top"><span class="goal-pc">${pct(p)}</span><b>${goalName(g)}${dl}</b>${edit}</div>
      ${bar(p, s.color)}
      <div class="ex-list">${(g.steps || []).map((x, i) => `<label class="ex-item ${x.done ? 'done' : ''}"><input type="checkbox" data-action="sg-step" data-id="${g.id}" data-i="${i}" ${x.done ? 'checked' : ''}><span>${i + 1}. ${esc(x.text)}</span></label>`).join('')}</div>`);
  const u = g.unit ? ` <small>${esc(g.unit)}</small>` : '';
  const lower = +g.target < +g.start, rem = Math.abs(+g.target - +g.current);
  const left = done ? 'Geschafft – stark! 💪' : `Noch ${goalVal(g, rem)}${g.unit ? ' ' + esc(g.unit) : ''} ${g.type === 'time' ? (lower ? 'schneller' : 'mehr') : (lower ? 'weniger' : '')}`.trim();
  return wrap(`<div class="goal-top"><span class="goal-pc">${pct(p)}</span><b>${goalName(g)}${dl}</b>${edit}</div>
    ${bar(p, s.color)}
    <div class="goal-nums"><span>Start <b>${goalVal(g, g.start)}</b></span><span>Aktuell <b style="color:var(--c)">${goalVal(g, g.current)}</b>${u}</span><span>Ziel <b>${goalVal(g, g.target)}</b></span></div>
    <form class="upd" data-form="sg-val" data-sprint="${s.id}" data-id="${g.id}"><input name="v" inputmode="decimal" autocomplete="off" placeholder="${g.type === 'time' ? 'Neuer Stand, z. B. 5:30' : 'Neuer Stand'}"><button class="btn sm primary">Eintragen</button></form>
    <p class="hint">${left}</p>${goalSpark(g, s.color)}`);
}

// Zeitleiste der Phase: Start → Ende, heute, Deadlines als Markierungen
function phaseLine(s){
  const total = Math.max(1, daysBetween(s.start, s.end)), pos = k => clamp(daysBetween(s.start, k) / total) * 100;
  const ph = sprintPhase(s), tk = todayKey(), d = sprintDays(s);
  const dls = s.goals.filter(g => g.deadline && g.type !== 'routine').sort((a, b) => a.deadline < b.deadline ? -1 : 1);
  const pins = dls.map((g, i) => { const done = goalProgress(g) >= 1, late = !done && g.deadline < tk;
    return `<button class="pin ${i % 2 ? 'down' : 'up'} ${done ? 'done' : ''} ${late ? 'late' : ''}" style="left:${pos(g.deadline)}%" data-action="sg-edit" data-sprint="${s.id}" data-id="${g.id}"
      title="${esc(g.title)} · ${shortDate(g.deadline)}${g.time ? ' ' + g.time : ''}"><i></i><span>${done ? '✓ ' : ''}${esc(g.title.length > 22 ? g.title.slice(0, 21) + '…' : g.title)}</span><small>${shortDate(g.deadline)}</small></button>`; }).join('');
  const next = dls.find(g => goalProgress(g) < 1 && g.deadline >= tk);
  return `<div class="card" style="--c:${s.color}"><div class="card-title"><h2>Phase</h2><span class="grow"></span>
      <span class="hint">${next ? `Nächste Deadline: <b style="color:var(--text)">${esc(next.title)}</b> ${dueText(next.deadline)}` : sprintMeta(s)}</span></div>
    <div class="phase ${dls.length ? 'has-pins' : ''}"><div class="phase-bar"><i style="width:${ph === 'planned' ? 0 : d.timeP * 100}%"></i></div>
      ${ph === 'active' ? `<span class="phase-now" style="left:${pos(tk)}%" title="heute">${dls.length ? '' : '<small>heute</small>'}</span>` : ''}${pins}</div>
    <div class="phase-ends"><span>${shortDate(s.start)}</span>${ph === 'active' && dls.length ? `<span class="phase-legend"><i></i>heute · Tag ${d.day} von ${d.total}</span>` : ''}<span>${shortDate(s.end)}</span></div></div>`;
}
// Nächste offene Deadline eines Sprints (für Karten auf „Heute“ und in der Liste)
const nextDeadline = s => s.goals.filter(g => g.deadline && g.type !== 'routine' && goalProgress(g) < 1 && g.deadline >= todayKey())
  .sort((a, b) => a.deadline < b.deadline ? -1 : 1)[0];

function sprintDetail(s){
  const st = sprintStats(s), ph = sprintPhase(s), d = sprintDays(s), ga = goalsAvg(s), stat = scoreStatus(st);
  const rts = sprintRoutines(s).sort(byTime);
  let html = `<button class="link" data-action="sprint-back" style="margin-bottom:12px">← Alle Sprints</button>
    <div class="view-head"><div><h1>${esc(s.emoji)} ${esc(s.name)}</h1><div class="sub">${sprintRange(s)} · ${sprintMeta(s)}</div></div>
      <button class="btn" data-action="sprint-edit" data-id="${s.id}" style="margin-left:auto">✎ Bearbeiten</button></div>
    <div class="card prog-hero" style="--c:${s.color}">
      ${ring(st.score, s.color, 190, 16, 'Routinen', ph === 'active' ? st.expected : null)}
      <div class="prog-facts">
        ${s.notes ? `<p class="hint" style="font-size:14px;color:var(--text);margin-bottom:4px">${esc(s.notes)}</p>` : ''}
        <div class="row"><span>Zeit</span><b>${ph === 'planned' ? 'noch nicht gestartet' : `${d.day} / ${d.total} Tage`}</b></div>
        ${ph !== 'planned' ? `<div>${bar(d.timeP, 'var(--muted)')}</div>` : ''}
        <div class="row"><span>Routinen-Score</span><b>${st.score == null ? '–' : `${pct(st.score)} <span class="status ${stat.cls}" style="margin-left:6px">${stat.txt}</span>`}</b></div>
        ${ph === 'active' && st.score != null ? `<div class="row"><span>Soll bis gestern</span><b>${pct(st.expected)}</b></div><div class="row"><span>Maximal noch möglich</span><b>${pct(st.possible)}</b></div>` : ''}
        <div class="row"><span>Ziele</span><b>${s.goals.length ? `${topGoals(s).filter(g => goalProgress(g) >= 1).length} / ${topGoals(s).length} · Ø ${pct(ga)}` : '–'}</b></div>
      </div></div>`;

  html += phaseLine(s);

  html += goalsCard(s, `<p class="hint">Was steht in dieser Phase an? Zum Beispiel <b>Deadlines</b> wie „Klausur Statistik am 12.2.“, die auch im Kalender erscheinen, oder <b>Dranbleiben</b>-Ziele wie „Sport trotzdem durchziehen“, die du mit Routinen verknüpfst.</p>`);

  html += `<div class="card"><div class="card-title"><h2>↻ Sprint-Routinen</h2><span class="grow"></span>${ph !== 'done' ? `<button class="btn sm primary" data-action="rt-new" data-sprint="${s.id}">+ Routine</button>` : ''}</div>
    ${rts.length ? `<div class="list">${rts.map(r => { const v = curVersion(r), pr = st.weeks ? perRoutine(st).find(x => x.r.id === r.id) : null;
      return `<div class="li" style="--c:${r.color}"><span class="ic">${esc(r.emoji || '•')}</span>
        <div class="body"><b>${esc(r.name)}</b><small>${[rhythmLabel(v), r.time, v.weight > 1 ? '×' + v.weight : null, r.start > todayKey() ? 'ab ' + shortDate(r.start) : null].filter(Boolean).join(' · ')}</small></div>
        ${pr ? `<span class="badge">${pct(pr.p)}</span>` : ''}<button class="icon-btn" data-action="rt-edit" data-id="${r.id}" title="Bearbeiten">✎</button></div>`; }).join('')}</div>`
    : `<p class="hint">Routinen, die nur während des Sprints laufen, z. B. „Jeden Tag 2 Stunden lernen“. Sie zählen in den Sprint-Ring und in deinen normalen Wochen-Score.</p>`}</div>`;

  if (st.score != null && ph !== 'planned') {
    html += `<div class="card"><div class="card-title"><h2>Sprint-Verlauf pro Woche</h2><span class="grow"></span><span class="hint">Der Sprint-Ring, aufgeteilt nach Wochen</span></div>
      <div class="wrows">${st.weeks.filter(w => w.overlap && w.days[0] <= todayKey()).map(w => `<button class="wrow" data-action="goto-week" data-d="${w.days[0]}">
        <span class="t"><b>${weekLabel(w.wk)}</b><small>${w.score == null ? 'keine Sprint-Routinen geplant' : w.overlap === 7 ? 'ganze Woche im Sprint' : `nur ${w.overlap} Tag${w.overlap === 1 ? '' : 'e'} davon im Sprint`}</small></span>
        ${bar(w.score, s.color)}<span class="p">${pct(w.score)}</span></button>`).join('')}</div></div>`;
  }

  if (ph === 'done' || d.left <= 3 && ph === 'active') {
    html += `<div class="card"><div class="card-title"><h2>✍️ Rückblick</h2></div>
      <form data-form="sprint-review" data-id="${s.id}" class="list-gap"><textarea name="review" rows="4" placeholder="Was lief gut? Was nimmst du für den nächsten Sprint mit?">${esc(s.review || '')}</textarea>
        <div><button class="btn primary sm">Speichern</button></div></form></div>`;
  }
  return html;
}

// Ziel-Liste (Sprint und Jahr): nur Oberziele, Unterziele stehen jeweils darin
function goalsCard(s, emptyHint){
  const top = topGoals(s);
  const dls = top.filter(g => g.deadline && g.type !== 'routine').sort((a, b) => (a.deadline + (a.time || '99')) < (b.deadline + (b.time || '99')) ? -1 : 1);
  const rgs = top.filter(g => g.type === 'routine' && !goalSubs(g).length), others = top.filter(g => !dls.includes(g) && !rgs.includes(g));
  const sect = (title, list) => list.length ? `${title ? `<div class="goal-sect">${title}</div>` : ""}<div class="goals">${list.map(g => goalRow(s, g)).join('')}</div>` : '';
  return `<div class="card"><div class="card-title"><h2>🎯 Ziele</h2><span class="grow"></span><button class="btn sm primary" data-action="sg-new" data-sprint="${s.id}">+ Ziel</button></div>
    ${top.length ? sect('📅 Deadlines', dls) + sect('🔁 Dranbleiben', rgs) + sect(dls.length || rgs.length ? 'Weitere Ziele' : '', others) : emptyHint}</div>`;
}

// Jahresziele (aus „Fortschritt → Jahr“)
views.year = () => {
  const y = ui.year || String(today().getFullYear()), s = yearSet(y, false), tk = todayKey();
  const yst = yearScore(y), top = s ? topGoals(s) : [], ga = s ? goalsAvg(s) : null;
  const tp = clamp((daysBetween(y + '-01-01', tk) + 1) / (daysBetween(y + '-01-01', y + '-12-31') + 1));
  let html = `<button class="link" data-action="year-back" style="margin-bottom:12px">← Fortschritt</button>
    <div class="view-head"><div><h1>📅 Jahresziele ${y}</h1><div class="sub">Große Ziele fürs Jahr, aufgeteilt in Unterziele</div></div>
      <div class="seg2" style="margin-left:auto"><button data-action="year-go" data-y="${+y - 1}">‹ ${+y - 1}</button><button data-action="year-go" data-y="${+y + 1}">${+y + 1} ›</button></div></div>
    <div class="card prog-hero" style="--c:var(--c-year)">
      ${ring(ga, 'var(--c-year)', 160, 14, 'Ziele')}
      <div class="prog-facts">
        <div class="row"><span>Ziele geschafft</span><b>${top.length ? `${top.filter(g => goalProgress(g) >= 1).length} / ${top.length}` : '–'}</b></div>
        ${tk.slice(0, 4) === y ? `<div class="row"><span>Jahr vergangen</span><b>${pct(tp)}</b></div><div>${bar(tp, 'var(--muted)')}</div>` : ''}
        <div class="row"><span>Tagesringe im Jahr</span><b>${yst.score == null ? '–' : pct(yst.score)}</b></div>
      </div></div>`;
  const empty = `<p class="hint">Was willst du ${y} erreichen? Zum Beispiel „Halbmarathon laufen“, „Handstand lernen“ oder „Bachelor abschließen“.
    Jedes Ziel kannst du in <b>Unterziele</b> aufteilen. Alle Ziele kannst du bei Aufgaben, Terminen und Routinen auswählen, wenn sie darauf einzahlen.</p>`;
  html += s ? goalsCard(s, empty) : `<div class="card"><div class="card-title"><h2>🎯 Ziele</h2><span class="grow"></span><button class="btn sm primary" data-action="sg-new" data-year="${y}">+ Ziel</button></div>${empty}</div>`;
  return html;
};
actions['year-open'] = el => { ui.view = 'year'; ui.year = el.dataset.y; saveUI(); render(); scrollTo({ top:0 }); };
actions['year-go']   = el => { ui.year = el.dataset.y; saveUI(); render(); };
actions['year-back'] = () => { ui.view = 'progress'; saveUI(); render(); scrollTo({ top:0 }); };

views.sprints = () => {
  const s = ui.sprintId ? sprintById(ui.sprintId) : null;
  return s ? sprintDetail(s) : sprintList();
};
actions['sprint-open'] = el => { ui.view = 'sprints'; ui.sprintId = el.dataset.id; saveUI(); render(); scrollTo({ top:0 }); };
actions['sprint-back'] = () => { ui.sprintId = null; saveUI(); render(); scrollTo({ top:0 }); };
