import { expect, test, type Locator, type Page } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

async function downloadReport(page: Page, button: Locator, suffix = "-study.json") {
  await page.evaluate(suffix => {
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (!this.download.endsWith(suffix)) return click.call(this);
      HTMLAnchorElement.prototype.click = click;
      void fetch(this.href).then(response => response.text()).then(report => sessionStorage.setItem("guided-evidence", report));
    };
    sessionStorage.removeItem("guided-evidence");
  }, suffix);
  await button.click();
  await page.waitForFunction(() => sessionStorage.getItem("guided-evidence"));
  return page.evaluate(() => JSON.parse(sessionStorage.getItem("guided-evidence")!));
}

test("Guided Mesh, Graph and Curves download native evidence with explicit coverage", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-graphs").click();
    const study = page.getByTestId("module-study");
    const exportReport = study.getByRole("button", { name: "Export report", exact: true });
    const open = page.getByTestId("open-module-study");
    await open.click();
    await study.getByLabel("Function model").selectOption("pole");
    await study.getByRole("navigation", { name: "Graph study steps" }).getByRole("button", { name: /Area & extrema/ }).click();
    await expect(study.getByRole("alert")).toContainText("Integral unresolved");
    const graph = await downloadReport(page, exportReport);
    expect(graph.evidence).toMatchObject({ schemaVersion: 1, status: "heuristic",
      provenance: { operation: { type: "guided.graph" }, numericContext: { tolerance: { absolute: 1e-6 } } },
      summary: { coverage: { integralStatus: "restricted" } } });
    await study.getByTestId("study-full-workspace").click();

    await page.getByRole("button", { name: "Curves", exact: true }).first().click();
    await open.click();
    await study.getByLabel("Curve source").selectOption("semicubicalCusp");
    const curve = await downloadReport(page, exportReport);
    expect(curve.evidence).toMatchObject({ schemaVersion: 1, provenance: { operation: { type: "guided.curves" } },
      summary: { coverage: { stations: 97, irregular: 1 } } });
    await study.getByRole("slider", { name: "Curve station", exact: true }).fill("72");
    await study.getByRole("button", { name: "Inspect station in Curves" }).click();
    await expect(page.getByRole("slider", { name: "Curve probe position", exact: true })).toHaveValue("0.75");
    await page.getByRole("slider", { name: "Curve probe position", exact: true }).fill("0.731");
    await open.click();
    await expect(study.getByText("Retained probe t", { exact: true })).toBeVisible();
    await study.getByRole("button", { name: "Return to exact Curves probe" }).click();
    await expect(page.getByRole("slider", { name: "Curve probe position", exact: true })).toHaveValue("0.731");

    await page.getByRole("button", { name: "Mesh", exact: true }).first().click();
    await page.getByRole("button", { name: "Mesh presets", exact: true }).first().click();
    await page.getByTestId("mesh-preset-card-mesh_icosphere").click();
    await open.click();
    const mesh = await downloadReport(page, exportReport);
    expect(mesh.evidence).toMatchObject({ schemaVersion: 1, provenance: { operation: { type: "guided.mesh" } },
      summary: { coverage: { faces: mesh.faces, faceBudget: 50000 } } });
    for (const report of [graph, curve, mesh]) {
      expect(report.schema).toBe("math3d.study-report/v1");
      expect(report.evidence.provenance.source.structuralHash).toMatch(/^sha256:[a-f0-9]{64}$/);
      expect(report.evidence.provenance.engine).toEqual({ name: "Math3D native", version: "guided-study/1" });
      expect(report.evidence.summary.detailHash).toMatch(/^sha256:[a-f0-9]{64}$/);
    }
    await page.reload();
    await page.getByTestId("workspace-nav-kernel-lab").click();
    const lab = page.getByRole("region", { name: "Kernel Lab workspace" });
    await lab.getByRole("toolbar", { name: "Kernel Lab tools" }).getByRole("button", { name: "Notebook", exact: true }).click();
    const archive = lab.getByRole("region", { name: "Guided study report archive" });
    const file = archive.getByLabel("Open guided study report");
    await file.setInputFiles({ name: "curve-study.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(curve)) });
    await expect(archive).toContainText("Curves · Differential fields · Offline snapshot");
    await file.setInputFiles({ name: "changed.json", mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ ...curve, length: 1.234 })) });
    await expect(archive.getByRole("alert")).toContainText("does not contain matching scientific evidence");
    await expect(archive).toContainText("Curves · Differential fields · Offline snapshot");
    await archive.getByLabel("Open comparison report").setInputFiles({ name: "mesh-study.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(mesh)) });
    const comparison = archive.getByRole("region", { name: "Guided study comparison" });
    await expect(comparison).toContainText("Mesh · Quality & curvature · Offline snapshot");
    const pair = await downloadReport(page, comparison.getByRole("button", { name: "Download paired reports" }), "guided-study-comparison.json");
    expect(pair).toEqual({ schema: "math3d.guided-study-pair/v1", reports: [curve, mesh] });
    await comparison.getByRole("button", { name: "Clear comparison" }).click();
    await expect(comparison).toHaveCount(0);
    await file.setInputFiles({ name: "guides.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(pair)) });
    await expect(archive).toContainText("Curves · Differential fields · Offline snapshot");
    await expect(comparison).toContainText("Mesh · Quality & curvature · Offline snapshot");
    const standalone = await downloadReport(page, archive.getByRole("button", { name: "Download archived report" }), "guided-study-report.json");
    expect(standalone).toEqual(curve);
  } finally { await closeSurfaceApp(ctx); }
});
