/* =========================================================
   Detailansicht: Routine, Aufgabe oder Termin antippen
   - Überblick (Status, Serie, Woche, Ziel …)
   - Notiz für den Tag
   - ⭐ Bonus: „mehr gemacht als geplant“ – zählt nicht in die
     Prozent, wird aber am Tag und in der Woche angezeigt
   Gespeichert in db.journal[Datum]["r:id" | "t:id" | "e:id"] = { note, bonus }
   ========================================================= */
const jGet = (k, key) => (db.journal[k] || {})[key] || null;
function jUpdate(k, key, fn){
  const day = db.journal[k] = db.journal[k] || {};
  const e = day[key] = day[key] || { note:'', bonus:0 };
  fn(e);
  if (!e.note && !e.bonus) delete day[key];
  if (!Object.keys(day).length) delete db.journal[k];
}
function bonusInRange(a, b){
  let n = 0;
  for (const k in db.journal) if (k >= a && k <= b) for (const key in db.journal[k]) n += db.journal[k][key].bonus || 0;
  return n;
}
const dayBonus = k => bonusInRange(k, k);
// kleine Markierungen hinter dem Titel in Listen
function itemMarks(k, key){
  const j = jGet(k, key); if (!j) return '';
  return `${j.bonus ? ` <span class="mark-bonus" title="${j.bonus}× Bonus">⭐${j.bonus > 1 ? j.bonus : ''}</span>` : ''}${j.note ? ' <span class="mark-note" title="Notiz vorhanden">📝</span>' : ''}`;
}

let itemCtx = null;                                     // { key, k }
actions['item-open'] = el => { itemCtx = { key:el.dataset.key, k:el.dataset.d || todayKey() }; openModal('item', 'item', 520); renderItem(); };
const infoRow = (label, value) => value ? `<div class="row"><span>${label}</span><b>${value}</b></div>` : '';

