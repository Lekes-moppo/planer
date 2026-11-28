/* =========================================================
   Sprints: Zeiträume mit eigenen Routinen und Zielen
   - Sprint-Routinen (routine.sprintId) laufen automatisch nur im Sprint
     und zählen auch in den normalen Wochen-Score.
   - Sprint-Ring: Score der Sprint-Routinen über den Sprintzeitraum
     (gleiche Rechnung wie Monat/Jahr: Wochen nach Tagen gewichtet).
   - Sprint-Ziele: abhaken oder messen (Zahl, Zeit/Pace).
   ========================================================= */
const SPRINT_EMOJIS = ['🚩','🎓','🏃','💪','📚','🧠','💼','🎯','🔥','🌱','✈️','🏔️'];
const sprintById = id => db.sprints.find(s => s.id === id);
const sprintRoutines = s => db.routines.filter(r => r.sprintId === s.id);
const sprintStats = s => periodStats(s.start, s.end, r => r.sprintId === s.id);
function sprintPhase(s){ const tk = todayKey(); return tk < s.start ? 'planned' : tk > s.end ? 'done' : 'active'; }
function sprintDays(s){
  const total = daysBetween(s.start, s.end) + 1;
  const day = clamp(daysBetween(s.start, todayKey()) + 1, 0, total);
  return { total, day, left: total - day, timeP: day / total };
}
const sortedSprints = () => [...db.sprints].sort((a, b) => a.start < b.start ? -1 : a.start > b.start ? 1 : a.createdAt - b.createdAt);
const activeSprints = () => sortedSprints().filter(s => sprintPhase(s) === 'active');

/* ---------- Ziele ---------- */
const GOAL_TYPES = { check:['✓','Abhaken'], number:['🔢','Zahl'], time:['⏱','Zeit / Pace'], routine:['🔁','Dranbleiben'] };
const goalVal  = (g, v) => g.type === 'time' ? fmtTime(v) : fmtNum(v);
const goalParse = (type, s) => type === 'time' ? parseTime(s) : parseNum(s);
const sprintOfGoal = g => db.sprints.find(s => s.goals.includes(g));
// „Dranbleiben“: wie gut die verknüpften Routinen im Sprintzeitraum eingehalten werden
function routineGoalStats(g){
  const s = sprintOfGoal(g); if (!s || !(g.routineIds || []).length) return null;
  return periodStats(s.start, s.end, r => g.routineIds.includes(r.id));
}
function goalProgress(g){
  if (g.type === 'check') return g.done ? 1 : 0;
  if (g.type === 'routine') { const st = routineGoalStats(g); return st && st.score != null ? st.score : 0; }
  const s = +g.start, t = +g.target, c = +g.current;
  if (!isFinite(s) || !isFinite(t) || !isFinite(c)) return 0;
  if (t === s) return c === t ? 1 : 0;
  return clamp((c - s) / (t - s));      // erkennt automatisch, ob weniger besser ist (z. B. Pace)
}
const goalsAvg = s => s.goals.length ? s.goals.reduce((a, g) => a + goalProgress(g), 0) / s.goals.length : null;
// Deadlines: alle Sprint-Ziele mit Datum an einem Tag
function deadlinesOn(k){
  const out = [];
  for (const s of db.sprints) for (const g of s.goals) if (g.deadline === k && g.type !== 'routine') out.push({ s, g });
  return out.sort((a, b) => (a.g.time || '99') < (b.g.time || '99') ? -1 : 1);
}
function dueText(k){
  const n = daysBetween(todayKey(), k);
  return n === 0 ? 'heute' : n === 1 ? 'morgen' : n === -1 ? 'gestern' : n > 1 ? `in ${n} Tagen` : `vor ${-n} Tagen`;
}
// Zeile für Listen (Heute, Kalender)
function deadlineRow(s, g){
  const p = goalProgress(g), done = p >= 1;
  return `<div class="ti dl-goal ${done ? 'done' : ''}" style="--c:${s.color}">
    ${g.type === 'check' ? `<button class="tick-btn sm" data-action="sg-toggle" data-sprint="${s.id}" data-id="${g.id}" title="${done ? 'Wieder öffnen' : 'Geschafft'}"><span>${done ? '✓' : ''}</span></button>` : `<span class="dl-ic">🎯</span>`}
    <button class="ti-body" data-action="sg-edit" data-sprint="${s.id}" data-id="${g.id}"><b>🎯 ${esc(g.title)}</b>
      <small>Deadline${g.time ? ' ' + g.time : ''} · ${esc(s.emoji)} ${esc(s.name)}${g.type !== 'check' ? ' · ' + pct(p) : ''}</small></button></div>`;
}
// Feiern, wenn ein Ziel erreicht wird
function goalMutate(g, fn, msg){
  const before = goalProgress(g);
  mutate(fn, null);
  if (before < 1 && goalProgress(g) >= 1) { confetti(1.3); toast(`🎯 Ziel erreicht: ${g.title}`); }
  else if (msg) toast(msg);
}

