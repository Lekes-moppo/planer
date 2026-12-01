/* =========================================================
   Schnelleingabe („+“ für alles) und Später-Liste
   - Text eintippen → App erkennt Aufgabe, Termin, Deadline, Routine
     oder „Später“; die Zuordnung lässt sich vor dem Speichern ändern
   - Später-Liste (db.inbox): Aufgaben ohne Datum, später einplanen
   ========================================================= 

/* ---------- „+“ für alles: Text erkennen ---------- */
const QA_KINDS = { later:['📥', 'Später'], task:['☑', 'Aufgabe'], event:['📅', 'Termin'], deadline:['⏳', 'Bis Deadline'], routine:['↻', 'Routine'] };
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
  // „irgendwann“ / „später“ → Später-Liste
  if (!out.rt && out.kind !== 'deadline' && cut(/\s(irgendwann|später|spaeter)(?=[\s,.!])/i) && !/\d/.test(s)) out.kind = 'later';
  // Datum
  if (!out.rt && out.kind !== 'deadline' && out.kind !== 'later') {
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
  return `<div class="field"><label>Erkannt als</label><div class="seg seg5">${Object.entries(QA_KINDS).map(([k, [e, l]]) => `<button type="button" class="${kd === k ? 'on' : ''}" data-action="qa-kind" data-k="${k}"><span class="e">${e}</span>${l}</button>`).join('')}</div></div>
    <div class="field"><label>Titel</label><input name="title" value="${esc(d.title)}" autocomplete="off"><div class="err"></div></div>
    ${kd === 'later' ? `<p class="hint">Kommt in deine Später-Liste unter „Mehr“. Von dort planst du es ein, sobald du weißt, wann.</p>` : ''}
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
        <p class="hint" style="margin-top:6px">Uhrzeit → Termin · „jeden Tag“, „3x pro Woche“, „montags“ → Routine · „bis Freitag“ → Deadline · „irgendwann“ → Später-Liste · sonst Aufgabe</p></div>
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
  if (d.kind !== 'routine' && d.kind !== 'later' && !d.date) { modalError('Wähle einen Tag.'); return null; }
  if (d.kind === 'event' && !d.start) { modalError('Gib eine Startzeit ein.'); return null; }
  const category = guessCat(title), id = uid(), now = Date.now();
  let msg;
  mutate(() => {
    if (d.inboxId) db.inbox = db.inbox.filter(x => x.id !== d.inboxId);     // aus der Später-Liste eingeplant
    if (d.kind === 'later') {
      db.inbox.push({ id, title, createdAt:now });
      msg = `📥 „${title}“ auf die Später-Liste`;
    } else if (d.kind === 'task' || d.kind === 'deadline') {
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
  const r = saveQuick(); if (!r || r.kind === 'later') return;
  if (r.kind === 'routine') openRoutineModal(r.id);
  else if (r.kind === 'event') openEventModal({ id:r.id });
  else openTaskModal({ id:r.id });
};

/* ---------- Später-Liste: Aufgaben ohne Datum ---------- */
// db.inbox = [{ id, title, createdAt }]. „Einplanen“ öffnet das +-Fenster mit dem Text;
// beim Speichern als Aufgabe/Termin/Deadline/Routine verschwindet der Eintrag aus der Liste.
function inboxCard(){
  const list = db.inbox || [];
  return `<div class="card" id="inbox"><div class="card-title"><h2>📥 Später-Liste</h2><span class="grow"></span><span class="hint">${list.length ? `${list.length} offen` : 'Aufgaben ohne Datum'}</span></div>
    <form class="quick" data-form="inbox-add"><input name="title" autocomplete="off" placeholder="Was steht irgendwann an? z. B. „Fahrrad reparieren“"><button class="btn primary" title="Hinzufügen">+</button></form>
    ${list.length ? `<div class="inbox-list">${list.map(x => `<div class="inbox-row"><span class="grow"><b>${esc(x.title)}</b><small>notiert ${x.createdAt ? shortDate(dKey(new Date(x.createdAt))) : ''}</small></span>
      <button class="btn sm primary" data-action="inbox-plan" data-id="${x.id}">📅 Einplanen</button><button class="icon-btn" data-action="inbox-del" data-id="${x.id}" title="Entfernen">✕</button></div>`).join('')}</div>`
    : `<p class="hint" style="margin:10px 0 0">Schreib hier Dinge auf, die du erledigen willst, aber noch nicht weißt wann. Mit „Einplanen“ legst du sie später auf einen Tag, als Deadline-Aufgabe oder als Termin.</p>`}</div>`;
}
forms['inbox-add'] = f => {
  const t = f.elements.title.value.trim(); if (!t) return;
  mutate(() => db.inbox.push({ id:uid(), title:t, createdAt:Date.now() }), `📥 „${t}“ notiert`);
  setTimeout(() => $('[data-form=inbox-add] input')?.focus(), 20);
};
actions['inbox-del'] = el => { const x = db.inbox.find(i => i.id === el.dataset.id); mutate(() => { db.inbox = db.inbox.filter(i => i.id !== el.dataset.id); }, x ? `„${x.title}“ entfernt` : null); };
actions['inbox-plan'] = el => {
  const x = db.inbox.find(i => i.id === el.dataset.id); if (!x) return;
  openQuick(todayKey(), x.title);
  qdraft.inboxId = x.id; qdraft.manual = true;
  if (qdraft.kind === 'later') qdraft.kind = 'task';
  renderQuick();
  const h = $('#modalRoot header small'); if (h) h.textContent = 'Aus der Später-Liste einplanen – wähle Tag, Deadline oder Termin';
};
// kleiner Hinweis auf „Heute“
function inboxHint(k){
  const n = (db.inbox || []).length; if (!n || k !== todayKey()) return '';
  return `<button class="link inbox-hint" data-action="inbox-open">📥 ${n} ${n === 1 ? 'Aufgabe' : 'Aufgaben'} auf der Später-Liste</button>`;
}
actions['inbox-open'] = () => { ui.view = 'more'; saveUI(); render(); setTimeout(() => $('#inbox')?.scrollIntoView({ behavior:'smooth', block:'start' }), 30); };
