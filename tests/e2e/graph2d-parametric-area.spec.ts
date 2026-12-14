import { expect, test, type Page } from "@playwright/test";
import { launchSurfaceApp, closeSurfaceApp, resetSurfaceAppState, openLastSavedProject, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";
import { openGraphType, graphEditor, saveGraphEditor, editGraph } from "./helpers/graphAuthoring";

const report = (page: Page) => page.getByTestId("graph2d-report");
const areaCards = (page: Page) => report(page).locator(".graph2d-report-evidence").filter({ hasText: "adaptive-simpson-symbolic-parametric-signed-area" });
async function author(page: Page, label: string, x: string, y: string) {
  await openGraphType(page, "Parametric");
  await graphEditor(page).getByLabel("Parametric name", { exact: true }).fill(label);
  await graphEditor(page).getByLabel("Parametric x expression", { exact: true }).fill(x);
  await graphEditor(page).getByLabel("Parametric y expression", { exact: true }).fill(y);
  await graphEditor(page).getByLabel("Parameter minimum", { exact: true }).fill("0");
  await graphEditor(page).getByLabel("Parameter maximum", { exact: true }).fill(String(2 * Math.PI)); await saveGraphEditor(page);
}
async function configure(page: Page) {
  await page.getByTestId("graph2d-report-open").click();
  const operations = report(page).getByRole("group", { name: "Operations", exact: true });
  for (const checkbox of await operations.getByRole("checkbox").all()) await checkbox.uncheck();
  await operations.getByLabel("Parametric signed loop area", { exact: true }).check();
  await report(page).getByLabel("From x / θ", { exact: true }).fill("0");
  await report(page).getByLabel("To x / θ", { exact: true }).fill(String(2 * Math.PI));
  await report(page).getByLabel("Endpoint closure tolerance", { exact: true }).fill("1e-8");
}
async function compute(page: Page, status = "complete") {
  await report(page).getByRole("button", { name: "Compute report", exact: true }).click();
  await expect(report(page).locator(".graph2d-report-jobs")).toContainText(status);
}

test("signed ellipse area locates, survives viewport changes and cold Project reopening, and exports matching evidence", async ({}, info) => {
  // Two full native launches and shutdowns, including durable Project reopening.
  test.setTimeout(6 * 60 * 1000);
  let app: LaunchedSurfaceApp | null = await launchSurfaceApp();
  try {
    let page = app.page; await resetSurfaceAppState(page); await page.setViewportSize({ width: 1500, height: 1000 });
    await page.getByTestId("workspace-nav-graphs").click(); await author(page, "Ellipse loop", "3*cos(t)", "2*sin(t)");
    await configure(page); await compute(page);
    const first = areaCards(page).locator("tbody tr").first().locator("td"), value = Number(await first.nth(2).innerText());
    expect(Math.abs(value - 6 * Math.PI)).toBeLessThan(1e-6);
    await expect(first.nth(5)).toHaveText("1e-8"); await expect(first.nth(6)).toHaveText("closed-within-tolerance");
    await page.getByRole("button", { name: "Zoom out", exact: true }).click();
    await page.getByRole("button", { name: "Zoom out", exact: true }).click(); await compute(page);
    await expect(areaCards(page).locator("tbody tr").first().locator("td").nth(2)).toHaveText(String(value));
    await areaCards(page).getByRole("button", { name: "Locate Parametric signed loop area interval", exact: true }).click();
    await expect(page.getByTestId("graph2d-report-plot-overlay")).toBeVisible();
    await areaCards(page).scrollIntoViewIfNeeded(); await page.screenshot({ path: info.outputPath("ellipse-signed-area.png") });
    await report(page).getByLabel("Report name", { exact: true }).fill("Oriented ellipse study");
    await report(page).getByRole("button", { name: "Save to Project", exact: true }).click();
    await expect(report(page)).toContainText("Named report saved inside the Project");
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.project.v1")!).graphReports[0]);
    const evidence = saved.results.find((r: { operation: string }) => r.operation === "parametric-area");
    expect(Math.abs(evidence.rows[0][2] - 6 * Math.PI)).toBeLessThan(1e-6);
    expect(evidence.publication.publication.summary.value).toBe(evidence.rows[0][2]);
    expect(evidence.settings.closureTolerance).toBe(1e-8);
    expect(evidence.publication.publication.provenance.source.structuralHash).toBe(saved.source.structuralHash);
    expect(saved.figure).toMatch(/^data:image\/jpeg;base64,/);
    const profile = app.profileDir; await app.app.close(); app = null;
    app = await launchSurfaceApp({}, profile); page = app.page;
    await page.setViewportSize({ width: 1500, height: 1000 }); await openLastSavedProject(page);
    await page.getByTestId("workspace-nav-graphs").click(); await page.getByTestId("graph2d-report-open").click();
    await report(page).getByRole("tab", { name: "Saved", exact: true }).click();
    await report(page).getByRole("button", { name: "Open saved report Oriented ellipse study", exact: true }).click();
    const frame = page.frameLocator('[data-testid="graph2d-report-layout-preview"]');
    await expect(frame.locator("body")).toContainText(String(value));
    await expect(frame.locator("body")).toContainText("Closure residual");
    await expect(frame.locator("body")).toContainText("not geometric union area");
    await page.screenshot({ path: info.outputPath("restored-area-publication.png") });
    await page.evaluate(() => {
      const state = window as unknown as { graphAreaExports: Record<string, string> }; state.graphAreaExports = {};
      const create = URL.createObjectURL.bind(URL), click = HTMLAnchorElement.prototype.click;
      URL.createObjectURL = blob => { if (blob instanceof Blob) void blob.text().then(text => { state.graphAreaExports[blob.type] = text; }); return create(blob); };
      HTMLAnchorElement.prototype.click = function () { if (!["graph-publication.html", "graph-report.csv"].includes(this.download)) click.call(this); };
    });
    await report(page).getByRole("button", { name: "Export publication HTML", exact: true }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { graphAreaExports: Record<string, string> }).graphAreaExports["text/html"])).toContain(String(value));
    await report(page).getByRole("button", { name: "CSV", exact: true }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { graphAreaExports: Record<string, string> }).graphAreaExports["text/csv"])).toContain("Closure residual");
    const exports = await page.evaluate(() => (window as unknown as { graphAreaExports: Record<string, string> }).graphAreaExports);
    expect(exports["text/html"]).toContain(saved.source.structuralHash); expect(exports["text/html"]).toContain(evidence.method);
    expect(exports["text/csv"]).toContain(String(evidence.rows[0][2]));
    await report(page).getByRole("button", { name: "Close Graph Report", exact: true }).click();
    await editGraph(page, "Ellipse loop"); await graphEditor(page).getByLabel("Parametric x expression", { exact: true }).fill("4*cos(t)"); await saveGraphEditor(page);
    await page.getByTestId("graph2d-report-open").click(); await report(page).getByRole("tab", { name: "Saved", exact: true }).click();
    await expect(report(page)).toContainText("historical or different source");
  } finally { await closeSurfaceApp(app); }
});

