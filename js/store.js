/* =========================================================
   Datenhaltung
   db = {
     version: 2,
     routines: [ Routine ],
     log: { "JJJJ-MM-TT": { routineId: Wert } },   // 1 = erledigt, Zahl = Menge
     pauses: [ "JJJJ-MM-TT" ],                      // Pausetage zählen nicht
     events: [ { id, title, date, start, end, category, notes, seriesId, createdAt } ],   // Termine ("" start = ganztägig)
     tasks:  [ { id, title, date, time, category, notes, done, doneAt, createdAt } ],     // einmalige Aufgaben
     sprints:[ { id, name, emoji, color, start, end, notes, review, goals:[Ziel], createdAt } ],
     programs:[ { id, name, emoji, notes, exercises:[{ name, sets, reps }], createdAt } ],  // Trainingsprogramme
     savedAt
   }
   Ziel  = { id, title, type:'check'|'number'|'time', start, current, target, unit, done }
   Termine können zusätzlich programId + exercises:[{ name, sets, reps, done }] haben (eingeplantes Training).
   Routinen können sprintId (läuft nur im Sprint) und programId (zeigt die Übungen) haben.
   Routine = { id, name, emoji, color, time, unit, start, end, createdAt,
               versions: [ { from, kind, days, every, anchor, perWeek, weight, amount } ] }
   kind: 'days' (feste Wochentage) | 'interval' (alle X Tage) | 'weekly' (X-mal pro Woche)
   Änderungen am Rhythmus erzeugen eine neue Version ab heute – vergangene Wochen bleiben so,
   wie sie damals geplant waren.
   ========================================================= */
const KEY = 'zielplaner.v2', UIKEY = 'zielplaner.v2.ui';

function emptyDb(){ return { version:2, routines:[], log:{}, pauses:[], events:[], tasks:[], sprints:[], programs:[], savedAt:0 }; }
function ensureDb(d){
  if (!d || d.version !== 2) d = emptyDb();
  for (const k of ['routines', 'pauses', 'events', 'tasks', 'sprints', 'programs']) if (!Array.isArray(d[k])) d[k] = [];
  if (!d.log || typeof d.log !== 'object') d.log = {};
  return d;
}
function loadDb(){ try { return ensureDb(JSON.parse(localStorage.getItem(KEY))); } catch(e){ return emptyDb(); } }
let db = loadDb();

// silent = keine echte Nutzeränderung (kein Upload, kein neuer Zeitstempel)
function save(silent){
  if (!silent) db.savedAt = Date.now();
  localStorage.setItem(KEY, JSON.stringify(db));
  if (!silent && typeof markDirty === 'function') markDirty();
}

let ui = Object.assign({ view:'today', theme:'light', progMode:'week', calView:'day', lastCat:'sonstiges' },
  (() => { try { return JSON.parse(localStorage.getItem(UIKEY)) || {}; } catch(e){ return {}; } })());
ui.day = todayKey();       // angezeigter Tag in „Heute“
ui.progRef = todayKey();   // Bezugsdatum in „Fortschritt“
ui.calDate = todayKey();   // angezeigtes Datum im Kalender
ui.editAmt = null;         // Routine, deren Menge gerade eingegeben wird
function saveUI(){ localStorage.setItem(UIKEY, JSON.stringify({ view:ui.view, theme:ui.theme, progMode:ui.progMode, histMode:ui.histMode, calView:ui.calView, lastCat:ui.lastCat })); }
