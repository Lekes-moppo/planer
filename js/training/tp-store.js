/* =========================================================
   Trainingsplaner – Daten (im Zielplaner eingebaut)
   Die Programme liegen direkt in den Zielplaner-Daten: db.programs
   (damit laufen sie über Cloud-Sync, Einplanen usw. mit).
   Geräte-Einstellungen (Stimme, Lautstärke …) liegen nur lokal unter
   "trainingsplaner.v1.settings", weil jedes Gerät andere Stimmen hat.

   Programm:  { id, name, emoji, notes, createdAt, exercises:[Übung] }
   Übung:     { id, name, type:'time'|'reps', duration, reps, sets,
                rest, sides, hint, icon, figure }
     duration = Dauer eines Satzes in Sekunden (bei type 'time')
     reps     = Wiederholungen (bei type 'reps', Training wartet auf „Fertig“)
     rest     = Pause nach jedem Satz in Sekunden
     sides    = true → jeder Satz einmal links, einmal rechts
   Für Termine (Abhakliste) wird jede Übung mit tpExerciseToZiel() auf
   { name, sets, reps } als Text heruntergebrochen (siehe snapExercises in programs.js).
   Ein fertiges Training wird kein eigener Verlaufseintrag, sondern ein erledigter
   Sport-Termin (tpApplyResult in tp-bridge.js).
   ========================================================= */
const TP_SETTINGS_KEY = 'trainingsplaner.v1.settings';
const TP_SIDE_SWITCH = 10;          // Sekunden zum Seitenwechsel

let tpData = null;

function tpDefaultSettings(){
  return { voice:'', volume:1, rate:1, beeps:true, vibrate:true, hints:true, prepare:10 };
}
// Frühere Tipp-Texte → verbesserte Fassung (Stand 2026-12-01)
const TP_OLD_HINTS = {
  'Körper gerade. Gern auf den Knien, wenn es zu schwer wird.': 'Körper gerade, Ellbogen leicht nach hinten statt zur Seite. Gern auf den Knien.',
  'Gewicht auf den Fersen, Knie zeigen nach außen, Brust raus.': 'Ganzer Fuß am Boden, Knie in Richtung Zehen, Brust aufrecht.',
  'Großer Schritt, hinteres Knie fast bis zum Boden.': 'Großer Schritt, vorderes Knie bleibt über dem Fuß, hinteres Knie fast zum Boden.',
  'Oberschenkel waagerecht, Rücken an der Wand.': 'Rücken an der Wand, Knie über den Fersen. Oberschenkel höchstens waagerecht.',
  'Hinteres Knie am Boden, Becken nach vorn schieben, Po anspannen.': 'Hinteres Knie am Boden. Becken aufrichten, Po anspannen, dann leicht nach vorn.',
};

function tpLoad(){
  let s = null;
  try { s = JSON.parse(localStorage.getItem(TP_SETTINGS_KEY)); } catch (e) {}
  if (!s) { try { s = (JSON.parse(localStorage.getItem('trainingsplaner.v1')) || {}).settings; } catch (e) {} }   // von der Einzel-App übernehmen
  tpData = {
    get programs(){ return db.programs; },          // immer der aktuelle Stand (auch nach Cloud-Abgleich)
    set programs(v){ db.programs = v; },
    settings: Object.assign(tpDefaultSettings(), s || {}),
  };
  tpEnsurePrograms();
}
// Programme speichern = Zielplaner speichern (inkl. Cloud). Einstellungen nur auf diesem Gerät.
function tpSave(){
  try { localStorage.setItem(TP_SETTINGS_KEY, JSON.stringify(tpData.settings)); } catch (e) {}
  save();
}
function tpSaveSettings(){ try { localStorage.setItem(TP_SETTINGS_KEY, JSON.stringify(tpData.settings)); } catch (e) {} }

/* Wird bei jedem Neuzeichnen des Zielplaners aufgerufen (auch nach Cloud-Abgleich):
   - Programme im alten Zielplaner-Format (ohne „type“) werden entfernt (so gewünscht, Dez. 2026);
     Termine und Routinen behalten ihre Übungen, verlieren nur die Verknüpfung.
   - Beim ersten Mal kommen die Beispiel-Programme dazu.
   - Alte Standard-Tipps werden durch die verbesserten ersetzt.
   Gespeichert wird „still“ (ohne Zeitstempel/Upload), damit ein Gerät mit altem Stand
   nie neuere Cloud-Daten überschreibt. Hochgeladen wird mit der nächsten echten Änderung. */
