// Minimal Barakah PWA Service Worker
// Enables reliable cross-browser PWA installability and clean WebAPK updates
// without caching authenticated API responses or video streams.

const SW_VERSION = "barakah-pwa-v3";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== SW_VERSION)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  // Network-first pass-through for navigations so users always get fresh sessions & feeds
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request).catch(
        () =>
          new Response(
            `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Barakah — Offline</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#FAF6EC;color:#1B2A26;font-family:system-ui,sans-serif;padding:24px;text-align:center}main{max-width:340px}h1{color:#0F5C4D;font-size:22px;margin:0 0 8px}p{color:#5E6B66;font-size:15px;line-height:1.5;margin:0 0 20px}button{background:#0F5C4D;color:#fff;border:0;border-radius:999px;padding:12px 24px;font-size:15px;font-weight:600;cursor:pointer}</style></head><body><main><h1>You're offline</h1><p>Reconnect to the internet to continue watching today's Barakah reflections.</p><button onclick="location.reload()">Try again</button></main></body></html>`,
            {
              status: 503,
              headers: { "Content-Type": "text/html; charset=utf-8" },
            }
          )
      )
    );
  }
});
