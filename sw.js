const PREFIX = 'learningapp-shell-';
const CACHE = PREFIX + 'v11';
const ASSETS = [
  './', './index.html', './offline.html', './styles.css', './app.js', './core.js',
  './engine.js', './study-plan.js', './personal-deck.js', './catalog-import.js', './reader.js', './practice.js', './practice-ui.js', './storage.js', './settings.js', './backup.js',
  './simulations/salariu.json', './simulations/echipa.json', './simulations/missions.json', './simulations/rubric.json',
  './assets/icon.svg', './content/catalog.json', './content/demo.json',
];
const scoped = path => new URL(path, self.registration.scope).href;
const urls = new Set(ASSETS.map(scoped));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(
    ASSETS.map(path => new Request(scoped(path), {cache: 'reload'})),
  )));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  const port = event.ports[0];
  if (event.data !== 'learningapp-offline-check' || !port) return;
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(CACHE);
      const assets = await Promise.all(ASSETS.map(path => cache.match(scoped(path))));
      port.postMessage(assets.every(Boolean));
    } catch {
      port.postMessage(false);
    }
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const page = await cache.match(scoped('./index.html'));
      if (page) return page;
      try {
        return await fetch(request);
      } catch {
        return await cache.match(scoped('./offline.html')) ?? new Response(
          '<!doctype html><html lang="ro"><meta charset="utf-8"><title>LearningApp offline</title><h1>LearningApp este offline</h1><p>Reconectează-te și redeschide aplicația.</p></html>',
          {status: 503, headers: {'Content-Type': 'text/html; charset=utf-8'}},
        );
      }
    })());
  } else if (urls.has(request.url)) {
    event.respondWith(caches.open(CACHE).then(async cache => await cache.match(request) ?? fetch(request)));
  }
});
