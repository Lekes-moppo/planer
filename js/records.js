/* =========================================================
   Rekorde: Bestwerte über die ganze Zeit
   - längste Serie je Routine, beste Woche / bester Monat,
     längste Folge perfekter Tage, meiste Boni an einem Tag
   - neuer Serien- oder Bonus-Rekord → Konfetti + Hinweis
   Anzeige: Karte „🏆 Deine Rekorde“ auf der Medaillen-Seite
   ========================================================= */

// längste Serie einer Routine (Tage in Folge erledigt; aktuelle Serie mit Joker zählt mit)
function bestStreak(r){
  const tk = todayKey(), end = r.end && r.end < tk ? r.end : tk;
  let best = 0, cur = 0;
  if (curVersion(r).kind !== 'weekly') {
    for (let k = r.start, i = 0; k <= end && i < 3000; k = addDaysKey(k, 1), i++) {
      if (!plannedOn(r, k)) continue;
      if (creditOn(r, k) >= 1) { cur++; if (cur > best) best = cur; } else if (k < tk) cur = 0;
    }
  }
  return Math.max(best, streakOf(r).n);
}
function maxDayBonus(){
  let best = 0, day = null;
  for (const k in db.journal) { const n = dayBonus(k); if (n > best) { best = n; day = k; } }
  return { n:best, day };
}
function allRecords(){
  const tk = todayKey(), first = firstDataDay(), out = {};
  out.streaks = db.routines.map(r => ({ r, n:bestStreak(r) })).filter(x => x.n >= 2).sort((a, b) => b.n - a.n).slice(0, 5);
  // beste Woche / bester Monat (nur abgeschlossene)
  let bw = null, perfectWeeks = 0;
  for (let d = monday(parseD(first)), i = 0; dKey(addDays(d, 6)) < tk && i < 260; d = addDays(d, 7), i++) {
    const wk = wKey(d), s = weekScore(wk).score; if (s == null) continue;
    if (s >= .999) perfectWeeks++;
    if (!bw || s > bw.s) bw = { wk, s };
  }
  out.week = bw; out.perfectWeeks = perfectWeeks;
  let bm = null;
  for (let d = new Date(parseD(first).getFullYear(), parseD(first).getMonth(), 1), i = 0; i < 120; d = new Date(d.getFullYear(), d.getMonth() + 1, 1), i++) {
    const mk = mKey(d); if (mk >= tk.slice(0, 7)) break;
    const s = monthScore(mk).score; if (s != null && (!bm || s > bm.s)) bm = { mk, s };
  }
  out.month = bm;
  // längste Folge perfekter Tage (Tage ohne Plan unterbrechen nicht)
  let run = 0, bestRun = 0, runEnd = null;
  for (let k = first, i = 0; k <= tk && i < 1500; k = addDaysKey(k, 1), i++) {
    const dp = dayProgress(k); if (!dp.total) continue;
    if (dp.p >= .999) { run++; if (run > bestRun) { bestRun = run; runEnd = k; } } else if (k < tk) run = 0;
  }
  out.perfect = { n:bestRun, end:runEnd };
  out.bonus = maxDayBonus();
  return out;
}
function recordsCard(){
  const R = allRecords(), rows = [];
  if (R.streaks.length) rows.push(`<div class="rec-group"><small>🔥 Längste Serien</small>${R.streaks.map(x => `<div class="rec-row"><span>${esc((x.r.emoji ? x.r.emoji + ' ' : '') + x.r.name)}</span><b>${x.n}× in Folge</b></div>`).join('')}</div>`);
  const one = (ic, l, v, sub) => `<div class="rec-tile"><span class="rec-ic">${ic}</span><b>${v}</b><small>${l}${sub ? `<br>${sub}` : ''}</small></div>`;
  const tiles = [
    R.week ? one('📅', 'Beste Woche', pct(R.week.s), weekLabel(R.week.wk)) : '',
    R.month ? one('🗓', 'Bester Monat', pct(R.month.s), monthLabel(R.month.mk)) : '',
    R.perfect.n ? one('💯', 'Perfekte Tage in Folge', R.perfect.n + '×', R.perfect.end ? 'bis ' + shortDate(R.perfect.end) : '') : '',
    R.bonus.n ? one('⭐', 'Meiste Boni an einem Tag', R.bonus.n + '×', shortDate(R.bonus.day)) : '',
    R.perfectWeeks ? one('🏆', 'Wochen mit 100 %', R.perfectWeeks + '×', '') : '',
  ].join('');
  if (!rows.length && !tiles) return '';
  return `<div class="card rec-card"><div class="card-title"><h2>🏆 Deine Rekorde</h2></div>${tiles ? `<div class="rec-tiles">${tiles}</div>` : ''}${rows.join('')}</div>`;
}

// Feiern, wenn ein Rekord fällt
{
  const orig = actions['rt-toggle'];
  actions['rt-toggle'] = el => {
    const r = routineById(el.dataset.id), before = r ? bestStreak(r) : 0;
    orig(el);
    if (!r) return;
    clearScoreCache();
    const n = streakOf(r).n;
    if (n > before && n >= 3) setTimeout(() => { confetti(1.4); toast(`🏆 Neuer Rekord: ${r.name} ${n}× in Folge!`); }, 350);
  };
}
function withBonusRecord(fn){
  return (...a) => {
    const before = maxDayBonus().n;
    fn(...a);
    const now = maxDayBonus().n;
    if (now > before && before >= 1) setTimeout(() => { confetti(1); toast(`⭐ Neuer Bonus-Rekord: ${now}× an einem Tag!`); }, 350);
  };
}
for (const name of ['bonus-add', 'bonus-pick']) if (actions[name]) actions[name] = withBonusRecord(actions[name]);
if (forms['day-bonus']) forms['day-bonus'] = withBonusRecord(forms['day-bonus']);
