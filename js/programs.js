/* =========================================================
   Trainingsprogramme: anlegen, ansehen, einplanen, Übungen abhaken
   Ein eingeplantes Training ist ein Termin (Kategorie Sport) mit einer
   KOPIE der Übungen – spätere Änderungen am Programm gelten nur für
   zukünftige, noch nicht begonnene Trainings.
   ========================================================= */
const PROG_EMOJIS = ['🏋️','💪','🦵','🧘','🏃','🚴','🏊','🤸','🧗','⚽','🎾','🥊'];
const programById = id => db.programs.find(p => p.id === id);
const snapExercises = pid => { const p = programById(pid); return p ? p.exercises.map(x => ({ name:x.name, sets:x.sets, reps:x.reps, done:false })) : null; };
const exAllDone = e => !!(e.exercises && e.exercises.length && e.exercises.every(x => x.done));
const fmtSets = x => [x.sets ? esc(x.sets) + ' ×' : '', esc(x.reps || '')].join(' ').trim();

function programStats(p){
  const evs = db.events.filter(e => e.programId === p.id), tk = todayKey();
  const done = evs.filter(exAllDone).map(e => e.date).sort();
  const next = evs.filter(e => !exAllDone(e) && e.date >= tk).map(e => e.date).sort()[0];
  return { count:done.length, last:done[done.length - 1], next };
}

/* ---------- Übungen in einem Termin abhaken ---------- */
function exChecklist(e){
  if (!e.exercises || !e.exercises.length) return '';
  return `<div class="ex-list">${e.exercises.map((x, i) => `<label class="ex-item ${x.done ? 'done' : ''}"><input type="checkbox" data-action="ex-toggle" data-id="${e.id}" data-i="${i}" ${x.done ? 'checked' : ''}><span>${esc(x.name)}</span><small>${fmtSets(x)}</small></label>`).join('')}</div>`;
}
actions['ex-toggle'] = el => {
  const e = evById(el.dataset.id), i = +el.dataset.i, x = e.exercises[i];
  const willAll = e.exercises.every((y, j) => j === i ? !y.done : y.done);
  mutate(() => { x.done = !x.done; }, willAll ? '💪 Training geschafft!' : null);
  if (willAll) confetti(.7);
  if (modalOpen === 'event' && edraft && edraft.id === e.id) renderEventModal();
};
actions['ex-all'] = el => {
  const e = evById(el.dataset.id), to = !exAllDone(e);
  mutate(() => e.exercises.forEach(x => x.done = to), to ? '💪 Training geschafft!' : null);
  if (modalOpen === 'event' && edraft && edraft.id === e.id) renderEventModal();
};

/* ---------- Programm ansehen (z. B. während des Trainings) ---------- */
actions['pg-view'] = el => {
  const p = programById(el.dataset.id); if (!p) return;
  const f = openModal('pgview', 'none', 480);
  f.innerHTML = `<header><div><h2>${esc(p.emoji || '🏋️')} ${esc(p.name)}</h2><small>${p.exercises.length} Übungen</small></div><button type="button" class="icon-btn" data-action="close">✕</button></header>
    <div class="mbody"><ol class="ex-ol">${p.exercises.map(x => `<li>${esc(x.name)}<small>${fmtSets(x)}</small></li>`).join('')}</ol>
      ${p.notes ? `<p class="notes">${esc(p.notes)}</p>` : ''}</div>
    <footer><button type="button" class="btn" data-action="pg-edit" data-id="${p.id}">Bearbeiten</button><span class="grow"></span>
      <button type="button" class="btn primary" data-action="pg-plan" data-id="${p.id}">📅 Einplanen</button></footer>`;
};
actions['pg-plan'] = el => {
  const base = ui.view === 'calendar' ? ui.calDate : ui.view === 'today' ? ui.day : todayKey();
  openEventModal({ date: base < todayKey() ? todayKey() : base, programId: el.dataset.id });
};

