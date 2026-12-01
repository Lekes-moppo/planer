/* =========================================================
   Bereich „Mehr“ + Platzhalter für kommende Etappen
   ========================================================= */
views.more = () => {
  const tk = todayKey();
  const act = db.routines.filter(r => !r.end || r.end >= tk).sort(byTime);
  const old = db.routines.filter(r => r.end && r.end < tk);
  const local = location.protocol === 'file:';
  const rtLi = r => { const v = curVersion(r);
    return `<div class="li" style="--c:${r.color}"><span class="ic">${esc(r.emoji || '•')}</span>
      <div class="body"><b>${esc(r.name)}</b><small>${[rhythmLabel(v), r.time, v.amount ? `${fmtNum(v.amount)} ${esc(r.unit)}` : null, v.weight > 1 ? '×' + v.weight : null, r.start > tk ? 'startet ' + shortDate(r.start) : null,
        r.sprintId && sprintById(r.sprintId) ? `${esc(sprintById(r.sprintId).emoji)} ${esc(sprintById(r.sprintId).name)} bis ${shortDate(r.end)}` : null, rtBreakNow(r) ? `⏸ ausgesetzt ${breakText(rtBreakNow(r))}` : null].filter(Boolean).join(' · ')}</small></div>
      ${rtBreakNow(r) ? `<button class="icon-btn" data-action="rt-resume" data-id="${r.id}" title="Fortsetzen">▶</button>` : `<button class="icon-btn" data-action="rt-break" data-id="${r.id}" title="Aussetzen">⏸</button>`}<button class="icon-btn" data-action="rt-edit" data-id="${r.id}" title="Bearbeiten">✎</button></div>`; };

  const ws = weekScore(wKey(today())), ms = monthScore(mKey(today())), ys = yearScore(String(today().getFullYear()));
  const hist = (m, name, st, col) => `<button class="hist-mini" data-action="open-history" data-m="${m}" style="--c:${col}">${ring(st.score, col, 64, 7, '', st.expected)}<span><b>${name}</b><small>${st.score == null ? 'noch nichts' : scoreStatus(st).txt}</small></span></button>`;
  return `<div class="view-head"><div><h1>Mehr</h1><div class="sub">Später-Liste, Medaillen, Routinen, Training und Einstellungen</div></div></div>
    <div class="card"><div class="card-title"><h2>🏅 Medaillen</h2><span class="grow"></span><button class="link" data-action="open-history">Sammlung ansehen →</button></div>
      <div class="hist-minis">${hist('week', 'Diese Woche', ws, 'var(--c-week)')}${hist('month', MONTHS[today().getMonth()], ms, 'var(--c-month)')}${hist('year', 'Jahr ' + today().getFullYear(), ys, 'var(--c-year)')}</div></div>
    ${inboxCard()}
    <div class="card"><div class="card-title"><h2>Routinen</h2><span class="grow"></span><button class="btn sm primary" data-action="rt-new">+ Neue Routine</button></div>
      ${act.length ? `<div class="list">${act.map(rtLi).join('')}</div>` : `<p class="hint">Noch keine Routinen.</p>`}
      ${old.length ? `<div class="section-title" style="margin-top:18px">Beendet<span class="grow"></span></div><div class="list">${old.map(r => `<div class="li archived" style="--c:${r.color}"><span class="ic">${esc(r.emoji || '•')}</span>
        <div class="body"><b>${esc(r.name)}</b><small>beendet am ${shortDate(r.end)}</small></div>
        <button class="icon-btn" data-action="rt-reactivate" data-id="${r.id}" title="Wieder aktivieren">↺</button><button class="icon-btn" data-action="rt-delete" data-id="${r.id}" title="Endgültig löschen">🗑</button></div>`).join('')}</div>` : ''}
    </div>
    ${programsCard()}
    <div class="card"><div class="card-title"><h2>Darstellung</h2></div>
      <div class="seg2" style="width:max-content"><button class="${ui.theme !== 'dark' ? 'on' : ''}" data-action="theme-set" data-t="light">☀️ Hell</button><button class="${ui.theme === 'dark' ? 'on' : ''}" data-action="theme-set" data-t="dark">🌙 Dunkel</button></div></div>
    <div class="card"><div class="card-title"><h2>Konto & Sync</h2></div>
      ${local ? `<p class="hint">Das ist die <b style="color:var(--warn)">Testversion</b> (lokal geöffnete Datei). Cloud und Login sind hier ausgeschaltet, deine echten Daten bleiben unberührt.</p>`
        : `<div class="cloud-row"><span class="hint grow">${typeof session !== 'undefined' && session ? 'Angemeldet als <b style="color:var(--text)">' + esc(session.user.email) + '</b>' : 'Nicht angemeldet'}</span><button class="btn" data-action="cloud">☁ Cloud-Sync</button></div>`}</div>
    <div class="card"><div class="card-title"><h2>Daten</h2></div>
      <div class="cloud-row" style="flex-wrap:wrap"><button class="btn" data-action="export">⤓ Backup herunterladen</button><button class="btn" data-action="import">⤒ Backup einspielen</button>
        <span class="grow"></span><button class="btn danger" data-action="reset-all">Alles zurücksetzen</button></div></div>
`;
};

/* Einstellungen & Daten */
actions['theme-set'] = el => { ui.theme = el.dataset.t; saveUI(); render(); };
actions['export'] = () => {
  const blob = new Blob([JSON.stringify(db, null, 2)], { type:'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `zielplaner-backup-${todayKey()}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000); toast('Backup heruntergeladen');
};
actions['import'] = () => $('#importFile').click();
actions['reset-all'] = async () => {
  if (!await ask('Wirklich ALLES zurücksetzen?\n\nAlle Routinen, Termine, Aufgaben, Sprints, Trainingsprogramme und Einträge werden gelöscht.')) return;
  if (!await ask('Ganz sicher? Das lässt sich nicht rückgängig machen (außer mit einem Backup).')) return;
  db = emptyDb(); save(); render(); toast('Alles zurückgesetzt');
};
async function importFile(file){
  try {
    const d = JSON.parse(await file.text());
    if (!d || d.version !== 2) return toast('Dieses Backup stammt aus einer älteren Version und passt nicht mehr.');
    if (!await ask(`Backup mit ${(d.routines || []).length} Routinen einspielen? Deine aktuellen Daten werden ersetzt.`)) return;
    db = ensureDb(d); save(); render(); toast('Backup eingespielt');
  } catch(e) { toast('Die Datei konnte nicht gelesen werden'); }
}
