/* مملكة لارا وجوري — service worker
   لما تنزّل نسخة جديدة من التطبيق، غيّر CACHE تحت (مثلاً larojy-v5)
   عشان الكاش القديم يتمسح خالص ومحدش يعلق على نسخة قديمة. */
const CACHE = 'larojy-v7';
const ASSETS = ['./index.html', './manifest.json', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];
const SCOPE = self.registration.scope;
const abs = p => new URL(p, SCOPE).href;
const INDEX = abs('./index.html');

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(ASSETS.map(async p => {
      try {
        const res = await fetch(abs(p), { cache: 'reload' });
        if (res && res.ok) await cache.put(abs(p), res);
      } catch (e) { /* أصل مش موجود؟ كمّل الباقي */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  const d = event.data;
  if (d === 'skipWaiting' || (d && d.type === 'SKIP_WAITING')) self.skipWaiting();
});

/* cache-first + تحديث في الخلفية */
async function fresh(req, key) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(req, { cache: 'no-cache' });
    if (res && res.ok && res.type === 'basic') await cache.put(key || req, res.clone());
    return res;
  } catch (e) { return null; }
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;

  /* الفيديوهات: بلاش كاش. الطلبات المجزّأة (range) لو اتخزنت بتخرّب المشاهدة بعد كده. */
  if (req.headers.get('range') || /\.(mp4|webm|m4a|mp3|ogg)$/i.test(url.pathname)) return;

  /* أي تنقّل داخل التطبيق يفتح index.html من الكاش فورًا */
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(INDEX, { ignoreSearch: true });
      if (hit) { fresh(req, INDEX); return hit; }
      const net = await fresh(req, INDEX);
      if (net) return net;
      return (await cache.match(INDEX)) || Response.error();
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) { fresh(req); return hit; }
    const net = await fresh(req);
    return net || Response.error();
  })());
});
