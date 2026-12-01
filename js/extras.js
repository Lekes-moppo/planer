/* =========================================================
   Extras auf „Heute“ und überall:
   - Ziel-Fokus (wechselnde Ziele, an denen heute etwas ansteht)
   - Wochenrückblick (Sonntag / Montag)
   - „Morgen“-Vorschau ab 20 Uhr
   - Erinnerung an eine Sicherung
   - „+“ für alles: Text eintippen → App erkennt Aufgabe, Termin,
     Deadline oder Routine; die Zuordnung lässt sich vor dem Speichern ändern
   ========================================================= */

/* ---------- Ziel-Fokus ---------- */
// Immer alle offenen Hauptziele der laufenden Sprints (wechseln sich ab);
// Unterziele nur, wenn heute etwas dafür ansteht – direkt hinter ihrem Hauptziel.
function focusGoals(k){
  const nm = x => esc((x.emoji ? x.emoji + ' ' : '') + (x.name || x.title));
  const whyOf = g => {
    const why = [];
    for (const r of db.routines) if ((r.goalIds || []).includes(g.id) && isActiveOn(r, k) && !isPause(k) && (plannedOn(r, k) || versionAt(r, k).kind === 'weekly')) why.push(nm(r));
    for (const t of tasksOn(k)) if (t.goalId === g.id && t.kind !== 'deadline') why.push('☑ ' + esc(t.title));
    for (const t of db.tasks) if (t.goalId === g.id && t.kind === 'deadline' && !t.done && (t.from || t.date) <= k && k <= t.date) why.push('⏳ ' + esc(t.title));
    for (const e of eventsOn(k)) if (e.goalId === g.id) why.push('📅 ' + esc(e.title));
    if (g.deadline && g.deadline >= k && daysBetween(k, g.deadline) <= 7) why.push(`Deadline ${dueText(g.deadline)}`);
    return why;
  };
  const list = [];
  for (const s of activeSprints()) for (const g of topGoals(s)) {
    if (goalProgress(g) >= 1) continue;
    list.push({ s, g, why:whyOf(g) });
    for (const sub of goalSubs(g)) { const why = whyOf(sub); if (why.length && goalProgress(sub) < 1) list.push({ s, g:sub, why }); }
  }
  return { list, today:false };
}
let focusIdx = 0, focusDay = null;
function focusCard(k){
  const { list, today } = focusGoals(k);
  if (!list.length) return '';
  const n = list.length;
  if (focusDay !== k) { focusDay = k; focusIdx = daysBetween('2026-01-01', k); }   // jeden Tag mit einem anderen Ziel starten
  const cur = ((focusIdx % n) + n) % n;
  const slides = list.map((x, i) => {
    const { s, g } = x, p = goalProgress(g), par = g.parentId ? s.goals.find(y => y.id === g.parentId) : null;
    return `<button class="fc-slide ${i === cur ? 'on' : ''}" style="--c:${g.color || s.color}" ${s.year ? `data-action="year-open" data-y="${s.year}"` : `data-action="sprint-open" data-id="${s.id}"`}>
      <span class="fc-top"><b>${goalName(g)}</b><span class="fc-pc">${pct(p)}</span></span>
      ${bar(p, g.color || s.color)}
      <small>${esc(s.emoji)} ${esc(s.year ? 'Jahresziel ' + s.year : s.name)}${par ? ` · Teil von „${esc(par.title)}“` : ''}</small>
      ${x.why.length ? `<small class="fc-why">Heute dafür: ${x.why.slice(0, 3).join(' · ')}${x.why.length > 3 ? ' …' : ''}</small>` : ''}</button>`;
  }).join('');
  return `<div class="card focus-card"><div class="fc-head"><span>🎯 Deine Sprint-Ziele</span><span class="grow"></span>
      ${n > 1 ? `<span class="fc-dots">${list.map((_, i) => `<button class="${i === cur ? 'on' : ''}" data-action="focus-go" data-i="${i}" title="Ziel ${i + 1}"></button>`).join('')}</span>` : ''}</div>
    <div class="fc-slides">${slides}</div></div>`;
}
function focusShow(i){
  const c = $('.focus-card'); if (!c) return;
  const sl = c.querySelectorAll('.fc-slide'), dots = c.querySelectorAll('.fc-dots button'); if (sl.length < 2) return;
  focusIdx = ((i % sl.length) + sl.length) % sl.length;
  sl.forEach((x, j) => x.classList.toggle('on', j === focusIdx)); dots.forEach((x, j) => x.classList.toggle('on', j === focusIdx));
}
actions['focus-go'] = el => focusShow(+el.dataset.i);
setInterval(() => { if (!document.hidden && !modalOpen) focusShow(focusIdx + 1); }, 6000);