/* ---------- Fenster: Sprint ---------- */
let sdraft = null;
actions['sprint-new']  = () => openSprintModal(null);
actions['sprint-edit'] = el => openSprintModal(el.dataset.id);
function openSprintModal(id){
  const tk = todayKey();
  if (id) { const s = sprintById(id); sdraft = { id, name:s.name, emoji:s.emoji || '🚩', color:s.color, start:s.start, end:s.end, notes:s.notes || '' }; }
  else sdraft = { name:'', emoji:'🚩', color:COLORS[db.sprints.length % COLORS.length], start:tk, end:addDaysKey(tk, 6 * 7 - 1), notes:'' };
  openModal('sprint', 'sprint');
  renderSprintModal();
  if (!sdraft.name) setTimeout(() => $('#modalRoot input[name=name]')?.focus(), 30);
}
function readSprintForm(){ const el = $('#modalRoot form')?.elements; if (!el || !sdraft) return; for (const n of ['name','emoji','start','end','notes']) if (el[n]) sdraft[n] = el[n].value; }
changes['sprint'] = () => { readSprintForm(); const info = $('#sprintLen'); if (info) info.textContent = sprintLenText(sdraft); };
function sprintLenText(d){
  if (!d.start || !d.end || d.end < d.start) return '';
  const n = daysBetween(d.start, d.end) + 1;
  return `${n} Tage${n >= 14 ? ` (${fmtNum(Math.round(n / 7 * 10) / 10)} Wochen)` : ''}`;
}
function renderSprintModal(){
  const d = sdraft, f = $('#modalRoot form'); if (!f) return;
  f.style.setProperty('--c', d.color);
  const presets = [[2, '2 Wochen'], [4, '4 Wochen'], [6, '6 Wochen'], [10, '10 Wochen'], [12, '12 Wochen']];
  f.innerHTML = `<header><div><h2>${d.id ? 'Sprint bearbeiten' : 'Neuer Sprint'}</h2><small>Ein Zeitraum mit eigenen Zielen und Routinen</small></div>
      <button type="button" class="icon-btn" data-action="close">✕</button></header>
    <div class="mbody">
      <div class="field"><label>Name</label>
        <div class="title-row"><input class="emoji-in" name="emoji" value="${esc(d.emoji)}" maxlength="8"><input name="name" value="${esc(d.name)}" placeholder="z. B. Prüfungsphase oder Marathon-Vorbereitung" autocomplete="off"></div>
        <div class="picks">${SPRINT_EMOJIS.map(e => `<button type="button" data-action="sp-emoji" data-e="${e}">${e}</button>`).join('')}</div>
        <div class="err"></div></div>
      <div class="field"><label>Zeitraum</label>
        <div class="two-col"><label class="inline" style="font-size:13px;color:var(--muted)">vom <input type="date" name="start" value="${d.start}"></label>
          <label class="inline" style="font-size:13px;color:var(--muted)">bis <input type="date" name="end" value="${d.end}"></label></div>
        <div class="presets">${presets.map(([w, l]) => `<button type="button" class="btn sm" data-action="sp-len" data-w="${w}">${l}</button>`).join('')}</div>
        <p class="hint" style="margin-top:6px" id="sprintLen">${sprintLenText(d)}</p></div>
      <div class="field"><label>Farbe</label><div class="swatches">${COLORS.map(c => `<button type="button" class="${c === d.color ? 'on' : ''}" style="--sw:${c}" data-action="sp-color" data-c="${c}"></button>`).join('')}</div></div>
      <div class="field"><label>Worum geht's? (optional)</label><textarea name="notes" rows="2" placeholder="z. B. Bis 15.3. alle Klausuren bestehen, dabei fit bleiben">${esc(d.notes)}</textarea></div>
      ${d.id ? '' : `<p class="hint">Ziele und Routinen fügst du danach direkt im Sprint hinzu.</p>`}
    </div>
    <footer>${d.id ? `<button type="button" class="btn danger" data-action="sprint-delete">Löschen</button>` : ''}<span class="grow"></span>
      <button type="button" class="btn ghost" data-action="close">Abbrechen</button><button class="btn primary" type="submit">Speichern</button></footer>`;
}
const spUpdate = fn => { readSprintForm(); fn(sdraft); renderSprintModal(); };
actions['sp-emoji'] = el => spUpdate(d => d.emoji = el.dataset.e);
actions['sp-color'] = el => spUpdate(d => d.color = el.dataset.c);
actions['sp-len']   = el => spUpdate(d => d.end = addDaysKey(d.start || todayKey(), +el.dataset.w * 7 - 1));
forms['sprint'] = () => {
  readSprintForm();
  const d = sdraft;
  if (!d.name.trim()) return modalError('Gib dem Sprint einen Namen.');
  if (!d.start || !d.end) return modalError('Bitte Start und Ende wählen.');
  if (d.end < d.start) return modalError('Das Ende liegt vor dem Start.');
  if (daysBetween(d.start, d.end) > 731) return modalError('Ein Sprint kann höchstens zwei Jahre dauern.');
  const fields = { name:d.name.trim(), emoji:d.emoji.trim() || '🚩', color:d.color, start:d.start, end:d.end, notes:d.notes.trim() };
  mutate(() => {
    if (d.id) {
      const s = sprintById(d.id); Object.assign(s, fields);
      // Sprint-Routinen an den neuen Zeitraum anpassen
      for (const r of sprintRoutines(s)) {
        r.end = s.end;
        if (r.start < s.start) r.start = s.start;
        if (r.start > s.end) r.start = s.start;
        if (r.versions[0].from > r.start) r.versions[0].from = r.start;
      }
    } else {
      const s = { id:uid(), ...fields, review:'', goals:[], createdAt:Date.now() };
      db.sprints.push(s); ui.view = 'sprints'; ui.sprintId = s.id; saveUI();
    }
    closeModal();
  }, d.id ? 'Sprint gespeichert' : `${fields.emoji} Sprint angelegt – jetzt Ziele und Routinen hinzufügen`);
};
actions['sprint-delete'] = () => {
  const s = sprintById(sdraft.id), n = sprintRoutines(s).length;
  if (!confirm(`Sprint „${s.name}“ löschen?${n ? `\n\nSeine ${n} Routine(n) werden mitsamt Einträgen ebenfalls gelöscht.` : ''}`)) return;
  closeModal();
  mutate(() => {
    for (const r of sprintRoutines(s)) for (const k in db.log) setLog(k, r.id, null);
    db.routines = db.routines.filter(r => r.sprintId !== s.id);
    db.sprints = db.sprints.filter(x => x.id !== s.id);
    ui.sprintId = null;
  }, 'Sprint gelöscht');
};

