import { expect, test, type Page } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, openLastSavedProject, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";
import { editGraph, graphEditor, saveGraphEditor, openGraphType } from "./helpers/graphAuthoring";

const report = (page: Page) => page.getByTestId("graph2d-report");
async function setup(page: Page) {
  await resetSurfaceAppState(page); await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByTestId("workspace-nav-graphs").click();
  await page.getByLabel("Quick graph examples").getByRole("button", { name: /Sine and cosine/ }).click();
  await page.getByTestId("graph2d-report-open").click();
}
test("scene analysis, linked candidates and Project reports survive a cold restart", async ({}, info) => {
  let app: LaunchedSurfaceApp | null = await launchSurfaceApp();
  try {
    let page = app.page; await setup(page);
    await report(page).getByLabel("Compute scope").selectOption("scene");
    await report(page).getByLabel("From x / θ", { exact: true }).fill("-1");
    await report(page).getByLabel("To x / θ", { exact: true }).fill("1");
    await report(page).getByRole("button", { name: "Compute report", exact: true }).click();
    await expect(report(page).getByRole("status")).toContainText("Idle · 6/6 jobs finished");
    await expect.poll(() => report(page).locator(".graph2d-report-evidence").count()).toBeGreaterThanOrEqual(6);
    await page.screenshot({ path: info.outputPath("graph-report-scene-compute.png") });
    await report(page).getByRole("button", { name: /Locate zero at/ }).first().click();
    await expect(page.getByTestId("graph2d-report-plot-overlay")).toBeVisible();
    await page.screenshot({ path: info.outputPath("graph-report-located-root.png") });
    await expect(report(page)).toBeVisible();
    await report(page).getByLabel("Report name", { exact: true }).fill("Saved function study");
    await report(page).getByRole("button", { name: "Save to Project", exact: true }).click();
    await expect(report(page)).toContainText("Named report saved inside the Project");
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.project.v1")!));
    expect(stored.graphReports[0].name).toBe("Saved function study");
    expect(stored.graphReports[0].results.length).toBeGreaterThanOrEqual(6);
    const savedCardCount = stored.graphReports[0].results.length;
    expect(stored.graphReports[0].figure).toMatch(/^data:image\/jpeg;base64,/);
    const figureWidth = await page.evaluate((source: string) => new Promise<number>(resolve => {
      const image = new Image(); image.onload = () => resolve(image.naturalWidth); image.onerror = () => resolve(0); image.src = source;
    }), stored.graphReports[0].figure);
    expect(figureWidth).toBeGreaterThan(400);
    expect(stored.workspace.entries.map((entry: { module: string }) => entry.module)).toEqual(["graph2d"]);
    const profile = app.profileDir;
    await app.app.close(); app = null;
    app = await launchSurfaceApp({}, profile); page = app.page;
    await page.setViewportSize({ width: 1440, height: 900 });
    await openLastSavedProject(page);
    // A supported, self-contained Graph Project opens directly without a compatibility review.
    await expect(page.getByTestId("graph2d-report-open")).toBeVisible();
    await page.getByTestId("workspace-nav-graphs").click();
    await page.getByTestId("graph2d-report-open").click();
    await report(page).getByRole("tab", { name: "Saved", exact: true }).click();
    await report(page).getByRole("button", { name: "Open saved report Saved function study", exact: true }).click();
    await expect(report(page).getByTestId("graph2d-report-layout-preview")).toBeVisible();
    const frame = page.frameLocator('[data-testid="graph2d-report-layout-preview"]');
    await expect(frame.getByRole("heading", { name: "Sine and cosine", exact: true })).toBeVisible();
    await expect(frame.locator("table")).toHaveCount(savedCardCount);
    await page.screenshot({ path: info.outputPath("graph-report-restored-publication.png") });
    await report(page).getByRole("button", { name: "Close Graph Report" }).click();
    await editGraph(page, "Sine");
    await graphEditor(page).getByLabel("Function expression").fill("2*sin(x)"); await saveGraphEditor(page);
    await page.getByTestId("graph2d-report-open").click();
    await report(page).getByRole("tab", { name: "Saved", exact: true }).click();
    await expect(report(page)).toContainText("historical or different source");
    await report(page).getByRole("button", { name: "Open saved report Saved function study", exact: true }).click();
    await expect(report(page)).toContainText("Historical saved evidence");
  } finally { await closeSurfaceApp(app); }
});

