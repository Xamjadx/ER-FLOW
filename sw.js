// ER-Flow Command v3.1 Offline-First Service Worker
// Caches static app assets for offline hospital ER operation while bypassing Firebase/Auth API calls.

const CACHE_NAME = "er-flow-v3-1";
const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./css/styles.css",
  "./js/app.js",
  "./js/i18n.js",
  "./js/guides.js",
  "./js/scoring.js",
  "./js/db.js",
  "./js/firebase-sync.js",
  "./js/calculators.js",
  "./js/calculators-extra.js",
  "./js/handover.js",
  "./js/code-blue.js",
  "./js/qr-handoff.js",
  "./js/bundles.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Never intercept cross-origin Firebase / Google Auth / Firestore requests
  if (url.origin !== self.location.origin) return;

  // Network-first for HTML & config so updates arrive immediately when online, fallback to cache offline
  if (req.mode === "navigate" || url.pathname.endsWith(".json") || url.pathname.endsWith(".html")) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, clone)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match("./index.html")))
    );
    return;
  }

  // Stale-while-revalidate for JS & CSS
  event.respondWith(
    caches.match(req).then((cached) => {
      const netFetch = fetch(req)
        .then((res) => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, clone)).catch(() => {});
          return res;
        })
        .catch(() => cached);
      return cached || netFetch;
    })
  );
});
