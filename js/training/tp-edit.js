/* =========================================================
   Trainingsplaner – Programme anlegen und bearbeiten
   Bearbeitet wird eine Kopie (tpUI.draft). Erst „Speichern“
   übernimmt sie in tpData.programs.
   ========================================================= */
const TP_EMOJIS = ['💪', '🔥', '🧘', '🏃', '🦵', '🏋️', '🤸', '⚡', '🌅', '🎯', '❤️', '🧠'];

function tpEditStart(p, isNew){
  tpUI.draft = JSON.parse(JSON.stringify(p));
  tpUI.draftOrig = isNew ? '' : JSON.stringify(p);
  tpUI.draftNew = isNew;
  tpGo('edit');
}
tpActions['tp-edit'] = el => { const p = tpProgram(el.dataset.id); if (p) tpEditStart(p, false); };
tpActions['tp-new'] = () => tpEditStart({ ...tpNormProgram({ emoji:'💪', exercises:[] }), name:'' }, true);

tpViews.edit = () => {
  const d = tpUI.draft; if (!d) { tpUI.view = 'home'; return tpViews.home(); }
  const rows = d.exercises.map((e, i) => `
    <li class="tp-edrow">
      <button type="button" class="tp-edrow-main" data-action="tp-ex-edit" data-i="${i}">
        <span class="tp-ex-icon">${tpExVisual(e, d.emoji)}</span>
        <span class="tp-ex-body"><b>${tpEsc(e.name)}</b><small>${tpExerciseLabel(e)}${e.rest ? ` · Pause ${e.rest} s` : ''}</small></span>
      </button>
      <span class="tp-edrow-move">
        <button type="button" data-action="tp-ex-move" data-i="${i}" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="nach oben">${TP_ICON.up}</button>
        <button type="button" data-action="tp-ex-move" data-i="${i}" data-d="1" ${i === d.exercises.length - 1 ? 'disabled' : ''} aria-label="nach unten">${TP_ICON.down}</button>
      </span>
    </li>`).join('');
  return `${tpTopbar(d.name ? tpEsc(d.name) : 'Neues Programm', 'tp-draft-cancel', '<span class="tp-icon-btn"></span>')}
  <main class="tp-main tp-has-cta">
    <section class="tp-card tp-mt0">
      <div class="tp-ed-head">
        <input class="tp-ed-emoji" name="emoji" value="${tpEsc(d.emoji)}" maxlength="4" aria-label="Emoji" data-input="tp-draft" data-key="emoji">
        <label class="tp-field tp-grow"><span>Name</span>
          <input name="name" value="${tpEsc(d.name)}" placeholder="z. B. Rücken am Abend" data-input="tp-draft" data-key="name" autocomplete="off"></label>
      </div>
      <div class="tp-picks">${TP_EMOJIS.map(x => `<button type="button" class="${x === d.emoji ? 'on' : ''}" data-action="tp-draft-emoji" data-e="${x}">${x}</button>`).join('')}</div>
      <label class="tp-field"><span>Beschreibung (freiwillig)</span>
        <textarea name="notes" rows="2" placeholder="Worum geht es in diesem Programm?" data-input="tp-draft" data-key="notes">${tpEsc(d.notes)}</textarea></label>
    </section>
    <div class="tp-section"><span>Übungen</span><span class="tp-muted">${d.exercises.length ? `ca. ${tpProgramMinutes(d)} min` : ''}</span></div>
    ${rows ? `<ol class="tp-exlist tp-edlist">${rows}</ol>` : ''}
    <button class="tp-add" data-action="tp-ex-edit" data-i="-1">${TP_ICON.plus} Übung hinzufügen</button>
    ${tpUI.draftNew ? '' : `<div class="tp-ed-foot">
      <button class="tp-btn tp-ghost" data-action="tp-prog-copy">Kopie anlegen</button>
      <button class="tp-btn tp-ghost tp-del" data-action="tp-prog-del">${TP_ICON.trash} Programm löschen</button></div>`}
  </main>
  <div class="tp-cta"><button class="tp-btn tp-primary tp-btn-big" data-action="tp-draft-save">Speichern</button></div>`;
};

tpChanges['tp-draft'] = el => {
  tpUI.draft[el.dataset.key] = el.value;
  if (el.dataset.key === 'name') tp$('.tp-top-title').textContent = el.value || 'Neues Programm';
  if (el.dataset.key === 'emoji') tp$$('.tp-picks button').forEach(b => b.classList.toggle('on', b.dataset.e === el.value));
};
tpActions['tp-draft-emoji'] = el => {
  tpUI.draft.emoji = el.dataset.e;
  tp$('.tp-ed-emoji').value = el.dataset.e;
  tp$$('.tp-picks button').forEach(b => b.classList.toggle('on', b === el));
};
tpActions['tp-ex-move'] = el => {
  const a = tpUI.draft.exercises, i = +el.dataset.i, j = i + +el.dataset.d;
  if (j < 0 || j >= a.length) return;
  [a[i], a[j]] = [a[j], a[i]];
  tpRender();
};

