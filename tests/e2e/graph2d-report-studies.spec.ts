import { expect, test, type Page } from "@playwright/test";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { launchSurfaceApp, closeSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";
import { editGraph, graphEditor, saveGraphEditor } from "./helpers/graphAuthoring";
const report = (page: Page) => page.getByTestId("graph2d-report");
const artifacts = path.resolve("output/graph-report-studies-2026-12-04");
async function setup(page: Page) {
  mkdirSync(artifacts, { recursive: true }); await resetSurfaceAppState(page); await page.setViewportSize({ width: 1600, height: 1000 });
  await page.getByTestId("workspace-nav-graphs").click();
}
async function only(page: Page, operation: string) {
  const options = report(page).getByRole("group", { name: "Operations", exact: true });
  for (const checkbox of await options.getByRole("checkbox").all()) await checkbox.uncheck();
  await options.getByLabel(operation, { exact: true }).check();
}
test("convergence, immutable rerun revisions, bidirectional selection and direct paginated PDF", async ({}, info) => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page; await setup(page);
    await page.getByLabel("Quick graph examples").getByRole("button", { name: /Sine and cosine/ }).click();
    await page.getByTestId("graph2d-report-open").click(); await only(page, "Convergence and uncertainty");
    await report(page).getByLabel("From x / θ", { exact: true }).fill("-1"); await report(page).getByLabel("To x / θ", { exact: true }).fill("1");
    await report(page).getByRole("button", { name: "Compute report", exact: true }).click();
    await expect(report(page).getByRole("status")).toContainText("Idle · 1/1 jobs finished");
    await expect(report(page)).toContainText("stabilized at sampled budgets");
    await report(page).getByLabel("Report name", { exact: true }).fill("Refinement recipe");
    await report(page).getByRole("button", { name: "Save to Project", exact: true }).click();
    await expect(report(page)).toContainText("Named report saved inside the Project");
    await report(page).getByRole("tab", { name: "Saved", exact: true }).click();
    await report(page).getByRole("button", { name: "Rerun recipe Refinement recipe revision 1", exact: true }).click();
    await expect(report(page)).toContainText("Recipe revision 2 saved");
    const records = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.project.v1")!).graphReports);
    expect(records).toHaveLength(2); expect(records[1].recipe.parentId).toBe(records[0].id); expect(records[0].recipe.revision).toBe(1);
    expect(records[1].recipe.changes.join(" ")).toContain("values unchanged"); expect(records[1].recipe.sourceDocument.identity).toEqual(records[1].source);
    // Plot to report: click an actual curve sample, outside floating plot controls.
    const point = await page.getByTestId("graph2d-plot").locator("[data-graph2d-path]").last().evaluate((element: SVGPathElement) => {
      const p = element.getPointAtLength(element.getTotalLength() * .7), matrix = element.getScreenCTM()!;
      const at = new DOMPoint(p.x, p.y).matrixTransform(matrix); return { x: at.x, y: at.y };
    });
    await page.mouse.click(point.x, point.y);
    await expect(report(page).locator('.graph2d-report-evidence[data-selected="true"]')).toBeVisible();
    await report(page).getByRole("tab", { name: "Compare", exact: true }).click(); await page.mouse.click(point.x, point.y);
    await expect(report(page).getByRole("tab", { name: "Analysis", exact: true })).toHaveAttribute("aria-selected", "true");
    await report(page).getByRole("button", { name: /Locate Candidate/ }).first().click();
    await expect(page.getByTestId("graph2d-report-plot-overlay")).toBeVisible();
    await expect(report(page).locator('tr[data-row-selected="true"]')).toBeVisible();
    await page.screenshot({ path: path.join(artifacts, "graph-report-linked-convergence.png") });
    await report(page).getByRole("tab", { name: "Publication", exact: true }).click();
    await expect(report(page).getByTestId("graph2d-report-layout-preview")).toBeVisible();
    const pdf = path.join(artifacts, "graph-report.pdf");
    await app.app.evaluate(({ dialog }, filePath) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath }); }, pdf);
    await report(page).getByRole("button", { name: "Export PDF", exact: true }).click();
    await expect(report(page)).toContainText("PDF exported.");
    expect(readFileSync(pdf).subarray(0, 5).toString()).toBe("%PDF-");
    await expect(report(page).getByTitle("Graph PDF page preview", { exact: true })).toBeVisible();
    await page.screenshot({ path: info.outputPath("graph-report-native-pdf-preview.png") });
    await app.app.evaluate(({ dialog }) => { dialog.showSaveDialog = async () => ({ canceled: true, filePath: "" }); });
    await report(page).getByRole("button", { name: "Export PDF", exact: true }).click();
    await expect(report(page)).toContainText("PDF save cancelled. The page preview remains available.");
    // Native export renderer cannot issue a second overlapping job or accept arbitrary paths/oversized input.
    expect(await page.evaluate(async () => { try { await window.graphReportPdf!.render("bad"); return false; } catch { return true; } })).toBe(true);
    await report(page).getByRole("button", { name: "Close Graph Report", exact: true }).click();
    await editGraph(page, "Cosine"); await graphEditor(page).getByLabel("Function expression").fill("2*cos(x)"); await saveGraphEditor(page);
    await page.getByTestId("graph2d-report-open").click(); await report(page).getByRole("tab", { name: "Saved", exact: true }).click();
    await report(page).getByRole("button", { name: "Rerun recipe Refinement recipe revision 2", exact: true }).click();
    await expect(report(page)).toContainText("Recipe revision 3 saved");
    const changed = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.project.v1")!).graphReports);
    expect(changed[0]).toEqual(records[0]); expect(changed[2].recipe.changes.join(" ")).toContain("source changed");
    expect(changed[2].recipe.changes.join(" ")).toContain("difference");
  } finally { await closeSurfaceApp(app); }
});

