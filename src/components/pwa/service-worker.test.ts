/** @jest-environment node */
import fs from "node:fs";
import vm from "node:vm";

test("manifest provides installable standalone icons and existing files", () => {
  const manifest = JSON.parse(
    fs.readFileSync("public/site.webmanifest", "utf8")
  );
  expect(manifest).toMatchObject({
    name: "JSON Viewer",
    short_name: "JSON Viewer",
    start_url: "/",
    scope: "/",
    display: "standalone",
    theme_color: "#fdfeff",
    background_color: "#fdfeff",
  });
  for (const size of [192, 512])
    expect(manifest.icons).toContainEqual(
      expect.objectContaining({ sizes: `${size}x${size}`, type: "image/png" })
    );
  expect(manifest.icons).toContainEqual(
    expect.objectContaining({ purpose: "maskable", sizes: "512x512" })
  );
  for (const icon of manifest.icons)
    expect(fs.existsSync(`public${icon.src}`)).toBe(true);
});

function worker() {
  const handlers: Record<string, (event: any) => void> = {};
  const cache = {
    addAll: jest.fn().mockResolvedValue(undefined),
    match: jest.fn().mockResolvedValue("offline shell"),
  };
  const caches = {
    open: jest.fn().mockResolvedValue(cache),
    keys: jest
      .fn()
      .mockResolvedValue([
        "unrelated",
        "jsonviewer-shell-old",
        "jsonviewer-shell-prior",
        "jsonviewer-shell-test",
      ]),
    delete: jest.fn(),
  };
  const self = {
    location: { origin: "https://jsonviewer.io" },
    addEventListener: (name: string, fn: any) => {
      handlers[name] = fn;
    },
    skipWaiting: jest.fn(),
    clients: { claim: jest.fn() },
  };
  const fetch = jest.fn().mockResolvedValue({ status: 200 });
  vm.runInNewContext(
    fs
      .readFileSync("scripts/service-worker.js", "utf8")
      .replace("__PWA_VERSION__", '"test"')
      .replace("__PWA_ASSETS__", '["/_next/static/app.js"]'),
    {
      self,
      caches,
      fetch,
      URL,
      Request: class extends Request {
        constructor(url: string, options?: RequestInit) {
          super(new URL(url, "https://jsonviewer.io"), options);
        }
      },
      Response,
    }
  );
  return { handlers, cache, caches, self, fetch };
}

test("worker bypasses APIs, payment and ads even for navigation requests", () => {
  const { handlers } = worker();
  for (const url of [
    "https://jsonviewer.io/api/license",
    "https://jsonviewer.io/api",
    "https://cdn.carbonads.com/carbon.js",
    "https://js.stripe.com/v3",
    "https://jsonviewer.io/stripe.js",
    "https://jsonviewer.io/_next/static/app.js?tracking=1",
  ]) {
    const respondWith = jest.fn();
    handlers.fetch({
      request: {
        url,
        method: "GET",
        mode:
          url.includes("/api") || !url.startsWith("https://jsonviewer.io")
            ? "navigate"
            : "cors",
      },
      respondWith,
    });
    expect(respondWith).not.toHaveBeenCalled();
  }
});

test("installation caches a clean shell and activates promptly; activation preserves one prior build", async () => {
  const { handlers, cache, caches, self } = worker();
  let pending: Promise<void> = Promise.resolve();
  handlers.install({
    waitUntil: (p: Promise<void>) => {
      pending = p;
    },
  });
  await pending;
  expect(cache.addAll.mock.calls[0][0][0].url).toBe("https://jsonviewer.io/");
  expect(self.skipWaiting).toHaveBeenCalled();
  handlers.activate({
    waitUntil: (p: Promise<void>) => {
      pending = p;
    },
  });
  await pending;
  expect(caches.delete).toHaveBeenCalledWith("jsonviewer-shell-old");
  expect(caches.delete).toHaveBeenCalledTimes(1);
  expect(self.clients.claim).toHaveBeenCalled();
});

test("navigation uses network first and falls back without caching shared JSON URLs", async () => {
  const { handlers, fetch, cache } = worker();
  let response: Promise<unknown> = Promise.resolve();
  const event = {
    request: {
      method: "GET",
      mode: "navigate",
      url: "https://jsonviewer.io/?json=private",
    },
    respondWith: (p: Promise<unknown>) => {
      response = p;
    },
  };
  handlers.fetch(event);
  expect(await response).toEqual({ status: 200 });
  expect(cache.match).not.toHaveBeenCalled();
  fetch.mockRejectedValue(new Error("offline"));
  handlers.fetch(event);
  expect(await response).toBe("offline shell");
  expect(cache.match).toHaveBeenCalledWith("/");
});

test("old tabs can read retained chunks, while cache misses go to the network without writes", async () => {
  const { handlers, cache, caches, fetch } = worker();
  cache.match.mockResolvedValue(undefined);
  caches.open.mockImplementation(async (name: string) =>
    name === "jsonviewer-shell-prior"
      ? { match: async () => "prior chunk" }
      : cache
  );
  let response: Promise<unknown> = Promise.resolve();
  const event = {
    request: {
      method: "GET",
      mode: "cors",
      url: "https://jsonviewer.io/_next/static/old-chunk.js",
    },
    respondWith: (p: Promise<unknown>) => {
      response = p;
    },
  };
  handlers.fetch(event);
  expect(await response).toBe("prior chunk");
  expect(fetch).not.toHaveBeenCalled();
  caches.open.mockResolvedValue(cache);
  handlers.fetch(event);
  expect(await response).toEqual({ status: 200 });
  expect(cache.addAll).not.toHaveBeenCalled();
});
