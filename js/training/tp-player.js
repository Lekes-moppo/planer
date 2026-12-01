/* =========================================================
   Trainingsplaner – Training abspielen
   Aus einem Programm wird eine Liste von Schritten gebaut:
     prep   – Vorbereitung vor der ersten Übung
     work   – eine Übung (ein Satz, ggf. eine Seite)
     switch – Seitenwechsel
     rest   – Pause
   Die Zeit läuft über feste Endzeitpunkte (Date.now), damit sie auch
   stimmt, wenn das Handy kurz hängt.
   ========================================================= */
let tpRun = null;
let tpTickT = null, tpRaf = null;

function tpBuildSteps(p){
  const steps = [{ kind:'prep', dur: tpData.settings.prepare }];
  p.exercises.forEach((e, ei) => {
    for (let s = 1; s <= e.sets; s++) {
      (e.sides ? ['links', 'rechts'] : [null]).forEach((side, si) => {
        if (si === 1) steps.push({ kind:'switch', dur: TP_SIDE_SWITCH, ex:e, ei });
        steps.push({ kind:'work', ex:e, ei, set:s, side, dur: e.type === 'time' ? e.duration : null });
      });
      const last = ei === p.exercises.length - 1 && s === e.sets;
      if (!last && e.rest > 0) steps.push({ kind:'rest', dur: e.rest, ex:e, ei });
    }
  });
  // Jeder Schritt kennt die nächste Übung (für „Als Nächstes“ und Ansagen)
  let next = null;
  for (let i = steps.length - 1; i >= 0; i--) { steps[i].next = next; if (steps[i].kind === 'work') next = steps[i]; }
  return steps;
}

/* ---------- Start / Ende ---------- */
tpActions['tp-start'] = el => {
  const p = tpProgram(el.dataset.id); if (!p || !p.exercises.length) return;
  tpAudioUnlock();                                   // im Tipp: Sprache und Töne freischalten
  const steps = tpBuildSteps(p);
  tpRun = { prog:p, steps, i:0, endAt:0, left:0, paused:false, finished:false,
    startedAt: Date.now(), endedAt:null, pausedAt:null, pausedMs:0,
    workDone: steps.map(() => false), lastSec:null, said10:false, saidHalf:false };
  tpWakeOn();
  tpUI.view = 'run'; tpRender();
  tpEnter(0);
  tpTickT = setInterval(tpTick, 200);
};

function tpStopTimers(){ clearInterval(tpTickT); tpTickT = null; cancelAnimationFrame(tpRaf); tpRaf = null; }

function tpFinish(complete){
  const r = tpRun; if (!r) return;
  tpStopTimers();
  if (r.paused) { r.pausedMs += Date.now() - r.pausedAt; r.paused = false; }
  r.finished = true; r.complete = complete; r.endedAt = Date.now();
  tpWakeOff();
  if (complete) { tpBeep(true); tpVibrate([120, 80, 120, 80, 350]);tpSay(`Geschafft! ${r.prog.name} ist beendet. Gut gemacht.`, true); }
  else tpSayStop();
  r.result = tpFinishResult();
  tpGo('done');
}

tpActions['tp-stop'] = async () => {
  const r = tpRun; if (!r) return;
  const wasPaused = r.paused; if (!wasPaused) tpPause();
  const anyDone = r.workDone.some(Boolean);
  const ok = await tpAsk('Training beenden?', anyDone ? 'Du kannst das Training bis hierhin speichern.' : 'Bisher ist noch keine Übung geschafft.', 'Beenden', true, 'Weitermachen');
  if (!ok) { if (!wasPaused) tpResume(); return; }
  if (anyDone) tpFinish(false);
  else { tpStopTimers(); tpWakeOff(); tpSayStop(); tpRun = null; tpGo('program'); }
};

