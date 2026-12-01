/* =========================================================
   Trainingsprogramme: Liste unter „Mehr“, einplanen, Übungen abhaken
   Anlegen, Bearbeiten, Ansehen und das geführte Training (Sprachansagen,
   Countdown, Figuren) macht der eingebaute Trainingsplaner (js/training/).
   Ein eingeplantes Training ist ein Termin (Kategorie Sport) mit einer
   KOPIE der Übungen als { name, sets, reps, done } – spätere Änderungen am
   Programm gelten nur für zukünftige, noch nicht begonnene Trainings.
   ========================================================= */
const programById = id => db.programs.find(p => p.id === id);
// Übungen eines Programms als Abhakliste für einen Termin (z. B. "2" × "40 s je Seite")
const snapExercises = pid => { const p = programById(pid); return p ? p.exercises.map(x => ({ ...tpExerciseToZiel(tpNormExercise(x)), done:false })) : null; };
const exAllDone = e => !!(e.exercises && e.exercises.length && e.exercises.every(x => x.done));
const fmtSets = x => [x.sets && String(x.sets) !== '1' ? esc(x.sets) + ' ×' : '', esc(x.reps || '')].join(' ').trim();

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
  if (modalOpen === 'item') renderItem();
};
actions['ex-all'] = el => {
  const e = evById(el.dataset.id), to = !exAllDone(e);
  mutate(() => e.exercises.forEach(x => x.done = to), to ? '💪 Training geschafft!' : null);
  if (modalOpen === 'event' && edraft && edraft.id === e.id) renderEventModal();
  if (modalOpen === 'item') renderItem();
};

/* ---------- Einplanen ---------- */
actions['pg-plan'] = el => {
  const base = ui.view === 'calendar' ? ui.calDate : ui.view === 'today' ? ui.day : todayKey();
  openEventModal({ date: base < todayKey() ? todayKey() : base, programId: el.dataset.id });
};
// pg-view, pg-new, pg-edit, ev-train, tp-voice → js/training/tp-bridge.js

/* ---------- Karte für „Mehr“ ---------- */
function programsCard(){
  const list = [...db.programs].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  return `<div class="card"><div class="card-title"><h2>Trainingsprogramme</h2><span class="grow"></span>
      <button class="icon-btn" data-action="tp-voice" title="Stimme & Ablauf">🔊</button>
      <button class="btn sm primary" data-action="pg-new">+ Programm</button></div>
    ${list.length ? `<div class="list">${list.map(p => { const st = programStats(p);
      return `<div class="li" style="--c:${CATS.sport.c}"><span class="ic">${esc(p.emoji || '🏋️')}</span>
        <button class="body" data-action="pg-view" data-id="${p.id}" style="text-align:left"><b>${esc(p.name)}</b>
          <small>${p.exercises.length} Übungen · ca. ${tpProgramMinutes(p)} min · ${st.count ? `${st.count}× gemacht, zuletzt ${shortDate(st.last)}` : 'noch nicht gemacht'}${st.next ? ` · nächstes Mal ${shortDate(st.next)}` : ''}</small></button>
        <button class="btn sm" data-action="pg-plan" data-id="${p.id}" title="Einplanen">📅<span class="tp-pl-txt"> Einplanen</span></button>
        <button class="icon-btn" data-action="pg-edit" data-id="${p.id}" title="Bearbeiten">✎</button></div>`; }).join('')}</div>`
    : `<p class="hint">Leg z. B. „Rücken“ oder „Beine“ mit deinen Übungen an. Danach planst du es mit einem Klick als Termin ein. Am Tag tippst du auf den Termin und startest das geführte Training mit Ansagen.</p>`}</div>`;
}
