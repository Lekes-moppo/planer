/* =========================================================
   Trainingsplaner – Ansichten: Programm-Übersicht, Einstellungen
   (Programmliste steht im Zielplaner unter „Mehr → Trainingsprogramme“,
    der Verlauf sind die erledigten Sport-Termine im Zielplaner.)
   ========================================================= */
const tpProgram = id => tpData.programs.find(p => p.id === id);

tpActions['tp-home'] = () => tpGo('home');                       // = Ebene schließen
tpActions['tp-settings'] = () => { tpUI.backTo = tpUI.view; tpGo('settings'); };

/* ---------- Programm-Übersicht ---------- */
tpViews.program = () => {
  const p = tpProgram(tpUI.programId);
  if (!p) return `${tpTopbar('', 'tp-home')}<main class="tp-main"><div class="tp-empty tp-mt">Dieses Programm gibt es nicht mehr.</div></main>`;
  const ev = tpUI.eventId && typeof evById === 'function' ? evById(tpUI.eventId) : null;
  const sets = p.exercises.reduce((a, e) => a + e.sets, 0);
  const rows = p.exercises.map((e, i) => `
    <li class="tp-ex">
      <span class="tp-ex-icon">${tpExVisual(e, p.emoji)}</span>
      <span class="tp-ex-body"><b>${tpEsc(e.name)}</b>${e.hint ? `<small>${tpEsc(e.hint)}</small>` : ''}</span>
      <span class="tp-ex-amt">${tpExerciseLabel(e)}${e.rest && i < p.exercises.length - 1 ? `<small>Pause ${e.rest} s</small>` : ''}</span>
    </li>`).join('');
  const right = `<span class="tp-top-btns">
      <button class="tp-icon-btn" data-action="tp-settings" aria-label="Stimme und Ablauf">${TP_ICON.gear}</button>
      <button class="tp-icon-btn" data-action="tp-edit" data-id="${p.id}" aria-label="Programm bearbeiten">${TP_ICON.pencil}</button></span>`;
  return `${tpTopbar('', 'tp-home', right)}
  <main class="tp-main tp-has-cta">
    <div class="tp-prog-head">
      <div class="tp-big-emoji">${tpEsc(p.emoji)}</div>
      <h1 class="tp-h1">${tpEsc(p.name)}</h1>
      ${p.notes ? `<p class="tp-sub">${tpEsc(p.notes)}</p>` : ''}
      <div class="tp-stats">
        <span>${TP_ICON.clock} ca. ${tpProgramMinutes(p)} min</span>
        <span>${p.exercises.length} Übungen</span>
        ${sets > p.exercises.length ? `<span>${sets} Sätze</span>` : ''}
      </div>
      ${ev ? `<div class="tp-evinfo">📅 Termin ${typeof shortDate === 'function' ? shortDate(ev.date) : ev.date}${ev.start ? ', ' + tpEsc(ev.start) + ' Uhr' : ''}
          ${typeof exAllDone === 'function' && exAllDone(ev) ? ' · <b>✓ schon erledigt</b>' : ''}
          <button class="tp-link" data-action="tp-ev-details">Details & Notiz</button></div>`
        : `<button class="tp-btn tp-plan" data-action="tp-plan" data-id="${p.id}">📅 Einplanen</button>`}
    </div>
    ${rows ? `<ol class="tp-exlist">${rows}</ol>` : `<div class="tp-empty">Noch keine Übungen. <button class="tp-link" data-action="tp-edit" data-id="${p.id}">Jetzt hinzufügen</button></div>`}
  </main>
  ${rows ? `<div class="tp-cta"><button class="tp-btn tp-primary tp-btn-big" data-action="tp-start" data-id="${p.id}">${TP_ICON.play} Training starten</button></div>` : ''}`;
};

