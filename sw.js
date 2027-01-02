// ER-Flow Triage v5.2 Offline-First Service Worker
// Uses Network-First for all same-origin app assets so HTML/JS/CSS always stay in sync on updates,
// while falling back seamlessly to offline cache when hospital Wi-Fi drops.

const CACHE_NAME = "er-flow-v5-3";
const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./privacy.html",
  "./manifest.json",
  "./assets/logo-mark.png",
  "./assets/logo-full.png",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/apple-touch-icon.png",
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
  "./js/qrcode-gen.js",
  "./js/bundles.js",
  "./js/smart-intake.js",
  "./js/smart-intake-ui.js",
  "./js/labs.js",
  "./js/labs-ui.js",
  "./js/golden-time.js",
  "./js/iv-drips.js",
  "./js/discharge.js",
  "./js/safety-check.js"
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

  // Never intercept cross-origin Firebase / Google Auth / Gemini API requests
  if (url.origin !== self.location.origin) return;

  // Network-first with offline cache fallback for all same-origin app files
  event.respondWith(
    fetch(req, { cache: "no-cache" })
      .then((res) => {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((r) => r || (req.mode === "navigate" ? caches.match("./index.html") : undefined)))
  );
});