const tpDraftChanged = () => JSON.stringify(tpUI.draft) !== tpUI.draftOrig;
function tpDraftLeave(){
  const d = tpUI.draft; tpUI.draft = null;
  tpGo(!tpUI.draftNew && tpProgram(d.id) ? 'program' : 'home', { programId: d.id });
}
tpActions['tp-draft-cancel'] = async () => {
  if (tpDraftChanged() && !(tpUI.draftNew && !tpUI.draft.name && !tpUI.draft.exercises.length)
      && !await tpAsk('Änderungen verwerfen?', 'Was du hier geändert hast, wird nicht gespeichert.', 'Verwerfen', true, 'Weiter bearbeiten')) return;
  tpDraftLeave();
};
tpActions['tp-draft-save'] = () => {
  const d = tpUI.draft;
  d.name = d.name.trim(); d.emoji = d.emoji.trim() || '💪';
  if (!d.name) { tpToast('Bitte gib dem Programm einen Namen'); tp$('input[name=name]').focus(); return; }
  if (!d.exercises.length) { tpToast('Bitte füge mindestens eine Übung hinzu'); return; }
  const p = tpNormProgram(d), i = tpData.programs.findIndex(x => x.id === p.id);
  const oldName = i >= 0 ? tpData.programs[i].name : null;
  if (i >= 0) tpData.programs[i] = p; else tpData.programs.push(p);
  tpOnProgramSaved(p, oldName);            // eingeplante Termine nachziehen (tp-bridge.js)
  tpSave();
  tpUI.draft = null;
  tpGo('program', { programId: p.id });
  tpToast('Programm gespeichert ✓');
};
tpActions['tp-prog-del'] = async () => {
  const d = tpUI.draft;
  if (!await tpAsk(`„${d.name || 'Programm'}“ löschen?`, 'Bereits eingeplante Trainings bleiben mit ihren Übungen erhalten.', 'Löschen', true)) return;
  tpData.programs = tpData.programs.filter(p => p.id !== d.id);
  tpOnProgramDeleted(d.id);
  tpSave(); tpUI.draft = null;
  tpGo('home'); tpToast('Programm gelöscht');
};
tpActions['tp-prog-copy'] = async () => {
  if (tpDraftChanged() && !await tpAsk('Ungespeicherte Änderungen?', 'Die Kopie wird vom gespeicherten Stand angelegt. Deine Änderungen hier gehen verloren.', 'Kopie anlegen')) return;
  const orig = tpProgram(tpUI.draft.id); if (!orig) return;
  const c = JSON.parse(JSON.stringify(orig));
  c.id = tpUid(); c.name = orig.name + ' (Kopie)'; c.createdAt = Date.now();
  c.exercises.forEach(e => { e.id = tpUid(); });
  tpEditStart(c, true);
};

