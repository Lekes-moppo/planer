/* =========================================================
   Routinen: anlegen, bearbeiten, abhaken, Mengen, Pausentage
   ========================================================= */
const RT_EMOJIS = ['📖','🏃','🧘','💧','💪','😴','🥗','🧠','✍️','🗣️','🎸','🚴','🧹','💊'];
const ALL_DAYS = [0,1,2,3,4,5,6];
const TEMPLATES = [
  { emoji:'📖', name:'Lesen', kind:'days', days:ALL_DAYS, amount:20, unit:'Seiten' },
  { emoji:'🏃', name:'Laufen', kind:'weekly', perWeek:3 },
  { emoji:'🧘', name:'Meditieren', kind:'days', days:ALL_DAYS, time:'07:00' },
  { emoji:'💧', name:'Wasser trinken', kind:'days', days:ALL_DAYS, amount:2, unit:'Liter' },
  { emoji:'💪', name:'Krafttraining', kind:'days', days:[0,2,4] },
  { emoji:'🗣️', name:'Vokabeln lernen', kind:'interval', every:2 },
  { emoji:'😴', name:'Vor 23 Uhr ins Bett', kind:'days', days:ALL_DAYS },
];

/* ---------- Protokoll ---------- */
function setLog(k, rid, val){
  if (val == null || val === 0 || !isFinite(val)) { if (db.log[k]) { delete db.log[k][rid]; if (!Object.keys(db.log[k]).length) delete db.log[k]; } }
  else { (db.log[k] = db.log[k] || {})[rid] = val; }
}
const isFutureDay = k => k > todayKey();

actions['rt-toggle'] = el => {
  const r = routineById(el.dataset.id), k = el.dataset.d;
  if (isFutureDay(k)) return toast('Abhaken geht erst an dem Tag selbst.');
  const v = versionAt(r, k) || curVersion(r);
  mutate(() => setLog(k, r.id, creditOn(r, k) >= 1 ? null : (v.amount || 1)));
};
actions['rt-amount'] = el => {
  if (isFutureDay(el.dataset.d)) return toast('Eintragen geht erst an dem Tag selbst.');
  ui.editAmt = el.dataset.id; render();
  setTimeout(() => { const i = $('.amt-form input'); if (i) { i.focus(); i.select(); } }, 20);
};
actions['amt-cancel'] = () => { ui.editAmt = null; render(); };
forms['amt'] = f => {
  const v = parseNum(f.elements.v.value), r = routineById(f.dataset.id);
  if (f.elements.v.value.trim() !== '' && !(v >= 0)) return toast('Bitte eine Zahl eingeben, z. B. 7.500 oder 1,5');
  ui.editAmt = null;
  mutate(() => setLog(f.dataset.d, r.id, isFinite(v) ? v : null));
};
actions['pause-toggle'] = () => {
  const k = ui.day, on = isPause(k);
  mutate(() => { db.pauses = on ? db.pauses.filter(x => x !== k) : [...db.pauses, k].sort(); },
    on ? 'Pause aufgehoben' : '🌴 Pausentag – zählt nicht in deinen Score');
};

/* ---------- Fenster: Routine anlegen / bearbeiten ---------- */
let rdraft = null;
actions['rt-new'] = el => openRoutineModal(null, el.dataset.tpl != null ? TEMPLATES[+el.dataset.tpl] : null, el.dataset.sprint);
actions['rt-edit'] = el => openRoutineModal(el.dataset.id);