/* ---------- Wochenrückblick ---------- */
function weekReviewCard(wk){
  const st = weekScore(wk), tk = todayKey(); if (st.score == null) return '';
  const days = st.days.filter(d => d.total && d.k <= tk);
  const best = days.reduce((a, d) => !a || d.p > a.p ? d : a, null);
  const bonus = bonusInRange(st.start, st.end), done = st.end < tk;
  const streaks = wk === wKey(today()) ? db.routines.filter(r => isActiveOn(r, tk)).map(r => ({ r, s:streakOf(r) })).filter(x => x.s.n >= 3).sort((a, b) => b.s.n - a.s.n).slice(0, 2) : [];
  const med = medalOf(st.score);
  return `<div class="card review-card"><div class="card-title"><h2>📝 Wochenrückblick · ${weekLabel(wk)}</h2></div>
    <div class="rv-top">${done || wdIdx(today()) === 6 ? medal(st.score, 70) : ring(st.score, 'var(--c-week)', 70, 7, '')}
      <div class="rv-facts">
        <span>${done ? `<b>${MEDALS[med]}</b> mit ${pct(st.score)}` : `Bisher <b>${pct(st.score)}</b> · auf Kurs für <b>${MEDALS[med]}</b>`}</span>
        ${best ? `<span>Stärkster Tag: <b>${WDS[weekDays(wk).indexOf(best.k)]}</b> mit ${pct(best.p)}</span>` : ''}
        ${bonus ? `<span>⭐ <b>${bonus}×</b> Bonus</span>` : ''}
        ${streaks.map(x => `<span>🔥 ${esc(x.r.name)}: <b>${x.s.n} ${x.s.unit}</b> in Folge</span>`).join('')}</div></div>
    <form data-form="week-review" data-wk="${wk}" class="list-gap"><textarea name="text" rows="3" placeholder="Was lief gut? Was machst du nächste Woche anders?">${esc((db.reviews || {})[wk] || '')}</textarea>
      <div><button class="btn primary sm">Speichern</button></div></form></div>`;
}
// Auf „Heute“: sonntags für diese Woche, montags für die letzte (falls noch leer)
function todayReview(k){
  if (k !== todayKey()) return '';
  const wd = wdIdx(parseD(k));
  if (wd === 6) return weekReviewCard(wKey(parseD(k)));
  if (wd === 0) { const lw = wKey(addDays(parseD(k), -7)); if (!(db.reviews || {})[lw]) return weekReviewCard(lw); }
  return '';
}
forms['week-review'] = f => mutate(() => { db.reviews[f.dataset.wk] = f.elements.text.value.trim(); }, 'Rückblick gespeichert ✍️');

/* ---------- Morgen (ab 20 Uhr) ---------- */
function eveningCard(k){
  if (k !== todayKey() || new Date().getHours() < 20) return '';
  const m = addDaysKey(k, 1), items = [];
  for (const e of eventsOn(m)) items.push([e.start || '', `${catOf(e).e} ${esc(e.title)}`]);
  if (!isPause(m)) for (const r of db.routines) if (isActiveOn(r, m) && plannedOn(r, m)) items.push([r.time || '', `${esc(r.emoji || '↻')} ${esc(r.name)}`]);
  for (const t of tasksOn(m)) if (t.kind !== 'deadline') items.push([t.time || '', `☑ ${esc(t.title)}`]);
  for (const x of deadlinesOn(m)) items.push([x.g.time || '', `🎯 ${esc(x.g.title)} (Deadline)`]);
  for (const t of db.tasks) if (t.kind === 'deadline' && !t.done && t.date === m) items.push(['', `⏳ ${esc(t.title)} – Deadline morgen`]);
  items.sort((a, b) => (a[0] || '99') < (b[0] || '99') ? -1 : 1);
  return `<div class="card evening-card"><div class="card-title"><h2>🌙 Morgen, ${shortDate(m)}</h2><span class="grow"></span><button class="link" data-action="day-next">ansehen →</button></div>
    ${items.length ? `<div class="ev-list">${items.map(([t, h]) => `<div><span class="t">${t || '·'}</span>${h}</div>`).join('')}</div>` : `<p class="hint">Morgen steht noch nichts an.</p>`}
    <div class="ev-btns"><button class="btn sm primary" data-action="plan-open" data-d="${m}">🎯 Morgen planen</button><button class="btn sm" data-action="qa-open" data-d="${m}">+ Für morgen eintragen</button></div></div>`;
}

