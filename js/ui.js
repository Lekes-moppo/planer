/* =========================================================
   Gemeinsame Oberflächen-Bausteine
   - actions / forms / changes: Register, in das sich alle Bereiche eintragen.
     Ein Klick auf [data-action="x"] ruft actions.x(el, event) auf,
     ein Absenden von <form data-form="y"> ruft forms.y(form, event) auf.
   ========================================================= */
const actions = {}, forms = {}, changes = {};
const views = {};             // Bereiche: views.today = () => html
let modalOpen = null;         // Name des offenen Fensters oder null
let needRender = false;

const COLORS = ['#e07a3f','#2f9e6e','#3d7cc9','#d4a020','#c75b7a','#4f9a96','#8c6a4f','#6b7280'];

/* Emoji-Auswahl für alle Fenster: Schnellauswahl + „+“ für die große Liste */
const EMOJI_CATS = [
  ['Sport', '🏃 🚴 🏊 🏋️ 🤸 🧗 ⚽ 🏀 🎾 🏐 🥾 🧘 ⛷️ 🏄 🥊 🤾 🏆 🥇 ⏱️ 🦵'],
  ['Gesundheit', '💪 🥗 🍎 🥦 🥑 💧 😴 🧠 ❤️ 🦷 🚭 🍵 🫁 💊 🛌 🚶 ☀️ 🧴'],
  ['Lernen & Kreatives', '📚 📖 ✍️ 🎓 🗣️ 🌍 🎸 🎹 🥁 🎤 🎨 📷 🎬 💻 🧩 🔬 📝 🧮'],
  ['Arbeit & Finanzen', '💼 💰 📈 🏦 🧾 📊 🚀 🎯 📅 ✅ 📌 🔧 🛠️ 📞 🤑 📦'],
  ['Leben & Familie', '🏠 👪 🤝 💑 👶 🐶 🐱 🌱 🧹 🍳 ✈️ 🗺️ 🏕️ 🎁 ☕ 🚗 🧺 🛒'],
  ['Symbole', '⭐ 🔥 ✨ 💡 🌟 ⚡ 🌈 🌙 💎 🔑 🧭 🎉 🙏 😊 💯 🚩 ⏳ 🔁'],
].map(([n, s]) => [n, s.split(' ')]);
function emojiPicks(quick){
  return `<div class="picks">${quick.map(e => `<button type="button" data-action="emoji-pick" data-e="${e}">${e}</button>`).join('')}
      <button type="button" class="more" data-action="emoji-more" title="Mehr Emojis">+</button></div>
    <div class="emoji-panel" hidden>${EMOJI_CATS.map(([n, list]) => `<div class="ecat">${n}</div><div class="picks">${list.map(e => `<button type="button" data-action="emoji-pick" data-e="${e}">${e}</button>`).join('')}</div>`).join('')}
      <p class="hint" style="margin:10px 0 4px">Nicht dabei? Klick ins Emoji-Feld und drück <b>Windows-Taste + .</b> (Punkt). Dann öffnet sich die Emoji-Auswahl von Windows mit Suche.</p></div>`;
}
actions['emoji-pick'] = el => {
  const inp = $('#modalRoot input[name=emoji]'); if (!inp) return;
  inp.value = el.dataset.e;
  inp.dispatchEvent(new Event('change', { bubbles:true }));          // Fenster übernimmt den Wert
  const p = $('#modalRoot .emoji-panel'); if (p) p.hidden = true;
  $('#modalRoot [data-action=emoji-more]')?.classList.remove('on');
};
actions['emoji-more'] = el => {
  const p = $('#modalRoot .emoji-panel'); if (!p) return;
  p.hidden = !p.hidden; el.classList.toggle('on', !p.hidden);
  if (!p.hidden) $('#modalRoot input[name=emoji]')?.focus();
};

/* Einzelner Ring mit Wert in der Mitte */
function ring(p, col, size = 160, sw = 14, label = '', exp = null){
  const r = (size - sw) / 2, c = 2 * Math.PI * r, cx = size / 2;
  return `<div class="ring-wrap" style="width:${size}px;height:${size}px">
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="var(--track)" stroke-width="${sw}"/>
      <circle class="fg" cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round"
        stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - (p || 0))}" transform="rotate(-90 ${cx} ${cx})" ${!p ? 'opacity="0"' : ''}/>
      ${exp != null ? ringTick(cx, r, sw, exp) : ''}
    </svg>
    <div class="center"><div><b>${pct(p)}</b>${label ? `<small>${label}</small>` : ''}</div></div></div>`;
}
/* Mehrere Ringe ineinander (außen → innen) */
function rings(list, size = 190, sw = 15, gap = 5, centerHtml = ''){
  const cx = size / 2; let r = (size - sw) / 2, svg = '';
  for (const it of list) {
    const c = 2 * Math.PI * r;
    svg += `<circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="var(--track)" stroke-width="${sw}"/>
      <circle class="fg" cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="${it.c}" stroke-width="${sw}" stroke-linecap="round"
        stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - (it.p || 0))}" transform="rotate(-90 ${cx} ${cx})" ${!it.p ? 'opacity="0"' : ''}/>
      ${it.exp != null ? ringTick(cx, r, sw, it.exp) : ''}`;
    r -= sw + gap;
  }
  return `<div class="ring-wrap" style="width:${size}px;height:${size}px"><svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${svg}</svg>
    ${centerHtml ? `<div class="center">${centerHtml}</div>` : ''}</div>`;
}
/* Soll-Markierung auf einem Ring */
function ringTick(cx, r, sw, p){
  if (!p || p <= 0.005 || p >= 0.995) return '';
  const a = p * 2 * Math.PI - Math.PI / 2, i = r - sw / 2 - 1, o = r + sw / 2 + 1;
  return `<line x1="${cx + i * Math.cos(a)}" y1="${cx + i * Math.sin(a)}" x2="${cx + o * Math.cos(a)}" y2="${cx + o * Math.sin(a)}" stroke="var(--text)" stroke-width="2.5" stroke-linecap="round" opacity=".55"/>`;
}
const bar = (p, col, exp) => `<div class="bar" style="--c:${col}"><i style="width:${(p || 0) * 100}%"></i>${exp != null ? `<b class="tick" style="left:${exp * 100}%"></b>` : ''}</div>`;

