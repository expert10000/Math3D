import { expect, test, type Page } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

type BenchmarkWindow = Window & {
  __MATH3D_E2E_MESH_BENCHMARK__?: {
    loadBenchmarkModel(id: string): Promise<{ ok: boolean; error?: string }>;
  };
};

async function openGuidedObj(page: Page, name: string, lines: string[]) {
  await page.getByRole("button", { name: "Mesh", exact: true }).first().click();
  await page.getByRole("button", { name: "Mesh tools", exact: true }).first().click();
  await page.getByTestId("mesh-workspace-source-summary").getByRole("button", { name: "+ Add" }).click();
  const file = page.getByTestId("mesh-workspace-open-mesh-file");
  await file.getByRole("checkbox", { name: "Weld coincident vertices" }).check();
  await file.locator('input[type="file"]').setInputFiles({ name, mimeType: "text/plain", buffer: Buffer.from(lines.join("\n")) });
  await expect(page.getByTestId("mesh-context-selection-label")).toHaveText(`Selected object: ${name}`);
  await file.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByTestId("open-module-study").click();
  return page.getByTestId("module-study");
}

test("guided repair caps the selected boundary and saves an independent Geometry copy", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByRole("button", { name: "Mesh", exact: true }).first().click();
    await page.waitForFunction(() => !!(window as BenchmarkWindow).__MATH3D_E2E_MESH_BENCHMARK__);
    const loaded = await page.evaluate(() =>
      (window as BenchmarkWindow).__MATH3D_E2E_MESH_BENCHMARK__!.loadBenchmarkModel("open-boundary"));
    expect(loaded.ok, loaded.error).toBe(true);

    await page.getByTestId("open-module-study").click();
    const study = page.getByTestId("module-study");
    await study.getByTestId("study-next").click();
    await study.getByLabel("Operation").selectOption("cap");
    const face = study.getByRole("spinbutton", { name: "Source face value" });
    await face.fill("3");
    await face.press("Enter");
    await expect(study.getByRole("status")).toContainText("20 / 20 cap and source face pairs checked.");
    const boundary = study.getByRole("row").filter({ has: page.getByRole("cell", { name: "Boundary", exact: true }) });
    await expect(boundary.getByRole("cell").nth(1)).toHaveText("4");
    await expect(boundary.getByRole("cell").nth(2)).toHaveText("0");
    const shell = study.getByRole("row").filter({ has: page.getByRole("cell", { name: "Oriented shell volume (u³)", exact: true }) });
    await expect(shell.getByRole("cell").nth(1)).toHaveText("—");
    expect(Number(await shell.getByRole("cell").nth(2).innerText())).toBeGreaterThan(0);

    const save = study.getByRole("button", { name: "Save copy in Geometry" });
    await expect(save).toBeEnabled();
    await save.click();
    await expect(page.getByTestId("geometry-inspector-summary")).toContainText("capped");
    await page.getByTestId("geometry-viewer-undo").click();
    await expect(page.getByTestId("geometry-inspector-summary")).not.toContainText("capped");
    await page.getByTestId("geometry-viewer-redo").click();
    await expect(page.getByTestId("geometry-inspector-summary")).toContainText("capped");

    await page.getByRole("button", { name: "Mesh", exact: true }).first().click();
    await page.getByTestId("open-module-study").click();
    await expect(study.getByText("Boundary edges", { exact: true }).locator("..").locator("dd")).toHaveText("4");
  } finally {
    await closeSurfaceApp(ctx);
  }
});

