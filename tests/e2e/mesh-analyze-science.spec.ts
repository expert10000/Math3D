import { expect, test, type Locator, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { clickGeometryControl } from "../helpers/geometryControl";
import {
  closeSurfaceApp,
  launchSurfaceApp,
  resetSurfaceAppState,
  type LaunchedSurfaceApp,
} from "./helpers/surfaceAppHarness";
import { clickSurfaceViewerCanvas } from "./helpers/viewerPicking";

const sectionLabels = ["Surfaces", "Mesh", "Volume", "Curves", "Topology", "Geometry"] as const;

async function firstVisible(locator: Locator): Promise<Locator> {
  const count = await locator.count();
  for (let i = 0; i < count; i += 1) {
    const candidate = locator.nth(i);
    if (await candidate.isVisible().catch(() => false)) return candidate;
  }
  throw new Error("No visible locator match found.");
}

async function findSectionButton(page: Page, label: (typeof sectionLabels)[number]): Promise<Locator> {
  const buttons = page.getByRole("button", { name: label, exact: true });
  const count = await buttons.count();
  for (let i = 0; i < count; i += 1) {
    const button = buttons.nth(i);
    if (!(await button.isVisible().catch(() => false))) continue;
    if ((await button.getAttribute("aria-pressed")) == null) continue;
    return button;
  }
  throw new Error(`Section button not found: ${label}`);
}

async function selectSection(page: Page, label: (typeof sectionLabels)[number]): Promise<void> {
  const button = await findSectionButton(page, label);
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
}

async function openLegacyMeshAnalysisControls(page: Page): Promise<void> {
  const details = page.getByTestId("surface-analysis-legacy-tools");
  if ((await details.getAttribute("open")) === null) await details.locator(":scope > summary").click();
  await expect(details).toHaveAttribute("open", "");
}

async function openGeometryPrimitiveInMeshAnalyze(page: Page, primitive: "sphere" | "box"): Promise<void> {
  await resetSurfaceAppState(page);
  await selectSection(page, "Geometry");
  await expect(page.getByTestId("geometry-primary-navigation")).toBeVisible({ timeout: 15_000 });

  await clickGeometryControl(page, "geometry-workflow-step-create");
  await clickGeometryControl(page, "geometry-workflow-command-create-primitive");
  const gallery = page.getByTestId("geometry-add-object-panel");
  const search = gallery.getByTestId("geometry-gallery-search");
  await search.fill(primitive);
  await expect(gallery.getByTestId(`geometry-gallery-card-${primitive}`)).toBeVisible();
  await search.press("Enter");
  await page.getByTestId("geometry-add-object").filter({ visible: true }).click();
  await expect(page.getByTestId("geometry-inspector-summary")).toHaveAttribute("data-phase", "selected");

  await page.getByTestId("geometry-analyze-in-mesh").click();
  await expect(page.getByTestId("mesh-analysis-context-breadcrumb")).toContainText(new RegExp(primitive, "i"));

  await expect(page.getByText("Mesh Workspace", { exact: true }).first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("mesh-analysis-context-breadcrumb")).toContainText(/Mesh.*Analysis/i);
  await openLegacyMeshAnalysisControls(page);
    await expect(page.getByTestId("mesh-analysis-context-validation")).toBeVisible();
    await expect(page.getByTestId("mesh-analyze-target-ghost-others")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("mesh-analyze-construction-overlays")).not.toBeChecked();
    await page.getByTestId("mesh-analyze-target-focus-target").click();
    await expect(page.getByTestId("mesh-analyze-target-focus-target")).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("mesh-analyze-target-show-scene").click();
    await expect(page.getByTestId("mesh-analyze-target-show-scene")).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("mesh-analyze-target-ghost-others").click();
    await page.getByTestId("mesh-analyze-construction-overlays").check();
    await expect(page.getByTestId("mesh-analyze-construction-overlays")).toBeChecked();
    await page.getByTestId("mesh-analyze-construction-overlays").uncheck();
    await expect(page.getByTestId("mesh-analyze-return-geometry")).toHaveCount(0);
  await expect(page.getByTestId("mesh-open-in-geometry")).toBeVisible();
  await expect(page.getByTestId("mesh-viewport-command-preview")).toHaveCount(0);
  await expect(page.getByText("Show Gauss map (S²)", { exact: true })).toHaveCount(0);
}

async function openGeometrySphereInMeshAnalyze(page: Page): Promise<void> {
  await openGeometryPrimitiveInMeshAnalyze(page, "sphere");
}

async function openMeshPresetInAnalyze(page: Page, presetId: string): Promise<void> {
  await resetSurfaceAppState(page);
  await selectSection(page, "Mesh");
  await firstVisible(page.getByRole("button", { name: "Mesh presets", exact: true })).then((button) => button.click());
  await expect(page.getByTestId("mesh-preset-grid")).toBeVisible({ timeout: 15_000 });
  await page.getByTestId(`mesh-preset-card-${presetId}`).click();
  await firstVisible(page.getByRole("button", { name: "Mesh tools", exact: true })).then((button) => button.click());
  await page.getByTestId("surfaces-left-tab-analysis").click();
  await expect(page.getByTestId("mesh-analysis-context-breadcrumb")).toContainText(/Mesh.*Analysis/i);
  await openLegacyMeshAnalysisControls(page);
  await expect(page.getByTestId("mesh-analysis-context-validation")).toBeVisible();
}

test("Mesh Analyze shows curvature range, independent Probe, and returns to Geometry", async () => {
  test.setTimeout(120_000);
  let ctx: LaunchedSurfaceApp | null = null;
  const diagnosticsFailures: string[] = [];

  try {
    ctx = await launchSurfaceApp({ MATH3D_E2E: "1" });
    const { page } = ctx;
    await page.setViewportSize({ width: 1920, height: 1080 });
    page.on("response", (response) => {
      if (response.url().includes("/api/worker/diagnostics") && response.status() >= 400) {
        diagnosticsFailures.push(`${response.status()} ${response.url()}`);
      }
    });

    await openGeometrySphereInMeshAnalyze(page);

    await expect(page.getByTestId("mesh-analyze-science-overlay")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("mesh-analyze-science-overlay")).toHaveCSS("pointer-events", "none");
    await expect(page.getByTestId("shared-inspector-tab-analysis")).toBeVisible();
    await expect(page.getByTestId("shared-inspector-tab-selection")).toBeVisible();
    await expect(page.getByTestId("shared-inspector-tab-diagnostics")).toBeVisible();
    await expect(page.getByTestId("shared-inspector-tab-history")).toBeVisible();
    await page.getByTestId("mesh-analyze-hud-toggle").click();
    await expect(page.getByTestId("mesh-analyze-science-overlay")).toHaveCount(0);
    await expect(page.getByTestId("mesh-analyze-hud-toggle")).toHaveAttribute("aria-pressed", "false");

    await page.getByTestId("mesh-workspace-left-tab-scene").click();
    await expect(page.getByTestId("mesh-workspace-scene-outliner")).toBeVisible();
    await expect(page.getByTestId("mesh-workspace-left-tab-scene")).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("mesh-workspace-left-tab-analyze").click();
    await expect(page.getByTestId("mesh-analyze-taxonomy")).toBeVisible();
    await expect(page.getByTestId("mesh-analyze-curvature-config")).toBeVisible();
    await expect(page.getByTestId("mesh-analyze-curvature-worker-status")).toContainText(/Worker: (ready|running|publishing)/i);
    await expect(page.getByTestId("mesh-analyze-science-overlay")).toHaveCount(0);
    await page.getByTestId("mesh-analyze-hud-toggle").click();
    await expect(page.getByTestId("mesh-analyze-science-overlay")).toBeVisible();

    await page.getByTestId("mesh-workspace-left-tab-topology").click();
    await page.getByTestId("mesh-context-pick-edge").click();
    await clickSurfaceViewerCanvas(page, 0.52, 0.42);
    await page.getByTestId("shared-inspector-tab-selection").click();
    await expect(page.getByTestId("mesh-active-selection-card-type")).toHaveText("Edge");
    await expect(page.getByTestId("mesh-active-selection-card-id")).toContainText(/Edge \d+-\d+/);
    const ordinarySelectionType = await page.getByTestId("mesh-active-selection-card-type").innerText();
    const ordinarySelectionId = await page.getByTestId("mesh-active-selection-card-id").innerText();
    await page.getByTestId("mesh-workspace-left-tab-analyze").click();
    await page.getByTestId("shared-inspector-tab-analysis").click();
    const analysisProbeToggle = page.getByTestId("mesh-analyze-probe-toggle");
    if ((await analysisProbeToggle.getAttribute("aria-pressed")) === "true") await analysisProbeToggle.click();
    await expect(analysisProbeToggle).toHaveAttribute("aria-pressed", "false");

    await page.getByTestId("mesh-analyze-config-compute-k").click();
    await expect(page.getByTestId("mesh-analysis-result-gaussian")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("mesh-analysis-context-category")).toHaveText("Differential Geometry");
    await expect(page.getByTestId("mesh-analysis-context-result")).toHaveText("Gaussian curvature K");
    const activeResult = page.getByTestId("mesh-analysis-active-result");
    await expect(activeResult).toContainText(/Differential Geometry/i);
    await expect(activeResult).toContainText(/Gaussian curvature K/i);
    await expect(page.getByTestId("mesh-analysis-active-result-state")).toHaveText("Ready");
    await expect(page.getByTestId("mesh-analysis-result-qualification")).toHaveAttribute("data-status", "current");
    await expect(page.getByTestId("mesh-analyze-measurement-qualification")).toHaveAttribute("data-status", "current");
    await expect(page.getByTestId("mesh-analysis-result-qualification")).toContainText("does not independently prove");
    await expect(page.getByTestId("mesh-analysis-result-statistics")).toBeVisible();
    await expect(page.getByTestId("mesh-analysis-result-definition")).toContainText(/Method\s*Angle defect/i);
    await expect(page.getByTestId("mesh-analysis-result-definition")).toContainText(/Domain\s*\d+ vertices/i);
    await expect(page.getByTestId("mesh-analysis-result-definition")).toContainText(/Quantity\s*Gaussian curvature K/i);
    await expect(page.getByTestId("mesh-analysis-result-definition")).toContainText(/Units\s*mesh units\^-2/i);
    const evidencePath = test.info().outputPath("mesh-active-result-evidence.json");
    await ctx.app.evaluate(({ session }, target) =>
      session.defaultSession.once("will-download", (_event, item) => item.setSavePath(target)), evidencePath);
    await page.getByTestId("mesh-analysis-export-evidence").click();
    await expect.poll(() => existsSync(evidencePath)).toBe(true);
    const evidence = JSON.parse(await readFile(evidencePath, "utf8"));
    expect(evidence).toMatchObject({ format: "math3d.mesh-active-result-evidence/v1",
      source: { revision: expect.any(String) }, result: { kind: "curvature", version: expect.any(Number) },
      qualification: { status: "current" }, summary: { unit: "mesh units^-2" } });
    const summaryCsvPath = test.info().outputPath("mesh-active-result-summary.csv");
    await ctx.app.evaluate(({ session }, target) =>
      session.defaultSession.once("will-download", (_event, item) => item.setSavePath(target)), summaryCsvPath);
    await page.getByTestId("mesh-analysis-export-summary-csv").click();
    await expect.poll(() => existsSync(summaryCsvPath)).toBe(true);
    const summaryCsv = await readFile(summaryCsvPath, "utf8");
    expect(summaryCsv).toContain("qualification,Status,current,");
    expect(summaryCsv).toContain("summary,Unit,mesh units^-2,");
    expect(summaryCsv).toContain("statistics,Mean,");
    await page.getByTestId("mesh-analysis-open-history").click();
    await expect(page.getByTestId("mesh-analysis-history-detail")).toHaveAttribute("data-qualification", "current");
    await page.getByTestId("shared-inspector-tab-analysis").click();
    await expect(page.getByTestId("mesh-analysis-result-percentiles")).toContainText(/P05.*P50.*P95/i);
    await expect(page.getByTestId("mesh-analysis-result-provenance")).toContainText(/Backend.*Revision/i);
    await expect(page.getByTestId("mesh-analysis-result-warnings")).toBeVisible();
    await expect(page.getByTestId("mesh-analysis-result-stat-median")).not.toContainText("n/a");
    await expect(page.getByTestId("mesh-analysis-result-stat-sigma")).not.toContainText("n/a");
    await expect(page.getByTestId("mesh-analysis-result-extrema")).toContainText(/Minimum\s*Vertex \d+/i);
    await expect(page.getByTestId("mesh-analysis-result-extrema")).toContainText(/Maximum\s*Vertex \d+/i);
    await expect(page.getByTestId("mesh-analysis-result-histogram")).toBeVisible();
    await expect(page.getByTestId("mesh-analysis-result-metadata")).toContainText(/Backend\s*mesh-analysis-worker/i);
    await expect(page.getByTestId("mesh-analysis-result-metadata")).toContainText(/Time\s*(?:< 1 ms|[\d.]+ ms)/i);
    await expect(page.getByTestId("mesh-analysis-result-metadata")).toContainText(/Cached\s*(?:Yes|No)/i);
    await page.getByTestId("mesh-analysis-feature-mean-curvature").click();
    await expect(page.getByTestId("mesh-analysis-context-result")).toHaveText("Mean curvature H");
    await expect(page.getByTestId("mesh-analysis-result-definition")).toContainText(/Units\s*mesh units\^-1/i);
    await expect(activeResult).toBeInViewport();
    await page.getByTestId("mesh-analysis-feature-gaussian-curvature").click();
    await expect(page.getByTestId("mesh-analysis-context-result")).toHaveText("Gaussian curvature K");
    await expect(activeResult).toBeInViewport();
    await page.screenshot({ path: test.info().outputPath("mesh-analyze-expanded-curvature-wide.png") });
    const toolbar = page.getByTestId("mesh-analysis-context-toolbar");
    await expect(toolbar).toContainText(/Field/i);
    await expect(toolbar).toContainText(/Palette/i);
    await expect(toolbar).toContainText(/Range/i);
    await expect(toolbar).toContainText(/Layers/i);
    await expect(toolbar.getByText("Pick:", { exact: true })).toHaveCount(0);
    await page.getByTestId("mesh-analysis-nav-mesh-quality").click();
    await expect(page.getByTestId("mesh-analyze-quality-config")).toBeVisible();
    await expect(page.getByTestId("mesh-analysis-context-category")).toHaveText("Mesh Quality");
    await expect(page.getByTestId("mesh-analysis-context-result")).toHaveText("Aspect ratio");
    for (const metric of [
      { id: "aspectRatio", label: "Aspect ratio", method: /VTK\/Verdict.*greatest edge/i },
      { id: "triangleArea", label: "Triangle area", method: /VTK\/Verdict.*cross-product/i },
      { id: "edgeRatio", label: "Edge ratio", method: /VTK\/Verdict.*longest edge/i },
      { id: "minimumAngleDeg", label: "Minimum angle", method: /VTK\/Verdict.*smallest interior angle/i },
      { id: "maximumAngleDeg", label: "Maximum angle", method: /VTK\/Verdict.*largest interior angle/i },
      { id: "radiusRatio", label: "Radius ratio", method: /VTK\/Verdict.*circumradius/i },
      { id: "scaledJacobian", label: "Scaled Jacobian", method: /VTK\/Verdict.*normalized corner Jacobian/i },
      { id: "edgeLength", label: "Edge length", method: /Euclidean mesh edge/i },
      { id: "vertexValence", label: "Vertex valence", method: /Incident edge count/i },
      { id: "dihedralAngleDeg", label: "Dihedral angle", method: /adjacent face normals/i },
    ]) {
      await page.getByTestId(`mesh-analyze-quality-metric-${metric.id}`).click();
      await expect(page.getByTestId(`mesh-analyze-quality-metric-${metric.id}`)).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByTestId("mesh-analysis-context-result")).toHaveText(metric.label);
      await expect(activeResult).toContainText(metric.label);
      await expect(page.getByTestId("mesh-analysis-result-metadata")).toContainText(metric.method);
      await expect(page.getByTestId("mesh-analysis-result-histogram")).toBeVisible();
    }
    await page.getByTestId("mesh-analyze-quality-metric-minimumAngleDeg").click();
    await expect(page.getByTestId("mesh-analyze-quality-domain")).toContainText(/face values.*VTK\/Verdict-compatible/i);
    await expect(page.getByTestId("mesh-analyze-quality-legend")).toContainText(/Minimum angle/i);
    await expect(page.getByTestId("mesh-analysis-quality-field-minimumAngleDeg")).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("mesh-analyze-quality-select-worst-1").click();
    await expect(page.getByTestId("mesh-analyze-quality-selection-count")).toContainText(/\d+ faces selected/i);
    await expect(page.getByTestId("shared-inspector-tab-selection")).toHaveAttribute("aria-selected", "true");
    await page.getByTestId("shared-inspector-tab-analysis").click();
    if ((await analysisProbeToggle.getAttribute("aria-pressed")) !== "true") await analysisProbeToggle.click();
    await clickSurfaceViewerCanvas(page, 0.58, 0.42);
    await expect(page.getByTestId("mesh-analyze-quality-probe")).toContainText(/Face \d+:/i);
    await page.getByTestId("shared-inspector-tab-analysis").click();

    await page.getByTestId("mesh-analysis-nav-vector-calculus").click();
    const calculusConfig = page.getByTestId("mesh-analyze-field-calculus-config");
    await expect(calculusConfig).toBeVisible();
    await expect(page.getByTestId("mesh-analyze-calculus-conventions")).toContainText(/Cotangent.*barycentric.*curl/i);
    await page.getByTestId("mesh-analyze-calculus-scalar-source").selectOption("x");
    await page.getByTestId("mesh-analyze-calculus-gradient").click();
    await expect(page.getByTestId("mesh-analyze-calculus-status")).toContainText(/canonical face gradient/i);
    await page.getByTestId("mesh-analyze-calculus-laplacian").click();
    await expect(page.getByTestId("mesh-analyze-calculus-status")).toContainText(/cotangent M/i);
    await page.getByTestId("mesh-analyze-calculus-laplacian").click();
    await expect(page.getByTestId("mesh-analyze-calculus-status")).toContainText(/Loaded cached laplacian\(x\)/i);
    await expect(page.getByTestId("mesh-analysis-context-category")).toHaveText("Vector Calculus");
    await expect(page.getByTestId("mesh-analysis-result-definition")).toContainText(/Cotangent Laplace-Beltrami/i);
    await expect(page.getByTestId("mesh-analysis-result-metadata")).toContainText(/lumped barycentric mass/i);
    await page.getByTestId("mesh-analyze-calculus-vector-source").selectOption("custom-vector");
    await page.getByTestId("mesh-analyze-calculus-custom-vector").fill("-y; x; 0");
    await page.getByTestId("mesh-analyze-calculus-curl").click();
    await expect(page.getByTestId("mesh-analyze-calculus-status")).toContainText(/curl_n = div_S\(X × n\)/i);
    await expect(page.getByTestId("mesh-analysis-result-metadata")).toContainText(/curl_n\(X\) = div_S\(X cross n\)/i);

    await page.getByTestId("mesh-analysis-nav-surface-features").click();
    await expect(page.getByTestId("mesh-analyze-surface-feature-config")).toBeVisible();
    await expect(page.getByTestId("mesh-analyze-surface-feature-summary")).toContainText(/uncertain.*feature edges/i);
    await page.getByTestId("mesh-analyze-surface-feature-class").selectOption("elliptic");
    await expect(page.getByTestId("mesh-analysis-context-category")).toHaveText("Surface Features");
    await expect(page.getByTestId("mesh-analysis-context-result")).toContainText(/elliptic/i);
    await expect(page.getByTestId("mesh-analysis-active-result-state")).toHaveText("Ready");
    await expect(page.getByTestId("mesh-analysis-result-metadata")).toContainText(/normals.*curvature.*principal directions/i);
    await page.getByTestId("mesh-analyze-surface-feature-overlay").click();
    await expect(page.getByTestId("mesh-analyze-surface-feature-overlay")).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("mesh-analyze-surface-feature-select").click();
    await expect(page.getByTestId("shared-inspector-tab-selection")).toHaveAttribute("aria-selected", "true");
    await page.getByTestId("shared-inspector-tab-analysis").click();

    await page.getByTestId("mesh-analysis-nav-ridges-valleys").click();
    await expect(page.getByTestId("mesh-analyze-ridge-valley-config")).toBeVisible();
    await expect(page.getByTestId("mesh-analyze-ridge-valley-status")).toContainText(/Ready/i, { timeout: 30_000 });
    await expect(page.getByTestId("mesh-analyze-ridge-family")).toHaveValue("k1");
    await expect(page.getByTestId("mesh-analyze-valley-family")).toHaveValue("k2");
    await expect(page.getByTestId("mesh-analyze-ridge-valley-summary")).toContainText(/ridge.*valley.*uncertain suppressed/i);
    await expect(page.getByTestId("mesh-analysis-active-result-state")).toHaveText("Ready");
    await expect(page.getByTestId("mesh-analysis-result-metadata")).toContainText(/normals.*curvature.*principal-directions/i);
    await page.getByTestId("mesh-analyze-show-ridges").click();
    await expect(page.getByTestId("mesh-analyze-show-ridges")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("mesh-analysis-active-result-state")).toHaveText("Ready");
    await page.getByTestId("mesh-analyze-show-ridges").click();
    await expect(page.getByTestId("mesh-analysis-active-result-state")).toHaveText("Ready");

    const breadcrumb = page.getByTestId("mesh-analysis-context-breadcrumb");
    const resultStatistics = page.getByTestId("mesh-analysis-result-statistics");
    const viewer = page.getByTestId("surface-primary-viewer");
    const hud = page.getByTestId("mesh-analyze-science-overlay");
    const rightPanel = page.getByTestId("surface-right-panel");
    await expect(breadcrumb).toHaveCSS("flex-wrap", "wrap");
    expect(await breadcrumb.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
    expect(await resultStatistics.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
    const viewerBox = await viewer.boundingBox();
    const hudBox = await hud.boundingBox();
    const rightPanelBox = await rightPanel.boundingBox();
    expect(viewerBox).not.toBeNull();
    expect(hudBox).not.toBeNull();
    expect(rightPanelBox).not.toBeNull();
    expect(hudBox!.x).toBeGreaterThanOrEqual(viewerBox!.x);
    expect(hudBox!.y).toBeGreaterThanOrEqual(viewerBox!.y);
    expect(hudBox!.x + hudBox!.width).toBeLessThanOrEqual(viewerBox!.x + viewerBox!.width);
    expect(hudBox!.x + hudBox!.width).toBeLessThanOrEqual(rightPanelBox!.x);
    await page.screenshot({ path: test.info().outputPath("mesh-analyze-result-wide.png") });

    const splitter = page.getByTestId("surface-right-splitter");
    const splitterBox = await splitter.boundingBox();
    expect(splitterBox).not.toBeNull();
    await page.mouse.move(splitterBox!.x + splitterBox!.width / 2, splitterBox!.y + splitterBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(splitterBox!.x + 220, splitterBox!.y + splitterBox!.height / 2, { steps: 5 });
    await page.mouse.up();
    await expect.poll(async () => (await rightPanel.boundingBox())?.width ?? Number.POSITIVE_INFINITY).toBeLessThanOrEqual(270);
    expect((await rightPanel.boundingBox())!.width).toBeLessThan(rightPanelBox!.width - 40);
    expect(await resultStatistics.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
    await page.screenshot({ path: test.info().outputPath("mesh-analyze-result-narrow-inspector.png") });

    await page.getByTestId("mesh-analysis-nav-differential-geometry").click();
    await expect(page.getByTestId("mesh-analyze-curvature-config")).toBeVisible();
    await expect(page.getByTestId("mesh-analyze-range-source")).toContainText(/whole mesh/i);
    await expect(page.getByTestId("mesh-analyze-curvature-min")).not.toContainText("n/a");
    await expect(page.getByTestId("mesh-analyze-curvature-max")).not.toContainText("n/a");
    await expect(page.getByTestId("mesh-analysis-result-stat-mean")).not.toContainText("n/a");
    await expect(page.getByTestId("mesh-analysis-result-stat-sigma")).not.toContainText("n/a");
    await expect(page.getByTestId("mesh-analysis-result-metadata")).toContainText(/Sphere reference/i);
    expect(await activeResult.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
    await activeResult.scrollIntoViewIfNeeded();
    await page.screenshot({ path: test.info().outputPath("mesh-analyze-expanded-curvature-narrow.png") });
    await page.getByTestId("mesh-analyze-invert-palette").click();
    await expect(page.getByTestId("mesh-analyze-invert-palette")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("mesh-analyze-palette-direction")).toContainText(/high -> low/i);
    await expect(page.getByTestId("mesh-analyze-auto-range")).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("mesh-analyze-clamp-toggle").check();
    await expect(page.getByTestId("mesh-analyze-auto-range")).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByTestId("mesh-analyze-manual-clamp-hint")).toContainText(/Manual clamp active/i);
    await page.getByTestId("mesh-analyze-clamp-min").fill("0.5");
    await page.getByTestId("mesh-analyze-clamp-max").fill("1.5");
    await expect(page.getByTestId("mesh-analyze-range-source")).toContainText(/clamped/i);
    await page.getByTestId("mesh-analyze-reset-range").click();
    await expect(page.getByTestId("mesh-analyze-range-source")).not.toContainText(/clamped/i);
    await page.getByTestId("mesh-analyze-range-preset-percentile").click();
    await expect(page.getByTestId("mesh-analyze-range-source")).toContainText(/clamped/i);
    await page.getByTestId("mesh-analyze-range-preset-symmetric").click();
    await expect(page.getByTestId("mesh-analyze-clamp-toggle")).toBeChecked();
    await page.getByTestId("mesh-analyze-range-preset-full").click();
    await expect(page.getByTestId("mesh-analyze-range-source")).not.toContainText(/clamped/i);
    await page.getByTestId("shared-inspector-tab-diagnostics").click();
    await expect(page.getByTestId("mesh-analyze-health-badge")).toContainText(/State check:\s*Unverified/i);
    await expect(page.getByTestId("mesh-analyze-health-badge")).not.toContainText(/suspected intersections/i);
    await expect(page.getByTestId("mesh-solid-qualification")).toContainText(/full self-intersection check required/i);
    await expect(page.getByTestId("mesh-inspector-canonical-health")).toContainText(/Canonical mesh state.*Backend.*Status/is);
    await expect(page.getByTestId("mesh-analyze-clean-counts")).toContainText("Surface checks");
    await expect(page.getByTestId("mesh-analyze-diagnostics-boundary-count")).toBeVisible();
    await expect(page.getByTestId("mesh-analyze-diagnostics-boundary-count")).toContainText(/Boundary:\s*0 clean/i);
    await page.getByTestId("mesh-analyze-open-diagnostics").click();
    await page.getByTestId("mesh-analyze-diagnostics-boundary-count").click();
    await expect(page.getByText(/No boundary edges: mesh is closed/i).first()).toBeVisible();
    await expect(page.getByTestId("mesh-analyze-diagnostic-overlay-label")).toContainText(/No boundary edges: mesh is closed/i);
    await expect(page.getByTestId("mesh-analyze-diagnostics-coincident-count")).toBeVisible();
    await expect(page.getByTestId("mesh-analyze-diagnostics-coincident-count")).toContainText(/Coincident:\s*0 clean/i);
    await page.getByTestId("mesh-analyze-diagnostics-coincident-count").click();
    await expect(page.getByText(/No coincident vertices found/i).first()).toBeVisible();
    await expect(page.getByTestId("mesh-analyze-diagnostic-overlay-label")).toContainText(/No coincident vertices found/i);

    const probe = page.getByTestId("mesh-analyze-probe-toggle");
    if ((await probe.getAttribute("aria-pressed")) !== "true") await probe.click();
    await expect(probe).toHaveAttribute("aria-pressed", "true");
    await clickSurfaceViewerCanvas(page, 0.58, 0.42);
    await expect(page.getByTestId("mesh-analyze-probe-K")).not.toContainText("n/a", { timeout: 15_000 });
    await expect(page.getByTestId("mesh-analyze-probe-H")).not.toContainText("n/a");
    await expect(page.getByTestId("mesh-analyze-probe-k1")).not.toContainText("n/a");
    await expect(page.getByTestId("mesh-analyze-probe-k2")).not.toContainText("n/a");
    await expect(page.getByTestId("mesh-analyze-probe-label")).toContainText(/Probe: vertex \d+ at/i);
    await expect(page.getByTestId("shared-inspector-tab-selection")).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("mesh-selection-local-K")).not.toContainText("n/a");
    await expect(page.getByTestId("mesh-selection-local-H")).not.toContainText("n/a");
    await expect(page.getByTestId("mesh-selection-local-k1")).not.toContainText("n/a");
    await expect(page.getByTestId("mesh-selection-local-k2")).not.toContainText("n/a");
    await expect(page.getByTestId("mesh-selection-local-shape-index")).not.toContainText("n/a");
    await expect(page.getByTestId("mesh-selection-local-curvedness")).not.toContainText("n/a");
    await expect(page.getByTestId("mesh-selection-local-normal")).toContainText(/\([^)]*,[^)]*,[^)]*\)/);
    await expect(page.getByTestId("mesh-selection-local-direction-d1")).toContainText(/\([^)]*,[^)]*,[^)]*\)/);
    await expect(page.getByTestId("mesh-selection-local-direction-d2")).toContainText(/\([^)]*,[^)]*,[^)]*\)/);
    await expect(page.getByTestId("mesh-selection-scientific-fields")).toContainText(/Scientific entity values.*Scalar fields.*Vector fields.*Feature membership/is);
    await expect(page.getByTestId("mesh-active-selection-card-type")).toHaveText(ordinarySelectionType);
    await expect(page.getByTestId("mesh-active-selection-card-id")).toHaveText(ordinarySelectionId);
    await expect(page.getByTestId("mesh-analyze-probe-history")).toHaveCount(0);
    await expect(page.getByTestId("mesh-analyze-science-overlay")).toHaveCSS("overflow-y", "auto");
    const inspectorProbeHistory = page.getByTestId("mesh-inspector-probe-history");
    await expect(inspectorProbeHistory).toBeVisible();
    await expect(inspectorProbeHistory).toContainText(/v\d+/);
    await inspectorProbeHistory.getByRole("button", { name: /v\d+/ }).first().click();
    await expect(page.getByTestId("mesh-analyze-probe-label")).toContainText(/Probe: vertex \d+ at/i);
    await inspectorProbeHistory.getByRole("button", { name: "Clear", exact: true }).click();
    await expect(inspectorProbeHistory).toContainText(/No recorded probes/i);

    await page.getByTestId("shared-inspector-tab-history").click();
    await expect(page.getByTestId("mesh-analysis-computation-history")).toContainText(/Analysis computations/i);
    await expect(page.getByTestId("mesh-analysis-history-detail")).toContainText(/Status.*Backend.*Duration.*Timestamp.*Revision.*Parameters/is);

    await page.getByTestId("mesh-open-in-geometry").click();
    await expect(page.getByTestId("geometry-primary-navigation")).toBeVisible({ timeout: 15_000 });
    await expect(await findSectionButton(page, "Geometry")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("app-status-bar")).toContainText(/Viewport/i);
    await expect(page.getByTestId("geometry-object-action-status")).toContainText(/Returned to Geometry:/i);
    await expect(page.getByTestId("geometry-inspector-summary")).toHaveAttribute("data-phase", "selected");
    await expect(page.getByTestId("geometry-inspector-summary").locator("strong")).toContainText(/Sphere/i);
    expect(diagnosticsFailures).toEqual([]);
  } finally {
    await closeSurfaceApp(ctx);
  }
});

