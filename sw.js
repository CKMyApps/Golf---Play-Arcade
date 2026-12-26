'use strict';

// Only this game's public static shell participates in offline caching.
const scope = self.registration.scope;
const prefix = 'ckmyapps:golf---play-arcade:pwa:' + encodeURIComponent(scope) + ':';
const cacheName = prefix + 'v1';
const assets = [
  "index.html",
  "manifest.webmanifest",
  "pwa-icon-192.png",
  "pwa-icon-512.png",
  "icon.png",
  "golf-apple-touch-icon-v3.png",
  "style.css",
  "round.js",
  "i18n.js?v=020",
  "game.js?v=020",
  "audio/menu.wav",
  "audio/swing.wav",
  "audio/cup.wav"
].map(path => new URL(path, scope).href);
const assetSet = new Set(assets);
const indexUrl = new URL('index.html', scope).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(assets.map(url => new Request(url, {cache: 'reload'})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(prefix) && name !== cacheName)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

async function networkFirst(request, key) {
  let response;
  try {
    response = await fetch(request);
  } catch (error) {
    const cache = await caches.open(cacheName);
    const fallback = await cache.match(key);
    if (fallback) return fallback;
    throw error;
  }
  if (response.status === 200 && !response.redirected && !response.headers.get('Cache-Control')?.includes('no-store')) {
    try {
      const cache = await caches.open(cacheName);
      await cache.put(key, response.clone());
    } catch {
      // Cache quota or local storage failure must not stop ordinary online play.
    }
  }
  return response;
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || req.headers.has('range') || req.headers.has('authorization')) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(scope)) return;
  // Exact allowlist: no payment, APIs, analytics, room data or cross-origin traffic.
  const key = req.mode === 'navigate' && url.href === scope ? indexUrl :
    assetSet.has(url.href) ? url.href : null;
  if (key) event.respondWith(networkFirst(req, key));
});