/* ---------- Erinnerung: Sicherung ---------- */
const BKEY = 'zielplaner.v2.backup', BSNOOZE = 'zielplaner.v2.backupSnooze';
function backupBanner(k){
  if (k !== todayKey() || !(db.routines.length || db.tasks.length || db.events.length)) return '';
  const last = localStorage.getItem(BKEY), snooze = localStorage.getItem(BSNOOZE);
  if (daysBetween(last || firstDataDay(), k) < 30 || (snooze && daysBetween(snooze, k) < 7)) return '';
  return `<div class="backup-banner">💾 <span class="grow">${last ? `Letzte Sicherung am ${shortDate(last)}.` : 'Noch keine eigene Sicherung.'} Lad dir einmal im Monat eine Kopie deiner Daten herunter.</span>
    <button class="btn sm primary" data-action="export">Sichern</button><button class="btn sm ghost" data-action="backup-later">Später</button></div>`;
}
actions['backup-later'] = () => { localStorage.setItem(BSNOOZE, todayKey()); render(); };
{ const orig = actions['export']; actions['export'] = el => { orig(el); localStorage.setItem(BKEY, todayKey()); localStorage.removeItem(BSNOOZE); render(); }; }

/* ---------- „+“ für alles: Text erkennen ---------- */
const QA_KINDS = { task:['☑', 'Aufgabe'], event:['📅', 'Termin'], deadline:['⏳', 'Bis Deadline'], routine:['↻', 'Routine'] };
const WD_FULL = ['montag','dienstag','mittwoch','donnerstag','freitag','samstag','sonntag'];
const WD_SHORT = ['mo','di','mi','do','fr','sa','so'];
const wdFrom = w => { w = w.toLowerCase().replace(/s$/, ''); const i = WD_FULL.indexOf(w); return i >= 0 ? i : WD_SHORT.indexOf(w.slice(0, 2)); };
const nextWdKey = (k, i) => addDaysKey(k, (i - wdIdx(parseD(k)) + 7) % 7);
function dateWord(w, k){
  w = w.toLowerCase();
  if (w === 'heute') return k;
  if (w === 'morgen') return addDaysKey(k, 1);
  if (w === 'übermorgen' || w === 'uebermorgen') return addDaysKey(k, 2);
  const m = w.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})?$/);
  if (m) {
    let y = m[3] ? +m[3] : +k.slice(0, 4); if (y < 100) y += 2000;
    let d = `${y}-${pad(+m[2])}-${pad(+m[1])}`;
    if (!m[3] && d < k) d = `${y + 1}-${pad(+m[2])}-${pad(+m[1])}`;
    return d;
  }
  const i = wdFrom(w); return i >= 0 ? nextWdKey(k, i) : null;
}
function parseQuick(text, k){
  let s = ' ' + text + ' ';
  const cut = re => { const m = s.match(re); if (m) s = s.replace(m[0], ' '); return m; };
  const WD = '(?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|mo|di|mi|do|fr|sa|so)';
  const DATE = `(heute|morgen|übermorgen|uebermorgen|\\d{1,2}\\.\\d{1,2}\\.(?:\\d{2,4})?|${WD.slice(3, -1)})`;
  const out = { kind:'task', date:k, start:'', end:'', time:'', rt:null };
  // Routine
  let m;
  if ((m = cut(/\s(jeden tag|täglich|taeglich)(?=[\s,.!])/i))) out.rt = { kind:'days', days:[0,1,2,3,4,5,6] };
  else if ((m = cut(/\swerktags(?=[\s,.!])/i))) out.rt = { kind:'days', days:[0,1,2,3,4] };
  else if ((m = cut(/\s(?:jedes|am) wochenende(?=[\s,.!])/i))) out.rt = { kind:'days', days:[5,6] };
  else if ((m = cut(/\s(\d+)\s*(?:x|mal)\s*(?:pro|die|in der|je|a)?\s*woche(?=[\s,.!])/i))) out.rt = { kind:'weekly', perWeek:clamp(+m[1], 1, 7) };
  else if ((m = cut(/\salle (\d+) tage(?=[\s,.!])/i))) out.rt = { kind:'interval', every:Math.max(2, +m[1]) };
  else if ((m = cut(new RegExp(`\\s(?:jeden|immer)\\s+(${WD}\\w*(?:\\s*(?:,|und|\\+|&)\\s*${WD}\\w*)*)(?=[\\s,.!])`, 'i'))) ||
           (m = cut(/\s((?:montags|dienstags|mittwochs|donnerstags|freitags|samstags|sonntags)(?:\s*(?:,|und|\+|&)\s*(?:montags|dienstags|mittwochs|donnerstags|freitags|samstags|sonntags))*)(?=[\s,.!])/i))) {
    const days = [...new Set(m[1].split(/\s*(?:,|und|\+|&)\s*/).map(wdFrom).filter(i => i >= 0))].sort();
    if (days.length) out.rt = { kind:'days', days };
  }
  // Deadline
  if (!out.rt && (m = cut(new RegExp(`\\sbis\\s+(?:zum\\s+|am\\s+|spätestens\\s+)?${DATE}(?=[\\s,.!])`, 'i')))) { out.kind = 'deadline'; out.date = dateWord(m[1], k) || k; }
  // Datum
  if (!out.rt && out.kind !== 'deadline') {
    if ((m = cut(new RegExp(`\\s(?:am\\s+)?(heute|morgen|übermorgen|uebermorgen|\\d{1,2}\\.\\d{1,2}\\.(?:\\d{2,4})?|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)(?=[\\s,.!])`, 'i'))) ||
        (m = cut(new RegExp(`^\\s(mo|di|mi|do|fr|sa|so)\\.?(?=\\s)`, 'i'))) || (m = cut(/\sam\s+(mo|di|mi|do|fr|sa|so)\.?(?=\s)/i))) out.date = dateWord(m[1], k) || k;
  }
  // Uhrzeit
  const hm = (h, mi) => +h < 24 && +(mi || 0) < 60 ? pad(+h) + ':' + pad(+(mi || 0)) : '';
  if ((m = cut(/\s(?:von\s+)?(\d{1,2})(?:[:.](\d{2}))?\s*(?:-|–|bis)\s*(\d{1,2})(?:[:.](\d{2}))?\s*uhr(?=[\s,.!])/i)) ||
      (m = cut(/\s(?:von\s+)?(\d{1,2})[:.](\d{2})\s*(?:-|–|bis)\s*(\d{1,2})[:.](\d{2})(?=[\s,.!])/i))) { out.start = hm(m[1], m[2]); out.end = hm(m[3], m[4]); }
  else if ((m = cut(/\s(?:um\s+|ab\s+)?(\d{1,2})(?:[:.](\d{2}))?\s*uhr(?=[\s,.!])/i)) || (m = cut(/\s(?:um\s+|ab\s+)?(\d{1,2})[:.](\d{2})(?=[\s,.!])/i))) out.start = hm(m[1], m[2]);
  if (out.rt) { out.kind = 'routine'; out.time = out.start; out.start = out.end = ''; }
  else if (out.start && out.kind === 'task') out.kind = 'event';
  if (out.kind === 'event' && (!out.end || out.end <= out.start)) out.end = fromMin(Math.min(toMin(out.start) + 60, 23 * 60 + 59));
  let title = s.replace(/\s+/g, ' ').replace(/^[\s,.:–-]+|[\s,.:–-]+$/g, '').replace(/^(?:um|am|ab|bis)\s+/i, '');
  out.title = title ? title[0].toUpperCase() + title.slice(1) : '';
  return out;
}
const rtText = rt => !rt ? '' : rt.kind === 'weekly' ? `${rt.perWeek}× pro Woche` : rt.kind === 'interval' ? `alle ${rt.every} Tage`
  : rt.days.length === 7 ? 'täglich' : rt.days.join('') === '01234' ? 'werktags' : rt.days.map(i => WDS[i]).join(', ');

