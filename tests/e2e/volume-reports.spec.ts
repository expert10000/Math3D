import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow,
  type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test("Volume legend follows transfer colors and window and image exports can be disabled", async () => {
  let context: LaunchedSurfaceApp | null = null;
  try {
    context = await launchSurfaceApp({ MATH3D_E2E: "1" });
    const { page } = context;
    await resizeSurfaceAppWindow(context, 1680, 1050);
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-volume").click();
    await page.getByTestId("shared-inspector-tab-geometry").click();
    const inspector = page.getByTestId("volume-inspector");
    await inspector.getByTestId("volume-inspector-view").selectOption("rendering");
    await inspector.getByLabel("Volume render mode").selectOption("mip");
    await inspector.getByLabel("Volume transfer preset").selectOption("fire");
    const legend = page.getByTestId("volume-overview-pane").getByTestId("volume-color-legend");
    await expect(legend).toContainText("Fire");
    const before = await legend.locator(".volume-color-ticks").innerText();
    expect(await legend.locator(".volume-color-strip").evaluate(element => getComputedStyle(element).backgroundImage)).toContain("255, 140, 0");
    await inspector.getByLabel("Volume render window low").fill("0.25");
    await expect(legend.locator(".volume-color-ticks")).not.toHaveText(before);
    await page.getByTestId("volume-view-switcher").getByRole("button", { name: "Quad", exact: true }).click();
    await expect(page.getByTestId("volume-slice-pane-xy").getByTestId("volume-color-legend")).toContainText("Slice window");
    await page.screenshot({ path: test.info().outputPath("volume-transfer-legend.png") });
    await page.getByTestId("volume-workspace-open-reports").click();
    const reports = page.getByTestId("volume-reports");
    await reports.getByLabel("Include visible slice / 3D images in HTML and JSON exports").uncheck();
    const target = test.info().outputPath("volume-no-images.report.json");
    await context.app.evaluate(({ session }, file) => session.defaultSession.once("will-download", (_event, item) => item.setSavePath(file)), target);
    await reports.getByRole("button", { name: "Export report JSON", exact: true }).click();
    await expect.poll(async () => { try { return JSON.parse(await readFile(target, "utf8")).title; } catch { return ""; } }).not.toBe("");
    expect(JSON.parse(await readFile(target, "utf8")).visualEvidence).toBeUndefined();
  } finally { await closeSurfaceApp(context); }
});

