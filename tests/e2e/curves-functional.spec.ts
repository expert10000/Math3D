import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import {
  closeSurfaceApp,
  launchSurfaceApp,
  resetSurfaceAppState,
  type LaunchedSurfaceApp,
} from "./helpers/surfaceAppHarness";

test.describe("Curves canonical workspace", () => {
  test("Distance and tangent card applies current analysis layers without changing the source", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      const { page } = ctx;
      await resetSurfaceAppState(page);
      await page.getByRole("button", { name: "Curves", exact: true }).first().click();
      await page.getByTestId("curve-panel-scene").click();
      const scene = page.getByTestId("curve-scene-panel");
      await scene.getByRole("button", { name: "New 2D Curve", exact: true }).click();
      await expect(page.getByTestId("curve-scene-active-caption")).toContainText("Curve 1 · parametric · r1");
      const readScene = () => page.evaluate(() => JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1")!).scene);
      const source = await readScene();
      await page.getByTestId("curve-panel-analysis").click();
      const frames = page.getByTestId("curve-viewport-display-controls").getByRole("checkbox", { name: "Frames", exact: true });
      await frames.uncheck();
      const presets = page.getByRole("group", { name: "Layer presets", exact: true });
      const card = presets.getByTestId("curve-analysis-preset-distance-tangent");
      await expect(card).toHaveAttribute("aria-pressed", "false");
      await card.click();
      await expect(card).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByRole("button", { name: "s/L", exact: true })).toHaveAttribute("aria-pressed", "true");
      await expect(frames).toBeChecked();
      const evidence = page.getByTestId("curve-analysis-viewport-evidence");
      await expect(evidence).toContainText(/tangent vectors.*glyphs [1-9]\d*/);
      await expect(page.getByTestId("curve-scalar-plots")).toHaveAttribute("data-series-count", "1");
      await expect(page.getByTestId("curve-plot-speed")).toHaveAttribute("data-point-count", /[1-9]\d*/);
      await expect(page.getByTestId("curve-result-card-preset:distance-speed")).toHaveAttribute("data-evidence-status", "current");
      expect(await readScene()).toEqual(source);

      await page.getByTestId("curve-panel-scene").click();
      const visible = scene.getByLabel("Visible Curve 1", { exact: true });
      await visible.uncheck();
      await page.getByTestId("curve-panel-analysis").click();
      await expect(card).toBeDisabled();
      await expect(card).toHaveAttribute("aria-pressed", "false");
      await expect(evidence).toContainText("glyphs 0");
      await expect(page.getByTestId("curve-plot-speed")).toHaveCount(0);

      await page.getByTestId("curve-panel-scene").click();
      await visible.check();
      await scene.getByLabel("Scene curve y expression", { exact: true }).fill("t*t+t");
      await scene.getByRole("button", { name: "Apply scene definition", exact: true }).click();
      await page.getByTestId("curve-panel-analysis").click();
      await expect(card).toBeEnabled();
      await expect(card).toHaveAttribute("aria-pressed", "false");
      await expect(page.getByTestId("curve-active-analysis-preset")).toContainText("stale");
      await card.click();
      await expect(card).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByTestId("curve-active-analysis-preset")).toContainText("current · Curve r2");
      await page.getByTestId("curve-panel-scene").click();
      await scene.getByRole("button", { name: "Apply scene definition", exact: true }).click();
      await expect(scene.getByRole("status")).toHaveText("The source already matches these values.");
      await expect(page.getByTestId("curve-scene-active-caption")).toContainText("r2");
      await scene.getByRole("button", { name: "Undo source edit" }).click();
      await expect(scene.getByLabel("Scene curve y expression", { exact: true })).toHaveValue("t*t");
      await expect(page.getByTestId("curve-scene-active-caption")).toContainText("r3");
      await page.getByTestId("curve-panel-analysis").click();
      await page.getByTestId("curve-panel-scene").click();
      await scene.getByRole("button", { name: "Redo source edit" }).click();
      await expect(scene.getByLabel("Scene curve y expression", { exact: true })).toHaveValue("t*t+t");
      await expect(page.getByTestId("curve-scene-active-caption")).toContainText("r4");
    } finally {
      await closeSurfaceApp(ctx);
    }
  });

  test("orchestrates revision-safe scientific result cards and layered presets", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      await resetSurfaceAppState(ctx.page);
      await ctx.page.getByRole("button", { name: "Curves", exact: true }).first().click();
      await ctx.page.getByTestId("curve-panel-analysis").click();
      const lifecycle = ctx.page.getByTestId("curve-result-lifecycle");
      await expect(lifecycle).toBeVisible();
      await expect(lifecycle.getByRole("group", { name: "Layer presets", exact: true })).toBeVisible();
      const expectUsableCurveViewer = async () => {
        const shell = ctx!.page.getByTestId("curve-viewer-shell");
        const host = ctx!.page.getByTestId("curve-viewer-canvas");
        const canvas = host.locator("canvas");
        await expect(canvas).toBeVisible();
        await expect.poll(() => shell.evaluate((element) => Math.round(element.getBoundingClientRect().height))).toBeGreaterThanOrEqual(250);
        await expect.poll(() => host.evaluate((element) => Math.round(element.getBoundingClientRect().height))).toBeGreaterThanOrEqual(250);
        await expect.poll(() => canvas.evaluate((element) => Math.round(element.getBoundingClientRect().height))).toBeGreaterThanOrEqual(250);
      };
      await expectUsableCurveViewer();
      await ctx.page.getByTestId("curve-analysis-preset-curvature-lab").click();
      await expectUsableCurveViewer();
      await expect(ctx.page.getByTestId("curve-active-analysis-preset")).toContainText("Curvature lab · current · Curve r1");
      const evidence = ctx.page.getByTestId("curve-analysis-visual-evidence");
      await expect(evidence).toContainText("Curvature + Curvature quality");
      await expect(ctx.page.getByTestId("curve-analysis-plot-series")).toContainText("Plots (2): Curvature κ, Sampling error");
      await expect(ctx.page.getByTestId("curve-analysis-viewport-evidence")).toContainText(/curvature comb, evolute, diagnostic markers.*comb [1-9]\d*/);
      await expect(ctx.page.getByTestId("curve-scalar-plots")).toHaveAttribute("data-series-count", "2");
      await expect(ctx.page.getByTestId("curve-plot-curvature")).toHaveAttribute("data-point-count", /[1-9]\d*/);
      await expect(ctx.page.getByTestId("curve-plot-speed")).toHaveCount(0);
      const cards = ctx.page.getByTestId("curve-result-cards").locator("article");
      await expect(cards).toHaveCount(3);
      const curvatureCard = ctx.page.getByTestId("curve-result-card-preset:curvature");
      await expect(curvatureCard).toContainText("Math3D Curve Core");
      await expect(curvatureCard).toContainText("Uncertainty:");
      await expect(curvatureCard).toHaveAttribute("data-evidence-status", "current");
      await expect(curvatureCard.getByTestId("curve-result-qualification"))
        .toContainText("Sampled Curve result · current");
      await expect(curvatureCard.getByTestId("curve-result-qualification"))
        .toContainText("no proven error bound");
      await curvatureCard.getByRole("button", { name: "Hide" }).click();
      await expect(ctx.page.getByTestId("curve-analysis-plot-series")).toContainText("Plots (1): Sampling error");
      await expect(ctx.page.getByTestId("curve-analysis-viewport-evidence")).not.toContainText("curvature comb");
      await curvatureCard.getByRole("button", { name: "Show" }).click();
      await curvatureCard.getByRole("button", { name: "Select" }).click();
      await expect(ctx.page.getByTestId("curve-inspector-active-result")).toContainText("Curvature");
      await expect(ctx.page.getByTestId("curve-inspector-result-qualification"))
        .toContainText("Sampled Curve result · current");
      await curvatureCard.getByRole("button", { name: "Frame" }).click();
      await expect(ctx.page.getByTestId("curve-analysis-frame-status")).toContainText("Camera fit includes");
      await curvatureCard.getByRole("button", { name: "Pin" }).click();
      await curvatureCard.getByRole("button", { name: "Save" }).click();

      await ctx.page.getByTestId("curve-analysis-preset-bishop-stable-frame").click();
      await expectUsableCurveViewer();
      const bishopCard = ctx.page.getByTestId("curve-result-card-preset:bishop-frame");
      await expect(evidence).toContainText("Curvature + Bishop frame");
      await expect(ctx.page.getByTestId("curve-analysis-viewport-evidence")).toContainText(/Bishop frame.*glyphs [1-9]\d*/);
      await expect(ctx.page.getByTestId("curve-frame-kind")).toContainText("frame = bishop (active analysis frame)");
      await ctx.page.getByRole("checkbox", { name: "Frames", exact: true }).uncheck();
      await expect(ctx.page.getByTestId("curve-analysis-viewport-evidence")).toContainText(/Bishop frame.*glyphs 0/);
      await expect(ctx.page.getByTestId("curve-active-analysis-preset")).toContainText("Bishop stable frame · current");
      await ctx.page.getByRole("checkbox", { name: "Frames", exact: true }).check();
      await expect(ctx.page.getByTestId("curve-analysis-viewport-evidence")).toContainText(/Bishop frame.*glyphs [1-9]\d*/);
      await bishopCard.getByRole("button", { name: "Compare" }).click();
      await curvatureCard.getByRole("button", { name: "Compare" }).click();
      await expect(ctx.page.getByTestId("curve-result-comparison")).toContainText("Common domain");
      await bishopCard.getByRole("button", { name: "Hide" }).click();
      await expect(ctx.page.getByTestId("curve-analysis-viewport-evidence")).not.toContainText("Bishop frame");
      await expect(ctx.page.getByTestId("curve-analysis-viewport-evidence")).toContainText("glyphs 0");
      await bishopCard.getByRole("button", { name: "Show" }).click();
      await curvatureCard.getByRole("button", { name: "Unpin" }).click();
      await expect.poll(async () => ctx?.page.evaluate(() => JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1") ?? "{}").savedResults?.some((entry: { variant?: string }) => entry.variant?.startsWith("preset:")))).toBe(true);

      await ctx.page.getByTestId("curve-analysis-preset-frenet-evidence").click();
      await expectUsableCurveViewer();
      await expect(ctx.page.getByTestId("curve-analysis-viewport-evidence")).toContainText(/Frenet frame.*glyphs [1-9]\d*/);
      await expect(ctx.page.getByTestId("curve-frame-kind")).toContainText("frame = frenet");
      await expect(ctx.page.getByTestId("curve-plot-torsion")).toBeVisible();

      await ctx.page.getByTestId("curve-analysis-preset-tube-preparation").click();
      await expectUsableCurveViewer();
      await expect(ctx.page.getByTestId("curve-analysis-viewport-evidence")).toContainText(/Bishop frame, sample points, tube preview.*samples [1-9]\d*.*tube 1/);
      await expect(ctx.page.getByTestId("curve-viewer-canvas").locator("canvas")).toBeVisible();

      await ctx.page.getByTestId("curve-panel-gallery").click();
      await ctx.page.getByRole("button", { name: /Custom x\(t\), y\(t\)/ }).first().click();
      await ctx.page.getByRole("textbox", { name: "Curve x expression", exact: true }).fill("t");
      await ctx.page.getByRole("textbox", { name: "Curve y expression", exact: true }).fill("t^3");
      await ctx.page.getByTestId("curve-panel-analysis").click();
      await ctx.page.getByTestId("curve-analysis-preset-planar-inflection-map").click();
      await expectUsableCurveViewer();
      await expect(ctx.page.getByTestId("curve-analysis-plot-series")).toContainText("Signed curvature");
      await expect(ctx.page.getByTestId("curve-analysis-viewport-evidence")).toContainText(/inflection markers.*markers [1-9]\d*/);
      await ctx.page.getByRole("textbox", { name: "Curve y expression", exact: true }).fill("t^3 + 0.01*t");
      await expect(ctx.page.getByTestId("curve-active-analysis-preset")).toContainText("stale");

      await ctx.page.getByTestId("curve-panel-gallery").click();
      await ctx.page.getByRole("button", { name: /B-spline demo/ }).first().click();
      await ctx.page.getByTestId("curve-panel-analysis").click();
      await ctx.page.getByTestId("curve-analysis-preset-spline-continuity").click();
      await expectUsableCurveViewer();
      await expect(ctx.page.getByLabel("Control polygon")).toBeChecked();
      await expect(ctx.page.getByTestId("curve-analysis-viewport-evidence")).toContainText(/control and knot structure.*controls [1-9]\d*/);
      await expect(ctx.page.getByTestId("curve-analysis-plot-series")).toContainText("Speed, Curvature κ");
    } finally {
      await closeSurfaceApp(ctx);
    }
  });

  test("runs curve work in a revision-guarded Worker and reuses the dependency cache", async ({}, testInfo) => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      await resetSurfaceAppState(ctx.page);
      await ctx.page.getByRole("button", { name: "Curves", exact: true }).first().click();
      await ctx.page.getByTestId("curve-inspector").getByTestId("shared-inspector-tab-selection").click();
      await ctx.page.getByRole("combobox", { name: "Selection view" }).selectOption("sampling");
      const arcSlider = ctx.page.getByTestId("curve-arc-length-slider");
      await arcSlider.focus(); await arcSlider.press("Home"); await arcSlider.press("ArrowRight");
      await expect.poll(async () => Math.abs(Number(await arcSlider.inputValue()) - 0.001)).toBeLessThan(0.00001);
      // Probe movement intentionally opens Probe; return to Sampling for worker controls.
      await ctx.page.getByRole("combobox", { name: "Selection view" }).selectOption("sampling");
      const panel = ctx.page.getByTestId("curve-worker-panel");
      await expect(panel).toBeVisible();
      await ctx.page.getByTestId("curve-worker-operation").selectOption("sampling");
      await ctx.page.getByTestId("curve-worker-workload").selectOption("1k");
      await ctx.page.getByTestId("curve-worker-run").click();
      await expect(ctx.page.getByTestId("curve-worker-lifecycle")).toContainText("ready", { timeout: 15_000 });
      await expect(ctx.page.getByTestId("curve-worker-lifecycle")).toContainText("Progressive result: coarse-preview");
      await expect(ctx.page.getByTestId("curve-worker-lifecycle")).toContainText(/3,?000 values/);
      await expect(ctx.page.getByTestId("curve-worker-kernel-publication")).toContainText("numerical");
      await expect(ctx.page.getByTestId("curve-worker-lifecycle")).toContainText("does not independently evaluate or refine the source curve");
      await expect(ctx.page.getByTestId("curve-worker-cache")).toContainText("Cache: 1 artifacts");
      await ctx.page.getByTestId("curve-worker-run").click();
      await expect(ctx.page.getByTestId("curve-worker-lifecycle")).toContainText("cached");
      await expect(ctx.page.getByTestId("curve-worker-cache")).toContainText("render 4096 · plots 2048 · glyphs 512");
      await ctx.page.getByTestId("curve-worker-operation").selectOption("spline-fit");
      await ctx.page.getByLabel("Fit control points", { exact: true }).fill("16");
      await ctx.page.getByLabel("Fit tolerance", { exact: true }).fill("0.01");
      await ctx.page.getByTestId("curve-worker-run").click();
      await expect(ctx.page.getByTestId("curve-worker-fit-result")).toContainText("Measured tolerance met");
      await expect(ctx.page.getByTestId("curve-worker-fit-result")).toContainText("Maximum residual");
      await expect(ctx.page.getByTestId("curve-worker-kernel-publication")).toContainText("numerical");
      const fitPath = testInfo.outputPath("fitted-spline.json");
      await ctx.app.evaluate(({ session }, target) => session.defaultSession.once("will-download", (_event, item) => item.setSavePath(target)), fitPath);
      await ctx.page.getByTestId("curve-worker-fit-download").click();
      await expect.poll(async () => readFile(fitPath, "utf8").catch(() => "")).toContain('"math3d.spline-fit/v1"');
      const fitted = JSON.parse(await readFile(fitPath, "utf8"));
      expect(fitted.definition.kind).toBe("b-spline"); expect(fitted.definition.controlPoints).toHaveLength(16);
      expect(fitted.samples.length).toBeGreaterThan(16); expect(fitted.samples[0].position).toHaveLength(2);
      expect(fitted.accepted).toBe(true); expect(fitted.maximumResidual).toBeLessThanOrEqual(0.01);
      await ctx.page.getByLabel("Fit control points", { exact: true }).fill("4");
      await ctx.page.getByLabel("Fit tolerance", { exact: true }).fill("0.00000001");
      await ctx.page.getByTestId("curve-worker-run").click();
      await expect(ctx.page.getByTestId("curve-worker-fit-result")).toContainText("Measured tolerance not met");
    } finally {
      await closeSurfaceApp(ctx);
    }
  });

  test("inspects optional VTK and CGAL capabilities with deterministic native fallback", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      await resetSurfaceAppState(ctx.page);
      await ctx.page.getByRole("button", { name: "Curves", exact: true }).first().click();
      await ctx.page.getByTestId("curve-inspector").getByTestId("shared-inspector-tab-diagnostics").click();
      await ctx.page.getByRole("combobox", { name: "Diagnostics view" }).selectOption("backend");
      const panel = ctx.page.getByTestId("curve-backend-panel");
      await expect(panel).toBeVisible();
      await expect(ctx.page.getByTestId("curve-backend-availability")).toContainText("math3d-native · available · curve-core-v1");
      await expect(ctx.page.getByTestId("curve-backend-availability")).toContainText("vtk · optional / unavailable · not-installed");
      await expect(ctx.page.getByTestId("curve-backend-availability")).toContainText("cgal · optional / unavailable · not-installed");
      await expect(ctx.page.getByTestId("curve-backend-authority")).toContainText("Math3D Curve Core authoritative");
      await ctx.page.getByTestId("curve-backend-vtk-compare").click();
      await expect(ctx.page.getByTestId("curve-backend-execution")).toContainText("fallback · math3d-native curve-core-v1");
      await expect(ctx.page.getByTestId("curve-backend-execution")).toContainText("mapping complete");
      await ctx.page.getByTestId("curve-backend-cgal-compare").click();
      await expect(ctx.page.getByTestId("curve-backend-execution")).toContainText("polyline-simplify");
      await expect(ctx.page.getByTestId("curve-backend-execution")).toContainText("Used deterministic Math3D native fallback");
      await expect(panel).toContainText("Advanced engine parameters remain in Services or Mesh Analysis");
    } finally {
      await closeSurfaceApp(ctx);
    }
  });

  test("creates provenance-linked CurveMesh variants and round-trips Mesh boundaries into Curves", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      await resetSurfaceAppState(ctx.page);
      const curvesTab = ctx.page.getByRole("button", { name: "Curves", exact: true }).first();
      await curvesTab.click();
      await ctx.page.getByTestId("curve-panel-curvemesh").click();

      const workflow = ctx.page.getByTestId("curve-mesh-workflow");
      await expect(workflow).toBeVisible();
      await ctx.page.getByTestId("curve-mesh-output").selectOption("tube");
      await workflow.getByLabel("Seam policy").selectOption("duplicate");
      await workflow.getByLabel("Longitudinal resolution").fill("24");
      await workflow.getByLabel("Radial resolution").fill("8");
      await ctx.page.getByTestId("curve-mesh-generate").click();
      await expect(ctx.page.getByTestId("curve-mesh-result")).toContainText("tube · live-current · mesh r1");
      await expect(ctx.page.getByTestId("curve-mesh-result")).toContainText("map complete");
      await expect(ctx.page.getByTestId("curve-mesh-map")).toContainText("complete");

      await workflow.getByLabel("Tube radius").fill("0.12");
      await expect(ctx.page.getByTestId("curve-mesh-result")).toContainText("stale");
      await workflow.getByRole("button", { name: "Regenerate" }).click();
      await expect(ctx.page.getByTestId("curve-mesh-result")).toContainText("live-current · mesh r2");
      await ctx.page.getByTestId("curve-mesh-analysis").click();
      await expect(ctx.page.getByRole("button", { name: "Mesh", exact: true }).first()).toHaveAttribute("aria-pressed", "true");

      await curvesTab.click();
      await ctx.page.getByTestId("curve-panel-curvemesh").click();
      await ctx.page.getByTestId("mesh-curve-extraction-kind").selectOption("boundary-loops");
      await ctx.page.getByTestId("mesh-curve-extract").click();
      await expect(ctx.page.getByTestId("mesh-curve-extracted")).toContainText("polyline approximation");
      await ctx.page.getByTestId("mesh-curve-fit").click();
      await expect(ctx.page.getByTestId("curve-mesh-status")).toContainText("Spline fit");
      await ctx.page.getByTestId("mesh-curve-extracted").getByRole("button", { name: "Open in Curves" }).click();
      await expect(ctx.page.getByTestId("curve-canonical-contract")).toContainText("source mesh");
    } finally {
      await closeSurfaceApp(ctx);
    }
  });

  test("round-trips Geometry and Surface curves with visible fidelity, chart mapping, and stale guards", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      await resetSurfaceAppState(ctx.page);
      await ctx.page.getByRole("button", { name: "Curves", exact: true }).first().click();
      await ctx.page.getByTestId("curve-panel-definition").click();

      const interop = ctx.page.getByTestId("curve-interoperability");
      await expect(interop).toBeVisible();
      await ctx.page.getByTestId("curve-interop-source-kind").selectOption({ label: "Geometry analytic curve" });
      await ctx.page.getByTestId("curve-interop-open").click();
      await expect(ctx.page.getByTestId("curve-interop-exchange")).toContainText("exact · current");
      await expect(ctx.page.getByTestId("curve-interop-exchange")).toContainText("Evaluator preserved");
      await expect(ctx.page.getByTestId("curve-interop-selection")).toContainText("source parameter");
      await ctx.page.getByTestId("curve-to-surface-kind").selectOption("revolution");
      await ctx.page.getByTestId("curve-to-surface-request").click();
      await expect(ctx.page.getByTestId("curve-interop-status")).toContainText("Committed revolution construction");
      await expect(ctx.page.getByTestId("curve-construction-count")).toContainText("Saved constructions: 1");

      await ctx.page.getByTestId("curve-interop-source-kind").selectOption({ label: "Surface geodesic" });
      await ctx.page.getByTestId("curve-interop-open").click();
      await expect(ctx.page.getByTestId("curve-interop-exchange")).toContainText("polyline-approximation · current");
      await expect(ctx.page.getByTestId("curve-interop-exchange")).toContainText("surface-chart");
      await expect(ctx.page.getByTestId("curve-interop-selection")).toContainText("chart");
      await ctx.page.getByTestId("curve-to-surface-kind").selectOption("tube-surface");
      await ctx.page.getByTestId("curve-to-surface-request").click();
      await expect(ctx.page.getByTestId("curve-interop-status")).toContainText("1 warning");
      await ctx.page.getByTestId("curve-interop-stale").click();
      await expect(ctx.page.getByTestId("curve-interop-exchange")).toContainText("stale");
      await ctx.page.getByTestId("curve-to-surface-request").click();
      await expect(ctx.page.getByTestId("curve-interop-status")).toContainText("Stale Curve inputs");
      await ctx.page.getByRole("button", { name: "Open Surface", exact: true }).first().click();
      await expect(ctx.page.getByTestId("surface-primary-viewer")).toBeVisible();
      await expect(ctx.page.getByTestId("curve-construction-surface-lineage")).toContainText("tube-surface");
      await ctx.page.getByTestId("curve-construction-return-source").click();
      await expect(ctx.page.getByTestId("curve-interoperability")).toBeVisible();
      await ctx.page.reload();
      await ctx.page.getByRole("button", { name: "Curves", exact: true }).first().click();
      await ctx.page.getByTestId("curve-panel-definition").click();
      await expect(ctx.page.getByTestId("curve-construction-count")).toContainText("Saved constructions: 2");
      await ctx.page.getByRole("button", { name: "Open Surface", exact: true }).first().click();
      await expect(ctx.page.getByTestId("curve-construction-surface-lineage")).toContainText("tube-surface");
      await ctx.page.getByTestId("curve-construction-open-geometry").click();
      await expect(ctx.page.getByTestId("geometry-left-panel")).toBeVisible();
    } finally {
      await closeSurfaceApp(ctx);
    }
  });

  test("edits Bezier controls and NURBS weights with revisioned undo and construction evidence", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      await resetSurfaceAppState(ctx.page);
      await ctx.page.getByRole("button", { name: "Curves", exact: true }).first().click();
      await ctx.page.getByRole("button", { name: /Bezier cubic/ }).first().click();
      await ctx.page.getByTestId("curve-panel-definition").click();

      const editor = ctx.page.getByTestId("curve-spline-editor");
      await expect(editor).toBeVisible();
      await expect(ctx.page.getByTestId("curve-spline-contract")).toContainText("bezier · degree 3");
      await expect(ctx.page.getByTestId("curve-spline-evidence")).toContainText("De Casteljau evidence");
      const kernelRevision = async () => Number((await ctx!.page.getByTestId("curve-kernel-document").textContent())?.match(/revision (\d+)/)?.[1]);
      const initialKernelRevision = await kernelRevision();
      await ctx.page.getByTestId("curve-control-1").click();
      await expect(ctx.page.getByTestId("curve-kernel-document")).toContainText("committed controls 1");
      await editor.getByLabel("Control y").fill("2.5");
      await ctx.page.getByTestId("curve-spline-apply-control").click();
      await expect(ctx.page.getByTestId("curve-spline-contract")).toContainText("revision 2");
      await expect.poll(kernelRevision).toBe(initialKernelRevision + 1);
      await ctx.page.getByTestId("curve-panel-analysis").click();
      await expect(editor).toHaveCount(0);
      await ctx.page.getByTestId("curve-panel-definition").click();
      await expect(editor).toBeVisible();
      await ctx.page.getByTestId("curve-spline-undo").click();
      await expect(ctx.page.getByTestId("curve-spline-contract")).toContainText("revision 1");
      await expect.poll(kernelRevision).toBe(initialKernelRevision + 2);
      await ctx.page.getByTestId("curve-spline-redo").click();
      await expect(ctx.page.getByTestId("curve-spline-contract")).toContainText("revision 2");
      await expect.poll(kernelRevision).toBe(initialKernelRevision + 3);
      const persistedControlY = () => ctx!.page.evaluate(() => {
        const workspace = JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1") ?? "{}");
        return workspace.kernelDocuments?.find((document: { metadata: { legacyCurveId: string } }) => document.metadata.legacyCurveId === "bezierCubic")?.source.definition.controlPoints?.[1]?.[1];
      });
      expect(await persistedControlY()).toBe(2.5);
      await ctx.page.reload();
      await expect.poll(persistedControlY).toBe(2.5);
      await ctx.page.getByRole("button", { name: "Curves", exact: true }).first().click();
      await ctx.page.getByRole("button", { name: /Bezier cubic/ }).first().click();
      await ctx.page.getByTestId("curve-panel-definition").click();
      await ctx.page.getByTestId("curve-control-1").click();
      await expect(ctx.page.getByTestId("curve-spline-editor").getByLabel("Control y")).toHaveValue("2.5");
      await ctx.page.getByTestId("curve-viewport-display-controls").getByLabel("Control polygon", { exact: true }).check();

      await ctx.page.getByTestId("curve-panel-gallery").click();
      await ctx.page.getByRole("button", { name: /NURBS quarter arc/ }).first().click();
      await ctx.page.getByTestId("curve-panel-definition").click();
      await expect(ctx.page.getByTestId("curve-spline-contract")).toContainText("nurbs · degree 2");
      await ctx.page.getByTestId("curve-spline-selection-mode").selectOption("weight");
      await ctx.page.getByTestId("curve-control-1").click();
      await ctx.page.getByTestId("curve-spline-weight").fill("0.9");
      await ctx.page.getByTestId("curve-spline-apply-weight").click();
      await expect(ctx.page.getByTestId("curve-spline-contract")).toContainText("revision 2");
      await expect(ctx.page.getByTestId("curve-spline-evidence")).toContainText("De Boor evidence");
    } finally {
      await closeSurfaceApp(ctx);
    }
  });

  test("previews and commits dependency-aware derived curve branches", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      await resetSurfaceAppState(ctx.page);
      await ctx.page.getByRole("button", { name: "Curves", exact: true }).first().click();
      await ctx.page.getByTestId("curve-panel-derived").click();

      const workflow = ctx.page.getByTestId("curve-derived-workflow");
      await expect(workflow).toBeVisible();
      await expect(ctx.page.getByTestId("curve-derived-source")).toContainText("circle2d");
      await ctx.page.getByTestId("curve-derived-preview").click();
      await expect(ctx.page.getByTestId("curve-derived-preview-result")).toContainText("warning · 1 branch");
      await expect(ctx.page.getByTestId("curve-derived-preview-result")).toContainText("offset-contact-coverage");
      await expect(ctx.page.getByTestId("curve-derived-preview-result")).toContainText("Correspondence:");
      await ctx.page.getByTestId("curve-derived-distance").fill("0.15");
      await expect(ctx.page.getByTestId("curve-derived-commit")).toBeDisabled();
      await ctx.page.getByTestId("curve-derived-preview").click();
      await ctx.page.getByTestId("curve-derived-commit").click();
      await expect(ctx.page.getByTestId("curve-derived-records")).toContainText("Committed dependencies (1)");
      await expect(ctx.page.getByTestId("curve-derived-records")).toContainText("circle2d@1");

      await ctx.page.getByTestId("curve-derived-operation").selectOption("split");
      await ctx.page.getByTestId("curve-derived-preview").click();
      await expect(ctx.page.getByTestId("curve-derived-preview-result")).toContainText("ready · 2 branches");
      await ctx.page.getByRole("button", { name: "Branch 2" }).click();

      await ctx.page.getByTestId("curve-derived-operation").selectOption("projection-surface");
      await ctx.page.getByTestId("curve-derived-preview").click();
      await expect(ctx.page.getByTestId("curve-derived-preview-result")).toContainText("capability-required");
      await expect(ctx.page.getByTestId("curve-derived-preview-result")).toContainText("backend-unavailable");
      await expect(ctx.page.getByTestId("curve-derived-commit")).toBeDisabled();
    } finally {
      await closeSurfaceApp(ctx);
    }
  });

  test("publishes revisioned Curve provenance and persists lightweight definitions", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      await resetSurfaceAppState(ctx.page);

      const curvesTab = ctx.page.getByRole("button", { name: "Curves", exact: true }).first();
      await curvesTab.click();
      await expect(curvesTab).toHaveAttribute("aria-pressed", "true");

      const professionalShell = ctx.page.getByTestId("curves-professional-shell");
      await expect(professionalShell).toBeVisible();
      await expect(professionalShell).toContainText("Panel");
      await expect(professionalShell).toContainText("Actions");
      await expect(professionalShell).toContainText("Tools");
      await ctx.page.getByTestId("curve-panel-analysis").click();
      await expect(ctx.page.getByTestId("curve-workspace-analysis")).toBeVisible();
      await expect(ctx.page.getByTestId("curve-inspector")).toBeVisible();
      await ctx.page.getByTestId("curve-inspector").getByTestId("shared-inspector-tab-selection").click();
      await ctx.page.getByRole("combobox", { name: "Selection view" }).selectOption("sampling");
      await expect(ctx.page.getByTestId("curve-inspector-content-sampling")).toContainText("arc-length entries");
      await expect(ctx.page.getByTestId("curve-viewport-display-controls")).toContainText("Control polygon");
      await expect(ctx.page.getByTestId("app-status-bar")).toContainText("Curve circle2d");
      await expect(ctx.page.getByTestId("curve-differential-summary")).toContainText("Differential field:");
      await expect(ctx.page.getByTestId("curve-differential-summary")).toContainText("turning number:");
      await expect(ctx.page.getByTestId("curve-frame-kind")).toContainText("frenet");
      await expect(ctx.page.getByTestId("curve-scalar-plots")).toBeVisible();
      await expect(ctx.page.getByTestId("curve-plot-speed")).toContainText("Speed");
      await expect(ctx.page.getByTestId("curve-plot-sampling-error")).toContainText("Sampling error");
      await ctx.page.getByTestId("curve-plot-speed").locator("svg").click({ position: { x: 180, y: 35 } });
      await expect(ctx.page.getByTestId("curve-inspector-content-probe")).toBeVisible();
      await expect(ctx.page.getByTestId("curve-probe-source")).toContainText("plot");
      await ctx.page.getByTestId("curve-arc-length-slider").fill("0.72");
      await expect(ctx.page.getByTestId("curve-probe-source")).toContainText("arc-length-slider");
      await ctx.page.getByTestId("curve-pin-probe").click();
      await ctx.page.getByTestId("curve-arc-length-slider").fill("0.28");
      await ctx.page.getByTestId("curve-pin-probe").click();
      await ctx.page.getByTestId("curve-add-probe-annotations").click();
      await expect(ctx.page.getByTestId("curve-pinned-probes")).toContainText("Pinned probes (3)");
      await expect(ctx.page.getByTestId("curve-probe-comparison")).toContainText("Compare latest");
      await expect(ctx.page.getByTestId("curve-probe-annotation-count")).toContainText("Annotations: 9");
      await ctx.page.getByTestId("curve-inspector").getByTestId("shared-inspector-tab-diagnostics").click();
      await ctx.page.getByRole("combobox", { name: "Diagnostics view" }).selectOption("diagnostics");
      await expect(ctx.page.getByTestId("curve-diagnostic-status")).toContainText("OK");
      await expect(ctx.page.getByTestId("curve-diagnostic-summaries")).toContainText("geometry 1");
      await ctx.page.getByTestId("curve-diagnostic-save").click();
      await ctx.page.getByTestId("curve-diagnostic-recompute").click();
      await ctx.page.getByTestId("curve-diagnostic-save").click();
      await expect(ctx.page.getByTestId("curve-diagnostic-comparison")).toContainText("unchanged");
      await ctx.page.getByTestId("curve-diagnostic-list").getByRole("button").first().click();
      await expect(ctx.page.getByTestId("curve-probe-source")).toContainText("diagnostic");
      const osculatingToggle = ctx.page.getByTestId("curve-viewport-display-controls").getByLabel("Osculating", { exact: true });
      await osculatingToggle.check();
      await expect(osculatingToggle).toBeChecked();

      const contract = ctx.page.getByTestId("curve-canonical-contract");
      await contract.scrollIntoViewIfNeeded();
      await expect(contract).toBeVisible();
      await expect(contract).toContainText("Canonical Curve contract");
      await expect(contract).toContainText("ID: circle2d · revision 1");
      await expect(contract).toContainText("parametric · 2D · source curves");
      await expect(contract).toContainText("Result: ready");

      const robustSampling = ctx.page.getByTestId("curve-robust-sampling-summary");
      await expect(robustSampling).toContainText("sampled length:");
      await expect(robustSampling).toContainText("t↔s table:");
      await expect(ctx.page.getByTestId("curve-probe-arc-coordinate")).toContainText("s/L =");

      const sampleCount = ctx.page.getByTestId("curve-sample-count");
      const strictCount = Number((await sampleCount.textContent())?.match(/\d+/)?.[0]);
      await ctx.page.getByTestId("curve-adaptive-tolerance").fill("0.1");
      await expect.poll(async () => Number((await sampleCount.textContent())?.match(/\d+/)?.[0])).toBeLessThan(strictCount);

      await ctx.page.getByTestId("curve-panel-gallery").click();
      const custom = ctx.page.getByRole("button", { name: /Custom x\(t\), y\(t\)/ }).first();
      await custom.click();
      await expect(contract).toContainText("ID: custom2d · revision 1");
      await ctx.page.getByRole("textbox", { name: "Curve x expression", exact: true }).fill("2*cos(t)");
      await expect(contract).toContainText("ID: custom2d · revision 2");

      await expect.poll(async () => ctx?.page.evaluate(() => {
        const serialized = localStorage.getItem("math3d.curveAnalysis.workspace.v1");
        if (!serialized) return null;
        const document = JSON.parse(serialized) as {
          version?: number;
          definitions?: Array<{ identity?: { curveId?: string; curveRevision?: number }; fingerprint?: string }>;
          savedProbes?: unknown[];
          annotations?: unknown[];
          savedResults?: Array<{ kind?: string }>;
        };
        const latest = document.definitions?.filter((entry) => entry.identity?.curveId === "custom2d").at(-1);
        return {
          version: document.version,
          curveId: latest?.identity?.curveId,
          revision: latest?.identity?.curveRevision,
          hasFingerprint: Boolean(latest?.fingerprint),
          savedProbes: document.savedProbes?.length,
          annotations: document.annotations?.length,
          diagnosticSnapshots: document.savedResults?.filter((entry) => entry.kind === "curve-diagnostics").length,
          containsTypedArrays: serialized.includes("Float64Array"),
        };
      })).toEqual({ version: 1, curveId: "custom2d", revision: 2, hasFingerprint: true, savedProbes: 3, annotations: 9, diagnosticSnapshots: 2, containsTypedArrays: false });
    } finally {
      await closeSurfaceApp(ctx);
    }
  });
});