/* ---------- Schritte ---------- */
function tpEnter(i, silent = false){
  const r = tpRun; r.i = i;
  const st = r.steps[i];
  r.left = st.dur == null ? null : st.dur * 1000;
  r.endAt = st.dur == null ? null : Date.now() + r.left;
  r.lastSec = st.dur; r.said10 = false; r.saidHalf = false; r.saidHint = false; r.stepStart = Date.now();
  if (r.paused) { r.paused = false; r.pausedMs += Date.now() - r.pausedAt; }
  if (!silent) tpAnnounce(st, i);
  else r.announced = null;
  if (tpUI.view === 'run') tpRender();
}

/* Ansagen:
   Vorbereitung / Pause → kurz die nächste Übung („Als Nächstes: Brücke, 45 Sekunden.“)
   Start der Übung      → „Los geht's!“ (wurde die Übung nicht vorher angesagt, z. B. nach
                           Überspringen oder ohne Pause, mit Namen)
   Während der Übung    → nach 2 s der Tipp (nur im ersten Satz bzw. auf der ersten Seite),
                           „Halbzeit“ ab 60 s, „Noch 10 Sekunden“ ab 25 s Dauer */
const tpAmountTxt = w => w.dur != null ? tpSayDur(w.dur) : `${w.ex.reps} Wiederholungen`;
function tpNextTxt(w){
  const e = w.ex;
  const side = w.side === 'links' ? ', linke Seite' : w.side === 'rechts' ? ', rechte Seite' : '';
  const set = e.sets > 1 ? `, Satz ${w.set} von ${e.sets}` : '';
  return `${e.name}${side}${set}, ${tpAmountTxt(w)}`;
}
function tpAnnounce(st, i){
  const r = tpRun, n = st.next, nextIdx = r.steps.indexOf(n);
  if (st.kind === 'prep') {
    tpSay(`${r.prog.name}. Erste Übung: ${tpNextTxt(n)}.`, true);
    r.announced = nextIdx;
  } else if (st.kind === 'rest') {
    tpSay(n.ex === st.ex ? `Gleich Satz ${n.set} von ${n.ex.sets}.` : `Als Nächstes: ${tpNextTxt(n)}.`, true);
    r.announced = nextIdx;
  } else if (st.kind === 'switch') {
    tpSay('Seite wechseln.', true);
    r.announced = nextIdx;
  } else if (st.kind === 'work') {
    tpSay(r.announced === i ? 'Los geht\'s!' : `${tpNextTxt(st)} – los!`, true);
    r.announced = null;
  }
  tpVibrate(st.kind === 'work' ? 260 : st.kind === 'prep' ? 0 : 90);
}
// Tipp zur Ausführung nur beim ersten Mal (erster Satz, erste Seite)
const tpHintDue = st => st.kind === 'work' && tpData.settings.hints && st.ex.hint && st.set === 1 && st.side !== 'rechts';

// Wird ein Schritt fertig (Zeit abgelaufen oder „Fertig“ getippt)
function tpStepDone(){
  const r = tpRun, st = r.steps[r.i];
  if (st.kind === 'work') r.workDone[r.i] = true;
  if (r.i >= r.steps.length - 1) return tpFinish(true);
  tpBeep(true);
  tpEnter(r.i + 1);
}

function tpTick(){
  const r = tpRun; if (!r || r.finished || r.paused) return;
  const st = r.steps[r.i];
  // 2 Sekunden nach dem Start der Übung den Tipp vorlesen
  const elapsed = st.dur == null ? Date.now() - r.stepStart : st.dur * 1000 - (r.endAt - Date.now());
  if (!r.saidHint && elapsed >= 2000 && tpHintDue(st)) { r.saidHint = true; tpSay(st.ex.hint); }
  if (st.dur == null) return;
  const ms = r.endAt - Date.now();
  if (ms <= 0) return tpStepDone();
  const sec = Math.ceil(ms / 1000);
  if (sec !== r.lastSec) {
    r.lastSec = sec;
    if (sec <= 3) tpBeep();
    if (st.kind === 'work' && st.dur >= 60 && !r.saidHalf && sec === Math.ceil(st.dur / 2)) { r.saidHalf = true; tpSay('Halbzeit.'); }
    if (st.kind === 'work' && st.dur >= 25 && !r.said10 && sec === 10) { r.said10 = true; tpSay('Noch 10 Sekunden.'); }
  }
  tpPaint();
}

