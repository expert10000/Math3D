import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

test("a checked plotted data row can be pinned from its hover card", async ({}, info) => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page;
    await resetSurfaceAppState(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByTestId("workspace-nav-graphs").click();
    await page.getByTestId("graph-gallery-open").click();
    const gallery = page.getByTestId("graph-gallery");
    await gallery.getByRole("button", { name: "All scenes", exact: true }).click();
    await gallery.getByLabel("Search graphs").fill("missing data");
    await gallery.getByRole("button", { name: "Open Endpoints and missing data", exact: true }).click();
    const path = page.locator('[data-graph2d-path]').last();
    await expect(path).toBeVisible();
    const point = await path.evaluate((element: SVGPathElement) => {
      const local = element.getPointAtLength(0), screen = local.matrixTransform(element.getScreenCTM()!);
      return { x: screen.x, y: screen.y };
    });
    await page.mouse.move(point.x, point.y);
    const hover = page.getByTestId("graph2d-spatial-hover");
    await expect(hover).toContainText("Measured series");
    await expect(hover).toContainText("Row row_");
    await hover.getByRole("button", { name: /Pin branch/ }).first().click();
    const probes = page.getByTestId("graph2d-probes").first();
    await expect(probes).toContainText("Saved probes (1/8)");
    await expect(probes).toContainText("current");
    await page.screenshot({ path: info.outputPath("graph-checked-row-pinned.png") });
  } finally { await closeSurfaceApp(app); }
});
