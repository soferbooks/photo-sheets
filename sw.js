// Photo Sheets service worker: keeps the app working offline and receives photos shared from other apps.
const VERSION = 'v1';
const FILES = ['./', './index.html', './manifest.webmanifest', './lib/smartcrop.js', './lib/jszip.min.js',
  './lib/face-api.js', './lib/heic2any.min.js', './model/ssd_mobilenetv1.json',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open('app-' + VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('app-') && k !== 'app-' + VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method === 'POST' && url.pathname.endsWith('/share')) { e.respondWith(receiveShare(e.request)); return; }
  if (e.request.method !== 'GET') return;
  if (url.origin !== location.origin) {           // Google Fonts: use the network, fall back to cache
    e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open('fonts').then(c => c.put(e.request, copy)); return r; })
      .catch(() => caches.match(e.request)));
    return;
  }
  // app files: network first so updates arrive, cache when offline
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open('app-' + VERSION).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, {ignoreSearch:true}).then(r => r || caches.match('./index.html'))));
});
async function receiveShare(request) {
  try {
    const form = await request.formData(), files = form.getAll('photos'), inbox = await caches.open('share-inbox');
    let n = 0;
    for (const f of files) {
      if (!f || typeof f === 'string') continue;
      await inbox.put(new Request(`./inbox/${Date.now()}-${n++}?name=${encodeURIComponent(f.name || 'photo.jpg')}`),
        new Response(f, {headers:{'content-type':f.type || 'image/jpeg'}}));
    }
    const wins = await self.clients.matchAll({type:'window'});
    wins.forEach(w => w.postMessage('shared'));
  } catch (e) {}
  return Response.redirect('./?shared=1', 303);
}
