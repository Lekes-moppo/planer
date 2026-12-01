/* =========================================================
   Sprints: Zeiträume mit eigenen Routinen und Zielen
   - Sprint-Routinen (routine.sprintId) laufen automatisch nur im Sprint
     und zählen auch in den normalen Wochen-Score.
   - Sprint-Ring: Score der Sprint-Routinen über den Sprintzeitraum
     (gleiche Rechnung wie Monat/Jahr: Wochen nach Tagen gewichtet).
   - Sprint-Ziele: abhaken oder messen (Zahl, Zeit/Pace).
   ========================================================= */
const SPRINT_EMOJIS = ['🚩','🎓','🏃','💪','📚','🧠','💼','🎯','🔥','🌱','✈️','🏔️'];
// Jahresziele liegen in db.years und haben dieselbe Form wie ein Sprint (start/end/goals),
// darum funktionieren Ziel-Fenster, Deadlines und Ziel-Auswahl für beide.
const sprintById = id => db.sprints.find(s => s.id === id) || db.years.find(s => s.id === id);
const goalSets = () => [...db.sprints, ...db.years];
function yearSet(y, create){
  y = String(y);
  let s = db.years.find(x => x.year === y);
  if (!s && create) { s = { id:'Y' + y, year:y, name:'Jahresziele ' + y, emoji:'📅', color:'#8a5cc9', start:y + '-01-01', end:y + '-12-31', goals:[] }; db.years.push(s); }
  return s;
}
const topGoals = s => s.goals.filter(g => !g.parentId);
const goalSubs = g => { const s = sprintOfGoal(g); return s && !g.parentId ? s.goals.filter(x => x.parentId === g.id) : []; };
// Ober- und Unterziele in Anzeige-Reihenfolge (Oberziel, darunter seine Unterziele)
const goalsOrdered = s => topGoals(s).flatMap(g => [g, ...s.goals.filter(x => x.parentId === g.id)]);
// Für Auswahllisten: laufende/kommende Sprints und Jahre (plus der Bereich mit bereits gewähltem Ziel)
function goalGroups(selIds){
  const tk = todayKey();
  return [...db.years].sort((a, b) => a.year < b.year ? -1 : 1).concat(sortedSprints())
    .filter(s => s.goals.length && (s.end >= tk || s.goals.some(g => selIds.includes(g.id))));
}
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
const GOAL_EMOJIS = ['🎯','🏃','💪','📚','🎓','💼','💰','🧘','🤸','🎸','✈️','🏠','❤️','🌱'];
const goalName = g => (g.emoji ? esc(g.emoji) + ' ' : '') + esc(g.title);
const GOAL_TYPES = { check:['✓','Abhaken'], number:['🔢','Zahl'], time:['⏱','Zeit / Pace'],
  routine:['🔁','Dranbleiben'], manual:['🎚','Einschätzung'], steps:['🪜','Etappen'] };
