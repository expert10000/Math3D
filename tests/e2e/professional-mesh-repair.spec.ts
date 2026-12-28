import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

type BenchmarkWindow = Window & {
  __MATH3D_E2E_MESH_BENCHMARK__?: {
    loadBenchmarkModel(id: string): Promise<{ ok: boolean; error?: string }>;
  };
};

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