function openRoutineModal(id, tpl, sprintId){
  const tk = todayKey();
  if (id) {
    const r = routineById(id), v = curVersion(r);
    rdraft = { id, name:r.name, emoji:r.emoji || '', color:r.color || COLORS[0], time:r.time || '', unit:r.unit || '', start:r.start,
      kind:v.kind, days:[...(v.days || ALL_DAYS)], every:v.every || 2, anchor:v.anchor || r.start, perWeek:v.perWeek || 3,
      weight:v.weight || 1, hasAmount:!!v.amount, amount:v.amount || '', sprintId:r.sprintId || '', programId:r.programId || '', goalIds:[...(r.goalIds || [])] };
  } else {
    const t = tpl || {}, sp = sprintId ? sprintById(sprintId) : null;
    rdraft = { name:t.name || '', emoji:t.emoji || '', color: sp ? sp.color : COLORS[db.routines.length % COLORS.length], time:t.time || '', unit:t.unit || '',
      start:tk, kind:t.kind || 'days', days:[...(t.days || ALL_DAYS)], every:t.every || 2, anchor:tk, perWeek:t.perWeek || 3,
      weight:1, hasAmount:!!t.amount, amount:t.amount || '', sprintId: sprintId || '', programId:'', goalIds:[] };
  }
  openModal('routine', 'routine');
  renderRoutineModal();
  if (!rdraft.name) setTimeout(() => $('#modalRoot input[name=name]')?.focus(), 30);
}
function readRoutineForm(){
  const el = $('#modalRoot form')?.elements; if (!el || !rdraft) return;
  for (const n of ['name','emoji','time','unit','start','every','anchor','perWeek','amount','sprintId','programId']) if (el[n]) rdraft[n] = el[n].value;
}
// Sprint-Routine: läuft vom (späteren von Sprintstart/heute) bis Sprintende
function sprintSpan(d){
  const sp = d.sprintId ? sprintById(d.sprintId) : null; if (!sp) return null;
  const r = d.id ? routineById(d.id) : null, tk = todayKey();
  const start = r && r.sprintId === sp.id ? (r.start < sp.start ? sp.start : r.start) : (tk > sp.start ? tk : sp.start);
  return { sp, start: start > sp.end ? sp.start : start, end: sp.end };
}
function renderRoutineModal(){
  const d = rdraft, f = $('#modalRoot form'); if (!f) return;
  const edit = !!d.id;
  f.style.setProperty('--c', d.color);
  const kinds = [['days','📅','Feste Tage'], ['interval','🔁','Alle X Tage'], ['weekly','🎯','X-mal pro Woche']];
  let detail = '';
  if (d.kind === 'days') detail = `<div class="days">${WDS.map((n, i) => `<button type="button" class="${d.days.includes(i) ? 'on' : ''}" data-action="rtm-day" data-i="${i}">${n}</button>`).join('')}</div>
    <div class="presets"><button type="button" class="btn sm" data-action="rtm-preset" data-p="0123456">Täglich</button><button type="button" class="btn sm" data-action="rtm-preset" data-p="01234">Werktags</button><button type="button" class="btn sm" data-action="rtm-preset" data-p="56">Wochenende</button><button type="button" class="btn sm" data-action="rtm-preset" data-p="024">Mo · Mi · Fr</button></div>`;
  if (d.kind === 'interval') detail = `<div class="inline">Alle <input type="number" name="every" min="2" max="30" value="${esc(d.every)}"> Tage, beginnend am <input type="date" name="anchor" value="${esc(d.anchor)}"></div>
    <p class="hint" style="margin-top:8px">Fester Rhythmus, z. B. alle 2 Tage: Mo, Mi, Fr, So, Di …</p>`;
  if (d.kind === 'weekly') detail = `<div class="inline"><input type="number" name="perWeek" min="1" max="7" value="${esc(d.perWeek)}"> mal pro Woche, an beliebigen Tagen</div>
    <p class="hint" style="margin-top:8px">Die Routine steht jeden Tag in deiner Liste. Du hakst sie ab, wann es passt. Für den Score zählt, ob du das Wochenziel erreichst.</p>`;

  f.innerHTML = `<header><div><h2>${edit ? 'Routine bearbeiten' : 'Neue Routine'}</h2><small>${edit ? rhythmLabel(curVersion(routineById(d.id))) : 'Was willst du regelmäßig tun?'}</small></div>
      <button type="button" class="icon-btn" data-action="close">✕</button></header>
    <div class="mbody">
      <div class="field"><label>Name</label>
        <div class="title-row"><input class="emoji-in" name="emoji" value="${esc(d.emoji)}" placeholder="⭐" maxlength="8"><input name="name" value="${esc(d.name)}" placeholder="z. B. 20 Minuten lesen" autocomplete="off"></div>
        ${emojiPicks(RT_EMOJIS)}
        <div class="err"></div></div>
      <div class="field"><label>Rhythmus</label>
        <div class="seg">${kinds.map(([k, e, l]) => `<button type="button" class="${d.kind === k ? 'on' : ''}" data-action="rtm-kind" data-k="${k}"><span class="e">${e}</span>${l}</button>`).join('')}</div>
        <div style="margin-top:12px">${detail}</div></div>
      <div class="field"><label>Menge (optional)</label>
        <button type="button" class="switch-row" data-action="rtm-amount"><span class="switch ${d.hasAmount ? 'on' : ''}"></span>Mit Tagesmenge, z. B. 10.000 Schritte oder 2 Liter</button>
        ${d.hasAmount ? `<div class="inline" style="margin-top:10px">Ziel <input name="amount" inputmode="decimal" value="${esc(d.amount)}" placeholder="10.000" style="width:110px"> <input name="unit" value="${esc(d.unit)}" placeholder="Schritte" style="width:140px"> pro Mal</div>
          <p class="hint" style="margin-top:6px">Teilmengen zählen anteilig: 7.000 von 10.000 Schritten bringen 70 %.</p>` : ''}</div>
      <div class="field"><label>Wie wichtig?</label>
        <div class="seg">${[[1,'Normal'],[2,'Wichtig'],[3,'Sehr wichtig']].map(([w, l]) => `<button type="button" class="${d.weight === w ? 'on' : ''}" data-action="rtm-weight" data-w="${w}">×${w}<small>${l}</small></button>`).join('')}</div>
        <p class="hint" style="margin-top:6px">Wichtige Routinen zählen im Score mehrfach.</p></div>
      <div class="two-col">
        <div class="field"><label>Uhrzeit (optional)</label><input type="time" name="time" value="${esc(d.time)}"></div>
        ${sprintSpan(d) ? `<div class="field"><label>Zeitraum</label><p class="hint" style="padding-top:9px">Läuft im Sprint vom ${shortDate(sprintSpan(d).start)} bis ${shortDate(sprintSpan(d).end)}</p></div>`
          : `<div class="field"><label>Startet am</label><input type="date" name="start" value="${esc(d.start)}"></div>`}
      </div>
      ${db.sprints.length || db.programs.length ? `<div class="two-col">
        ${db.sprints.length ? `<div class="field"><label>Sprint (optional)</label><select name="sprintId"><option value="">– läuft dauerhaft –</option>
          ${sortedSprints().filter(s => sprintPhase(s) !== 'done' || s.id === d.sprintId).map(s => `<option value="${s.id}" ${s.id === d.sprintId ? 'selected' : ''}>${esc(s.emoji + ' ' + s.name)}</option>`).join('')}</select></div>` : ''}
        ${db.programs.length ? `<div class="field"><label>Trainingsprogramm (optional)</label><select name="programId"><option value="">– keins –</option>
          ${db.programs.map(p => `<option value="${p.id}" ${p.id === d.programId ? 'selected' : ''}>${esc((p.emoji || '🏋️') + ' ' + p.name)}</option>`).join('')}</select></div>` : ''}
      </div>` : ''}
      ${routineGoalPicker(d)}
      <div class="field"><label>Farbe</label><div class="swatches">${COLORS.map(c => `<button type="button" class="${c === d.color ? 'on' : ''}" style="--sw:${c}" data-action="rtm-color" data-c="${c}"></button>`).join('')}</div></div>
      ${edit ? `<p class="hint">Änderungen an Rhythmus, Menge oder Wichtigkeit gelten ab heute. Vergangene Wochen bleiben so, wie sie waren.</p>` : ''}
    </div>
    <footer>${edit ? `<button type="button" class="btn danger" data-action="rtm-end">Beenden</button>` : ''}<span class="grow"></span>
      <button type="button" class="btn ghost" data-action="close">Abbrechen</button><button class="btn primary" type="submit">Speichern</button></footer>`;
}
changes['routine'] = t => { readRoutineForm(); if (t.name === 'sprintId') renderRoutineModal(); };
// „Zahlt ein auf“: Ziele aus laufenden/geplanten Sprints (Ziele des eigenen Sprints zuerst)
function routineGoalPicker(d){
  const sprints = goalGroups(d.goalIds).sort((a, b) => (b.id === d.sprintId) - (a.id === d.sprintId));
  if (!sprints.length) return '';
  return `<div class="field"><label>Zahlt ein auf Ziel(e) (optional)</label>
    <div class="rt-pick">${sprints.map(s => `<div class="pick-group">${esc(s.emoji + ' ' + s.name)}</div>${goalsOrdered(s).map(g => `<label class="ex-item ${g.parentId ? 'sub' : ''}" style="--c:${s.color}">
      <input type="checkbox" data-action="rtm-goal" data-id="${g.id}" ${d.goalIds.includes(g.id) ? 'checked' : ''}><span>${g.parentId ? '↳ ' : ''}${esc(g.title)}</span><small>${GOAL_TYPES[g.type][0]} ${GOAL_TYPES[g.type][1]}</small></label>`).join('')}`).join('')}</div>
    <p class="hint" style="margin-top:6px">Bei „Dranbleiben“-Zielen bestimmt die Routine den Fortschritt. Bei allen anderen Zielen zählt jedes Erledigen als „dafür gemacht“.</p></div>`;
}
actions['rtm-goal'] = el => { readRoutineForm(); const id = el.dataset.id; rdraft.goalIds = rdraft.goalIds.includes(id) ? rdraft.goalIds.filter(x => x !== id) : [...rdraft.goalIds, id]; };
const rtmUpdate = fn => { readRoutineForm(); fn(rdraft); renderRoutineModal(); };
actions['rtm-emoji']  = el => rtmUpdate(d => d.emoji = el.dataset.e);
actions['rtm-kind']   = el => rtmUpdate(d => { d.kind = el.dataset.k; if (d.kind === 'interval' && d.id) d.anchor = todayKey(); });
actions['rtm-day']    = el => rtmUpdate(d => { const i = +el.dataset.i; d.days = d.days.includes(i) ? d.days.filter(x => x !== i) : [...d.days, i]; });
actions['rtm-preset'] = el => rtmUpdate(d => d.days = el.dataset.p.split('').map(Number));
actions['rtm-amount'] = () => rtmUpdate(d => d.hasAmount = !d.hasAmount);
actions['rtm-weight'] = el => rtmUpdate(d => d.weight = +el.dataset.w);
actions['rtm-color']  = el => rtmUpdate(d => d.color = el.dataset.c);

