/* =========================================================
   GESAMT-SCORE (Tagesringe)
   Tag:    alles, was an dem Tag abzuhaken ist und „zum Tag zählt“ –
           fest geplante Routinen (mit Gewicht, Mengen anteilig), Aufgaben
           (Standard: ja), Termine (Standard: nein, Trainings: ja; Trainings
           anteilig nach Übungen).
   Zeitraum (Woche/Monat/Jahr/…): Durchschnitt der Tagesringe, jeder Tag
           zählt gleich. Tage ohne Einträge und Pausentage zählen nicht.
           Kommende Tage zählen mit 0 → der Ring füllt sich über die Zeit.
           „X-mal pro Woche“-Routinen zählen pro Woche wie ein zusätzlicher
           Tag (× Gewicht): 3 von 3 = 100 %, 1 von 3 = 33 %. Liegt die Woche
           nur teilweise im Zeitraum, zählt sie anteilig.
   Soll:   wo du stündest, wenn alle Tage bis gestern 100 % gehabt hätten.

   Darunter: der reine ROUTINEN-Score (Wochen-basiert) – wird für
   Sprints (nur Sprint-Routinen) und die Routinen-Auswertung genutzt.
   ========================================================= */
function dayProgress(k){
  const ck = 'dp' + k;
  if (scoreCache.has(ck)) return scoreCache.get(ck);
  // parts  = gewichtet (für die Prozent), count = reine Anzahl (für „x von y“; erledigt = komplett geschafft)
  const parts = { rt:[0, 0], task:[0, 0], train:[0, 0] }, count = { rt:[0, 0], task:[0, 0], train:[0, 0] }, pause = isPause(k);
  const add = (key, credit, w) => { parts[key][0] += w * credit; parts[key][1] += w; count[key][0] += credit >= .999 ? 1 : 0; count[key][1]++; };
  if (!pause) for (const r of db.routines) if (plannedOn(r, k)) add('rt', creditOn(r, k), versionAt(r, k).weight || 1);
  // „bis Deadline“-Aufgaben zählen nicht pro Tag, sondern in der Woche der Deadline (siehe deadlineEntries)
  for (const t of tasksOn(k)) if (taskCounts(t) && t.kind !== 'deadline') add('task', t.done ? 1 : 0, t.weight || 1);
  for (const e of eventsOn(k)) if (eventCounts(e)) {
    if (e.exercises && e.exercises.length) add('train', e.exercises.filter(x => x.done).length / e.exercises.length, 1);
    else add('task', e.done ? 1 : 0, 1);
  }
  const done = parts.rt[0] + parts.task[0] + parts.train[0], total = parts.rt[1] + parts.task[1] + parts.train[1];
  const res = { parts, count, done, total, pause, p: total ? done / total : null,
    nDone: count.rt[0] + count.task[0] + count.train[0], nTotal: count.rt[1] + count.task[1] + count.train[1] };
  scoreCache.set(ck, res);
  return res;
}
function periodDays(startK, endK){
  const ck = 'pd' + startK + endK;
  if (scoreCache.has(ck)) return scoreCache.get(ck);
  const tk = todayKey(), days = [];
  let n = 0, sum = 0, past = 0, pastSum = 0, rest = 0;
  for (let k = startK, g = 0; k <= endK && g < 800; k = addDaysKey(k, 1), g++) {
    const d = dayProgress(k), counted = !d.pause && d.total > 0;
    days.push({ k, ...d, counted });
    if (!counted) continue;
    n++; sum += d.p;
    if (k < tk) { past++; pastSum += d.p; } else rest++;
  }
  // „X-mal pro Woche“: pro Woche wie ein zusätzlicher Tag (anteilig, falls die Woche nur teilweise im Zeitraum liegt)
  const flex = [];
  let fw = 0, fsum = 0, fexp = 0, fpos = 0;
  for (let wk = wKey(parseD(startK)), g = 0; g < 120; g++) {
    for (const f of flexEntries(wk)) {
      const inside = f.days.filter(k => k >= startK && k <= endK).length;
      if (!inside) continue;
      const w = f.w * inside / 7;
      flex.push({ ...f, weight:w });
      fw += w; fsum += w * f.f; fexp += w * f.exp; fpos += w * f.pos;
    }
    // „bis Deadline“-Aufgaben: zählen wie ein Wochenziel in der Woche ihrer Deadline
    for (const f of deadlineEntries(wk)) {
      if (f.t.date < startK || f.t.date > endK) continue;
      flex.push({ ...f, weight:f.w });
      fw += f.w; fsum += f.w * f.f; fexp += f.w * f.exp; fpos += f.w * f.pos;
    }
    if (wk === wKey(parseD(endK))) break;
    wk = wKey(addDays(weekStart(wk), 7));
  }
  const N = n + fw;
  const res = { start:startK, end:endK, days, flex, weightDays:n,
    score: N ? (sum + fsum) / N : null, expected: N ? (past + fexp) / N : null, possible: N ? (pastSum + rest + fpos) / N : null };
  scoreCache.set(ck, res);
  return res;
}
// Wochenziele der „X-mal pro Woche“-Routinen in einer Woche
function flexEntries(wk){
  const ck = 'fx' + wk;
  if (scoreCache.has(ck)) return scoreCache.get(ck);
  const tk = todayKey(), all = weekDays(wk), out = [];
  for (const r of db.routines) {
    const days = all.filter(k => isActiveOn(r, k) && versionAt(r, k).kind === 'weekly' && !isPause(k));
    if (!days.length) continue;
    const v = versionAt(r, days[days.length - 1]), target = v.perWeek * days.length / 7;
    const got = days.reduce((a, k) => a + creditOn(r, k), 0);
    const gotPast = days.filter(k => k < tk).reduce((a, k) => a + creditOn(r, k), 0);
    const left = days.filter(k => k >= tk).length;
    out.push({ r, days, w:v.weight || 1, got, target, perWeek:v.perWeek,
      f: Math.min(1, got / target),
      exp: days.filter(k => k < tk).length / days.length,
      pos: Math.min(1, (gotPast + left) / target) });
  }
  scoreCache.set(ck, out);
  return out;
}
// „bis Deadline“-Aufgaben mit Deadline in dieser Woche: geschafft, wenn bis Wochenende erledigt
function deadlineEntries(wk){
  const ck = 'dl' + wk;
  if (scoreCache.has(ck)) return scoreCache.get(ck);
  const tk = todayKey(), days = weekDays(wk), end = days[6], out = [];
  for (const t of db.tasks) {
    if (t.kind !== 'deadline' || !taskCounts(t) || t.date < days[0] || t.date > end) continue;
    const ok = t.done && (!t.doneAt || t.doneAt <= end) ? 1 : 0;
    out.push({ kind:'deadline', t, w:t.weight || 1, f:ok,
      exp: t.date < tk ? 1 : 0,                       // ab dem Tag nach der Deadline „fällig“
      pos: ok || end >= tk ? 1 : 0 });                // noch machbar, solange die Woche läuft
  }
  scoreCache.set(ck, out);
  return out;
}
const weekScore  = wk => { const d = weekDays(wk); return { wk, ...periodDays(d[0], d[6]) }; };
const monthScore = mk => periodDays(mk + '-01', mk + '-' + pad(monthDays(mk)));
const yearScore  = y  => periodDays(y + '-01-01', y + '-12-31');

