/* =========================================================
   Hilfsfunktionen: DOM, Text, Datum
   Alle Datumswerte werden als Schlüssel "JJJJ-MM-TT" gespeichert
   (lokale Zeit, keine Zeitzonen-Fallen).
   ========================================================= */
const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const pad = n => String(n).padStart(2, '0');
const pct = p => p == null ? '–' : Math.round(p * 100) + '%';
const fmtNum = v => (v == null || !isFinite(v)) ? '–' : (Math.round(v * 100) / 100).toLocaleString('de-DE');
// "10.000" → 10000 (Tausenderpunkt), "2,5" und "2.5" → 2.5
const parseNum = s => {
  s = String(s ?? '').trim();
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '');
  s = s.replace(',', '.');
  return s === '' ? NaN : Number(s);
};

// Zeiten/Pace: "5:30" → 330 s, "1:45:00" → 6300 s, "5" → 300 s (Minuten)
function parseTime(s){
  s = String(s ?? '').trim().replace(',', '.'); if (!s) return NaN;
  if (s.includes(':')) { const p = s.split(':').map(Number); return p.some(isNaN) ? NaN : p.reduce((a, b) => a * 60 + b, 0); }
  return Number(s) * 60;
}
function fmtTime(sec){
  if (sec == null || !isFinite(sec)) return '–'; sec = Math.round(sec);
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

const MONTHS =['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
const MONTHS_SHORT = ['Jan','Feb','Mär','Apr','Mai','Jun','Jul','Aug','Sep','Okt','Nov','Dez'];
const WD  = ['Sonntag','Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag'];
const WDS = ['Mo','Di','Mi','Do','Fr','Sa','So'];

const today    = () => new Date();
const dKey     = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const mKey     = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const todayKey = () => dKey(today());
const parseD   = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d || 1); };
const addDays  = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const addDaysKey = (k, n) => dKey(addDays(parseD(k), n));
const daysBetween = (a, b) => Math.round((parseD(b) - parseD(a)) / 864e5);   // b - a in Tagen
const wdIdx    = d => (d.getDay() + 6) % 7;                                     // 0 = Montag
function monday(d){ const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - wdIdx(x)); return x; }
function isoWeek(d){
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  return { y, w: Math.ceil(((t - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7) };
}
const wKey = d => { const { y, w } = isoWeek(d); return `${y}-W${pad(w)}`; };
function weekStart(wk){ const [y, w] = wk.split('-W').map(Number); return addDays(monday(new Date(y, 0, 4)), (w - 1) * 7); }
const weekDays = wk => { const s = weekStart(wk); return [0,1,2,3,4,5,6].map(i => dKey(addDays(s, i))); };
const monthDays = mk => { const [y, m] = mk.split('-').map(Number); return new Date(y, m, 0).getDate(); };

const longDate  = k => { const d = parseD(k); return `${WD[d.getDay()]}, ${d.getDate()}. ${MONTHS[d.getMonth()]}`; };
const shortDate = k => { const d = parseD(k); return `${WDS[wdIdx(d)]}, ${d.getDate()}.${d.getMonth() + 1}.`; };
const weekLabel = wk => { const s = weekStart(wk), e = addDays(s, 6); return `KW ${+wk.split('-W')[1]} · ${s.getDate()}.${s.getMonth() + 1}. – ${e.getDate()}.${e.getMonth() + 1}.`; };
const monthLabel = mk => { const [y, m] = mk.split('-').map(Number); return `${MONTHS[m - 1]} ${y}`; };

function daysLabel(days){
  const s = [...days].sort().join('');
  if (s === '0123456') return 'Täglich';
  if (s === '01234') return 'Werktags';
  if (s === '56') return 'Am Wochenende';
  return [...days].sort().map(i => WDS[i]).join(' · ');
}
