import { expect, test, type Page } from "@playwright/test";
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

function mobileEditorBottom({ width, height }: { width: number; height: number }) {
  // JsonViewer's pb-2 is 0.5rem, and the root font size is 4vmin.
  return height - Math.min(width, height) * 0.02;
}

async function stickyNavbarHeight(page: Page) {
  const nav = page.locator(".NavBar");
  await expect(nav).toBeInViewport({ ratio: 1 });
  const box = (await nav.boundingBox())!;
  expect(box.y).toBeCloseTo(0, 1);
  expect(
    await nav.evaluate((el) =>
      el.contains(document.elementFromPoint(innerWidth / 2, 4))
    )
  ).toBe(true);
  return box.height;
}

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

for (const width of [1366, 1920, 1024, 1023, 768, 390, 375, 320]) {
  for (const theme of ["light", "dark"]) {
    test(`Carbon placement ${width}px ${theme}`, async ({
      browserName,
      page,
    }, testInfo) => {
      test.skip(
        !enabled,
        "Requires explicitly enabled test server with intercepted Carbon requests"
      );
      const height = width === 390 ? 844 : 768;
      await page.setViewportSize({ width, height });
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
        await expect(page.locator(".NavBar")).toHaveCSS("position", "static");
        expect(ad!.width).toBe(164);
        expect(ad!.y).toBeCloseTo(boundary.y, 1);
        expect(ad!.height).toBeCloseTo(380, 1);
        expect(ad!.height).toBeLessThan(boundary.height);
        const toolbar = (await page.locator(".view-switcher").boundingBox())!;
        expect(toolbar.x).toBeCloseTo(boundary.x, 1);
        expect(toolbar.x + toolbar.width).toBeCloseTo(ad!.x + ad!.width, 1);
        expect(ad!.y + ad!.height).toBeLessThanOrEqual(height);
        expect(ad!.x - (boundary.x + boundary.width)).toBeCloseTo(
          width - ad!.x - ad!.width,
          1
        );
        expect(
          await page.evaluate(() => document.documentElement.scrollHeight)
        ).toBe(height);
      } else {
        expect(ad!.height).toBeLessThanOrEqual(160);
        const navHeight = await stickyNavbarHeight(page);
        await expect(page.locator(".carbon-ad")).toBeInViewport({ ratio: 1 });
        expect(ad!.y).toBeGreaterThan(navHeight);
        const image = (await page.locator(".carbon-img").boundingBox())!;
        const text = (await page.locator(".carbon-text").boundingBox())!;
        const attribution = (await page
          .locator(".carbon-poweredby")
          .boundingBox())!;
        expect(
          attribution.y - Math.max(image.y + image.height, text.y + text.height)
        ).toBeCloseTo(4, 1);
        for (const selector of [
          ".carbon-ad-label",
          ".carbon-img img",
          ".carbon-text",
          ".carbon-poweredby",
        ]) {
          const element = page.locator(selector);
          await expect(element).toBeVisible();
          await expect(element).toBeInViewport({ ratio: 1 });
          const bounds = (await element.boundingBox())!;
          expect(bounds.y).toBeGreaterThanOrEqual(ad!.y);
          expect(bounds.y + bounds.height).toBeLessThanOrEqual(
            ad!.y + ad!.height
          );
        }
        expect(text.y).toBeCloseTo(image.y, 1);
        expect(text.x).toBeGreaterThanOrEqual(image.x + image.width);
        expect(ad!.x).toBeCloseTo(boundary.x, 1);
        expect(ad!.x + ad!.width).toBeCloseTo(boundary.x + boundary.width, 1);
        const toolbar = (await page.locator(".view-switcher").boundingBox())!;
        expect(ad!.y + ad!.height).toBeLessThan(toolbar.y);
        expect(toolbar.y + toolbar.height).toBeCloseTo(boundary.y, 1);
        expect(boundary.y).toBeLessThan(height);
        expect(editor!.height).toBeCloseTo(height - navHeight, 0);
        const scroll = () =>
          page.evaluate(() => ({
            y: scrollY,
            max: document.documentElement.scrollHeight - innerHeight,
          }));
        const initial = await scroll();
        expect(initial.y).toBe(0);
        expect(Math.abs(initial.max - (toolbar.y - navHeight))).toBeLessThanOrEqual(1);
        // Travel past the midpoint without requesting the full scroll range.
        const wheelDelta = Math.ceil((initial.max * 3) / 4);
        const scrollBy = async (delta: number, x: number, y: number) => {
          // Playwright's synthetic wheel can bypass snap settling in Firefox.
          if (browserName === "firefox") {
            await page.evaluate(
              (top) => window.scrollBy({ top, behavior: "instant" }),
              delta
            );
          } else {
            await page.mouse.move(x, y);
            await page.mouse.wheel(0, delta);
          }
        };
        await scrollBy(wheelDelta, ad!.x + ad!.width / 2, ad!.y + 25);
        const tabs = page.locator(".view-switcher");
        await expect
          .poll(async () => Math.abs((await tabs.boundingBox())!.y - navHeight))
          .toBeLessThanOrEqual(1);
        const bottomTabs = (await tabs.boundingBox())!;
        const bottomCard = (await card.boundingBox())!;
        expect(bottomCard.height).toBeCloseTo(boundary.height, 1);
        expect(
          Math.abs(bottomCard.y + bottomCard.height - mobileEditorBottom({ width, height }))
        ).toBeLessThanOrEqual(1);
        expect((await page.locator(".carbon-ad").boundingBox())!.y + ad!.height)
          .toBeLessThan(navHeight);
        await stickyNavbarHeight(page);

        await scrollBy(-wheelDelta, width / 2, bottomTabs.y + bottomTabs.height / 2);
        await expect
          .poll(async () => Math.abs((await scroll()).y))
          .toBeLessThanOrEqual(1);
        await expect(page.locator(".carbon-ad")).toBeInViewport({ ratio: 1 });
        await stickyNavbarHeight(page);

        // Saved Pro removes both the slot and the outer scroll range.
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
        expect(await scroll()).toEqual({ y: 0, max: 0 });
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

test.describe("Carbon in a touch viewport", () => {
  test.skip(
    ({ browserName }) => browserName === "firefox",
    "Requires mobile emulation"
  );
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });

  test("keeps scrolling inside Monaco and resizes the snapped editor", async ({
    browserName,
    page,
  }) => {
    test.skip(!enabled, "Requires enabled test server");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("**/carbon.js?**", (route) =>
      route.fulfill({
        contentType: "application/javascript",
        body: mockCarbon(),
      })
    );
    await page.goto("/");
    const editor = await waitForEditor(page);
    await expect(page.locator("#carbonads")).toBeVisible();
    await expect(page.locator("html")).toHaveCSS("scroll-behavior", "auto");

    const tabs = page.locator(".view-switcher");
    const card = page.locator(".JsonViewer > .rounded-xl");
    const expectBottom = async () => {
      const navHeight = await stickyNavbarHeight(page);
      await expect
        .poll(async () => Math.abs((await tabs.boundingBox())!.y - navHeight))
        .toBeLessThanOrEqual(1);
      const { y, height } = (await card.boundingBox())!;
      expect(Math.abs(y + height - mobileEditorBottom(page.viewportSize()!)))
        .toBeLessThanOrEqual(1);
    };
    if (browserName === "chromium") {
      const session = await page.context().newCDPSession(page);
      const ad = (await page.locator(".carbon-ad").boundingBox())!;
      const x = Math.round(ad.x + ad.width / 2);
      const y = Math.round(ad.y + ad.height - 5);
      await session.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x, y }],
      });
      for (const offset of [30, 60, 90, 120, 150]) {
        await session.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [{ x, y: y - offset }],
        });
      }
      await session.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      await session.detach();
    } else {
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    }
    await expectBottom();

    await editor.click();
    await page.keyboard.insertText(JSON.stringify(Array(200).fill(0), null, 2));
    const thumb = editor.locator(
      ".overflow-guard > .monaco-scrollable-element > .scrollbar.vertical > .slider"
    );
    await expect(thumb).toBeAttached();
    const start = (await thumb.boundingBox())!.y;
    if (browserName === "chromium") {
      const box = (await editor.boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.wheel(0, -300);
    } else {
      // Playwright does not send wheel input to emulated mobile WebKit.
      await page.keyboard.press("PageUp");
    }
    await expect
      .poll(async () => (await thumb.boundingBox())!.y)
      .toBeLessThan(start);
    await expectBottom();

    await page.setViewportSize({ width: 844, height: 390 });
    await expectBottom();
    await page.setViewportSize({ width: 1366, height: 768 });
    await expect(page.locator("html")).toHaveCSS("scroll-snap-type", "none");
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    await expect(page.locator(".NavBar")).toBeInViewport({ ratio: 1 });
  });
});

