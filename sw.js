// Service Worker: macht die App installierbar und offline nutzbar.
// Strategie: immer zuerst aus dem Netz laden (damit Updates sofort ankommen),
// nur ohne Netz auf die gespeicherte Kopie zurückfallen.
const CACHE = 'zielplaner-v22';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './css/app.css', './css/training.css',
  './js/training/tp-util.js', './js/training/tp-store.js', './js/training/tp-figures.js', './js/training/tp-voice.js', './js/training/tp-ui.js',
  './js/training/tp-views.js', './js/training/tp-edit.js', './js/training/tp-player.js', './js/training/tp-bridge.js',
  './js/util.js', './js/store.js', './js/score.js', './js/ui.js', './js/routines.js',
  './js/views/today.js', './js/views/progress.js', './js/views/history.js','./js/views/more.js', './js/calendar.js', './js/views/calendar.js', './js/programs.js', './js/sprints.js', './js/views/sprints.js', './js/detail.js', './js/extras.js', './js/quick.js', './js/evening.js', './js/records.js', './js/cloud.js', './js/app.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === location.origin) {
    // eigene Dateien: Netz zuerst, Cache als Fallback
    e.respondWith(
      fetch(req)
        .then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return res; })
        .catch(() => caches.match(req).then(r => r || caches.match('./index.html')))
    );
  } else if (url.hostname === 'cdn.jsdelivr.net') {
    // Supabase-Bibliothek: aus dem Cache, damit die App auch offline startet
    e.respondWith(
      caches.match(req).then(r => r || fetch(req).then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return res; }))
    );
  }
  // alles andere (z. B. Supabase-Datenbank) geht ganz normal ans Netz
});