/* =========================================================
   ROUTINEN-Score (für Sprints und die Routinen-Auswertung)

   Woche:  erledigte ÷ geplante Routinen-Einträge der GANZEN Woche (Mo–So).
           Der Ring füllt sich also über die Woche: Montag früh 0 %,
           wer alles abhakt, steht Sonntagabend bei 100 %.
           Jede Routine zählt mit ihrem Gewicht (×1/×2/×3),
           Mengen-Routinen anteilig (7.000 von 10.000 Schritten = 0,7).
           „X-mal pro Woche“-Routinen zählen bis zum Wochenziel.
   Monat / Jahr / beliebiger Zeitraum:
           Durchschnitt der Wochen-Scores, jede Woche gewichtet mit der
           Anzahl ihrer Tage, die im Zeitraum liegen (z. B. eine Woche mit
           nur 1 Tag im November zählt 1/30). Rechnerisch zählt so jeder
           Tag gleich viel – Monate mit 4,3 Wochen werden exakt erfasst.
           Wochen ohne geplante Routinen (z. B. vor dem Start) zählen nicht mit.
   Soll:   Anteil, der bis heute möglich gewesen wäre (weißer Strich).
   ========================================================= */
const routineById = id => db.routines.find(r => r.id === id);
const curVersion  = r => r.versions[r.versions.length - 1];
function versionAt(r, k){ let v = null; for (const x of r.versions) { if (x.from <= k) v = x; else break; } return v; }
// Einzelne Routine ausgesetzt (r.breaks = [{ from, to }], to = null → bis sie fortgesetzt wird)
const rtBreakOn = (r, k) => (r.breaks || []).find(b => k >= b.from && (!b.to || k <= b.to)) || null;
const isActiveOn  = (r, k) => k >= r.start && (!r.end || k <= r.end) && !!versionAt(r, k) && !rtBreakOn(r, k);
const isPause     = k => db.pauses.includes(k);
const logVal      = (k, rid) => db.log[k] ? db.log[k][rid] : undefined;