test("guided nonmanifold repair rejects a bad winding and saves only the safe face removal", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByRole("button", { name: "Mesh", exact: true }).first().click();
    await page.waitForFunction(() => !!(window as BenchmarkWindow).__MATH3D_E2E_MESH_BENCHMARK__);
    const loaded = await page.evaluate(() =>
      (window as BenchmarkWindow).__MATH3D_E2E_MESH_BENCHMARK__!.loadBenchmarkModel("non-manifold-edge"));
    expect(loaded.ok, loaded.error).toBe(true);

    await page.getByTestId("open-module-study").click();
    const study = page.getByTestId("module-study");
    const issues = study.getByRole("navigation", { name: "Mesh study steps" }).getByRole("button", { name: /Topology issues/ });
    await issues.click();
    await expect(study.getByLabel("Issue type")).toHaveValue("Nonmanifold edges");
    const incident = study.getByRole("group", { name: "Incident source faces" });
    await incident.getByRole("button", { name: "Face 1", exact: true }).click();
    await study.getByRole("button", { name: "Open repair preview" }).click();
    const save = study.getByRole("button", { name: "Save copy in Geometry" });
    await expect(study.getByRole("alert")).toHaveText("The preview introduces an inconsistent shared-edge winding.");
    await expect(save).toBeDisabled();

    await issues.click();
    await incident.getByRole("button", { name: "Face 2", exact: true }).click();
    await study.getByRole("button", { name: "Open repair preview" }).click();
    const counts = study.getByRole("row").filter({ has: page.getByRole("cell", { name: "Nonmanifold edges", exact: true }) });
    await expect(counts.getByRole("cell").nth(1)).toHaveText("1");
    await expect(counts.getByRole("cell").nth(2)).toHaveText("0");
    await expect(save).toBeEnabled();
    await save.click();
    await expect(page.getByTestId("geometry-inspector-summary")).toContainText("face removed");
    await page.getByTestId("geometry-viewer-undo").click();
    await expect(page.getByTestId("geometry-inspector-summary")).not.toContainText("face removed");
    await page.getByTestId("geometry-viewer-redo").click();
    await expect(page.getByTestId("geometry-inspector-summary")).toContainText("face removed");
  } finally {
    await closeSurfaceApp(ctx);
  }
});

test("Guided Mesh previews a shallow warped rim and commits an undoable copy", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    const study = await openGuidedObj(page, "warped-rim.obj", [
      "v 0 0 0", "v 2 0 0", "v 2 3 0", "v 0 3 0", "v 0 0 4", "v 2 0 4", "v 2 3 4", "v 0 3 4.2",
      "f 1 3 2", "f 1 4 3", "f 1 2 6", "f 1 6 5", "f 2 3 7", "f 2 7 6", "f 3 4 8", "f 3 8 7", "f 4 1 5", "f 4 5 8",
    ]);
    await study.getByTestId("study-next").click();
    await study.getByLabel("Operation").selectOption("cap");
    const face = study.getByRole("spinbutton", { name: "Source face value" });
    await face.fill("3");
    await face.press("Enter");
    const save = study.getByRole("button", { name: "Save copy in Geometry" });
    await expect(study.getByRole("alert")).toContainText("not planar");
    await expect(save).toBeDisabled();
    await study.getByRole("checkbox", { name: "Allow a shallow nonplanar boundary" }).check();
    await expect(study.getByRole("status")).toContainText("Relative rim warp");
    await expect(save).toBeEnabled();
    await save.click();
    await expect(page.getByTestId("geometry-inspector-summary")).toContainText("capped");
    await page.getByTestId("geometry-viewer-undo").click();
    await expect(page.getByTestId("geometry-inspector-summary")).not.toContainText("capped");
    await page.getByTestId("geometry-viewer-redo").click();
    await expect(page.getByTestId("geometry-inspector-summary")).toContainText("capped");
  } finally { await closeSurfaceApp(ctx); }
});

test("Guided Mesh splits a pinched vertex through the topology navigator and keeps the original", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    const study = await openGuidedObj(page, "pinched-tetrahedra.obj", [
      "v 0 0 0", "v 1 0 0", "v 0 1 0", "v 0 0 1", "v -1 0 0", "v 0 -1 0", "v 0 0 -1",
      "f 1 3 2", "f 1 2 4", "f 1 4 3", "f 2 3 4", "f 1 5 6", "f 1 7 5", "f 1 6 7", "f 5 7 6",
    ]);
    await study.getByRole("navigation", { name: "Mesh study steps" }).getByRole("button", { name: /Topology issues/ }).click();
    await expect(study.getByLabel("Issue type")).toHaveValue("Nonmanifold vertices");
    await study.getByRole("button", { name: "Open repair preview" }).click();
    await expect(study.getByLabel("Operation")).toHaveValue("split-vertex");
    await expect(study.getByText(/keep their original face IDs/)).toBeVisible();
    const counts = study.getByRole("row").filter({ has: page.getByRole("cell", { name: "Nonmanifold vertices", exact: true }) });
    await expect(counts.getByRole("cell").nth(1)).toHaveText("1");
    await expect(counts.getByRole("cell").nth(2)).toHaveText("0");
    await study.getByRole("button", { name: "Save copy in Geometry" }).click();
    const summary = page.getByTestId("geometry-inspector-summary");
    await expect(summary).toContainText("vertex split");
    await page.getByTestId("geometry-viewer-undo").click();
    await expect(summary).not.toContainText("vertex split");
    await page.getByTestId("geometry-viewer-redo").click();
    await expect(summary).toContainText("vertex split");
  } finally { await closeSurfaceApp(ctx); }
});

