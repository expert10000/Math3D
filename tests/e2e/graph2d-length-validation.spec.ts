import { expect, test, type Page } from "@playwright/test";
import { applyGraph2DAuthoring, computeGraphReport, createEmptyGraph2DDocument, createGraph2DDocument, createMath3DProject,
  createMixedWorkspaceDocument, serializeMath3DProject, upsertMath3DProjectGraphReport, structuralHash, graph2DPublicationAnalysisTable, type GraphReportSettings } from "@math3d/core";
import { launchSurfaceApp, closeSurfaceApp, resetSurfaceAppState, openLastSavedProject, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";
import { openGraphType, graphEditor, saveGraphEditor } from "./helpers/graphAuthoring";

const report = (page: Page) => page.getByTestId("graph2d-report");
const card = (page: Page) => report(page).locator(".graph2d-report-evidence").filter({ hasText: "adaptive-simpson-symbolic-parametric-speed" });
async function configure(page: Page) {
  await page.getByTestId("graph2d-report-open").click();
  const operations = report(page).getByRole("group", { name: "Operations", exact: true });
  for (const checkbox of await operations.getByRole("checkbox").all()) await checkbox.uncheck();
  await operations.getByLabel("Parametric traversal length", { exact: true }).check();
  await report(page).getByLabel("From x / θ", { exact: true }).fill("0");
  await report(page).getByLabel("To x / θ", { exact: true }).fill(String(2 * Math.PI));
}
async function captureExports(page: Page) {
  await page.evaluate(() => {
    const state = window as unknown as { lengthValidationExports: Record<string, string> }; state.lengthValidationExports = {};
    const create = URL.createObjectURL.bind(URL), click = HTMLAnchorElement.prototype.click;
    URL.createObjectURL = blob => { if (blob instanceof Blob) void blob.text().then(text => { state.lengthValidationExports[blob.type] = text; }); return create(blob); };
    HTMLAnchorElement.prototype.click = function () { if (!["graph-publication.html", "graph-report.csv"].includes(this.download)) click.call(this); };
  });
  await report(page).getByRole("button", { name: "Export publication HTML", exact: true }).click();
  await report(page).getByRole("button", { name: "CSV", exact: true }).click();
  await expect.poll(() => page.evaluate(() => Object.keys((window as unknown as { lengthValidationExports: Record<string, string> }).lengthValidationExports).length)).toBeGreaterThanOrEqual(2);
  return page.evaluate(() => (window as unknown as { lengthValidationExports: Record<string, string> }).lengthValidationExports);
}

test("1024-cycle length is guarded, saved and reopened with matching versioned export diagnostics", async ({}, info) => {
  test.setTimeout(6 * 60 * 1000);
  let app: LaunchedSurfaceApp | null = await launchSurfaceApp();
  try {
    let page = app.page; await resetSurfaceAppState(page); await page.setViewportSize({ width: 1500, height: 1000 });
    await page.getByTestId("workspace-nav-graphs").click(); await openGraphType(page, "Parametric");
    await graphEditor(page).getByLabel("Parametric name", { exact: true }).fill("1024-cycle sine");
    await graphEditor(page).getByLabel("Parametric x expression", { exact: true }).fill("sin(1024*t)");
    await graphEditor(page).getByLabel("Parametric y expression", { exact: true }).fill("0");
    await graphEditor(page).getByLabel("Parameter minimum", { exact: true }).fill("0");
    await graphEditor(page).getByLabel("Parameter maximum", { exact: true }).fill(String(2 * Math.PI)); await saveGraphEditor(page);
    await configure(page); await report(page).getByRole("button", { name: "Compute report", exact: true }).click();
    await expect(card(page)).toBeVisible(); await expect(card(page).getByRole("region", { name: "Traversal length validation" })).toBeVisible();
    await expect(card(page)).toContainText("Traversal-length algorithm v2");
    const status = await card(page).getAttribute("data-status"); expect(["complete", "incomplete"]).toContain(status);
    if (status === "incomplete") {
      await expect(card(page).locator("tbody tr").first().locator("td").nth(2)).toHaveText("Unavailable");
      await expect(card(page).locator("tbody tr").first().locator("td").nth(3)).toHaveText("Unavailable");
      await expect(card(page)).toContainText("Full length and error withheld");
    }
    await card(page).scrollIntoViewIfNeeded(); await page.screenshot({ path: info.outputPath("guarded-1024-cycle-length.png") });
    await report(page).getByLabel("Report name", { exact: true }).fill("Retracing length validation");
    await report(page).getByRole("button", { name: "Save to Project", exact: true }).click();
    await expect(report(page)).toContainText("Named report saved inside the Project");
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.project.v1")!).graphReports[0]);
    const evidence = saved.results[0], publication = evidence.publication.publication;
    expect(publication.provenance.operation.algorithmVersion).toBe("2"); expect(publication.summary.validation.disagreements).toBeGreaterThan(0);
    expect(publication.summary.evaluations).toBeLessThanOrEqual(12000); expect(evidence.status).toBe(status);
    if (status === "complete") expect(Math.abs(evidence.rows[0][2] - 4096)).toBeLessThan(1e-6);
    else { expect(publication.summary.value).toBeNull(); expect(publication.summary.errorEstimate).toBeNull(); }
    const profile = app.profileDir; await app.app.close(); app = null; app = await launchSurfaceApp({}, profile); page = app.page;
    await page.setViewportSize({ width: 1500, height: 1000 }); await openLastSavedProject(page);
    await page.getByTestId("workspace-nav-graphs").click(); await page.getByTestId("graph2d-report-open").click();
    await report(page).getByRole("tab", { name: "Saved", exact: true }).click();
    await report(page).getByRole("button", { name: "Open saved report Retracing length validation", exact: true }).click();
    const frame = page.frameLocator('[data-testid="graph2d-report-layout-preview"]');
    await expect(frame.locator("body")).toContainText("Traversal-length algorithm v2"); await expect(frame.locator("body")).toContainText(status!);
    const exports = await captureExports(page);
    expect(exports["text/html"]).toContain(saved.source.structuralHash); expect(exports["text/html"]).toContain("nonuniform");
    expect(exports["text/csv"]).toContain("algorithm version"); expect(exports["text/csv"]).toContain("nonuniform-split-simpson-agreement-v1");
    expect(exports["text/csv"]).toContain("diagnostic nonuniform-disagreement");
    await page.screenshot({ path: info.outputPath("reopened-validation-publication.png") });
  } finally { await closeSurfaceApp(app); }
});

test("incompatible sources remain unsupported without a fictitious validation version or rerun warning", async () => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page; await resetSurfaceAppState(page); await page.setViewportSize({ width: 1500, height: 1000 });
    await page.getByTestId("workspace-nav-graphs").click();
    await page.getByLabel("Quick graph examples").getByRole("button", { name: /Sine and cosine/ }).click();
    await configure(page); await report(page).getByRole("button", { name: "Compute report", exact: true }).click();
    const unsupported = report(page).locator('.graph2d-report-evidence[data-status="unsupported"]').filter({ hasText: "parametric-length" });
    await expect(unsupported).toBeVisible(); await expect(unsupported).toContainText("requires x(t), y(t)");
    await expect(unsupported.locator(".graph2d-report-badge")).toHaveText("unsupported");
    await expect(report(page).getByRole("region", { name: "Traversal length validation" })).toHaveCount(0);
    await expect(report(page)).not.toContainText("Earlier traversal-length algorithm evidence requires rerun");
  } finally { await closeSurfaceApp(app); }
});

