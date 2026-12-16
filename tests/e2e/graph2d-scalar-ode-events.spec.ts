import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { launchSurfaceApp, closeSurfaceApp, openLastSavedProject, resetSurfaceAppState,
  type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";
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
test("refines scalar state boundaries and preserves the endpoint event and coverage in a reopened report", async ({}, info) => {
  test.setTimeout(6 * 60 * 1000);
  let app: LaunchedSurfaceApp | null = await launchSurfaceApp();
  try {
    let page = app.page; await setup(page, .25);
    await report(page).getByLabel("Event horizontal level y", { exact: true }).fill("0.25");
    await compute(page, "incomplete");
    const result = card(page, "both"); await expect(result).toHaveAttribute("data-status", "incomplete");
    const coverage = result.getByRole("region", { name: "Scalar ODE search coverage", exact: true });
    await expect(coverage).toContainText("[-1, 1]");
    await expect(coverage).toContainText("[-0.25, 0.25]");
    await expect(coverage).toContainText("state-boundary");
    await expect(result.getByRole("row").filter({ hasText: "State boundary estimate" })).toHaveCount(2);
    const crossing = result.getByRole("row").filter({ hasText: "Crossing estimate" });
    await expect(crossing).toHaveCount(1);
    await expect(crossing.getByRole("cell", { name: "rising", exact: true })).toBeVisible();
    await expect(crossing.getByRole("cell", { name: "one-sided state boundary", exact: true })).toBeVisible();
    await result.getByRole("button", { name: /Locate Upper state boundary at t=/ }).click();
    await expect(page.getByTestId("graph2d-report-plot-overlay")).toBeVisible();
    await result.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("scalar-state-boundaries.png") });

    await report(page).getByLabel("Report name", { exact: true }).fill("Located state bounds");
    await report(page).getByRole("button", { name: "Save to Project", exact: true }).click();
    await expect(report(page)).toContainText("Named report saved inside the Project");
    const profile = app.profileDir;
    await app.app.close();
    app = null;
    app = await launchSurfaceApp({}, profile);
    page = app.page;
    await page.setViewportSize({ width: 1500, height: 1000 });
    await openLastSavedProject(page);
    await page.getByTestId("workspace-nav-graphs").click();
    await page.getByTestId("graph2d-report-open").click();
    await report(page).getByRole("tab", { name: "Saved", exact: true }).click();
    await report(page).getByRole("button", { name: "Open saved report Located state bounds", exact: true }).click();
    const frame = page.frameLocator('[data-testid="graph2d-report-layout-preview"]');
    await expect(frame.locator("body")).toContainText("Upper state bound · rk4-bracket · bracket t [0.25,");
    await expect(frame.locator("body")).toContainText("one-sided state boundary");
    await expect(frame.locator("body")).toContainText("uncovered t [-1, -0.25], [0.25, 1]");
    await expect(frame.locator("body")).toContainText("incomplete");

    const downloadPath = info.outputPath("state-boundaries.csv");
    await app.app.evaluate(({ session }, target) => {
      session.defaultSession.once("will-download", (_event, item) => item.setSavePath(target));
    }, downloadPath);
    await report(page).getByRole("button", { name: "CSV", exact: true }).click();
    const expectedRows = [
      "Upper state bound · rk4-bracket · bracket t [0.25,",
      "one-sided state boundary / rising",
      "uncovered t [-1, -0.25], [0.25, 1]",
    ];
    await expect.poll(() => {
      try {
        const csv = readFileSync(downloadPath, "utf8");
        return expectedRows.filter((row) => !csv.includes(row));
      } catch (error) {
        if (!["ENOENT", "EBUSY"].includes((error as NodeJS.ErrnoException).code ?? "")) throw error;
        return expectedRows;
      }
    }).toEqual([]);
  } finally { await closeSurfaceApp(app); }
});
