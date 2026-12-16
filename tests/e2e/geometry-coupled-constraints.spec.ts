import { test, expect } from "@playwright/test";
import { clickGeometryControl } from "../helpers/geometryControl";
import { launchSurfaceApp, closeSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test("coupled constraints, picked references and native parameters survive project reopen", async () => {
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
      "clear", "add plane as board width=4 height=4 name=Board", "add sphere as ball radius=1 z=3 name=Ball",
      "add box as block z=4 x=3 name=Block", "select board",
    ].join("\n"));
    await t("geometry-script-to-scene").click();
    await clickGeometryControl(page, "geometry-professional-panel-analysis");
    const panel = t("geometry-directed-constraints");
    await panel.locator("summary").click();
    const rows = panel.locator("article").filter({ has: page.locator(".geometry-constraints-row") });
    const add = () => panel.getByRole("button", { name: "Add constraint", exact: true }).click();
    await panel.getByLabel("Parameter name").fill("r");
    await panel.getByLabel("Parameter expression").fill("2");
    await panel.getByRole("button", { name: "Add parameter", exact: true }).click();
    await panel.getByLabel("Constraint", { exact: true }).selectOption("Tangent");
    await panel.getByLabel("Behaviour", { exact: true }).selectOption("solve");
    await panel.getByLabel("Target", { exact: true }).selectOption({ label: "Ball · sphere" });
    await panel.getByLabel("Source", { exact: true }).selectOption({ label: "Board · plane" });
    await add();
    await expect(rows.first()).toContainText("Satisfied");
    await panel.getByLabel("Constraint", { exact: true }).selectOption("Fixed radius");
    await panel.getByLabel("Value expression").fill("r");
    await add();
    await expect(rows.last()).toContainText("r = 2");
    await expect(rows.last()).toContainText("Satisfied");
    await expect(panel).toContainText("Rank 2 / 7");
    await panel.getByLabel("Value expression").fill("");
    await panel.getByLabel("Value (scene units)").fill("3");
    await add();
    await expect(rows.last()).toContainText("Conflicting");
    await rows.last().getByRole("button", { name: "Remove", exact: true }).click();
    await expect(rows.last()).toContainText("Satisfied");

    await panel.getByLabel("Constraint", { exact: true }).selectOption("Point on plane");
    await panel.getByLabel("Target", { exact: true }).selectOption({ label: "Block · box" });
    await panel.getByLabel("Source", { exact: true }).selectOption({ label: "Board · plane" });
    await panel.getByRole("button", { name: "Pick vertex", exact: true }).click();
    const vertex = await page.evaluate(() => (window as any).__MATH3D_E2E_GEOMETRY_PICK__.commitGeometryPick({kind:"vertex",objectId:"block",vertexIndex:0}));
    expect(vertex.ok).toBe(true);
    await panel.getByRole("button", { name: "Use target selection", exact: true }).click();
    await panel.getByRole("button", { name: "Pick face", exact: true }).click();
    const face = await page.evaluate(() => (window as any).__MATH3D_E2E_GEOMETRY_PICK__.commitGeometryPick({kind:"face",objectId:"board",faceIndex:0}));
    expect(face.ok).toBe(true);
    await panel.getByRole("button", { name: "Use source selection", exact: true }).click();
    await add();
    await expect(rows.last()).toContainText("vertex [0] ← face [0]");
    await expect(rows.last()).toContainText("Satisfied");
    await rows.last().getByRole("button", { name: "Hide marker", exact: true }).click();

    await t("projects-toggle").click();
    await t("project-new-geometry-mesh").click();
    await t("project-title").fill("Coupled constraints");
    await t("project-save").click();
    await expect(t("project-message")).toContainText("Saved");
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.project.v1")!));
    expect(JSON.stringify(saved)).toContain("math3d.geometry.constraintParameters.v1");
    await page.reload({ waitUntil: "domcontentloaded" });
    await t("workspace-nav-geometry").waitFor();
    if (!await t("project-explorer-panel").isVisible()) await t("projects-toggle").click();
    await t("project-open-saved-" + saved.identity.id).click();
    await page.getByText("Coupled constraints", { exact: true }).first().waitFor();
    await t("projects-toggle").click();
    await t("workspace-nav-geometry").click();
    await clickGeometryControl(page, "geometry-professional-panel-analysis");
    if (!await rows.first().isVisible()) await panel.locator("summary").click();
    await expect(rows).toHaveCount(3);
    await expect(rows.last()).toContainText("vertex [0] ← face [0]");
    await expect(rows.last().getByRole("button", { name: "Show marker", exact: true })).toBeVisible();
    await panel.getByRole("button", { name: "Edit parameter", exact: true }).click();
    await panel.getByLabel("Parameter expression").fill("3");
    await panel.getByRole("button", { name: "Update parameter", exact: true }).click();
    await expect(rows.nth(1)).toContainText("r = 3");
    await expect(rows.nth(1)).toContainText("Satisfied");
  } finally { await closeSurfaceApp(app); }
});
