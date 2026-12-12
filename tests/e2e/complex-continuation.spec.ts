import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test.describe.serial("C10 adaptive Complex continuation", () => {
  let ctx: LaunchedSurfaceApp | null = null;
  test.beforeAll(async () => { ctx = await launchSurfaceApp({ MATH3D_E2E: "1" }); });
  test.afterAll(async () => { await closeSurfaceApp(ctx); });
  test("publishes square-root monodromy only after validated lifting", async () => {
    const page = ctx!.page;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx!, 1700, 1050);
    await page.getByTestId("workspace-nav-complex_analysis").click();
    const workspace = page.getByRole("banner");
    await workspace.getByRole("button", { name: "Complex map", exact: true }).click();
    const panel = page.getByTestId("complex-map-controls");
    await expect(panel.getByTestId("complex-map-build-status")).toHaveText("Surface matches controls", { timeout: 30000 });
    const tool = panel.getByTestId("complex-map-workbench");
    await tool.getByRole("button", { name: "Contours", exact: true }).click();
    await tool.getByLabel("Contour center real", { exact: true }).fill("1.2");
    await tool.getByLabel("Contour radius", { exact: true }).fill("0.4");
    const saved = tool.getByTestId("complex-map-saved-contours");
    await saved.getByRole("button", { name: "Save contour", exact: true }).click();
    await expect(saved.getByRole("combobox")).toHaveValue("map-contour-1");

    await workspace.getByRole("button", { name: "Branch Lab", exact: true }).click();
    await page.getByRole("button", { name: "sqrt(z)", exact: true }).click();
    await page.getByRole("combobox", { name: "Geometry view" }).selectOption({ label: "Branch" });
    await page.getByTestId("analyze-complex-continuation").click();
    const inspector = page.getByTestId("complex-continuation-inspector");
    await expect(inspector).toContainText("adaptive path lifting · validated");
    await expect(inspector).toContainText("monodromy: 0->1, 1->0");
    await expect(inspector).toContainText(/samples: \d+ → \d+/);

    await workspace.getByRole("button", { name: "Complex map", exact: true }).click();
    const contours = saved.getByRole("combobox");
    await expect(contours.locator("option:not([disabled])")).toHaveCount(1);
    await contours.selectOption("map-contour-1");
    await expect(tool.getByLabel("Contour center real", { exact: true })).toHaveValue("1.2");
    await expect(tool.getByLabel("Contour radius", { exact: true })).toHaveValue("0.4");
  });
});
