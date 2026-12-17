import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import {
  assertGenerateButtonReset,
  clickGenerate,
  closeSurfaceApp,
  expectSurfaceExpressionValue,
  launchSurfaceApp,
  openSurfaceGenerator,
  openParametricSurface,
  selectSurfaceFamily,
  readWorkerStatusText,
  setSurfaceExpression,
  setSimpleSurfaceExpression,
  waitForWorkerReady,
  type LaunchedSurfaceApp,
} from "./helpers/surfaceAppHarness";

test.describe("Surface functional flow", () => {
  test("viewport and Gauss side panels hide independently without disabling analysis", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      await ctx.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1700, 1050));
      await openParametricSurface(ctx.page);

      const viewportPanelToggle = ctx.page.getByTestId("surface-viewport-panel-toggle");
      await viewportPanelToggle.check();
      const viewportPanelHide = ctx.page.getByTestId("surface-viewport-panel-hide");
      await expect(viewportPanelHide).toBeVisible();

      const gaussAnalysisToggle = ctx.page.getByRole("checkbox", { name: "Show Gauss map (S²)", exact: true });
      await gaussAnalysisToggle.check();
      const gaussPanelToggle = ctx.page.getByTestId("surface-gauss-panel-toggle");
      const gaussPanelHide = ctx.page.getByTestId("surface-gauss-panel-hide");
      await expect(gaussPanelHide).toBeVisible();

      await gaussPanelHide.click();
      await expect(ctx.page.getByTestId("surface-gauss-panel-hide")).toHaveCount(0);
      await expect(gaussAnalysisToggle).toBeChecked();
      await expect(gaussPanelToggle).not.toBeChecked();

      await gaussPanelToggle.check();
      await expect(ctx.page.getByTestId("surface-gauss-panel-hide")).toBeVisible();

      await viewportPanelHide.click();
      await expect(ctx.page.getByTestId("surface-viewport-panel-hide")).toHaveCount(0);
      await expect(viewportPanelToggle).not.toBeChecked();
      await viewportPanelToggle.check();
      await expect(ctx.page.getByTestId("surface-viewport-panel-hide")).toBeVisible();
      await expect(ctx.page.getByTestId("error-banner")).toHaveCount(0);
    } finally {
      await closeSurfaceApp(ctx);
    }
  });

  test("Test 1 — startup smoke", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      await openSurfaceGenerator(ctx.page);
      await waitForWorkerReady(ctx.page);

      const page = ctx.page;
      await expect.poll(async () => (await readWorkerStatusText(page)).toLowerCase()).not.toContain(
        "worker unavailable"
      );
      await ctx.page.getByTestId("surfaces-left-tab-analysis").click();
      await expect(ctx.page.getByTestId("surface-analysis-computation-panel")).toBeVisible();
      await expect(ctx.page.getByTestId("surface-computation-differential-geometry")).toBeVisible();
      await expect(ctx.page.getByTestId("surface-computation-chart-diagnostics")).toBeVisible();
      await ctx.page.getByTestId("surface-computation-differential-geometry").focus();
      await ctx.page.keyboard.press("Tab");
      await expect(ctx.page.getByTestId("surface-computation-curvature-field")).toBeFocused();
      await expect(ctx.page.getByTestId("surface-derived-mesh-bridge")).toBeVisible();
      await expect(ctx.page.getByTestId("surface-analysis-legacy-tools")).not.toHaveAttribute("open", "");
      await ctx.page.getByTestId("surface-analysis-open-configuration").click();
      await expect(ctx.page.getByTestId("surface-analysis-open-configuration")).toHaveAttribute("aria-expanded", "true");
      await expect(ctx.page.getByTestId("surface-analysis-legacy-tools")).toHaveAttribute("open", "");
      await expect(ctx.page.getByTestId("surface-analysis-inspector")).toBeVisible();
      await expect(ctx.page.getByTestId("surface-analysis-contract")).toBeVisible();
      await expect(ctx.page.getByTestId("surface-analysis-contract-state")).toHaveText("ready");
      await expect(ctx.page.getByTestId("surface-analysis-contract-identity")).toContainText("implicit");
      await expect(ctx.page.getByTestId("surface-analysis-contract-identity")).toContainText("revision 1");
      await ctx.page.getByTestId("surface-analysis-inspector").getByText("Provenance", { exact: true }).click();
      await expect(ctx.page.getByTestId("surface-analysis-inspector")).toContainText("Representation:");
      await ctx.page.getByTestId("surfaces-left-tab-view").click();
      await expect(ctx.page.getByTestId("surface-analysis-display-controls")).toBeVisible();
      await expect.poll(async () => ctx!.page.evaluate(() => {
        const raw = localStorage.getItem("math3d.surfaceAnalysis.workspace.v1");
        return raw ? JSON.parse(raw).definitions?.length ?? 0 : 0;
      })).toBeGreaterThan(0);
      await expect(ctx.page.getByTestId("error-banner")).toHaveCount(0);
    } finally {
      await closeSurfaceApp(ctx);
    }
  });

  test("Test 2 — simple geometry generate", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp({
        MATH3D_WORKER_FAILURE_INJECTION: "worker-success",
      });
      await openSurfaceGenerator(ctx.page);
      await waitForWorkerReady(ctx.page);

      await setSimpleSurfaceExpression(ctx.page);
      await clickGenerate(ctx.page);

      await expect.poll(async () => {
        const text = await ctx!.page.getByTestId("app-status-bar").innerText();
        const match = text.match(/(\d[\d,]*)\s+vertices\s*\/\s*(\d[\d,]*)\s+faces/i);
        if (!match) return false;
        const vertices = Number(match[1].replace(/,/g, ""));
        const faces = Number(match[2].replace(/,/g, ""));
        return vertices > 0 && faces > 0;
      }, { timeout: 10_000 }).toBe(true);
      await expect(ctx.page.getByTestId("app-status-bar")).toContainText("type mesh");
      await expect(ctx.page.getByTestId("error-banner")).toHaveCount(0);
    } finally {
      await closeSurfaceApp(ctx);
    }
  });

  test("Test 3 — canonical curvature result lifecycle", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      await openSurfaceGenerator(ctx.page);
      await waitForWorkerReady(ctx.page);
      await ctx.page.getByTestId("surfaces-left-tab-analysis").click();
      await ctx.page.getByTestId("surface-computation-curvature-field").click();
      const compute = ctx.page.getByTestId("surface-curvature-compute-button");
      await expect(compute).toBeEnabled({ timeout: 10_000 });
      const readiness = ctx.page.getByTestId("surface-compute-readiness");
      await expect(readiness).toContainText("Domain:");
      await expect(readiness).toContainText("sampling:");
      await expect(readiness).toContainText("units:");
      await expect(readiness).toContainText("Backend:");
      await compute.click();
      await expect(ctx.page.getByTestId("surface-curvature-execution-state")).toHaveText(/Execution: (ready|cached)/);
      await expect(ctx.page.getByTestId("surface-curvature-result")).toBeVisible();
      await expect(ctx.page.getByTestId("surface-curvature-statistics")).toContainText("RMS");
      await expect(ctx.page.getByTestId("surface-curvature-display-controls")).toBeVisible();

      await ctx.page.getByLabel("Curvature scalar field").selectOption("shapeIndex");
      await ctx.page.getByLabel("Curvature palette").selectOption("grayscale");
      await ctx.page.getByLabel("Curvature range").selectOption("percentile");
      await expect(ctx.page.getByTestId("surface-curvature-statistics")).toContainText("shapeIndex");

      const resultPanel = ctx.page.getByTestId("surface-curvature-result");
      await resultPanel.getByRole("button", { name: "Save", exact: true }).click();
      await expect.poll(async () => ctx!.page.evaluate(() => {
        const raw = localStorage.getItem("math3d.surfaceAnalysis.workspace.v1");
        return raw ? JSON.parse(raw).savedResults?.filter((entry: { kind?: string }) => entry.kind === "curvature-field").length ?? 0 : 0;
      })).toBe(1);
      await resultPanel.getByRole("button", { name: "Compare", exact: true }).click();
      await expect(resultPanel).toContainText("Baseline stored");
      await resultPanel.getByRole("button", { name: "Hide", exact: true }).click();
      await expect(resultPanel.getByRole("button", { name: "Show", exact: true })).toBeVisible();
      await resultPanel.getByRole("button", { name: "Show", exact: true }).click();
      await resultPanel.getByRole("button", { name: "Recompute", exact: true }).click();
      await expect(ctx.page.getByTestId("surface-analysis-contract-state")).toHaveText("ready");
      await expect(ctx.page.getByTestId("error-banner")).toHaveCount(0);
    } finally {
      await closeSurfaceApp(ctx);
    }
  });

  test("Test 4 — canonical local probe and Euler evidence", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      await openSurfaceGenerator(ctx.page);
      await waitForWorkerReady(ctx.page);
      await ctx.page.getByTestId("surfaces-left-tab-analysis").click();
      await ctx.page.getByTestId("surface-computation-surface-probe").click();
      await ctx.page.getByTestId("surface-probe-current-sample").click();
      const probe = ctx.page.getByTestId("surface-local-probe-result");
      await expect(probe).toBeVisible({ timeout: 10_000 });
      await expect(probe).toContainText("Position:");
      await expect(probe).toContainText("I = (E,F,G):");
      await expect(probe).toContainText("II = (L,M,N):");
      await expect(probe).toContainText("Euler:");
      await ctx.page.getByTestId("surface-probe-angle").fill("60");
      await expect(ctx.page.getByTestId("surface-probe-normal-curvature")).toContainText("cos²");
      await probe.getByRole("button", { name: "Pin probe" }).click();
      await expect(probe).toContainText("Pinned probes (1)");
      await probe.getByRole("button", { name: "Compare", exact: true }).click();
      await expect(probe).toContainText("Baseline");
      await probe.getByRole("button", { name: "Hide probe evidence" }).click();
      await expect(probe.getByRole("button", { name: "Show probe evidence" })).toBeVisible();
      await probe.getByRole("button", { name: /Replay probe-/ }).click();
      await expect(ctx.page.getByTestId("surface-analysis-contract-state")).toHaveText("ready");
      await expect(ctx.page.getByTestId("error-banner")).toHaveCount(0);
    } finally {
      await closeSurfaceApp(ctx);
    }
  });

  test("Test 5 — persistent Surface curve and feature layers", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      await openSurfaceGenerator(ctx.page);
      await waitForWorkerReady(ctx.page);
      await ctx.page.getByTestId("surfaces-left-tab-analysis").click();

      await ctx.page.getByTestId("surface-computation-surface-curves").click();
      await ctx.page.getByTestId("surface-collect-curve-layers").click();
      const layers = ctx.page.getByTestId("surface-result-layers");
      await expect(layers).toBeVisible();
      await expect(ctx.page.getByTestId("surface-layer-qualification")).toHaveAttribute("data-status", "current");
      await expect(ctx.page.getByTestId("surface-layer-claim")).toContainText("Curves were collected");
      await expect(ctx.page.getByTestId("surface-layer-verification")).toContainText("not been independently verified");
      for (const kind of ["geodesic", "principal-k1", "principal-k2", "asymptotic", "level"]) {
        await expect(ctx.page.getByTestId(`surface-result-layer-${kind}`)).toBeVisible();
      }
      const geodesic = ctx.page.getByTestId("surface-result-layer-geodesic");
      const visibility = geodesic.getByRole("button", { name: /^(Hide|Show)$/ });
      const before = await visibility.textContent();
      await visibility.click();
      await expect(geodesic.getByRole("button", { name: before === "Hide" ? "Show" : "Hide", exact: true })).toBeVisible();
      await geodesic.getByRole("button", { name: "Save", exact: true }).click();
      await geodesic.getByRole("button", { name: "Compare", exact: true }).click();
      await expect(layers).toContainText("Baseline Geodesics stored");
      await ctx.page.getByTestId("surface-result-layer-principal-k2").getByRole("button", { name: "Remove", exact: true }).click();
      await expect(ctx.page.getByTestId("surface-result-layer-principal-k2")).toHaveCount(0);

      await ctx.page.getByTestId("surface-computation-surface-features").click();
      await ctx.page.getByTestId("surface-collect-feature-layers").click();
      await expect(ctx.page.getByTestId("surface-layer-qualification")).toHaveAttribute("data-status", "current");
      await expect(ctx.page.getByTestId("surface-layer-claim")).toContainText("Features were collected");
      for (const kind of ["ridge", "valley", "umbilic", "parabolic", "critical-point", "representation-singularity"]) {
        await expect(ctx.page.getByTestId(`surface-result-layer-${kind}`)).toBeVisible();
      }
      const critical = ctx.page.getByTestId("surface-result-layer-critical-point");
      await expect(critical).toContainText("empty");
      await critical.getByRole("button", { name: "Save", exact: true }).click();
      await critical.getByRole("button", { name: "Remove", exact: true }).click();
      await expect(critical).toHaveCount(0);
      await expect.poll(async () => ctx!.page.evaluate(() => {
        const raw = localStorage.getItem("math3d.surfaceAnalysis.workspace.v1");
        return raw ? JSON.parse(raw).savedResults?.filter((entry: { kind?: string }) => entry.kind === "surface-curves" || entry.kind === "surface-features").length ?? 0 : 0;
      })).toBeGreaterThanOrEqual(2);
      await expect(ctx.page.getByTestId("surface-analysis-contract-state")).toHaveText("ready");
      await expect(ctx.page.getByTestId("error-banner")).toHaveCount(0);
    } finally {
      await closeSurfaceApp(ctx);
    }
  });

  test("Test 6 — parameter-domain chart diagnostics", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      await openParametricSurface(ctx.page);
      await ctx.page.getByTestId("surfaces-left-tab-analysis").click();
      await ctx.page.getByTestId("surface-computation-chart-diagnostics").click();
      const compute = ctx.page.getByTestId("surface-chart-compute-button");
      await expect(compute).toBeEnabled({ timeout: 10_000 });
      await compute.click();
      const chart = ctx.page.getByTestId("surface-chart-result");
      await expect(chart).toBeVisible();
      await expect(ctx.page.getByTestId("surface-result-qualification")).toHaveAttribute("data-status", "current");
      await expect(ctx.page.getByTestId("surface-result-claim")).toContainText("Metric and distortion diagnostics");
      await expect(ctx.page.getByTestId("surface-result-verification")).toContainText("not independently verified");
      await expect(ctx.page.getByTestId("surface-chart-metric-statistics")).toContainText("det(g)");
      await expect(ctx.page.getByTestId("surface-chart-domain-view")).toBeVisible();
      const boundary = chart.getByRole("button", { name: "Hide Chart boundary", exact: true });
      const historyBefore = await ctx.page.getByTestId("surface-analysis-contract").textContent();
      const recordCount = historyBefore?.match(/Shared result history: (\d+)/)?.[1];
      await boundary.click();
      await expect(chart.getByRole("button", { name: "Show Chart boundary", exact: true })).toBeVisible();
      expect(recordCount).toBeDefined();
      await expect(ctx.page.getByTestId("surface-analysis-contract")).toContainText(`Shared result history: ${recordCount}`);
      await chart.getByRole("button", { name: "Save", exact: true }).click();
      const savedList = ctx.page.getByTestId("surface-saved-results");
      await savedList.locator("summary").click();
      const savedChart = savedList.getByTestId("surface-saved-result");
      await expect(savedChart).toHaveAttribute("data-status", "current");
      await savedChart.getByRole("button", { name: "Recompute current", exact: true }).click();
      await expect(savedChart).toHaveAttribute("data-status", "reference-only");
      await chart.getByRole("button", { name: "Save", exact: true }).click();
      await expect(savedChart).toHaveAttribute("data-status", "current");
      await savedChart.getByRole("button", { name: "Forget reference", exact: true }).click();
      await expect(savedChart).toHaveCount(0);
      await expect(chart).toBeVisible();
      await chart.getByRole("button", { name: "Recompute", exact: true }).click();
      await expect(ctx.page.getByTestId("surface-analysis-contract-state")).toHaveText("ready");
      await expect(ctx.page.getByTestId("error-banner")).toHaveCount(0);
    } finally {
      await closeSurfaceApp(ctx);
    }
  });

  test("Test 7 — provenance-linked derived SurfaceMesh lifecycle", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      await openParametricSurface(ctx.page);
      await ctx.page.getByTestId("surfaces-left-tab-analysis").click();
      const bridge = ctx.page.getByTestId("surface-derived-mesh-bridge");
      await expect(bridge).toBeVisible();
      await expect(ctx.page.getByTestId("surface-derived-mesh-provenance")).toContainText("live-current");
      await expect(ctx.page.getByTestId("surface-derived-mesh-provenance")).toContainText("source revision");
      await ctx.page.getByTestId("surface-derived-mesh-regenerate").click();
      await expect(ctx.page.getByTestId("surface-derived-mesh-provenance")).toContainText("mesh revision 2");
      await ctx.page.getByTestId("surface-derived-mesh-bake").click();
      await expect(ctx.page.getByTestId("surface-derived-mesh-provenance")).toContainText("frozen-snapshot");
      await bridge.getByRole("button", { name: "Detach", exact: true }).click();
      await expect(ctx.page.getByTestId("surface-derived-mesh-provenance")).toContainText("detached");
      await ctx.page.getByTestId("surface-derived-mesh-inspect").click();
      await expect(ctx.page.getByTestId("surface-derived-mesh-inspector")).toBeVisible();
      await expect(ctx.page.getByTestId("surface-derived-mesh-inspector")).toContainText("Tessellation:");
      await expect(ctx.page.getByTestId("surface-derived-mesh-inspector")).toContainText("Regeneration history");
      await expect.poll(async () => ctx!.page.evaluate(() => {
        const raw = localStorage.getItem("math3d.surfaceAnalysis.workspace.v1");
        return raw ? JSON.parse(raw).derivedMeshes?.length ?? 0 : 0;
      })).toBeGreaterThanOrEqual(3);
      await bridge.getByRole("button", { name: "Delete", exact: true }).click();
      await expect.poll(async () => ctx!.page.evaluate(() => {
        const raw = localStorage.getItem("math3d.surfaceAnalysis.workspace.v1");
        return raw ? JSON.parse(raw).derivedMeshes?.length ?? 0 : 0;
      })).toBeGreaterThanOrEqual(2);
      await expect(ctx.page.getByTestId("error-banner")).toHaveCount(0);
    } finally {
      await closeSurfaceApp(ctx);
    }
  });

  test("Test 8 — live mesh, baked snapshot, Mesh Analysis and mapped return", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      await openParametricSurface(ctx.page);
      await ctx.page.getByTestId("surfaces-left-tab-analysis").click();
      await ctx.page.getByTestId("surface-computation-surface-probe").click();
      await ctx.page.getByTestId("surface-probe-current-sample").click();

      await ctx.page.getByTestId("surface-derived-mesh-live").click();
      const sourceCard = ctx.page.getByTestId("surface-mesh-source-handoff");
      await expect(sourceCard).toBeVisible();
      await expect(sourceCard).toContainText("live-current");
      await expect(sourceCard).toContainText("mapped selection");
      await ctx.page.getByTestId("surface-mesh-return-source").click();
      await expect(ctx.page.getByTestId("surface-derived-mesh-bridge")).toBeVisible();

      await ctx.page.getByTestId("surface-derived-mesh-bake").click();
      await expect(ctx.page.getByTestId("surface-derived-mesh-provenance")).toContainText("frozen-snapshot");
      const handoff = ctx.page.getByTestId("surface-derived-mesh-handoff-preview");
      await expect(handoff).toContainText("Geometry bytes: available");
      await expect(handoff).toContainText("separate editable Mesh snapshot");
      await expect(handoff).toContainText(/Source: .* r\d+ → derived Mesh r\d+/);
      await ctx.page.getByTestId("surface-derived-mesh-open-analysis").click();
      await expect(sourceCard).toBeVisible();
      await expect(sourceCard).toContainText("frozen-snapshot");
      await expect(sourceCard).toContainText("Torus");
      await ctx.page.getByTestId("surface-mesh-return-source").click();
      await expect(ctx.page.getByTestId("surface-derived-mesh-bridge")).toBeVisible();
      await expect(ctx.page.getByText(/Returned to Torus revision .* mapped selection restored/)).toBeVisible();
      await expect(ctx.page.getByTestId("error-banner")).toHaveCount(0);
    } finally {
      await closeSurfaceApp(ctx);
    }
  });

  test("Test 9 — invalid input failure", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp({
        MATH3D_WORKER_FAILURE_INJECTION: "worker-invalid-expression",
      });
      await openSurfaceGenerator(ctx.page);
      await waitForWorkerReady(ctx.page);

      await setSurfaceExpression(ctx.page, "x***y");
      await clickGenerate(ctx.page);
      await assertGenerateButtonReset(ctx.page);

      await setSimpleSurfaceExpression(ctx.page);
      await expectSurfaceExpressionValue(ctx.page, "x*x + y*y + z*z - 1");
    } finally {
      await closeSurfaceApp(ctx);
    }
  });

  test("Test 10 — compact derived-mesh backend bridge routes to shared Mesh operations", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      await openParametricSurface(ctx.page);
      await ctx.page.getByTestId("surfaces-left-tab-analysis").click();
      const provenance = ctx.page.getByTestId("surface-derived-mesh-provenance");
      await expect(provenance).toContainText("native-tessellation");
      await expect(provenance).toContainText("Watertight:");
      await expect(provenance).toContainText("boundary edges:");
      await expect(ctx.page.getByTestId("surface-derived-mesh-backend-status")).toContainText("Advanced parameters");
      const remesh = ctx.page.getByTestId("surface-derived-mesh-remesh");
      await expect(remesh).toBeEnabled({ timeout: 15_000 });
      await remesh.click();
      await expect(ctx.page.getByTestId("mesh-workspace-left-tab-operations")).toHaveAttribute("aria-pressed", "true");
      await expect(ctx.page.getByTestId("mesh-workspace-operation-registry-row-cgal-remesh")).toBeVisible();
      await expect(ctx.page.getByTestId("error-banner")).toHaveCount(0);
    } finally {
      await closeSurfaceApp(ctx);
    }
  });

  test("Test 11 — saved Surface results and derived provenance survive reload", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      await openParametricSurface(ctx.page);
      await ctx.page.getByTestId("surfaces-left-tab-analysis").click();
      await ctx.page.getByTestId("surface-computation-curvature-field").click();
      await ctx.page.getByTestId("surface-curvature-compute-button").click();
      const result = ctx.page.getByTestId("surface-curvature-result");
      await expect(result).toBeVisible();
      await result.getByRole("button", { name: "Save", exact: true }).click();
      await ctx.page.getByTestId("surface-derived-mesh-bake").click();
      const before = await ctx.page.evaluate(() => localStorage.getItem("math3d.surfaceAnalysis.workspace.v1"));
      expect(before).not.toBeNull();
      await ctx.page.reload();
      await ctx.page.waitForLoadState("domcontentloaded");
      await expect(ctx.page.getByRole("heading", { name: /^math3d$/i, level: 1 })).toBeVisible();
      const restored = await ctx.page.evaluate(() => {
        const raw = localStorage.getItem("math3d.surfaceAnalysis.workspace.v1");
        if (!raw) return null;
        const document = JSON.parse(raw);
        return {
          savedCurvature: document.savedResults?.some((entry: { kind?: string; visible?: boolean }) => entry.kind === "curvature-field" && entry.visible === true),
          frozenMesh: document.derivedMeshes?.some((entry: { identity?: { state?: string; source?: { surfaceRevision?: number } } }) => entry.identity?.state === "frozen-snapshot" && Number(entry.identity?.source?.surfaceRevision) > 0),
        };
      });
      expect(restored).toEqual({ savedCurvature: true, frozenMesh: true });
    } finally {
      await closeSurfaceApp(ctx);
    }
  });

  test("saved Surface references recover safely after reload and forget only metadata", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      await ctx.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1700, 1050));
      await openParametricSurface(ctx.page);
      await ctx.page.getByTestId("surfaces-left-tab-analysis").click();
      await ctx.page.getByTestId("surface-computation-curvature-field").click();
      await ctx.page.getByTestId("surface-curvature-compute-button").click();
      const result = ctx.page.getByTestId("surface-curvature-result");
      await expect(result).toBeVisible();
      await result.getByRole("button", { name: "Save", exact: true }).click();
      const list = ctx.page.getByTestId("surface-saved-results");
      await list.locator("summary").click();
      const row = list.getByTestId("surface-saved-result");
      await expect(row).toHaveAttribute("data-status", "current");
      await ctx.page.getByTestId("surface-computation-chart-diagnostics").click();
      await row.getByRole("button", { name: "Inspect saved result", exact: true }).click();
      await expect(ctx.page.getByTestId("surface-computation-curvature-field")).toHaveAttribute("aria-pressed", "true");
      await expect(result).toBeVisible();
      const saved = await ctx.page.evaluate(() => JSON.parse(localStorage.getItem("math3d.surfaceAnalysis.workspace.v1")!).savedResults[0]);
      expect(saved.resultReceipt.resultVersion).toBeGreaterThan(0);

      await ctx.page.reload();
      await ctx.page.waitForLoadState("domcontentloaded");
      // Select the source without clearing the saved workspace/profile.
      await selectSurfaceFamily(ctx.page, "parametric");
      await ctx.page.getByRole("button", { name: "Torus", exact: true }).first().click();
      const showTabs = ctx.page.getByRole("button", { name: /^Show Scene\/Object tabs$/i }).first();
      if (await showTabs.isVisible()) await showTabs.click();
      await ctx.page.getByTestId("surfaces-left-tab-analysis").click();
      await list.locator("summary").click();
      await test.info().attach("surface-recovery-generations", { contentType: "application/json",
        body: JSON.stringify({ saved, definitions: await ctx.page.evaluate(() =>
          JSON.parse(localStorage.getItem("math3d.surfaceAnalysis.workspace.v1")!).definitions) }, null, 2) });
      await expect(row).toHaveAttribute("data-status", "reference-only");
      await expect(row.getByRole("button", { name: "Inspect saved result", exact: true })).toBeDisabled();
      await row.getByRole("button", { name: "Recompute current", exact: true }).click();
      await expect(result).toBeVisible();
      // Recompute must not silently replace the earlier saved receipt.
      await expect(row).toHaveAttribute("data-status", "reference-only");
      const savedAfterCompute = await ctx.page.evaluate(() => JSON.parse(localStorage.getItem("math3d.surfaceAnalysis.workspace.v1")!).savedResults[0]);
      expect(savedAfterCompute).toEqual(saved);
      await result.getByRole("button", { name: "Save", exact: true }).click();
      await expect(row).toHaveAttribute("data-status", "current");
      const definitions = await ctx.page.evaluate(() => JSON.parse(localStorage.getItem("math3d.surfaceAnalysis.workspace.v1")!).definitions);
      await row.scrollIntoViewIfNeeded();
      await ctx.page.screenshot({ path: test.info().outputPath("saved-result-recovery.png") });
      await row.getByRole("button", { name: "Forget reference", exact: true }).click();
      await expect(row).toHaveCount(0);
      await expect(result).toBeVisible();
      await expect.poll(() => ctx!.page.evaluate(() => {
        const workspace = JSON.parse(localStorage.getItem("math3d.surfaceAnalysis.workspace.v1")!);
        return { savedResults: workspace.savedResults, definitions: workspace.definitions };
      })).toEqual({ savedResults: [], definitions });
      await expect(ctx.page.getByTestId("error-banner")).toHaveCount(0);
    } finally {
      await closeSurfaceApp(ctx);
    }
  });

  test("Test 12 — Surface Analysis layer presets build reusable result stacks", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      await openParametricSurface(ctx.page);
      await ctx.page.getByTestId("surfaces-left-tab-analysis").click();
      const presets = ctx.page.getByTestId("surface-analysis-presets");
      await expect(presets).toBeVisible();
      await expect(presets.getByRole("button")).toHaveCount(6);

      const curvatureAtlas = ctx.page.getByTestId("surface-analysis-preset-curvature-atlas");
      await curvatureAtlas.click();
      await expect(ctx.page.getByTestId("surface-analysis-preset-status")).toContainText("Curvature atlas applied", { timeout: 10_000 });
      await expect(ctx.page.getByLabel("Curvature scalar field")).toHaveValue("K");
      await expect(ctx.page.getByLabel("Curvature range")).toHaveValue("symmetric");

      const localFrame = ctx.page.getByTestId("surface-analysis-preset-local-frame");
      await localFrame.click();
      await expect(ctx.page.getByTestId("surface-analysis-preset-status")).toContainText("Local frame applied");
      await expect(ctx.page.getByTestId("surface-local-probe-result")).toBeVisible();

      const principalFlow = ctx.page.getByTestId("surface-analysis-preset-principal-flow");
      await principalFlow.click();
      await expect(principalFlow).toHaveAttribute("aria-pressed", "true");
      await expect(ctx.page.getByTestId("surface-analysis-preset-status")).toContainText("Principal flow applied", { timeout: 10_000 });
      await expect(ctx.page.getByTestId("surface-computation-surface-curves")).toHaveAttribute("aria-pressed", "true");
      await expect(ctx.page.getByTestId("surface-result-layers")).toContainText("5 layers");
      await expect(ctx.page.getByTestId("surface-result-layer-principal-k1")).toBeVisible();
      await expect(ctx.page.getByTestId("surface-result-layer-principal-k2")).toBeVisible();

      const featureMap = ctx.page.getByTestId("surface-analysis-preset-feature-map");
      await featureMap.click();
      await expect(ctx.page.getByTestId("surface-analysis-preset-status")).toContainText("Feature map applied");
      await expect(ctx.page.getByTestId("surface-result-layers")).toContainText("6 layers");
      await expect(ctx.page.getByTestId("surface-result-layer-ridge")).toBeVisible();
      await expect(ctx.page.getByTestId("surface-result-layer-valley")).toBeVisible();

      const chartSeams = ctx.page.getByTestId("surface-analysis-preset-chart-seams");
      await chartSeams.click();
      await expect(chartSeams).toHaveAttribute("aria-pressed", "true");
      await expect(ctx.page.getByTestId("surface-analysis-preset-status")).toContainText("Chart + seams applied");
      await expect(ctx.page.getByTestId("surface-computation-chart-diagnostics")).toHaveAttribute("aria-pressed", "true");
      await expect(ctx.page.getByTestId("surface-chart-result")).toBeVisible();

      const identity = ctx.page.getByTestId("surface-analysis-contract-identity");
      const sourceBefore = await identity.innerText();
      const gaussianChart = presets.getByRole("button", { name: /^Gaussian chart/ });
      await gaussianChart.click();
      await expect(ctx.page.getByTestId("surface-analysis-preset-status")).toContainText("Gaussian chart applied", { timeout: 15_000 });
      await expect(gaussianChart).toHaveAttribute("aria-pressed", "true");
      await expect(chartSeams).toHaveAttribute("aria-pressed", "false");
      await expect(ctx.page.getByTestId("surface-computation-chart-diagnostics")).toHaveAttribute("aria-pressed", "true");
      const chart = ctx.page.getByTestId("surface-chart-compute").getByTestId("surface-parameter-chart");
      await expect(chart.getByLabel("Chart field")).toHaveValue("K");
      await ctx.page.getByTestId("surface-computation-curvature-field").click();
      const curvature = ctx.page.getByTestId("surface-curvature-display-controls");
      await expect(curvature.getByLabel("Curvature scalar field")).toHaveValue("K");
      await expect(curvature.getByLabel("Curvature range")).toHaveValue("symmetric");
      await expect(identity).toHaveText(sourceBefore);
      await expect(ctx.page.getByTestId("error-banner")).toHaveCount(0);

      await selectSurfaceFamily(ctx.page, "implicit");
      await ctx.page.getByRole("button", { name: /^Edit custom f\(x,y,z\)$/i }).first().click();
      const showTabs = ctx.page.getByRole("button", { name: /^Show Scene\/Object tabs$/i }).first();
      if (await showTabs.isVisible()) await showTabs.click();
      await ctx.page.getByTestId("surfaces-left-tab-analysis").click();
      await expect(identity).not.toHaveText(sourceBefore);
      await expect(gaussianChart).toBeDisabled();
      await expect(gaussianChart).toHaveAttribute("aria-pressed", "false");
      await expect(gaussianChart).toContainText("needs a current parameter or graph chart");
    } finally {
      await closeSurfaceApp(ctx);
    }
  });
});


