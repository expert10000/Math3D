import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";
import { openGraphType, saveGraphEditor } from "./helpers/graphAuthoring";

test("an added phase portrait shows its own nearby-orbit hover readout", async ({}, info) => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page;
    await resetSurfaceAppState(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByTestId("workspace-nav-graphs").click();
    await page.getByLabel("Quick graph examples").getByRole("button", { name: /Sine and cosine/ }).click();
    await openGraphType(page, "Phase portrait");
    await saveGraphEditor(page);
    const seed = page.locator("[data-graph2d-phase-seed]").first();
    await expect(seed).toBeVisible();
    const box = await seed.boundingBox();
    if (!box) throw new Error("Phase orbit seed is unavailable");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    const hover = page.getByTestId("graph2d-hover-values");
    await expect(hover).toContainText("Sine");
    await expect(hover).toContainText("Cosine");
    await expect(hover.getByTestId("graph2d-phase-hover")).toContainText("Phase portrait");
    await expect(hover.getByTestId("graph2d-phase-hover")).toContainText("Nearest plotted orbit");
    await expect(page.getByTestId("graph2d-phase-hover-marker")).toBeVisible();
    await page.screenshot({ path: info.outputPath("graph-added-phase-orbit-hover.png") });
  } finally { await closeSurfaceApp(app); }
});
