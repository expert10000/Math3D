import { expect, test } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

test("Graph starters, docked tools, layers, unified hover and publication chrome", async ({}, info) => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page;
    await resetSurfaceAppState(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId("workspace-nav-graphs").click();
    const examples = page.getByLabel("Quick graph examples");
    await expect(examples.getByRole("button")).toHaveCount(3);
    await page.screenshot({ path: info.outputPath("graph-starters-phone.png") });
    await examples.getByRole("button", { name: /Sine and cosine/ }).click();
    await expect(page.getByTestId("graph2d-series-legend").locator(".graph2d-legend-item")).toHaveCount(2);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator(".graph2d-toolbar-group", { has: page.getByRole("button", { name: "Tools", exact: true }) })
      .getByRole("button", { name: "Tools", exact: true }).click();
    const viewer = page.getByTestId("main-viewer"), tools = page.getByTestId("graph2d-tools");
    await expect(tools).toBeVisible();
    const viewerBox = await viewer.boundingBox(), toolsBox = await tools.boundingBox();
    if (!viewerBox || !toolsBox) throw new Error("Graph and tool drawer geometry unavailable");
    expect(toolsBox.x).toBeGreaterThanOrEqual(viewerBox.x + viewerBox.width - 2);
    await page.screenshot({ path: info.outputPath("graph-tools-docked.png") });
    await tools.getByRole("button", { name: "Close graph tools" }).click();

    const box = await viewer.boundingBox();
    if (!box) throw new Error("Graph viewer unavailable");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    const hover = page.getByTestId("graph2d-hover-values");
    await expect(hover).toContainText("Sine");
    await expect(hover).toContainText("Cosine");
    await expect(hover).toContainText("Approximate interpolation");
    await expect(viewer.getByTestId("graph2d-curve-hover-marker")).toHaveCount(2);
    await expect(viewer.locator(".graph2d-hover-crosshair span")).toHaveCount(3);
    await page.screenshot({ path: info.outputPath("graph-unified-hover.png") });

    await page.locator(".graph2d-legend-select", { hasText: "Sine" }).first().click();
    await expect(page.getByTestId("graph2d-critical-markers")).toBeVisible();
    const layers = page.locator(".graph2d-layer-menu");
    await layers.locator("summary").click();
    await layers.getByLabel("Critical points").uncheck();
    await expect(page.getByTestId("graph2d-critical-markers")).toHaveCount(0);
    await expect(page.getByTestId("graph2d-series-legend").locator(".graph2d-legend-item")).toHaveCount(2);
    await layers.getByLabel("Critical points").check();
    await expect(page.getByTestId("graph2d-critical-markers")).toBeVisible();
    await page.screenshot({ path: info.outputPath("graph-layers.png") });
    await layers.locator("summary").click();

    await page.setViewportSize({ width: 900, height: 900 });
    await page.getByRole("button", { name: "Tools", exact: true }).click();
    const tabletViewer = await viewer.boundingBox(), tabletTools = await tools.boundingBox();
    if (!tabletViewer || !tabletTools) throw new Error("Tablet graph and tool drawer geometry unavailable");
    expect(tabletViewer.height).toBeGreaterThanOrEqual(320);
    expect(tabletTools.y).toBeGreaterThanOrEqual(tabletViewer.y + tabletViewer.height - 2);
    await page.screenshot({ path: info.outputPath("graph-tools-tablet.png") });
    await tools.getByRole("button", { name: "Close graph tools" }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Tools", exact: true }).click();
    const phoneViewer = await viewer.boundingBox(), phoneTools = await tools.boundingBox();
    if (!phoneViewer || !phoneTools) throw new Error("Phone graph and tool drawer geometry unavailable");
    expect(phoneTools.y).toBeGreaterThanOrEqual(phoneViewer.y + phoneViewer.height - 2);
    const zoomBox = await page.getByRole("button", { name: "Zoom in" }).boundingBox();
    expect(zoomBox?.width).toBeGreaterThanOrEqual(24);
    expect(zoomBox?.height).toBeGreaterThanOrEqual(24);
    await tools.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("graph-tools-phone.png") });
    await tools.getByRole("button", { name: "Close graph tools" }).click();
    await page.setViewportSize({ width: 1440, height: 900 });

    await page.locator(".graph2d-toolbar-menu > summary").click();
    await page.getByTestId("graph2d-export-open").click();
    const dialog = page.getByTestId("graph2d-export");
    await expect(dialog.getByRole("button", { name: "Export SVG" })).toBeEnabled();
    const path = info.outputPath("graph-with-legend.svg");
    await app.app.evaluate(({ session }, target) => session.defaultSession.once("will-download", (_event, item) => item.setSavePath(target)), path);
    await dialog.getByRole("button", { name: "Export SVG" }).click();
    await expect.poll(() => existsSync(path) && readFileSync(path).length > 0).toBe(true);
    const svg = readFileSync(path, "utf8");
    expect(svg).toContain('data-graph2d-publication-chrome="true"');
    expect(svg).toContain("Sine");
    expect(svg).toContain("Cosine");
  } finally { await closeSurfaceApp(app); }
});