test("two-parameter heatmap masks undefined samples and offers keyboard, touch and publication evidence", async ({}, info) => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page; await setup(page); await page.getByTestId("graph-gallery-open").click();
    await page.getByLabel("Search graphs").fill("Two slopes"); await page.getByRole("button", { name: "Open Two slopes", exact: true }).click();
    await page.locator("details.graph2d-toolbar-menu summary").click(); await page.getByTestId("graph2d-parameters-open").click();
    const panel = page.getByTestId("graph2d-parameters");
    for (const name of ["a", "b"]) { await panel.getByRole("button", { name: `Configure ${name}`, exact: true }).click(); await panel.getByRole("button", { name: "Save parameter", exact: true }).click(); }
    await panel.getByRole("button", { name: "Close parameters", exact: true }).click();
    const toolbarMenu = page.locator("details.graph2d-toolbar-menu");
    if (await toolbarMenu.evaluate((node: HTMLDetailsElement) => node.open)) await toolbarMenu.locator(":scope > summary").click();
    // Edit the selected source through its actual source editor; retain the other authored curve.
    await editGraph(page, "Unit slope"); await graphEditor(page).getByLabel("Function expression").fill("sqrt(a)+b*x^2"); await saveGraphEditor(page);
    await page.getByTestId("graph2d-report-open").click(); await only(page, "Two-parameter measurement map");
    await report(page).getByLabel("Sweep parameter", { exact: true }).selectOption("a"); await report(page).getByLabel("Second sweep parameter", { exact: true }).selectOption("b");
    await report(page).getByLabel("Map size per axis (2–12)", { exact: true }).fill("3");
    await report(page).getByLabel("From x / θ", { exact: true }).fill("-1"); await report(page).getByLabel("To x / θ", { exact: true }).fill("1");
    await report(page).getByRole("button", { name: "Compute report", exact: true }).click(); await expect(report(page).getByRole("status")).toContainText("Idle · 1/1 jobs finished");
    const map = report(page).getByRole("region", { name: "Two-parameter measurement map", exact: true });
    await expect(map.locator(".graph-report-map-grid button")).toHaveCount(9);
    await expect(map.locator('button[data-complete="false"]')).toHaveCount(3);
    await map.locator("button").first().focus(); await page.keyboard.press("ArrowRight"); await page.keyboard.press("Enter");
    await expect(map.getByRole("region", { name: "Study cell details", exact: true })).toBeVisible();
    await expect(map).toContainText("Plot remains at its authored parameters");
    await map.scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(artifacts, "graph-report-study-map.png") });
    await page.setViewportSize({ width: 600, height: 900 });
    await map.locator('button[data-complete="false"]').first().click(); await expect(map.getByRole("region", { name: "Study cell details", exact: true })).toContainText("incomplete");
    await page.screenshot({ path: info.outputPath("graph-report-study-map-mobile.png") });
    await report(page).getByRole("tab", { name: "Publication", exact: true }).click();
    await expect(page.frameLocator('[data-testid="graph2d-report-layout-preview"]').getByRole("img", { name: "Two-parameter measurement map", exact: true })).toBeVisible();
    await app.app.evaluate(({ dialog }, filePath) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath }); }, path.join(artifacts, "graph-study-map.pdf"));
    await report(page).getByRole("button", { name: "Export PDF", exact: true }).click(); await expect(report(page)).toContainText("PDF exported.");
    // Exercise repeated table headers with the real publication stylesheet and a clearly labelled, non-mathematical pagination fixture.
    const publication = await page.frameLocator('[data-testid="graph2d-report-layout-preview"]').locator("html").evaluate(node => node.outerHTML);
    const fixture = "<!doctype html>" + publication.replace("</body>", `<h2>Pagination verification fixture</h2><table><thead><tr><th>Pagination header</th></tr></thead><tbody>${Array.from({ length: 120 }, (_, i) => `<tr><td>Pagination row ${i + 1}</td></tr>`).join("")}</tbody></table></body>`);
    const bytes = await page.evaluate(async html => Array.from((await window.graphReportPdf!.render(html)).bytes), fixture);
    writeFileSync(path.join(artifacts, "graph-pagination-check.pdf"), new Uint8Array(bytes));
  } finally { await closeSurfaceApp(app); }
});