forms['routine'] = () => {
  readRoutineForm();
  const d = rdraft, tk = todayKey();
  if (!d.name.trim()) return modalError('Gib der Routine einen Namen.');
  if (!d.start) return modalError('Bitte ein Startdatum wählen.');
  if (d.kind === 'days' && !d.days.length) return modalError('Wähle mindestens einen Wochentag.');
  if (d.kind === 'interval' && !(+d.every >= 2 && +d.every <= 30)) return modalError('Der Abstand muss zwischen 2 und 30 Tagen liegen.');
  if (d.kind === 'weekly' && !(+d.perWeek >= 1 && +d.perWeek <= 7)) return modalError('Pro Woche geht 1- bis 7-mal.');
  const amount = d.hasAmount ? parseNum(d.amount) : null;
  if (d.hasAmount && !(amount > 0)) return modalError('Bitte eine Zielmenge größer als 0 eingeben.');
  const span = sprintSpan(d);
  const start = span ? span.start : d.start;
  const sched = { kind:d.kind, days:[...d.days].sort(), every:+d.every || 2, anchor:d.kind === 'interval' ? (d.anchor || start) : start, perWeek:+d.perWeek || 3, weight:d.weight, amount };
  const base = { name:d.name.trim(), emoji:d.emoji.trim(), color:d.color, time:d.time, unit:d.hasAmount ? d.unit.trim() : '',
    sprintId: span ? span.sp.id : null, programId: d.programId || null, goalIds:[...d.goalIds] };

  mutate(() => {
    if (!d.id) {
      db.routines.push({ id:uid(), ...base, start, end: span ? span.end : null, createdAt:Date.now(), versions:[{ from:start, ...sched }] });
    } else {
      const r = routineById(d.id);
      const wasSprint = !!r.sprintId;
      Object.assign(r, base);
      r.start = start;
      if (span) r.end = span.end; else if (wasSprint) r.end = null;   // aus Sprint gelöst → läuft dauerhaft weiter
      if (r.versions[0].from > r.start) r.versions[0].from = r.start;
      const cur = curVersion(r);
      const keys = ['kind', 'weight', 'amount', ...(sched.kind === 'interval' ? ['every', 'anchor'] : []), ...(sched.kind === 'weekly' ? ['perWeek'] : [])];
      const same = keys.every(k => String(cur[k] ?? '') === String(sched[k] ?? '')) && (sched.kind !== 'days' || String(cur.days || []) === String(sched.days));
      if (!same) {
        const from = tk > r.start ? tk : r.start;
        if (cur.from >= from) Object.assign(cur, sched);
        else r.versions.push({ from, ...sched });
      }
    }
    closeModal();
  }, d.id ? 'Routine gespeichert' : `${base.emoji || '✓'} Routine angelegt`);
};