test("Mesh Analyze populates curvature range for torus knot preset", async () => {
  test.setTimeout(120_000);
  let ctx: LaunchedSurfaceApp | null = null;

  try {
    ctx = await launchSurfaceApp({ MATH3D_E2E: "1" });
    const { page } = ctx;
    await page.setViewportSize({ width: 1920, height: 1080 });

    await openMeshPresetInAnalyze(page, "mesh_knot");
    const toolbar = page.getByTestId("mesh-analysis-context-toolbar");
    const gaussianButton = toolbar.getByRole("button", { name: "K", exact: true });
    await expect(gaussianButton).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("mesh-analyze-view-clean")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("mesh-analyze-view-directions")).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByTestId("mesh-analyze-view-gauss")).toHaveAttribute("aria-pressed", "false");
    await expect(toolbar.getByRole("button", { name: "Gauss", exact: true })).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByTestId("mesh-analyze-toggle-chart-grid")).toHaveAttribute("aria-pressed", "false");

    await expect(page.getByTestId("mesh-analyze-science-overlay")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("mesh-analyze-range-source")).toContainText(/whole mesh/i);
    await expect(page.getByTestId("mesh-analyze-curvature-min")).not.toContainText("n/a");
    await expect(page.getByTestId("mesh-analyze-curvature-max")).not.toContainText("n/a");
    await expect(page.getByTestId("mesh-analysis-result-stat-mean")).not.toContainText("n/a");
    await expect(page.getByTestId("mesh-analysis-result-stat-sigma")).not.toContainText("n/a");
    await page.getByTestId("shared-inspector-tab-diagnostics").click();
    await expect(page.getByTestId("mesh-analyze-clean-counts")).toContainText(/Boundary:\s*0/i);
    await expect(page.getByTestId("mesh-analyze-clean-counts")).toContainText(/Coincident:\s*0/i);
    await expect(page.getByTestId("mesh-analyze-reset")).toContainText(/Reset/i);
    await page.getByTestId("mesh-analyze-view-gauss").click();
    await expect(page.getByTestId("mesh-analyze-view-gauss")).toHaveAttribute("aria-pressed", "true");
    await expect(toolbar.getByRole("button", { name: "Gauss", exact: true })).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("mesh-analyze-view-directions").click();
    await page.getByTestId("mesh-analyze-toggle-chart-grid").click();
    await expect(page.getByTestId("mesh-analyze-overlay-crowd-hint")).toContainText(/Many overlays active/i);
    await page.getByTestId("mesh-analyze-view-clean").click();
    await expect(page.getByTestId("mesh-analyze-view-clean")).toHaveAttribute("aria-pressed", "true");
    await expect(toolbar.getByRole("button", { name: "Gauss", exact: true })).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByTestId("mesh-analyze-view-directions")).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByTestId("mesh-analyze-toggle-chart-grid")).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByTestId("mesh-analyze-overlay-crowd-hint")).toHaveCount(0);
    await page.getByTestId("mesh-analysis-result-solid").click();
    await expect(page.getByTestId("mesh-analyze-result-summary")).toContainText(/Overview/i);
    await expect(page.getByTestId("mesh-analysis-context-result")).toHaveText("Overview");
    await expect(page.getByTestId("mesh-analysis-context-category")).toHaveCount(0);
    await expect(toolbar.getByRole("button", { name: "Gauss", exact: true })).toBeDisabled();
    await gaussianButton.click();
    await expect(gaussianButton).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("mesh-analyze-curvature-min")).not.toContainText("n/a");
    await page.getByTestId("mesh-analyze-reset").click();
    await expect(page.getByTestId("mesh-analyze-view-clean")).toHaveAttribute("aria-pressed", "true");
    await expect(gaussianButton).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("mesh-analyze-curvature-min")).not.toContainText("n/a");
  } finally {
    await closeSurfaceApp(ctx);
  }
});

