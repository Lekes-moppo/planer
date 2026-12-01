/* =========================================================
   Datenhaltung
   db = {
     version: 2,
     routines: [ Routine ],
     log: { "JJJJ-MM-TT": { routineId: Wert } },   // 1 = erledigt, Zahl = Menge
     pauses: [ "JJJJ-MM-TT" ],                      // Pausentage zählen nicht
     events: [ { id, title, date, start, end, category, notes, seriesId, createdAt } ],   // Termine ("" start = ganztägig)
     tasks:  [ { id, title, date, time, category, notes, done, doneAt, createdAt } ],     // einmalige Aufgaben
     sprints:[ { id, name, emoji, color, start, end, notes, review, goals:[Ziel], createdAt } ],
     years:[ { id:'Y2026', year:'2026', name, emoji, color, start, end, goals:[Ziel] } ]   (Jahresziele, gleiche Ziel-Struktur; Ziel.parentId = Unterziel)
     programs:[ { id, name, emoji, notes, exercises:[{ name, sets, reps }], createdAt } ],  // Trainingsprogramme
     savedAt
   }
   Ziel  = { id, title, type:'check'|'number'|'time'|'routine'|'manual'|'steps', start, current, target, unit, done,
             deadline, time, manual (0–100), steps:[{ text, done }] }
   Aufgabe: + weight (1–3), kind ('day' | 'deadline': steht bis zur Deadline optional auf dem Plan), from, goalId
   Termine können zusätzlich programId + exercises:[{ name, sets, reps, done }] haben (eingeplantes Training) und goalId.
   Routinen können sprintId (läuft nur im Sprint), programId (zeigt die Übungen) und goalIds (zahlt auf Sprint-Ziele ein) haben.
   journal: { "JJJJ-MM-TT": { "r:<id>"|"t:<id>"|"e:<id>": { note, bonus } } }   // Tagesnotiz & Bonus je Eintrag
   Routine = { id, name, emoji, color, time, unit, start, end, createdAt,
               versions: [ { from, kind, days, every, anchor, perWeek, weight, amount } ] }
   kind: 'days' (feste Wochentage) | 'interval' (alle X Tage) | 'weekly' (X-mal pro Woche)
   Änderungen am Rhythmus erzeugen eine neue Version ab heute – vergangene Wochen bleiben so,
   wie sie damals geplant waren.
   ========================================================= */
const KEY = 'zielplaner.v2', UIKEY = 'zielplaner.v2.ui';

function emptyDb(){ return { version:2, routines:[], log:{}, journal:{}, pauses:[], events:[], tasks:[], sprints:[], years:[], programs:[], inbox:[], reviews:{}, savedAt:0 }; }
function ensureDb(d){
  if (!d || d.version !== 2) d = emptyDb();
  for (const k of ['routines', 'pauses', 'events', 'tasks', 'sprints', 'years', 'programs', 'inbox']) if (!Array.isArray(d[k])) d[k] = [];
  for (const k of ['log', 'journal', 'reviews']) if (!d[k] || typeof d[k] !== 'object') d[k] = {};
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

let ui = Object.assign({ view:'today', theme:'light', progMode:'week', calView:'month', lastCat:'sonstiges' },
  (() => { try { return JSON.parse(localStorage.getItem(UIKEY)) || {}; } catch(e){ return {}; } })());
ui.day = todayKey();       // angezeigter Tag in „Heute“
ui.progRef = todayKey();   // Bezugsdatum in „Fortschritt“
ui.calDate = todayKey();   // angezeigtes Datum im Kalender
ui.editAmt = null;         // Routine, deren Menge gerade eingegeben wird
function saveUI(){ localStorage.setItem(UIKEY, JSON.stringify({ view:ui.view, theme:ui.theme, progMode:ui.progMode, histMode:ui.histMode, calView:ui.calView, lastCat:ui.lastCat, year:ui.year })); }