actions['rtm-end'] = async () => {
  const r = routineById(rdraft.id), y = addDaysKey(todayKey(), -1);
  const hasLog = Object.values(db.log).some(day => r.id in day);
  if (!hasLog || r.start > y) {
    if (!await ask(`Routine „${r.name}“ löschen?`)) return;
    closeModal(); mutate(() => db.routines = db.routines.filter(x => x.id !== r.id), 'Routine gelöscht'); return;
  }
  if (!await ask(`Routine „${r.name}“ beenden?\n\nAb heute taucht sie nicht mehr auf. Deine bisherigen Wochen bleiben, wie sie waren. Unter „Mehr“ kannst du sie wieder aktivieren oder ganz löschen.`)) return;
  closeModal(); mutate(() => { r.end = y; }, 'Routine beendet');
};
actions['rt-reactivate'] = el => mutate(() => { routineById(el.dataset.id).end = null; }, 'Routine wieder aktiv');
actions['rt-delete'] = async el => {
  const r = routineById(el.dataset.id);
  if (!await ask(`„${r.name}“ endgültig löschen?\n\nAlle Einträge dieser Routine verschwinden. Vergangene Scores werden neu berechnet.`)) return;
  mutate(() => { db.routines = db.routines.filter(x => x.id !== r.id); for (const k in db.log) setLog(k, r.id, null); }, 'Routine gelöscht');
};

