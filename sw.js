/* DriveDock V3.0.1. Cache only the app shell; never cache Google/Drive data. */
const VERSION = "3.0.1";
const SCOPE = new URL(self.registration.scope);
const CACHE_PREFIX = `drivedock:${SCOPE.pathname}:`;
const CACHE_NAME = `${CACHE_PREFIX}${VERSION}`;
const ASSETS = ["index.html", "styles.css", "app.js", "zip-utils.js", "config.js",
  "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png", "favicon.ico"];
const shellURL = (name) => new URL(name, SCOPE).href;
const versionURL = (name) => `${shellURL(name)}?v=${VERSION}`;
const ASSET_PATHS = new Set(ASSETS.map((name) => new URL(name, SCOPE).pathname));

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    // Stage a coherent release before letting it become active.
    const entries = await Promise.all(ASSETS.map(async (name) => {
      const response = await fetch(versionURL(name), { cache: "reload" });
      if (!response.ok) throw new Error(`Missing app asset: ${name}`);
      if (name === "app.js" && !(await response.clone().text()).includes(`const APP_VERSION = "${VERSION}"`)) {
        throw new Error("App script and worker versions differ");
      }
      return [name, response];
    }));
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(entries.map(async ([name, response]) => {
      await cache.put(shellURL(name), response.clone());
      await cache.put(versionURL(name), response);
    }));
  })());
  // The page explicitly activates updates after confirming no upload/edit is in progress.
});

async function clearOldScopedCaches() {
  const keys = await caches.keys();
  await Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map((key) => caches.delete(key)));
}

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    await clearOldScopedCaches();
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "GET_VERSION") event.ports?.[0]?.postMessage({ version: VERSION });
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
  if (event.data?.type === "CLEAR_OLD_CACHES") event.waitUntil(clearOldScopedCaches());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== SCOPE.origin || !url.pathname.startsWith(SCOPE.pathname)) return;
  if (url.pathname === new URL("version.json", SCOPE).pathname) {
    // A cached version manifest must never masquerade as the latest release.
    event.respondWith(fetch(request, { cache: "no-store" }).catch(() =>
      new Response('{"error":"offline"}', { status: 503, headers: { "Content-Type": "application/json" } })));
    return;
  }
  if (request.mode === "navigate") {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      return await cache.match(shellURL("index.html")) || fetch(request);
    })());
    return;
  }
  if (!ASSET_PATHS.has(url.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    return await cache.match(request) || fetch(request);
  })());
});
