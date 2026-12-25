// Вся версия приложения хранится целиком: файлы разных версий не смешиваются. При выкладке поднять номер.
const C = 'koshelek-7';
const CORE = ['./', 'style.css', 'icons.js', 'stats.js', 'tables.js', 'app.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png',
  'fonts/dela-cyrillic.woff2', 'fonts/dela-latin.woff2', 'fonts/sofia-cyrillic.woff2', 'fonts/sofia-latin.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('koshelek-') && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(C).then(c => c.match(e.request, { ignoreSearch: true })).then(hit => hit || fetch(e.request)));
});
