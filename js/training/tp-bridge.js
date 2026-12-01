/* =========================================================
   Trainingsplaner ↔ Zielplaner (Verbindungsstück)
   Der Trainingsplaner liegt als Vollbild-Ebene <div id="tp-app"> über dem
   Zielplaner. Hier steht alles, was beide Seiten verbindet:
     tpOpen / tpClose       Ebene öffnen und schließen
     Zurück-Taste, Esc      bleiben in der Ebene bzw. schließen sie
     tpApplyResult          fertiges Training → erledigter Sport-Termin
     tpOnProgramSaved/…     eingeplante Termine nachziehen
   Muss nach programs.js und den übrigen Trainingsplaner-Dateien geladen werden.
   ========================================================= */
let tpIgnorePop = false;

// Ebene sichtbar machen (ohne Ansicht zu wählen)
function tpShow(){
  const root = tpRoot();
  if (!root.hidden) return;
  root.hidden = false;
  document.documentElement.classList.add('tp-open');
  history.pushState({ tp:1 }, '');                 // „Zurück“ schließt die Ebene statt die App
}
function tpOpen(view, extra = {}){
  tpShow();
  tpUI.eventId = null;
  tpGo(view, extra);
}
function tpClose(){
  const root = tpRoot(); if (root.hidden) return;
  if (tpRun && !tpRun.finished) { tpStopTimers(); tpWakeOff(); tpSayStop(); tpRun = null; }
  tpSheetClose();
  root.hidden = true; root.innerHTML = '';
  document.documentElement.classList.remove('tp-open');
  Object.assign(tpUI, { view:null, eventId:null, draft:null });
  if (history.state && history.state.tp) { tpIgnorePop = true; history.back(); }
  render();
}

/* ---------- Zurück-Taste (Android) und Esc ---------- */
addEventListener('popstate', () => {
  if (tpIgnorePop) { tpIgnorePop = false; return; }
  if (!tpIsOpen()) return;
  const v = tpUI.view, stay = () => history.pushState({ tp:1 }, '');
  if (tpSheetIsOpen()) { stay(); tpSheetClose(); return; }
  if (v === 'run')  { stay(); tpActions['tp-stop'](); return; }
  if (v === 'done') { stay(); return; }
  if (v === 'edit') { stay(); tpActions['tp-draft-cancel'](); return; }
  if (v === 'settings') { stay(); tpActions['tp-settings-back'](); return; }
  tpClose();
});
// Solange die Ebene offen ist, bekommt der Zielplaner keine Tastendrücke (z. B. 1–5 für Ansichten)
addEventListener('keydown', e => {
  if (!tpIsOpen()) return;
  e.stopPropagation();
  if (e.key !== 'Escape' || tp$('.tp-ask-back')) return;
  if (tpSheetIsOpen()) return tpSheetClose();
  const v = tpUI.view;
  if (v === 'program') tpClose();
  else if (v === 'settings') tpActions['tp-settings-back']();
  else if (v === 'edit') tpActions['tp-draft-cancel']();
}, true);

/* ---------- Fertiges Training → Sport-Termin ----------
   1. Training wurde aus einem Termin gestartet → dieser Termin
   2. sonst ein noch offener Termin mit diesem Programm am selben Tag
   3. sonst ein neuer, erledigter Sport-Termin (Start = Trainingsbeginn)
   Die Notiz landet als Tagesnotiz am Termin. */
function tpApplyResult(res){
  let e = tpUI.eventId ? evById(tpUI.eventId) : null;
  if (!e) e = db.events.find(x => x.programId === res.programId && x.date === res.date && !exAllDone(x));
  const exs = res.exercises.map(x => ({ name:x.name, sets:x.sets, reps:x.reps, done:!!x.done }));
  const all = exs.every(x => x.done);
  tpClose();
  mutate(() => {
    if (e) e.exercises = exs;
    else {
      const [h, m] = res.start.split(':').map(Number), end = Math.min(23 * 60 + 59, h * 60 + m + res.durationMin);
      e = { id:uid(), title:res.programName, date:res.date, start:res.start, end:`${pad(Math.floor(end / 60))}:${pad(end % 60)}`,
            category:'sport', notes:'', programId:res.programId, exercises:exs, seriesId:null, createdAt:Date.now() };
      db.events.push(e);
    }
    if (res.note) jUpdate(e.date, 'e:' + e.id, j => { j.note = j.note ? j.note + '\n' + res.note : res.note; });
  }, all ? '💪 Training geschafft!' : 'Training gespeichert');
  if (all) confetti(.7);
}

/* Programm gespeichert: zukünftige, noch nicht begonnene Trainings übernehmen die neuen Übungen */
function tpOnProgramSaved(p, oldName){
  const tk = todayKey();
  db.events.filter(e => e.programId === p.id && e.date >= tk && !(e.exercises || []).some(x => x.done)).forEach(e => {
    e.exercises = snapExercises(p.id);
    if (oldName && e.title === oldName) e.title = p.name;
  });
}
/* Programm gelöscht: Termine und Routinen behalten ihre Übungen, nur die Verknüpfung fällt weg */
function tpOnProgramDeleted(id){
  db.events.forEach(e => { if (e.programId === id) e.programId = null; });
  db.routines.forEach(r => { if (r.programId === id) r.programId = null; });
}

/* ---------- Knöpfe in der Trainingsplaner-Ebene, die in den Zielplaner führen ---------- */
tpActions['tp-plan'] = el => { const id = el.dataset.id; tpClose(); actions['pg-plan']({ dataset:{ id } }); };
tpActions['tp-ev-details'] = () => {
  const e = evById(tpUI.eventId); tpClose(); if (!e) return;
  actions['item-open']({ dataset:{ key:'e:' + e.id, d:e.date } });
};

/* ---------- Knöpfe im Zielplaner, die den Trainingsplaner öffnen ---------- */
actions['pg-view'] = el => { if (modalOpen) closeModal(); tpOpen('program', { programId: el.dataset.id }); };
actions['pg-new']  = () => { if (modalOpen) closeModal(); tpShow(); tpActions['tp-new'](); };
actions['pg-edit'] = el => { if (modalOpen) closeModal(); tpShow(); tpActions['tp-edit'](el); };
actions['tp-voice'] = () => { if (modalOpen) closeModal(); tpOpen('settings', { backTo:null }); };
// Trainingstermin antippen → Übersicht mit Start-Knopf
actions['ev-train'] = el => {
  const e = evById(el.dataset.id); if (!e) return;
  if (modalOpen) closeModal();
  tpOpen('program', { programId: e.programId });
  tpUI.eventId = e.id; tpRender();
};

tpLoad();