// Ist die Routine an diesem Tag fest eingeplant? (nur 'days' und 'interval')
function plannedOn(r, k){
  if (!isActiveOn(r, k) || isPause(k)) return false;
  const v = versionAt(r, k);
  if (v.kind === 'days') return v.days.includes(wdIdx(parseD(k)));
  if (v.kind === 'interval') { const n = daysBetween(v.anchor || r.start, k); return n >= 0 && n % v.every === 0; }
  return false;
}
// Wie viel ist an diesem Tag erledigt? 0 … 1
function creditOn(r, k){
  const val = logVal(k, r.id); if (val == null) return 0;
  const v = versionAt(r, k) || curVersion(r);
  return v.amount ? clamp(val / v.amount) : (val ? 1 : 0);
}

let scoreCache = new Map();          // wird bei jedem Rendern geleert
function clearScoreCache(){ scoreCache = new Map(); }

function weekStats(wk, filter){
  const ck = filter ? null : 'w' + wk;
  if (ck && scoreCache.has(ck)) return scoreCache.get(ck);
  const days = weekDays(wk), tk = todayKey();
  // Soll = was bis GESTERN geplant war (heute ist noch offen, das zählt nicht als Rückstand)
  let num = 0, den = 0, exp = 0, pos = 0;
  const per = new Map();
  for (const r of db.routines) {
    if (filter && !filter(r)) continue;
    let rn = 0, rd = 0, re = 0, rp = 0;
    // feste Tage / Intervall
    for (const k of days) {
      if (!plannedOn(r, k)) continue;
      const w = versionAt(r, k).weight || 1, c = creditOn(r, k);
      rd += w; rn += w * c;
      if (k < tk) { re += w; rp += w * c; } else rp += w;      // ab heute noch alles möglich
    }
    // X-mal pro Woche: Ziel anteilig zu den aktiven Tagen (Start mitten in der Woche, Pausentage)
    const flex = days.filter(k => isActiveOn(r, k) && versionAt(r, k).kind === 'weekly' && !isPause(k));
    if (flex.length) {
      const v = versionAt(r, flex[flex.length - 1]), w = v.weight || 1;
      const target = v.perWeek * flex.length / 7;
      const got = flex.reduce((a, k) => a + creditOn(r, k), 0);
      const gotPast = flex.filter(k => k < tk).reduce((a, k) => a + creditOn(r, k), 0);
      const left = flex.filter(k => k >= tk).length;
      rd += w * target; rn += w * Math.min(target, got);
      re += w * target * flex.filter(k => k < tk).length / flex.length;
      rp += w * Math.min(target, gotPast + left);
    }
    if (rd > 0) { per.set(r.id, { num:rn, den:rd }); num += rn; den += rd; exp += re; pos += rp; }
  }
  const res = { wk, days, num, den, per,
    score: den ? num / den : null,
    expected: den ? exp / den : null,
    possible: den ? clamp(Math.max(pos, num) / den) : null };
  if (ck) scoreCache.set(ck, res);
  return res;
}

