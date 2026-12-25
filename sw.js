/* sw.js — Aplikasi terbuka seketika dari cache, lalu diperbarui di belakang layar. Panggilan API tidak pernah di-cache. */
const V = 'rab-pln-1.0.0';
const ISI = ['./', 'index.html', 'manifest.json', 'css/style.css', 'js/tema.js', 'js/config.js', 'js/domain.js', 'js/store.js', 'js/ui.js', 'js/dokumen.js', 'js/halaman.js', 'js/editor.js', 'js/app.js', 'vendor/inter.woff2', 'vendor/jspdf.umd.min.js', 'vendor/jspdf.plugin.autotable.min.js', 'vendor/exceljs.min.js', 'img/ikon.svg', 'img/ikon-192.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(V).then((c) => c.addAll(ISI)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('rab-pln-') && x !== V).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const jaringan = () => fetch(e.request, { cache: 'no-cache' }).then((r) => { if (r.ok) { const s = r.clone(); caches.open(V).then((c) => c.put(e.request, s)); } return r; });
  if (/config\.js$/.test(u.pathname)) { e.respondWith(jaringan().catch(() => caches.match(e.request))); return; }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((c) => { const n = jaringan(); if (c) { e.waitUntil(n.catch(() => { })); return c; } return n; }));
});