/* ---------- Einstellungen (gelten nur für dieses Gerät) ---------- */
tpViews.settings = () => {
  const s = tpData.settings;
  const voiceOpts = tpVoices.length
    ? tpVoices.map(v => `<option value="${tpEsc(v.name)}" ${tpPickVoice() === v ? 'selected' : ''}>${tpEsc(v.name)} (${tpEsc(v.lang)})</option>`).join('')
    : '<option value="">Standardstimme</option>';
  const opt = (val, label, cur) => `<option value="${val}" ${String(cur) === String(val) ? 'selected' : ''}>${label}</option>`;
  return `${tpTopbar('', 'tp-settings-back', '<span class="tp-icon-btn"></span>')}
  <main class="tp-main">
    <h1 class="tp-h1">Stimme & Ablauf</h1>
    <p class="tp-sub">Diese Einstellungen gelten nur für dieses Gerät.</p>
    <section class="tp-card">
      <h2 class="tp-card-title">Sprachausgabe</h2>
      ${tpHasSpeech() ? '' : '<p class="tp-warn">Dieser Browser kann leider nicht sprechen. Töne und Anzeige funktionieren trotzdem.</p>'}
      <label class="tp-field"><span>Stimme</span>
        <select data-change="tp-set" data-key="voice">${voiceOpts}</select></label>
      ${tpHasSpeech() && !tpVoices.length ? '<p class="tp-hint">Keine deutsche Stimme gefunden. Auf Android: Einstellungen → System → Sprache → Sprachausgabe, dort Deutsch installieren.</p>' : ''}
      <label class="tp-field"><span>Lautstärke <output>${Math.round(s.volume * 100)} %</output></span>
        <input type="range" min="0.2" max="1" step="0.1" value="${s.volume}" data-change="tp-set" data-input="tp-out" data-key="volume" data-fmt="pct"></label>
      <label class="tp-field"><span>Sprechtempo <output>${(+s.rate).toFixed(1).replace('.', ',')}×</output></span>
        <input type="range" min="0.7" max="1.4" step="0.1" value="${s.rate}" data-change="tp-set" data-input="tp-out" data-key="rate" data-fmt="x"></label>
      <label class="tp-check"><input type="checkbox" data-change="tp-set" data-key="hints" ${s.hints ? 'checked' : ''}>
        <span><b>Tipps vorlesen</b><small>Kurz nach dem Start einer Übung erklären, worauf es ankommt.</small></span></label>
      <button type="button" class="tp-btn" data-action="tp-voice-test">🔊 Stimme testen</button>
    </section>
    <section class="tp-card">
      <h2 class="tp-card-title">Ablauf</h2>
      <label class="tp-check"><input type="checkbox" data-change="tp-set" data-key="beeps" ${s.beeps ? 'checked' : ''}>
        <span><b>Countdown-Töne</b><small>Piept bei 3, 2, 1 und zum Start jeder Übung.</small></span></label>
      <label class="tp-check"><input type="checkbox" data-change="tp-set" data-key="vibrate" ${s.vibrate ? 'checked' : ''}>
        <span><b>Vibration</b><small>Kurzes Brummen bei jedem Wechsel (nur auf Handys).</small></span></label>
      <label class="tp-field"><span>Vorbereitungszeit vor dem Start</span>
        <select data-change="tp-set" data-key="prepare">${[5, 10, 15, 20].map(n => opt(n, n + ' Sekunden', s.prepare)).join('')}</select></label>
    </section>
  </main>`;
};
tpActions['tp-settings-back'] = () => tpGo(tpUI.backTo && tpUI.backTo !== 'settings' ? tpUI.backTo : 'home');
tpChanges['tp-set'] = el => {
  const k = el.dataset.key;
  let v = el.type === 'checkbox' ? el.checked : el.value;
  if (['volume', 'rate', 'prepare'].includes(k)) v = +v;
  tpData.settings[k] = v; tpSaveSettings();
};
tpChanges['tp-out'] = el => {
  const o = el.closest('label').querySelector('output');
  o.textContent = el.dataset.fmt === 'pct' ? Math.round(el.value * 100) + ' %' : (+el.value).toFixed(1).replace('.', ',') + '×';
};
tpActions['tp-voice-test'] = () => {
  tpAudioUnlock();
  tpSay('Unterarmstütz – 45 Sekunden – los!', true);
  setTimeout(() => tpBeep(), 50);
};

// Stimmen kommen auf manchen Geräten erst später → Einstellungen neu zeichnen
function tpOnVoices(){ if (tpUI.view === 'settings') tpRender(); }