function tpEnsurePrograms(){
  let changed = false;
  const old = db.programs.filter(p => !Array.isArray(p.exercises) || !p.exercises.length || p.exercises.some(e => !e.type));
  if (old.length) {
    const ids = new Set(old.map(p => p.id));
    db.programs = db.programs.filter(p => !ids.has(p.id));
    db.events.forEach(e => { if (ids.has(e.programId)) e.programId = null; });
    db.routines.forEach(r => { if (ids.has(r.programId)) r.programId = null; });
    changed = true;
  }
  if (!db.tpSamplesAdded) { db.programs.push(...tpSamplePrograms()); db.tpSamplesAdded = true; changed = true; }
  db.programs.forEach(p => p.exercises.forEach(e => { if (TP_OLD_HINTS[e.hint]) { e.hint = TP_OLD_HINTS[e.hint]; changed = true; } }));
  if (changed) save(true);
}

/* ---------- Fehlende Felder sinnvoll ergänzen ---------- */
function tpNormExercise(e){
  e = e || {};
  const type = e.type === 'reps' ? 'reps' : 'time';
  return {
    id: e.id || tpUid(),
    name: String(e.name || 'Übung').trim(),
    type,
    duration: Math.max(5, +e.duration || 30),
    reps: Math.max(1, +e.reps || 10),
    sets: Math.max(1, Math.round(+e.sets || 1)),
    rest: Math.max(0, e.rest == null ? 15 : +e.rest || 0),
    sides: !!e.sides,
    hint: String(e.hint || ''),
    icon: e.icon || '',
    figure: String(e.figure || ''),       // '' = automatisch nach Name, 'none' = nur Emoji
  };
}
function tpNormProgram(p){
  p = p || {};
  return {
    id: p.id || tpUid(),
    name: String(p.name || 'Programm').trim(),
    emoji: p.emoji || '💪',
    notes: String(p.notes || ''),
    createdAt: p.createdAt || Date.now(),
    exercises: (p.exercises || []).map(tpNormExercise),
  };
}

/* ---------- Austausch mit dem Zielplaner ----------
   Zielplaner-Format: exercises:[{ name, sets, reps }], sets/reps als Text,
   z. B. "3", "12" oder "45 s". */

// Zielplaner → Trainingsplaner
function tpExerciseFromZiel(z){
  const sets = parseInt(z.sets, 10) || 1;
  const txt = String(z.reps ?? '').trim().toLowerCase().replace(',', '.');
  const sides = /seite/.test(txt);
  let m;
  if ((m = txt.match(/(\d+(?:\.\d+)?)\s*(min|minute)/))) return tpNormExercise({ name: z.name, type:'time', duration: Math.round(m[1] * 60), sets, sides });
  if ((m = txt.match(/(\d+)\s*(s|sek|sec)/)))            return tpNormExercise({ name: z.name, type:'time', duration: +m[1], sets, sides });
  if ((m = txt.match(/(\d+):(\d\d)/)))                   return tpNormExercise({ name: z.name, type:'time', duration: m[1] * 60 + +m[2], sets, sides });
  return tpNormExercise({ name: z.name, type:'reps', reps: parseInt(txt, 10) || 10, sets, sides });
}
function tpProgramFromZiel(zp){
  return tpNormProgram({ id: zp.id, name: zp.name, emoji: zp.emoji, notes: zp.notes, createdAt: zp.createdAt,
    exercises: (zp.exercises || []).map(tpExerciseFromZiel) });
}
// Trainingsplaner → Zielplaner
function tpExerciseToZiel(e){
  const amount = e.type === 'time' ? tpFmtDur(e.duration) : String(e.reps);
  return { name: e.name, sets: String(e.sets), reps: e.sides ? `${amount} je Seite` : amount };
}
function tpProgramToZiel(p){
  return { id: p.id, name: p.name, emoji: p.emoji, notes: p.notes, createdAt: p.createdAt, exercises: p.exercises.map(tpExerciseToZiel) };
}

/* ---------- Kennzahlen ---------- */
// Geschätzte Dauer in Sekunden (Wiederholungen: 3 s pro Wiederholung)
function tpProgramSeconds(p){
  let t = tpData ? tpData.settings.prepare : 10;
  p.exercises.forEach((e, i) => {
    const one = e.type === 'time' ? e.duration : e.reps * 3;
    const perSet = e.sides ? one * 2 + TP_SIDE_SWITCH : one;
    t += perSet * e.sets;
    const rests = i === p.exercises.length - 1 ? e.sets - 1 : e.sets;
    t += rests * e.rest;
  });
  return t;
}
const tpProgramMinutes = p => Math.max(1, Math.round(tpProgramSeconds(p) / 60));
// Kurzbeschreibung einer Übung, z. B. "2 × 40 s", "30 s je Seite", "3 × 12 Wdh."
function tpExerciseLabel(e){
  const one = e.type === 'time' ? tpFmtDur(e.duration) : `${e.reps} Wdh.`;
  return `${e.sets > 1 ? e.sets + ' × ' : ''}${one}${e.sides ? ' je Seite' : ''}`;
}

