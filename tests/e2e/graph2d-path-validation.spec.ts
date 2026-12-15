import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow } from "./helpers/surfaceAppHarness";
import { editGraph, graphEditor, openGraphType, saveGraphEditor } from "./helpers/graphAuthoring";

async function hoverAndPin(page: Page, id: string, label: string, parameterLabel: string, pinCount: number) {
  const point = await page.locator(`[data-graph2d-path="${id}"]`).first().evaluate((path: SVGPathElement) => {
    const p = path.getPointAtLength(path.getTotalLength() * .23).matrixTransform(path.getScreenCTM()!);
    return { x: p.x, y: p.y };
  });
  await page.mouse.move(point.x, point.y);
  const card = page.getByTestId("graph2d-spatial-hover");
  await expect(card).toContainText(label);
  await expect(card).toContainText(parameterLabel);
  await expect(page.getByTestId("graph2d-spatial-hover-marker")).toBeVisible();
  await card.getByRole("button", { name: "Pin branch 1" }).click();
  await expect(page.getByTestId("graph2d-probes").first()).toContainText(`Saved probes (${pinCount}/8)`);
}

test("aliased parametric and polar loops expose incomplete evidence; narrowing restores hover and pins", async ({}, info) => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1700, 1000);
    await page.getByTestId("workspace-nav-graphs").click();
    await openGraphType(page, "Parametric");
    await graphEditor(page).getByLabel("Parametric name").fill("128-turn circle");
    await graphEditor(page).getByLabel("Parametric x expression").fill("cos(128*t)");
    await graphEditor(page).getByLabel("Parametric y expression").fill("sin(128*t)");
    await graphEditor(page).getByLabel("Parameter maximum").fill(String(2 * Math.PI));
    await saveGraphEditor(page);
    const status = page.locator(".graph2d-chart-header").getByRole("status");
    await expect(page.locator('[data-graph2d-path="parametric_1"]').first()).toBeVisible();
    // At a distant viewport a correctly drawn circle may fit within the budget.
    // It must already be a curve, and fitting it makes the tighter pixel policy explicit.
    const extent = await page.locator('[data-graph2d-path="parametric_1"]').first().evaluate((path: SVGPathElement) => {
      const box = path.getBBox(); return { width: box.width, height: box.height };
    });
    expect(extent.width).toBeGreaterThan(5);
    expect(extent.height).toBeGreaterThan(5);
    await page.getByTestId("graph2d-view-stack").getByRole("button", { name: "Fit selection", exact: true }).click();
    await expect(status).toHaveText("Sampling incomplete");
    const warning = page.getByTestId("graph2d-path-sampling-warning");
    await warning.locator("summary").click();
    await expect(warning).toContainText("unresolved-cell");
    await page.screenshot({ path: info.outputPath("parametric-incomplete.png") });
    await warning.locator("summary").click();

    await page.locator("details.graph2d-toolbar-menu summary").click();
    await page.getByTestId("graph2d-export-open").click();
    const dialog = page.getByTestId("graph2d-export");
    await dialog.getByLabel("Image size").selectOption("1024x768");
    await expect(dialog.getByRole("status")).toContainText("Sampling incomplete");
    for (const format of ["csv", "html"]) {
      const path = info.outputPath(`incomplete.${format}`);
      await app.app.evaluate(({ session }, target) => session.defaultSession.once("will-download", (_event, item) => item.setSavePath(target)), path);
      await dialog.getByRole("button", { name: format === "html" ? "Export HTML report" : "Export CSV", exact: true }).click();
      await expect.poll(() => {
        try {
          const exported = readFileSync(path, "utf8");
          return exported.includes("unresolved-cell") && exported.toLowerCase().includes("incomplete");
        }
        catch (error) {
          if (!["ENOENT", "EBUSY"].includes((error as NodeJS.ErrnoException).code ?? "")) throw error;
          return false;
        }
      }).toBe(true);
    }
    await page.screenshot({ path: info.outputPath("export-incomplete.png") });
    await page.keyboard.press("Escape");
    const more = page.locator("details.graph2d-toolbar-menu");
    if (await more.getAttribute("open") !== null) await more.locator("summary").click();

    await editGraph(page, "128-turn circle");
    await graphEditor(page).getByLabel("Parameter maximum").fill(String(2 * Math.PI / 128));
    await saveGraphEditor(page);
    await expect(status).toHaveText("Ready");
    await expect(warning).toHaveCount(0);
    await hoverAndPin(page, "parametric_1", "128-turn circle", "t ≈", 1);
    await page.screenshot({ path: info.outputPath("narrowed-parametric-pin.png") });

    await openGraphType(page, "Polar");
    await graphEditor(page).getByLabel("Polar name").fill("Repeated polar circle");
    await graphEditor(page).getByLabel("Polar radius expression").fill("2");
    await graphEditor(page).getByLabel("Angle maximum").fill(String(256 * Math.PI));
    await saveGraphEditor(page);
    await expect(page.locator('[data-graph2d-path="polar_1"]').first()).toBeVisible();
    await page.getByTestId("graph2d-view-stack").getByRole("button", { name: "Fit selection", exact: true }).click();
    await expect(status).toHaveText("Sampling incomplete");
    await expect(warning).toContainText("Repeated polar circle");
    await page.screenshot({ path: info.outputPath("polar-incomplete.png") });
    await editGraph(page, "Repeated polar circle");
    await graphEditor(page).getByLabel("Angle maximum").fill(String(2 * Math.PI));
    await saveGraphEditor(page);
    await expect(status).toHaveText("Ready");
    await hoverAndPin(page, "polar_1", "Repeated polar circle", "θ ≈", 2);
    await page.screenshot({ path: info.outputPath("narrowed-polar-pin.png") });
  } finally { await closeSurfaceApp(app); }
});