/* ---------- Einzelne Routine aussetzen ---------- */
// Ausgesetzte Tage zählen weder als geplant noch als verpasst; die Serie läuft danach weiter.
let bdraft = null;
actions['rt-break'] = el => {
  const r = routineById(el.dataset.id), k = el.dataset.d && el.dataset.d > todayKey() ? el.dataset.d : todayKey();
  bdraft = { id:r.id, from:k, to:addDaysKey(k, 6), mode:'7' };
  openModal('rt-break', 'rt-break', 460); renderBreak();
};
function renderBreak(){
  const r = routineById(bdraft.id), d = bdraft, f = $('#modalRoot form'); if (!f) return;
  const opts = [['1', 'Nur ' + (d.from === todayKey() ? 'heute' : shortDate(d.from))], ['7', '1 Woche'], ['14', '2 Wochen'], ['date', 'Bis Datum'], ['open', 'Bis ich sie fortsetze']];
  f.innerHTML = `<header><div><h2>⏸ Aussetzen</h2><small>${esc((r.emoji ? r.emoji + ' ' : '') + r.name)}</small></div><button type="button" class="icon-btn" data-action="close">✕</button></header>
    <div class="mbody">
      <p class="hint" style="margin:0">Z. B. wenn du krank bist oder im Urlaub. Die Routine taucht in der Zeit nicht auf, zählt nicht in den Score und deine 🔥-Serie reißt nicht.</p>
      <div class="field"><label>Wie lange?</label><div class="brk-opts">${opts.map(([m, l]) => `<button type="button" class="${d.mode === m ? 'on' : ''}" data-action="brk-mode" data-m="${m}">${l}</button>`).join('')}</div></div>
      ${d.mode === 'date' ? `<div class="field"><label>Letzter ausgesetzter Tag</label><input type="date" name="to" value="${d.to}" min="${d.from}"></div>` : ''}
      <p class="hint" style="margin:0">Ab ${shortDate(d.from)}${d.mode === 'open' ? ', bis du sie wieder fortsetzt' : ` bis einschließlich ${shortDate(d.to)}`}.</p>
    </div>
    <footer><span class="grow"></span><button type="button" class="btn ghost" data-action="close">Abbrechen</button><button class="btn primary" type="submit">Aussetzen</button></footer>`;
}
actions['brk-mode'] = el => {
  const m = el.dataset.m; bdraft.mode = m;
  if (m !== 'date' && m !== 'open') bdraft.to = addDaysKey(bdraft.from, +m - 1);
  renderBreak();
};
changes['rt-break'] = t => { if (t.name === 'to' && t.value) { bdraft.to = t.value < bdraft.from ? bdraft.from : t.value; renderBreak(); } };
forms['rt-break'] = () => {
  const r = routineById(bdraft.id), d = bdraft, to = d.mode === 'open' ? null : d.to;
  mutate(() => { r.breaks = [...(r.breaks || []), { from:d.from, to }]; closeModal(); },
    `⏸ „${r.name}“ ausgesetzt${to ? ' bis ' + shortDate(to) : ''}`);
};
actions['rt-resume'] = el => {
  const r = routineById(el.dataset.id), tk = todayKey(), y = addDaysKey(tk, -1);
  mutate(() => {
    r.breaks = (r.breaks || []).map(b => (b.from <= tk && (!b.to || b.to >= tk)) || b.from > tk ? (b.from <= y ? { from:b.from, to:y } : null) : b).filter(Boolean);
  }, `▶ „${r.name}“ läuft wieder`);
};
// aktuelle/geplante Pause einer Routine (für Anzeigen)
const rtBreakNow = r => { const tk = todayKey(); return (r.breaks || []).find(b => !b.to || b.to >= tk) || null; };
const breakText = b => (b.from > todayKey() ? `ab ${shortDate(b.from)} ` : '') + (b.to ? `bis ${shortDate(b.to)}` : 'bis auf Weiteres');
function pausedRoutinesLine(k){
  const list = db.routines.filter(r => (!r.end || r.end >= k) && r.start <= k && rtBreakOn(r, k));
  if (!list.length) return '';
  return `<div class="paused-line">${list.map(r => { const b = rtBreakOn(r, k);
    return `<span class="badge paused">⏸ ${esc((r.emoji ? r.emoji + ' ' : '') + r.name)} · ${b.to ? 'bis ' + shortDate(b.to) : 'ausgesetzt'} <button class="link" data-action="rt-resume" data-id="${r.id}">fortsetzen</button></span>`; }).join('')}</div>`;
}

