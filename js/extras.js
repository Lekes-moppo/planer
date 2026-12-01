/* =========================================================
   Extras auf „Heute“
   - Ziel-Fokus (Sprint-Hauptziele im Wechsel)
   - Wochenrückblick (Sonntag / Montag)
   - Erinnerung an eine Sicherung
   ========================================================= 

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
// Kennzahlen einer Woche (für Karte und Teilen-Bild)
function weekFacts(wk){
  const st = weekScore(wk), tk = todayKey(); if (st.score == null) return null;
  const days = st.days.filter(d => d.total && d.k <= tk);
  const best = days.reduce((a, d) => !a || d.p > a.p ? d : a, null);
  const streaks = wk === wKey(today()) ? db.routines.filter(r => isActiveOn(r, tk)).map(r => ({ r, s:streakOf(r) })).filter(x => x.s.n >= 3).sort((a, b) => b.s.n - a.s.n).slice(0, 2) : [];
  return { st, best, bestWd: best ? WDS[weekDays(wk).indexOf(best.k)] : null, bonus:bonusInRange(st.start, st.end), done:st.end < tk, streaks, med:medalOf(st.score) };
}
function weekReviewCard(wk){
  const F = weekFacts(wk); if (!F) return '';
  const { st, best, bonus, done, streaks, med } = F;
  return `<div class="card review-card"><div class="card-title"><h2>📝 Wochenrückblick · ${weekLabel(wk)}</h2><span class="grow"></span><button class="btn sm" data-action="week-share" data-wk="${wk}" title="Als Bild teilen">📤 Teilen</button></div>
    <div class="rv-top">${done || wdIdx(today()) === 6 ? medal(st.score, 70) : ring(st.score, 'var(--c-week)', 70, 7, '')}
      <div class="rv-facts">
        <span>${done ? `<b>${MEDALS[med]}</b> mit ${pct(st.score)}` : `Bisher <b>${pct(st.score)}</b> · auf Kurs für <b>${MEDALS[med]}</b>`}</span>
        ${best ? `<span>Stärkster Tag: <b>${WDS[weekDays(wk).indexOf(best.k)]}</b> mit ${pct(best.p)}</span>` : ''}
        ${bonus ? `<span>⭐ <b>${bonus}×</b> Bonus</span>` : ''}
        ${streaks.map(x => `<span>🔥 ${esc(x.r.name)}: <b>${x.s.n} ${x.s.unit}</b> in Folge</span>`).join('')}</div></div>
    <form data-form="week-review" data-wk="${wk}" class="list-gap"><textarea name="text" rows="3" placeholder="Was lief gut? Was machst du nächste Woche anders?">${esc((db.reviews || {})[wk] || '')}</textarea>
      <div><button class="btn primary sm">Speichern</button></div></form></div>`;
}
// Teilen-Bild: 1080×1350 (passt für Instagram & WhatsApp-Status)
function weekShareCanvas(wk){
  const F = weekFacts(wk); if (!F) return null;
  const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d'), sans = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', serif = 'Georgia, "Times New Roman", serif';
  const MC = { gold:['#fff3b0', '#e9b83a', '#b8860b', '#6b4a00', '#c0392b', '#e74c3c'], silver:['#ffffff', '#c9ced6', '#8e96a3', '#3d434c', '#2c5aa0', '#4a7fd0'],
               bronze:['#f6cfa6', '#c9834a', '#8a5228', '#4a2a10', '#2f7d4f', '#43a56b'] }[F.med];
  // Hintergrund
  const bg = c.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#f7f4ec'); bg.addColorStop(1, '#ebe5d6');
  c.fillStyle = bg; c.fillRect(0, 0, W, H);
  c.textAlign = 'center'; c.fillStyle = '#8a8170'; c.font = `600 34px ${sans}`;
  c.fillText('WOCHENRÜCKBLICK', W / 2, 130);
  c.fillStyle = '#1d1b16'; c.font = `700 64px ${serif}`;
  c.fillText(weekLabel(wk).replace(' · ', '  ·  '), W / 2, 215);
  // Medaille: Band + Scheibe
  const cx = W / 2, cy = 560, R = 210;
  c.fillStyle = MC[4]; c.beginPath(); c.moveTo(cx - 110, 250); c.lineTo(cx + 110, 250); c.lineTo(cx + 70, cy - R + 40); c.lineTo(cx - 70, cy - R + 40); c.closePath(); c.fill();
  c.fillStyle = MC[5]; c.fillRect(cx - 35, 250, 70, cy - R - 200);
  c.save(); c.shadowColor = 'rgba(0,0,0,.25)'; c.shadowBlur = 40; c.shadowOffsetY = 14;
  const g = c.createRadialGradient(cx - 70, cy - 80, 20, cx, cy, R); g.addColorStop(0, MC[0]); g.addColorStop(.6, MC[1]); g.addColorStop(1, MC[2]);
  c.fillStyle = g; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fill(); c.restore();
  c.strokeStyle = MC[2]; c.lineWidth = 14; c.beginPath(); c.arc(cx, cy, R - 7, 0, Math.PI * 2); c.stroke();
  c.fillStyle = MC[3]; c.font = `800 120px ${sans}`; c.textBaseline = 'middle'; c.fillText(pct(F.st.score), cx, cy + 4); c.textBaseline = 'alphabetic';
  // Titel
  c.fillStyle = '#1d1b16'; c.font = `700 58px ${sans}`;
  c.fillText(F.done ? `${MEDALS[F.med]}-Woche!` : `Auf Kurs für ${MEDALS[F.med]}`, W / 2, 870);
  // Fakten
  const facts = [];
  if (F.best) facts.push(`💪 Stärkster Tag: ${F.bestWd} mit ${pct(F.best.p)}`);
  if (F.bonus) facts.push(`⭐ ${F.bonus}× Bonus – mehr gemacht als geplant`);
  for (const x of F.streaks) facts.push(`🔥 ${x.r.name}: ${x.s.n}× in Folge`);
  c.font = `500 40px ${sans}`; c.fillStyle = '#3d3a33';
  facts.slice(0, 4).forEach((t, i) => c.fillText(t.length > 42 ? t.slice(0, 41) + '…' : t, W / 2, 960 + i * 66));
  c.fillStyle = '#a39a87'; c.font = `600 30px ${sans}`; c.fillText('Zielplaner', W / 2, H - 70);
  return cv;
}
actions['week-share'] = async el => {
  const wk = el.dataset.wk, cv = weekShareCanvas(wk); if (!cv) return;
  const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
  const file = new File([blob], `wochenrueckblick-${wk}.png`, { type:'image/png' });
  try {
    if (navigator.canShare && navigator.canShare({ files:[file] })) { await navigator.share({ files:[file], title:'Mein Wochenrückblick' }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000); toast('📤 Bild heruntergeladen');
};
// Auf „Heute“: sonntags für diese Woche, montags für die letzte (falls noch leer)
function todayReview(k){
  if (k !== todayKey()) return '';
  const wd = wdIdx(parseD(k));
  if (wd === 6) return weekReviewCard(wKey(parseD(k)));
  if (wd === 0) { const lw = wKey(addDays(parseD(k), -7)); if (!(db.reviews || {})[lw]) return weekReviewCard(lw); }
  return '';
}
forms['week-review'] = f => mutate(() => { db.reviews[f.dataset.wk] = f.elements.text.value.trim(); }, 'Rückblick gespeichert ✍️');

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

