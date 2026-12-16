import { test, expect } from "@playwright/test";
import { clickGeometryControl } from "../helpers/geometryControl";
import { launchSurfaceApp, closeSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test("sphere radius and plane tangency remain linked through project reopen", async () => {
  test.setTimeout(180000);
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const page = app.page;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1700, 1040);
    const t = (id: string) => page.getByTestId(id);
    await t("workspace-nav-geometry").click();
    await clickGeometryControl(page, "geometry-mode-procedural");
    await clickGeometryControl(page, "geometry-professional-action-more");
    await page.getByRole("button", { name: "Scene Script", exact: true }).click();
    await t("geometry-procedural-script-editor").fill([
      "clear", "add plane as board width=4 height=4 name=Board", "add sphere as ball radius=1 z=3 name=Ball", "select board",
    ].join("\n"));
    await t("geometry-script-to-scene").click();
    await clickGeometryControl(page, "geometry-professional-panel-analysis");
    const panel = t("geometry-directed-constraints");
    await panel.locator("summary").click();
    const rows = panel.locator("article");
    await panel.getByLabel("Constraint", { exact: true }).selectOption("Tangent");
    await panel.getByLabel("Target", { exact: true }).selectOption({ label: "Ball · sphere" });
    await panel.getByLabel("Source", { exact: true }).selectOption({ label: "Board · plane" });
    await panel.getByText("Add constraint", { exact: true }).click();
    await expect(rows.first()).toContainText("Satisfied");
    await panel.getByLabel("Constraint", { exact: true }).selectOption("Fixed radius");
    await panel.getByLabel("Value (scene units)").fill("2");
    await panel.getByText("Add constraint", { exact: true }).click();
    await expect(rows.last()).toContainText("Satisfied");
    await t("geometry-right-panel-tab-transform").click();
    const z = page.getByLabel("World position Z", { exact: true });
    await z.fill("4"); await z.press("Tab");
    await rows.first().getByRole("button", { name: "Select", exact: true }).click();
    await expect.poll(async () => Number(await z.inputValue())).toBeCloseTo(6);
    await panel.getByLabel("Value (scene units)").fill("3");
    await panel.getByText("Add constraint", { exact: true }).click();
    await expect(rows.last()).toContainText("Conflicting");
    await rows.last().getByRole("button", { name: "Remove", exact: true }).click();
    await expect(rows.last()).toContainText("Satisfied");
    await t("projects-toggle").click();
    await t("project-new-geometry-mesh").click();
    await t("project-title").fill("Constraint test");
    await t("project-save").click();
    await expect(t("project-message")).toContainText("Saved");
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.project.v1")!));
    expect(JSON.stringify(saved)).toContain("math3d.geometry.directedConstraints.v1");
    await page.reload({ waitUntil: "domcontentloaded" });
    await t("workspace-nav-geometry").waitFor();
    if (!await t("project-explorer-panel").isVisible()) await t("projects-toggle").click();
    await t("project-open-saved-" + saved.identity.id).click();
    await page.getByText("Constraint test", { exact: true }).first().waitFor();
    await t("projects-toggle").click();
    await t("workspace-nav-geometry").click();
    await clickGeometryControl(page, "geometry-professional-panel-analysis");
    if (!await rows.first().isVisible()) await panel.locator("summary").click();
    await expect(rows).toHaveCount(2);
    await expect(rows.first()).toContainText("Satisfied");
    await expect(rows.last()).toContainText("Satisfied");
  } finally { await closeSurfaceApp(app); }
});
