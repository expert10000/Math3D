import { expect, test, type Page } from "@playwright/test";
import { launchSurfaceApp, closeSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";
import { openGraphType, graphEditor, saveGraphEditor } from "./helpers/graphAuthoring";
const report = (page: Page) => page.getByTestId("graph2d-report");
const card = (page: Page, direction: string) => report(page).locator(".graph2d-report-evidence").filter({ has: page.locator(`[data-scalar-direction="${direction}"]`) });
async function setup(page: Page, stateBound = 2) {
  await resetSurfaceAppState(page); await page.setViewportSize({ width: 1500, height: 1000 });
  await page.getByTestId("workspace-nav-graphs").click(); await openGraphType(page, "Time-dependent ODE");
  for (const [label, value] of [["ODE name", "Unit ramp"], ["ODE derivative f(t,x)", "1"], ["ODE time minimum", "-1"], ["ODE time maximum", "1"],
    ["ODE state minimum", String(-stateBound)], ["ODE state maximum", String(stateBound)], ["ODE initial time", "0"], ["ODE initial value", "0"]])
    await graphEditor(page).getByLabel(label!, { exact: true }).fill(value!);
  await saveGraphEditor(page); await page.getByTestId("graph2d-report-open").click();
  const operations = report(page).getByRole("group", { name: "Operations", exact: true });
  for (const input of await operations.getByRole("checkbox").all()) await input.uncheck();
  await operations.getByLabel("ODE events and equilibria", { exact: true }).check();
  await report(page).getByLabel("From x / θ", { exact: true }).fill("-1"); await report(page).getByLabel("To x / θ", { exact: true }).fill("1");
  await report(page).getByLabel("Event horizontal level y", { exact: true }).fill("0");
}
async function compute(page: Page, status = "complete") {
  await report(page).getByRole("button", { name: "Compute report", exact: true }).click();
  await expect(report(page).locator(".graph2d-report-jobs")).toContainText(status);
}
test("scalar IVP has one rising seed crossing, no falling crossing, and matching saved/exported evidence", async ({}, info) => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page; await setup(page);
    await report(page).getByLabel("Scalar ODE crossing direction", { exact: true }).selectOption("rising"); await compute(page);
    const rising = card(page, "rising"); await expect(rising).toHaveAttribute("data-status", "complete");
    const events = rising.getByRole("row").filter({ hasText: "Crossing estimate" });
    await expect(events).toHaveCount(1); await expect(events.locator("td").nth(1)).toHaveText("1"); await expect(events.locator("td").nth(2)).toHaveText("0");
    await expect(events.locator("td").nth(6)).toHaveText("rising");
    const coverage = rising.getByRole("region", { name: "Scalar ODE search coverage", exact: true });
    await expect(coverage).toContainText("1 matching sampled crossings"); await expect(coverage).toContainText("time-boundary");
    await rising.scrollIntoViewIfNeeded(); await page.screenshot({ path: info.outputPath("unique-rising-scalar-crossing.png") });
    await report(page).getByRole("button", { name: "Save to Project", exact: true }).click(); await expect(report(page)).toContainText("Named report saved inside the Project");
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.project.v1")!).graphReports[0]);
    const result = saved.results.find((r: { operation: string }) => r.operation === "ode");
    expect(result.settings.eventDirection).toBe("rising"); expect(result.rows.filter((r: unknown[]) => r[0] === "Crossing estimate")).toHaveLength(1);
    expect(result.publication.publication.summary.events[0]).toMatchObject({ t: 0, direction: "rising" });
    expect(result.publication.publication.summary.coveredInterval).toEqual({ min: -1, max: 1 });
    expect(result.publication.publication.provenance.source.structuralHash).toBe(saved.source.structuralHash);
    await page.evaluate(() => {
      const state = window as unknown as { scalarExports: Record<string, string> }; state.scalarExports = {};
      const create = URL.createObjectURL.bind(URL), click = HTMLAnchorElement.prototype.click;
      URL.createObjectURL = blob => { if (blob instanceof Blob) void blob.text().then(text => { state.scalarExports[blob.type] = text; }); return create(blob); };
      HTMLAnchorElement.prototype.click = function () { if (!["graph-publication.html", "graph-report.csv"].includes(this.download)) click.call(this); };
    });
    await report(page).getByRole("button", { name: "CSV", exact: true }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { scalarExports: Record<string, string> }).scalarExports["text/csv"] ?? "")).toContain("Crossing estimate");
    const csv = await page.evaluate(() => (window as unknown as { scalarExports: Record<string, string> }).scalarExports["text/csv"]);
    expect(csv).toContain("rising"); expect(csv).toContain("covered t [-1, 1]"); expect(csv).toContain(saved.source.structuralHash);
    expect(csv).toContain("crossing filter rising");
    await report(page).getByRole("tab", { name: "Publication", exact: true }).click();
    const frame = page.frameLocator('[data-testid="graph2d-report-layout-preview"]');
    await expect(frame.locator("body")).toContainText("covered t [-1, 1]"); await expect(frame.locator("body")).toContainText("rising");
    await report(page).getByRole("button", { name: "Export publication HTML", exact: true }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { scalarExports: Record<string, string> }).scalarExports["text/html"] ?? "")).toContain(saved.source.structuralHash);
    const html = await page.evaluate(() => (window as unknown as { scalarExports: Record<string, string> }).scalarExports["text/html"]);
    expect(html).toContain(result.method); expect(html).toContain("rising"); expect(html).toContain("covered t [-1, 1]");
    await report(page).getByRole("tab", { name: "Analysis", exact: true }).click();
    await report(page).getByLabel("Scalar ODE crossing direction", { exact: true }).selectOption("falling"); await compute(page);
    await expect(card(page, "falling").getByRole("row").filter({ hasText: "Crossing estimate" })).toHaveCount(0);
    await expect(card(page, "falling").getByRole("region", { name: "Scalar ODE search coverage" })).toContainText("0 matching sampled crossings");
    await report(page).getByRole("tab", { name: "Publication", exact: true }).click();
    const fallingSection = frame.locator("section").filter({ hasText: "Crossing filter: falling" });
    await expect(fallingSection).toHaveCount(1); await expect(fallingSection.locator("tbody tr")).toHaveCount(1);
    await report(page).getByRole("tab", { name: "Analysis", exact: true }).click();
    await report(page).getByLabel("Evaluation budget", { exact: true }).fill("32"); await compute(page, "incomplete");
    const limited = report(page).locator('.graph2d-report-evidence[data-status="incomplete"]').filter({ has: page.locator('[data-scalar-direction="falling"]') });
    await expect(limited).toBeVisible(); await expect(limited.getByRole("region", { name: "Scalar ODE search coverage" })).toContainText("sample-limit");
  } finally { await closeSurfaceApp(app); }
});
test("state-limited scalar report exposes uncovered time and preserves termination in publication", async ({}, info) => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page; await setup(page, .25);
    await report(page).getByLabel("Event horizontal level y", { exact: true }).fill("0.5"); await compute(page, "incomplete");
    const result = card(page, "both"); await expect(result).toHaveAttribute("data-status", "incomplete");
    const coverage = result.getByRole("region", { name: "Scalar ODE search coverage", exact: true });
    await expect(coverage).toContainText("[-1, 1]"); await expect(coverage).toContainText("[-0.234375, 0.234375]"); await expect(coverage).toContainText("state-boundary");
    await expect(result.getByRole("row").filter({ hasText: "Crossing estimate" })).toHaveCount(0);
    await result.scrollIntoViewIfNeeded(); await page.screenshot({ path: info.outputPath("scalar-uncovered-time.png") });
    await report(page).getByRole("tab", { name: "Publication", exact: true }).click();
    const frame = page.frameLocator('[data-testid="graph2d-report-layout-preview"]');
    await expect(frame.locator("body")).toContainText("state-boundary"); await expect(frame.locator("body")).toContainText("uncovered t [-1, -0.234375], [0.234375, 1]");
    await expect(frame.locator("body")).toContainText("incomplete");
  } finally { await closeSurfaceApp(app); }
});