test("reversed and twice-traversed loops keep their signs; open and budget-limited intervals withhold full area", async ({}, info) => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page; await resetSurfaceAppState(page); await page.setViewportSize({ width: 1500, height: 1000 });
    await page.getByTestId("workspace-nav-graphs").click();
    for (const [label, x, y, expected] of [["Reversed loop", "3*cos(t)", "-2*sin(t)", -6 * Math.PI], ["Double loop", "3*cos(2*t)", "2*sin(2*t)", 12 * Math.PI]] as const) {
      await author(page, label, x, y); await configure(page); await compute(page);
      const card = areaCards(page).filter({ hasText: label });
      expect(Math.abs(Number(await card.locator("tbody tr").first().locator("td").nth(2).innerText()) - expected)).toBeLessThan(1e-6);
      await report(page).getByRole("button", { name: "Close Graph Report", exact: true }).click();
    }
    await author(page, "Ordinary loop", "3*cos(t)", "2*sin(t)"); await configure(page);
    await report(page).getByLabel("To x / θ", { exact: true }).fill(String(Math.PI)); await compute(page, "unsupported");
    // Match the evidence article itself, retaining any other historical scene cards.
    const openCard = report(page).locator('.graph2d-report-evidence[data-status="unsupported"]').filter({ hasText: "Ordinary loop" });
    await expect(openCard.locator("tbody tr").first().locator("td").nth(2)).toHaveText("Unavailable");
    await expect(openCard.locator("tbody tr").first().locator("td").nth(3)).toHaveText("Unavailable");
    await expect(openCard.locator("tbody tr").first().locator("td").nth(4)).toHaveText("6");
    await expect(openCard).toContainText("No closing chord or area value was added");
    await report(page).getByLabel("To x / θ", { exact: true }).fill(String(2 * Math.PI));
    await report(page).getByLabel("Evaluation budget", { exact: true }).fill("32"); await compute(page, "incomplete");
    const limited = report(page).locator('.graph2d-report-evidence[data-status="incomplete"]').filter({ hasText: "Ordinary loop" });
    await expect(limited.locator("tbody tr").first().locator("td").nth(2)).toHaveText("Unavailable");
    await expect(limited.locator("tbody tr").first().locator("td").nth(3)).toHaveText("Unavailable");
    await expect(limited).toContainText("full signed area is withheld");
    await limited.scrollIntoViewIfNeeded(); await page.screenshot({ path: info.outputPath("area-withheld-budget.png") });
  } finally { await closeSurfaceApp(app); }
});