/* ---------- Bedienung ---------- */
function tpPause(){
  const r = tpRun; if (!r || r.paused || r.finished) return;
  r.paused = true; r.pausedAt = Date.now();
  if (r.endAt != null) r.left = Math.max(0, r.endAt - Date.now());
  tpSayStop();
  tpRender();
}
function tpResume(){
  const r = tpRun; if (!r || !r.paused) return;
  r.paused = false; r.pausedMs += Date.now() - r.pausedAt;
  if (r.left != null) r.endAt = Date.now() + r.left;
  tpRender();
}
tpActions['tp-pause'] = () => tpRun?.paused ? tpResume() : tpPause();
tpActions['tp-skip'] = () => {
  const r = tpRun; if (!r) return;
  if (r.i >= r.steps.length - 1) return tpActions['tp-stop']();
  tpEnter(r.i + 1);
};
tpActions['tp-back'] = () => {
  const r = tpRun; if (!r) return;
  // Läuft die Übung schon > 3 s: von vorn. Sonst: zur vorherigen Übung.
  let j = r.i;
  if (r.steps[r.i].kind !== 'work' || Date.now() - r.stepStart < 3000) {
    j = r.i - 1;
    while (j > 0 && r.steps[j].kind !== 'work') j--;
    if (j < 0) j = 0;
  }
  tpEnter(j);
};
tpActions['tp-done-rep'] = () => { if (tpRun && !tpRun.paused) tpStepDone(); };

/* ---------- Anzeige ---------- */
const TP_RING = 128;                                 // Radius des Countdown-Rings (viewBox 300)
const TP_RING_C = 2 * Math.PI * TP_RING;
const TP_PHASE = {
  prep:   ['Gleich geht’s los', 'tp-ph-prep'],
  work:   ['Los!', 'tp-ph-work'],
  switch: ['Seite wechseln', 'tp-ph-switch'],
  rest:   ['Pause', 'tp-ph-rest'],
};

// Gesamtfortschritt: geplante Sekunden der erledigten Schritte
function tpRunProgress(){
  const r = tpRun, w = st => st.dur ?? st.ex.reps * 3;
  const total = r.steps.reduce((a, st) => a + w(st), 0);
  let done = 0; for (let k = 0; k < r.i; k++) done += w(r.steps[k]);
  const st = r.steps[r.i];
  if (st.dur != null) done += st.dur - tpLeftMs() / 1000;
  return Math.min(1, done / total);
}
const tpLeftMs = () => { const r = tpRun; return r.paused || r.endAt == null ? (r.left ?? 0) : Math.max(0, r.endAt - Date.now()); };

