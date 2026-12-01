/* =========================================================
   App-Kern: Navigation, Rendern, zentrale Ereignisse
   ========================================================= */
const ICONS = {
  today:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  progress: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 3a9 9 0 1 1-9 9"/><path d="M12 7.5a4.5 4.5 0 1 1-4.5 4.5"/></svg>',
  sprints:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></svg>',
  more:     '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5.5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="18.5" cy="12" r="1.7"/></svg>',
};
const NAV = [['today','Heute'], ['calendar','Kalender'], ['progress','Fortschritt'], ['sprints','Sprints'], ['more','Mehr']];
const NAV_PARENT = { history:'more', year:'progress' };            // Unterseiten markieren ihren Hauptpunkt

function render(){
  if (typeof tpEnsurePrograms === 'function' && typeof tpData !== 'undefined' && tpData) tpEnsurePrograms();   // Trainingsprogramme aktuell halten (auch nach Cloud-Abgleich)
  clearScoreCache();
  document.documentElement.dataset.theme = ui.theme;
  if (!views[ui.view]) ui.view = 'today';
  const activeNav = NAV_PARENT[ui.view] || ui.view;
  const nav = NAV.map(([k, l]) => `<button class="${activeNav === k ? 'active' : ''}" data-action="nav" data-v="${k}">${ICONS[k]}<span>${l}</span></button>`).join('');
  $('#topNav').innerHTML = nav;
  $('#bottomNav').innerHTML = nav;
  const prevScroll = $('.tl-scroll')?.scrollTop;     // Zeitleiste: Position beim Neuzeichnen behalten
  $('#view').innerHTML = views[ui.view]();
  if (views[ui.view].after) views[ui.view].after(prevScroll);
}

actions['nav'] = el => { ui.view = el.dataset.v; ui.editAmt = null; if (ui.view === 'calendar') ui.calView = 'month'; if (ui.view === 'progress') ui.progDetail = false; if (ui.view === 'today') ui.day = todayKey(); saveUI(); render(); scrollTo({ top:0 }); };
actions['close'] = () => closeModal();

/* ---------- Zentrale Ereignisse ---------- */
document.addEventListener('click', e => {
  if (e.target.classList.contains('modal-back')) return closeModal();
  const el = e.target.closest('[data-action]'); if (!el) return;
  const fn = actions[el.dataset.action];
  if (fn) fn(el, e);
});
document.addEventListener('submit', e => {
  e.preventDefault();
  const fn = forms[e.target.dataset.form];
  if (fn) fn(e.target, e);
});
document.addEventListener('change', e => {
  if (modalOpen && changes[modalOpen] && e.target.closest('#modalRoot')) changes[modalOpen](e.target);
  if (e.target.id === 'importFile' && e.target.files[0]) { importFile(e.target.files[0]); e.target.value = ''; }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (modalOpen) closeModal(); else if (ui.editAmt) { ui.editAmt = null; render(); } return; }
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
  if (typing || modalOpen || e.ctrlKey || e.metaKey || e.altKey) return;
  const n = +e.key;
  if (n >= 1 && n <= NAV.length) { ui.view = NAV[n - 1][0]; saveUI(); render(); return; }
  if (ui.view === 'today') {
    if (e.key === 'ArrowLeft') actions['day-prev']();
    if (e.key === 'ArrowRight') actions['day-next']();
    if (e.key === 'n') { e.preventDefault(); openRoutineModal(null); }
  }
  if (ui.view === 'progress') {
    if (e.key === 'ArrowLeft') progShift(-1);
    if (e.key === 'ArrowRight') progShift(1);
  }
  if (ui.view === 'calendar') {
    if (e.key === 'ArrowLeft') calShift(-1);
    if (e.key === 'ArrowRight') calShift(1);
    if (e.key === 'n') { e.preventDefault(); openEventModal({ date: ui.calDate }); }
    if (e.key === 'a') { e.preventDefault(); openTaskModal({ date: ui.calDate }); }
  }
});
// Wechsel zwischen Handy- und PC-Breite: Kalender-Woche neu aufbauen
let wasNarrow = isNarrow();
addEventListener('resize', () => { const n = isNarrow(); if (n !== wasNarrow) { wasNarrow = n; if (ui.view === 'calendar' && !modalOpen) render(); } });
// Rote „Jetzt“-Linie jede Minute aktualisieren
setInterval(() => {
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
  if (ui.view === 'calendar' && !modalOpen && !document.hidden && !typing) render();
}, 60000);

/* ---------- Neuer Tag, während die App offen ist ---------- */
let lastDay = todayKey();
function checkNewDay(){
  const k = todayKey(); if (k === lastDay) return;
  if (ui.day === lastDay) ui.day = k;
  if (ui.progRef === lastDay) ui.progRef = k;
  if (ui.calDate === lastDay) ui.calDate = k;
  lastDay = k;
  if (modalOpen) { needRender = true; return; }
  render(); toast('Neuer Tag – los geht’s ☀️');
}
setInterval(checkNewDay, 60000);
addEventListener('focus', checkNewDay);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkNewDay(); });

/* ---------- Start ---------- */
render();
initCloud();
// installierbar + offline (nur online über https, nicht als lokale Datei)
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