test("MK-D08–D10 interactive native Atlas geometry study verifies maps, topology and qualification", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    const page = ctx.page;
    await ctx.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1700, 1050));
    await openParametricSurface(page);
    await page.getByTestId("surfaces-left-tab-analysis").click();
    const atlas = page.getByTestId("native-surface-atlas");
    await expect(atlas).toBeVisible();
    if (await atlas.getAttribute("open") === null) await atlas.locator("summary").click();
    await atlas.getByLabel("Reference surface").selectOption("torus");
    await atlas.getByRole("button", { name: "Open editable Surface" }).click();
    const study = page.getByTestId("native-geometry-study");
    await expect(study).toBeVisible();
    if (await study.getAttribute("open") === null) await study.locator("summary").click();
    await expect(study).toContainText("Torus (Surface Atlas)");
    await study.getByLabel("Start u (%)", { exact: true }).fill("40");
    await study.getByLabel("Velocity v (%/time)", { exact: true }).fill("3");
    await study.getByRole("button", { name: "Run 9 → 17 → 33 study" }).click();
    const report = study.getByRole("region", { name: "Native geometry scientific report" });
    await expect(report).toBeVisible();
    await expect(report.getByRole("table", { name: "Common qualified interior UV curvature errors" })).toContainText("33²");
    await report.getByLabel("Grid", { exact: true }).selectOption("9");
    await report.getByLabel("Projection", { exact: true }).selectOption("xy");
    const projected = report.getByRole("img", { name: "Triangular mesh with geodesic trajectory and native principal-curvature lines" });
    await expect.poll(() => projected.locator("line").count()).toBeGreaterThan(0);
    await expect(projected.locator("polyline")).toHaveCount(1);
    await report.getByLabel("Principal directions", { exact: true }).uncheck();
    await expect(projected.locator("line")).toHaveCount(0);
    await report.getByLabel("Geodesic trajectory", { exact: true }).uncheck();
    await expect(projected.locator("polyline")).toHaveCount(0);
    await report.getByLabel("Principal directions", { exact: true }).check();
    await report.getByLabel("Geodesic trajectory", { exact: true }).check();
    const evidence = report.getByRole("region", { name: "Native geometry field and topology evidence" });
    await expect(evidence).toHaveCount(1);
    await expect(evidence).toContainText("81/81 values");
    await evidence.getByLabel("Field", { exact: true }).selectOption("errorK");
    await expect(evidence).toContainText("49/81 values");
    await evidence.getByLabel("u sample", { exact: true }).fill("0");
    await evidence.getByLabel("v sample", { exact: true }).fill("0");
    await expect(evidence.getByRole("status")).toContainText("Unavailable");
    await evidence.getByRole("img", { name: /Signed UV curvature field/ }).locator("rect").nth(40).click();
    await expect(evidence.getByLabel("u sample", { exact: true })).toHaveValue("4");
    await expect(evidence.getByLabel("v sample", { exact: true })).toHaveValue("4");
    await evidence.getByRole("button", { name: "Analyze topology" }).click();
    await expect(evidence).toContainText("χ=1");
    await evidence.getByLabel("Analysis chart").selectOption("atlas-periodic");
    await expect(evidence.getByRole("table", { name: "Intrinsic topology and Gauss–Bonnet evidence" })).toHaveCount(0);
    await evidence.getByRole("button", { name: "Analyze topology" }).click();
    await expect(evidence).toContainText("χ=0");
    await expect(evidence).toContainText("genus 1");
    const qualification = report.getByRole("region", { name: "Scientific qualification of native geometry" });
    await expect(qualification).toHaveCount(1);
    await qualification.getByRole("button", { name: "Run scientific qualification" }).click();
    await expect(qualification.getByRole("status")).toContainText(/^qualified ·/);
    await expect(qualification.getByRole("table", { name: "Scientific qualification checks" })).toContainText("smooth-gauss-bonnet");
    const target = test.info().outputPath("native-geometry-qualification.json");
    await ctx.app.evaluate(({ session }, path) => session.defaultSession.once("will-download", (_event, item) => item.setSavePath(path)), target);
    await qualification.getByRole("button", { name: "Export qualification JSON" }).click();
    await expect.poll(() => { try { return JSON.parse(readFileSync(target, "utf8")).report.status; } catch { return ""; } }).toBe("qualified");
    await study.getByLabel("Start u (%)", { exact: true }).fill("45");
    await expect(report).toHaveCount(0);
    await expect(page.getByTestId("error-banner")).toHaveCount(0);
  } finally { await closeSurfaceApp(ctx); }
});
