/* =========================================================
   Trainingsplaner – Sprachausgabe, Töne, Bildschirm wach halten
   Wichtig auf Handys: Die erste Sprach- und Tonausgabe muss direkt
   durch einen Tipp ausgelöst werden → tpAudioUnlock() im Klick aufrufen.
   ========================================================= */
let tpVoices = [];
let tpAudioCtx = null;
let tpWakeLock = null;

const tpHasSpeech = () => 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';

function tpLoadVoices(){
  if (!tpHasSpeech()) return;
  const all = speechSynthesis.getVoices();
  // Deutsche Stimmen zuerst, de-DE vor de-AT/de-CH, lokale (offline) vor Online-Stimmen
  tpVoices = all.filter(v => /^de/i.test(v.lang)).sort((a, b) =>
    (/^de[-_]DE/i.test(b.lang) - /^de[-_]DE/i.test(a.lang)) || (b.localService - a.localService) || a.name.localeCompare(b.name));
}
if (tpHasSpeech()) {
  tpLoadVoices();
  speechSynthesis.addEventListener?.('voiceschanged', () => { tpLoadVoices(); if (typeof tpOnVoices === 'function') tpOnVoices(); });
}
function tpPickVoice(){
  const want = tpData.settings.voice;
  return tpVoices.find(v => v.name === want) || tpVoices[0] || null;
}

/* Text sprechen. interrupt: laufende Ansage abbrechen (für zeitkritische Ansagen wie „los!“) */
function tpSay(text, interrupt = false){
  if (!tpHasSpeech() || !text) return;
  const s = tpData.settings;
  if (interrupt) speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'de-DE';
  const v = tpPickVoice(); if (v) u.voice = v;
  u.volume = Math.min(1, Math.max(0, +s.volume));
  u.rate = Math.min(1.6, Math.max(0.6, +s.rate));
  speechSynthesis.speak(u);
}
function tpSayStop(){ if (tpHasSpeech()) speechSynthesis.cancel(); }

/* ---------- Töne (Web Audio) ---------- */
function tpAudioUnlock(){
  try {
    if (!tpAudioCtx) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) tpAudioCtx = new AC(); }
    if (tpAudioCtx && tpAudioCtx.state === 'suspended') tpAudioCtx.resume();
  } catch (e) {}
  // Leere Ansage im Tipp „schaltet“ die Sprachausgabe auf manchen Handys frei
  if (tpHasSpeech() && !tpAudioUnlock.done) { tpAudioUnlock.done = true; const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); }
}
// kurzer Piep; high = langer, hoher Ton für „jetzt geht's los“
function tpBeep(high = false){
  if (!tpData.settings.beeps || !tpAudioCtx) return;
  try {
    const t = tpAudioCtx.currentTime, o = tpAudioCtx.createOscillator(), g = tpAudioCtx.createGain();
    const len = high ? 0.42 : 0.14, vol = 0.35 * Math.max(0.2, +tpData.settings.volume);
    o.type = 'sine'; o.frequency.value = high ? 1320 : 880;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(tpAudioCtx.destination);
    o.start(t); o.stop(t + len + 0.02);
  } catch (e) {}
}

/* ---------- Vibration (Android) ---------- */
function tpVibrate(pattern){
  if (tpData.settings.vibrate && navigator.vibrate) { try { navigator.vibrate(pattern); } catch (e) {} }
}

/* ---------- Bildschirm anlassen, solange trainiert wird ---------- */
async function tpWakeOn(){
  try { if ('wakeLock' in navigator && !tpWakeLock) { tpWakeLock = await navigator.wakeLock.request('screen'); tpWakeLock.addEventListener('release', () => { tpWakeLock = null; }); } } catch (e) {}
}
function tpWakeOff(){ try { tpWakeLock?.release(); } catch (e) {} tpWakeLock = null; }
// Nach dem Zurückkehren in die App wird die Sperre vom Browser aufgehoben → neu anfordern
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && typeof tpRun !== 'undefined' && tpRun && !tpRun.finished) tpWakeOn(); });