/* ---------- Beispiel-Programme ---------- */
function tpSamplePrograms(){
  const x = (name, icon, duration, hint, o = {}) => ({ name, icon, type:'time', duration, hint, ...o });
  let now = Date.now();
  return [
    { id:'tp-sample-rumpf', name:'Rumpf 10 Minuten', emoji:'🔥', createdAt: now++,
      notes:'Kurzes Bauch- und Rückentraining ohne Geräte.',
      exercises:[
        x('Unterarmstütz', '🧱', 45, 'Körper wie ein Brett, Bauch fest, Po nicht nach oben.', { rest:15 }),
        x('Seitstütz', '📐', 30, 'Hüfte hoch, Schulter über dem Ellbogen.', { sides:true, rest:15 }),
        x('Brücke', '🌉', 45, 'Fersen in den Boden, Hüfte hoch, Po anspannen.', { rest:15 }),
        x('Dead Bug', '🐞', 40, 'Rücken bleibt am Boden, Arm und Bein gegengleich langsam strecken.', { rest:15 }),
        x('Vierfüßlerstand diagonal', '🐕', 30, 'Arm und gegenüberliegendes Bein strecken, Rücken gerade.', { sides:true, rest:15 }),
        x('Hollow Hold', '🍌', 30, 'Lendenwirbel an den Boden drücken, Arme und Beine lang.', { rest:15 }),
        x('Bergsteiger', '⛰️', 30, 'Knie zügig im Wechsel zur Brust, Hüfte bleibt unten.', { rest:0 }),
      ] },
    { id:'tp-sample-mobility', name:'Mobility am Morgen', emoji:'🧘', createdAt: now++,
      notes:'Sanft wach werden: Wirbelsäule, Hüfte und Schultern lockern.',
      exercises:[
        x('Katze-Kuh', '🐈', 45, 'Mit dem Atem: ausatmen rund, einatmen ins Hohlkreuz.', { rest:10 }),
        x('Weltbeste Dehnung', '🌍', 40, 'Großer Ausfallschritt, Ellbogen zum Fuß, dann Arm zur Decke drehen.', { sides:true, rest:10 }),
        x('Hüftbeuger-Dehnung', '🦵', 40, 'Hinteres Knie am Boden. Becken aufrichten, Po anspannen, dann leicht nach vorn.', { sides:true, rest:10 }),
        x('Brustwirbel-Rotation', '🔄', 30, 'Im Vierfüßlerstand Hand an den Hinterkopf, Ellbogen nach oben aufdrehen.', { sides:true, rest:10 }),
        x('Kindhaltung', '🙇', 45, 'Po zu den Fersen, Arme lang nach vorn, ruhig atmen.', { rest:10 }),
        x('Armkreisen', '🌀', 30, 'Große, langsame Kreise, die Richtung zwischendurch wechseln.', { rest:0 }),
      ] },
    { id:'tp-sample-ganzkoerper', name:'Ganzkörper kurz & knackig', emoji:'💪', createdAt: now++,
      notes:'Zwei Durchgänge pro Übung. Tempo so wählen, dass die Technik sauber bleibt.',
      exercises:[
        x('Kniebeugen', '🏋️', 40, 'Ganzer Fuß am Boden, Knie in Richtung Zehen, Brust aufrecht.', { sets:2, rest:20 }),
        x('Liegestütze', '🙌', 30, 'Körper gerade, Ellbogen leicht nach hinten statt zur Seite. Gern auf den Knien.', { sets:2, rest:20 }),
        x('Ausfallschritte im Wechsel', '🚶', 40, 'Großer Schritt, vorderes Knie bleibt über dem Fuß, hinteres Knie fast zum Boden.', { sets:2, rest:20 }),
        x('Superman', '🦸', 30, 'Bauchlage, Arme und Beine leicht abheben, Blick zum Boden.', { sets:2, rest:20 }),
        x('Wandsitzen', '🪑', 45, 'Rücken an der Wand, Knie über den Fersen. Oberschenkel höchstens waagerecht.', { sets:1, rest:15 }),
        x('Unterarmstütz', '🧱', 40, 'Bauch fest, gleichmäßig weiteratmen.', { sets:1, rest:0 }),
      ] },
  ].map(tpNormProgram);
}
