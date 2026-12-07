import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow,
  type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test("Curves Reports browses evidence, exports, and keeps its linked viewer usable", async ({}, testInfo) => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    const page = ctx.page;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx, 1440, 960);
    await page.getByRole("button", { name: "Curves", exact: true }).first().click();
    await page.getByTestId("curve-panel-reports").click();
    const dialog = page.getByRole("dialog", { name: "Curves report and linked viewer" });
    const reports = page.getByTestId("curve-reports");
    await expect(dialog).toBeVisible();
    await expect(reports.getByRole("heading", { name: "Curves Reports", exact: true })).toBeVisible();
    await expect(reports.getByTestId("curve-report-overview")).toBeVisible();
    await expect(reports.getByRole("button", { name: "Close Curves Reports" })).toBeFocused();
    await reports.getByRole("button", { name: "Open Analysis", exact: true }).last().click();
    await expect(dialog).toHaveCount(0);
    await page.getByTestId("curve-analysis-preset").selectOption("curvature-lab");
    await page.getByTestId("curve-apply-analysis-preset").click();
    await page.getByTestId("curve-panel-reports").click();
    const curvature = reports.getByTestId("curve-report-entry").filter({ has: page.getByText("Curvature", { exact: true }) });
    await curvature.click();
    await expect(reports.getByTestId("curve-report-detail")).toHaveAttribute("data-evidence-status", "current");
    await expect(reports.getByTestId("curve-report-measurements")).toBeVisible();
    await expect(reports.getByTestId("curve-report-plot").getByRole("img")).toBeVisible();
    await reports.getByRole("button", { name: "Save result reference", exact: true }).click();
    await expect(reports.getByRole("button", { name: "Reference saved", exact: true })).toBeDisabled();
    await reports.getByLabel("Curve report filter").selectOption("saved");
    await expect(reports.getByTestId("curve-report-entry")).toHaveCount(1);
    await reports.getByLabel("Search Curve reports").fill("missing-result");
    await expect(reports.getByRole("heading", { name: "No matching results" })).toBeVisible();
    await reports.getByLabel("Search Curve reports").fill("");
    await reports.getByLabel("Curve report filter").selectOption("all");
    await curvature.click();
    const jsonPath = testInfo.outputPath("curvature.report.json");
    await ctx.app.evaluate(({ session }, target) => session.defaultSession.once("will-download",
      (_event, item) => item.setSavePath(target)), jsonPath);
    await reports.getByRole("button", { name: "Export report JSON", exact: true }).click();
    await expect.poll(async () => readFile(jsonPath, "utf8").catch(() => "")).toContain('"statistics"');
    const exported = JSON.parse(await readFile(jsonPath, "utf8"));
    expect(exported.statistics).toBeTruthy();
    expect(exported.publication.assessment.status).toBe("recorded");
    const csvPath = testInfo.outputPath("curvature.report.csv");
    await ctx.app.evaluate(({ session }, target) => session.defaultSession.once("will-download",
      (_event, item) => item.setSavePath(target)), csvPath);
    await reports.getByRole("button", { name: "Export report CSV", exact: true }).click();
    await expect.poll(async () => readFile(csvPath, "utf8").catch(() => "")).toContain("parameter,value,valid");
    const htmlPath = testInfo.outputPath("curves.report.html");
    await ctx.app.evaluate(({ session }, target) => session.defaultSession.once("will-download",
      (_event, item) => item.setSavePath(target)), htmlPath);
    await reports.getByRole("button", { name: "Export report HTML", exact: true }).click();
    await expect.poll(async () => readFile(htmlPath, "utf8").catch(() => "")).toContain("</html>");
    const html = await readFile(htmlPath, "utf8");
    expect(html).toContain("Quantitative summary");
    expect(html).toContain("Source and computation basis");
    expect(html).toContain("saved reference");
    expect(html).toContain("<svg");
    await reports.locator(".curve-report-body").evaluate(element => { element.scrollTop = 0; });
    await page.screenshot({ path: testInfo.outputPath("curves-reports-desktop.png") });
    await reports.getByRole("button", { name: "Source & quality", exact: true }).click();
    await expect(reports.getByTestId("curve-report-source")).toContainText("Derivative availability");
    await expect(reports.getByTestId("curve-report-source")).toContainText("Sampling tolerance is not a proven result error bound");
    await reports.getByRole("button", { name: "Expand", exact: true }).click();
    await expect(dialog).toHaveAttribute("data-curve-report-expanded", "true");
    await reports.getByRole("button", { name: "Restore", exact: true }).click();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId("curve-panel-reports")).toBeFocused();
    await expect(page.getByTestId("curve-analysis-preset")).toBeEnabled();

    // Reopen at a narrow width, where the source viewer stacks above the report.
    await resizeSurfaceAppWindow(ctx, 740, 900);
    await page.getByTestId("curve-open-reports").click();
    await expect(reports).toBeVisible();
    await expect(page.getByTestId("curve-viewer-canvas").locator("canvas")).toBeVisible();
    const bounds = await reports.boundingBox();
    expect(bounds!.width).toBeGreaterThan(300);
    expect(bounds!.height).toBeGreaterThan(250);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(740);
    await page.screenshot({ path: testInfo.outputPath("curves-reports-narrow.png") });
    await resizeSurfaceAppWindow(ctx, 390, 844);
    await expect(reports.getByRole("heading", { name: "Curves Reports", exact: true })).toBeVisible();
    const phoneBounds = await dialog.boundingBox();
    expect(phoneBounds!.x).toBeGreaterThanOrEqual(0);
    expect(phoneBounds!.x + phoneBounds!.width).toBeLessThanOrEqual(390);
    await page.screenshot({ path: testInfo.outputPath("curves-reports-phone.png") });
    await reports.getByRole("button", { name: "Close Curves Reports" }).click();
    await expect(dialog).toHaveCount(0);

    await resizeSurfaceAppWindow(ctx, 1440, 960);
    await page.reload();
    await page.getByRole("button", { name: "Curves", exact: true }).first().click();
    await page.getByTestId("curve-panel-reports").click();
    await reports.getByLabel("Curve report filter").selectOption("saved");
    await expect(reports.getByTestId("curve-report-entry")).toHaveCount(1);
    await expect(reports.getByTestId("curve-report-detail")).toHaveAttribute("data-evidence-status", "unavailable");
    await expect(reports.getByTestId("curve-report-detail")).toContainText("Saved reference only");
    await expect(reports.getByTestId("curve-report-measurements")).toHaveCount(0);
  } finally {
    await closeSurfaceApp(ctx);
  }
});
