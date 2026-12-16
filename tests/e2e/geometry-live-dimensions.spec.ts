import { test, expect } from "@playwright/test";
import { clickGeometryControl } from "../helpers/geometryControl";
import { launchSurfaceApp, closeSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test("a distance drives a circle through a transform and project reload", async () => {
  test.setTimeout(180000);
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const page = app.page;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1700, 1040);
    const control = (id: string) => page.getByTestId(id);
    await control("workspace-nav-geometry").click();
    await clickGeometryControl(page, "geometry-mode-procedural");
    await clickGeometryControl(page, "geometry-professional-action-more");
    await page.getByRole("button", { name: "Scene Script", exact: true }).click();
    await control("geometry-procedural-script-editor").fill([
      "clear", "add box as left width=1 x=0 name=Left", "add sphere as right radius=1 x=3 name=Right", "select right",
    ].join("\n"));
    await control("geometry-script-to-scene").click();
    await clickGeometryControl(page, "geometry-professional-panel-analysis");
    const panel = control("geometry-live-dimensions");
    await panel.locator("summary").click();
    await panel.getByLabel("A object").selectOption({ index: 1 });
    await panel.getByLabel("B object").selectOption({ index: 2 });
    await panel.getByText("Save measurement").click();
    const rows = panel.locator("article");
    await expect(rows.first()).toContainText("d = 3 u");
    await panel.getByText("Use as radius").click();
    await panel.getByLabel("A object").selectOption({ index: 1 });
    await panel.getByText("Construct circle").click();
    await control("geometry-right-panel-tab-transform").click();
    const x = page.getByLabel("World position X", { exact: true });
    await x.fill("5");
    await x.press("Tab");
    await expect(rows.first()).toContainText("d = 5 u");
    await expect(rows.last()).toContainText("d1 = 5 u");
    await control("projects-toggle").click();
    await control("project-new-geometry-mesh").click();
    await control("project-title").fill("Live dimensions");
    await control("project-save").click();
    await expect(control("project-message")).toContainText("Saved");
    const id = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.project.v1")!).identity.id);
    await page.reload({ waitUntil: "domcontentloaded" });
    await control("workspace-nav-geometry").waitFor();
    if (!await control("project-explorer-panel").isVisible()) await control("projects-toggle").click();
    await control("project-open-saved-" + id).click();
    await page.getByText("Live dimensions", { exact: true }).first().waitFor();
    await control("projects-toggle").click();
    await control("workspace-nav-geometry").click();
    await clickGeometryControl(page, "geometry-professional-panel-analysis");
    if (!await rows.first().isVisible()) await panel.locator("summary").click();
    await expect(rows).toHaveCount(2);
    await expect(rows.first()).toContainText("d = 5 u");
    await expect(rows.last()).toContainText("d1 = 5 u");
  } finally {
    await closeSurfaceApp(app);
  }
});