tpViews.run = () => {
  const r = tpRun; if (!r) { tpUI.view = 'home'; return tpViews.home(); }
  const st = r.steps[r.i], [label, cls] = TP_PHASE[st.kind];
  const show = st.kind === 'work' ? st : st.next;   // Übung, um die es gerade geht
  const ex = show?.ex;
  const exCount = r.prog.exercises.length, exNo = show ? show.ei + 1 : exCount;
  let sub = [];
  if (show && ex.sets > 1) sub.push(`Satz ${show.set} von ${ex.sets}`);
  if (show?.side) sub.push(show.side === 'links' ? 'linke Seite' : 'rechte Seite');
  if (st.kind === 'switch') sub = ['Jetzt die rechte Seite'];
  const isReps = st.kind === 'work' && st.dur == null;
  const nextW = st.kind === 'work' ? st.next : (st.next?.next ?? null);
  const nextTxt = st.kind === 'work'
    ? (nextW ? (nextW.ex === st.ex ? (nextW.side && nextW.set === st.set ? 'Seitenwechsel' : `Satz ${nextW.set} von ${ex.sets}`) : `${nextW.ex.name} · ${tpExerciseLabel(nextW.ex)}`) : 'Geschafft – das war die letzte Übung')
    : null;
  const segs = r.prog.exercises.map((e, i) => `<i class="${i < exNo - 1 ? 'done' : i === exNo - 1 ? 'cur' : ''}"></i>`).join('');
  return `
  <div class="tp-run ${cls} ${r.paused ? 'tp-paused' : ''}">
    <header class="tp-run-top">
      <button class="tp-icon-btn" data-action="tp-stop" aria-label="Training beenden">${TP_ICON.close}</button>
      <div class="tp-run-title"><b>${tpEsc(r.prog.name)}</b><small>Übung ${exNo} von ${exCount}</small></div>
      <span class="tp-run-clock" id="tp-total">${tpFmtClock((Date.now() - r.startedAt - r.pausedMs - (r.paused ? Date.now() - r.pausedAt : 0)) / 1000)}</span>
    </header>
    <div class="tp-segs">${segs}</div>
    <div class="tp-run-body">
      <div class="tp-phase">${r.paused ? 'Angehalten' : label}</div>
      <h1 class="tp-run-name">${ex ? tpEsc(ex.name) : ''}</h1>
      <div class="tp-run-sub">${sub.join(' · ') || '&nbsp;'}</div>
      <div class="tp-ring" ${isReps ? 'data-action="tp-done-rep"' : ''}>
        <svg viewBox="0 0 300 300" aria-hidden="true">
          <circle class="tp-ring-track" cx="150" cy="150" r="${TP_RING}"/>
          <circle class="tp-ring-fg" id="tp-ring-fg" cx="150" cy="150" r="${TP_RING}" stroke-dasharray="${TP_RING_C}" stroke-dashoffset="0" transform="rotate(-90 150 150)"/>
        </svg>
        <div class="tp-ring-center">
          <div class="tp-ring-fig">${ex ? tpExVisual(ex, r.prog.emoji, show.side === 'rechts') : ''}</div>
          ${isReps ? `<b class="tp-ring-num">${ex.reps}</b><small>Wiederholungen</small>` : `<b class="tp-ring-num" id="tp-num">${Math.ceil(tpLeftMs() / 1000)}</b><small>Sekunden</small>`}
        </div>
      </div>
      ${ex?.hint ?`<p class="tp-run-hint">${tpEsc(ex.hint)}</p>` : ''}
      ${nextTxt ? `<p class="tp-run-next"><span>Als Nächstes</span>${tpEsc(nextTxt)}</p>` : ''}
    </div>
    <div class="tp-ctrl">
      <button class="tp-ctrl-btn" data-action="tp-back" aria-label="Zurück">${TP_ICON.prev}</button>
      ${isReps && !r.paused
        ? `<button class="tp-ctrl-main tp-ctrl-done" data-action="tp-done-rep" aria-label="Fertig">${TP_ICON.check}</button>`
        : `<button class="tp-ctrl-main" data-action="tp-pause" aria-label="${r.paused ? 'Weiter' : 'Anhalten'}">${r.paused ? TP_ICON.play : TP_ICON.pause}</button>`}
      <button class="tp-ctrl-btn" data-action="tp-skip" aria-label="Überspringen">${TP_ICON.next}</button>
    </div>
    <div class="tp-progress"><i id="tp-prog" style="width:${tpRunProgress() * 100}%"></i></div>
  </div>`;
};
tpViews.run.after = () => {
  if (tpRun?.paused) tp$$('.tp-run svg.tp-fig').forEach(s => s.pauseAnimations?.());   // Figur steht still
  tpPaint(true);
};

// Ring, Zahl und Uhr flüssig aktualisieren, ohne die ganze Ansicht neu zu bauen
function tpPaint(loop = false){
  const r = tpRun; if (!r || tpUI.view !== 'run') return;
  const st = r.steps[r.i], fg = tp$('#tp-ring-fg');
  if (fg) {
    const frac = st.dur == null ? 1 : tpLeftMs() / (st.dur * 1000);
    fg.style.strokeDashoffset = TP_RING_C * (1 - frac);
  }
  const num = tp$('#tp-num'); if (num) { const s = Math.ceil(tpLeftMs() / 1000); if (num.textContent !== String(s)) { num.textContent = s; if (s <= 3 && !r.paused) { num.classList.remove('tp-pop'); void num.offsetWidth; num.classList.add('tp-pop'); } } }
  const tot = tp$('#tp-total'); if (tot) tot.textContent = tpFmtClock((Date.now() - r.startedAt - r.pausedMs - (r.paused ? Date.now() - r.pausedAt : 0)) / 1000);
  const pr = tp$('#tp-prog'); if (pr) pr.style.width = tpRunProgress() * 100 + '%';
  if (loop) { cancelAnimationFrame(tpRaf); const f = () => { tpPaint(); if (tpRun && !tpRun.finished && tpUI.view === 'run') tpRaf = requestAnimationFrame(f); }; tpRaf = requestAnimationFrame(f); }
}