/* ---------- Einzelne Übung (Fenster von unten) ---------- */
tpActions['tp-ex-edit'] = el => {
  const i = +el.dataset.i, d = tpUI.draft;
  const e = i >= 0 ? d.exercises[i] : { ...tpNormExercise({ duration:30, rest:15 }), name:'' };
  tpUI.exIndex = i;
  const autoFig = tpGuessFigure(e.name);
  const figOpt = (val, inner, label) => `<label class="tp-figopt"><input type="radio" name="figure" value="${val}" data-change="tp-fig-pick" ${e.figure === val ? 'checked' : ''}><span>${inner}<small>${label}</small></span></label>`;
  const figs = figOpt('', `<span class="tp-auto-prev">${autoFig ? tpFigure(autoFig) : '<span class="tp-emoji">✨</span>'}</span>`, 'Automatisch')
    + Object.entries(TP_FIGS).map(([k, F]) => figOpt(k, tpFigure(k), F.name)).join('')
    + figOpt('none', `<span class="tp-emoji">${tpEsc(e.icon || d.emoji)}</span>`, 'Nur Emoji');
  const f = tpSheetOpen(`
    <div class="tp-sheet-head"><h2>${i >= 0 ? 'Übung bearbeiten' : 'Neue Übung'}</h2>
      <button type="button" class="tp-icon-btn" data-action="tp-sheet-close" aria-label="Schließen">${TP_ICON.close}</button></div>
    <label class="tp-field"><span>Name</span>
      <input name="name" value="${tpEsc(e.name)}" list="tp-lib" placeholder="z. B. Kniebeugen" autocomplete="off" data-input="tp-ex-name"></label>
    <datalist id="tp-lib">${Object.values(TP_FIGS).map(F => `<option value="${tpEsc(F.name)}">`).join('')}</datalist>
    <div class="tp-seg" role="radiogroup" aria-label="Art">
      <label><input type="radio" name="type" value="time" ${e.type === 'time' ? 'checked' : ''}><span>⏱ Nach Zeit</span></label>
      <label><input type="radio" name="type" value="reps" ${e.type === 'reps' ? 'checked' : ''}><span>🔢 Wiederholungen</span></label>
    </div>
    <div class="tp-grid2">
      <div class="tp-field tp-only-time"><span>Dauer</span>${tpStepper('duration', e.duration, 5, 5, 600, 's')}</div>
      <div class="tp-field tp-only-reps"><span>Wiederholungen</span>${tpStepper('reps', e.reps, 1, 1, 200, '')}</div>
      <div class="tp-field"><span>Sätze</span>${tpStepper('sets', e.sets, 1, 1, 20, '')}</div>
      <div class="tp-field"><span>Pause danach</span>${tpStepper('rest', e.rest, 5, 0, 600, 's')}</div>
      <label class="tp-check tp-check-box"><input type="checkbox" name="sides" ${e.sides ? 'checked' : ''}>
        <span><b>Je Seite</b><small>erst links, dann rechts</small></span></label>
    </div>
    <label class="tp-field"><span>Tipp zur Ausführung <small class="tp-muted">(wird während der Übung vorgelesen)</small></span>
      <textarea name="hint" rows="2" placeholder="z. B. Rücken gerade, ruhig atmen">${tpEsc(e.hint)}</textarea></label>
    <div class="tp-field"><span>Figur</span><div class="tp-figs">${figs}</div></div>
    <label class="tp-field tp-only-none"><span>Emoji</span><input name="icon" value="${tpEsc(e.icon)}" maxlength="4" placeholder="${tpEsc(d.emoji)}"></label>
    <div class="tp-sheet-btns">
      ${i >= 0 ? `<button type="button" class="tp-btn tp-ghost tp-del" data-action="tp-ex-del">${TP_ICON.trash} Löschen</button>` : '<span></span>'}
      <button type="submit" class="tp-btn tp-primary">${i >= 0 ? 'Übernehmen' : 'Hinzufügen'}</button>
    </div>`, 'tp-ex-save');
  if (i < 0) setTimeout(() => f.elements.name.focus(), 60);
};

// Beim Tippen des Namens: passende Figur zeigen, Tipp und „je Seite“ vorschlagen
tpChanges['tp-ex-name'] = el => {
  const f = el.form, key = tpGuessFigure(el.value);
  const prev = f.querySelector('.tp-auto-prev');
  if (prev) prev.innerHTML = key ? tpFigure(key) : '<span class="tp-emoji">✨</span>';
  const lib = Object.values(TP_FIGS).find(F => F.name.toLowerCase() === el.value.trim().toLowerCase());
  if (lib) {
    if (!f.elements.hint.value.trim()) f.elements.hint.value = lib.hint;
    f.elements.sides.checked = !!lib.sides;
  }
};

// Figur gewählt, aber noch kein Name: Name, Tipp und „je Seite“ von der Vorlage übernehmen
tpChanges['tp-fig-pick'] = el => {
  const F = TP_FIGS[el.value], f = el.form; if (!F || f.elements.name.value.trim()) return;
  f.elements.name.value = F.name;
  if (!f.elements.hint.value.trim()) f.elements.hint.value = F.hint;
  f.elements.sides.checked = !!F.sides;
  tpToast(`„${F.name}“ übernommen`);
};

tpForms['tp-ex-save'] = f => {
  const v = n => f.elements[n].value;
  const name = v('name').trim();
  if (!name) { f.elements.name.focus(); tpToast('Bitte gib der Übung einen Namen'); return; }
  const d = tpUI.draft, i = tpUI.exIndex;
  const e = tpNormExercise({
    id: i >= 0 ? d.exercises[i].id : undefined, name,
    type: f.querySelector('input[name=type]:checked').value,
    duration: +v('duration'), reps: +v('reps'), sets: +v('sets'), rest: +v('rest'),
    sides: f.elements.sides.checked, hint: v('hint').trim(), icon: v('icon').trim(),
    figure: f.querySelector('input[name=figure]:checked')?.value || '',
  });
  if (i >= 0) d.exercises[i] = e; else d.exercises.push(e);
  tpSheetClose(); tpRender();
};
tpActions['tp-ex-del'] = async () => {
  const d = tpUI.draft, e = d.exercises[tpUI.exIndex];
  if (!await tpAsk(`„${e.name}“ entfernen?`, '', 'Entfernen', true)) return;
  d.exercises.splice(tpUI.exIndex, 1);
  tpSheetClose(); tpRender();
};
