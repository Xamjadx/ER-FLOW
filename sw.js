// ER-Flow Triage v5.8 Offline-First Service Worker
// Uses Network-First with timeout for same-origin app assets so HTML/JS/CSS always stay in sync on updates,
// while falling back cleanly to offline cache when hospital Wi-Fi drops.

const CACHE_NAME = "er-flow-v5-8";
const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./privacy.html",
  "./manifest.json",
  "./firebase-applet-config.json",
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
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(STATIC_ASSETS.map((asset) => cache.add(asset)))
    ).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

async function fetchWithTimeout(url, timeoutMs = 5500) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, {
      cache: "no-cache",
      credentials: "same-origin",
      signal: ctrl.signal
    });
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Never intercept cross-origin Firebase / Google Auth / Gemini API requests
  if (url.origin !== self.location.origin) return;

  // Network-first with timeout and offline cache fallback (avoids mode:'navigate' Request clone errors)
  event.respondWith(
    fetchWithTimeout(req.url, 5500)
      .then((res) => {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(async () => {
        const cached = await caches.match(req, { ignoreSearch: true });
        if (cached) return cached;
        if (req.mode === "navigate") {
          const idx = await caches.match("./index.html", { ignoreSearch: true });
          if (idx) return idx;
        }
        return new Response("Offline", { status: 503, statusText: "Offline" });
      })
  );
});