/* Fenster */
function openModal(name, formName, width){
  modalOpen = name;
  $('#modalRoot').innerHTML = `<div class="modal-back"><form class="modal" data-form="${formName}" novalidate ${width ? `style="max-width:${width}px"` : ''}></form></div>`;
  return $('#modalRoot form');
}
function closeModal(){
  if (modalOpen === 'item' && typeof saveItemNote === 'function') saveItemNote();   // Tagesnotiz nie verlieren
  modalOpen = null; $('#modalRoot').innerHTML = '';
  if (needRender) { needRender = false; render(); }
}
// Eigene Rückfrage statt Browser-confirm(): liegt über allem, liefert ein Promise<true|false>.
// Erste Zeile = Frage, Rest = Erklärung. Knopftexte werden aus der Frage abgeleitet, wenn nicht angegeben.
function ask(msg, o = {}){
  const [q, ...rest] = msg.split('\n\n'), low = q.toLowerCase();
  const auto = /löschen\?/.test(low) ? ['Löschen', true] : /beenden\?/.test(low) ? ['Beenden', false] : /abmelden/.test(low) ? ['Abmelden', false]
    : /zurücksetzen\?/.test(low) ? ['Zurücksetzen', true] : /ganz sicher/.test(low) ? ['Ja, alles löschen', true] : /einspielen\?/.test(low) ? ['Einspielen', false] : ['OK', false];
  const ok = o.ok || auto[0], danger = o.danger ?? auto[1];
  document.querySelector('#askRoot')?.remove();
  const root = document.createElement('div'); root.id = 'askRoot'; root.className = 'ask-back';
  root.innerHTML = `<div class="ask" role="alertdialog" aria-modal="true"><h3>${esc(q)}</h3>${rest.length ? `<p>${esc(rest.join('\n\n')).replace(/\n/g, '<br>')}</p>` : ''}
    <div class="ask-btns"><button type="button" class="btn ghost" data-a="0">${esc(o.cancel || 'Abbrechen')}</button><button type="button" class="btn ${danger ? 'danger-fill' : 'primary'}" data-a="1">${esc(ok)}</button></div></div>`;
  document.body.appendChild(root);
  return new Promise(res => {
    const done = v => { root.remove(); document.removeEventListener('keydown', key, true); res(v); };
    const key = e => { if (e.key === 'Escape' && !o.strict) { e.preventDefault(); e.stopPropagation(); done(false); } };
    document.addEventListener('keydown', key, true);
    root.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) { e.stopPropagation(); done(b.dataset.a === '1'); } });
    setTimeout(() => root.querySelector('[data-a="1"]').focus(), 20);
  });
}
function modalError(msg){
  const f = $('#modalRoot form'), e = $('#modalRoot .err');
  if (e) e.textContent = msg;
  if (f) { f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake'); }
}

/* Hinweis unten */
let toastT;
function toast(m){ const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600); }

/* Konfetti */
function confetti(power = 1){
  const cv = $('#confetti'), ctx = cv.getContext('2d'), dpr = devicePixelRatio || 1;
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cols = [...COLORS.slice(0, 6), '#1d1c1a'];
  const P = Array.from({ length: Math.round(140 * power) }, () => ({
    x: innerWidth / 2 + (Math.random() - .5) * innerWidth * .3, y: innerHeight * .35,
    vx: (Math.random() - .5) * 16 * power, vy: -Math.random() * 14 * power - 4, s: 5 + Math.random() * 6,
    r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: cols[Math.random() * cols.length | 0] }));
  const t0 = performance.now();
  (function frame(t){
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    const life = (t - t0) / 1000;
    P.forEach(p => { p.vy += .35; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.globalAlpha = clamp(3 - life);
      ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore(); });
    if (life < 3.2) requestAnimationFrame(frame); else ctx.clearRect(0, 0, innerWidth, innerHeight);
  })(t0);
}

/* Änderung speichern + feiern, wenn Tag oder Woche voll wird */
function mutate(fn, msg){
  const k = ui.day, wk = wKey(parseD(k));
  clearScoreCache();
  const d0 = dayProgress(k).p, w0 = weekScore(wk).score;
  fn(); save(); clearScoreCache();
  const d1 = dayProgress(k).p, w1 = weekScore(wk).score;
  render();
  if (w0 != null && w0 < .999 && w1 != null && w1 >= .999) { confetti(1.8); toast('🏆 Woche zu 100 % geschafft!'); }
  else if (d0 != null && d0 < .999 && d1 != null && d1 >= .999) { confetti(1); toast(k === todayKey() ? '🎉 Alles für heute erledigt!' : '🎉 Tag komplett!'); }
  else if (msg) toast(msg);
}