test("comparison curves, publication composition, cancellation and unsupported jobs", async ({}, info) => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page; await setup(page);
    await report(page).getByRole("tab", { name: "Compare", exact: true }).click();
    for (const label of ["Roots, extrema and inflections", "Integral / polar swept area", "Arc length"]) await report(page).getByLabel(label, { exact: true }).uncheck();
    await report(page).getByLabel("Difference curve and intersections", { exact: true }).check();
    // The starter selects Cosine; compare it to Sine.
    await report(page).getByLabel("Second function", { exact: true }).selectOption({ label: "Sine" });
    await report(page).getByRole("button", { name: "Compute report", exact: true }).click();
    await expect(report(page).getByRole("status")).toContainText("Idle · 1/1 jobs finished");
    await expect(report(page).getByRole("button", { name: "Show difference in plot", exact: true })).toBeVisible();
    await report(page).getByRole("button", { name: "Publication preview", exact: true }).click();
    await report(page).getByLabel("Publication title", { exact: true }).fill("Function comparison publication");
    await report(page).getByLabel("Figure annotation", { exact: true }).fill("Approximate comparison within authored bounds.");
    const frame = page.frameLocator('[data-testid="graph2d-report-layout-preview"]');
    await expect(frame.getByRole("heading", { name: "Function comparison publication", exact: true })).toBeVisible();
    await expect(frame.locator("body")).toContainText("Approximate comparison within authored bounds.");
    await expect(frame.locator("svg")).toHaveCount(1);
    await page.screenshot({ path: info.outputPath("graph-report-comparison-publication.png") });
    await report(page).getByTestId("graph2d-report-layout-preview").screenshot({ path: info.outputPath("graph-report-publication-figure.png") });
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(() => report(page).evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
    await expect(report(page).getByRole("button", { name: "Close Graph Report" })).toBeVisible();
    await page.screenshot({ path: info.outputPath("graph-report-mobile-publication.png") });
    await page.setViewportSize({ width: 1440, height: 900 });
    await report(page).getByRole("tab", { name: "Compare", exact: true }).click();
    await report(page).getByRole("button", { name: "Add difference curve to scene", exact: true }).click();
    await expect(page.getByLabel("Graph functions", { exact: true })).toContainText("Cosine minus Sine");
    await page.getByTestId("graph2d-report-open").click();
    await report(page).getByLabel("Compute scope").selectOption("scene");
    await report(page).getByLabel("Roots, extrema and inflections", { exact: true }).check();
    // Hold the real report worker's request in flight so fast completed jobs cannot
    // disable Cancel while Playwright waits for the button's layout to settle.
    await page.evaluate(() => {
      const state = window as unknown as { heldGraphReportRequests: number }; state.heldGraphReportRequests = 0;
      const post = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function (this: Worker, message: unknown, options?: Transferable[] | StructuredSerializeOptions) {
        const request = message as { document?: { format?: string }; operation?: string; objectId?: string } | null;
        if (request?.document?.format === "math3d.graph2d-document" && typeof request.operation === "string" && typeof request.objectId === "string") {
          state.heldGraphReportRequests++; return;
        }
        Reflect.apply(post, this, options === undefined ? [message] : [message, options]);
      };
    });
    await report(page).getByRole("button", { name: "Compute report", exact: true }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { heldGraphReportRequests: number }).heldGraphReportRequests)).toBe(1);
    await report(page).getByRole("button", { name: "Cancel computation", exact: true }).click();
    await expect(report(page).locator(".graph2d-report-jobs")).toContainText("cancelled");
    await expect(report(page).getByRole("button", { name: "Compute report", exact: true })).toBeEnabled();
  } finally { await closeSurfaceApp(app); }
});

test("parameter sweeps use saved controls and unsupported sources produce explicit states", async ({}, info) => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page; await resetSurfaceAppState(page); await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByTestId("workspace-nav-graphs").click(); await page.getByTestId("graph-gallery-open").click();
    await page.getByLabel("Search graphs").fill("Two slopes"); await page.getByRole("button", { name: "Open Two slopes", exact: true }).click();
    await page.locator("details.graph2d-toolbar-menu summary").click(); await page.getByTestId("graph2d-parameters-open").click();
    const panel = page.getByTestId("graph2d-parameters");
    await panel.getByRole("button", { name: "Configure a", exact: true }).click();
    await panel.getByRole("button", { name: "Save parameter", exact: true }).click();
    await panel.getByRole("button", { name: "Close parameters", exact: true }).click();
    await page.getByTestId("graph2d-report-open").click();
    await report(page).getByRole("tab", { name: "Compare", exact: true }).click();
    for (const label of ["Roots, extrema and inflections", "Integral / polar swept area", "Arc length"]) await report(page).getByLabel(label, { exact: true }).uncheck();
    await report(page).getByLabel("Parameter sweep", { exact: true }).check();
    await report(page).getByLabel("Sweep parameter", { exact: true }).selectOption("a");
    await report(page).getByLabel("Fixed authored x", { exact: true }).fill("1");
    await report(page).getByRole("button", { name: "Compute report", exact: true }).click();
    await expect(report(page).getByRole("status")).toContainText("Idle · 1/1 jobs finished");
    await expect(report(page).locator(".graph2d-report-evidence").filter({ hasText: "bounded-point-value-sweep-v1" })).toContainText("bounded-point-value-sweep-v1");
    await expect(report(page).locator(".graph2d-report-study svg")).toBeVisible();
    await page.screenshot({ path: info.outputPath("graph-report-parameter-sweep.png") });
    await report(page).getByRole("button", { name: "Close Graph Report" }).click();
    await openGraphType(page, "Parametric"); await saveGraphEditor(page);
    await page.getByTestId("graph2d-report-open").click();
    await report(page).getByRole("button", { name: "Compute report", exact: true }).click();
    await expect(report(page).getByRole("status")).toContainText("Idle · 1/1 jobs finished");
    await expect(report(page).locator(".graph2d-report-jobs")).toContainText("unsupported");
    await expect(report(page)).toContainText("parametric is unsupported for this operation");
    await page.screenshot({ path: info.outputPath("graph-report-unsupported-source.png") });
  } finally { await closeSurfaceApp(app); }
});