const GOAL_HINTS = {
  check:'Abhaken, sobald es geschafft ist, z. B. nach der Klausur. Größere Ziele kannst du danach in Unterziele aufteilen.',
  number:'Mit Start, aktuellem Stand und Ziel, z. B. 85 → 78 kg. Jeder neue Stand wird als Verlauf gespeichert.',
  time:'Für Zeiten und Pace, z. B. 6:10 → 5:15 min/km. Jeder neue Stand wird als Verlauf gespeichert.',
  manual:'Für Ziele ohne klare Messgröße, z. B. „Handstand lernen“. Du schätzt selbst ein, wie weit du bist, und schiebst den Regler mit der Zeit weiter.',
  steps:'Teile das Ziel in Etappen, z. B. „30 s an der Wand“ → „5 s frei“ → „15 s frei“. Etappen kannst du jederzeit ergänzen, wenn du merkst, was als Nächstes kommt.',
};
// Auswahl im Ziel-Fenster: bewusst wenige Arten. Etappen gehen über Unterziele;
// „Dranbleiben“ nur in Sprints. Alte Ziele behalten ihre Art.
function goalTypeChoices(d, s){
  const meas = d.type === 'number' || d.type === 'time';
  const list = [['check', '✓', 'Abhaken', d.type === 'check'], [meas ? d.type : 'number', '📏', 'Messen', meas], ['manual', '🎚', 'Einschätzen', d.type === 'manual']];
  if (!s.year || d.type === 'routine') list.push(['routine', '🔁', 'Dranbleiben', d.type === 'routine']);
  if (d.type === 'steps') list.push(['steps', '🪜', 'Etappen', true]);
  return list;
}
const goalVal  = (g, v) => g.type === 'time' ? fmtTime(v) : fmtNum(v);
const goalParse = (type, s) => type === 'time' ? parseTime(s) : parseNum(s);
const sprintOfGoal = g => goalSets().find(s => s.goals.includes(g));
function goalById(id){ for (const s of goalSets()) for (const g of s.goals) if (g.id === id) return g; return null; }
// Routinen, die auf ein Ziel einzahlen (im Routinen-Fenster gewählt; ältere Ziele speichern sie am Ziel)
const routinesForGoal = g => db.routines.filter(r => (r.goalIds || []).includes(g.id) || (g.routineIds || []).includes(r.id));
// „Dranbleiben“: wie gut die verknüpften Routinen im Sprintzeitraum eingehalten werden
function routineGoalStats(g){
  const s = sprintOfGoal(g), ids = routinesForGoal(g).map(r => r.id);
  if (!s || !ids.length) return null;
  return periodStats(s.start, s.end, r => ids.includes(r.id));
}
// Wie oft wurde etwas für dieses Ziel gemacht? (Routinen, Aufgaben, Termine – ändert nicht den Fortschritt)
function goalActivity(g){
  const s = sprintOfGoal(g), tk = todayKey(), wk = weekDays(wKey(today()));
  const from = s ? s.start : '0000', to = s ? (s.end < tk ? s.end : tk) : tk;
  const dates = [];
  // Oberziel: zählt auch alles, was für seine Unterziele gemacht wurde
  const gs = [g, ...goalSubs(g)], ids = gs.map(x => x.id), rts = [...new Set(gs.flatMap(routinesForGoal))];
  for (const r of rts) for (const k in db.log) if (k >= from && k <= to && creditOn(r, k) >= 1) dates.push(k);
  for (const t of db.tasks) if (ids.includes(t.goalId) && t.done && t.doneAt) dates.push(t.doneAt);
  for (const e of db.events) if (ids.includes(e.goalId) && e.date <= tk && (e.exercises && e.exercises.length ? exAllDone(e) : eventCounts(e) ? e.done : true)) dates.push(e.date);
  dates.sort();
  return { total:dates.length, week:dates.filter(k => k >= wk[0] && k <= wk[6]).length, last:dates[dates.length - 1] || null,
    linked: rts.length + db.tasks.filter(t => ids.includes(t.goalId)).length + db.events.filter(e => ids.includes(e.goalId)).length };
}
// Ziel-Auswahl für Aufgaben/Termine
function goalPickField(sel){
  const groups = goalGroups([sel]);
  if (!groups.length) return '';
  return `<div class="field"><label>Gehört zu Ziel (optional)</label><select name="goalId"><option value="">– kein Ziel –</option>
    ${groups.map(s => `<optgroup label="${esc(s.emoji + ' ' + s.name)}">${goalsOrdered(s).map(g => `<option value="${g.id}" ${g.id === sel ? 'selected' : ''}>${g.parentId ? '   ↳ ' : ''}${esc(g.title)}</option>`).join('')}</optgroup>`).join('')}</select>
    <p class="hint" style="margin-top:6px">Wird beim Ziel als „dafür gemacht“ gezählt, ändert aber nicht dessen Fortschritt.</p></div>`;
}
function goalProgress(g){
  const subs = goalSubs(g);   // Oberziel mit Unterzielen: Durchschnitt der Unterziele
  if (subs.length) return subs.reduce((a, x) => a + goalProgress(x), 0) / subs.length;
  if (g.type === 'check') return g.done ? 1 : 0;
  if (g.type === 'routine') { const st = routineGoalStats(g); return st && st.score != null ? st.score : 0; }
  if (g.type === 'manual') return clamp((+g.manual || 0) / 100);
  if (g.type === 'steps') { const n = (g.steps || []).length; return n ? g.steps.filter(x => x.done).length / n : 0; }
  const s = +g.start, t = +g.target, c = +g.current;
  if (!isFinite(s) || !isFinite(t) || !isFinite(c)) return 0;
  if (t === s) return c === t ? 1 : 0;
  return clamp((c - s) / (t - s));      // erkennt automatisch, ob weniger besser ist (z. B. Pace)
}
const goalsAvg = s => { const t = topGoals(s); return t.length ? t.reduce((a, g) => a + goalProgress(g), 0) / t.length : null; };
// Deadlines: alle Sprint-/Jahresziele mit Datum an einem Tag
function deadlinesOn(k){
  const out = [];
  for (const s of goalSets()) for (const g of s.goals) if (g.deadline === k && g.type !== 'routine') out.push({ s, g });   // (Einschätzung/Etappen können auch eine Deadline haben)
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
// Verlauf: jeder neue Stand (Zahl, Pace, Einschätzung) wird mit Datum gemerkt, einer pro Tag
function goalLog(g, v){
  if (!isFinite(v)) return;
  const tk = todayKey(); g.history = (g.history || []).filter(x => x.d !== tk);
  g.history.push({ d:tk, v }); g.history.sort((a, b) => a.d < b.d ? -1 : 1);
}
// kleine Verlaufskurve (ab 2 Einträgen)
function goalSpark(g, color){
  const h = g.history || []; if (h.length < 2) return '';
  const W = 300, H = 64, P = 6, d0 = parseD(h[0].d), span = Math.max(1, daysBetween(h[0].d, h[h.length - 1].d));
  const tgt = g.type === 'manual' ? 100 : +g.target, vals = [...h.map(x => x.v), ...(isFinite(tgt) ? [tgt] : [])];
  const lo = Math.min(...vals), hi = Math.max(...vals), rng = hi - lo || 1;
  const X = k => P + (W - 2 * P) * daysBetween(h[0].d, k) / span, Y = v => H - P - (H - 2 * P) * (v - lo) / rng;
  const pts = h.map(x => `${X(x.d).toFixed(1)},${Y(x.v).toFixed(1)}`).join(' ');
  const last = h[h.length - 1], fmt = v => g.type === 'manual' ? v + '%' : goalVal(g, v);
  return `<div class="spark"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="--c:${color}">
      ${isFinite(tgt) ? `<line x1="0" x2="${W}" y1="${Y(tgt)}" y2="${Y(tgt)}" class="sp-tgt"/>` : ''}
      <polyline points="${pts}" class="sp-line"/>${h.map(x => `<circle cx="${X(x.d)}" cy="${Y(x.v)}" r="2.6" class="sp-dot"/>`).join('')}</svg>
    <small>Verlauf: ${h.length} Einträge seit ${shortDate(h[0].d)} · zuletzt ${fmt(last.v)}${isFinite(tgt) ? ` · Linie = Ziel ${fmt(tgt)}` : ''}</small></div>`;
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
        ${emojiPicks(SPRINT_EMOJIS)}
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
actions['sprint-delete'] = async () => {
  const s = sprintById(sdraft.id), n = sprintRoutines(s).length;
  if (!await ask(`Sprint „${s.name}“ löschen?${n ? `\n\nSeine ${n} Routine(n) werden mitsamt Einträgen ebenfalls gelöscht.` : ''}`)) return;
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
actions['sg-new']  = el => { if (el.dataset.year) yearSet(el.dataset.year, true); openGoalModal(el.dataset.sprint || 'Y' + el.dataset.year, null, el.dataset.parent || null); };
actions['sg-edit'] = el => openGoalModal(el.dataset.sprint, el.dataset.id);
function openGoalModal(sid, gid, parentId){
  const g = gid ? sprintById(sid).goals.find(x => x.id === gid) : null;
  parentId = g ? g.parentId || null : parentId;
  const show = (type, v) => v == null || !isFinite(v) ? '' : type === 'time' ? fmtTime(v) : String(v).replace('.', ',');
  gdraft = g ? { sid, id:g.id, title:g.title, emoji:g.emoji || '', color:g.color || '', type:g.type, unit:g.unit || '', start:show(g.type, g.start), current:show(g.type, g.current), target:show(g.type, g.target),
                 deadline:g.deadline || '', time:g.time || '', routineIds:routinesForGoal(g).map(r => r.id), manual:+g.manual || 0, steps:(g.steps || []).map(x => ({ ...x })) }
             : { sid, title:'', emoji:'', color:'', type:'check', unit:'', start:'', current:'', target:'', deadline:'', time:'', routineIds:[], manual:0,
                 steps:[{ text:'', done:false }, { text:'', done:false }, { text:'', done:false }] };
  gdraft.parentId = parentId;
  openModal('goal', 'goal');
  renderGoalModal();
  if (!gdraft.title) setTimeout(() => $('#modalRoot input[name=title]')?.focus(), 30);
}
function readGoalForm(){
  const el = $('#modalRoot form')?.elements; if (!el || !gdraft) return;
  for (const n of ['title','emoji','unit','start','current','target','deadline','time']) if (el[n]) gdraft[n] = el[n].value;
  if (el.manual) gdraft.manual = +el.manual.value;
  gdraft.steps = gdraft.steps.map((x, i) => ({ text: el[`gs-${i}`]?.value ?? x.text, done: x.done }));
}
function goalPreview(){
  const d = gdraft, s = goalParse(d.type, d.start), t = goalParse(d.type, d.target);
  let c = goalParse(d.type, d.current); if (!isFinite(c)) c = s;
  return goalProgress({ type:d.type, start:s, target:t, current:c });
}
changes['goal'] = () => {
  readGoalForm();
  const p = $('#goalPv'); if (p && (gdraft.type === 'number' || gdraft.type === 'time')) { const v = goalPreview(); p.querySelector('i').style.width = v * 100 + '%'; p.querySelector('b').textContent = pct(v); }
  const m = $('#gmOut'); if (m) m.textContent = gdraft.manual + '%';
};
document.addEventListener('input', e => { if (e.target.name === 'manual' && modalOpen === 'goal') { const m = $('#gmOut'); if (m) m.textContent = e.target.value + '%'; } });
function renderGoalModal(){
  const d = gdraft, f = $('#modalRoot form'), s = sprintById(d.sid); if (!f) return;
  f.style.setProperty('--c', d.color || s.color);
  const t = d.type === 'time', ph = t ? ['6:10', '5:40', '5:15', 'min/km'] : ['0', '3', '10', 'kg'];
  const par = d.parentId ? s.goals.find(x => x.id === d.parentId) : null;
  const subs = d.id && !d.parentId ? s.goals.filter(x => x.parentId === d.id) : [];
  f.innerHTML = `<header><div><h2>${d.id ? (par ? 'Unterziel bearbeiten' : 'Ziel bearbeiten') : par ? 'Neues Unterziel' : s.year ? 'Neues Jahresziel' : 'Neues Sprint-Ziel'}</h2><small>${esc(s.emoji)} ${esc(s.name)}${par ? ' · zu „' + esc(par.title) + '“' : ''}</small></div>
      <button type="button" class="icon-btn" data-action="close">✕</button></header>
    <div class="mbody">
      ${subs.length ? `<p class="hint" style="margin:0">Dieses Ziel hat ${subs.length} Unterziel${subs.length === 1 ? '' : 'e'}. Sein Fortschritt ist der Durchschnitt der Unterziele, die Art unten zählt dann nicht.</p>` : ''}
      <div class="field"><label>${par ? 'Welcher Teilschritt?' : s.year ? `Was willst du ${s.year} erreichen?` : 'Was willst du in dieser Phase erreichen?'}</label><div class="title-row"><input class="emoji-in" name="emoji" value="${esc(d.emoji)}" placeholder="🎯" maxlength="8"><input name="title" value="${esc(d.title)}" placeholder="${{ routine:'z. B. Sport trotzdem durchziehen', manual:'z. B. Handstand lernen', steps:'z. B. Handstand lernen' }[d.type] || 'z. B. Klausur Statistik bestehen'}" autocomplete="off"></div><div class="err"></div>
        ${emojiPicks(GOAL_EMOJIS)}
        <div class="swatches" style="margin-top:10px"><button type="button" class="${!d.color ? 'on' : ''}" style="--sw:${s.color}" data-action="sg-color" data-c="" title="Farbe vom ${s.year ? 'Jahr' : 'Sprint'}"></button>${COLORS.map(c => `<button type="button" class="${c === d.color ? 'on' : ''}" style="--sw:${c}" data-action="sg-color" data-c="${c}"></button>`).join('')}</div></div>
      <div class="field"><label>Art des Ziels</label>
        <div class="seg">${goalTypeChoices(d, s).map(([k, e, l, on]) => `<button type="button" class="${on ? 'on' : ''}" data-action="sg-type" data-t="${k}"><span class="e">${e}</span>${l}</button>`).join('')}</div>
        ${d.type === 'number' || d.type === 'time' ? `<div class="seg seg2c" style="margin-top:8px"><button type="button" class="${d.type === 'number' ? 'on' : ''}" data-action="sg-type" data-t="number">🔢 Zahl, z. B. kg, Seiten</button><button type="button" class="${d.type === 'time' ? 'on' : ''}" data-action="sg-type" data-t="time">⏱ Pace / Zeit</button></div>` : ''}
        ${GOAL_HINTS[d.type] ? `<p class="hint" style="margin-top:8px">${GOAL_HINTS[d.type]}</p>` : ''}</div>
      ${d.type === 'manual' ? `<div class="field"><label>Wie weit bist du gerade?</label><div class="manual-row" style="--c:${s.color}"><input type="range" name="manual" min="0" max="100" step="5" value="${d.manual}"><b id="gmOut">${d.manual}%</b></div></div>` : ''}
      ${d.type === 'steps' ? `<div class="field"><label>Etappen</label>
        ${d.steps.map((x, i) => `<div class="step-edit"><input type="checkbox" data-action="gs-done" data-i="${i}" ${x.done ? 'checked' : ''} title="Geschafft"><input name="gs-${i}" value="${esc(x.text)}" placeholder="${['z. B. 30 s an der Wand', 'z. B. 5 s frei', 'z. B. 15 s frei'][i] || 'Nächste Etappe'}" autocomplete="off"><button type="button" class="icon-btn" data-action="gs-del" data-i="${i}" title="Entfernen">✕</button></div>`).join('')}
        <button type="button" class="btn sm" data-action="gs-add">+ Etappe</button></div>` : ''}
      ${d.type === 'routine' ? goalRoutinePicker(d, s) : `
      <div class="field"><label>Deadline (optional)</label>
        <div class="two-col dl-edit"><input type="date" name="deadline" value="${esc(d.deadline)}" min="${s.start}" max="${s.end}"><input type="time" name="time" value="${esc(d.time)}">${d.deadline ? `<button type="button" class="icon-btn" data-action="sg-dl-clear" title="Deadline entfernen">✕</button>` : ''}</div>
        <p class="hint" style="margin-top:6px">Mit Deadline erscheint das Ziel im Kalender, auf „Heute“ und als Markierung in der Zeitleiste des Sprints, z. B. für eine Klausur oder Abgabe.</p></div>`}
      ${d.type === 'routine' || d.type === 'check' || d.type === 'manual' || d.type === 'steps' ? '' : `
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
    ${s.year ? '' : `<button type="button" class="btn sm" data-action="sg-newrt" style="margin-top:8px">+ Neue Sprint-Routine</button>`}
    <p class="hint" style="margin-top:8px">Der Fortschritt zeigt, wie gut du diese Routinen vom ${shortDate(s.start)} bis ${shortDate(s.end)} einhältst. Er füllt sich über die Phase. Sind mehrere ausgewählt, zählen sie zusammen.</p></div>`;
}
actions['sg-rt'] = el => { readGoalForm(); const id = el.dataset.id; gdraft.routineIds = gdraft.routineIds.includes(id) ? gdraft.routineIds.filter(x => x !== id) : [...gdraft.routineIds, id]; };
actions['sg-newrt'] = () => { const sid = gdraft.sid; closeModal(); toast('Leg die Routine an und verknüpfe sie danach im Ziel.'); openRoutineModal(null, null, sid); };
actions['sg-type'] = el => { readGoalForm(); gdraft.type = el.dataset.t; renderGoalModal(); };
actions['gs-add']  = () => { readGoalForm(); gdraft.steps.push({ text:'', done:false }); renderGoalModal(); $(`#modalRoot input[name="gs-${gdraft.steps.length - 1}"]`)?.focus(); };
actions['gs-del']  = el => { readGoalForm(); gdraft.steps.splice(+el.dataset.i, 1); renderGoalModal(); };
actions['gs-done'] = el => { readGoalForm(); const x = gdraft.steps[+el.dataset.i]; x.done = !x.done; };
forms['goal'] = () => {
  readGoalForm();
  const d = gdraft, s = sprintById(d.sid);
  if (!d.title.trim()) return modalError('Gib dem Ziel einen Namen.');
  if (d.type === 'routine' && !d.routineIds.length) return modalError('Wähle mindestens eine Routine aus.');
  if (d.type === 'steps' && !d.steps.some(x => x.text.trim())) return modalError('Trag mindestens eine Etappe ein.');
  if (d.type !== 'routine' && d.deadline && (d.deadline < s.start || d.deadline > s.end)) return modalError(`Die Deadline muss im ${s.year ? 'Jahr' : 'Sprint'} liegen (${shortDate(s.start)} bis ${shortDate(s.end)}).`);
  let start = null, target = null, current = null;
  if (d.type === 'number' || d.type === 'time') {
    start = goalParse(d.type, d.start); target = goalParse(d.type, d.target);
    current = String(d.current).trim() === '' ? start : goalParse(d.type, d.current);
    if (!isFinite(start) || !isFinite(target)) return modalError(d.type === 'time' ? 'Start und Ziel bitte als Zeit eingeben, z. B. 6:10.' : 'Start und Ziel bitte als Zahl eingeben.');
    if (!isFinite(current)) return modalError('Der aktuelle Wert ist ungültig.');
  }
  const fields = { title:d.title.trim(), emoji:(d.emoji || '').trim(), color:d.color || '', type:d.type, start, target, current, unit:(d.type === 'number' || d.type === 'time') ? d.unit.trim() : '',
    deadline: d.type === 'routine' ? '' : d.deadline, time: d.type === 'routine' || !d.deadline ? '' : d.time,
    routineIds: [], manual: d.type === 'manual' ? d.manual : null,
    steps: d.type === 'steps' ? d.steps.filter(x => x.text.trim()).map(x => ({ text:x.text.trim(), done:!!x.done })) : [] };
  const g = d.id ? s.goals.find(x => x.id === d.id) : null;
  const target_ = g || { id:uid(), done:false, parentId:d.parentId || null };
  goalMutate(target_, () => {
    const before = g ? (g.type === 'manual' ? +g.manual : +g.current) : NaN;
    if (g) Object.assign(g, fields); else s.goals.push(Object.assign(target_, fields));
    const now = d.type === 'manual' ? +fields.manual : (d.type === 'number' || d.type === 'time') ? fields.current : NaN;
    if (isFinite(now) && now !== before) goalLog(target_, now);
    // „Dranbleiben“: Auswahl der Routinen wird an den Routinen gespeichert (eine Quelle für beide Fenster)
    if (d.type === 'routine') for (const r of db.routines) {
      const has = (r.goalIds || []).includes(target_.id), want = d.routineIds.includes(r.id);
      if (want && !has) r.goalIds = [...(r.goalIds || []), target_.id];
      if (!want && has) r.goalIds = r.goalIds.filter(x => x !== target_.id);
    }
    closeModal();
  }, d.id ? 'Ziel gespeichert' : '🎯 Ziel hinzugefügt');
};
actions['sg-delete'] = async () => {
  const s = sprintById(gdraft.sid), g = s.goals.find(x => x.id === gdraft.id);
  const ids = [g.id, ...s.goals.filter(x => x.parentId === g.id).map(x => x.id)];
  if (!await ask(`Ziel „${g.title}“${ids.length > 1 ? ` mit ${ids.length - 1} Unterziel${ids.length > 2 ? 'en' : ''}` : ''} löschen?`)) return;
  closeModal();
  mutate(() => {
    s.goals = s.goals.filter(x => !ids.includes(x.id));
    for (const r of db.routines) if (r.goalIds) r.goalIds = r.goalIds.filter(x => !ids.includes(x));
    for (const x of [...db.tasks, ...db.events]) if (ids.includes(x.goalId)) x.goalId = null;
  }, 'Ziel gelöscht');
};
// Etappen direkt in der Ziel-Liste abhaken / Einschätzung per Regler
actions['sg-step'] = el => { const g = goalById(el.dataset.id), x = g.steps[+el.dataset.i]; goalMutate(g, () => { x.done = !x.done; }); };
document.addEventListener('input', e => { if (e.target.dataset.range === 'goal-manual') { const o = document.querySelector(`[data-out="${e.target.dataset.id}"]`); if (o) o.textContent = e.target.value + '%'; } });
document.addEventListener('change', e => { if (e.target.dataset.range === 'goal-manual') { const g = goalById(e.target.dataset.id); goalMutate(g, () => { g.manual = +e.target.value; goalLog(g, g.manual); }, 'Einschätzung gespeichert'); } });
actions['sg-toggle'] = el => { const s = sprintById(el.dataset.sprint), g = s.goals.find(x => x.id === el.dataset.id); goalMutate(g, () => { g.done = !g.done; }); };
forms['sg-val'] = f => {
  const s = sprintById(f.dataset.sprint), g = s.goals.find(x => x.id === f.dataset.id), v = goalParse(g.type, f.elements.v.value);
  if (!isFinite(v)) return toast(g.type === 'time' ? 'Bitte als Zeit eingeben, z. B. 5:30' : 'Bitte eine Zahl eingeben');
  goalMutate(g, () => { g.current = v; goalLog(g, v); }, 'Stand eingetragen 📈');
};
forms['sprint-review'] = f => { const s = sprintById(f.dataset.id); mutate(() => { s.review = f.elements.review.value.trim(); }, 'Rückblick gespeichert ✍️'); };
// Ziel-Farbe und Deadline entfernen
actions['sg-color'] = el => { readGoalForm(); gdraft.color = el.dataset.c; renderGoalModal(); };
actions['sg-dl-clear'] = () => { readGoalForm(); gdraft.deadline = ''; gdraft.time = ''; renderGoalModal(); };
document.addEventListener('change', e => {
  if (modalOpen !== 'goal' || e.target.name !== 'deadline' || !gdraft) return;
  const had = !!gdraft.deadline; readGoalForm(); if (had !== !!gdraft.deadline) renderGoalModal();
});
