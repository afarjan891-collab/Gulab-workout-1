/* Gulab Workout — service worker (100% offline app shell)
   सारे फ़ॉन्ट index.html के अंदर embedded हैं, इसलिए पहली बार खुलने के बाद
   ऐप बिना इंटरनेट के पूरा चलता है। सिर्फ Zoya का live/vision हिस्सा नेटवर्क माँगता है। */
const CACHE = 'skwk-v4';
const CRITICAL = ['./', 'index.html', './cyberops.html', 'manifest.json'];
const OPTIONAL = ['icon-192.png', 'icon-512.png', 'icon-maskable.png'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(CRITICAL.map((u) => c.add(new Request(u, { cache: 'reload' }))));
    await Promise.all(OPTIONAL.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Gemini API / WebSocket / बाकी बाहरी साइट्स: SW बीच में नहीं आता
  if (url.origin !== self.location.origin) return;

  // पेज खुलना: ऑनलाइन हो तो ताज़ा version (2.5s तक इंतज़ार), वरना cache से — ऑफ़लाइन भी खुलेगा
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await Promise.race([
          fetch(req),
          new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 2500)),
        ]);
        if (res && res.ok) { cache.put('index.html', res.clone()); return res; }
      } catch (_) {}
      return (await cache.match('index.html')) || (await cache.match('./')) || Response.error();
    })());
    return;
  }

  // बाकी फाइलें (icons, manifest…): cache-first + background refresh
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    const refresh = fetch(req).then((res) => {
      if (res && res.ok && res.type === 'basic') cache.put(req, res.clone());
      return res;
    }).catch(() => null);
    if (hit) { e.waitUntil(refresh); return hit; }
    return (await refresh) || Response.error();
  })());
});
