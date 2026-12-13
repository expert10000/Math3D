import { expect, test, type Page } from "@playwright/test";
import { launchSurfaceApp, closeSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";
import { openGraphType, graphEditor, saveGraphEditor } from "./helpers/graphAuthoring";

const report = (page: Page) => page.getByTestId("graph2d-report");
const lengthCard = (page: Page) => report(page).locator(".graph2d-report-evidence").filter({ hasText: "adaptive-simpson-symbolic-parametric-speed" });
async function compute(page: Page) {
  await report(page).getByRole("button", { name: "Compute report", exact: true }).click();
  await expect(report(page).locator(".graph2d-report-jobs")).toContainText("complete");
}
test("authored parametric traversal length survives zoom and exports the UI's numerical evidence", async ({}, info) => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page; await resetSurfaceAppState(page); await page.setViewportSize({ width: 1440, height: 1000 });
    await page.getByTestId("workspace-nav-graphs").click(); await openGraphType(page, "Parametric");
    await graphEditor(page).getByLabel("Parametric name", { exact: true }).fill("128 circle traversals");
    await graphEditor(page).getByLabel("Parametric x expression", { exact: true }).fill("cos(128*t)");
    await graphEditor(page).getByLabel("Parametric y expression", { exact: true }).fill("sin(128*t)");
    await graphEditor(page).getByLabel("Parameter minimum", { exact: true }).fill("0");
    await graphEditor(page).getByLabel("Parameter maximum", { exact: true }).fill(String(2 * Math.PI)); await saveGraphEditor(page);
    await page.getByTestId("graph2d-report-open").click();
    const operations = report(page).getByRole("group", { name: "Operations", exact: true });
    for (const checkbox of await operations.getByRole("checkbox").all()) await checkbox.uncheck();
    await operations.getByLabel("Parametric traversal length", { exact: true }).check();
    await report(page).getByLabel("From x / θ", { exact: true }).fill("0"); await report(page).getByLabel("To x / θ", { exact: true }).fill(String(2 * Math.PI));
    await compute(page);
    await expect(lengthCard(page).getByRole("columnheader", { name: "Estimated quadrature error", exact: true })).toBeVisible();
    const value = Number(await lengthCard(page).locator("tbody tr").first().locator("td").nth(2).innerText());
    expect(Math.abs(value - 256 * Math.PI)).toBeLessThan(1e-6);
    await page.getByRole("button", { name: "Zoom out", exact: true }).click();
    await page.getByRole("button", { name: "Zoom out", exact: true }).click();
    await compute(page);
    await expect(lengthCard(page).locator("tbody tr").first().locator("td").nth(2)).toHaveText(String(value));
    await lengthCard(page).scrollIntoViewIfNeeded(); await page.screenshot({ path: info.outputPath("parametric-source-length.png") });
    await report(page).getByRole("button", { name: "Save to Project", exact: true }).click();
    await expect(report(page)).toContainText("Named report saved inside the Project");
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.project.v1")!).graphReports[0]);
    const savedResult = saved.results.find((r: { operation: string }) => r.operation === "parametric-length");
    expect(Math.abs(savedResult.rows[0][2] - 256 * Math.PI)).toBeLessThan(1e-6);
    expect(savedResult.publication.publication.summary.value).toBe(savedResult.rows[0][2]);
    expect(savedResult.publication.publication.provenance.operation.type).toBe("graph2d.parametric-arc-length");
    await report(page).getByRole("tab", { name: "Publication", exact: true }).click();
    const frame = page.frameLocator('[data-testid="graph2d-report-layout-preview"]');
    await expect(frame.locator("body")).toContainText(String(value));
    await expect(frame.locator("body")).toContainText("Estimated quadrature error");
    // Capture the actual HTML download without opening an OS file dialog in the test.
    await page.evaluate(() => {
      const state = window as unknown as { graphLengthExport: string }; state.graphLengthExport = "";
      const create = URL.createObjectURL.bind(URL), click = HTMLAnchorElement.prototype.click;
      URL.createObjectURL = blob => { if (blob instanceof Blob && blob.type === "text/html") void blob.text().then(text => { state.graphLengthExport = text; }); return create(blob); };
      HTMLAnchorElement.prototype.click = function () { if (this.download !== "graph-publication.html") click.call(this); };
    });
    await report(page).getByRole("button", { name: "Export publication HTML", exact: true }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { graphLengthExport: string }).graphLengthExport)).toContain(String(value));
    const html = await page.evaluate(() => (window as unknown as { graphLengthExport: string }).graphLengthExport);
    expect(html).toContain(savedResult.source.structuralHash); expect(html).toContain(savedResult.method);
    await report(page).getByRole("tab", { name: "Analysis", exact: true }).click();
    await report(page).getByLabel("Evaluation budget", { exact: true }).fill("32");
    await report(page).getByRole("button", { name: "Compute report", exact: true }).click();
    await expect(report(page).locator(".graph2d-report-jobs")).toContainText("incomplete");
    const limited = lengthCard(page).filter({ hasText: "incomplete" });
    await expect(limited.locator("tbody tr").first().locator("td").nth(2)).toHaveText("Unavailable");
    await expect(limited.locator("tbody tr").first().locator("td").nth(3)).toHaveText("Unavailable");
  } finally { await closeSurfaceApp(app); }
});
