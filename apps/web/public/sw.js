const CACHE_NAME = "crest-shell-v3";
const CACHE_PREFIX = "crest-shell-";
const HTML_ASSET_PATTERN = /(?:src|href)=["']([^"']+)["']/g;
const BUNDLED_ASSET_PATTERN = /["'`](\/?assets\/[^"'`]+)["'`]/g;
const CACHEABLE_DESTINATIONS = new Set([
  "font",
  "image",
  "manifest",
  "script",
  "style",
  "worker",
]);

function sameOriginAsset(reference) {
  if (!reference || reference.startsWith("#")) return null;

  const url = new URL(reference, self.location.origin);
  return url.origin === self.location.origin ? url.href : null;
}

function bundledAsset(reference) {
  const path = reference.startsWith("/") ? reference : `/${reference}`;
  return new URL(path, self.location.origin).href;
}

function collectMatches(source, pattern, resolve) {
  const matches = new Set();
  pattern.lastIndex = 0;

  let match = pattern.exec(source);
  while (match) {
    const resolved = resolve(match[1]);
    if (resolved) matches.add(resolved);
    match = pattern.exec(source);
  }

  return matches;
}

async function fetchAndCache(cache, url) {
  const response = await fetch(url, { cache: "reload" });
  if (!response.ok) {
    throw new Error(`Unable to cache required Crest asset: ${url} (${response.status})`);
  }

  await cache.put(url, response.clone());
  return response;
}

function shouldRuntimeCache(request) {
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return false;
  if (request.mode === "navigate") return url.pathname === "/" && url.search === "";
  return CACHEABLE_DESTINATIONS.has(request.destination);
}

async function precacheShell() {
  const cache = await caches.open(CACHE_NAME);
  const root = await fetch("/", { cache: "reload" });
  if (!root.ok) throw new Error(`Unable to cache Crest shell: ${root.status}`);

  const html = await root.clone().text();
  await cache.put("/", root.clone());

  const shellAssets = collectMatches(html, HTML_ASSET_PATTERN, sameOriginAsset);
  const scriptSources = [];

  await Promise.all(Array.from(shellAssets, async (url) => {
    const response = await fetchAndCache(cache, url);
    if (response && new URL(url).pathname.endsWith(".js")) {
      scriptSources.push(await response.text());
    }
  }));

  const bundledAssets = new Set();
  for (const source of scriptSources) {
    for (const url of collectMatches(source, BUNDLED_ASSET_PATTERN, bundledAsset)) {
      bundledAssets.add(url);
    }
  }

  await Promise.all(Array.from(bundledAssets, (url) => fetchAndCache(cache, url)));
}

self.addEventListener("install", (event) => {
  event.waitUntil(precacheShell());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys
        .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
        .map((key) => caches.delete(key)),
    )),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  event.respondWith((async () => {
    try {
      const response = await fetch(event.request);
      if (response.ok && shouldRuntimeCache(event.request)) {
        const copy = response.clone();
        event.waitUntil(
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)),
        );
      }
      return response;
    } catch {
      const cached = await caches.match(event.request);
      if (cached) return cached;

      if (event.request.mode === "navigate") {
        return await caches.match("/") ?? Response.error();
      }

      return Response.error();
    }
  })());
});
