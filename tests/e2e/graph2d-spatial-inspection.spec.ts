import { expect, test, type Page } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";
import { graphEditor, openGraphType, saveGraphEditor } from "./helpers/graphAuthoring";

async function plottedPoint(page: Page, pathSelector: string) {
  return page.locator(pathSelector).evaluate((element: SVGPathElement) => {
    const point = element.getPointAtLength(element.getTotalLength() * .23),
      screen = point.matrixTransform(element.getScreenCTM()!);
    return { x: screen.x, y: screen.y };
  });
}

test("parametric and polar geometry supports hover, direct pinning, keyboard stepping and touch", async ({}, info) => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page;
    await resetSurfaceAppState(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByTestId("workspace-nav-graphs").click();
    await openGraphType(page, "Parametric");
    await graphEditor(page).getByLabel("Parametric name").fill("Loop");
    await graphEditor(page).getByLabel("Parametric x expression").fill("cos(t)");
    await graphEditor(page).getByLabel("Parametric y expression").fill("sin(t)");
    await saveGraphEditor(page);
    const paramPoint = await plottedPoint(page, '[data-graph2d-path="parametric_1"]');
    await page.mouse.move(paramPoint.x, paramPoint.y);
    const spatial = page.getByTestId("graph2d-spatial-hover");
    await expect(spatial).toContainText("Loop");
    await expect(spatial).toContainText("t ≈");
    await expect(page.getByTestId("graph2d-spatial-hover-marker")).toBeVisible();
    await page.screenshot({ path: info.outputPath("graph-parametric-hover.png") });

    await page.keyboard.down("Shift");
    await page.mouse.click(paramPoint.x, paramPoint.y);
    await page.keyboard.up("Shift");
    const probes = page.getByTestId("graph2d-probes").first();
    await expect(probes).toContainText("Saved probes (1/8)");
    await expect(probes).toContainText("t=");
    const viewer = page.getByTestId("main-viewer");
    await viewer.focus();
    await page.keyboard.press(".");
    await expect(page.getByTestId("graph2d-probe-parameter").last()).toBeVisible();
    await page.keyboard.press("p");
    await expect(probes).toContainText("Saved probes (2/8)");
    await expect(probes).toContainText("Δt=");
    await page.screenshot({ path: info.outputPath("graph-parametric-pins.png") });

    await openGraphType(page, "Polar");
    await graphEditor(page).getByLabel("Polar name").fill("Polar ring");
    await graphEditor(page).getByLabel("Polar radius expression").fill("2");
    await saveGraphEditor(page);
    const polarPoint = await plottedPoint(page, '[data-graph2d-path="polar_1"]');
    await page.mouse.move(polarPoint.x, polarPoint.y);
    await expect(spatial).toContainText("Polar ring");
    await expect(spatial).toContainText("θ ≈");
    await page.mouse.dblclick(polarPoint.x, polarPoint.y);
    await expect(probes).toContainText("Saved probes (3/8)");
    await expect(probes).toContainText("θ=");

    const touch = await page.context().newCDPSession(page);
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart",
      touchPoints: [{ x: polarPoint.x, y: polarPoint.y }] });
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(page.getByTestId("graph2d-probe-parameter").last()).toBeVisible();
    await expect(spatial).toContainText("θ ≈");
    await page.screenshot({ path: info.outputPath("graph-polar-touch.png") });
  } finally { await closeSurfaceApp(app); }
});