/* ---------- Programm anlegen / bearbeiten ---------- */
let pdraft = null;
actions['pg-new']  = () => openProgramModal(null);
actions['pg-edit'] = el => openProgramModal(el.dataset.id);
function openProgramModal(id){
  const p = id ? programById(id) : null;
  const blank = () => ({ name:'', sets:'', reps:'' });
  pdraft = p ? { id:p.id, name:p.name, emoji:p.emoji || '🏋️', notes:p.notes || '', exercises:p.exercises.map(x => ({ ...x })) }
             : { name:'', emoji:'🏋️', notes:'', exercises:[blank(), blank(), blank()] };
  openModal('program', 'program');
  renderProgramModal();
  if (!pdraft.name) setTimeout(() => $('#modalRoot input[name=name]')?.focus(), 30);
}
function readProgramForm(){
  const el = $('#modalRoot form')?.elements; if (!el || !pdraft) return;
  for (const n of ['name', 'emoji', 'notes']) if (el[n]) pdraft[n] = el[n].value;
  pdraft.exercises = pdraft.exercises.map((x, i) => ({ name: el[`ex-name-${i}`]?.value ?? x.name, sets: el[`ex-sets-${i}`]?.value ?? x.sets, reps: el[`ex-reps-${i}`]?.value ?? x.reps }));
}
changes['program'] = () => readProgramForm();
function renderProgramModal(){
  const d = pdraft, f = $('#modalRoot form'); if (!f) return;
  f.style.setProperty('--c', CATS.sport.c);
  f.innerHTML = `<header><div><h2>${d.id ? 'Programm bearbeiten' : 'Neues Trainingsprogramm'}</h2><small>Einmal anlegen, beliebig oft einplanen</small></div>
      <button type="button" class="icon-btn" data-action="close">✕</button></header>
    <div class="mbody">
      <div class="field"><label>Name</label>
        <div class="title-row"><input class="emoji-in" name="emoji" value="${esc(d.emoji)}" maxlength="8"><input name="name" value="${esc(d.name)}" placeholder="z. B. Rückentraining" autocomplete="off"></div>
        <div class="picks">${PROG_EMOJIS.map(e => `<button type="button" data-action="pg-emoji" data-e="${e}">${e}</button>`).join('')}</div>
        <div class="err"></div></div>
      <div class="field"><label>Übungen</label>
        <div class="ex-hdr"><span>Übung</span><span>Sätze</span><span>Wdh. / Dauer</span><span></span><span></span></div>
        ${d.exercises.map((x, i) => `<div class="ex-row">
          <input name="ex-name-${i}" value="${esc(x.name)}" placeholder="${['z. B. Superman', 'z. B. Brücke', 'z. B. Plank'][i] || 'Übung'}" autocomplete="off">
          <input name="ex-sets-${i}" value="${esc(x.sets)}" placeholder="3" inputmode="numeric" autocomplete="off">
          <input name="ex-reps-${i}" value="${esc(x.reps)}" placeholder="${i === 2 ? '45 s' : '12'}" autocomplete="off">
          <button type="button" class="icon-btn" data-action="pg-ex-up" data-i="${i}" title="Nach oben" ${i === 0 ? 'style="visibility:hidden"' : ''}>↑</button>
          <button type="button" class="icon-btn" data-action="pg-ex-del" data-i="${i}" title="Entfernen">✕</button></div>`).join('')}
        <button type="button" class="btn sm" data-action="pg-ex-add">+ Übung</button></div>
      <div class="field"><label>Notizen</label><textarea name="notes" rows="2" placeholder="Optional, z. B. Aufwärmen, Pausen, Technik-Hinweise">${esc(d.notes)}</textarea></div>
    </div>
    <footer>${d.id ? `<button type="button" class="btn danger" data-action="pg-delete">Löschen</button>` : ''}<span class="grow"></span>
      <button type="button" class="btn ghost" data-action="close">Abbrechen</button><button class="btn primary" type="submit">Speichern</button></footer>`;
}
const pgUpdate = fn => { readProgramForm(); fn(pdraft); renderProgramModal(); };
actions['pg-emoji']  = el => pgUpdate(d => d.emoji = el.dataset.e);
actions['pg-ex-add'] = () => { pgUpdate(d => d.exercises.push({ name:'', sets:'', reps:'' })); $(`#modalRoot input[name="ex-name-${pdraft.exercises.length - 1}"]`)?.focus(); };
actions['pg-ex-del'] = el => pgUpdate(d => d.exercises.splice(+el.dataset.i, 1));
actions['pg-ex-up']  = el => pgUpdate(d => { const i = +el.dataset.i; if (i > 0) [d.exercises[i - 1], d.exercises[i]] = [d.exercises[i], d.exercises[i - 1]]; });
forms['program'] = () => {
  readProgramForm();
  const d = pdraft, tk = todayKey();
  if (!d.name.trim()) return modalError('Gib dem Programm einen Namen.');
  const exercises = d.exercises.filter(x => x.name.trim()).map(x => ({ name:x.name.trim(), sets:x.sets.trim(), reps:x.reps.trim() }));
  if (!exercises.length) return modalError('Trag mindestens eine Übung ein.');
  mutate(() => {
    let p = d.id ? programById(d.id) : null;
    const oldName = p?.name;
    if (!p) { p = { id:uid(), createdAt:Date.now() }; db.programs.push(p); }
    Object.assign(p, { name:d.name.trim(), emoji:d.emoji.trim() || '🏋️', notes:d.notes.trim(), exercises });
    // zukünftige, noch nicht begonnene Trainings übernehmen die neuen Übungen
    db.events.filter(e => e.programId === p.id && e.date >= tk && !(e.exercises || []).some(x => x.done)).forEach(e => {
      e.exercises = snapExercises(p.id); if (oldName && e.title === oldName) e.title = p.name;
    });
    closeModal();
  }, d.id ? 'Programm gespeichert' : 'Programm angelegt 💪');
};
actions['pg-delete'] = () => {
  const p = programById(pdraft.id);
  if (!confirm(`Programm „${p.name}“ löschen?\n\nBereits eingeplante Trainings bleiben mit ihren Übungen erhalten.`)) return;
  closeModal();
  mutate(() => {
    db.programs = db.programs.filter(x => x.id !== p.id);
    db.events.forEach(e => { if (e.programId === p.id) e.programId = null; });
    db.routines.forEach(r => { if (r.programId === p.id) r.programId = null; });
  }, 'Programm gelöscht');
};

