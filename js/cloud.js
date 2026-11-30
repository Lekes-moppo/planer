/* =========================================================
   Cloud-Sync (Supabase) – Login, Hoch-/Runterladen, Anmeldebildschirm
   Lokal geöffnete Datei (file://) = Testversion ohne Cloud.
   ========================================================= */
const SUPABASE_URL = 'https://ceogmwsliqsdigylvfha.supabase.co';
const SUPABASE_KEY = 'sb_publishable_Os-oyEMCH3s53bym7wCRFw_nbNIbqCx';   // öffentlicher Key – NIEMALS den secret/service_role Key hier eintragen!

const SYNCKEY = 'zielplaner.v2.sync';
let sync = Object.assign({ dirty:false, lastSync:null, userId:null }, (() => { try { return JSON.parse(localStorage.getItem(SYNCKEY)) || {}; } catch(e){ return {}; } })());
let sb = null, session = null, syncState = 'off', pushT = null, busy = false;
let cloudUI = { email:'', signup:false };
const saveSync = () => localStorage.setItem(SYNCKEY, JSON.stringify(sync));
const STATE_TXT = { off:'Nicht angemeldet', ok:'Synchronisiert', pending:'Änderungen werden gleich gespeichert …', syncing:'Synchronisiere …', offline:'Offline – wird nachgeholt', error:'Fehler beim Synchronisieren' };

function markDirty(){ sync.dirty = true; saveSync(); schedulePush(); }
function setSyncState(s){
  syncState = s; const b = $('#cloudBtn');
  if (b) { b.dataset.state = s; b.title = 'Cloud-Sync: ' + STATE_TXT[s]; }
  renderCloud();
}
function schedulePush(){ if (!session) return; setSyncState('pending'); clearTimeout(pushT); pushT = setTimeout(push, 1000); }
async function push(){
  if (!session) return setSyncState('off');
  if (!navigator.onLine) return setSyncState('offline');
  if (busy) return schedulePush();
  busy = true; setSyncState('syncing');
  const { error } = await sb.from('plans').upsert({ user_id: session.user.id, data: db, updated_at: new Date().toISOString() });
  busy = false;
  if (error) { console.warn(error); return setSyncState('error'); }
  sync.dirty = false; sync.lastSync = Date.now(); saveSync(); setSyncState('ok');
}
function adopt(remote){
  db = ensureDb(remote); localStorage.setItem(KEY, JSON.stringify(db)); sync.dirty = false;
  if (modalOpen) needRender = true; else render();
}
async function pull(manual){
  if (!session) return;
  if (!navigator.onLine) return setSyncState('offline');
  if (busy) return;
  busy = true; setSyncState('syncing');
  const { data, error } = await sb.from('plans').select('data').maybeSingle();
  busy = false;
  if (error) { console.warn(error); return setSyncState('error'); }
  // Nur Daten im neuen Format (Version 2) übernehmen; ältere Stände gelten als leer
  const remote = data && data.data && data.data.version === 2 ? data.data : null;

  if (sync.userId !== session.user.id) {           // erster Login mit diesem Konto auf diesem Gerät
    // Lokale Daten eines ANDEREN Kontos dürfen niemals in dieses Konto gelangen → verwerfen
    if (sync.userId) { db = emptyDb(); localStorage.setItem(KEY, JSON.stringify(db)); sync.dirty = false; }
    sync.userId = session.user.id; saveSync();
    const localHas = db.routines.length;
    if (!remote) {
      if (localHas && !await ask('Auf diesem Gerät sind Routinen gespeichert, die noch zu keinem Konto gehören.\n\nSollen sie in dieses Konto übernommen werden?', { ok:'Übernehmen', cancel:'Verwerfen, leer starten', strict:true })) {
        db = emptyDb(); localStorage.setItem(KEY, JSON.stringify(db));
      }
      render(); return push();
    }
    if (localHas && !await ask('In deiner Cloud sind schon Daten gespeichert.\n\nWelche Daten sollen gelten? Die anderen werden ersetzt.', { ok:'Cloud-Daten laden', cancel:'Daten von diesem Gerät hochladen', strict:true })) return push();
    adopt(remote);
  } else if (!remote) {
    return push();
  } else if (sync.dirty && (db.savedAt || 0) >= (remote.savedAt || 0)) {
    return push();                                 // lokale Änderungen sind neuer
  } else if ((remote.savedAt || 0) !== (db.savedAt || 0)) {
    adopt(remote);                                 // anderes Gerät war neuer
  }
  sync.dirty = false; sync.lastSync = Date.now(); saveSync(); setSyncState('ok');
  if (manual) toast('Synchronisiert ✓');
}
function syncNow(){ if (!session || document.hidden) return; sync.dirty ? push() : pull(); }