test("stored v1 remains recorded with rerun warnings, then saves a new v2 recipe revision", async ({}, info) => {
  const settings: GraphReportSettings = { min: 0, max: 2 * Math.PI, tolerance: 1e-6, closureTolerance: 1e-8, maxEvaluations: 12000,
    fixedX: 0, secondObjectId: "", parameter: "", parameterMin: -1, parameterMax: 1, samples: 3 };
  const doc = createGraph2DDocument({ ...applyGraph2DAuthoring(createEmptyGraph2DDocument("legacy-length"), { type: "create-parametric", draft: {
    label: "Recorded sine retracing", xExpression: "sin(1024*t)", yExpression: "0", domain: { min: 0, max: 2 * Math.PI, includeMin: true, includeMax: true },
    style: { color: "#2563eb", visible: true, lineWidth: 2, lineStyle: "solid" } } }), stableKey: "legacy-length" });
  const id = doc.source.objects[0]!.id, legacy = JSON.parse(JSON.stringify(computeGraphReport(doc, id, "parametric-length", settings)));
  // Recorded v1 output reproduced on main: phase-locked samples missed all speed variation.
  const recordedLength = 6433.981754551896;
  legacy.id = "graph2d.parametric-arc-length." + structuralHash({ source: legacy.publication.publication.provenance.source,
    objectId: id, interval: { min: settings.min, max: settings.max }, tolerance: settings.tolerance,
    maxEvaluations: settings.maxEvaluations, algorithmVersion: "1" }).slice(7);
  legacy.status = "complete"; legacy.rows = [[0, 2 * Math.PI, recordedLength, 0, 1025, "complete"]];
  const envelope = legacy.publication.publication;
  envelope.resultId = legacy.id; envelope.status = "numerical";
  envelope.provenance.operation.algorithmVersion = "1"; envelope.provenance.engine.version = "1";
  delete envelope.provenance.operation.parameters.validationRule; delete envelope.provenance.operation.parameters.auditSplit;
  delete envelope.provenance.operation.parameters.tolerance;
  envelope.provenance.operation.parameters.budgetUnit = "speed samples (up to four expression evaluations each)";
  envelope.summary = { ...envelope.summary, status: "complete", value: recordedLength, partialValue: recordedLength, errorEstimate: 0, evaluations: 1025, unresolvedCells: 0 };
  delete envelope.summary.validation; envelope.diagnostics = []; envelope.warnings = ["Original v1 recorded numerical evidence."];
  const projection = { publication: envelope, summary: envelope.summary };
  legacy.publication = graph2DPublicationAnalysisTable(projection);
  expect(legacy.publication.rows).toContainEqual(["summary.value", recordedLength]);
  legacy.warnings = ["Original v1 recorded numerical evidence."];
  const project = upsertMath3DProjectGraphReport(createMath3DProject(createMixedWorkspaceDocument({ entries: [{ module: "graph2d", checkpoint: doc,
    expected: doc.identity, replay: null }], activeDocumentIds: [doc.identity.id], results: [], artifacts: [], relations: [], constructions: [], committedSelection: null }), { stableKey: "legacy-length-project" }),
  { format: "math3d.graph-report.v1", id: "legacy-length-report", name: "Recorded v1 length", createdAt: 1, source: doc.identity, settings,
    plan: { scope: "selected", objectIds: [id], operations: ["parametric-length"] }, results: [legacy], figure: null, units: { x: "unspecified", y: "unspecified" },
    layout: { title: "Recorded sine length", annotation: "", orientation: "portrait", resultIds: [legacy.id] },
    recipe: { id: "legacy-length-recipe", revision: 1, parentId: null, sourceDocument: doc, changes: ["Recorded v1 fixture."] } });
  const app = await launchSurfaceApp();
  try {
    const page = app.page; await resetSurfaceAppState(page); await page.setViewportSize({ width: 1500, height: 1000 });
    await page.getByTestId("projects-toggle").click(); const projects = page.getByTestId("project-explorer-panel");
    await projects.getByTestId("project-import-file").setInputFiles({ name: "legacy-length.project.json", mimeType: "application/json", buffer: Buffer.from(serializeMath3DProject(project)) });
    await expect(projects.getByTestId("project-import-open")).toBeEnabled(); await projects.getByTestId("project-import-open").click();
    await page.getByTestId("workspace-nav-graphs").click(); await page.getByTestId("graph2d-report-open").click();
    await report(page).getByRole("tab", { name: "Saved", exact: true }).click(); await expect(report(page)).toContainText("Earlier traversal-length algorithm evidence requires rerun");
    await report(page).getByRole("button", { name: "Open saved report Recorded v1 length", exact: true }).click();
    const frame = page.frameLocator('[data-testid="graph2d-report-layout-preview"]');
    await expect(frame.locator("body")).toContainText("v1 requires rerun with v2"); await expect(frame.locator("body")).toContainText("6433.9818");
    const exports = await captureExports(page); expect(exports["text/html"]).toContain("recorded — rerun required"); expect(exports["text/csv"]).toContain("recorded; rerun required");
    expect(exports["text/csv"]).toContain(String(legacy.rows[0][2]));
    await report(page).getByRole("tab", { name: "Analysis", exact: true }).click();
    await expect(card(page)).toHaveAttribute("data-status", "rerun-required"); await expect(card(page)).toContainText("v1 requires rerun with v2");
    await expect(card(page).getByRole("button", { name: "Locate Parametric traversal interval", exact: true })).toBeDisabled();
    await card(page).scrollIntoViewIfNeeded(); await page.screenshot({ path: info.outputPath("recorded-v1-rerun-warning.png") });
    await report(page).getByRole("tab", { name: "Compare", exact: true }).click();
    const summary = report(page).getByRole("heading", { name: "Function measurement summary", exact: true }).locator("..").getByRole("table");
    await expect(summary.locator("tbody tr").first().locator("td").last()).toHaveText("recorded — rerun required");
    await report(page).getByRole("tab", { name: "Saved", exact: true }).click();
    await report(page).getByRole("button", { name: "Rerun recipe Recorded v1 length revision 1", exact: true }).click();
    await expect(report(page)).toContainText("Recipe revision 2 saved in Project");
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.project.v1")!).graphReports);
    expect(stored.find((r: { id: string }) => r.id === "legacy-length-report").results[0]).toEqual(legacy);
    const rerun = stored.find((r: { recipe: { revision: number } }) => r.recipe.revision === 2);
    expect(rerun.results[0].publication.publication.provenance.operation.algorithmVersion).toBe("2");
    if (rerun.results[0].status === "complete") expect(Math.abs(rerun.results[0].rows[0][2] - 4096)).toBeLessThan(1e-6);
    else {
      expect(rerun.results[0].status).toBe("incomplete"); expect(rerun.results[0].rows[0][2]).toBeNull();
      expect(rerun.results[0].rows[0][3]).toBeNull();
    }
  } finally { await closeSurfaceApp(app); }
});
