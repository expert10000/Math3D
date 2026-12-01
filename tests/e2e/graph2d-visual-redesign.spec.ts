import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

test("Graph reading surface keeps its series, axes and export units across responsive views", async ({}, info) => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page;
    await resetSurfaceAppState(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByTestId("workspace-nav-graphs").click();
    await page.getByTestId("graph-gallery-open").click();
    await page.getByLabel("Search graphs").fill("Sine and cosine");
    await page.getByRole("button", { name: "Open Sine and cosine", exact: true }).click();
    const legend = page.getByTestId("graph2d-series-legend");
    await expect(legend.locator(".graph2d-legend-item")).toHaveCount(2);
    await expect(page.getByTestId("graph2d-view-stack")).toContainText("Sine and cosine");
    await expect.poll(() => page.getByTestId("graph2d-plot").locator("[data-graph2d-path]").count()).toBeGreaterThanOrEqual(2);

    const more = page.locator(".graph2d-toolbar-menu");
    const openMore = async () => { if (await more.getAttribute("open") === null) await more.locator("summary").click(); };
    await openMore();
    await page.getByRole("button", { name: "Grid", exact: true }).click();
    const grid = page.getByTestId("graph2d-grid-settings");
    await grid.getByLabel("X caption", { exact: true }).fill("Angle");
    await grid.getByLabel("X unit label", { exact: true }).fill("rad");
    await grid.getByLabel("Y caption", { exact: true }).fill("Amplitude");
    await grid.getByRole("button", { name: "Apply grid settings" }).click();
    await expect(page.locator(".graph2d-chart-footer")).toContainText("Angle · rad");
    await grid.getByRole("button", { name: "Close grid settings" }).click();
    await openMore();
    await page.getByTestId("graph2d-export-open").click();
    await expect(page.getByTestId("graph2d-export").getByLabel("X unit label")).toHaveValue("rad");
    await page.keyboard.press("Escape");
    if (await more.getAttribute("open") !== null) await more.locator("summary").click();

    const viewer = page.getByTestId("main-viewer");
    const box = await viewer.boundingBox();
    if (!box) throw new Error("Graph viewer is unavailable");
    await page.mouse.move(box.x + box.width * .55, box.y + box.height * .55);
    await expect(viewer.locator(".graph2d-hover-crosshair")).toBeVisible();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const probes = page.getByLabel("Graph inspector", { exact: true }).getByTestId("graph2d-probes");
    await expect(probes.getByRole("button", { name: "Pin current probe" })).toBeEnabled();
    await probes.getByRole("button", { name: "Pin current probe" }).click();
    await expect(page.getByTestId("graph2d-saved-markers").locator("[data-probe-id]")).toHaveCount(1);
    await page.screenshot({ path: info.outputPath("graph-desktop-light.png") });
    await app.app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0]?.webContents.setZoomFactor(2); });
    await expect.poll(() => page.evaluate(() => innerWidth)).toBeLessThanOrEqual(800);
    await page.screenshot({ path: info.outputPath("graph-zoom-200.png") });
    await app.app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0]?.webContents.setZoomFactor(1); });

    await page.setViewportSize({ width: 900, height: 900 });
    await expect(page.getByTestId("graph2d-view-stack")).toBeVisible();
    await expect(page.getByTestId("graph2d-plot")).toBeVisible();
    await page.screenshot({ path: info.outputPath("graph-tablet-light.png") });

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(legend).toBeVisible();
    await expect(page.getByTestId("graph2d-plot")).toBeVisible();
    const toolbarBox = await page.locator(".graph2d-toolbar").boundingBox();
    const plotBox = await page.getByTestId("graph2d-plot").boundingBox();
    if (!toolbarBox || !plotBox) throw new Error("Phone chart geometry is unavailable");
    expect(toolbarBox.y + toolbarBox.height).toBeLessThanOrEqual(plotBox.y + 2);
    expect(plotBox.height).toBeGreaterThanOrEqual(320);
    await page.screenshot({ path: info.outputPath("graph-phone-light-viewport.png") });
    await page.screenshot({ path: info.outputPath("graph-phone-light.png"), fullPage: true });
    await page.locator(".graph2d-chart-footer").scrollIntoViewIfNeeded();
    await expect(page.locator(".graph2d-chart-footer")).toBeInViewport();
    await page.screenshot({ path: info.outputPath("graph-phone-footer.png") });
    await page.locator(".graph2d-workspace").evaluate(element => { element.scrollTop = 0; });
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    await expect.poll(() => page.locator(".graph2d-toolbar button").first()
      .evaluate(element => getComputedStyle(element).backgroundColor)).toBe("rgb(23, 36, 51)");
    await page.screenshot({ path: info.outputPath("graph-phone-dark.png"), fullPage: true });
    await page.emulateMedia({ forcedColors: "active" });
    await expect(page.getByTestId("graph2d-plot")).toBeVisible();
    await page.screenshot({ path: info.outputPath("graph-phone-forced-colors.png"), fullPage: true });
  } finally { await closeSurfaceApp(app); }
});
