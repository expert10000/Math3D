import { expect, test, type Page } from "@playwright/test";
import { launchSurfaceApp, closeSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";
import { openGraphType, graphEditor, saveGraphEditor } from "./helpers/graphAuthoring";
const report = (page: Page) => page.getByTestId("graph2d-report");
async function setup(page: Page) {
  await resetSurfaceAppState(page); await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByTestId("workspace-nav-graphs").click();
}
test("workspace evidence is automatically readable, publishable and linked beside a live plot", async ({}, info) => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page; await setup(page);
    await page.getByLabel("Quick graph examples").getByRole("button", { name: /Sine and cosine/ }).click();
    await page.getByTestId("graph2d-report-open").click();
    await expect.poll(() => report(page).locator(".graph2d-report-evidence").count()).toBeGreaterThan(0);
    await expect(report(page).getByRole("columnheader", { name: "Kind", exact: true }).first()).toBeVisible();
    await page.screenshot({ path: info.outputPath("graph-report-existing-evidence-docked.png") });
    await report(page).getByRole("tab", { name: "Analysis", exact: true }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(report(page).getByRole("tab", { name: "Compare", exact: true })).toHaveAttribute("aria-selected", "true");
    await report(page).getByRole("tab", { name: "Publication", exact: true }).click();
    await expect.poll(() => report(page).getByRole("group", { name: "Result cards to include" }).getByRole("checkbox").count()).toBeGreaterThan(0);
    await expect(report(page).getByTestId("graph2d-report-layout-preview")).toBeVisible();
    await report(page).getByRole("tab", { name: "Analysis", exact: true }).click();
    await report(page).getByRole("button", { name: "Compute compatible analyses", exact: true }).click();
    await expect(report(page).getByRole("status")).toContainText("Idle · 6/6 jobs finished");
    await expect(report(page)).toContainText("First"); // derivative evidence carries first/second orders and formulas
    await report(page).getByRole("button", { name: /Locate Candidate/ }).first().click();
    await expect(report(page)).toBeVisible();
    await expect(page.getByTestId("graph2d-report-plot-overlay")).toBeVisible();
    const plotBounds = await page.getByTestId("main-viewer").boundingBox(), reportBounds = await report(page).boundingBox();
    expect(plotBounds!.x + plotBounds!.width).toBeLessThanOrEqual(reportBounds!.x + 2);
    await page.screenshot({ path: info.outputPath("graph-report-calculus-live-link.png") });
    await page.evaluate(() => { document.documentElement.dataset.theme = "dark"; });
    const contrast = await report(page).locator(".graph2d-report-result-heading small").first().evaluate(element => {
      const luminance = (color: string) => {
        const c = color.match(/[\d.]+/g)!.slice(0, 3).map(Number).map(n => { const s = n / 255; return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4; });
        return c[0]! * .2126 + c[1]! * .7152 + c[2]! * .0722;
      };
      const a = luminance(getComputedStyle(element).color), b = luminance(getComputedStyle(element.closest(".graph2d-report-result-heading")!).backgroundColor);
      return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
    });
    expect(contrast).toBeGreaterThanOrEqual(4.5);
    await page.screenshot({ path: info.outputPath("graph-report-dark-evidence.png") });
    await page.evaluate(() => { document.documentElement.dataset.theme = "light"; });
    await report(page).getByRole("button", { name: "Close Graph Report" }).click();
    await openGraphType(page, "Parametric"); await saveGraphEditor(page);
    await page.getByTestId("graph2d-report-open").click();
    await report(page).getByLabel("Compute scope").selectOption("scene");
    await report(page).getByLabel("From x / θ", { exact: true }).fill("0");
    await report(page).getByLabel("To x / θ", { exact: true }).fill("1");
    await report(page).getByRole("button", { name: "Compute compatible analyses", exact: true }).click();
    await expect(report(page).getByRole("status")).toContainText("Idle · 14/14 jobs finished");
    await expect(report(page).locator(".graph2d-report-jobs")).not.toContainText("unsupported");
  } finally { await closeSurfaceApp(app); }
});
test("checked data fits expose readable metrics and residuals in Report", async ({}, info) => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page; await setup(page); await openGraphType(page, "Data series");
    await graphEditor(page).getByLabel("Data series name").fill("Measured response");
    await graphEditor(page).getByLabel("Data series import").fill("x,y\n0,1\n1,3\n2,4.9\n3,7.1\n4,9\n5,10.9");
    await saveGraphEditor(page);
    const fit = page.getByRole("region", { name: "Regression fitting", exact: true });
    await fit.getByRole("button", { name: "Fit dataset", exact: true }).click();
    await expect(fit.getByRole("status")).toContainText("Current numerical result");
    await page.getByTestId("graph2d-report-open").click();
    await expect(report(page).getByRole("columnheader", { name: "Residual", exact: true }).first()).toBeVisible();
    await report(page).getByRole("button", { name: "Compute compatible analyses", exact: true }).click();
    await expect(report(page).getByRole("status")).toContainText("Idle · 1/1 jobs finished");
    await expect(report(page).locator(".graph2d-report-fit-metrics").last()).toContainText("R²");
    await page.screenshot({ path: info.outputPath("graph-report-fit-diagnostics.png") });
    await report(page).getByRole("tab", { name: "Publication", exact: true }).click();
    await expect(report(page).getByTestId("graph2d-report-layout-preview")).toBeVisible();
    await page.screenshot({ path: info.outputPath("graph-report-fit-publication.png") });
  } finally { await closeSurfaceApp(app); }
});
test("parametric differential/length and ODE analysis are available through compatible operations", async ({}, info) => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page; await setup(page); await openGraphType(page, "Parametric");
    await graphEditor(page).getByLabel("Parametric x expression").fill("cos(t)");
    await graphEditor(page).getByLabel("Parametric y expression").fill("sin(t)"); await saveGraphEditor(page);
    await page.getByTestId("graph2d-report-open").click();
    await report(page).getByRole("button", { name: "Compute compatible analyses", exact: true }).click();
    await expect(report(page).getByRole("status")).toContainText("Idle · 2/2 jobs finished");
    await expect(report(page).getByRole("columnheader", { name: "Curvature", exact: true })).toBeVisible();
    await expect(report(page).getByRole("columnheader", { name: "Length estimate", exact: true })).toBeVisible();
    await page.screenshot({ path: info.outputPath("graph-report-parametric-analysis.png") });
    await report(page).getByRole("button", { name: "Close Graph Report" }).click();
    await page.getByTestId("graph-gallery-open").click();
    const gallery = page.getByTestId("graph-gallery"); await gallery.getByRole("button", { name: "All scenes", exact: true }).click();
    await gallery.getByLabel("Search graphs").fill("Driven trajectory"); await gallery.getByRole("button", { name: "Open Driven trajectory", exact: true }).click();
    await page.getByTestId("graph2d-report-open").click(); await report(page).getByRole("button", { name: "Compute compatible analyses", exact: true }).click();
    await expect(report(page).getByRole("status")).toContainText("Idle · 1/1 jobs finished");
    await expect(report(page).locator(".graph2d-report-evidence")).toContainText("Integration");
    await page.screenshot({ path: info.outputPath("graph-report-ode-events.png") });
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(() => report(page).evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
    await report(page).getByRole("button", { name: "Save and export", exact: true }).click();
    await expect(report(page).getByRole("button", { name: "Save to Project", exact: true })).toBeVisible();
    await report(page).getByRole("button", { name: "Save and export", exact: true }).click();
    await page.screenshot({ path: info.outputPath("graph-report-mobile-dynamics.png") });
  } finally { await closeSurfaceApp(app); }
});
test("measurement sweeps publish bounded parameter comparisons with uncertainty columns", async ({}, info) => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page; await setup(page); await page.getByTestId("graph-gallery-open").click();
    await page.getByLabel("Search graphs").fill("Two slopes"); await page.getByRole("button", { name: "Open Two slopes", exact: true }).click();
    await page.locator("details.graph2d-toolbar-menu summary").click(); await page.getByTestId("graph2d-parameters-open").click();
    const panel = page.getByTestId("graph2d-parameters"); await panel.getByRole("button", { name: "Configure a", exact: true }).click();
    await panel.getByRole("button", { name: "Save parameter", exact: true }).click(); await panel.getByRole("button", { name: "Close parameters", exact: true }).click();
    await page.getByTestId("graph2d-report-open").click(); await report(page).getByRole("tab", { name: "Compare", exact: true }).click();
    for (const label of ["Roots, extrema and inflections", "Integral / polar swept area", "Arc length"]) await report(page).getByLabel(label, { exact: true }).uncheck();
    await report(page).getByLabel("Measurement parameter sweep", { exact: true }).check();
    await report(page).getByLabel("Sweep parameter", { exact: true }).selectOption("a");
    await report(page).getByLabel("Sweep samples (2–64)", { exact: true }).fill("3");
    await report(page).getByLabel("From x / θ", { exact: true }).fill("0"); await report(page).getByLabel("To x / θ", { exact: true }).fill("1");
    await report(page).getByRole("button", { name: "Compute report", exact: true }).click();
    await expect(report(page).getByRole("status")).toContainText("Idle · 1/1 jobs finished");
    const study = report(page).locator(".graph2d-report-evidence").filter({ hasText: "bounded parameter sweep of integral" });
    await expect(study.getByRole("columnheader", { name: "Estimated error", exact: true })).toBeVisible();
    await expect(study.getByRole("row")).toHaveCount(4); await study.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("graph-report-measurement-sweep.png") });
    await report(page).getByRole("tab", { name: "Publication", exact: true }).click();
    await expect(report(page).getByTestId("graph2d-report-layout-preview")).toBeVisible();
    const frame = page.frameLocator('[data-testid="graph2d-report-layout-preview"]');
    await expect(frame.locator("body")).toContainText("vertical integral");
  } finally { await closeSurfaceApp(app); }
});
