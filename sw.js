// Keeps a copy of the game so it opens offline. Online, the newest files always win.
const CACHE = 'deep-time-25';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'fonts/fonts.css', 'lib/three.module.min.js', 'lib/three.core.min.js',
  ...['util', 'gfx', 'light', 'world', 'flora', 'cover', 'combat', 'species', 'species2', 'dino', 'creature', 'audio', 'sounds', 'fx', 'quests', 'deeds', 'pad', 'game'].map(n => `js/${n}.js`),
  ...['700', '800', '900'].map(w => `fonts/sofia-sans-extra-condensed-latin-${w}-normal.woff2`), ...['400', '600', '700'].map(w => `fonts/sofia-sans-latin-${w}-normal.woff2`),
  'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('deep-time-') && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(CACHE).then(k => k.put(e.request, c))); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
