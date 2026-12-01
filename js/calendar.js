/* =========================================================
   Kalender-Daten: Termine & Aufgaben (anlegen, bearbeiten, abhaken)
   ========================================================= */
const CATS = {
  uni:       { name:'Uni',       e:'🎓', c:'#3d7cc9' },
  arbeit:    { name:'Arbeit',    e:'💼', c:'#8c6a4f' },
  sport:     { name:'Sport',     e:'🏃', c:'#e07a3f' },
  privat:    { name:'Privat',    e:'🏠', c:'#2f9e6e' },
  sonstiges: { name:'Sonstiges', e:'📌', c:'#6b7280' },
};
const CAT_WORDS = [
  ['uni',    /vorlesung|seminar|\buni\b|klausur|tutorium|übungsblatt|prüfung|lernen|bibliothek|hausarbeit|referat|praktikum|abgabe/i],
  ['arbeit', /arbeit|meeting|schicht|büro|\bcall\b|kunde|projekt|besprechung/i],
  ['sport',  /training|laufen|\blauf\b|joggen|gym|fitness|yoga|schwimm|radfahr|workout|fußball|kraft|dehnen|stretching|sport/i],
  ['privat', /geburtstag|essen|treffen|arzt|familie|freunde|party|kino|einkauf|friseur/i],
];
const catOf    = x => CATS[x.category] || CATS.sonstiges;
const guessCat = t => (CAT_WORDS.find(([, re]) => re.test(t)) || [ui.lastCat || 'sonstiges'])[0];
const evById   = id => db.events.find(e => e.id === id);
const taskById = id => db.tasks.find(t => t.id === id);
const toMin    = t => { if (!t) return null; const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const fromMin  = m => pad(Math.min(23, Math.floor(m / 60))) + ':' + pad(m >= 1440 ? 59 : m % 60);
const byStart  = (a, b) => (a.start || '') < (b.start || '') ? -1 : (a.start || '') > (b.start || '') ? 1 : a.createdAt - b.createdAt;
const eventsOn = k => db.events.filter(e => e.date === k).sort(byStart);
const isOverdue = t => !t.done && t.date < todayKey();
// „Zählt zum Tag“: Aufgaben standardmäßig ja, Termine nein, Trainings ja
const taskCounts  = t => t.counts !== false;
const eventCounts = e => e.counts != null ? !!e.counts : !!(e.exercises && e.exercises.length);
actions['ev-done'] = el => { const e = evById(el.dataset.id); mutate(() => { e.done = !e.done; }, e.done ? null : '✓ Erledigt'); };
// Aufgaben eines Tages; heute kommen offene Aufgaben aus der Vergangenheit dazu
// (und überfällige, die an diesem Tag erledigt wurden – damit sie beim Abhaken nicht verschwinden)
function tasksOn(k){
  const tk = todayKey();
  return db.tasks.filter(t => t.date === k || (k === tk && isOverdue(t)) || (t.done && t.doneAt === k && t.date < k))
    .sort((a, b) => (a.done - b.done) || ((a.time || '99') < (b.time || '99') ? -1 : (a.time || '99') > (b.time || '99') ? 1 : a.createdAt - b.createdAt));
}
const evTime = e => e.start ? e.start + (e.end ? '–' + e.end : '') : 'ganztägig';

/* ---------- Abhaken & Schnell-Eintrag ---------- */
actions['task-toggle'] = el => {
  const t = taskById(el.dataset.id);
  mutate(() => { t.done = !t.done; t.doneAt = t.done ? todayKey() : null; }, t.done ? null : '✓ Erledigt');
};
const quickForm = (k, ph) => `<form class="quick" data-form="quick-add" data-d="${k}"><input name="title" autocomplete="off" placeholder="${ph || 'Eintragen … z. B. „10:00 Vorlesung“ oder „Wäsche waschen“'}"><button class="btn primary" title="Eintragen">+</button></form>`;

/* ---------- Fenster: Termin ---------- */
let edraft = null;
actions['ev-new']  = el => openEventModal({ date: el.dataset.d || ui.calDate, start: el.dataset.start || '' });
actions['ev-edit'] = el => openEventModal({ id: el.dataset.id });

function openEventModal(opts){
  if (opts.id) {
    const e = evById(opts.id);
    edraft = { id:e.id, title:e.title, category:e.category, date:e.date, start:e.start || '', end:e.end || '', notes:e.notes || '', seriesId:e.seriesId,
      programId:e.programId || '', counts:eventCounts(e), countsSet:true, goalId:e.goalId || '', applyAll:false, delMode:false };
  } else {
    const date = opts.date || todayKey(), until = parseD(date); until.setMonth(until.getMonth() + 3);
    const start = opts.start || '';
    edraft = { title:'', category:opts.category || ui.lastCat || 'sonstiges', date, start, end: start ? fromMin(toMin(start) + 60) : '', notes:'', programId:'',
      counts:false, countsSet:false, goalId:opts.goalId || '', repeat:'none', until:dKey(until) };
    if (opts.programId) applyProgram(opts.programId);
  }
  openModal('event', 'event');
  renderEventModal();
  if (!edraft.title) setTimeout(() => $('#modalRoot input[name=title]')?.focus(), 30);
}
function readEventForm(){
  const el = $('#modalRoot form')?.elements; if (!el || !edraft) return;
  for (const n of ['title','date','start','end','notes','repeat','until','goalId']) if (el[n]) edraft[n] = el[n].value;
  if (edraft.titleFromProgram && edraft.title !== programById(edraft.programId)?.name) edraft.titleFromProgram = false;   // Titel selbst geändert
  if (el.programId && el.programId.value !== edraft.programId) applyProgram(el.programId.value);
}
// Programm wählen: Kategorie Sport, Titel und Dauer vorschlagen
function applyProgram(pid){
  const p = programById(pid), d = edraft; d.programId = pid || '';
  if (!d.countsSet) d.counts = !!p;                 // Trainings zählen standardmäßig zum Tag
  if (!p) return;
  d.category = 'sport';
  if (!d.title || d.titleFromProgram) { d.title = p.name; d.titleFromProgram = true; }
}
const inSeries = d => d.seriesId && db.events.filter(x => x.seriesId === d.seriesId).length > 1;
function catPicker(sel, action){
  return `<div class="cats">${Object.entries(CATS).map(([k, c]) => `<button type="button" class="${sel === k ? 'on' : ''}" style="--c:${c.c}" data-action="${action}" data-k="${k}">${c.e} ${c.name}</button>`).join('')}</div>`;
}
function renderEventModal(){
  const d = edraft, f = $('#modalRoot form'); if (!f) return;
  const edit = !!d.id;
  f.style.setProperty('--c', CATS[d.category].c);
  f.innerHTML = `<header><div><h2>${edit ? 'Termin bearbeiten' : 'Neuer Termin'}</h2><small>${d.date ? longDate(d.date) : ''}</small></div>
      <button type="button" class="icon-btn" data-action="close">✕</button></header>
    <div class="mbody">
      <div class="field"><label>Was steht an?</label><input name="title" value="${esc(d.title)}" placeholder="z. B. Vorlesung Statistik" autocomplete="off"><div class="err"></div></div>
      <div class="field"><label>Kategorie</label>${catPicker(d.category, 'ev-cat')}</div>
      <div class="field"><label>Wann?</label>
        <div class="tf3"><label>Datum<input type="date" name="date" value="${d.date}"></label><label>Von<input type="time" name="start" value="${d.start}"></label><label>Bis<input type="time" name="end" value="${d.end}"></label></div>
        <p class="hint" style="margin-top:6px">Ohne Uhrzeit gilt der Termin als ganztägig.</p></div>
      ${d.category === 'sport' ? `<div class="field"><label>Trainingsprogramm</label>
        <select name="programId"><option value="">– kein Programm –</option>${db.programs.map(p => `<option value="${p.id}" ${p.id === d.programId ? 'selected' : ''}>${esc((p.emoji || '🏋️') + ' ' + p.name)}</option>`).join('')}</select>
        <p class="hint" style="margin-top:6px">${db.programs.length ? 'Die Übungen erscheinen im Termin zum Abhaken.' : 'Programme legst du unter „Mehr → Trainingsprogramme“ an.'}</p></div>` : ''}
      ${edit && evById(d.id).exercises?.length && evById(d.id).programId === (d.programId || null) ? `<div class="field"><label>Übungen · ${evById(d.id).exercises.filter(x => x.done).length}/${evById(d.id).exercises.length}</label>
        ${exChecklist(evById(d.id))}<button type="button" class="link" data-action="ex-all" data-id="${d.id}" style="margin-top:6px">${exAllDone(evById(d.id)) ? 'Alle zurücksetzen' : 'Alle abhaken'}</button></div>` : ''}
      ${!edit ? `<div class="field"><label>Wiederholen</label><div class="two-col">
          <select name="repeat">${[['none','Nicht wiederholen'],['daily','Täglich'],['weekly','Jede Woche'],['biweekly','Alle 2 Wochen']].map(([v, l]) => `<option value="${v}" ${d.repeat === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
          ${d.repeat !== 'none' ? `<label class="inline" style="font-size:13px;color:var(--muted)">bis <input type="date" name="until" value="${d.until}"></label>` : ''}</div></div>`
        : inSeries(d) ? `<div class="field"><button type="button" class="switch-row" data-action="ev-applyall"><span class="switch ${d.applyAll ? 'on' : ''}"></span>Änderungen auch für alle folgenden Termine der Serie</button>
          <p class="hint" style="margin-top:6px">Das Datum wird nur bei diesem Termin geändert.</p></div>` : ''}
      ${goalPickField(d.goalId)}
      <div class="field"><label>Notizen</label><textarea name="notes" rows="2" placeholder="Optional, z. B. Raum, Link oder was du mitbringen musst">${esc(d.notes)}</textarea></div>
      <div class="field"><button type="button" class="switch-row" data-action="ev-counts"><span class="switch ${d.counts ? 'on' : ''}"></span>Zählt zum Tagesring</button>
        <p class="hint" style="margin-top:6px">${d.counts ? 'Der Termin bekommt einen Haken und zählt in deinen Tages- und Wochen-Score.' : 'Nur zur Info im Kalender, z. B. ein Arzttermin. Einschalten für Blöcke, die du erledigen willst, z. B. „14–16 Uhr Lernen“.'}</p></div>
    </div>
    <footer>${d.delMode
      ? `<span class="hint">Termin einer Serie.</span><span class="grow"></span>
         <button type="button" class="btn ghost" data-action="ev-del-cancel">Abbrechen</button>
         <button type="button" class="btn" data-action="ev-del-one">Nur diesen</button>
         <button type="button" class="btn danger" data-action="ev-del-series">Diesen &amp; alle folgenden</button>`
      : `${edit ? `<button type="button" class="btn danger" data-action="ev-delete">Löschen</button>` : ''}<span class="grow"></span>
         <button type="button" class="btn ghost" data-action="close">Abbrechen</button><button class="btn primary" type="submit">Speichern</button>`}</footer>`;
}
const evUpdate = fn => { readEventForm(); fn(edraft); renderEventModal(); };
actions['ev-cat']      = el => evUpdate(d => { d.category = el.dataset.k; if (d.category !== 'sport') d.programId = ''; });
actions['ev-applyall'] = () => evUpdate(d => d.applyAll = !d.applyAll);
actions['ev-counts']   = () => evUpdate(d => { d.counts = !d.counts; d.countsSet = true; });
actions['ev-del-cancel'] = () => evUpdate(d => d.delMode = false);
changes['event'] = t => { readEventForm(); if (t.name === 'repeat' || t.name === 'programId') renderEventModal(); if (t.name === 'start' && edraft.start && (!edraft.end || edraft.end <= edraft.start)) { edraft.end = fromMin(toMin(edraft.start) + 60); renderEventModal(); } };

function seriesDates(start, rep, until){
  if (rep === 'none' || !until) return [start];
  const step = rep === 'daily' ? 1 : rep === 'weekly' ? 7 : 14, out = [];
  for (let d = parseD(start); dKey(d) <= until && out.length < 400; d = addDays(d, step)) out.push(dKey(d));
  return out;
}
forms['event'] = () => {
  readEventForm();
  const d = edraft;
  if (!d.title.trim()) return modalError('Gib dem Termin einen Namen.');
  if (!d.date) return modalError('Bitte ein Datum wählen.');
  if (!d.start && d.end) return modalError('Bitte auch eine Anfangszeit angeben.');
  if (d.start && d.end && d.end <= d.start) return modalError('Das Ende muss nach dem Beginn liegen.');
  if (!d.id && d.repeat !== 'none' && (!d.until || d.until < d.date)) return modalError('Das Enddatum der Wiederholung liegt vor dem ersten Termin.');
  const fields = { title:d.title.trim(), category:d.category, start:d.start, end:d.end, notes:d.notes.trim(),
    programId: d.category === 'sport' ? (d.programId || null) : null, counts: !!d.counts, goalId: d.goalId || null };
  ui.lastCat = d.category; saveUI();
  if (d.id) {
    const e = evById(d.id);
    const targets = d.applyAll && e.seriesId ? db.events.filter(x => x.seriesId === e.seriesId && x.date >= e.date) : [e];
    mutate(() => {
      targets.forEach(x => { const changed = (x.programId || null) !== fields.programId; Object.assign(x, fields); if (changed) x.exercises = snapExercises(x.programId); });
      e.date = d.date; ui.calDate = d.date; closeModal();
    }, targets.length > 1 ? `${targets.length} Termine aktualisiert` : 'Termin gespeichert');
  } else {
    const dates = seriesDates(d.date, d.repeat, d.until), sid = dates.length > 1 ? uid() : null;
    mutate(() => { dates.forEach(k => db.events.push({ id:uid(), date:k, ...fields, exercises:snapExercises(fields.programId), seriesId:sid, createdAt:Date.now() })); ui.calDate = d.date; closeModal(); },
      dates.length > 1 ? `${dates.length} Termine angelegt ↻` : `${CATS[d.category].e} Termin am ${shortDate(d.date)} angelegt`);
  }
};
actions['ev-delete'] = async () => {
  const e = evById(edraft.id);
  if (inSeries(edraft)) return evUpdate(d => d.delMode = true);
  if (!await ask(`Termin „${e.title}“ löschen?`)) return;
  closeModal(); mutate(() => db.events = db.events.filter(x => x.id !== e.id), 'Termin gelöscht');
};
actions['ev-del-one'] = () => { const e = evById(edraft.id); closeModal(); mutate(() => db.events = db.events.filter(x => x.id !== e.id), 'Termin gelöscht'); };
actions['ev-del-series'] = () => {
  const e = evById(edraft.id); closeModal();
  const n = db.events.filter(x => x.seriesId === e.seriesId && x.date >= e.date).length;
  mutate(() => db.events = db.events.filter(x => !(x.seriesId === e.seriesId && x.date >= e.date)), `${n} Termine gelöscht`);
};

/* ---------- Fenster: Aufgabe ---------- */
let tdraft = null;
actions['task-new']  = el => openTaskModal({ date: el.dataset.d || ui.calDate, goalId: el.dataset.goal || '' });
actions['task-edit'] = el => openTaskModal({ id: el.dataset.id });
function openTaskModal(opts){
  if (opts.id) { const t = taskById(opts.id); tdraft = { id:t.id, title:t.title, date:t.date, time:t.time || '', category:t.category, notes:t.notes || '', counts:taskCounts(t),
    weight:t.weight || 1, kind:t.kind || 'day', goalId:t.goalId || '' }; }
  else tdraft = { title:'', date:opts.date || todayKey(), time:'', category:ui.lastCat || 'sonstiges', notes:'', counts:true, weight:1, kind:'day', goalId:opts.goalId || '' };
  openModal('task', 'task');
  renderTaskModal();
  if (!tdraft.title) setTimeout(() => $('#modalRoot input[name=title]')?.focus(), 30);
}
function readTaskForm(){ const el = $('#modalRoot form')?.elements; if (!el || !tdraft) return; for (const n of ['title','date','time','notes','goalId']) if (el[n]) tdraft[n] = el[n].value; }
// Auswahl „Wie wichtig?“ (für Aufgaben)
const weightSeg = (w, action) => `<div class="seg">${[[1,'Normal'],[2,'Wichtig'],[3,'Sehr wichtig']].map(([v, l]) => `<button type="button" class="${w === v ? 'on' : ''}" data-action="${action}" data-w="${v}">×${v}<small>${l}</small></button>`).join('')}</div>`;
function renderTaskModal(){
  const d = tdraft, f = $('#modalRoot form'); if (!f) return;
  f.style.setProperty('--c', CATS[d.category].c);
  f.innerHTML = `<header><div><h2>${d.id ? 'Aufgabe bearbeiten' : 'Neue Aufgabe'}</h2><small>Einmalig zu erledigen</small></div>
      <button type="button" class="icon-btn" data-action="close">✕</button></header>
    <div class="mbody">
      <div class="field"><label>Was ist zu tun?</label><input name="title" value="${esc(d.title)}" placeholder="z. B. Hausarbeit abgeben" autocomplete="off"><div class="err"></div></div>
      <div class="field"><label>Kategorie</label>${catPicker(d.category, 'task-cat')}</div>
      <div class="field"><label>Art</label>
        <div class="seg seg2c"><button type="button" class="${d.kind === 'day' ? 'on' : ''}" data-action="task-kind" data-k="day"><span class="e">📅</span>An einem Tag</button>
          <button type="button" class="${d.kind === 'deadline' ? 'on' : ''}" data-action="task-kind" data-k="deadline"><span class="e">⏳</span>Bis Deadline</button></div></div>
      <div class="two-col"><div class="field"><label>${d.kind === 'deadline' ? 'Deadline' : 'Fällig am'}</label><input type="date" name="date" value="${d.date}"></div>
        <div class="field"><label>Uhrzeit (optional)</label><input type="time" name="time" value="${d.time}"></div></div>
      <p class="hint" style="margin-top:-8px">${d.kind === 'deadline'
        ? 'Steht bis zur Deadline jeden Tag auf deinem Plan, belastet die Tage aber nicht. Nur wenn sie bis zum Ende der Deadline-Woche nicht erledigt ist, gibt es in dieser Woche Abzug.'
        : 'Nicht erledigte Aufgaben wandern automatisch auf „Heute“ und werden als überfällig markiert.'}</p>
      <div class="field"><label>Wie wichtig?</label>${weightSeg(d.weight, 'task-weight')}</div>
      ${goalPickField(d.goalId)}
      <div class="field"><label>Notizen</label><textarea name="notes" rows="2" placeholder="Optional">${esc(d.notes)}</textarea></div>
      <div class="field"><button type="button" class="switch-row" data-action="task-counts"><span class="switch ${d.counts ? 'on' : ''}"></span>${d.kind === 'deadline' ? 'Zählt in der Woche der Deadline' : 'Zählt zum Tagesring'}</button>
        <p class="hint" style="margin-top:6px">${d.counts ? (d.kind === 'deadline' ? 'Verpasst du die Deadline, sinkt der Score dieser Woche.' : 'Wird sie nicht erledigt, sinkt dein Tages- und Wochen-Score.') : 'Nur eine Erinnerung, „nice to have“. Sie beeinflusst deinen Score nicht.'}</p></div>
    </div>
    <footer>${d.id ? `<button type="button" class="btn danger" data-action="task-delete">Löschen</button>` : ''}<span class="grow"></span>
      <button type="button" class="btn ghost" data-action="close">Abbrechen</button><button class="btn primary" type="submit">Speichern</button></footer>`;
}
actions['task-cat'] = el => { readTaskForm(); tdraft.category = el.dataset.k; renderTaskModal(); };
actions['task-counts'] = () => { readTaskForm(); tdraft.counts = !tdraft.counts; renderTaskModal(); };
actions['task-kind']   = el => { readTaskForm(); tdraft.kind = el.dataset.k; renderTaskModal(); };
actions['task-weight'] = el => { readTaskForm(); tdraft.weight = +el.dataset.w; renderTaskModal(); };
changes['task'] = () => readTaskForm();
forms['task'] = () => {
  readTaskForm();
  const d = tdraft;
  if (!d.title.trim()) return modalError('Gib der Aufgabe einen Namen.');
  if (!d.date) return modalError('Bitte ein Datum wählen.');
  ui.lastCat = d.category; saveUI();
  if (d.kind === 'deadline' && !d.id && d.date < todayKey()) return modalError('Die Deadline liegt in der Vergangenheit.');
  mutate(() => {
    const fields = { title:d.title.trim(), date:d.date, time:d.time, category:d.category, notes:d.notes.trim(), counts:!!d.counts,
      weight:d.weight, kind:d.kind, goalId:d.goalId || null };
    if (d.id) { const t = taskById(d.id); if (d.kind === 'deadline' && !t.from) fields.from = todayKey() < d.date ? todayKey() : d.date; Object.assign(t, fields); }
    else db.tasks.push({ id:uid(), ...fields, from: d.kind === 'deadline' ? todayKey() : null, done:false, doneAt:null, createdAt:Date.now() });
    closeModal();
  }, d.id ? 'Aufgabe gespeichert' : d.kind === 'deadline' ? `⏳ Aufgabe bis ${shortDate(d.date)} angelegt` : `☑ Aufgabe für ${shortDate(d.date)} angelegt`);
};
actions['task-delete'] = async () => {
  const t = taskById(tdraft.id);
  if (!await ask(`Aufgabe „${t.title}“ löschen?`)) return;
  closeModal(); mutate(() => db.tasks = db.tasks.filter(x => x.id !== t.id), 'Aufgabe gelöscht');
};

/* ---------- Gemeinsame Listen-Zeilen ---------- */
// „bis Deadline“-Aufgabe: wie viel Zeit bleibt?
function deadlineInfo(t, k){
  if (t.done) return `⏳ erledigt ${t.doneAt === k ? 'heute' : 'am ' + shortDate(t.doneAt)}`;
  const n = daysBetween(k, t.date);
  return n > 0 ? `⏳ bis ${shortDate(t.date)} · noch ${n} Tag${n === 1 ? '' : 'e'}` : n === 0 ? '<span class="od">⏳ Deadline heute</span>' : `<span class="od">⏳ Deadline war ${shortDate(t.date)}</span>`;
}
function taskRow(t, k){
  const c = catOf(t), dl = t.kind === 'deadline', g = t.goalId ? goalById(t.goalId) : null;
  const od = !dl && t.date < k && (isOverdue(t) || t.doneAt === k);
  const meta = [c.e + ' ' + c.name, t.time, (t.weight || 1) > 1 ? '×' + t.weight + ' wichtig' : null, dl ? deadlineInfo(t, k) : null,
    g ? '🎯 ' + esc(g.title) : null, taskCounts(t) ? null : 'zählt nicht', od ? `<span class="od">überfällig seit ${shortDate(t.date)}</span>` : null].filter(Boolean);
  return `<div class="ti ${t.done ? 'done' : ''} ${dl ? 'dl-task' : ''}" style="--c:${c.c}" ${!t.done && !dl ? `data-swipe="${t.id}" data-d="${k}"` : ''}>
    <button class="tick-btn sm" data-action="task-toggle" data-id="${t.id}" title="${t.done ? 'Wieder öffnen' : 'Erledigt'}"><span>${t.done ? '✓' : ''}</span></button>
    <button class="ti-body" data-action="item-open" data-key="t:${t.id}" data-d="${k}"><b><span class="nm">${esc(t.title)}</span>${itemMarks(k, 't:' + t.id)}</b>
      <small>${meta.join(' · ')}</small></button></div>`;
}
function eventRow(e){
  const c = catOf(e), ex = e.exercises || [];
  // Termin, der zum Tag zählt (ohne Übungen): mit eigenem Haken
  if (eventCounts(e) && !ex.length) return `<div class="ti ev-cnt ${e.done ? 'done' : ''}" style="--c:${c.c}">
    <button class="tick-btn sm" data-action="ev-done" data-id="${e.id}" title="${e.done ? 'Wieder öffnen' : 'Erledigt'}"><span>${e.done ? '✓' : ''}</span></button>
    <span class="ei-time">${e.start ? esc(e.start) + (e.end ? `<small>${esc(e.end)}</small>` : '') : '<small>ganz-<br>tägig</small>'}</span>
    <button class="ti-body" data-action="item-open" data-key="e:${e.id}" data-d="${e.date}"><b><span class="nm">${c.e} ${esc(e.title)}</span>${e.seriesId ? ' <span class="hint">↻</span>' : ''}${itemMarks(e.date, 'e:' + e.id)}</b>${e.notes ? `<small>${esc(e.notes.split('\n')[0])}</small>` : `<small>${c.name}${e.goalId && goalById(e.goalId) ? ' · 🎯 ' + esc(goalById(e.goalId).title) : ''}</small>`}</button></div>`;
  // Training mit Programm: Antippen öffnet die Übersicht mit Start-Knopf (Trainingsplaner, tp-bridge.js)
  const train = !!(e.programId && programById(e.programId));
  const row = `<button class="ei ${ex.length ? 'has-ex' : ''} ${exAllDone(e) ? 'done' : ''}" style="--c:${c.c}" ${train ? `data-action="ev-train" data-id="${e.id}"` : `data-action="item-open" data-key="e:${e.id}" data-d="${e.date}"`}>
    <span class="ei-time">${e.start ? esc(e.start) + (e.end ? `<small>${esc(e.end)}</small>` : '') : '<small>ganz-<br>tägig</small>'}</span>
    <span class="ei-body"><b>${c.e} ${esc(e.title)}${e.seriesId ? ' <span class="hint">↻</span>' : ''}${itemMarks(e.date, 'e:' + e.id)}</b>${ex.length ? `<small>💪 ${ex.filter(x => x.done).length}/${ex.length} Übungen${exAllDone(e) ? ' · geschafft' : ''}</small>` : e.notes ? `<small>${esc(e.notes.split('\n')[0])}</small>` : ''}</span>
    ${train && !exAllDone(e) ? '<span class="tp-ev-play" title="Training starten">▶</span>' : ''}</button>`;
  // Training: Übungen direkt unter dem Termin abhaken (erledigte Trainings zugeklappt)
  return ex.length && !exAllDone(e) ? `<div class="ei-wrap" style="--c:${c.c}">${row}${exChecklist(e)}</div>` : row;
}

/* ---------- Aufgabe auf morgen verschieben (Knopf oder nach rechts wischen) ---------- */
actions['task-tomorrow'] = el => {
  const t = taskById(el.dataset.id); if (!t) return;
  const from = el.dataset.d && el.dataset.d > t.date ? el.dataset.d : t.date, to = addDaysKey(from, 1);
  if (modalOpen === 'item') closeModal();
  mutate(() => { t.date = to; }, `→ „${t.title}“ auf ${to === addDaysKey(todayKey(), 1) ? 'morgen' : shortDate(to)} verschoben`);
};
// Einen Tag vorziehen – nie in die Vergangenheit, höchstens auf heute
actions['task-earlier'] = el => {
  const t = taskById(el.dataset.id), tk = todayKey(); if (!t) return;
  const from = el.dataset.d || t.date, to = addDaysKey(from, -1) < tk ? tk : addDaysKey(from, -1);
  if (to >= from) return toast('Früher als heute geht nicht.');
  if (modalOpen === 'item') closeModal();
  mutate(() => { t.date = to; }, `← „${t.title}“ auf ${to === tk ? 'heute' : to === addDaysKey(tk, 1) ? 'morgen' : shortDate(to)} vorgezogen`);
};
// Wischen: nach rechts = einen Tag später, nach links = einen Tag früher (nur wenn der Tag nach heute liegt)
const SWIPE_AT = 90;
let swipe = null, swipeBlock = false;
document.addEventListener('pointerdown', e => {
  const row = e.target.closest('[data-swipe]'); if (!row || e.button > 0 || modalOpen) return;
  swipe = { row, x:e.clientX, y:e.clientY, dx:0, on:false, back: row.dataset.d > todayKey() };
});
document.addEventListener('pointermove', e => {
  if (!swipe) return;
  const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
  if (!swipe.on) {
    if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { swipe = null; return; }     // senkrecht → normal scrollen
    if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.5 && (dx > 0 || swipe.back)) { swipe.on = true; swipe.row.classList.add('swiping'); } else return;
  }
  swipe.dx = swipe.back ? dx : Math.max(0, dx);
  swipe.row.style.transform = `translateX(${Math.max(-160, Math.min(swipe.dx, 160))}px)`;
  swipe.row.classList.toggle('swipe-left', swipe.dx < 0);
  swipe.row.classList.toggle('swipe-ok', Math.abs(swipe.dx) >= SWIPE_AT);
});
const swipeEnd = ok => {
  if (!swipe) return;
  const s = swipe; swipe = null; if (!s.on) return;
  swipeBlock = true; setTimeout(() => swipeBlock = false, 350);
  if (ok && Math.abs(s.dx) >= SWIPE_AT) {
    const left = s.dx < 0;
    s.row.style.transition = 'transform .18s ease, opacity .18s ease'; s.row.style.transform = `translateX(${left ? -110 : 110}%)`; s.row.style.opacity = '0';
    setTimeout(() => actions[left ? 'task-earlier' : 'task-tomorrow']({ dataset:{ id:s.row.dataset.swipe, d:s.row.dataset.d } }), 170);
  } else { s.row.style.transition = 'transform .18s ease'; s.row.style.transform = ''; setTimeout(() => s.row.classList.remove('swiping', 'swipe-ok', 'swipe-left'), 200); }
};
document.addEventListener('pointerup', () => swipeEnd(true));
document.addEventListener('pointercancel', () => swipeEnd(false));
document.addEventListener('click', e => { if (swipeBlock && e.target.closest('[data-swipe]')) { e.stopPropagation(); e.preventDefault(); } }, true);
