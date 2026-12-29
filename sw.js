/* DriveDock V3.4.0. Cache only the app shell; never cache Google/Drive data. */
const VERSION = "3.4.0";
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
      // Consume each body immediately so outstanding downloads cannot starve the connection pool.
      const bytes = await response.arrayBuffer();
      const marker = {
        "app.js": 'const APP_VERSION = "' + VERSION + '"',
        "index.html": "app.js?v=" + VERSION,
        "styles.css": "DriveDock " + VERSION,
      }[name];
      if (marker && !new TextDecoder().decode(bytes).includes(marker)) throw new Error("Release mismatch: " + name);
      const headers = new Headers(response.headers);
      for (const key of ["content-encoding","content-length","transfer-encoding","vary"]) headers.delete(key);
      return [name, new Response(bytes,{ headers })];
    }));
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(entries.map(([name, response]) => cache.put(shellURL(name), response)));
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
    const requestedVersion = url.searchParams.get("v");
    if (requestedVersion && requestedVersion !== VERSION) return fetch(request);
    return await cache.match(request, { ignoreSearch: true }) || fetch(request);
  })());
});
