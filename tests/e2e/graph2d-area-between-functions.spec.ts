import { expect, test, type Page } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, openLastSavedProject, resetSurfaceAppState, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";
import { graphEditor, openGraphType, saveGraphEditor } from "./helpers/graphAuthoring";
import type { ProjectGraphReport } from "@math3d/core";

const report = (page: Page) => page.getByTestId("graph2d-report");
const areaCard = (page: Page) => report(page).locator(".graph2d-report-evidence").filter({
  has: page.getByRole("heading", { name: "Area between functions · Area parabola and Area line", exact: true }),
});

test("measures area between two functions and preserves the effective bounds in a reopened Graph Report CSV", async ({}, info) => {
  test.setTimeout(240_000);
  const startupTimeout = process.env.VITE_DEV_SERVER_URL ? 90_000 : undefined;
  let app: LaunchedSurfaceApp | null = await launchSurfaceApp({}, undefined, startupTimeout);
  try {
    let page = app.page;
    await resetSurfaceAppState(page);
    await page.setViewportSize({ width: 1500, height: 1000 });
    await page.getByTestId("workspace-nav-graphs").click();
    for (const [label, expression, min] of [["Area line", "x", "-2"], ["Area parabola", "x^2", "-1"]]) {
      await openGraphType(page, "Function");
      const editor = graphEditor(page);
      await editor.getByLabel("Function name", { exact: true }).fill(label);
      await editor.getByLabel("Function expression", { exact: true }).fill(expression);
      await editor.getByLabel("Domain minimum", { exact: true }).fill(min);
      await saveGraphEditor(page);
    }
    await page.getByTestId("graph2d-report-open").click();
    await report(page).getByRole("tab", { name: "Compare", exact: true }).click();
    const operations = report(page).getByRole("group", { name: "Operations", exact: true });
    for (const checkbox of await operations.getByRole("checkbox").all()) await checkbox.uncheck();
    await operations.getByRole("checkbox", { name: "Area between functions", exact: true }).check();
    await report(page).getByLabel("Second function", { exact: true }).selectOption({ label: "Area line" });
    await report(page).getByLabel("From x / θ", { exact: true }).fill("-2");
    await report(page).getByLabel("To x / θ", { exact: true }).fill("1");
    const compute = async () => {
      await report(page).getByRole("button", { name: "Compute report", exact: true }).click();
      await expect(report(page).locator(".graph2d-report-jobs")).toContainText("complete");
      await expect(areaCard(page)).toHaveAttribute("data-status", "complete");
    };
    await compute();
    const cells = areaCard(page).locator("tbody td");
    expect(Number(await cells.nth(0).innerText())).toBeCloseTo(1, 6);
    await expect(cells.nth(2)).toHaveText("-1");
    await expect(cells.nth(3)).toHaveText("1");
    await page.getByRole("button", { name: "Zoom out", exact: true }).click();
    await compute();
    expect(Number(await cells.nth(0).innerText())).toBeCloseTo(1, 6);
    await areaCard(page).scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("graph-report-area-between-functions.png") });

    await report(page).getByLabel("Report name", { exact: true }).fill("Area between report");
    await report(page).getByRole("button", { name: "Save to Project", exact: true }).click();
    await expect(report(page)).toContainText("Named report saved inside the Project");
    const saved: ProjectGraphReport = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.project.v1")!).graphReports[0]);
    const area = saved.results.find(result => result.operation === "area-between")!;
    expect(area.publication?.publication.provenance.operation.parameters).toMatchObject({
      objectId: area.objectId, secondObjectId: area.settings.secondObjectId,
      requested: { min: -2, max: 1 }, interval: { min: -1, max: 1 },
    });

    const profile = app.profileDir;
    await app.app.close(); app = null;
    app = await launchSurfaceApp({}, profile, startupTimeout); page = app.page;
    await page.setViewportSize({ width: 1500, height: 1000 });
    await openLastSavedProject(page);
    await page.getByTestId("workspace-nav-graphs").click();
    await page.getByTestId("graph2d-report-open").click();
    await report(page).getByRole("tab", { name: "Saved", exact: true }).click();
    await report(page).getByRole("button", { name: "Open saved report Area between report", exact: true }).click();
    const preview = page.frameLocator('[data-testid="graph2d-report-layout-preview"]');
    await expect(preview.getByRole("columnheader", { name: "Effective x min", exact: true })).toBeVisible();

    await page.evaluate(() => {
      const state = window as Window & { pairAreaCsv?: string };
      const create = URL.createObjectURL.bind(URL), click = HTMLAnchorElement.prototype.click;
      URL.createObjectURL = blob => {
        if (blob instanceof Blob && blob.type === "text/csv") void blob.text().then(text => { state.pairAreaCsv = text; });
        return create(blob);
      };
      HTMLAnchorElement.prototype.click = function () { if (this.download !== "graph-report.csv") click.call(this); };
    });
    await report(page).getByRole("button", { name: "CSV", exact: true }).click();
    const readCsv = () => page.evaluate(() => (window as Window & { pairAreaCsv?: string }).pairAreaCsv);
    await expect.poll(readCsv).toContain("Area / Estimated error / Effective x min / Effective x max");
    const csv = (await readCsv())!;
    expect(csv).toContain(area.rows[0]!.join(" / "));
    expect(csv).toContain(area.settings.secondObjectId);
  } finally { await closeSurfaceApp(app); }
});

test("moves a three-function envelope from Function Inspector to Graph Report", async () => {
  const app = await launchSurfaceApp();
  try {
    const { page } = app;
    await resetSurfaceAppState(page);
    await page.setViewportSize({ width: 1500, height: 1000 });
    await page.getByTestId("workspace-nav-graphs").click();
    for (const [label, expression] of [["Envelope rising", "x"], ["Envelope falling", "-x"], ["Envelope level", "0.5"]]) {
      await openGraphType(page, "Function");
      const editor = graphEditor(page);
      await editor.getByLabel("Function name", { exact: true }).fill(label);
      await editor.getByLabel("Function expression", { exact: true }).fill(expression);
      await saveGraphEditor(page);
    }
    const inspector = page.getByRole("region", { name: "Function Inspector" });
    await inspector.getByRole("button", { name: "Region", exact: true }).click();
    await inspector.getByLabel("Compare with").selectOption({ label: "Envelope rising" });
    await inspector.getByLabel("Third function").selectOption({ label: "Envelope falling" });
    const region = inspector.locator("form.graph2d-function-inspector-position");
    await region.getByLabel("From x").fill("-1");
    await region.getByLabel("To x").fill("1");
    await inspector.getByRole("button", { name: "Measure region" }).click();
    await expect(inspector.getByText(/^Envelope area 2\.25/)).toBeVisible();
    await expect(inspector.getByText("Sampled envelope changes")).toBeVisible();
    await page.getByTestId("graph2d-report-open").click();
    await report(page).getByRole("tab", { name: "Compare", exact: true }).click();
    await report(page).getByRole("button", { name: /^Use inspector bounds/ }).click();
    await report(page).getByRole("button", { name: "Compute report", exact: true }).click();
    const card = report(page).locator(".graph2d-report-evidence").filter({ hasText: "Envelope area" });
    await expect(card).toHaveAttribute("data-status", "complete");
    await expect(card.locator("tbody td").first()).toHaveText("2.25");
  } finally { await closeSurfaceApp(app); }
});