let qdraft = null;
function openQuick(k, text){
  qdraft = { k, text:text || '', manual:false, ...parseQuick(text || '', k) };
  openModal('qa', 'qa', 520);
  renderQuick();
  setTimeout(() => { const i = $('#modalRoot input[name=qtext]'); if (!i) return; if (text) $('#modalRoot button[type=submit]')?.focus(); else i.focus(); }, 30);
}
function readQuick(){
  const el = $('#modalRoot form')?.elements; if (!el || !qdraft) return;
  for (const n of ['title', 'date', 'start', 'end', 'time']) if (el[n]) qdraft[n] = el[n].value;
}
function quickBody(){
  const d = qdraft, kd = d.kind;
  const dateF = (l) => `<label>${l}<input type="date" name="date" value="${esc(d.date)}"></label>`;
  return `<div class="field"><label>Erkannt als</label><div class="seg seg4">${Object.entries(QA_KINDS).map(([k, [e, l]]) => `<button type="button" class="${kd === k ? 'on' : ''}" data-action="qa-kind" data-k="${k}"><span class="e">${e}</span>${l}</button>`).join('')}</div></div>
    <div class="field"><label>Titel</label><input name="title" value="${esc(d.title)}" autocomplete="off"><div class="err"></div></div>
    ${kd === 'task' ? `<div class="field qa-row">${dateF('Tag')}</div>` : ''}
    ${kd === 'deadline' ? `<div class="field qa-row">${dateF('Deadline')}</div><p class="hint">Steht bis dahin jeden Tag optional auf dem Plan.</p>` : ''}
    ${kd === 'event' ? `<div class="field qa-row">${dateF('Tag')}<label>Von<input type="time" name="start" value="${esc(d.start)}"></label><label>Bis<input type="time" name="end" value="${esc(d.end)}"></label></div>` : ''}
    ${kd === 'routine' ? `<div class="field qa-row"><label>Rhythmus<span class="qa-rt">${d.rt ? rtText(d.rt) : 'täglich'}</span></label><label>Uhrzeit (optional)<input type="time" name="time" value="${esc(d.time)}"></label></div>
      <p class="hint">Rhythmus, Menge, Wichtigkeit und Ziele kannst du mit „Mehr Optionen“ genauer einstellen.</p>` : ''}`;
}
function renderQuick(){
  const f = $('#modalRoot form'); if (!f) return;
  f.innerHTML = `<header><div><h2>Neu eintragen</h2><small>Einfach lostippen – die App erkennt, was gemeint ist</small></div><button type="button" class="icon-btn" data-action="close">✕</button></header>
    <div class="mbody">
      <div class="field"><input name="qtext" value="${esc(qdraft.text)}" autocomplete="off" placeholder="z. B. „Mo 10 Uhr Zahnarzt“, „jeden Tag lesen“, „bis Freitag Bewerbung“">
        <p class="hint" style="margin-top:6px">Uhrzeit → Termin · „jeden Tag“, „3x pro Woche“, „montags“ → Routine · „bis Freitag“ → Deadline · sonst Aufgabe</p></div>
      <div id="qaBody">${quickBody()}</div></div>
    <footer><button type="button" class="btn ghost" data-action="qa-more">Mehr Optionen</button><span class="grow"></span>
      <button type="button" class="btn ghost" data-action="close">Abbrechen</button><button class="btn primary" type="submit">Speichern</button></footer>`;
}
document.addEventListener('input', e => {
  if (modalOpen !== 'qa' || e.target.name !== 'qtext') return;
  const p = parseQuick(e.target.value, qdraft.k);
  Object.assign(qdraft, { text:e.target.value, title:p.title, date:p.date, start:p.start, end:p.end, time:p.time, rt:p.rt });
  if (!qdraft.manual) qdraft.kind = p.kind;
  $('#qaBody').innerHTML = quickBody();
});
actions['qa-kind'] = el => {
  readQuick(); qdraft.kind = el.dataset.k; qdraft.manual = true;
  if (qdraft.kind === 'event' && !qdraft.start) { qdraft.start = qdraft.time || '10:00'; }
  if (qdraft.kind === 'event' && (!qdraft.end || qdraft.end <= qdraft.start)) qdraft.end = fromMin(Math.min(toMin(qdraft.start) + 60, 1439));
  if (qdraft.kind === 'routine' && !qdraft.rt) qdraft.rt = { kind:'days', days:[0,1,2,3,4,5,6] };
  $('#qaBody').innerHTML = quickBody();
};
actions['qa-open'] = el => openQuick(el.dataset.d || (ui.view === 'today' ? ui.day : todayKey()), '');
forms['quick-add'] = f => { const t = f.elements.title.value.trim(); f.elements.title.value = ''; openQuick(f.dataset.d, t); };
function saveQuick(){
  readQuick();
  const d = qdraft, tk = todayKey(), title = (d.title || '').trim();
  if (!title) { modalError('Gib einen Titel ein.'); return null; }
  if (d.kind !== 'routine' && !d.date) { modalError('Wähle einen Tag.'); return null; }
  if (d.kind === 'event' && !d.start) { modalError('Gib eine Startzeit ein.'); return null; }
  const category = guessCat(title), id = uid(), now = Date.now();
  let msg;
  mutate(() => {
    if (d.kind === 'task' || d.kind === 'deadline') {
      db.tasks.push({ id, title, date:d.date, time:'', category, notes:'', weight:1, kind:d.kind === 'deadline' ? 'deadline' : 'day',
        from: d.kind === 'deadline' ? (d.date < tk ? d.date : tk) : undefined, goalId:null, done:false, doneAt:null, createdAt:now });
      msg = d.kind === 'deadline' ? `⏳ „${title}“ bis ${shortDate(d.date)}` : `☑ Aufgabe für ${d.date === tk ? 'heute' : shortDate(d.date)} eingetragen`;
    } else if (d.kind === 'event') {
      const prog = db.programs.find(p => title.toLowerCase().includes(p.name.toLowerCase()));
      db.events.push({ id, title, date:d.date, start:d.start, end: d.end > d.start ? d.end : '', category: prog ? 'sport' : category, notes:'',
        programId: prog ? prog.id : null, exercises: prog ? snapExercises(prog.id) : null, seriesId:null, createdAt:now });
      msg = `${CATS[prog ? 'sport' : category].e} Termin am ${shortDate(d.date)} um ${d.start}`;
    } else {
      const rt = d.rt || { kind:'days', days:[0,1,2,3,4,5,6] };
      db.routines.push({ id, name:title, emoji:'', color:COLORS[db.routines.length % COLORS.length], time:d.time || '', unit:'', sprintId:null, programId:null, goalIds:[],
        start:tk, end:null, createdAt:now, versions:[{ from:tk, kind:rt.kind, days:rt.days || [0,1,2,3,4,5,6], every:rt.every || 2, anchor:tk, perWeek:rt.perWeek || 3, weight:1, amount:null }] });
      msg = `↻ Routine „${title}“ (${rtText(rt)}) angelegt`;
    }
    closeModal();
  }, null);
  toast(msg);
  return { kind:d.kind, id };
}
forms['qa'] = () => saveQuick();
// Speichern und gleich das ausführliche Fenster öffnen
actions['qa-more'] = () => {
  const r = saveQuick(); if (!r) return;
  if (r.kind === 'routine') openRoutineModal(r.id);
  else if (r.kind === 'event') openEventModal({ id:r.id });
  else openTaskModal({ id:r.id });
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

/* ---------- Bonus für den Tag (stand nicht auf dem Plan) ---------- */
// gespeichert im Tagesjournal unter „x:<id>“ = { text, bonus:1 } → zählt automatisch bei den Boni mit
const BONUS_PICKS = ['🚶 Spaziergang', '🏃 Extra-Sport', '☑ Mehr Aufgaben geschafft', '📚 Mehr gelernt', '🧹 Aufgeräumt', '🤝 Jemandem geholfen'];
const dayExtras = k => Object.entries(db.journal[k] || {}).filter(([key]) => key.startsWith('x:')).map(([key, v]) => ({ key, ...v }));
let bonusDay = null;
actions['day-bonus'] = el => { bonusDay = el.dataset.d || todayKey(); openModal('day-bonus', 'day-bonus', 480); renderDayBonus(); };
function renderDayBonus(){
  const k = bonusDay, f = $('#modalRoot form'); if (!f) return;
  const ex = dayExtras(k);
  const items = Object.entries(db.journal[k] || {}).filter(([key, v]) => !key.startsWith('x:') && v && v.bonus).map(([key, v]) => {
    const [t, id] = key.split(':'), o = t === 'r' ? routineById(id) : t === 't' ? taskById(id) : evById(id);
    return o ? `<div class="bx-row"><span>⭐ ${v.bonus}×</span><span class="grow">${esc(o.name || o.title)} – mehr gemacht</span></div>` : ''; }).join('');
  f.innerHTML = `<header><div><h2>⭐ Bonus · ${k === todayKey() ? 'heute' : shortDate(k)}</h2><small>Alles, was du zusätzlich gemacht hast</small></div><button type="button" class="icon-btn" data-action="close">✕</button></header>
    <div class="mbody">
      <div class="field"><label>Was hast du außer der Reihe gemacht?</label>
        <div class="qa-row"><input name="btext" placeholder="z. B. Spazieren gewesen" autocomplete="off" style="flex:1"><button class="btn primary" type="submit">+ Bonus</button></div>
        <div class="brk-opts" style="margin-top:8px">${BONUS_PICKS.map(p => `<button type="button" data-action="bonus-pick" data-t="${esc(p)}">${esc(p)}</button>`).join('')}</div><div class="err"></div></div>
      ${ex.length || items ? `<div class="field"><label>Bonus an diesem Tag (${dayBonus(k)}×)</label>
        ${ex.map(x => `<div class="bx-row"><span>⭐</span><span class="grow">${esc(x.text)}</span><button type="button" class="icon-btn" data-action="bonus-del" data-key="${x.key}" title="Entfernen">✕</button></div>`).join('')}${items}</div>` : ''}
      <p class="hint" style="margin:0">Boni verändern deinen Tagesring nicht, werden aber am Tag, in der Woche und im Rückblick gezählt. Für einzelne Routinen oder Aufgaben tippst du den Eintrag an und nutzt dort „⭐ Bonus“.</p>
    </div>
    <footer><span class="grow"></span><button type="button" class="btn" data-action="close">Fertig</button></footer>`;
}
function addDayBonus(text){
  text = (text || '').trim(); if (!text) return modalError('Was hast du gemacht?');
  const k = bonusDay;
  mutate(() => { (db.journal[k] = db.journal[k] || {})['x:' + uid()] = { text, bonus:1 }; }, null);
  toast('⭐ Bonus eingetragen'); renderDayBonus();
}
forms['day-bonus'] = f => addDayBonus(f.elements.btext.value);
actions['bonus-pick'] = el => addDayBonus(el.dataset.t);
actions['bonus-del'] = el => { mutate(() => { delete db.journal[bonusDay][el.dataset.key]; }, null); renderDayBonus(); };

/* ---------- Vorsatz für einen Tag (Abendfrage) ---------- */
const intentOf = k => ((db.journal[k] || {}).day || {}).note || '';
function intentCard(k){
  const t = intentOf(k); if (!t) return '';
  return `<div class="card intent-card"><span class="ic">🎯</span><div class="grow"><small>${k === todayKey() ? 'Dein Vorsatz für heute' : 'Vorsatz für diesen Tag'}</small><p>${esc(t).replace(/\n/g, '<br>')}</p></div>
    <button class="icon-btn" data-action="plan-open" data-d="${k}" title="Ändern">✎</button></div>`;
}
let planDay = null;
actions['plan-open'] = el => { planDay = el.dataset.d || addDaysKey(todayKey(), 1); openModal('plan', 'plan', 520); renderPlan(); };
function tomorrowItems(m){
  const items = [];
  for (const e of eventsOn(m)) items.push([e.start || '', `${catOf(e).e} ${esc(e.title)}`]);
  if (!isPause(m)) for (const r of db.routines) if (isActiveOn(r, m) && plannedOn(r, m)) items.push([r.time || '', `${esc(r.emoji || '↻')} ${esc(r.name)}`]);
  for (const t of tasksOn(m)) if (t.kind !== 'deadline') items.push([t.time || '', `☑ ${esc(t.title)}`]);
  for (const x of deadlinesOn(m)) items.push([x.g.time || '', `🎯 ${esc(x.g.title)} (Deadline)`]);
  for (const t of db.tasks) if (t.kind === 'deadline' && !t.done && t.date === m) items.push(['', `⏳ ${esc(t.title)} – Deadline`]);
  return items.sort((a, b) => (a[0] || '99') < (b[0] || '99') ? -1 : 1);
}
function renderPlan(){
  const m = planDay, f = $('#modalRoot form'); if (!f) return;
  const items = tomorrowItems(m), isTom = m === addDaysKey(todayKey(), 1);
  f.innerHTML = `<header><div><h2>🌙 ${isTom ? 'Morgen' : 'Tag planen'}</h2><small>${longDate(m)}</small></div><button type="button" class="icon-btn" data-action="close">✕</button></header>
    <div class="mbody">
      <div class="field"><label>Das steht an</label>
        ${items.length ? `<div class="ev-list">${items.map(([t, h]) => `<div><span class="t">${t || '·'}</span>${h}</div>`).join('')}</div>` : `<p class="hint" style="margin:0">Noch nichts geplant.</p>`}
        <button type="button" class="btn sm" data-action="plan-add" style="margin-top:8px">+ Etwas eintragen</button></div>
      <div class="field"><label>Was möchtest du ${isTom ? 'morgen' : 'an dem Tag'} erreichen?</label>
        <textarea name="intent" rows="3" placeholder="z. B. Kapitel 3 fertig lesen und früh ins Bett">${esc(intentOf(m))}</textarea>
        <p class="hint" style="margin-top:6px">Steht dann ${isTom ? 'morgen' : 'an dem Tag'} oben auf „Heute“.</p></div>
    </div>
    <footer><span class="grow"></span><button type="button" class="btn ghost" data-action="close">Später</button><button class="btn primary" type="submit">Speichern</button></footer>`;
}
forms['plan'] = f => {
  const k = planDay, t = f.elements.intent.value.trim();
  mutate(() => { const j = db.journal[k] = db.journal[k] || {}; if (t) j.day = { note:t }; else delete j.day; closeModal(); }, t ? '🎯 Vorsatz gespeichert' : null);
};
actions['plan-add'] = () => { const k = planDay; closeModal(); openQuick(k, ''); };

/* ---------- Abend-Pop-ups: ab 18 Uhr offene Aufgaben, ab 20 Uhr der nächste Tag ---------- */
const POPKEY = 'zielplaner.v2.pop';
const popGet = () => { try { return JSON.parse(localStorage.getItem(POPKEY) || '{}'); } catch { return {}; } };
const popSeen = (what, k) => popGet()[what] === k;
const popMark = (what, k) => { const o = popGet(); o[what] = k; localStorage.setItem(POPKEY, JSON.stringify(o)); };
function openItemsToday(){
  const k = todayKey(), out = [];
  if (!isPause(k)) for (const r of db.routines) if (isActiveOn(r, k) && plannedOn(r, k) && creditOn(r, k) < 1) out.push({ t:'r', id:r.id, time:r.time || '', html:`${esc(r.emoji || '↻')} ${esc(r.name)}` });
  for (const t of tasksOn(k)) if (t.kind !== 'deadline' && !t.done) out.push({ t:'t', id:t.id, time:t.time || '', html:`☑ ${esc(t.title)}` });
  for (const t of db.tasks) if (t.kind === 'deadline' && !t.done && t.date >= k && daysBetween(k, t.date) <= 2) out.push({ t:'t', id:t.id, time:'', html:`⏳ ${esc(t.title)} <small class="hint">Deadline ${dueText(t.date)}</small>` });
  return out.sort((a, b) => (a.time || '99') < (b.time || '99') ? -1 : 1);
}
function renderOpenPop(){
  const f = $('#modalRoot form'); if (!f) return;
  const list = openItemsToday(), dp = dayProgress(todayKey());
  f.innerHTML = `<header><div><h2>🕕 Was heute noch offen ist</h2><small>${dp.total ? `${dp.nDone} von ${dp.nTotal} erledigt · ${pct(dp.p)}` : ''}</small></div><button type="button" class="icon-btn" data-action="close">✕</button></header>
    <div class="mbody">
      ${list.length ? `<div class="pop-list">${list.map(x => `<button type="button" class="pop-row" data-action="pop-tick" data-t="${x.t}" data-id="${x.id}" data-d="${todayKey()}"><span class="tick"></span><span class="grow">${x.html}</span>${x.time ? `<small class="hint">${x.time}</small>` : ''}</button>`).join('')}</div>
        <p class="hint" style="margin:0">Antippen = erledigt. Den Rest schaffst du heute Abend noch! 💪</p>`
        : `<p style="margin:0;font-size:16px">🎉 Alles für heute erledigt – stark!</p>`}
    </div>
    <footer><button type="button" class="btn ghost" data-action="day-bonus" data-d="${todayKey()}">⭐ Bonus eintragen</button><span class="grow"></span><button class="btn primary" type="submit">Alles klar</button></footer>`;
}
actions['pop-tick'] = el => { (el.dataset.t === 'r' ? actions['rt-toggle'] : actions['task-toggle'])(el); renderOpenPop(); };
forms['open-pop'] = () => closeModal();
function checkPopups(){
  if (modalOpen || document.hidden || document.body.classList.contains('gated') || $('#askRoot')) return;
  const h = new Date().getHours(), tk = todayKey();
  if (h >= 20) {
    if (popSeen('eve', tk)) return;
    popMark('eve', tk); popMark('aft', tk);
    planDay = addDaysKey(tk, 1); openModal('plan', 'plan', 520); renderPlan();
  } else if (h >= 18) {
    if (popSeen('aft', tk)) return;
    popMark('aft', tk);
    if (!openItemsToday().length) return;                 // nichts offen → kein Pop-up
    openModal('open-pop', 'open-pop', 520); renderOpenPop();
  }
}
setTimeout(checkPopups, 1500);
setInterval(checkPopups, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(checkPopups, 800); });