function renderItem(){
  const f = $('#modalRoot form'); if (!f || !itemCtx) return;
  const { key, k } = itemCtx, [type, id] = key.split(':'), j = jGet(k, key) || { note:'', bonus:0 };
  let title = '', sub = '', color = 'var(--ink)', rows = '', extra = '', toggle = '', done = false;
  const future = isFutureDay(k);

  if (type === 'r') {
    const r = routineById(id); if (!r) return closeModal();
    const v = versionAt(r, k) || curVersion(r), c = creditOn(r, k), st = streakOf(r), wk = wKey(parseD(k));
    done = c >= 1; color = r.color; title = `${r.emoji ? r.emoji + ' ' : ''}${r.name}`; sub = rhythmLabel(v) + (r.time ? ' · ' + r.time : '');
    let week;
    if (v.kind === 'weekly') { const fp = flexProgress(r, wk); week = fp ? `${fmtNum(fp.got)} von ${fp.target}×` : null; }
    else { const days = weekDays(wk).filter(d => plannedOn(r, d)); week = days.length ? `${days.filter(d => creditOn(r, d) >= 1).length} von ${days.length}` : null; }
    let planned = 0, hit = 0;
    for (let i = 0; i < 30; i++) { const d = addDaysKey(todayKey(), -i); if (plannedOn(r, d)) { planned++; if (creditOn(r, d) >= 1) hit++; } }
    const goals = (r.goalIds || []).map(goalById).filter(Boolean), sp = r.sprintId ? sprintById(r.sprintId) : null, prog = r.programId ? programById(r.programId) : null;
    rows = infoRow(dayTitle(k), done ? '✓ erledigt' : v.amount ? `${fmtNum(logVal(k, r.id) || 0)} / ${fmtNum(v.amount)} ${esc(r.unit)}` : 'offen')
      + infoRow('Serie', st.n ? `🔥 ${st.n} ${st.unit} in Folge` : '–')
      + infoRow('Diese Woche', week)
      + infoRow('Letzte 30 Tage', planned ? `${pct(hit / planned)} (${hit} von ${planned})` : null)
      + infoRow('Wichtigkeit', v.weight > 1 ? '×' + v.weight : null)
      + infoRow('Sprint', sp ? esc(sp.emoji + ' ' + sp.name) : null)
      + infoRow('Zahlt ein auf', goals.length ? goals.map(g => '🎯 ' + esc(g.title)).join(', ') : null);
    if (prog) extra = `<button type="button" class="btn sm" data-action="pg-view" data-id="${prog.id}">${esc(prog.emoji || '🏋️')} Übungen von „${esc(prog.name)}“</button>`;
    extra += `<button type="button" class="btn sm" data-action="rt-break" data-id="${r.id}" data-d="${k}">⏸ Aussetzen</button>`;
    toggle = future ? '' : `<button type="button" class="btn ${done ? '' : 'primary'}" data-action="item-toggle">${done ? 'Rückgängig' : '✓ Erledigt'}</button>`;
  } else if (type === 't') {
    const t = taskById(id); if (!t) return closeModal();
    const c = catOf(t), g = t.goalId ? goalById(t.goalId) : null;
    done = t.done; color = c.c; title = t.title; sub = `${c.e} ${c.name}${t.kind === 'deadline' ? ' · bis Deadline' : ''}`;
    rows = infoRow(t.kind === 'deadline' ? 'Deadline' : 'Fällig', shortDate(t.date) + (t.time ? ' · ' + t.time : ''))
      + infoRow('Status', t.done ? `✓ erledigt${t.doneAt ? ' am ' + shortDate(t.doneAt) : ''}` : t.kind === 'deadline' ? deadlineInfo(t, k) : isOverdue(t) ? '<span class="od">überfällig</span>' : 'offen')
      + infoRow('Wichtigkeit', (t.weight || 1) > 1 ? '×' + t.weight : null)
      + infoRow('Gehört zu', g ? '🎯 ' + esc(g.title) : null)
      + infoRow('Zählt', taskCounts(t) ? null : 'nicht in den Score');
    if (t.notes) extra = `<p class="notes">${esc(t.notes)}</p>`;
    if (!t.done && t.kind !== 'deadline') extra += `<div class="move-btns">${t.date > todayKey() ? `<button type="button" class="btn sm" data-action="task-earlier" data-id="${t.id}" data-d="${t.date}">← Einen Tag vorziehen</button>` : ''}<button type="button" class="btn sm" data-action="task-tomorrow" data-id="${t.id}" data-d="${k}">→ Auf ${k === todayKey() ? 'morgen' : 'den nächsten Tag'} verschieben</button></div>`;
    toggle = `<button type="button" class="btn ${done ? '' : 'primary'}" data-action="item-toggle">${done ? 'Wieder öffnen' : '✓ Erledigt'}</button>`;
  } else {
    const e = evById(id); if (!e) return closeModal();
    const c = catOf(e), g = e.goalId ? goalById(e.goalId) : null, ex = e.exercises || [];
    color = c.c; title = `${c.e} ${e.title}`; sub = `${c.name}${e.seriesId ? ' · Serie ↻' : ''}`;
    done = ex.length ? exAllDone(e) : !!e.done;
    rows = infoRow('Wann', `${shortDate(e.date)} · ${evTime(e)}`)
      + infoRow('Gehört zu', g ? '🎯 ' + esc(g.title) : null)
      + infoRow('Zählt', eventCounts(e) ? 'zum Tagesring' : null);
    extra = (e.notes ? `<p class="notes">${esc(e.notes)}</p>` : '')
      + (e.programId && programById(e.programId) ? `<button type="button" class="btn primary tp-start-btn" data-action="ev-train" data-id="${e.id}">▶ Training starten (mit Ansagen)</button>` : '')
      + (ex.length ? `<div class="field"><label>Übungen · ${ex.filter(x => x.done).length}/${ex.length}</label>${exChecklist(e)}</div>` : '');
    toggle = eventCounts(e) && !ex.length ? `<button type="button" class="btn ${done ? '' : 'primary'}" data-action="item-toggle">${done ? 'Wieder öffnen' : '✓ Erledigt'}</button>` : '';
  }

  f.style.setProperty('--c', color);
  f.innerHTML = `<header><div><h2>${esc(title)}</h2><small>${sub}</small></div><button type="button" class="icon-btn" data-action="close">✕</button></header>
    <div class="mbody">
      ${done ? `<div class="done-banner">✓ Erledigt</div>` : ''}
      <div class="prog-facts">${rows}</div>
      ${extra}
      <div class="field"><label>Notiz für ${dayTitle(k) === 'Heute' ? 'heute' : shortDate(k)}</label>
        <textarea name="jnote" rows="3" placeholder="Wie lief's? Was ist dir aufgefallen?">${esc(j.note)}</textarea></div>
      <div class="bonus-box"><div class="grow"><b>⭐ Bonus</b><small>Mehr gemacht als geplant? Zählt nicht in die Prozent, wird aber am Tag und in der Woche angezeigt.</small></div>
        <div class="bonus-ctl"><button type="button" class="icon-btn" data-action="bonus-sub" ${j.bonus ? '' : 'disabled'} title="Bonus entfernen">−</button><b>${j.bonus || 0}</b>
          <button type="button" class="btn sm primary" data-action="bonus-add">+ Bonus</button></div></div>
    </div>
    <footer><button type="button" class="btn ghost" data-action="item-edit">✎ Bearbeiten</button><span class="grow"></span>${toggle}<button class="btn" type="submit">Fertig</button></footer>`;
}
// Notiz sofort mitspeichern (auch beim Schließen ohne „Fertig“)
function saveItemNote(){
  const t = $('#modalRoot textarea[name=jnote]'); if (!t || !itemCtx) return;
  const val = t.value.trim(), cur = (jGet(itemCtx.k, itemCtx.key) || {}).note || '';
  if (val !== cur) { jUpdate(itemCtx.k, itemCtx.key, e => e.note = val); save(); needRender = true; }
}
changes['item'] = t => { if (t.name === 'jnote') saveItemNote(); };
forms['item'] = () => { saveItemNote(); closeModal(); render(); };
actions['bonus-add'] = () => {
  saveItemNote();
  jUpdate(itemCtx.k, itemCtx.key, e => e.bonus = (e.bonus || 0) + 1); save(); render(); renderItem();
  confetti(.35); toast('⭐ Bonus! Stark, mehr als geplant.');
};
actions['bonus-sub'] = () => { saveItemNote(); jUpdate(itemCtx.k, itemCtx.key, e => e.bonus = Math.max(0, (e.bonus || 0) - 1)); save(); render(); renderItem(); };
actions['item-toggle'] = () => {
  saveItemNote();
  const [type, id] = itemCtx.key.split(':');
  if (type === 'r') actions['rt-toggle']({ dataset:{ id, d:itemCtx.k } });
  else if (type === 't') actions['task-toggle']({ dataset:{ id } });
  else actions['ev-done']({ dataset:{ id } });
  renderItem();
};
actions['item-edit'] = () => {
  saveItemNote();
  const [type, id] = itemCtx.key.split(':');
  closeModal();
  if (type === 'r') openRoutineModal(id); else if (type === 't') openTaskModal({ id }); else openEventModal({ id });
};