function periodStats(startK, endK, filter){
  const ck = filter ? null : 'p' + startK + endK;
  if (ck && scoreCache.has(ck)) return scoreCache.get(ck);
  let wk = wKey(parseD(startK)); const endWk = wKey(parseD(endK));
  let sumW = 0, sum = 0, sumExp = 0, sumPos = 0;
  const weeks = [];
  for (let guard = 0; guard < 60; guard++) {
    const st = weekStats(wk, filter);
    const overlap = st.days.filter(k => k >= startK && k <= endK).length;
    if (st.score != null && overlap) { sumW += overlap; sum += overlap * st.score; sumExp += overlap * st.expected; sumPos += overlap * st.possible; }
    weeks.push({ ...st, overlap });
    if (wk === endWk) break;
    wk = wKey(addDays(weekStart(wk), 7));
  }
  const res = { start:startK, end:endK, weeks, weightDays:sumW,
    score: sumW ? sum / sumW : null, expected: sumW ? sumExp / sumW : null, possible: sumW ? sumPos / sumW : null };
  if (ck) scoreCache.set(ck, res);
  return res;
}
const monthStats = mk => periodStats(mk + '-01', mk + '-' + pad(monthDays(mk)));
const yearStats  = y  => periodStats(y + '-01-01', y + '-12-31');

// Tages-Score: nur fest eingeplante Routinen dieses Tages
function dayStats(k){
  let num = 0, den = 0;
  for (const r of db.routines) {
    if (!plannedOn(r, k)) continue;
    const w = versionAt(r, k).weight || 1;
    den += w; num += w * creditOn(r, k);
  }
  return { num, den, score: den ? num / den : null };
}

// Wochen-Fortschritt einer „X-mal pro Woche“-Routine
function flexProgress(r, wk){
  const days = weekDays(wk).filter(k => isActiveOn(r, k) && versionAt(r, k).kind === 'weekly' && !isPause(k));
  if (!days.length) return null;
  const v = versionAt(r, days[days.length - 1]);
  return { got: days.reduce((a, k) => a + creditOn(r, k), 0), target: v.perWeek };
}

// Serie: wie oft in Folge erledigt (Tage bzw. Wochen)
function streakOf(r){
  const tk = todayKey(), v = curVersion(r);
  if (v.kind === 'weekly') {
    let wk = wKey(today()), n = 0;
    const fp = flexProgress(r, wk);
    if (!(fp && fp.got >= fp.target)) wk = wKey(addDays(today(), -7));
    for (let i = 0; i < 260; i++) {
      const p = flexProgress(r, wk);
      if (!p || p.got < p.target - 1e-9) break;
      n++; wk = wKey(addDays(weekStart(wk), -7));
    }
    return { n, unit: n === 1 ? 'Woche' : 'Wochen' };
  }
  // Joker: ein verpasster Tag pro Kalenderwoche lässt die Serie nicht reißen (zählt aber nicht mit)
  let n = 0, jokers = 0, pending = null;
  const used = new Set();
  for (let i = 0; i < 1500; i++) {
    const k = addDaysKey(tk, -i);
    if (k < r.start) break;
    if (!plannedOn(r, k) || isPause(k)) continue;
    if (creditOn(r, k) >= 1) { n++; if (pending) { jokers++; pending = null; } continue; }
    if (i === 0) continue;                           // heute ist noch offen
    const wk = wKey(parseD(k));
    if (used.has(wk) || pending) break;
    used.add(wk); pending = k;                       // nur gültig, wenn davor wieder erledigt wurde
  }
  return { n, jokers, unit:'Mal' };
}

// Bewertung im Vergleich zum Soll
function scoreStatus(st){
  if (st.score == null) return { cls:'idle', txt:'Keine Routinen' };
  if (st.score >= .999) return { cls:'done', txt:'Perfekt' };
  const d = st.score - (st.expected || 0);
  if (d > 0.001) return { cls:'ahead', txt:'Voraus' };
  if (d >= -0.001) return { cls:'ahead', txt:'Im Plan' };
  if (d >= -.1) return { cls:'ok', txt:'Knapp dahinter' };
  return { cls:'behind', txt:'Hinterher' };
}

const rhythmLabel = v => v.kind === 'days' ? daysLabel(v.days) : v.kind === 'interval' ? `Alle ${v.every} Tage` : `${v.perWeek}× pro Woche`;