/* Cloud-Fenster */
function openCloud(){
  modalOpen = 'cloud';
  $('#modalRoot').innerHTML = `<div class="modal-back"><div class="modal" id="cloudBox" style="max-width:440px"></div></div>`;
  renderCloud();
}
function renderCloud(){
  const box = $('#cloudBox'); if (!box) return;
  let body;
  if (session) {
    const last = sync.lastSync ? new Date(sync.lastSync).toLocaleString('de-DE', { dateStyle:'short', timeStyle:'short' }) : '–';
    body = `<div class="cloud-status"><i class="${syncState}"></i>${STATE_TXT[syncState]}</div>
      <p class="hint">Angemeldet als <b style="color:var(--text)">${esc(session.user.email)}</b><br>Zuletzt synchronisiert: ${last}</p>
      <p class="hint">Änderungen werden automatisch gespeichert. Auf deinen anderen Geräten erscheinen sie, sobald du die App dort öffnest oder in sie zurückwechselst.</p>
      <div class="cloud-row"><button class="btn primary" data-action="cloud-sync">Jetzt synchronisieren</button><span class="grow"></span><button class="btn danger" data-action="cloud-logout">Abmelden</button></div>`;
  } else body = `<p class="hint">Du bist nicht angemeldet.</p>${loginForm()}`;
  box.innerHTML = `<header><div><h2>Cloud-Sync</h2><small>Deine Daten auf allen Geräten</small></div><button type="button" class="icon-btn" data-action="close">✕</button></header>
    <div class="mbody" style="gap:14px">${body}</div>`;
  if (!session) box.querySelector('input')?.focus();
}
function loginForm(){
  const su = !!cloudUI.signup;
  return `<form data-form="cloud-login" class="login-form">
      ${su ? `<p class="hint" style="text-align:center;margin:0 0 2px"><b style="color:var(--text)">Neues Konto erstellen</b></p>` : ''}
      <input name="email" type="email" required placeholder="E-Mail" value="${esc(cloudUI.email)}" autocomplete="username">
      <input name="password" type="password" required minlength="6" placeholder="${su ? 'Passwort (mind. 6 Zeichen)' : 'Passwort'}" autocomplete="${su ? 'new-password' : 'current-password'}">
      ${su ? `<input name="password2" type="password" required minlength="6" placeholder="Passwort wiederholen" autocomplete="new-password">` : ''}
      <button class="btn primary">${su ? 'Konto erstellen' : 'Anmelden'}</button>
      <div class="authMsg err"></div>
      ${su ? `<p class="hint" style="text-align:center">Merk dir dein Passwort gut. Zurücksetzen per E-Mail ist im Moment noch nicht möglich.</p>` : ''}
      <button type="button" class="link" data-action="auth-toggle" style="align-self:center">${su ? 'Schon ein Konto? Anmelden' : 'Noch kein Konto? Konto erstellen'}</button>
    </form>`;
}
function setAuthMsg(m){ $$('.authMsg').forEach(el => el.textContent = m); }

/* Anmeldebildschirm: erscheint, solange man auf diesem Gerät nicht angemeldet ist */
let gated = false;
function showGate(on){ gated = on; document.body.classList.toggle('gated', on); renderGate(); }
function renderGate(){
  let g = $('#gate');
  if (!gated) { g?.remove(); return; }
  if (!g) { g = document.createElement('div'); g.id = 'gate'; document.body.appendChild(g); }
  const content = sb ? loginForm()
    : navigator.onLine ? `<p class="hint">Verbinde …</p>`
    : `<p class="hint">Keine Internetverbindung. Zum ersten Anmelden brauchst du Internet.</p><button class="btn primary" onclick="location.reload()">Erneut versuchen</button>`;
  g.innerHTML = `<div class="gate-box"><div class="logo">◎</div><h1>Zielplaner</h1>
    <p class="hint" style="margin-top:-6px">Routinen, die deine Woche, deinen Monat und dein Jahr füllen.</p>${content}</div>`;
  g.querySelector('input[name=email]')?.focus();
}

