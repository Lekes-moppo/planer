/* =========================================================
   Abend und Boni
   - Morgen-Karte auf „Heute“ ab 20 Uhr
   - Bonus für den Tag (stand nicht auf dem Plan)
   - Vorsatz für einen Tag (Abendfrage)
   - Pop-ups: ab 18 Uhr offene Aufgaben, ab 20 Uhr der nächste Tag
   ========================================================= 

/* ---------- Morgen (ab 20 Uhr) ---------- */
function eveningCard(k){
  if (k !== todayKey() || new Date().getHours() < 20) return '';
  const m = addDaysKey(k, 1), items = tomorrowItems(m);
  return `<div class="card evening-card"><div class="card-title"><h2>🌙 Morgen, ${shortDate(m)}</h2><span class="grow"></span><button class="link" data-action="day-next">ansehen →</button></div>
    ${items.length ? `<div class="ev-list">${items.map(([t, h]) => `<div><span class="t">${t || '·'}</span>${h}</div>`).join('')}</div>` : `<p class="hint">Morgen steht noch nichts an.</p>`}
    <div class="ev-btns"><button class="btn sm primary" data-action="plan-open" data-d="${m}">🎯 Morgen planen</button><button class="btn sm" data-action="qa-open" data-d="${m}">+ Für morgen eintragen</button></div></div>`;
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

