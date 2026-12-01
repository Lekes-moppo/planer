/* =========================================================
   Trainingsplaner – Hilfsfunktionen
   Alles mit Präfix "tp", damit es beim Einbau in den Zielplaner
   nicht mit dessen globalen Namen ($, esc, pad …) kollidiert.
   ========================================================= */
const tp$  = (s, r = document) => r.querySelector(s);
const tp$$ = (s, r = document) => [...r.querySelectorAll(s)];
const tpEsc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const tpUid = () => 'tp' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const tpPad = n => String(n).padStart(2, '0');
const tpDateKey = d => `${d.getFullYear()}-${tpPad(d.getMonth() + 1)}-${tpPad(d.getDate())}`;
const tpClock = d => `${tpPad(d.getHours())}:${tpPad(d.getMinutes())}`;

const TP_WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const TP_MON = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

// "2026-12-01" → "Heute", "Gestern" oder "Di, 1. Dez"
function tpDateLabel(k){
  const [y, m, d] = k.split('-').map(Number), dt = new Date(y, m - 1, d);
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const diff = Math.round((t - dt) / 864e5);
  if (diff === 0) return 'Heute';
  if (diff === 1) return 'Gestern';
  return `${TP_WD[dt.getDay()]}, ${d}. ${TP_MON[m - 1]}`;
}

// 45 → "0:45", 125 → "2:05"
const tpFmtClock = sec => { sec = Math.max(0, Math.round(sec)); return `${Math.floor(sec / 60)}:${tpPad(sec % 60)}`; };
// 45 → "45 s", 90 → "1:30 min", 120 → "2 min"
const tpFmtDur = sec => sec < 60 ? `${sec} s` : sec % 60 ? `${tpFmtClock(sec)} min` : `${sec / 60} min`;
// Für die Sprachausgabe: 45 → "45 Sekunden", 60 → "eine Minute", 90 → "eine Minute 30"
function tpSayDur(sec){
  if (sec < 60) return `${sec} Sekunden`;
  const m = Math.floor(sec / 60), s = sec % 60;
  const mm = m === 1 ? 'eine Minute' : `${m} Minuten`;
  return s ? `${mm} ${s}` : mm;
}
