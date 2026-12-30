import { expect, test } from "@playwright/test";
import { waitForEditor } from "./helpers/editor";

test("PWA manifest and touch metadata are installable", async ({
  page,
  request,
  browserName,
}) => {
  await page.goto("/");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
    "href",
    "/site.webmanifest"
  );
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute(
    "href",
    "/apple-touch-icon.png"
  );
  if (browserName === "chromium") {
    const session = await page.context().newCDPSession(page);
    const result = await session.send("Page.getAppManifest");
    expect(result.errors).toEqual([]);
    await session.detach();
  }
  const response = await request.get("/site.webmanifest");
  expect(response.ok()).toBe(true);
  const manifest = await response.json();
  expect(manifest.display).toBe("standalone");
  expect(manifest.name).toBe("JSON Viewer");
  expect(manifest.start_url).toBe("/");
  for (const icon of manifest.icons) {
    const result = await request.get(icon.src);
    expect(result.ok()).toBe(true);
    expect(result.headers()["content-type"]).toContain("image/png");
  }
});

test("production worker controls the app and editor works after offline reload", async ({
  page,
  context,
  request,
}) => {
  test.skip(
    !process.env.PLAYWRIGHT_PRODUCTION,
    "Service worker is intentionally disabled in development"
  );
  const sw = await request.get("/sw.js");
  expect(sw.ok()).toBe(true);
  expect(sw.headers()["cache-control"]).toContain("no-cache");
  await page.goto("/");
  await waitForEditor(page);
  await page.waitForFunction(
    () => Boolean(navigator.serviceWorker.controller),
    null,
    { timeout: 60_000 }
  );
  const keys = await page.evaluate(async () => {
    const names = (await caches.keys()).filter((name) =>
      name.startsWith("jsonviewer-shell-")
    );
    return (
      await Promise.all(
        names.map(async (name) =>
          (await (await caches.open(name)).keys()).map((r) => r.url)
        )
      )
    ).flat();
  });
  expect(keys.length).toBeGreaterThan(5);
  expect(keys.some((url) => /\/api\/|carbon|stripe/i.test(url))).toBe(false);
  await context.setOffline(true);
  await page.reload();
  await waitForEditor(page);
  await page.getByRole("button", { name: /^example$/i }).click();
  await page.getByRole("button", { name: /^format$/i }).click();
  await page.getByRole("tab", { name: "View", exact: true }).click();
  await expect(page.getByLabel(/^json viewer tree$/i)).toBeVisible();
  await context.setOffline(false);
});
