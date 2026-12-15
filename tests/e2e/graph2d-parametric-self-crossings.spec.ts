import { expect, test } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import { graphEditor, openGraphType, saveGraphEditor } from "./helpers/graphAuthoring";
import { closeSurfaceApp, launchSurfaceApp, openLastSavedProject, resetSurfaceAppState,
  type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test("locates a parametric self-crossing and retains its two parameters in a saved Project report", async ({}, info) => {
  test.setTimeout(6 * 60 * 1000);
  let app: LaunchedSurfaceApp | null = await launchSurfaceApp();
  try {
    let page = app.page;
    await resetSurfaceAppState(page);
    await page.setViewportSize({ width: 1500, height: 1000 });
    await page.getByTestId("workspace-nav-graphs").click();
    await openGraphType(page, "Parametric");
    const editor = graphEditor(page);
    await editor.getByLabel("Parametric name", { exact: true }).fill("Nodal cubic");
    await editor.getByLabel("Parametric x expression", { exact: true }).fill("t^2-1");
    await editor.getByLabel("Parametric y expression", { exact: true }).fill("t*(t^2-1)");
    await editor.getByLabel("Parameter minimum", { exact: true }).fill("-2");
    await editor.getByLabel("Parameter maximum", { exact: true }).fill("2");
    await saveGraphEditor(page);

    await page.getByTestId("graph2d-report-open").click();
    const report = page.getByTestId("graph2d-report");
    const operations = report.getByRole("group", { name: "Operations", exact: true });
    for (const checkbox of await operations.getByRole("checkbox").all()) await checkbox.uncheck();
    await operations.getByLabel("Parametric self-crossings", { exact: true }).check();
    await report.getByLabel("From x / t / θ", { exact: true }).fill("-2");
    await report.getByLabel("To x / t / θ", { exact: true }).fill("2");
    const compute = report.getByRole("button", { name: "Compute report", exact: true });
    await compute.click();
    const card = report.locator(".graph2d-report-evidence").filter({ hasText: "bounded-parametric-branch-refinement" });
    await expect(card).toHaveAttribute("data-status", "complete");
    await expect(card.locator("tbody tr")).toHaveCount(1);
    const cells = card.getByRole("cell");
    const rowValues = async () => (await cells.allTextContents()).slice(0, 5).map(Number);
    const values = await rowValues();
    expect(values.slice(0, 4)).toEqual([-1, 1, 0, 0]);
    expect(values[4]).toBeLessThan(1e-6);
    await page.getByRole("button", { name: "Zoom out", exact: true }).click();
    await compute.click();
    await expect(card).toHaveAttribute("data-status", "complete");
    expect(await rowValues()).toEqual(values);
    await card.getByRole("button", { name: "Locate Self-crossing 1", exact: true }).click();
    await expect(page.getByTestId("graph2d-report-plot-overlay")).toBeVisible();
    await card.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("self-crossing-on-plot.png") });
    await report.getByLabel("Report name", { exact: true }).fill("Nodal cubic crossing");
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
    await reopened.getByRole("button", { name: "Open saved report Nodal cubic crossing", exact: true }).click();
    const preview = page.frameLocator('[data-testid="graph2d-report-layout-preview"]');
    await expect(preview.getByRole("columnheader", { name: "Second parameter t₂" })).toBeVisible();
    await expect(preview.getByRole("cell", { name: "-1", exact: true })).toBeVisible();
    await page.screenshot({ path: info.outputPath("self-crossing-reopened.png") });

    const downloadPath = info.outputPath("self-crossings.csv");
    await app.app.evaluate(({ session }, target) => {
      session.defaultSession.once("will-download", (_event, item) => item.setSavePath(target));
    }, downloadPath);
    await reopened.getByRole("button", { name: "CSV", exact: true }).click();
    await expect.poll(() => existsSync(downloadPath) && readFileSync(downloadPath, "utf8"))
      .toContain("First parameter t₁ / Second parameter t₂ / x / y / Residual");
    expect(readFileSync(downloadPath, "utf8")).toContain(values.join(" / "));
  } finally {
    await closeSurfaceApp(app);
  }
});
