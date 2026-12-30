import { expect, test } from "@playwright/test";
import { waitForEditor } from "./helpers/editor";

// Local test artwork and markup only; the network route never reaches Carbon.
const testImage = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="130" height="100"><rect width="130" height="100" fill="#28545e"/><text x="12" y="45" fill="white" font-size="13">Carbon preview</text><text x="12" y="65" fill="white" font-size="11">Test creative</text></svg>'
)}`;
// Reproduce cover's injected reset, palette and nested padding. A flat legacy
// creative would miss both the dark-mode override and the narrow-slot overflow.
const coverStyles = `
#carbon-responsive { all:initial; color:inherit; --carbon-padding:1em; --carbon-bg-primary:#fafafa; --carbon-bg-secondary:#ebebeb; --carbon-text-color:#333; display:flex; flex-direction:column; font:14px/1.5 system-ui; gap:1ex; min-inline-size:130px; max-inline-size:400px }
#carbon-responsive * { all:revert; color:inherit; font:inherit; margin:unset; padding:unset }
#carbon-responsive .carbon-responsive-wrap { display:flex; flex-wrap:wrap; gap:var(--carbon-padding); padding:var(--carbon-padding); background:var(--carbon-bg-primary); border:1px solid var(--carbon-bg-secondary) }
#carbon-responsive a, #carbon-responsive a:hover { color:var(--carbon-text-color) }
#carbon-responsive .carbon-img { flex:0 0 130px }
#carbon-responsive .carbon-img img[width="130"] { width:130px; height:100px }
#carbon-responsive .carbon-text { flex-basis:20ch; flex-grow:1 }
#carbon-responsive .carbon-poweredby { opacity:.5; font-size:.85em; text-align:right }
`;
const creativeText =
  "Developer tools for building, testing, and shipping your next project.";
function mockCarbon(text = creativeText) {
  const markup = `<div id="carbon-responsive"><style>${coverStyles}</style><div class="carbon-responsive-wrap"><a class="carbon-img" href="#"><img width="130" height="100" alt="Test creative" src="${testImage}"></a><a class="carbon-text" href="#">${text}</a></div><a class="carbon-poweredby" href="#">ads via Carbon</a></div>`;
  return `(() => { const ad = document.createElement('div'); ad.id = 'carbonads'; ad.innerHTML = ${JSON.stringify(
    markup
  )}; document.getElementById('_carbonads_js').parentElement.appendChild(ad); })();`;
}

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
        body: mockCarbon(),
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
          body: mockCarbon(),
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
      const card = page.locator(".JsonViewer .rounded-xl");
      const boundary = (await card.boundingBox())!;
      expect(
        await page
          .locator(".carbon-ad")
          .evaluate((el) => getComputedStyle(el).borderRadius)
      ).toBe("12px");
      await expect(page.locator(".carbon-ad")).toHaveCSS("overflow", "visible");
      const textColor =
        theme === "dark" ? "rgb(173, 186, 186)" : "rgb(89, 102, 107)";
      for (const selector of [".carbon-text", ".carbon-poweredby"]) {
        await expect(page.locator(selector)).toHaveCSS("color", textColor);
      }
      await expect(page.locator(".carbon-responsive-wrap")).toHaveCSS(
        "background-color",
        theme === "dark" ? "rgb(20, 26, 26)" : "rgb(252, 252, 252)"
      );
      await expect(page.locator(".carbon-ad")).toHaveCSS(
        "border-color",
        theme === "dark" ? "rgb(41, 51, 51)" : "rgb(232, 236, 236)"
      );
      const fill = await page.locator(".carbon-ad").evaluate((el) => {
        const style = getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        const image = el.querySelector("img")!;
        const imageRect = image.getBoundingClientRect();
        const attribution = el
          .querySelector(".carbon-poweredby")!
          .getBoundingClientRect();
        return {
          top: parseFloat(style.paddingTop),
          bottom: parseFloat(style.paddingBottom),
          contentWidth:
            rect.width -
            parseFloat(style.borderLeftWidth) -
            parseFloat(style.borderRightWidth) -
            parseFloat(style.paddingLeft) -
            parseFloat(style.paddingRight),
          imageWidth: imageRect.width,
          aspect: imageRect.width / imageRect.height,
          attributionBottom:
            rect.bottom -
            attribution.bottom -
            parseFloat(style.borderBottomWidth),
          horizontalOverflow: document.documentElement.scrollWidth > innerWidth,
        };
      });
      expect(fill.top).toBeLessThan(fill.bottom);
      expect(fill.imageWidth).toBeCloseTo(
        width >= 1024 ? fill.contentWidth : 130,
        1
      );
      expect(fill.aspect).toBeCloseTo(1.3, 2);
      expect(fill.attributionBottom).toBeCloseTo(fill.bottom, 1);
      expect(fill.horizontalOverflow).toBe(false);
      const contrast = await page.locator(".carbon-ad").evaluate((el) => {
        const luminance = (color: string) => {
          const channels = color
            .match(/\d+/g)!
            .slice(0, 3)
            .map(Number)
            .map((n) => {
              const c = n / 255;
              return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
            });
          return (
            channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
          );
        };
        const style = getComputedStyle(el);
        const values = [
          luminance(style.color),
          luminance(style.backgroundColor),
        ];
        return (Math.max(...values) + 0.05) / (Math.min(...values) + 0.05);
      });
      expect(contrast).toBeGreaterThanOrEqual(4.5);
      if (width >= 1024) {
        expect(ad!.y).toBeCloseTo(boundary.y, 1);
        expect(ad!.height).toBeCloseTo(380, 1);
        expect(ad!.height).toBeLessThan(boundary.height);
        const toolbar = (await page.locator(".view-switcher").boundingBox())!;
        expect(toolbar.x).toBeCloseTo(boundary.x, 1);
        expect(toolbar.x + toolbar.width).toBeCloseTo(ad!.x + ad!.width, 1);
        expect(ad!.y + ad!.height).toBeLessThanOrEqual(768);
        expect(ad!.x - (boundary.x + boundary.width)).toBeCloseTo(
          width - ad!.x - ad!.width,
          1
        );
      } else {
        expect(ad!.height).toBeCloseTo(280, 1);
        const image = (await page.locator(".carbon-img").boundingBox())!;
        const text = (await page.locator(".carbon-text").boundingBox())!;
        expect(text.y).toBeCloseTo(image.y, 1);
        expect(text.x).toBeGreaterThanOrEqual(image.x + image.width);
        expect(ad!.x).toBeCloseTo(boundary.x, 1);
        expect(ad!.x + ad!.width).toBeCloseTo(boundary.x + boundary.width, 1);
        expect(ad!.y).toBeGreaterThanOrEqual(editor!.y + editor!.height);
        expect(ad!.y).toBeGreaterThanOrEqual(768);
        expect(ad!.y).toBeLessThan(3 * 768);
        expect(editor!.y + editor!.height).toBeCloseTo(768, 0);
        if (width === 375 && theme === "light") {
          await page.screenshot({ path: "/tmp/carbon-mobile-top.png" });
        }
        await page.evaluate(() =>
          window.scrollTo(0, document.documentElement.scrollHeight)
        );
        const bottomGap = await page
          .locator(".carbon-ad")
          .evaluate((el) => innerHeight - el.getBoundingClientRect().bottom);
        // rem sizing and document scroll rounding can contribute a subpixel.
        expect(bottomGap).toBeGreaterThanOrEqual(23);
        expect(bottomGap).toBeLessThanOrEqual(25);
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

for (const width of [320, 375, 768, 1023, 1024, 1366, 1920]) {
  test(`Carbon long creative grows without cropping at ${width}px`, async ({
    page,
  }) => {
    test.skip(!enabled, "Requires enabled test server");
    await page.setViewportSize({ width, height: 768 });
    await page.emulateMedia({ colorScheme: "light" });
    await page.addInitScript(() => localStorage.setItem("theme", "light"));
    await page.route("**/carbon.js?**", (route) =>
      route.fulfill({
        contentType: "application/javascript",
        body: mockCarbon(
          creativeText.repeat(30) + " https://example.test/" + "long".repeat(30)
        ),
      })
    );
    await page.goto("/");
    await waitForEditor(page);
    await expect(page.locator("#carbonads")).toBeVisible();
    const dimensions = await page.locator(".carbon-ad").evaluate((ad) => {
      const outer = ad.getBoundingClientRect();
      return {
        height: outer.height,
        elements: [
          ...ad.querySelectorAll<HTMLElement>(
            "#carbonads, #carbon-responsive, .carbon-responsive-wrap, .carbon-text, .carbon-img, img, .carbon-poweredby"
          ),
        ].map((el) => {
          const r = el.getBoundingClientRect();
          return {
            inside:
              r.left >= outer.left &&
              r.right <= outer.right &&
              r.top >= outer.top &&
              r.bottom <= outer.bottom,
            fits:
              el.scrollHeight <= el.clientHeight + 1 &&
              el.scrollWidth <= el.clientWidth + 1,
            overflow: getComputedStyle(el).overflow,
          };
        }),
      };
    });
    expect(dimensions.height).toBeGreaterThan(280);
    expect(dimensions.height).toBeGreaterThan(width >= 1024 ? 380 : 280);
    for (const element of dimensions.elements) {
      expect(element.inside).toBe(true);
      expect(element.fits).toBe(true);
    }
    await page.locator(".carbon-poweredby").scrollIntoViewIfNeeded();
    await expect(page.locator(".carbon-poweredby")).toBeInViewport();
    // Exercise the app toggle with an opposing OS preference, after cover CSS loads.
    await page.getByRole("button", { name: /^Theme:/ }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(page.locator(".carbon-text")).toHaveCSS(
      "color",
      "rgb(173, 186, 186)"
    );
    await expect(page.locator(".carbon-poweredby")).toHaveCSS(
      "color",
      "rgb(173, 186, 186)"
    );
  });
}
