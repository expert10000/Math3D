import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow } from "./helpers/surfaceAppHarness";

test("Complex map colors the actual geometry, retains display pins and refines inverse alternatives", async () => {
  const ctx = await launchSurfaceApp({ MATH3D_E2E: "1" });
  try {
    const page = ctx.page;
    await resetSurfaceAppState(page); await resizeSurfaceAppWindow(ctx, 1600, 1000);
    await page.getByTestId("workspace-nav-complex_analysis").click();
    await page.getByRole("banner").getByRole("button", { name: "Complex map", exact: true }).click();
    const panel = page.getByTestId("complex-map-controls"), viewer = page.getByTestId("surface-primary-viewer");
    const ready = async () => { await expect(panel.getByTestId("complex-map-build-status")).toHaveText("Surface matches controls", { timeout: 30000 }); await expect(panel.getByTestId("complex-map-analysis-status")).toHaveAttribute("data-state", "ready", { timeout: 30000 }); await expect(panel.getByTestId('complex-map-grid-status')).toHaveAttribute('data-state','ready',{timeout:30000}); };
    await panel.getByLabel("Map input", { exact: true }).selectOption("fz");
    await panel.getByLabel("Complex map function", { exact: true }).fill("z^2");
    await ready();
    const colored = viewer.locator("[data-surface-mesh-color-count]");
    await expect.poll(async () => Number(await colored.getAttribute("data-surface-mesh-color-count"))).toBeGreaterThan(0);
    await expect(viewer.getByTestId("complex-map-viewport-legend")).toBeVisible();
    await expect(panel.getByTestId("complex-map-z-features").locator('[data-feature-kind="zero"]')).toHaveCount(1);
    await panel.getByLabel("Probe real coordinate", { exact: true }).fill("0.5");
    await panel.getByLabel("Probe imaginary coordinate", { exact: true }).fill("0.25");
    await panel.getByRole("button", { name: "Inspect coordinates", exact: true }).click();
    const point = panel.getByTestId("complex-map-point-values");
    await expect(point).toContainText("0.1875 + 0.25i");
    await panel.getByLabel("Value scale", { exact: true }).fill("2"); await ready();
    await expect(point).toHaveAttribute("data-u", "0.5");
    await expect(panel.getByTestId("complex-map-pin-status")).toContainText("preserved");
    await panel.getByLabel("Complex map representation", { exact: true }).selectOption("both"); await ready();
    await expect(viewer).toHaveAttribute("data-complex-map-highlight-count", "2");
    await panel.getByText("Sheets, sampling & clipping", { exact: true }).click();
    await panel.getByLabel("Samples u", { exact: true }).fill("40"); await ready();
    await panel.getByLabel("Clip displayed |w|", { exact: true }).check(); await ready();
    await panel.getByLabel("Display magnitude limit", { exact: true }).fill("0.1"); await ready();
    await expect(point).toHaveAttribute("data-u", "0.5"); await expect(point).toContainText("clipped");
    await panel.getByLabel("Magnitude bands", { exact: true }).check();
    await expect(viewer.getByTestId("complex-map-viewport-legend")).toContainText("magnitude rings");
    await panel.getByLabel("Complex map coloring", { exact: true }).selectOption("solid");
    await expect.poll(async () => Number(await colored.getAttribute("data-surface-mesh-color-count"))).toBe(0);
    await expect(viewer.getByTestId("complex-map-viewport-legend")).toHaveCount(0);
    await panel.getByLabel("Complex map coloring", { exact: true }).selectOption("phase");
    await expect.poll(async () => Number(await colored.getAttribute("data-surface-mesh-color-count"))).toBeGreaterThan(0);
    await expect(point).toHaveAttribute("data-u", "0.5");

    await panel.getByText("Find preimages of w", { exact: true }).click();
    await panel.getByLabel("Inverse target real", { exact: true }).fill("0.7");
    await panel.getByLabel("Inverse target imaginary", { exact: true }).fill("0.4");
    await panel.getByRole("button", { name: "Find preimages", exact: true }).click();
    const candidates = panel.getByTestId("complex-map-inverse-candidate");
    await expect(candidates).toHaveCount(2);
    await expect(panel.getByTestId("complex-map-inverse-results")).toContainText("not guaranteed exhaustive");
    await candidates.first().click(); const first = Number(await point.getAttribute("data-u"));
    await candidates.last().click(); const last = Number(await point.getAttribute("data-u"));
    expect(first).toBeLessThan(0); expect(last).toBeGreaterThan(0);
    await expect(panel.getByTestId("complex-map-inverse-residual")).toContainText("converged");
    await panel.getByLabel("Complex map representation", { exact: true }).selectOption("re"); await ready();
    await candidates.first().click(); await expect(viewer).toHaveAttribute("data-complex-map-highlight-count", "1");
    await panel.getByLabel("Clip displayed |w|", { exact: true }).uncheck(); await ready();
    await panel.getByRole("button", { name: "Isometric", exact: true }).click();
    await page.getByTestId("surface-left-panel").evaluate(el => { el.scrollTop = 0; });
    await page.screenshot({ path: test.info().outputPath("complex-map-phase-and-overlays.png") });
    await panel.getByLabel("Complex map function", { exact: true }).fill("z+1"); await ready();
    await expect(point).toHaveCount(0);
    await expect(panel.getByTestId("complex-map-pin-status")).toContainText("function, domain, or branch changed");
  } finally { await closeSurfaceApp(ctx); }
});

