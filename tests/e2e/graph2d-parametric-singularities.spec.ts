import { expect, test } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import { editGraph, graphEditor, openGraphType, saveGraphEditor } from "./helpers/graphAuthoring";
import { closeSurfaceApp, launchSurfaceApp, openLastSavedProject, resetSurfaceAppState,
  type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test("locates a higher-order tangency and retains native classification in a saved Project report", async ({}, info) => {
  test.setTimeout(6 * 60 * 1000);
  let app: LaunchedSurfaceApp | null = await launchSurfaceApp();
  try {
    let page = app.page;
    await resetSurfaceAppState(page);
    await page.setViewportSize({ width: 1500, height: 1000 });
    await page.getByTestId("workspace-nav-graphs").click();
    await openGraphType(page, "Parametric");
    const editor = graphEditor(page);
    await editor.getByLabel("Parametric name", { exact: true }).fill("Higher contact");
    await editor.getByLabel("Parametric x expression", { exact: true }).fill("t^2-1");
    await editor.getByLabel("Parametric y expression", { exact: true }).fill("t*(t^2-1)^3");
    await editor.getByLabel("Parameter minimum", { exact: true }).fill("-2");
    await editor.getByLabel("Parameter maximum", { exact: true }).fill("2");
    await saveGraphEditor(page);

    await page.getByTestId("graph2d-report-open").click();
    const report = page.getByTestId("graph2d-report");
    const operations = report.getByRole("group", { name: "Operations", exact: true });
    for (const checkbox of await operations.getByRole("checkbox").all()) await checkbox.uncheck();
    await operations.getByLabel("Parametric singularities", { exact: true }).check();
    await report.getByLabel("From x / t / θ", { exact: true }).fill("-2");
    await report.getByLabel("To x / t / θ", { exact: true }).fill("2");
    const compute = report.getByRole("button", { name: "Compute report", exact: true });
    await compute.click();
    const card = report.locator(".graph2d-report-evidence").filter({ hasText: "bounded-source-jet-and-branch-singularity-scan" });
    const row = card.getByRole("row").filter({ hasText: "tangential-cross" });
    await expect(row).toHaveCount(1);
    const visits = (await row.getByRole("cell").nth(1).innerText()).split(",").map(Number);
    expect(visits).toHaveLength(2);
    expect(visits[0]).toBeCloseTo(-1, 5);
    expect(visits[1]).toBeCloseTo(1, 5);
    await expect(row.getByRole("cell", { name: "3", exact: true })).toBeVisible();
    await expect(card.getByLabel("Parametric singularity search coverage")).toContainText("No certified completeness");
    await row.getByRole("button", { name: "Locate tangential-cross", exact: true }).click();
    await expect(page.getByTestId("graph2d-report-plot-overlay")).toBeVisible();
    const inspector=page.getByTestId("singularity-inspector");
    await expect(inspector).toBeVisible();
    await expect(page.getByTestId("singularity-tangent")).toHaveAttribute("data-tangent-kind","regular");
    await inspector.getByRole("button",{name:"t = 1",exact:true}).click();
    await expect(inspector.getByRole("button",{name:"t = 1",exact:true})).toHaveAttribute("aria-pressed","true");
    await expect(inspector).toContainText("Speed 2");
    await page.getByTestId("singularity-marker").filter({has:page.locator("title",{hasText:"tangential-cross"})}).focus();
    await page.keyboard.press("Enter");
    await expect(inspector.getByRole("button",{name:"t = -1",exact:true})).toHaveAttribute("aria-pressed","true");
    await card.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("singularity-on-plot.png") });
    await row.getByRole("button",{name:"Measure signed area + traversal length",exact:true}).click();
    const loop=report.locator(".graph2d-report-evidence").filter({hasText:"replay-singularity-then-native-signed-area-and-traversal-length"});
    await expect(loop).toHaveAttribute("data-status","complete");
    await expect(loop.getByRole("columnheader",{name:"Signed area",exact:true})).toBeVisible();
    await expect(loop).toContainText("not geometric union area");
    await report.getByLabel("Report name", { exact: true }).fill("Higher contact crossing");
    await report.getByRole("button", { name: "Save to Project", exact: true }).click();
    await expect(report).toContainText("Named report saved inside the Project");

    const profile = app.profileDir;
    await app.app.close();
    app = null;
    app = await launchSurfaceApp({}, profile);
    page = app.page;
    await page.setViewportSize({ width: 1500, height: 1000 });
    await openLastSavedProject(page);
    await page.getByTestId("workspace-nav-graphs").click();
    await page.getByTestId("graph2d-report-open").click();
    const reopened = page.getByTestId("graph2d-report");
    await reopened.getByRole("tab", { name: "Saved", exact: true }).click();
    await reopened.getByRole("button", { name: "Open saved report Higher contact crossing", exact: true }).click();
    const preview = page.frameLocator('[data-testid="graph2d-report-layout-preview"]');
    const classificationTable = preview.locator('table:has(th:text-is("Classification"))');
    await expect(classificationTable).toHaveCount(1);
    await expect(classificationTable.getByRole("columnheader", { name: "Classification", exact: true })).toBeVisible();
    await expect(classificationTable.getByRole("cell", { name: "tangential-cross", exact: true })).toBeVisible();
    const linkedTable = preview.locator('table:has(th:text-is("Parent classification"))');
    await expect(linkedTable).toHaveCount(1);
    await expect(linkedTable.getByRole("columnheader", { name: "Traversal length", exact: true })).toBeVisible();
    await expect(linkedTable.getByRole("cell", { name: "tangential-cross", exact: true })).toBeVisible();
    await page.screenshot({ path: info.outputPath("singularity-reopened.png") });
    const pdfPath=info.outputPath("singularity-report.pdf");
    await app.app.evaluate(({dialog},filePath)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath});},pdfPath);
    await reopened.getByRole("button",{name:"Export PDF",exact:true}).click();
    await expect(reopened).toContainText("PDF exported.");
    expect(readFileSync(pdfPath).subarray(0,5).toString()).toBe("%PDF-");

    const downloadPath = info.outputPath("singularities.csv");
    await app.app.evaluate(({ session }, target) => {
      session.defaultSession.once("will-download", (_event, item) => item.setSavePath(target));
    }, downloadPath);
    await reopened.getByRole("button", { name: "CSV", exact: true }).click();
    await expect.poll(() => existsSync(downloadPath) && readFileSync(downloadPath, "utf8"))
      .toContain("Classification / Visit parameters t / x / y");
    expect(readFileSync(downloadPath, "utf8")).toContain("tangential-cross");
    expect(readFileSync(downloadPath, "utf8")).toContain("event evidence");
    expect(readFileSync(downloadPath, "utf8")).toContain("parent event and scan link");
    await reopened.getByRole("button",{name:"Close Graph Report",exact:true}).click();
    await editGraph(page,"Higher contact");
    await graphEditor(page).getByLabel("Parametric y expression",{exact:true}).fill("2*t*(t^2-1)^3");
    await saveGraphEditor(page);
    await page.getByTestId("graph2d-report-open").click();
    await reopened.getByRole("tab",{name:"Saved",exact:true}).click();
    await reopened.getByRole("button",{name:"Rerun recipe Higher contact crossing revision 1",exact:true}).click();
    await expect(reopened).toContainText("Recompute the source singularity scan and choose a new interval.");
  } finally {
    await closeSurfaceApp(app);
  }
});