/* ---------- Karte für „Mehr“ ---------- */
function programsCard(){
  const list = [...db.programs].sort((a, b) => a.createdAt - b.createdAt);
  return `<div class="card"><div class="card-title"><h2>Trainingsprogramme</h2><span class="grow"></span><button class="btn sm primary" data-action="pg-new">+ Programm</button></div>
    ${list.length ? `<div class="list">${list.map(p => { const st = programStats(p);
      return `<div class="li" style="--c:${CATS.sport.c}"><span class="ic">${esc(p.emoji || '🏋️')}</span>
        <button class="body" data-action="pg-view" data-id="${p.id}" style="text-align:left"><b>${esc(p.name)}</b>
          <small>${p.exercises.length} Übungen · ${st.count ? `${st.count}× gemacht, zuletzt ${shortDate(st.last)}` : 'noch nicht gemacht'}${st.next ? ` · nächstes Mal ${shortDate(st.next)}` : ''}</small></button>
        <button class="btn sm" data-action="pg-plan" data-id="${p.id}">📅 Einplanen</button>
        <button class="icon-btn" data-action="pg-edit" data-id="${p.id}" title="Bearbeiten">✎</button></div>`; }).join('')}</div>`
    : `<p class="hint">Leg z. B. „Rücken“ oder „Beine“ mit deinen Übungen an. Danach planst du es mit einem Klick als Termin ein und hakst die Übungen beim Training ab. Du kannst ein Programm auch mit einer Routine verknüpfen.</p>`}</div>`;
}
