import { expect, test, type Page } from "@playwright/test";
import { waitForEditor } from "./helpers/editor";

const viewports = [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 767, height: 600 },
  { width: 768, height: 600 },
  { width: 800, height: 600 },
  { width: 1024, height: 500 },
  { width: 1366, height: 768 },
  { width: 2560, height: 720 },
  { width: 3840, height: 2160 },
];

async function expectNoPageOverflow(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}

for (const viewport of viewports) {
  test(`controls and content fit at ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    // CI runs the dev server under load; Monaco + tree + dialog need headroom.
    test.setTimeout(60_000);
    await page.setViewportSize(viewport);
    await page.goto("/");
    const editor = await waitForEditor(page);
    await expectNoPageOverflow(page);
    for (const name of ["Share URL", "More options", /^Theme:/]) {
      const button = page.getByRole("button", { name });
      await expect(button).toBeInViewport({ ratio: 1 });
      const bounds = (await button.boundingBox())!;
      expect(bounds.height).toBeGreaterThanOrEqual(24);
    }
    const editorBounds = (await editor.boundingBox())!;
    expect(editorBounds.height).toBeGreaterThan(100);
    expect(editorBounds.y + editorBounds.height).toBeLessThanOrEqual(
      viewport.height,
    );
    const toolbar = page.locator(".JsonViewerEditor .JsonViewerToolBar");
    const toolbarBounds = (await toolbar.boundingBox())!;
    expect(editorBounds.y).toBeCloseTo(
      toolbarBounds.y + toolbarBounds.height,
      0,
    );
    // Horizontal toolbar scrolling must keep the last action reachable on phones.
    const example = page.getByRole("button", { name: /^example$/i });
    await example.click();
    await page.getByRole("tab", { name: "View", exact: true }).click();
    const tree = page.getByRole("tree", { name: /json viewer tree/i });
    await expect(tree).toBeVisible({ timeout: 15_000 });
    await expect(page.getByLabel(/key json/i)).toBeInViewport();
    const treeBounds = (await tree.boundingBox())!;
    expect(treeBounds.y + treeBounds.height).toBeLessThanOrEqual(
      viewport.height,
    );
    expect(treeBounds.height).toBeGreaterThan(100);
    const labelSize = await tree
      .locator(".MuiTreeItem-label")
      .first()
      .evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
    expect(labelSize).toBeGreaterThanOrEqual(14);
    expect(labelSize).toBeLessThanOrEqual(20);
    await expectNoPageOverflow(page);

    await page.getByRole("button", { name: "More options" }).click();
    const dialog = page.getByRole("dialog", {
      name: /json viewer information/i,
    });
    await expect(dialog).toBeInViewport({ ratio: 1, timeout: 15_000 });
    await expect(
      dialog.locator(".title"),
    ).toBeInViewport();
    const content = dialog.locator(".inner-content");
    expect(
      await content.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    await page.getByRole("button", { name: "Close information panel" }).click();
    await expect(dialog).toBeHidden();
    await page.getByRole("tab", { name: "Edit", exact: true }).click();
    await expect(editor).toBeVisible();
  });
}

async function controlSizes(page: Page) {
  return page.evaluate(() => {
    const selectors = [
      ".NavBar",
      ".NavBar .nav-icon",
      ".view-switcher-button",
      ".JsonViewerEditor .JsonViewerToolBar",
      ".tool-bar-button-label",
      ".JsonViewer",
      ".JsonViewer > .rounded-surface",
    ];
    return selectors.map((selector) => {
      const el = document.querySelector(selector)!;
      const style = getComputedStyle(el);
      return {
        fontSize:
          selector.includes("button") || selector.includes("nav-icon")
            ? style.fontSize
            : undefined,
        padding: style.padding,
        borderRadius: style.borderRadius,
        // Only compare fixed controls, not the fluid editor card or workspace.
        height:
          selector.startsWith(".JsonViewer") && !selector.includes("ToolBar")
            ? undefined
            : style.height,
      };
    });
  });
}

for (const theme of ["light", "dark"]) {
  test(`sizing stays stable through resizing and root font changes in ${theme}`, async ({
    page,
  }) => {
    await page.addInitScript(
      (theme) => localStorage.setItem("theme", theme),
      theme,
    );
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto("/");
    await waitForEditor(page);
    const desktop = await controlSizes(page);
    for (const viewport of [
      { width: 1366, height: 390 },
      { width: 2560, height: 1080 },
      { width: 3840, height: 2160 },
    ]) {
      await page.setViewportSize(viewport);
      expect(await controlSizes(page)).toEqual(desktop);
    }
    // A root-font change used to scale Tailwind geometry independently of Monaco.
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "32px";
    });
    expect(await controlSizes(page)).toEqual(desktop);
    await page.evaluate(() => {
      document.documentElement.style.removeProperty("font-size");
    });
    await page.setViewportSize({ width: 390, height: 844 });
    const mobile = await controlSizes(page);
    await page.setViewportSize({ width: 320, height: 568 });
    expect(await controlSizes(page)).toEqual(mobile);
    await expectNoPageOverflow(page);
  });
}

for (const path of [
  "/privacy",
  "/terms",
  "/missing-sizing-test-page",
  "/pro",
]) {
  test(`${path} remains readable on narrow and short screens`, async ({
    page,
  }) => {
    for (const viewport of [
      { width: 320, height: 568 },
      { width: 1440, height: 320 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto(path);
      const main = page.locator("main").last();
      if (path === "/pro") {
        // The disabled Pro page intentionally shows a paragraph instead of a heading.
        await expect(main).toContainText(/PRO/i);
      } else {
        await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
      }
      await expect(
        page.getByRole("button", { name: /^Theme:/ }),
      ).toBeInViewport({ ratio: 1 });
      await expectNoPageOverflow(page);
      expect(
        await main.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
    }
  });
}
