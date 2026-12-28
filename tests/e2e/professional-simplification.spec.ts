import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

test("Guided Mesh simplifies a planar fan and saves a detached Geometry copy", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByRole("button", { name: "Mesh", exact: true }).first().click();
    await page.getByRole("button", { name: "Mesh tools", exact: true }).first().click();
    await page.getByTestId("mesh-workspace-source-summary").getByRole("button", { name: "+ Add" }).click();
    const panel = page.getByTestId("mesh-workspace-open-mesh-file");
    await panel.getByRole("checkbox", { name: "Weld coincident vertices" }).check();
    const input = panel.locator('input[type="file"]');
    await input.setInputFiles({ name: "PlanarFan.obj", mimeType: "text/plain", buffer: Buffer.from([
      "o PlanarFan", "v 1 1 0", "v 0 0 0", "v 4 0 0", "v 4 2 0", "v 0 2 0",
      "f 1 2 3", "f 1 3 4", "f 1 4 5", "f 1 5 2",
    ].join("\n")) });
    await page.getByTestId("open-module-study").click();
    const study = page.getByTestId("module-study");
    await study.getByRole("navigation", { name: "Mesh study steps" }).getByRole("button", { name: /Refine & repair/ }).click();
    await study.getByLabel("Operation").selectOption("planar-simplify");
    await expect(study.getByText("Source faces 0, 1, 2, 3 map to preview faces 0, 1.")).toBeVisible();
    const count = study.getByRole("row").filter({ has: page.getByRole("cell", { name: "Faces", exact: true }) });
    await expect(count.getByRole("cell")).toHaveText(["Faces", "4", "2"]);
    await study.getByRole("button", { name: "Save copy in Geometry" }).click();
    await expect(page.getByTestId("geometry-inspector-summary")).toContainText("planar fan simplified");
    await page.getByTestId("geometry-viewer-undo").click();
    await expect(page.getByTestId("geometry-inspector-summary")).not.toContainText("planar fan simplified");
    await page.getByTestId("geometry-viewer-redo").click();
    await expect(page.getByTestId("geometry-inspector-summary")).toContainText("planar fan simplified");
  } finally { await closeSurfaceApp(ctx); }
});
