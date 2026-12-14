import { expect, test, type Page } from "@playwright/test";
import { applyGraph2DAuthoring, computeGraphReport, createEmptyGraph2DDocument, createGraph2DDocument, createMath3DProject,
  createMixedWorkspaceDocument, serializeMath3DProject, upsertMath3DProjectGraphReport, type GraphReportSettings } from "@math3d/core";
import { launchSurfaceApp, closeSurfaceApp, resetSurfaceAppState, openLastSavedProject, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";
import { openGraphType, graphEditor, saveGraphEditor } from "./helpers/graphAuthoring";

const report = (page: Page) => page.getByTestId("graph2d-report");
const card = (page: Page) => report(page).locator(".graph2d-report-evidence").filter({ hasText: "adaptive-simpson-symbolic-parametric-signed-area" });
async function configure(page: Page) {
  await page.getByTestId("graph2d-report-open").click();
  const operations = report(page).getByRole("group", { name: "Operations", exact: true });
  for (const checkbox of await operations.getByRole("checkbox").all()) await checkbox.uncheck();
  await operations.getByLabel("Parametric signed loop area", { exact: true }).check();
  await report(page).getByLabel("From x / θ", { exact: true }).fill("0");
  await report(page).getByLabel("To x / θ", { exact: true }).fill(String(2 * Math.PI));
}
async function captureExports(page: Page) {
  await page.evaluate(() => {
    const state = window as unknown as { areaValidationExports: Record<string, string> }; state.areaValidationExports = {};
    const create = URL.createObjectURL.bind(URL), click = HTMLAnchorElement.prototype.click;
    URL.createObjectURL = blob => { if (blob instanceof Blob) void blob.text().then(text => { state.areaValidationExports[blob.type] = text; }); return create(blob); };
    HTMLAnchorElement.prototype.click = function () { if (!["graph-publication.html", "graph-report.csv"].includes(this.download)) click.call(this); };
  });
  await report(page).getByRole("button", { name: "Export publication HTML", exact: true }).click();
  await report(page).getByRole("button", { name: "CSV", exact: true }).click();
  await expect.poll(() => page.evaluate(() => Object.keys((window as unknown as { areaValidationExports: Record<string, string> }).areaValidationExports).length)).toBeGreaterThanOrEqual(2);
  return page.evaluate(() => (window as unknown as { areaValidationExports: Record<string, string> }).areaValidationExports);
}

test("1024-turn area is guarded, saved and reopened with matching versioned export diagnostics", async ({}, info) => {
  test.setTimeout(6 * 60 * 1000);
  let app: LaunchedSurfaceApp | null = await launchSurfaceApp();
  try {
    let page = app.page; await resetSurfaceAppState(page); await page.setViewportSize({ width: 1500, height: 1000 });
    await page.getByTestId("workspace-nav-graphs").click(); await openGraphType(page, "Parametric");
    await graphEditor(page).getByLabel("Parametric name", { exact: true }).fill("1024-turn ellipse");
    await graphEditor(page).getByLabel("Parametric x expression", { exact: true }).fill("3*cos(1024*t)");
    await graphEditor(page).getByLabel("Parametric y expression", { exact: true }).fill("2*sin(1024*t)");
    await graphEditor(page).getByLabel("Parameter minimum", { exact: true }).fill("0");
    await graphEditor(page).getByLabel("Parameter maximum", { exact: true }).fill(String(2 * Math.PI)); await saveGraphEditor(page);
    await configure(page); await report(page).getByRole("button", { name: "Compute report", exact: true }).click();
    await expect(card(page)).toBeVisible(); await expect(card(page).getByRole("region", { name: "Signed area validation" })).toBeVisible();
    await expect(card(page)).toContainText("Signed-area algorithm v2");
    const status = await card(page).getAttribute("data-status"); expect(["complete", "incomplete"]).toContain(status);
    if (status === "incomplete") {
      await expect(card(page).locator("tbody tr").first().locator("td").nth(2)).toHaveText("Unavailable");
      await expect(card(page).locator("tbody tr").first().locator("td").nth(3)).toHaveText("Unavailable");
      await expect(card(page)).toContainText("Full area and error withheld");
    }
    await card(page).scrollIntoViewIfNeeded(); await page.screenshot({ path: info.outputPath("guarded-1024-turn-area.png") });
    await report(page).getByLabel("Report name", { exact: true }).fill("Repeated loop validation");
    await report(page).getByRole("button", { name: "Save to Project", exact: true }).click();
    await expect(report(page)).toContainText("Named report saved inside the Project");
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.project.v1")!).graphReports[0]);
    const evidence = saved.results[0], publication = evidence.publication.publication;
    expect(publication.provenance.operation.algorithmVersion).toBe("2"); expect(publication.summary.validation.disagreements).toBeGreaterThan(0);
    expect(publication.summary.evaluations).toBeLessThanOrEqual(12000); expect(evidence.status).toBe(status);
    if (status === "complete") expect(Math.abs(evidence.rows[0][2] - 6144 * Math.PI)).toBeLessThan(1e-6);
    else { expect(publication.summary.value).toBeNull(); expect(publication.summary.errorEstimate).toBeNull(); }
    const profile = app.profileDir; await app.app.close(); app = null; app = await launchSurfaceApp({}, profile); page = app.page;
    await page.setViewportSize({ width: 1500, height: 1000 }); await openLastSavedProject(page);
    await page.getByTestId("workspace-nav-graphs").click(); await page.getByTestId("graph2d-report-open").click();
    await report(page).getByRole("tab", { name: "Saved", exact: true }).click();
    await report(page).getByRole("button", { name: "Open saved report Repeated loop validation", exact: true }).click();
    const frame = page.frameLocator('[data-testid="graph2d-report-layout-preview"]');
    await expect(frame.locator("body")).toContainText("Signed-area algorithm v2"); await expect(frame.locator("body")).toContainText(status!);
    const exports = await captureExports(page);
    expect(exports["text/html"]).toContain(saved.source.structuralHash); expect(exports["text/html"]).toContain("nonuniform");
    expect(exports["text/csv"]).toContain("algorithm version"); expect(exports["text/csv"]).toContain("nonuniform-split-simpson-agreement-v1");
    await page.screenshot({ path: info.outputPath("reopened-validation-publication.png") });
  } finally { await closeSurfaceApp(app); }
});

test("stored v1 remains recorded with rerun warnings, then saves a new v2 recipe revision", async ({}, info) => {
  const settings: GraphReportSettings = { min: 0, max: 2 * Math.PI, tolerance: 1e-6, closureTolerance: 1e-8, maxEvaluations: 12000,
    fixedX: 0, secondObjectId: "", parameter: "", parameterMin: -1, parameterMax: 1, samples: 3 };
  const doc = createGraph2DDocument({ ...applyGraph2DAuthoring(createEmptyGraph2DDocument("legacy-area"), { type: "create-parametric", draft: {
    label: "Recorded ellipse", xExpression: "3*cos(t)", yExpression: "2*sin(t)", domain: { min: 0, max: 2 * Math.PI, includeMin: true, includeMax: true },
    style: { color: "#2563eb", visible: true, lineWidth: 2, lineStyle: "solid" } } }), stableKey: "legacy-area" });
  const id = doc.source.objects[0]!.id, legacy = JSON.parse(JSON.stringify(computeGraphReport(doc, id, "parametric-area", settings)));
  legacy.publication.publication.provenance.operation.algorithmVersion = "1";
  delete legacy.publication.publication.summary.validation;
  delete legacy.publication.publication.provenance.operation.parameters.validationRule;
  delete legacy.publication.publication.provenance.operation.parameters.auditSplit;
  legacy.warnings = ["Original v1 recorded numerical evidence."];
  const project = upsertMath3DProjectGraphReport(createMath3DProject(createMixedWorkspaceDocument({ entries: [{ module: "graph2d", checkpoint: doc,
    expected: doc.identity, replay: null }], activeDocumentIds: [doc.identity.id], results: [], artifacts: [], relations: [], constructions: [], committedSelection: null }), { stableKey: "legacy-area-project" }),
  { format: "math3d.graph-report.v1", id: "legacy-area-report", name: "Recorded v1 area", createdAt: 1, source: doc.identity, settings,
    plan: { scope: "selected", objectIds: [id], operations: ["parametric-area"] }, results: [legacy], figure: null, units: { x: "unspecified", y: "unspecified" },
    layout: { title: "Recorded ellipse area", annotation: "", orientation: "portrait", resultIds: [legacy.id] },
    recipe: { id: "legacy-area-recipe", revision: 1, parentId: null, sourceDocument: doc, changes: ["Recorded v1 fixture."] } });
  const app = await launchSurfaceApp();
  try {
    const page = app.page; await resetSurfaceAppState(page); await page.setViewportSize({ width: 1500, height: 1000 });
    await page.getByTestId("projects-toggle").click(); const projects = page.getByTestId("project-explorer-panel");
    await projects.getByTestId("project-import-file").setInputFiles({ name: "legacy-area.project.json", mimeType: "application/json", buffer: Buffer.from(serializeMath3DProject(project)) });
    await expect(projects.getByTestId("project-import-open")).toBeEnabled(); await projects.getByTestId("project-import-open").click();
    await page.getByTestId("workspace-nav-graphs").click(); await page.getByTestId("graph2d-report-open").click();
    await report(page).getByRole("tab", { name: "Saved", exact: true }).click(); await expect(report(page)).toContainText("Earlier signed-area algorithm evidence requires rerun");
    await report(page).getByRole("button", { name: "Open saved report Recorded v1 area", exact: true }).click();
    const frame = page.frameLocator('[data-testid="graph2d-report-layout-preview"]');
    await expect(frame.locator("body")).toContainText("v1 requires rerun with v2"); await expect(frame.locator("body")).toContainText("18.849556");
    const exports = await captureExports(page); expect(exports["text/html"]).toContain("recorded — rerun required"); expect(exports["text/csv"]).toContain("recorded; rerun required");
    expect(exports["text/csv"]).toContain(String(legacy.rows[0][2]));
    await report(page).getByRole("tab", { name: "Analysis", exact: true }).click();
    await expect(card(page)).toHaveAttribute("data-status", "rerun-required"); await expect(card(page)).toContainText("v1 requires rerun with v2");
    await expect(card(page).getByRole("button", { name: "Locate Parametric signed loop area interval", exact: true })).toBeDisabled();
    await card(page).scrollIntoViewIfNeeded(); await page.screenshot({ path: info.outputPath("recorded-v1-rerun-warning.png") });
    await report(page).getByRole("tab", { name: "Saved", exact: true }).click();
    await report(page).getByRole("button", { name: "Rerun recipe Recorded v1 area revision 1", exact: true }).click();
    await expect(report(page)).toContainText("Recipe revision 2 saved in Project");
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.project.v1")!).graphReports);
    expect(stored.find((r: { id: string }) => r.id === "legacy-area-report").results[0]).toEqual(legacy);
    const rerun = stored.find((r: { recipe: { revision: number } }) => r.recipe.revision === 2);
    expect(rerun.results[0].publication.publication.provenance.operation.algorithmVersion).toBe("2");
    expect(Math.abs(rerun.results[0].rows[0][2] - 6 * Math.PI)).toBeLessThan(1e-6);
  } finally { await closeSurfaceApp(app); }
});