test("Mesh Analyze diagnostics highlight boundary and coincident issues in the viewport", async () => {
  test.setTimeout(120_000);
  let ctx: LaunchedSurfaceApp | null = null;

  try {
    ctx = await launchSurfaceApp({ MATH3D_E2E: "1" });
    const { page } = ctx;
    await page.setViewportSize({ width: 1920, height: 1080 });

    await openGeometryPrimitiveInMeshAnalyze(page, "box");
    await page.getByTestId("shared-inspector-tab-diagnostics").click();

    const boundaryCount = page.getByTestId("mesh-analyze-diagnostics-boundary-count");
    await expect(boundaryCount).toBeVisible({ timeout: 15_000 });
    await expect(boundaryCount).not.toContainText(/Boundary:\s*0 clean/i);
    await boundaryCount.click();
    await expect(page.getByTestId("mesh-analyze-diagnostic-focus-strip")).toContainText(
      /Diagnostics focus:\s*\d+ boundary edge/i
    );
    await expect(page.getByTestId("mesh-analyze-diagnostic-keep-visible")).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("mesh-analyze-diagnostic-keep-visible").click();
    await expect(page.getByTestId("mesh-analyze-diagnostic-keep-visible")).toHaveAttribute("aria-pressed", "false");

    const coincidentCount = page.getByTestId("mesh-analyze-diagnostics-coincident-count");
    await expect(coincidentCount).toBeVisible();
    await expect(coincidentCount).not.toContainText(/Coincident:\s*0 clean/i);
    await coincidentCount.click();
    await expect(page.getByTestId("mesh-analyze-diagnostic-focus-strip")).toContainText(
      /Diagnostics focus:\s*\d+ coincident vert/i
    );
    await expect(page.getByTestId("mesh-analyze-diagnostic-keep-visible")).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("mesh-analyze-diagnostic-clear").click();
    await expect(page.getByTestId("mesh-analyze-diagnostic-focus-strip")).toHaveCount(0);
  } finally {
    await closeSurfaceApp(ctx);
  }
});
