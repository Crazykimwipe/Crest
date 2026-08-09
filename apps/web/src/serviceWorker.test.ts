import { describe, expect, it, vi } from "vitest";
import workerSource from "../public/sw.js?raw";
import { configureServiceWorker } from "./serviceWorker.js";

type WorkerListener = (event: {
  request?: Request;
  waitUntil?: (work: Promise<unknown>) => void;
  respondWith?: (response: Promise<Response>) => void;
}) => void;

function createWorkerHarness(missingPath?: string) {
  const origin = "https://crest.test";
  const listeners = new Map<string, WorkerListener>();
  const stores = new Map<string, Map<string, Response>>([
    ["crest-shell-v2", new Map()],
    ["unrelated-app-cache", new Map()],
  ]);
  let offline = false;

  const normalize = (input: string | URL | Request): string => {
    const value = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    return new URL(value, origin).href;
  };
  const network = new Map<string, Response>([
    [`${origin}/`, new Response(`
      <!doctype html><html><head>
        <link rel="icon" href="/icon.svg">
        <link rel="manifest" href="/manifest.webmanifest">
        <script type="module" src="/assets/index-app.js"></script>
        <link rel="stylesheet" href="/assets/index-app.css">
      </head><body><div id="root"></div></body></html>
    `, { headers: { "content-type": "text/html" } })],
    [`${origin}/icon.svg`, new Response("<svg></svg>")],
    [`${origin}/manifest.webmanifest`, new Response("{}")],
    [`${origin}/assets/index-app.css`, new Response("body{}")],
    [`${origin}/assets/index-app.js`, new Response(
      'new Worker(new URL("assets/engine.worker-build.js", import.meta.url))',
    )],
    [`${origin}/assets/engine.worker-build.js`, new Response("self.onmessage=()=>{}")],
    [`${origin}/api/private`, new Response("private")],
  ]);
  if (missingPath !== undefined) {
    network.set(`${origin}${missingPath}`, new Response("missing", { status: 404 }));
  }

  const cacheFor = (name: string) => {
    let entries = stores.get(name);
    if (entries === undefined) {
      entries = new Map();
      stores.set(name, entries);
    }
    return {
      put: async (input: string | URL | Request, response: Response) => {
        entries?.set(normalize(input), response.clone());
      },
    };
  };
  const cachesLike = {
    open: async (name: string) => cacheFor(name),
    match: async (input: string | URL | Request) => {
      const key = normalize(input);
      for (const entries of stores.values()) {
        const response = entries.get(key);
        if (response !== undefined) return response.clone();
      }
      return undefined;
    },
    keys: async () => Array.from(stores.keys()),
    delete: async (name: string) => stores.delete(name),
  };
  const fetchLike = async (input: string | URL | Request): Promise<Response> => {
    if (offline) throw new TypeError("offline");
    return network.get(normalize(input))?.clone() ?? new Response("missing", { status: 404 });
  };
  const selfLike = {
    location: { origin },
    addEventListener: (type: string, listener: WorkerListener) => listeners.set(type, listener),
  };

  const evaluateWorker = new Function(
    "self",
    "caches",
    "fetch",
    "URL",
    "Response",
    workerSource,
  );
  evaluateWorker(selfLike, cachesLike, fetchLike, URL, Response);

  return {
    origin,
    setOffline(value: boolean) { offline = value; },
    cacheNames: () => Array.from(stores.keys()),
    cachedUrls: (name: string) => Array.from(stores.get(name)?.keys() ?? []),
    async install() {
      let work: Promise<unknown> | undefined;
      listeners.get("install")?.({ waitUntil: (next) => { work = next; } });
      await work;
    },
    async activate() {
      let work: Promise<unknown> | undefined;
      listeners.get("activate")?.({ waitUntil: (next) => { work = next; } });
      await work;
    },
    async request(path: string, mode: RequestMode, destination: RequestDestination) {
      let response: Promise<Response> | undefined;
      const lifetime: Promise<unknown>[] = [];
      const request = {
        method: "GET",
        url: `${origin}${path}`,
        mode,
        destination,
      } as Request;
      listeners.get("fetch")?.({
        request,
        respondWith: (next) => { response = next; },
        waitUntil: (next) => { lifetime.push(next); },
      });
      if (response === undefined) throw new Error("Service worker did not respond to GET request");
      const resolved = await response;
      await Promise.all(lifetime);
      return resolved;
    },
  };
}

describe("configureServiceWorker", () => {
  it("registers the offline worker in production", () => {
    const register = vi.fn(() => Promise.resolve());
    const getRegistrations = vi.fn(() => Promise.resolve([]));

    configureServiceWorker({ register, getRegistrations }, true);

    expect(register).toHaveBeenCalledWith("/sw.js");
    expect(getRegistrations).not.toHaveBeenCalled();
  });

  it("removes stale workers in development instead of caching Vite modules", async () => {
    const unregister = vi.fn(() => Promise.resolve(true));
    const register = vi.fn(() => Promise.resolve());
    const getRegistrations = vi.fn(() => Promise.resolve([{ unregister }]));

    configureServiceWorker({ register, getRegistrations }, false);
    await vi.waitFor(() => expect(unregister).toHaveBeenCalledOnce());

    expect(register).not.toHaveBeenCalled();
  });
});

describe("production service worker", () => {
  it("precaches the compiled shell and worker assets on the first install", () => {
    expect(workerSource).toContain("precacheShell");
    expect(workerSource).toContain("BUNDLED_ASSET_PATTERN");
    expect(workerSource).toContain('cache.put("/", root.clone())');
  });

  it("uses the cached HTML fallback only for navigation requests", () => {
    expect(workerSource).toContain('event.request.mode === "navigate"');
    expect(workerSource).not.toContain('caches.match(event.request) ?? await caches.match("/")');
  });

  it("installs the complete shell and serves navigation and worker assets offline", async () => {
    const worker = createWorkerHarness();
    await worker.install();

    expect(worker.cachedUrls("crest-shell-v3")).toEqual(expect.arrayContaining([
      `${worker.origin}/`,
      `${worker.origin}/assets/index-app.js`,
      `${worker.origin}/assets/index-app.css`,
      `${worker.origin}/assets/engine.worker-build.js`,
      `${worker.origin}/icon.svg`,
      `${worker.origin}/manifest.webmanifest`,
    ]));

    worker.setOffline(true);
    await expect((await worker.request("/article", "navigate", "document")).text())
      .resolves.toContain('<div id="root"></div>');
    await expect((await worker.request(
      "/assets/engine.worker-build.js",
      "same-origin",
      "worker",
    )).text()).resolves.toContain("self.onmessage");
    expect((await worker.request("/missing.js", "same-origin", "script")).type).toBe("error");
  });

  it("rejects installation when a required shell asset is unavailable", async () => {
    await expect(createWorkerHarness("/assets/index-app.js").install())
      .rejects.toThrow("Unable to cache required Crest asset");
  });

  it("keeps unrelated caches and does not persist future API responses", async () => {
    const worker = createWorkerHarness();
    await worker.install();
    await worker.activate();

    expect(worker.cacheNames()).toContain("unrelated-app-cache");
    expect(worker.cacheNames()).not.toContain("crest-shell-v2");
    expect(workerSource).not.toContain("skipWaiting");
    expect(workerSource).not.toContain("clients.claim");

    await worker.request("/api/private", "cors", "");
    worker.setOffline(true);
    expect((await worker.request("/api/private", "cors", "")).type).toBe("error");
  });
});
