/* =========================================================
   Trainingsplaner – Oberflächen-Kern
   Register wie im Zielplaner (dort actions/forms/views):
     Klick auf [data-action="tp-x"]   → tpActions['tp-x'](el, event)
     Absenden von <form data-form="tp-y"> → tpForms['tp-y'](form, event)
     Änderung an [data-change="tp-z"] → tpChanges['tp-z'](el, event)
     tpViews.name() liefert das HTML einer Ansicht.
   Alle Namen beginnen mit "tp-", damit sie sich beim Zusammenlegen nicht
   mit denen des Zielplaners überschneiden.
   ========================================================= */
const tpActions = {}, tpForms = {}, tpChanges = {}, tpViews = {};
const tpUI = { view:null, programId:null, eventId:null };

/* Im Zielplaner liegt der Trainingsplaner als Vollbild-Ebene (#tp-app) über der App.
   tpOpen()/tpClose() stehen in tp-bridge.js. tpGo('home') schließt die Ebene. */
function tpRoot(){ return tp$('#tp-app'); }
const tpIsOpen = () => !!tpRoot() && !tpRoot().hidden;

// Hell/Dunkel wie im Zielplaner
function tpApplyTheme(){
  const dark = (typeof ui !== 'undefined' ? ui.theme : document.documentElement.dataset.theme) === 'dark';
  tpRoot().dataset.theme = dark ? 'dark' : 'light';
}

function tpRender(){
  if (!tpIsOpen() || !tpViews[tpUI.view]) return;
  tpApplyTheme();
  const root = tpRoot();
  root.className = 'tp-app tp-view-' + tpUI.view;
  root.innerHTML = tpViews[tpUI.view]();
  tpViews[tpUI.view].after?.();
}

function tpGo(view, extra = {}){
  if (view === 'home') return tpClose();
  Object.assign(tpUI, extra, { view });
  tpRender();
  tpRoot().scrollTop = 0;
}

/* ---------- Ereignisse (Event-Delegation) ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]'); if (!el || !el.closest('#tp-app, .tp-ask-back, .tp-sheet-back')) return;
  const fn = tpActions[el.dataset.action];
  if (fn) fn(el, e);
});
document.addEventListener('submit', e => {
  const fn = tpForms[e.target.dataset.form]; if (!fn) return;
  e.preventDefault(); fn(e.target, e);
});
document.addEventListener('change', e => {
  const el = e.target.closest('[data-change]'); if (!el) return;
  const fn = tpChanges[el.dataset.change]; if (fn) fn(el, e);
});
document.addEventListener('input', e => {
  const el = e.target.closest('[data-input]'); if (!el) return;
  const fn = tpChanges[el.dataset.input]; if (fn) fn(el, e);
});

/* ---------- Rückfrage (statt confirm), liefert Promise<true|false> ---------- */
function tpAsk(question, text = '', ok = 'OK', danger = false, cancel = 'Abbrechen'){
  tp$('.tp-ask-back')?.remove();
  const back = document.createElement('div');
  back.className = 'tp-ask-back'; back.dataset.theme = tpRoot().dataset.theme;
  back.innerHTML = `<div class="tp-ask" role="alertdialog" aria-modal="true"><h3>${tpEsc(question)}</h3>${text ? `<p>${tpEsc(text)}</p>` : ''}
    <div class="tp-ask-btns"><button type="button" class="tp-btn tp-ghost" data-a="0">${tpEsc(cancel)}</button>
    <button type="button" class="tp-btn ${danger ? 'tp-danger' : 'tp-primary'}" data-a="1">${tpEsc(ok)}</button></div></div>`;
  document.body.appendChild(back);
  return new Promise(res => {
    back.addEventListener('click', e => {
      const b = e.target.closest('[data-a]');
      if (b || e.target === back) { back.remove(); res(!!b && b.dataset.a === '1'); }
    });
  });
}