test("Complex map resolves inverse candidates around an output offset and withholds precision-limited pins", async () => {
  test.setTimeout(240_000);
  const ctx = await launchSurfaceApp({ MATH3D_E2E: "1" });
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx, 1600, 1000);
    await page.getByTestId("workspace-nav-complex_analysis").click();
    await page.getByRole("banner").getByRole("button", { name: "Complex map", exact: true }).click();
    const panel = page.getByTestId("complex-map-controls");
    const input = panel.getByLabel("Complex map function", { exact: true });
    const results = panel.getByTestId("complex-map-inverse-results");
    const candidates = panel.getByTestId("complex-map-inverse-candidate");
    const point = panel.getByTestId("complex-map-point-values");
    const summary = panel.getByText("Find preimages of w", { exact: true });
    const ready = () => expect(panel.getByTestId("complex-map-build-status"))
      .toHaveText("Surface matches controls", { timeout: 30000 });
    await panel.getByRole("button", { name: "z^2", exact: true }).click();
    await ready();
    await panel.getByRole("checkbox", { name: "Live update", exact: true }).uncheck();
    await panel.getByLabel("Complex map representation", { exact: true }).selectOption("re");
    const setFunction = async (value: string) => {
      await input.fill(value);
      await panel.getByRole("button", { name: "Build surface", exact: true }).click();
      await ready();
    };
    const search = async (re: string, im: string) => {
      if (await summary.locator("..").getAttribute("open") === null) await summary.click();
      await panel.getByLabel("Inverse target real", { exact: true }).fill(re);
      await panel.getByLabel("Inverse target imaginary", { exact: true }).fill(im);
      await panel.getByRole("button", { name: "Find preimages", exact: true }).click();
      await expect(panel.getByTestId("complex-map-inverse-status")).toHaveAttribute("data-state", "ready", { timeout: 30000 });
    };

    await setFunction("1+1e-12*z");
    await search("1", "0");
    await expect(candidates).toHaveCount(1);
    await expect(candidates.first()).toContainText("estimated position uncertainty");
    await expect(point).toHaveAttribute("data-u", "0");
    await expect(panel.getByTestId("complex-map-inverse-residual")).toContainText("converged");

    await search("1.0000000000003", "-4e-13");
    await expect(candidates).toHaveCount(1);
    await expect.poll(async () => Math.hypot(
      Number(await point.getAttribute("data-u")) - .3,
      Number(await point.getAttribute("data-v")) + .4,
    )).toBeLessThan(.005);

    await setFunction("1+1e-16*z");
    await search("1", "0");
    await expect(results).toContainText("The samples cannot resolve an isolated preimage at floating-point precision.");
    await expect(candidates).toHaveCount(0);
    await expect(panel.getByRole("button", { name: "Unpin point", exact: true })).toBeDisabled();
  } finally { await closeSurfaceApp(ctx); }
});

