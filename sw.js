const CACHE_NAME = 'alquran-3in1-pwa-v36-drawer';
const AUDIO_CACHE = 'alquran-3in1-audio-v2';

const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './images/hero-bg.jpg',
  './images/hero-bg-dark.jpg',
  './css/style.css?v=36_drawer',
  './js/data-tajwid.js?v=34_quiz5jenis',
  './js/data-tuhfah.js',
  './js/data-maqam.js',
  './js/app.js?v=36_drawer',
  './icons/logo-mushaf.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './assets/ilustrasi-1-makharij.png',
  './assets/ilustrasi-2-lidah-musyafahah.png',
  './assets/ilustrasi-3-sifat-huruf.png',
  './assets/ilustrasi-4-nun-mim-sakinah.png',
  './assets/ilustrasi-5-mad-waqaf.png',
  './js/baqarah-player.js?v=1',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(k => k !== CACHE_NAME && k !== AUDIO_CACHE).map(k => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Skip cross-origin streaming audio (EveryAyah) & Range requests
  if (url.origin !== self.location.origin || req.headers.has('range')) {
    return;
  }

  // On-demand cache for local Maqam MP3 files (keeps initial install fast!)
  if (url.pathname.includes('/audio/')) {
    event.respondWith(
      caches.open(AUDIO_CACHE).then(async cache => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const net = await fetch(req);
        if (net && net.ok && net.status === 200) cache.put(req, net.clone());
        return net;
      })
    );
    return;
  }

  // Network-first for HTML/JS/CSS so updates appear immediately; fallback to cache offline
  if (/\.(html|js|css|json)$/.test(url.pathname) || url.pathname.endsWith('/')) {
    event.respondWith(
      fetch(req).then(res => {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, clone));
        }
        return res;
      }).catch(() => caches.match(req))
    );
    return;
  }

  // Cache-first for static PNG illustrations & icons
  event.respondWith(
    caches.match(req).then(hit => hit || fetch(req))
  );
});