/* ---------- Fenster von unten (für Übung bearbeiten) ---------- */
function tpSheetOpen(html, formName){
  tpSheetClose();
  const back = document.createElement('div');
  back.className = 'tp-sheet-back'; back.dataset.theme = tpRoot().dataset.theme;
  back.innerHTML = `<form class="tp-sheet" data-form="${formName}" novalidate>${html}</form>`;
  back.addEventListener('click', e => { if (e.target === back) tpSheetClose(); });
  document.body.appendChild(back);
  return back.firstElementChild;
}
function tpSheetClose(){ tp$('.tp-sheet-back')?.remove(); }
const tpSheetIsOpen = () => !!tp$('.tp-sheet-back');
tpActions['tp-sheet-close'] = () => tpSheetClose();

/* Zahlenfeld mit − / + (data-name = Feldname, data-d = Schrittweite) */
function tpStepper(name, value, step, min, max, unit){
  return `<div class="tp-stepper">
    <button type="button" data-action="tp-step" data-name="${name}" data-d="${-step}" aria-label="weniger">−</button>
    <input type="number" inputmode="numeric" name="${name}" value="${value}" min="${min}" max="${max}" step="1">
    ${unit ? `<span class="tp-unit">${unit}</span>` : ''}
    <button type="button" data-action="tp-step" data-name="${name}" data-d="${step}" aria-label="mehr">+</button></div>`;
}
tpActions['tp-step'] = el => {
  const inp = el.closest('form, .tp-app').querySelector(`input[name="${el.dataset.name}"]`); if (!inp) return;
  const d = +el.dataset.d, min = +inp.min, max = +inp.max;
  let v = (+inp.value || 0) + d;
  if (Math.abs(d) > 1) v = Math.round(v / Math.abs(d)) * Math.abs(d);     // auf 5er runden
  inp.value = Math.min(max, Math.max(min, v));
  inp.dispatchEvent(new Event('input', { bubbles:true }));
};

let tpToastT;
function tpToast(msg){
  let t = tp$('.tp-toast');
  if (!t) { t = document.createElement('div'); t.className = 'tp-toast'; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('show');
  clearTimeout(tpToastT); tpToastT = setTimeout(() => t.classList.remove('show'), 2400);
}

/* ---------- Bausteine ---------- */
const TP_ICON = {
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>',
  pause:'<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6.5" y="5" width="4" height="14" rx="1.3"/><rect x="13.5" y="5" width="4" height="14" rx="1.3"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M17 6.5v11a1 1 0 0 1-1.55.83L8 13.2V17a1 1 0 0 1-2 0V7a1 1 0 0 1 2 0v3.8l7.45-5.13A1 1 0 0 1 17 6.5z"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 6.5v11a1 1 0 0 0 1.55.83L16 13.2V17a1 1 0 0 0 2 0V7a1 1 0 0 0-2 0v3.8L8.55 5.67A1 1 0 0 0 7 6.5z"/></svg>',
  close:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  check:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
  dumbbell:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/></svg>',
  calendar:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  pencil:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>',
  plus:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  up:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>',
  down:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
  trash:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 7h15M10 11v6M14 11v6M6 7l1 12.5a1.5 1.5 0 0 0 1.5 1.5h7a1.5 1.5 0 0 0 1.5-1.5L18 7M9 7V4.5h6V7"/></svg>',
  clock:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
};

// right: eigenes HTML für rechts (sonst Zahnrad zu den Einstellungen)
function tpTopbar(title, backAction, right){
  const gear = tpUI.view !== 'settings' ? `<button class="tp-icon-btn" data-action="tp-settings" aria-label="Einstellungen">${TP_ICON.gear}</button>` : '<span class="tp-icon-btn"></span>';
  return `<header class="tp-top">
    ${backAction ? `<button class="tp-icon-btn" data-action="${backAction}" aria-label="Zurück">${TP_ICON.back}</button>` : '<div class="tp-logo">◎</div>'}
    <div class="tp-top-title">${title}</div>
    ${right ?? gear}
  </header>`;
}
