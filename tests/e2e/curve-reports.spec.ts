import { expect, test, type Locator } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test("opens a complete Curve report without a preset and exports its measured values", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByRole("button", { name: "Curves", exact: true }).first().click();
    await page.getByTestId("curve-panel-reports").click();
    const report = page.getByTestId("curve-analysis-report");
    await expect(report).toBeVisible();
    await expect.poll(async () => (await report.boundingBox())?.width ?? 0).toBeGreaterThan(500);
    await expect(page.getByTestId("curve-inspector")).toHaveCount(0);
    await expect(report).toHaveAttribute("data-report-status", "current");
    await expect(report.getByRole("heading", { name: "Circle · Curve analysis report", exact: true })).toBeVisible();
    const metrics = report.getByRole("table", { name: "Sampled metric statistics", exact: true });
    const curvature = metrics.getByRole("row").filter({ hasText: "Curvature κ" }).locator("td").nth(2);
    await expect.poll(async () => Number(await curvature.textContent())).toBeCloseTo(1, 4);
    await expect(report.getByTestId("curve-report-section-sampling")).toContainText("Evaluations");
    await expect(report.getByTestId("curve-report-section-diagnostics")).toContainText("Diagnostic findings");
    await expect(report.getByTestId("curve-report-section-frames")).toContainText("Bishop holonomy");
    await expect(page.getByTestId("curve-viewer-shell")).toHaveCount(0);
    const visuals = report.getByTestId("curve-report-visualizations");
    await report.getByRole("link", { name: "Visual appendix", exact: true }).click();
    await expect(visuals).toBeVisible();
    await expect(visuals.getByRole("img")).toHaveCount(8);
    await visuals.getByLabel("Report visualization projection").selectOption("xz");
    await expect(visuals.getByTestId("curve-report-visualization-curve-geometry")).toHaveAttribute("data-projection", "xz");
    await visuals.getByRole("slider", { name: "Report probe", exact: true }).press("Home");
    await expect.poll(async () => Number(await visuals.getAttribute("data-probe-parameter"))).toBeCloseTo(0, 6);
    await visuals.getByLabel("Report visualization projection").selectOption("xy");
    await page.screenshot({ path: test.info().outputPath("curve-report-visualizations.png") });
    const exportFile = async (label: string, name: string, scope: Locator = report) => {
      const target = test.info().outputPath(name);
      await ctx!.app.evaluate(({ session }, path) => session.defaultSession.once("will-download",
        (_event, item) => item.setSavePath(path)), target);
      await scope.getByRole("button", { name: label, exact: true }).click();
      await expect.poll(async () => {
        try { return (await readFile(target, "utf8")).length; } catch { return 0; }
      }).toBeGreaterThan(100);
      return readFile(target, "utf8");
    };
    const html = await exportFile("Export full HTML", "curve-report.html");
    expect(html).toContain("Source expressions");
    expect(html).toContain("moving frames");
    expect(html).toContain('<svg role="img"');
    expect(html).toContain('id="curve-report-visualizations"');
    expect(html).toContain("Selected osculating circle");
    const svg = await exportFile("Save SVG", "curve-geometry.svg", visuals.getByTestId("curve-report-visualization-curve-geometry"));
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain("curve:circle2d@1");
    const data = JSON.parse(await exportFile("Export full JSON", "curve-report.json"));
    expect(data.schema).toBe("math3d.curve-analysis-report/v1");
    expect(data.source.curveId).toBe("circle2d");
    expect(data.visualizations).toHaveLength(8);
    expect(data.sections.find((entry: { id: string }) => entry.id === "samples").tables[0].rows.length).toBeGreaterThan(8);
    await report.getByRole("heading", { name: "Circle · Curve analysis report", exact: true }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: test.info().outputPath("curve-report-overview.png") });
    await page.getByTestId("curve-panel-gallery").click();
    await expect(page.getByTestId("curve-viewer-canvas").locator("canvas")).toBeVisible();
    await page.getByRole("button", { name: /^Helix Parametric/ }).first().click();
    await page.getByTestId("curve-panel-reports").click();
    await expect(report.getByRole("heading", { name: "Helix · Curve analysis report", exact: true })).toBeVisible();
    const torsion = report.getByRole("table", { name: "Sampled metric statistics", exact: true })
      .getByRole("row").filter({ hasText: "Torsion τ" }).locator("td").nth(2);
    await expect.poll(async () => Number(await torsion.textContent())).toBeGreaterThan(0.01);
    await expect(report.getByTestId("curve-report-visualization-curve-geometry")).toHaveAttribute("data-projection", "isometric");
    await expect(report.getByTestId("curve-report-visualization-projection-xz")).toBeAttached();
    await expect(report.getByTestId("curve-report-visualization-projection-yz")).toBeAttached();
  } finally {
    await closeSurfaceApp(ctx);
  }
});