/* ---------- Fenster: Sprint-Ziel ---------- */
let gdraft = null;
actions['sg-new']  = el => openGoalModal(el.dataset.sprint, null);
actions['sg-edit'] = el => openGoalModal(el.dataset.sprint, el.dataset.id);
function openGoalModal(sid, gid){
  const g = gid ? sprintById(sid).goals.find(x => x.id === gid) : null;
  const show = (type, v) => v == null || !isFinite(v) ? '' : type === 'time' ? fmtTime(v) : String(v).replace('.', ',');
  gdraft = g ? { sid, id:g.id, title:g.title, type:g.type, unit:g.unit || '', start:show(g.type, g.start), current:show(g.type, g.current), target:show(g.type, g.target),
                 deadline:g.deadline || '', time:g.time || '', routineIds:[...(g.routineIds || [])] }
             : { sid, title:'', type:'check', unit:'', start:'', current:'', target:'', deadline:'', time:'', routineIds:[] };
  openModal('goal', 'goal');
  renderGoalModal();
  if (!gdraft.title) setTimeout(() => $('#modalRoot input[name=title]')?.focus(), 30);
}
function readGoalForm(){ const el = $('#modalRoot form')?.elements; if (!el || !gdraft) return; for (const n of ['title','unit','start','current','target','deadline','time']) if (el[n]) gdraft[n] = el[n].value; }
function goalPreview(){
  const d = gdraft, s = goalParse(d.type, d.start), t = goalParse(d.type, d.target);
  let c = goalParse(d.type, d.current); if (!isFinite(c)) c = s;
  return goalProgress({ type:d.type, start:s, target:t, current:c });
}
changes['goal'] = () => { readGoalForm(); const p = $('#goalPv'); if (p && gdraft.type !== 'check') { const v = goalPreview(); p.querySelector('i').style.width = v * 100 + '%'; p.querySelector('b').textContent = pct(v); } };
function renderGoalModal(){
  const d = gdraft, f = $('#modalRoot form'), s = sprintById(d.sid); if (!f) return;
  f.style.setProperty('--c', s.color);
  const t = d.type === 'time', ph = t ? ['6:10', '5:40', '5:15', 'min/km'] : ['0', '3', '10', 'kg'];
  f.innerHTML = `<header><div><h2>${d.id ? 'Ziel bearbeiten' : 'Neues Sprint-Ziel'}</h2><small>${esc(s.emoji)} ${esc(s.name)}</small></div>
      <button type="button" class="icon-btn" data-action="close">✕</button></header>
    <div class="mbody">
      <div class="field"><label>Was willst du in dieser Phase erreichen?</label><input name="title" value="${esc(d.title)}" placeholder="${d.type === 'routine' ? 'z. B. Sport trotzdem durchziehen' : 'z. B. Klausur Statistik bestehen'}" autocomplete="off"><div class="err"></div></div>
      <div class="field"><label>Art des Ziels</label>
        <div class="seg seg4">${Object.entries(GOAL_TYPES).map(([k, [e, l]]) => `<button type="button" class="${d.type === k ? 'on' : ''}" data-action="sg-type" data-t="${k}"><span class="e">${e}</span>${l}</button>`).join('')}</div></div>
      ${d.type === 'routine' ? goalRoutinePicker(d, s) : `
      <div class="field"><label>Deadline (optional)</label>
        <div class="two-col"><input type="date" name="deadline" value="${esc(d.deadline)}" min="${s.start}" max="${s.end}"><input type="time" name="time" value="${esc(d.time)}"></div>
        <p class="hint" style="margin-top:6px">Mit Deadline erscheint das Ziel im Kalender, auf „Heute“ und als Markierung in der Zeitleiste des Sprints, z. B. für eine Klausur oder Abgabe.</p></div>`}
      ${d.type === 'routine' ? '' : d.type === 'check' ? `<p class="hint">Abhaken, sobald es geschafft ist, z. B. nach der Klausur.</p>` : `
      <div class="field"><div class="tf4">
        <label>Start${t ? ' (m:ss)' : ''}<input name="start" value="${esc(d.start)}" placeholder="${ph[0]}" autocomplete="off"></label>
        <label>Aktuell<input name="current" value="${esc(d.current)}" placeholder="${ph[1]}" autocomplete="off"></label>
        <label>Ziel<input name="target" value="${esc(d.target)}" placeholder="${ph[2]}" autocomplete="off"></label>
        <label>Einheit<input name="unit" value="${esc(d.unit)}" placeholder="${ph[3]}" autocomplete="off"></label></div>
        <div class="preview" id="goalPv"><span class="hint">Fortschritt</span><div class="bar" style="--c:${s.color}"><i style="width:${goalPreview() * 100}%"></i></div><b>${pct(goalPreview())}</b></div>
        <p class="hint" style="margin-top:8px">${t ? 'Gemessen wird, wie viel vom Weg zwischen Start und Ziel geschafft ist. Pace 6:10 → Ziel 5:15, aktuell 5:40 = 55 %. Ist das Ziel kleiner als der Start, zählt weniger automatisch als besser.'
          : '(Aktuell − Start) ÷ (Ziel − Start). Ist das Ziel kleiner als der Start (z. B. 85 → 78 kg), zählt weniger automatisch als besser.'}</p></div>`}
    </div>
    <footer>${d.id ? `<button type="button" class="btn danger" data-action="sg-delete">Löschen</button>` : ''}<span class="grow"></span>
      <button type="button" class="btn ghost" data-action="close">Abbrechen</button><button class="btn primary" type="submit">Speichern</button></footer>`;
}
// „Dranbleiben“: Routinen auswählen (Sprint-Routinen zuerst, dann alle anderen aktiven)
function goalRoutinePicker(d, s){
  const tk = todayKey();
  const list = db.routines.filter(r => r.sprintId === s.id || (!r.sprintId && (!r.end || r.end >= s.start) && r.start <= s.end))
    .sort((a, b) => (b.sprintId === s.id) - (a.sprintId === s.id) || byTime(a, b));
  return `<div class="field"><label>Welche Routinen gehören dazu?</label>
    ${list.length ? `<div class="rt-pick">${list.map(r => `<label class="ex-item ${d.routineIds.includes(r.id) ? 'done-sel' : ''}" style="--c:${r.color}">
      <input type="checkbox" data-action="sg-rt" data-id="${r.id}" ${d.routineIds.includes(r.id) ? 'checked' : ''}><span>${esc(r.emoji ? r.emoji + ' ' : '')}${esc(r.name)}</span>
      <small>${rhythmLabel(curVersion(r))}${r.sprintId === s.id ? ' · Sprint' : ''}</small></label>`).join('')}</div>` : `<p class="hint">Noch keine passenden Routinen.</p>`}
    <button type="button" class="btn sm" data-action="sg-newrt" style="margin-top:8px">+ Neue Sprint-Routine</button>
    <p class="hint" style="margin-top:8px">Der Fortschritt zeigt, wie gut du diese Routinen vom ${shortDate(s.start)} bis ${shortDate(s.end)} einhältst. Er füllt sich über die Phase. Sind mehrere ausgewählt, zählen sie zusammen.</p></div>`;
}
actions['sg-rt'] = el => { readGoalForm(); const id = el.dataset.id; gdraft.routineIds = gdraft.routineIds.includes(id) ? gdraft.routineIds.filter(x => x !== id) : [...gdraft.routineIds, id]; };
actions['sg-newrt'] = () => { const sid = gdraft.sid; closeModal(); toast('Leg die Routine an und verknüpfe sie danach im Ziel.'); openRoutineModal(null, null, sid); };
actions['sg-type'] = el => { readGoalForm(); gdraft.type = el.dataset.t; renderGoalModal(); };
forms['goal'] = () => {
  readGoalForm();
  const d = gdraft, s = sprintById(d.sid);
  if (!d.title.trim()) return modalError('Gib dem Ziel einen Namen.');
  if (d.type === 'routine' && !d.routineIds.length) return modalError('Wähle mindestens eine Routine aus.');
  if (d.type !== 'routine' && d.deadline && (d.deadline < s.start || d.deadline > s.end)) return modalError(`Die Deadline muss im Sprint liegen (${shortDate(s.start)} bis ${shortDate(s.end)}).`);
  let start = null, target = null, current = null;
  if (d.type === 'number' || d.type === 'time') {
    start = goalParse(d.type, d.start); target = goalParse(d.type, d.target);
    current = String(d.current).trim() === '' ? start : goalParse(d.type, d.current);
    if (!isFinite(start) || !isFinite(target)) return modalError(d.type === 'time' ? 'Start und Ziel bitte als Zeit eingeben, z. B. 6:10.' : 'Start und Ziel bitte als Zahl eingeben.');
    if (!isFinite(current)) return modalError('Der aktuelle Wert ist ungültig.');
  }
  const fields = { title:d.title.trim(), type:d.type, start, target, current, unit:(d.type === 'number' || d.type === 'time') ? d.unit.trim() : '',
    deadline: d.type === 'routine' ? '' : d.deadline, time: d.type === 'routine' || !d.deadline ? '' : d.time,
    routineIds: d.type === 'routine' ? [...d.routineIds] : [] };
  const g = d.id ? s.goals.find(x => x.id === d.id) : null;
  const target_ = g || { id:uid(), done:false };
  goalMutate(target_, () => { if (g) Object.assign(g, fields); else s.goals.push(Object.assign(target_, fields)); closeModal(); }, d.id ? 'Ziel gespeichert' : '🎯 Ziel hinzugefügt');
};
actions['sg-delete'] = () => {
  const s = sprintById(gdraft.sid), g = s.goals.find(x => x.id === gdraft.id);
  if (!confirm(`Ziel „${g.title}“ löschen?`)) return;
  closeModal(); mutate(() => s.goals = s.goals.filter(x => x.id !== g.id), 'Ziel gelöscht');
};
actions['sg-toggle'] = el => { const s = sprintById(el.dataset.sprint), g = s.goals.find(x => x.id === el.dataset.id); goalMutate(g, () => { g.done = !g.done; }); };
forms['sg-val'] = f => {
  const s = sprintById(f.dataset.sprint), g = s.goals.find(x => x.id === f.dataset.id), v = goalParse(g.type, f.elements.v.value);
  if (!isFinite(v)) return toast(g.type === 'time' ? 'Bitte als Zeit eingeben, z. B. 5:30' : 'Bitte eine Zahl eingeben');
  goalMutate(g, () => { g.current = v; }, 'Stand eingetragen 📈');
};
forms['sprint-review'] = f => { const s = sprintById(f.dataset.id); mutate(() => { s.review = f.elements.review.value.trim(); }, 'Rückblick gespeichert ✍️'); };