/* ---------- Ergebnis ----------
   tpFinishResult() erzeugt das Objekt für den Zielplaner:
   { programId, programName, date:'JJJJ-MM-TT', start:'HH:MM', durationMin,
     exercises:[{ name, sets, reps, done }], note:'' }
   Eine Übung gilt als erledigt, wenn alle ihre Sätze (und Seiten) geschafft sind. */
function tpFinishResult(){
  const r = tpRun, start = new Date(r.startedAt);
  const ms = (r.endedAt || Date.now()) - r.startedAt - r.pausedMs;
  return {
    programId: r.prog.id, programName: r.prog.name,
    date: tpDateKey(start), start: tpClock(start),
    durationMin: Math.max(1, Math.round(ms / 60000)),
    exercises: r.prog.exercises.map((e, ei) => {
      const idx = r.steps.map((st, k) => st.kind === 'work' && st.ei === ei ? k : -1).filter(k => k >= 0);
      return { ...tpExerciseToZiel(e), done: idx.length > 0 && idx.every(k => r.workDone[k]) };
    }),
    note: '',
  };
}

tpViews.done = () => {
  const r = tpRun; if (!r || !r.result) { tpUI.view = 'home'; return tpViews.home(); }
  const res = r.result, n = res.exercises.filter(e => e.done).length;
  const rows = res.exercises.map((e, i) => `
    <label class="tp-check tp-res-ex"><input type="checkbox" name="ex${i}" ${e.done ? 'checked' : ''}>
      <span><b>${tpEsc(e.name)}</b><small>${tpEsc(e.sets !== '1' ? e.sets + ' × ' : '')}${tpEsc(e.reps)}</small></span></label>`).join('');
  return `
  <main class="tp-main tp-done">
    <div class="tp-done-head">
      <div class="tp-done-badge">${r.complete ? '🎉' : '👍'}</div>
      <h1 class="tp-h1">${r.complete ? 'Geschafft!' : 'Gut gemacht!'}</h1>
      <p class="tp-sub">${tpEsc(r.prog.name)}</p>
    </div>
    <div class="tp-done-stats">
      <div><b>${res.durationMin}</b><small>Minuten</small></div>
      <div><b>${n}/${res.exercises.length}</b><small>Übungen</small></div>
      <div><b>${res.start}</b><small>Uhr</small></div>
    </div>
    <form data-form="tp-save" class="tp-card">
      <h2 class="tp-card-title">Erledigte Übungen</h2>
      ${rows}
      <label class="tp-field"><span>Notiz (freiwillig)</span>
        <textarea name="note" rows="2" placeholder="Wie lief's? z. B. Seitstütz rechts schwerer"></textarea></label>
      <div class="tp-done-btns">
        <button type="button" class="tp-btn tp-ghost" data-action="tp-discard">Verwerfen</button>
        <button type="submit" class="tp-btn tp-primary">Im Kalender speichern</button>
      </div>
    </form>
  </main>`;
};
tpForms['tp-save'] = f => {
  const r = tpRun, res = r.result;
  res.exercises.forEach((e, i) => { e.done = f.elements['ex' + i].checked; });
  res.note = f.elements.note.value.trim();
  tpRun = null;
  tpApplyResult(res);                      // Sport-Termin im Zielplaner erledigt (tp-bridge.js)
};
tpActions['tp-discard'] = async () => {
  if (!await tpAsk('Training verwerfen?', 'Es wird nicht im Kalender eingetragen.', 'Verwerfen', true)) return;
  tpRun = null; tpGo('home');
};