test("Complex map shows poles and branch cuts and respects inverse sheet visibility", async () => {
  const ctx = await launchSurfaceApp({ MATH3D_E2E: "1" });
  try {
    const page = ctx.page;
    await resetSurfaceAppState(page); await resizeSurfaceAppWindow(ctx, 1600, 1000);
    await page.getByTestId("workspace-nav-complex_analysis").click();
    await page.getByRole("banner").getByRole("button", { name: "Complex map", exact: true }).click();
    const panel = page.getByTestId("complex-map-controls");
    const ready = async () => { await expect(panel.getByTestId("complex-map-build-status")).toHaveText("Surface matches controls", { timeout: 30000 }); await expect(panel.getByTestId("complex-map-analysis-status")).toHaveAttribute("data-state", "ready", { timeout: 30000 }); await expect(panel.getByTestId('complex-map-grid-status')).toHaveAttribute('data-state','ready',{timeout:30000}); };
    await panel.getByLabel("Map input", { exact: true }).selectOption("fz");
    await panel.getByLabel("Complex map function", { exact: true }).fill("1/z"); await ready();
    const zFeatures = panel.getByTestId("complex-map-z-features");
    await expect(zFeatures.locator('[data-feature-kind="pole"]')).toHaveCount(1);
    await panel.getByLabel("Show poles", { exact: true }).uncheck();
    await expect(zFeatures.locator('[data-feature-kind="pole"]')).toHaveCount(0);
    await panel.getByLabel("Show poles", { exact: true }).check();
    await panel.getByLabel("Complex map function", { exact: true }).fill("sqrt(z-1)"); await ready();
    await expect(zFeatures.locator('[data-feature-kind="branch"]')).toHaveCount(1);
    await expect(zFeatures.locator("path[stroke-dasharray]").first()).toBeAttached();
    await panel.getByLabel("Show branch cuts", { exact: true }).uncheck();
    await expect(zFeatures.locator("path[stroke-dasharray]")).toHaveCount(0);
    await panel.getByLabel("Show branch cuts", { exact: true }).check();
    await panel.getByLabel("Complex map function", { exact: true }).fill("z"); await ready();
    await panel.getByText("Sheets, sampling & clipping", { exact: true }).click();
    await panel.getByLabel("Complex map model", { exact: true }).selectOption("riemann"); await ready();
    await panel.getByRole("button", { name: "Isometric", exact: true }).click();
    await page.getByTestId("surface-left-panel").evaluate(el => { el.scrollTop = 0; });
    await page.screenshot({ path: test.info().outputPath("complex-map-root-cut-banks.png") });
    await panel.getByText("Find preimages of w", { exact: true }).click();
    await panel.getByLabel("Inverse target real", { exact: true }).fill("-1");
    await panel.getByLabel("Inverse target imaginary", { exact: true }).fill("0");
    await panel.getByRole("button", { name: "Find preimages", exact: true }).click();
    await expect(panel.getByTestId("complex-map-inverse-candidate")).toHaveCount(1);
    await expect(panel.getByTestId("complex-map-point-values")).toHaveAttribute("data-sheet", "1");
    await panel.getByLabel("Visible sheets", { exact: true }).selectOption("single"); await ready();
    await expect(panel.getByTestId("complex-map-point-values")).toHaveCount(0);
    await expect(panel.getByTestId("complex-map-pin-status")).toContainText("visible sheet");
    const inverseDetails = panel.getByText("Find preimages of w", { exact: true }).locator("..");
    if ((await inverseDetails.getAttribute("open")) == null) await panel.getByText("Find preimages of w", { exact: true }).click();
    await panel.getByRole("button", { name: "Find preimages", exact: true }).click();
    await expect(panel.getByTestId("complex-map-inverse-results")).toContainText("No converged preimage found");
    await expect(panel.getByTestId("complex-map-inverse-candidate")).toHaveCount(0);
    await panel.getByLabel("Map input", { exact: true }).selectOption("reim");
    await panel.getByLabel("Complex map real expression", { exact: true }).fill("u");
    await panel.getByLabel("Complex map imaginary expression", { exact: true }).fill("v"); await ready();
    await expect(zFeatures.locator('[data-feature-kind="branch"]')).toHaveCount(1);
    await expect(panel.getByTestId("complex-map-feature-summary")).toContainText("numerical branch argument winding");
  } finally { await closeSurfaceApp(ctx); }
});
