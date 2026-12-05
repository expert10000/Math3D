import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { launchSurfaceApp, closeSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow,
  type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test("Mesh Reports reviews computed quality and downloads reproducible summaries", async () => {
  let context: LaunchedSurfaceApp | null = null;
  try {
    context = await launchSurfaceApp({ MATH3D_E2E: "1" });
    const { page } = context;
    await resizeSurfaceAppWindow(context, 1680, 1050);
    await resetSurfaceAppState(page);
    await page.getByRole("button", { name: "Mesh", exact: true }).filter({ visible: true }).first().click();
    await page.getByRole("button", { name: "Mesh presets", exact: true }).filter({ visible: true }).first().click();
    await page.getByTestId("mesh-preset-card-mesh_icosphere").click();
    await page.getByTestId("mesh-panel-tools").click();
    await page.getByTestId("surfaces-left-tab-analysis").click();
    const legacy = page.getByTestId("surface-analysis-legacy-tools");
    if (await legacy.isVisible() && await legacy.getAttribute("open") === null)
      await legacy.locator(":scope > summary").click();
    await page.getByTestId("mesh-analysis-nav-mesh-quality").click();
    await expect(page.getByTestId("mesh-analyze-quality-config")).toBeVisible();
    await page.getByTestId("mesh-panel-reports").click();
    const panel = page.getByTestId("mesh-report-workspace");
    await expect(panel).toBeVisible();
    await panel.getByRole("navigation", { name: "Report sections" }).getByRole("button", { name: "Results", exact: true }).click();
    const quality = panel.getByTestId("mesh-report-entry").filter({ hasText: "Mesh quality" }).first();
    await expect(quality).toContainText("ready", { timeout: 30_000 });
    await quality.click();
    await expect(panel.getByTestId("mesh-report-detail")).toHaveAttribute("data-evidence-status", "current");
    await expect(panel.getByTestId("mesh-report-statistics")).toContainText("Triangle area");
    await expect(panel.getByTestId("mesh-report-provenance")).toContainText("Math3D quality worker");
    let printableHtml = "";
    for (const [label, format] of [["Export report JSON", "json"], ["Export report CSV", "csv"],
      ["Download printable report HTML", "html"]] as const) {
      const target = test.info().outputPath(`mesh-quality.report.${format}`);
      await context.app.evaluate(({ session }, path) => session.defaultSession.once("will-download",
        (_event, item) => item.setSavePath(path)), target);
      await panel.getByRole("button", { name: label, exact: true }).click();
      await expect.poll(async () => { try { return (await readFile(target, "utf8")).length; } catch { return 0; } }).toBeGreaterThan(0);
      const contents = await readFile(target, "utf8");
      if (format === "json") {
        const report = JSON.parse(contents);
        expect(report.qualification.status).toBe("current");
        expect(report.distributions.length).toBe(10);
        expect(report.result.parameters).toBeTruthy();
        expect(report.source.revision).toContain("full-");
      } else if (format === "html") {
        printableHtml = contents;
        expect(contents).toContain("@media print");
        expect(contents).toContain("Methods and conventions");
      } else expect(contents).toContain("section,quantity,value,unit");
    }
    await page.screenshot({ path: test.info().outputPath("mesh-reports-panel.png") });
    await panel.locator("header.mesh-report-workspace-header").getByRole("button", { name: "Open Analysis", exact: true }).click();
    await expect(page.getByTestId("mesh-analysis-context-breadcrumb")).toContainText(/Analysis/i);
    await page.setContent(printableHtml);
    await expect(page.getByRole("heading", { name: "Mesh quality", exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: test.info().outputPath("mesh-report-printable.png"), fullPage: true });
  } finally { await closeSurfaceApp(context); }
});