test("Volume Reports reviews recorded computations and exports qualified summaries", async () => {
  let context: LaunchedSurfaceApp | null = null;
  try {
    context = await launchSurfaceApp({ MATH3D_E2E: "1" });
    const { page } = context;
    await resizeSurfaceAppWindow(context, 1680, 1050);
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-volume").click();
    const toolbar = page.getByTestId("volume-view-switcher");
    await expect(toolbar.getByRole("heading", { name: "Sphere", exact: true })).toBeVisible();
    await expect(page.getByTestId("volume-preset-card-sphere")).toHaveAttribute("aria-pressed", "true");
    await toolbar.getByRole("button", { name: "3D", exact: true }).click();
    await expect(page.getByTestId("volume-slice-grid")).toHaveAttribute("data-volume-layout", "3d");
    await toolbar.getByRole("button", { name: "Quad", exact: true }).click();
    await page.getByRole("button", { name: "Focus XY pane", exact: true }).click();
    await expect(page.getByTestId("volume-slice-grid")).toHaveAttribute("data-volume-layout", "xy");
    await page.getByRole("button", { name: "Restore Volume layout", exact: true }).click();
    await expect(page.getByTestId("volume-slice-grid")).toHaveAttribute("data-volume-layout", "quad");
    expect(await page.locator(".volume-workspace-pane .volume-pane-content").evaluateAll(elements => elements.every(element => element.getBoundingClientRect().height > 100))).toBe(true);
    await expect(page.getByTestId("volume-color-legend")).toHaveCount(3);
    await expect(page.getByTestId("volume-color-legend").first()).toContainText("Probe");
    expect(await page.getByTestId("volume-preset-card-sphere").evaluate(element => element.getBoundingClientRect().height)).toBeLessThan(150);
    await page.screenshot({ path: test.info().outputPath("volume-workspace-desktop.png") });
    await page.getByTestId("volume-workspace-open-reports").click();
    const inspector = page.getByTestId("volume-inspector");
    const panel = page.getByTestId("volume-reports");
    await expect(panel).toBeVisible();
    await expect(panel).toContainText("No recorded results");
    await expect(panel.getByTestId("volume-report-entry").filter({ hasText: "Rendering and transfer colors" })).toBeVisible();
    const header = panel.locator(".volume-report-header");
    expect(await header.evaluate(element => getComputedStyle(element).backgroundImage)).toContain("rgb(18, 41, 65)");
    await panel.getByRole("button", { name: "Open Analysis", exact: true }).click();
    await inspector.getByTestId("volume-run-analysis").click();
    await inspector.getByTestId("volume-open-reports").click();
    await expect(panel.locator('[data-testid="volume-report-entry"][data-report-group="Analysis"]')).toHaveCount(5);
    expect(await panel.getByTestId("volume-report-entry").count()).toBeGreaterThanOrEqual(20);
    await panel.getByLabel("Volume report group").selectOption("Analysis");
    await panel.getByRole("button", { name: "Expand reports", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Volume reports", exact: true })).toBeVisible();
    await expect(panel.getByTestId("volume-report-highlights")).toContainText("Mean");
    await expect(panel.getByTestId("volume-report-histogram")).toBeVisible();
    await expect(panel.getByTestId("volume-report-detail")).toHaveAttribute("data-evidence-status", "current");
    await expect(panel.getByTestId("volume-report-measurements")).toContainText("Finite samples");
    await expect(panel.getByTestId("volume-report-provenance")).toContainText("Math3D finite-difference analysis");
    await page.screenshot({ path: test.info().outputPath("volume-reports-panel.png") });
    let html = "";
    for (const [label, format] of [["Export report JSON", "json"], ["Export report CSV", "csv"],
      ["Download printable report HTML", "html"]] as const) {
      const target = test.info().outputPath(`volume-statistics.report.${format}`);
      await context.app.evaluate(({ session }, file) => session.defaultSession.once("will-download",
        (_event, item) => item.setSavePath(file)), target);
      await panel.getByRole("button", { name: label, exact: true }).click();
      await expect.poll(async () => { try { return (await readFile(target, "utf8")).length; } catch { return 0; } }).toBeGreaterThan(0);
      const contents = await readFile(target, "utf8");
      if (format === "json") {
        const report = JSON.parse(contents);
        expect(report.qualification.status).toBe("current");
        expect(report.result.parameters.sourceFingerprint).toBeTruthy();
        expect(report.measurements.length).toBeGreaterThan(0);
        expect(contents).not.toContain('"handle"');
        expect(report.visualEvidence.views).toHaveLength(4);
        expect(report.visualEvidence.views.every((view: { image: string }) => view.image.startsWith("data:image/png;base64,"))).toBe(true);
      } else if (format === "html") html = contents;
      else expect(contents).toContain("Finite samples");
    }
    await panel.getByTestId("volume-report-entry").filter({ hasText: "Derivative fields" }).click();
    await expect(panel.getByTestId("volume-report-chart-derivative-gradient")).toBeVisible();
    await expect(panel.getByTestId("volume-report-chart-derivative-hessian")).toContainText("Hessian xx");
    await expect(panel.getByTestId("volume-report-chart-derivative-coverage")).toContainText("Valid");
    await expect(panel.getByTestId("volume-report-map-gradient-xy")).toBeVisible();
    await expect(panel.getByTestId("volume-report-map-laplacian-yz")).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("volume-reports-derivatives.png") });
    await panel.getByRole("button", { name: "Open Analysis", exact: true }).click();
    await inspector.getByLabel("Volume analysis threshold").fill("0.25");
    await inspector.getByTestId("volume-open-reports").click();
    await expect(panel.getByTestId("volume-report-detail")).toHaveAttribute("data-evidence-status", "historical");
    await expect(panel.getByTestId("volume-report-measurements")).toHaveCount(0);
    await expect(panel.getByTestId("volume-report-spatial-previews")).toHaveCount(0);
    await expect(panel.getByTestId("result-publication-actions")).toHaveAttribute("data-publication-status", "withheld");
    expect(await panel.getByTestId("volume-report-detail").evaluate(element => getComputedStyle(element).borderLeftColor)).toBe("rgb(233, 152, 77)");
    await panel.getByLabel("Volume report group").selectOption("all");
    await panel.getByLabel("Find Volume reports").fill("SDF and voxelization");
    await panel.getByTestId("volume-report-entry").click();
    await expect(panel.getByTestId("volume-report-detail")).toHaveAttribute("data-evidence-status", "unavailable");
    expect(await panel.getByTestId("volume-report-detail").evaluate(element => getComputedStyle(element).borderLeftColor)).toBe("rgb(215, 120, 120)");
    await panel.getByTestId("volume-report-open-feature").click();
    await expect(inspector.getByTestId("volume-sdf-card")).toBeVisible();
    await page.getByTestId("shared-inspector-tab-analysis").click();
    await inspector.getByLabel("Analysis view").selectOption("segmentation");
    await inspector.getByTestId("volume-segmentation-preview").click();
    await inspector.getByTestId("volume-segmentation-apply").click();
    await inspector.getByTestId("volume-labels-capture-a").click();
    await inspector.getByLabel("Volume segmentation threshold").fill("0.3");
    await inspector.getByTestId("volume-segmentation-preview").click();
    await inspector.getByTestId("volume-segmentation-apply").click();
    await inspector.getByTestId("volume-labels-compare").click();
    await inspector.getByLabel("Analysis view").selectOption("reports");
    await panel.getByLabel("Find Volume reports").fill("Masks");
    await panel.getByTestId("volume-report-entry").click();
    await expect(panel.getByTestId("volume-report-detail")).toHaveAttribute("data-evidence-status", "current");
    await expect(panel.getByTestId("volume-report-measurements")).toContainText("Labeled voxels");
    await expect(panel.getByTestId("volume-report-chart-segmentation-labels")).toBeVisible();
    await panel.getByRole("button", { name: "Expand reports", exact: true }).click();
    await page.screenshot({ path: test.info().outputPath("volume-reports-segmentation.png") });
    await panel.getByRole("button", { name: "Close expanded reports", exact: true }).click();
    await panel.getByLabel("Find Volume reports").fill("Segmentation A/B comparison");
    await panel.getByTestId("volume-report-entry").click();
    await expect(panel.getByTestId("volume-report-map-segmentation-confusion")).toBeVisible();
    await expect(panel.getByTestId("volume-report-map-segmentation-confusion")).toContainText("background");
    await panel.getByRole("button", { name: "Expand reports", exact: true }).click();
    await page.screenshot({ path: test.info().outputPath("volume-reports-confusion.png") });
    await panel.getByRole("button", { name: "Close expanded reports", exact: true }).click();
    await inspector.getByLabel("Analysis view").selectOption("compare");
    await inspector.getByTestId("volume-compare-capture-a").click();
    await inspector.getByTestId("volume-compare-run").click();
    await inspector.getByLabel("Analysis view").selectOption("reports");
    await panel.getByLabel("Find Volume reports").fill("Volume A/B comparison");
    await panel.getByTestId("volume-report-entry").click();
    await expect(panel.getByTestId("volume-report-chart-comparison-change")).toContainText("Unchanged");
    await expect(panel.getByTestId("volume-report-chart-comparison-errors")).toContainText("RMSE");
    await expect(panel.getByTestId("volume-report-map-difference-xy")).toBeVisible();
    await panel.getByRole("button", { name: "Expand reports", exact: true }).click();
    await page.screenshot({ path: test.info().outputPath("volume-reports-comparison.png") });
    await panel.getByRole("button", { name: "Close expanded reports", exact: true }).click();
    await page.getByTestId("volume-detailed-controls").getByTestId("volume-apply-isosurface").click();
    await expect.poll(async () => await page.getByTestId("volume-isosurface-lifecycle").textContent()).toMatch(/complete|failed|stale|cancelled/);
    if ((await page.getByTestId("volume-isosurface-lifecycle").textContent())?.includes("failed")) {
      await page.getByTestId("shared-inspector-tab-diagnostics").click();
      throw new Error(await page.getByTestId("volume-compute-diagnostics").innerText());
    }
    await panel.getByLabel("Find Volume reports").fill("Isosurface ·");
    await expect(panel.getByTestId("volume-report-entry")).toHaveCount(1, { timeout: 30_000 });
    await panel.getByTestId("volume-report-entry").click();
    await expect(panel.getByTestId("volume-report-chart-derived-topology")).toBeVisible();
    await expect(panel.getByTestId("volume-report-chart-derived-size")).toContainText("Vertices");
    await panel.getByRole("button", { name: "Expand reports", exact: true }).click();
    await page.screenshot({ path: test.info().outputPath("volume-reports-derived-surface.png") });
    const derivedHtmlPath = test.info().outputPath("volume-derived-surface.report.html");
    await context.app.evaluate(({ session }, file) => session.defaultSession.once("will-download",
      (_event, item) => item.setSavePath(file)), derivedHtmlPath);
    await panel.getByRole("button", { name: "Download printable report HTML", exact: true }).click();
    await expect.poll(async () => { try { return (await readFile(derivedHtmlPath, "utf8")).includes('data-testid="volume-report-chart-derived-topology"'); } catch { return false; } }).toBe(true);
    const derivedHtml = await readFile(derivedHtmlPath, "utf8");
    expect(derivedHtml).toContain('data-testid="volume-report-view-evidence"');
    expect(derivedHtml).toContain("data:image/png;base64,");
    await panel.getByLabel("Find Volume reports").fill("rendering and transfer");
    await panel.getByTestId("volume-report-entry").click();
    await expect(panel.getByTestId("volume-report-measurements")).toContainText("Color points");
    await expect(panel.getByTestId("volume-report-transfer-preview")).toBeVisible();
    await panel.locator(".volume-report-bulk > summary").click();
    const bundlePath = test.info().outputPath("volume-workspace.report.json");
    await context.app.evaluate(({ session }, file) => session.defaultSession.once("will-download",
      (_event, item) => item.setSavePath(file)), bundlePath);
    await panel.getByRole("button", { name: "Export all reports JSON", exact: true }).click();
    await expect.poll(async () => { try { return JSON.parse(await readFile(bundlePath, "utf8")).reports.length; } catch { return 0; } }).toBeGreaterThanOrEqual(20);
    const bundle = JSON.parse(await readFile(bundlePath, "utf8"));
    expect(bundle.reports.some((report: { title: string }) => report.title === "Masks and labels")).toBe(true);
    expect(bundle.reports.some((report: { title: string }) => report.title === "Vector overlay and streamlines")).toBe(true);
    expect(bundle.reports.find((report: { title: string }) => report.title === "SDF and voxelization").measurements).toEqual([]);
    await panel.getByRole("button", { name: "Open Analysis", exact: true }).click();
    await inspector.getByTestId("volume-run-analysis").click();
    await inspector.getByTestId("volume-open-reports").click();
    await panel.getByLabel("Volume report group").selectOption("Analysis");
    await panel.getByRole("button", { name: "Expand reports", exact: true }).click();
    await resizeSurfaceAppWindow(context, 390, 844);
    await expect(page.getByRole("dialog", { name: "Volume reports", exact: true })).toBeVisible();
    await panel.getByTestId("volume-report-entry").filter({ hasText: "Volume statistics" }).click();
    await expect(panel.getByTestId("volume-report-highlights")).toBeVisible();
    await panel.getByLabel("Find Volume reports").fill("Derivative fields");
    await panel.getByTestId("volume-report-entry").click();
    await expect(panel.getByTestId("volume-report-chart-derivative-gradient")).toBeVisible();
    expect(await panel.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    await page.screenshot({ path: test.info().outputPath("volume-reports-phone.png") });
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Volume reports", exact: true })).toHaveCount(0);
    await page.setContent(html);
    await expect(page.getByRole("heading", { name: "Volume statistics", exact: true })).toBeVisible();
    for (const width of [1680, 390]) {
      await page.setViewportSize({ width, height: 1050 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await page.screenshot({ path: test.info().outputPath("volume-report-printable.png"), fullPage: true });
    await page.setContent(derivedHtml);
    await expect(page.getByTestId("volume-report-chart-derived-topology")).toBeVisible();
    for (const width of [1680, 390]) {
      await page.setViewportSize({ width, height: 1050 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await page.screenshot({ path: test.info().outputPath("volume-derived-report-printable.png"), fullPage: true });
  } finally { await closeSurfaceApp(context); }
});
