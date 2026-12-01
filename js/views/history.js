/* =========================================================
   „Mehr → Historie“: alle Ergebnisse auf einen Blick
   Kreise der Wochen / Monate / Jahre nebeneinander, gruppiert nach
   Monat bzw. Jahr. Beim Öffnen ist so gescrollt, dass die letzten
   Ergebnisse bis zum aktuellen Zeitraum zu sehen sind – kommende
   (noch leere) Zeiträume liegen darunter.
   ========================================================= */
const HMODES = { week:'Wochen', month:'Monate', year:'Jahre' };
// Medaillen für abgeschlossene Zeiträume
const MEDALS = { gold:'Gold', silver:'Silber', bronze:'Bronze' };
const medalOf = p => p >= .85 ? 'gold' : p >= .5 ? 'silver' : 'bronze';
const medal = (p, size) => `<span class="medal ${medalOf(p)}" style="--s:${size}px" title="${MEDALS[medalOf(p)]}"><span class="rib"></span><span class="disc"><b>${pct(p)}</b></span></span>`;

// Frühester Tag mit Daten (Routinenstart, Einträge, Termine, Aufgaben)
function firstDataDay(){
  const keys = [...db.routines.map(r => r.start), ...Object.keys(db.log), ...db.events.map(e => e.date), ...db.tasks.map(t => t.date)].filter(Boolean).sort();
  return keys[0] || todayKey();
}

function historyItems(mode){
  const tk = todayKey(), first = firstDataDay(), now = parseD(tk);
  const items = [];
  if (mode === 'week') {
    const curWk = wKey(now);
    let s = monday(parseD(first));
    const minS = addDays(monday(now), -7 * 103);                    // höchstens 2 Jahre zurück
    if (s < minS) s = minS;
    if (s > monday(now)) s = monday(now);
    for (let d = s, g = 0; g < 130; d = addDays(d, 7), g++) {
      const wk = wKey(d), st = weekScore(wk), e = addDays(d, 6);
      items.push({ key:wk, ref:dKey(d), group:`${MONTHS[d.getMonth()]} ${d.getFullYear()}`, title:`KW ${+wk.split('-W')[1]}`,
        sub:`${d.getDate()}.${d.getMonth() + 1}. – ${e.getDate()}.${e.getMonth() + 1}.`, st, isNow: wk === curWk, future: dKey(d) > tk });
      if (dKey(d) > tk && items.filter(i => i.future).length >= 8) break;   // 8 kommende Wochen
    }
  } else if (mode === 'month') {
    const fd = parseD(first);
    let d = new Date(fd.getFullYear(), fd.getMonth(), 1);
    const min = new Date(now.getFullYear() - 3, now.getMonth(), 1);
    if (d < min) d = min;
    if (d > now) d = new Date(now.getFullYear(), now.getMonth(), 1);
    for (let g = 0; g < 60; g++, d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
      const mk = mKey(d), st = monthScore(mk);
      items.push({ key:mk, ref:mk + '-01', group:String(d.getFullYear()), title:MONTHS[d.getMonth()], sub:String(d.getFullYear()),
        st, isNow: mk === mKey(now), future: mk > mKey(now) });
      if (mk > mKey(now) && items.filter(i => i.future).length >= 6) break;  // 6 kommende Monate
    }
  } else {
    const y0 = Math.min(+first.slice(0, 4), now.getFullYear());
    for (let y = y0; y <= now.getFullYear() + 2; y++) {
      const st = yearScore(String(y));
      items.push({ key:String(y), ref:`${y}-01-01`, group:'', title:String(y), sub:'', st, isNow: y === now.getFullYear(), future: y > now.getFullYear() });
    }
  }
  return items;
}

views.history = () => {
  const m = ui.histMode in HMODES ? ui.histMode : 'week', col = PMODES[m][1];
  const items = historyItems(m), past = items.filter(i => !i.future && i.st.score != null);
  const avgAll = past.length ? past.reduce((a, i) => a + i.st.score, 0) / past.length : null;
  const best = past.length ? past.reduce((a, i) => i.st.score > a.st.score ? i : a) : null;
  const won = past.filter(i => !i.isNow), cnt = t => won.filter(i => medalOf(i.st.score) === t).length;
  let html = `<button class="link" data-action="nav" data-v="more" style="margin-bottom:12px">← Mehr</button>
    <div class="view-head"><div><h1>Medaillen</h1><div class="sub">Jeder abgeschlossene Zeitraum bringt eine Medaille: ab 85 % Gold, ab 50 % Silber, darunter Bronze</div></div>
      <div class="seg2" style="margin-left:auto">${Object.entries(HMODES).map(([k, l]) => `<button class="${k === m ? 'on' : ''}" data-action="hist-mode" data-m="${k}">${l}</button>`).join('')}</div></div>
    ${won.length ? `<div class="medal-sum">${['gold', 'silver', 'bronze'].map(t => `<span class="ms ${t}"><i class="mdl ${t}"></i><b>${cnt(t)}×</b> ${MEDALS[t]}</span>`).join('')}</div>` : ''}
    ${past.length ? `<div class="hg-stats"><span>Ø <b>${pct(avgAll)}</b></span><span>Bestes Ergebnis <b>${pct(best.st.score)}</b> · ${best.title}${m === 'week' ? ` (${best.sub})` : ''}</span>
      ${past.some(i => i.st.score >= .999) ? `<span>🏆 ${past.filter(i => i.st.score >= .999).length}× 100 %</span>` : ''}</div>` : ''}`;
  let groups = '', cur = null;
  for (const it of items) {
    if (it.group !== cur) { if (cur !== null) groups += `</div></div>`; cur = it.group; groups += `<div class="hg-group">${it.group ? `<div class="hg-title">${it.group}</div>` : ''}<div class="hg-grid">`; }
    groups += `<button class="hg-item ${it.isNow ? 'is-now' : ''} ${it.future ? 'future' : ''}" data-action="goto-period" data-m="${m}" data-d="${it.ref}" title="Im Fortschritt öffnen">
      ${!it.isNow && !it.future && it.st.score != null ? medal(it.st.score, m === 'year' ? 110 : 84)
        : ring(it.st.score, col, m === 'year' ? 110 : 84, m === 'year' ? 11 : 8, '', it.isNow ? it.st.expected : null)}
      <b>${it.title}</b>${m !== 'year' ? `<small>${it.isNow ? 'aktuell' : it.sub}</small>` : `<small>${it.isNow ? 'aktuell' : ''}</small>`}</button>`;
  }
  if (cur !== null) groups += `</div></div>`;
  return html + recordsCard() + `<div class="hg-wrap" data-mode="${m}">${groups}</div>
    <p class="hint" style="text-align:center;margin-top:12px">↓ Weiter unten: kommende ${HMODES[m]} · Antippen öffnet den Zeitraum im Fortschritt</p>`;
};
// Beim Öffnen so scrollen, dass der aktuelle Zeitraum unten im Bild ist
views.history.after = () => {
  const wrap = $('.hg-wrap'), now = $('.hg-item.is-now'); if (!wrap || !now) return;
  const top = now.getBoundingClientRect().bottom - wrap.getBoundingClientRect().top + wrap.scrollTop;
  wrap.scrollTop = Math.max(0, top - wrap.clientHeight + 24);
};
actions['hist-mode'] = el => { ui.histMode = el.dataset.m; saveUI(); render(); };
actions['open-history'] = el => { ui.view = 'history'; if (el.dataset.m) ui.histMode = el.dataset.m; saveUI(); render(); scrollTo({ top:0 }); };