test("Guided Mesh removes a selected crossing shell through the Solid check", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    const study = await openGuidedObj(page, "crossing-shell.obj", [
      "v 0 0 0", "v 2 0 0", "v 2 3 0", "v 0 3 0", "v 0 0 4", "v 2 0 4", "v 2 3 4", "v 0 3 4",
      "f 1 3 2", "f 1 4 3", "f 1 2 6", "f 1 6 5", "f 2 3 7", "f 2 7 6", "f 3 4 8", "f 3 8 7", "f 4 1 5", "f 4 5 8",
      "f 5 6 7", "f 5 7 8",
      "v .25 .375 3.75", "v .5 .375 3.75", "v .25 .75 3.75", "v .3125 .5 4.35",
      "f 9 11 10", "f 9 10 12", "f 10 11 12", "f 11 9 12",
    ]);
    await study.getByRole("navigation", { name: "Mesh study steps" }).getByRole("button", { name: /Solid/ }).click();
    await study.getByRole("button", { name: /^Face 1[2-5]$/ }).first().click();
    await study.getByRole("button", { name: "Preview removing selected crossing shell" }).click();
    await expect(study.getByLabel("Operation")).toHaveValue("remove-crossing-shell");
    await expect(study.getByText("4 faces removed.", { exact: true })).toBeVisible();
    const keep = study.getByRole("checkbox", { name: "Keep selected shell and remove its crossing neighbors" });
    await keep.check();
    await expect(study.getByText("12 faces removed.", { exact: true })).toBeVisible();
    await keep.uncheck();
    await expect(study.getByText("4 faces removed.", { exact: true })).toBeVisible();
    await study.getByRole("button", { name: "Save copy in Geometry" }).click();
    const summary = page.getByTestId("geometry-inspector-summary");
    await expect(summary).toContainText("crossing shell removed");
    await page.getByTestId("geometry-viewer-undo").click();
    await expect(summary).not.toContainText("crossing shell removed");
  } finally { await closeSurfaceApp(ctx); }
});

test("Guided Mesh previews and saves a split between three open boundary fans", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    const study = await openGuidedObj(page, "pinched-sheets.obj", [
      "v 0 0 0", "v 1 0 0", "v 1 1 0", "v 0 1 0", "v -1 0 0", "v -1 -1 0", "v 0 -1 0",
      "v 0 0 1", "v 1 0 1", "f 1 2 3", "f 1 3 4", "f 1 5 6", "f 1 6 7", "f 1 8 9",
    ]);
    await study.getByRole("navigation", { name: "Mesh study steps" }).getByRole("button", { name: /Topology issues/ }).click();
    await study.getByLabel("Issue type").selectOption("Nonmanifold vertices");
    await study.getByRole("button", { name: "Open repair preview" }).click();
    const maps = study.getByRole("list", { name: "Split fan source mappings" });
    await expect(maps.getByRole("listitem")).toHaveCount(2);
    await expect(maps.getByText(/Faces 4 keep their original face IDs/)).toBeVisible();
    await study.getByRole("button", { name: "Save copy in Geometry" }).click();
    const summary = page.getByTestId("geometry-inspector-summary");
    await expect(summary).toContainText("vertex split");
    await page.getByTestId("geometry-viewer-undo").click();
    await expect(summary).not.toContainText("vertex split");
    await page.getByTestId("geometry-viewer-redo").click();
    await expect(summary).toContainText("vertex split");
  } finally { await closeSurfaceApp(ctx); }
});