async function cloudAuth(email, password, password2){
  if (!email || !password || !sb) return;
  const mode = cloudUI.signup ? 'signup' : 'login';
  cloudUI.email = email;
  if (password.length < 6) return setAuthMsg('Das Passwort braucht mindestens 6 Zeichen.');
  if (mode === 'signup' && password !== password2) return setAuthMsg('Die beiden Passwörter stimmen nicht überein.');
  setAuthMsg(mode === 'signup' ? 'Erstelle Konto …' : 'Melde an …');
  const { data, error } = mode === 'signup' ? await sb.auth.signUp({ email, password }) : await sb.auth.signInWithPassword({ email, password });
  if (error) {
    const m = error.message || '';
    return setAuthMsg(/invalid login/i.test(m) ? 'E-Mail oder Passwort stimmt nicht.'
      : /already registered|already exists/i.test(m) ? 'Für diese E-Mail gibt es schon ein Konto. Klick auf „Anmelden“.'
      : /signups? not allowed|disabled/i.test(m) ? 'Neue Konten sind deaktiviert. Melde dich mit deinem bestehenden Konto an.'
      : /not confirmed/i.test(m) ? 'Die E-Mail ist noch nicht bestätigt. Schalte in Supabase „Confirm email“ aus.'
      : /rate|too many/i.test(m) ? 'Zu viele Versuche. Bitte warte ein paar Minuten.'
      : /fetch|network/i.test(m) ? 'Keine Verbindung zum Server. Bist du online?'
      : 'Fehler: ' + m);
  }
  if (!data.session) return setAuthMsg('Konto erstellt, aber Supabase verlangt noch eine E-Mail-Bestätigung. Schalte „Confirm email“ aus und melde dich dann an.');
  session = data.session; cloudUI = { email:'', signup:false };
  if (gated) showGate(false);
  if (modalOpen === 'cloud') closeModal();
  await pull(); render(); toast('Angemeldet ☁');
}
async function cloudLogout(){
  if (!await ask('Abmelden?\n\nDeine Daten bleiben sicher in der Cloud. Auf diesem Gerät werden sie entfernt, bis du dich wieder anmeldest.')) return;
  if (sync.dirty) {
    await push();
    if (sync.dirty && !await ask('Einige Änderungen konnten nicht hochgeladen werden (keine Verbindung?).\nTrotzdem abmelden? Diese Änderungen gehen dann verloren.')) return;
  }
  await sb.auth.signOut({ scope:'local' });
  session = null;
  db = emptyDb(); localStorage.setItem(KEY, JSON.stringify(db));
  sync = { dirty:false, lastSync:null, userId:null }; saveSync();
  closeModal(); render(); setSyncState('off'); showGate(true);
}

actions['cloud'] = () => openCloud();
actions['cloud-sync'] = () => pull(true);
actions['cloud-logout'] = () => cloudLogout();
actions['auth-toggle'] = el => {
  const em = el.closest('form')?.elements.email?.value; if (em !== undefined) cloudUI.email = em;
  cloudUI.signup = !cloudUI.signup; renderGate(); renderCloud();
};
forms['cloud-login'] = f => cloudAuth(f.elements.email.value.trim(), f.elements.password.value, f.elements.password2?.value);

function initCloud(){
  if (!SUPABASE_URL || !SUPABASE_KEY) return;            // nicht eingerichtet → nur lokal
  if (location.protocol === 'file:') { $('#testBadge').hidden = false; return; }   // Testversion
  $('#cloudBtn').hidden = false;
  if (!sync.userId) showGate(true);                       // auf diesem Gerät noch nie angemeldet
  const s = document.createElement('script');
  s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
  s.onerror = () => { setSyncState('offline'); renderGate(); };
  s.onload = async () => {
    sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth:{ persistSession:true, autoRefreshToken:true, detectSessionInUrl:false } });
    sb.auth.onAuthStateChange((ev, s2) => { session = s2; if (!s2) setSyncState('off'); });
    const { data } = await sb.auth.getSession(); session = data.session;
    if (session) { if (gated) showGate(false); pull(); }
    else { setSyncState('off'); if (navigator.onLine) showGate(true); else renderGate(); }
  };
  document.head.appendChild(s);
  addEventListener('online', syncNow);
  addEventListener('focus', syncNow);
  document.addEventListener('visibilitychange', syncNow);
  setInterval(syncNow, 120000);
}
