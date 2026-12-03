import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

test("Graph Report covers sources, lineage, registry, snapshots and publication preview", async ({}, info) => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page;
    await resetSurfaceAppState(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByTestId("workspace-nav-graphs").click();
    await page.getByLabel("Quick graph examples").getByRole("button", { name: /Sine and cosine/ }).click();
    await page.getByTestId("graph2d-report-open").click();
    const report = page.getByTestId("graph2d-report");
    await expect(report).toBeVisible();
    await expect(report).toContainText("2 scene objects");
    await report.getByRole("button", { name: "Save to Project", exact: true }).click();
    await report.getByRole("button", { name: "Lineage", exact: true }).click();
    await expect(report).toContainText("Authored source");
    await report.getByRole("button", { name: "Registry", exact: true }).click();
    await expect(report).toContainText("Checked data row, orbit and ODE probes");
    await page.screenshot({ path: info.outputPath("graph-report-registry.png") });
    await report.getByRole("button", { name: "Saved", exact: true }).click();
    await expect(report.getByRole("button", { name: "Export saved report Sine and cosine report" })).toBeVisible();
    await report.getByRole("button", { name: "Close Graph Report" }).click();
    await expect(page.getByTestId("graph2d-report-open")).toBeFocused();
    await page.getByTestId("graph2d-report-open").click();
    await expect(report.getByRole("button", { name: "Export saved report Sine and cosine report" })).toBeVisible();
    await report.getByRole("button", { name: "Graph image/data export", exact: true }).click();
    await expect(page.getByTestId("graph2d-publication-preview")).toBeVisible();
    await page.screenshot({ path: info.outputPath("graph-publication-preview.png") });
    await page.getByRole("button", { name: "Close graph export" }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    const header = page.locator(".math3d-main-header"), headerBox = await header.boundingBox();
    expect(headerBox!.height).toBeLessThan(80);
    expect((await page.getByTestId("graph2d-plot").boundingBox())!.height).toBeGreaterThanOrEqual(320);
    await page.getByTestId("graph2d-report-open").click();
    await report.getByRole("button", { name: "Analysis", exact: true }).click();
    await page.screenshot({ path: info.outputPath("graph-report-mobile.png") });
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: /MATH3D · Graphs/ }).click();
    await expect(page.getByTestId("workspace-nav-curves")).toBeVisible();
    await page.getByRole("button", { name: /MATH3D · Graphs/ }).click();
    await page.screenshot({ path: info.outputPath("graph-compact-mobile.png") });
  } finally { await closeSurfaceApp(app); }
});

test("time ODE inspection remains stable while reaching the immediate Pin action", async ({}, info) => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page;
    await resetSurfaceAppState(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByTestId("workspace-nav-graphs").click();
    await page.getByTestId("graph-gallery-open").click();
    const gallery = page.getByTestId("graph-gallery");
    await gallery.getByRole("button", { name: "All scenes", exact: true }).click();
    await gallery.getByLabel("Search graphs").fill("Driven trajectory");
    await gallery.getByRole("button", { name: "Open Driven trajectory", exact: true }).click();
    const point = await page.locator('[data-graph2d-path]').last().evaluate((element: SVGPathElement) => {
      const p = element.getPointAtLength(element.getTotalLength() * .45).matrixTransform(element.getScreenCTM()!);
      return { x: p.x, y: p.y };
    });
    await page.mouse.click(point.x, point.y);
    const card = page.getByTestId("graph2d-hover-values");
    await expect(card).toContainText("Selected inspection");
    const before = await card.textContent();
    await page.mouse.move(point.x + 80, point.y + 30);
    expect(await card.textContent()).toBe(before);
    await card.getByRole("button", { name: "Pin branch 1" }).click();
    await expect(page.getByTestId("graph2d-probes").first()).toContainText("Saved probes (1/8)");
    await page.screenshot({ path: info.outputPath("graph-time-ode-pin.png") });
    await card.getByRole("button", { name: "Dismiss inspection" }).click();
    await expect(card).toBeHidden();
    await page.getByTestId("main-viewer").focus();
    await page.keyboard.press(".");
    await expect(card).toContainText("Selected inspection");
    await page.keyboard.press("p");
    await expect(page.getByTestId("graph2d-probes").first()).toContainText("Saved probes (2/8)");
  } finally { await closeSurfaceApp(app); }
});
