import { test, expect } from "@playwright/test";
import { launchSurfaceApp, closeSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test("Geometry withholds open-sheet volume in the Inspector, worker report and saved evidence", async ({}, info) => {
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const page = app.page, errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1100);
    await page.getByTestId("workspace-nav-geometry").click();
    if (await page.getByTestId("geometry-mode-workflow-expand").isVisible()) await page.getByTestId("geometry-mode-workflow-expand").click();
    await page.getByRole("button", { name: "Procedural", exact: true }).first().click();
    await page.getByTestId("geometry-professional-action-more").click();
    await page.getByTestId("geometry-open-script-workspace").click();
    await page.getByTestId("geometry-procedural-script-editor").fill("clear\nadd plane as sheet width=2 height=2 z=5 name=Sheet\nselect sheet");
    await page.getByRole("button", { name: "Run script → scene", exact: true }).click();
    await page.getByTestId("geometry-professional-panel-analysis").click();
    await page.getByRole("button", { name: "volume / area / centroid / bounds" }).click();
    await expect(page.getByTestId("geometry-analysis-active-result")).toContainText("Basic metrics");
    await expect(page.getByTestId("geometry-analysis-active-result")).toContainText("Unavailable for this mesh");
    await expect(page.getByTestId("geometry-analysis-active-result")).toContainText("Enclosed volume withheld");
    await page.getByTestId("geometry-open-report").click();
    const report = page.getByTestId("geometry-report"), group = report.getByTestId("geometry-report-section-measurements");
    await group.getByRole("button", { name: "Recompute", exact: true }).click();
    await expect(group.locator('.geometry-report-result[data-status="current"]')).toContainText("Enclosed volume withheld");
    await expect(group).toContainText("discrete display Mesh");
    await report.locator(".geometry-report-export > summary").click();
    await report.getByRole("button", { name: "Save", exact: true }).click();
    const evidence = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.geometry.reports.v1") ?? "[]")[0]);
    const metrics = evidence.results.find((result: any) => result.kind === "basic-metrics" && result.status === "current");
    expect(metrics.outputs.some((output: any) => output.id === "volume")).toBe(false);
    expect(metrics.outputs.find((output: any) => output.id === "area").value).toBe(4);
    expect(evidence.sources.find((source: any) => source.id === "sheet").volume).toBeNull();
    await page.screenshot({ path: info.outputPath("geometry-open-sheet-qualified.png"), fullPage: true });
    expect(errors).toEqual([]);
  } finally { await closeSurfaceApp(app); }
});
