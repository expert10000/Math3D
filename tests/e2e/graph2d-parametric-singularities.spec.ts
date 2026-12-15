import { expect, test } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import { graphEditor, openGraphType, saveGraphEditor } from "./helpers/graphAuthoring";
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
    await card.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("singularity-on-plot.png") });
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
    await expect(preview.getByRole("columnheader", { name: "Classification" })).toBeVisible();
    await expect(preview.getByRole("cell", { name: "tangential-cross", exact: true })).toBeVisible();
    await page.screenshot({ path: info.outputPath("singularity-reopened.png") });

    const downloadPath = info.outputPath("singularities.csv");
    await app.app.evaluate(({ session }, target) => {
      session.defaultSession.once("will-download", (_event, item) => item.setSavePath(target));
    }, downloadPath);
    await reopened.getByRole("button", { name: "CSV", exact: true }).click();
    await expect.poll(() => existsSync(downloadPath) && readFileSync(downloadPath, "utf8"))
      .toContain("Classification / Visit parameters t / x / y");
    expect(readFileSync(downloadPath, "utf8")).toContain("tangential-cross");
    expect(readFileSync(downloadPath, "utf8")).toContain("event evidence");
  } finally {
    await closeSurfaceApp(app);
  }
});