test("blocked Carbon keeps the mobile slot and editor usable", async ({
  page,
}) => {
  test.skip(!enabled, "Requires enabled test server");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/carbon.js?**", (route) => route.abort());
  await page.goto("/");
  await expect(page.locator(".carbon-ad")).toBeVisible();
  await page.getByRole("button", { name: /^example$/i }).click();
  await page.getByRole("tab", { name: "View", exact: true }).click();
  await expect(page.getByLabel(/^json viewer tree$/i)).toBeVisible();
  await expect(page.locator("#carbonads")).toHaveCount(0);
  await expect(page.getByRole("complementary", { name: "Support JSON Viewer" })).toHaveCount(0);
});

for (const failure of ["blocked", "unfilled"]) {
  test(`${failure} Carbon restores the full-width desktop editor and support banner`, async ({
    page,
  }, testInfo) => {
    test.skip(!enabled, "Requires enabled test server");
    await page.setViewportSize({ width: 1366, height: 768 });
    let requests = 0;
    await page.route("**/carbon.js?**", (route) => {
      requests++;
      return failure === "blocked"
        ? route.abort()
        : route.fulfill({
            contentType: "application/javascript",
            body: `document.getElementById("_carbonads_js").insertAdjacentHTML("afterend", '<div id="carbonads"></div>');`,
          });
    });
    await page.goto("/");
    const rail = page.locator(".carbon-ad");
    const card = page.locator(".JsonViewer > .rounded-xl");
    const banner = page.getByRole("complementary", { name: "Support JSON Viewer" });
    if (failure === "unfilled") {
      await expect(page.locator("#carbonads")).toBeAttached();
      await expect(rail).toBeVisible();
      await expect(banner).toHaveCount(0);
    }
    await expect(banner).toBeVisible({ timeout: 10_000 });
    await expect(rail).toBeHidden();
    expect(await rail.boundingBox()).toBeNull();
    const fallback = (await card.boundingBox())!;
    expect(requests).toBe(1);
    await page.getByRole("button", { name: "Dismiss donation banner" }).click();
    await page.reload();
    await expect(page.locator(".editor-workspace")).toHaveAttribute("data-carbon-unfilled", "true", { timeout: 10_000 });
    await expect(banner).toHaveCount(0);
    await expect(rail).toBeHidden();
    expect(requests).toBe(2);

    // Saved Pro uses the ad-free desktop columns, with no Carbon request.
    await page.evaluate(() => {
      localStorage.setItem(
        "jsonviewer.pro.license.v1",
        JSON.stringify({ key: "test-license", valid: true, checkedAt: Date.now() })
      );
    });
    await page.reload();
    await waitForEditor(page);
    const adFree = (await card.boundingBox())!;
    expect(fallback.x).toBeCloseTo(adFree.x, 1);
    expect(fallback.width).toBeCloseTo(adFree.width, 1);
    await expect(rail).toHaveCount(0);
    await expect(banner).toHaveCount(0);
    expect(requests).toBe(2);
    await testInfo.attach("desktop-widths", {
      contentType: "application/json",
      body: JSON.stringify({ fallback: fallback.width, adFree: adFree.width }),
    });
  });
}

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
    expect(dimensions.height).toBeGreaterThan(width >= 1024 ? 380 : 160);
    for (const element of dimensions.elements) {
      expect(element.inside).toBe(true);
      expect(element.fits).toBe(true);
    }
    // Keep the viewport within the tall creative's snap area. Centering its
    // final line can bring the editor's snap point into range in WebKit.
    await page
      .locator(".carbon-poweredby")
      .evaluate((el) => el.scrollIntoView({ block: "end", behavior: "instant" }));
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
