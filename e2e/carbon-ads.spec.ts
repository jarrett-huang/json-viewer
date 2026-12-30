import { expect, test } from "@playwright/test";
import { waitForEditor } from "./helpers/editor";

// Local test artwork and markup only; the network route never reaches Carbon.
const testImage = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="130" height="100"><rect width="130" height="100" fill="#28545e"/><text x="12" y="45" fill="white" font-size="13">Carbon preview</text><text x="12" y="65" fill="white" font-size="11">Test creative</text></svg>'
)}`;
const mockMarkup = `<a class="carbon-img" href="#"><img width="130" height="100" alt="Test creative" src="${testImage}"></a><a class="carbon-text" href="#">Developer tools for building, testing, and shipping your next project.</a><a class="carbon-poweredby" href="#">ads via Carbon</a>`;
const mockCarbon = `(() => { const ad = document.createElement('div'); ad.id = 'carbonads'; ad.innerHTML = ${JSON.stringify(
  mockMarkup
)}; document.getElementById('_carbonads_js').parentElement.appendChild(ad); })();`;

const enabled =
  process.env.NEXT_PUBLIC_ADS_ENABLED === "true" &&
  Boolean(
    process.env.NEXT_PUBLIC_CARBON_ZONE_ID &&
      process.env.NEXT_PUBLIC_CARBON_PLACEMENT
  );

for (const pro of [false, true]) {
  test(`Carbon network boundary (${pro ? "saved Pro" : "free"})`, async ({
    page,
  }) => {
    const requests: string[] = [];
    // No real ads are requested during tests, even if IDs are configured.
    await page.route("**/carbon.js?**", async (route) => {
      requests.push(route.request().url());
      await route.fulfill({
        contentType: "application/javascript",
        body: mockCarbon,
      });
    });
    if (pro)
      await page.addInitScript(() =>
        localStorage.setItem(
          "jsonviewer.pro.license.v1",
          JSON.stringify({
            key: "test-license",
            valid: true,
            checkedAt: Date.now(),
          })
        )
      );
    await page.goto("/");
    await expect(
      page.getByRole("tab", { name: "Edit", exact: true })
    ).toBeVisible();
    if (enabled && !pro) {
      await expect(page.locator("#carbonads")).toBeVisible();
      expect(requests).toHaveLength(1);
      expect(new URL(requests[0]).searchParams.get("format")).toBe("cover");
    } else {
      // Wait for editor hydration before asserting absence of deferred scripts.
      await page.getByRole("button", { name: /^example$/i }).click();
      expect(requests).toHaveLength(0);
      await expect(page.locator(".carbon-ad")).toHaveCount(0);
      await expect(page.locator("#_carbonads_js")).toHaveCount(0);
    }
    await expect(page.locator(".donation-banner")).toHaveCount(
      process.env.NEXT_PUBLIC_ADS_ENABLED === "true" ? 0 : 1
    );
  });
}

for (const width of [1366, 1920, 1024, 1023, 768, 375, 320]) {
  for (const theme of ["light", "dark"]) {
    test(`Carbon placement ${width}px ${theme}`, async ({ page }, testInfo) => {
      test.skip(
        !enabled,
        "Requires explicitly enabled test server with intercepted Carbon requests"
      );
      await page.setViewportSize({ width, height: 768 });
      await page.addInitScript(
        (value) => localStorage.setItem("theme", value),
        theme
      );
      await page.route("**/carbon.js?**", (route) =>
        route.fulfill({
          contentType: "application/javascript",
          body: mockCarbon,
        })
      );
      await page.goto("/");
      await waitForEditor(page);
      await expect(page.locator("#carbonads")).toBeVisible();
      await expect(page.locator(".donation-banner")).toHaveCount(0);
      const ad = await page.locator(".carbon-ad").boundingBox();
      expect(ad).not.toBeNull();
      expect(ad!.height).toBeGreaterThanOrEqual(280);
      expect(ad!.y).toBeGreaterThanOrEqual(0);
      expect(ad!.x + ad!.width).toBeLessThanOrEqual(width);
      const editor = await page.locator(".JsonViewer").boundingBox();
      if (width >= 1024) {
        expect(ad!.y + ad!.height).toBeLessThanOrEqual(768);
        expect(ad!.x).toBeGreaterThanOrEqual(editor!.x + editor!.width);
      } else {
        expect(ad!.y).toBeGreaterThanOrEqual(editor!.y + editor!.height);
        expect(ad!.y).toBeGreaterThanOrEqual(768);
        expect(ad!.y).toBeLessThan(3 * 768);
        expect(editor!.y + editor!.height).toBeCloseTo(768, 0);
        if (width === 375 && theme === "light") {
          await page.screenshot({ path: "/tmp/carbon-mobile-top.png" });
        }
        await page.locator(".carbon-poweredby").scrollIntoViewIfNeeded();
        await expect(page.locator(".carbon-poweredby")).toBeVisible();
        await expect(page.locator(".carbon-poweredby")).toBeInViewport();
        if (width === 375 && theme === "light") {
          await page.screenshot({ path: "/tmp/carbon-mobile-scrolled.png" });
        }
        // Saved Pro removes the ad without changing the editor's viewport size.
        await page.evaluate(() => {
          localStorage.setItem(
            "jsonviewer.pro.license.v1",
            JSON.stringify({
              key: "test-license",
              valid: true,
              checkedAt: Date.now(),
            })
          );
        });
        await page.reload();
        await waitForEditor(page);
        await expect(page.locator(".carbon-ad")).toHaveCount(0);
        const withoutAd = await page.locator(".JsonViewer").boundingBox();
        expect(editor!.height).toBeCloseTo(withoutAd!.height, 0);
        expect(
          await page.evaluate(() => document.documentElement.scrollHeight)
        ).toBe(768);
        return;
      }
      await expect(page.locator(".carbon-poweredby")).toBeVisible();
      await expect(page.locator(".donation-banner")).toHaveCount(0);
      if (width === 1366 && theme === "light") {
        await waitForEditor(page);
        await page.screenshot({
          path: testInfo.outputPath("carbon-desktop-preview.png"),
        });
      }
    });
  }
}

test("blocked Carbon leaves the editor usable without another ad network", async ({
  page,
}) => {
  test.skip(!enabled, "Requires enabled test server");
  await page.route("**/carbon.js?**", (route) => route.abort());
  await page.goto("/");
  await expect(page.locator(".carbon-ad")).toBeVisible();
  await page.getByRole("button", { name: /^example$/i }).click();
  await page.getByRole("tab", { name: "View", exact: true }).click();
  await expect(page.getByLabel(/^json viewer tree$/i)).toBeVisible();
  await expect(page.locator("#carbonads")).toHaveCount(0);
  await expect(page.locator(".donation-banner")).toHaveCount(0);
});
