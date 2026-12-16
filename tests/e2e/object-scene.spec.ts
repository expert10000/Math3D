import { chooseGeometryOrientation, setGeometryViewportQuality } from "./helpers/geometryViewportControls";
import { clickGeometryControl, geometryControl } from "../helpers/geometryControl";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import type { ElectronApplication } from "playwright";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { launchRepoElectron } from "./helpers/electronLauncher";

const repoRoot = path.resolve(__dirname, "..", "..");
const COMPUTE_ENGINE_FIRST_LAUNCH_KEY = "math3d.computeEngines.firstLaunchSeen";

type GeometryStats = {
  objectCount: number;
  visibleCount: number;
};

const parseGeometryStats = (raw: string): GeometryStats => {
  const match =
    raw.match(/(\d+)\s+objects\s+(?:\||\u00b7)\s+(\d+)\s+visible/i) ??
    raw.match(/(\d+)\s+objects\s+\|\s+(\d+)\s+visible/i) ??
    raw.match(/(\d+)\s+objects\s+\((\d+)\s+visible\)/i);
  if (!match) {
    throw new Error(`Unable to parse geometry stats from: "${raw}"`);
  }
  return {
    objectCount: Number(match[1]),
    visibleCount: Number(match[2]),
  };
};

const readGeometryStats = async (page: Page): Promise<GeometryStats> => {
  const text = await page.getByTestId("geometry-scene-stats").innerText();
  return parseGeometryStats(text);
};

const launchApp = async (env: Record<string, string | undefined>): Promise<{ app: ElectronApplication; page: Page }> => {
  const launchEnv: Record<string, string | undefined> = {
    ...process.env,
    ...env,
    ELECTRON_ENABLE_LOGGING: "1",
  };
  delete launchEnv.ELECTRON_RUN_AS_NODE;

  const app = await launchRepoElectron({
    args: ["."],
    cwd: repoRoot,
    env: launchEnv,
  });
  const timeout = launchEnv.VITE_DEV_SERVER_URL ? 120_000 : 30_000;
  try {
    const page = await app.firstWindow({ timeout });
    await page.waitForLoadState("domcontentloaded", { timeout });
    await expect(page.getByRole("heading", { name: /^math3d$/i, level: 1 })).toBeVisible({ timeout });
    return { app, page };
  } catch (error) {
    await app.close();
    throw error;
  }
};

const resetStorage = async (page: Page) => {
  await page.evaluate((firstLaunchKey) => {
    localStorage.clear();
    localStorage.setItem(firstLaunchKey, "1");
  }, COMPUTE_ENGINE_FIRST_LAUNCH_KEY);
  await page.reload();
  await expect(page.getByRole("heading", { name: /^math3d$/i, level: 1 })).toBeVisible();
};

const clickFirstVisibleButton = async (page: Page, name: string | RegExp) => {
  const buttons = page.getByRole("button", typeof name === "string" ? { name, exact: true } : { name });
  const count = await buttons.count();
  for (let i = 0; i < count; i++) {
    const button = buttons.nth(i);
    if (!(await button.isVisible())) continue;
    await button.click();
    return;
  }
  throw new Error(`Visible button not found: ${String(name)}`);
};

const openProceduralGeometry = async (page: Page) => {
  await clickFirstVisibleButton(page, "Geometry");
  await expect(page.getByTestId("geometry-primary-navigation")).toBeVisible();
  const procedural = page.getByTestId("geometry-mode-procedural");
  if (await procedural.getAttribute("aria-pressed") !== "true") {
    if (!(await procedural.isVisible())) await page.getByTestId("geometry-mode-workflow-expand").click();
    await procedural.click();
  }
  await expect(page.getByTestId("geometry-scene-stats")).toBeVisible();
};

const openGeometrySceneTree = async (page: Page) => {
  await clickGeometryControl(page, "geometry-professional-tool-navigate");
  await expect(page.getByTestId("unified-object-tree")).toBeVisible();
};

const openWorkbookPanel = async (page: Page) => {
  await clickFirstVisibleButton(page, "Surfaces");
  await clickFirstVisibleButton(page, "Workbook");
};

const installSaveCapture = async (page: Page) => {
  await page.evaluate(() => {
    const win = window as unknown as {
      __math3dE2E?: { installed?: boolean; lastSavedText?: string | null };
    };
    if (win.__math3dE2E?.installed) return;
    const originalCreateObjectURL = URL.createObjectURL.bind(URL);
    win.__math3dE2E = { installed: true, lastSavedText: null };
    URL.createObjectURL = (obj: Blob | MediaSource): string => {
      if (obj instanceof Blob) {
        void obj.text().then((text) => {
          if (win.__math3dE2E) win.__math3dE2E.lastSavedText = text;
        });
      }
      return originalCreateObjectURL(obj);
    };
  });
};

const saveWorkspace = async (page: Page, testInfo: TestInfo): Promise<string> => {
  await openWorkbookPanel(page);
  await installSaveCapture(page);
  await page.evaluate(() => {
    const win = window as unknown as { __math3dE2E?: { lastSavedText?: string | null } };
    if (win.__math3dE2E) win.__math3dE2E.lastSavedText = null;
  });
  await page.getByRole("button", { name: "Save", exact: true }).first().click();
  await expect.poll(async () => {
    return page.evaluate(() => {
      const win = window as unknown as { __math3dE2E?: { lastSavedText?: string | null } };
      return win.__math3dE2E?.lastSavedText?.length ?? 0;
    });
  }).toBeGreaterThan(0);
  const payload = await page.evaluate(() => {
    const win = window as unknown as { __math3dE2E?: { lastSavedText?: string | null } };
    return win.__math3dE2E?.lastSavedText ?? "";
  });
  const outPath = testInfo.outputPath("saved-workspace.math3d");
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, payload, "utf8");
  return outPath;
};

const openWorkspace = async (page: Page, filePath: string) => {
  await openWorkbookPanel(page);
  const chooserPromise = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open...", exact: true }).first().click();
  const chooser = await chooserPromise;
  await chooser.setFiles(filePath);
};

test("Geometry professional shell keeps current workspaces and tools reachable", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-geometry-shell-"));
  const env = { APPDATA: profileDir, LOCALAPPDATA: profileDir };

  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp(env);
    app = launched.app;
    const page = launched.page;
    await resetStorage(page);
    await openProceduralGeometry(page);

    await expect(page.getByTestId("geometry-professional-shell")).toBeVisible();
    await page.getByTestId("geometry-toolbar-actions").click();
    for (const id of ["gallery", "new", "demo", "compare", "more"]) {
      await expect(page.getByTestId(`geometry-professional-action-${id}`)).toBeVisible();
    }
    await page.getByTestId("geometry-toolbar-tools").click();
    for (const id of ["construct", "modify", "analyze", "navigate"]) {
      await expect(page.getByTestId(`geometry-professional-tool-${id}`)).toBeVisible();
    }

    await page.getByTestId("geometry-professional-tool-modify").click();
    await expect(page.getByTestId("geometry-selection-driven-modify")).toBeVisible();
    await expect(page.getByTestId("geometry-modify-group-body")).toBeVisible();
    await expect(page.getByTestId("geometry-modify-group-curve")).toHaveCount(0);
    await expect(page.getByTestId("geometry-modify-command-body-boolean")).toHaveAttribute("data-status", "warning");
    await expect(page.getByTestId("geometry-modify-command-body-shell")).toHaveAttribute("data-status", "unavailable");
    await expect(page.getByTestId("geometry-modify-command-body-shell")).toContainText("exact editing kernel");

    await clickGeometryControl(page, "geometry-professional-action-gallery");
    await expect(page.getByTestId("geometry-gallery-search")).toBeVisible();
    await expect(page.getByTestId("geometry-professional-expanded-object-gallery")).toBeVisible();
    await expect(page.getByTestId("geometry-professional-expanded-scene-gallery")).toBeVisible();

    await clickGeometryControl(page, "geometry-professional-tool-navigate");
    const sceneTree = page.getByTestId("unified-object-tree");
    const semanticNavigator = page.getByTestId("geometry-semantic-navigator");
    await expect(sceneTree).toBeVisible();
    await expect(semanticNavigator).toBeVisible();
    await expect(semanticNavigator).not.toHaveAttribute("open", "");
    expect(await semanticNavigator.evaluate((element) => element.getBoundingClientRect().top))
      .toBeGreaterThan(await sceneTree.evaluate((element) => element.getBoundingClientRect().top));
    await semanticNavigator.locator("summary").click();
    await expect(page.getByTestId("geometry-semantic-selection-readout")).toContainText("revision");
    await page.getByTestId("geometry-right-panel-tab-dependencies").click();
    await page.getByTestId("geometry-inspector-lineage-details").locator("summary").click();
    await expect(page.getByTestId("geometry-lineage-inspector")).toBeVisible();
    await expect(page.getByTestId("geometry-canonical-metadata")).toContainText("geometry-object-metadata-v1");
    await expect(page.getByTestId("geometry-canonical-metadata")).toContainText("parametric-procedural");
    await expect(page.getByTestId("geometry-canonical-metadata")).toContainText("scene-unit");
    for (const id of ["open-parent", "open-source", "show-dependencies", "show-dependents", "recompute", "freeze", "detach"]) {
      await expect(page.getByTestId(`geometry-lineage-action-${id}`)).toBeVisible();
    }
    await expect(page.getByTestId("geometry-lineage-action-show-dependents")).toBeEnabled();
    await page.getByTestId("geometry-lineage-action-show-dependents").click();
    await expect(page.getByTestId("geometry-semantic-filter-trimBoundaries")).toBeVisible();
    await page.getByTestId("geometry-semantic-filter-solids").click();
    await expect(page.getByTestId("geometry-semantic-selection-readout")).toContainText("No semantic entity selected");
    await page.getByTestId("geometry-semantic-filter-solids").click();
    await expect(page.getByTestId("geometry-semantic-selection-readout")).toContainText("revision");
    await page.getByTestId("geometry-semantic-filter-hidden").click();
    await expect(page.getByTestId("geometry-semantic-filter-hidden")).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("geometry-semantic-selector-same-surface-type").click();
    await expect(page.getByTestId("geometry-semantic-status")).toContainText("selected");
    await page.getByTestId("geometry-semantic-command-frame").click();
    await expect(page.getByTestId("geometry-semantic-status")).toContainText("Framed");
    await clickGeometryControl(page, "geometry-professional-tool-analyze");
    await page.getByRole("button", { name: "volume / area / centroid / bounds", exact: true }).click();
    await expect(page.getByTestId("geometry-analysis-result-semantic-source")).toContainText("geometry-semantic-v1");
    await expect(page.getByTestId("geometry-analysis-result-lifecycle")).toContainText("ready");
    await expect(page.getByTestId("geometry-analysis-result-request")).toContainText("scalar / point / table / warning");
    await expect(page.getByTestId("geometry-analysis-result-provenance")).toContainText("Geometry analytical core");
    await expect(page.getByTestId("geometry-analysis-result-fingerprint")).toHaveAttribute("title", /sourceRevision/);
    await expect(page.getByTestId("geometry-analysis-result-computation-history")).toContainText("1 run");
    await expect(page.getByTestId("geometry-analysis-result-history")).toHaveValue(/geometry:/);
    await expect(page.getByTestId("geometry-analysis-result-definition")).toContainText("Quantity");
    await expect(page.getByTestId("geometry-exact-curve-analysis-controls")).toBeVisible();
    await page.getByTestId("geometry-exact-curve-preset").selectOption("circle");
    await page.getByTestId("geometry-run-exact-curve-analysis").click();
    await expect(page.getByTestId("geometry-exact-curve-result")).toContainText("Curvature κ");
    await expect(page.getByTestId("geometry-exact-curve-frame")).toContainText("r‴(t)");
    await expect(page.getByTestId("geometry-exact-curve-diagnostics")).toContainText("first exact, second exact, third exact");
    await expect(page.getByTestId("geometry-exact-curve-visualization")).toContainText("Osculating circle: ready");
    await expect(page.getByTestId("geometry-exact-curve-plot")).toBeVisible();
    await expect(page.getByTestId("geometry-analysis-result-provenance")).toContainText("Geometry exact curve core");
    await expect(page.getByTestId("geometry-analysis-result-warnings")).toContainText("None");
    await expect(page.getByTestId("geometry-exact-curve-open-curves")).toBeVisible();
    await expect(page.getByTestId("geometry-exact-surface-analysis-controls")).toBeVisible();
    await page.getByTestId("geometry-exact-surface-preset").selectOption("sphere");
    await page.getByTestId("geometry-run-exact-surface-analysis").click();
    await expect(page.getByTestId("geometry-exact-surface-result")).toContainText("Gaussian K");
    await expect(page.getByTestId("geometry-exact-surface-forms")).toContainText("Shape operator");
    await expect(page.getByTestId("geometry-exact-surface-visualization")).toContainText("Normal sections: 2/2");
    await expect(page.getByTestId("geometry-exact-surface-heatmap")).toBeVisible();
    await expect(page.getByTestId("geometry-exact-surface-conventions")).toContainText("k1>=k2");
    await expect(page.getByTestId("geometry-exact-surface-conventions")).toContainText("compatible yes");
    await expect(page.getByTestId("geometry-analysis-result-provenance")).toContainText("Geometry exact surface core");
    await expect(page.getByTestId("geometry-analysis-result-warnings")).toContainText("degenerate");
    await expect(page.getByTestId("geometry-exact-surface-open-surfaces")).toBeVisible();
    await expect(page.getByTestId("geometry-intrinsic-analysis-controls")).toBeVisible();
    await page.getByTestId("geometry-run-intrinsic-analysis").click();
    await expect(page.getByTestId("geometry-intrinsic-analysis-result")).toContainText("Arc length");
    await expect(page.getByTestId("geometry-intrinsic-metric")).toContainText("Christoffel");
    await expect(page.getByTestId("geometry-intrinsic-geodesics")).toContainText("analytic");
    await expect(page.getByTestId("geometry-intrinsic-overlays")).toContainText("metric ellipse");
    await expect(page.getByTestId("geometry-intrinsic-endpoints")).toContainText("picked-surface-point");
    await expect(page.getByTestId("geometry-characteristic-analysis-controls")).toBeVisible();
    await page.getByTestId("geometry-run-characteristic-analysis").click();
    await expect(page.getByTestId("geometry-characteristic-analysis-result")).toContainText("parabolic");
    await expect(page.getByTestId("geometry-characteristic-layers")).toContainText("display");
    await expect(page.getByTestId("geometry-characteristic-singularities")).toContainText("pole");
    await expect(page.getByTestId("geometry-characteristic-intersections")).toContainText("transverse");
    await expect(page.getByTestId("geometry-promote-characteristic-layer")).toBeVisible();
    await expect(page.getByTestId("geometry-validity-analysis-controls")).toBeVisible();
    await page.getByTestId("geometry-run-validity-analysis").click();
    await expect(page.getByTestId("geometry-native-topology")).toContainText("triangle-independent yes");
    await expect(page.getByTestId("geometry-validity-issues")).toContainText("pole");
    await expect(page.getByTestId("geometry-mesh-health-separation")).toContainText("exact B-rep validity: no");
    await expect(page.getByTestId("geometry-measure-group")).toBeVisible();
    await page.getByTestId("geometry-run-canonical-measurements").click();
    await expect(page.getByTestId("geometry-canonical-measurement-result")).toContainText("measurements");
    await expect(page.getByTestId("geometry-measurement-table")).toContainText("exact-analytic");
    await expect(page.getByTestId("geometry-measurement-sections")).toContainText("iso-u");
    await expect(page.getByTestId("geometry-measurement-provenance")).toContainText("source");
    await expect(page.getByTestId("geometry-sampled-field-controls")).toBeVisible();
    await page.getByTestId("geometry-run-sampled-field").click();
    await expect(page.getByTestId("geometry-sampled-field-progress")).toContainText("complete", { timeout: 15000 });
    await expect(page.getByTestId("geometry-sampled-field-result")).toContainText("full");
    await expect(page.getByTestId("geometry-sampled-field-result")).toContainText("samples");
    await expect(page.getByTestId("geometry-sampled-field-overlays")).toContainText("scalar-heatmap");
    await expect(page.getByTestId("geometry-analytic-discrete-comparison-controls")).toBeVisible();
    await page.getByTestId("geometry-run-analytic-discrete-comparison").click();
    await expect(page.getByTestId("geometry-analytic-discrete-comparison-result")).toContainText("values remain distinct");
    await expect(page.getByTestId("geometry-comparison-statistics")).toContainText("RMS");
    await expect(page.getByTestId("geometry-comparison-summary-table")).toContainText("analytic:");
    await expect(page.getByTestId("geometry-comparison-heatmap")).toBeVisible();
    await expect(page.getByTestId("geometry-comparison-overlays")).toContainText("worst markers");
    await expect(page.getByTestId("geometry-comparison-provenance")).toContainText("abs tol");
    await expect(page.getByTestId("geometry-comparison-unavailable")).toContainText("curvature");
    await page.getByTestId("geometry-professional-tool-construct").click();
    await expect(page.getByTestId("geometry-construct-panel-tab-create")).toBeVisible();
    await expect(page.getByTestId("geometry-construct-taxonomy")).toBeVisible();
    await page.getByTestId("geometry-construct-tool-reference-lines").click();
    await expect(page.getByTestId("geometry-construct-existing-tools")).toContainText("Existing Lines tools");
    await expect(page.getByTestId("geometry-construct-category-lines")).toHaveAttribute("open", "");
    await page.getByTestId("geometry-construct-family-surfaces").locator("summary").click();
    await page.getByTestId("geometry-construct-tool-surface-bezier").click();
    await expect(page.getByTestId("geometry-construct-draft")).toContainText("Preview active · not in history");
    await page.getByTestId("geometry-construct-param-size").fill("2.2");
    await expect(page.getByTestId("geometry-construct-commit")).toBeEnabled();
    await page.getByTestId("geometry-construct-commit").click();
    await expect(page.getByText(/Committed Bézier/)).toBeVisible();

    await clickGeometryControl(page, "geometry-open-script-workspace");
    await expect(page.getByTestId("geometry-script-workspace")).toBeVisible();
    await page.getByRole("button", { name: "Sidebar", exact: true }).click();
    await expect(page.getByText("Procedural scripting", { exact: true })).toBeVisible();
    await page.getByTestId("geometry-scene-to-script").click();
    await expect(page.getByTestId("geometry-procedural-script-editor")).toHaveValue(/constructionKind=surface-bezier/);
    await expect(page.getByTestId("geometry-procedural-script-editor")).toHaveValue(/authoringSource=professional-construct/);
    await page.getByTestId("geometry-scene-script-roundtrip").click();
    await expect(page.getByText(/Scene -> script -> render matched/)).toBeVisible();

    await clickGeometryControl(page, "geometry-professional-action-new");
    await page.getByTestId("geometry-professional-expanded-new-scratch").click();
    await expect(page.getByTestId("geometry-mode-scratch")).toHaveAttribute("aria-pressed", "true");
    await clickGeometryControl(page, "geometry-workspace-tab-scene");
    await page.getByText("Scene & workbook actions", { exact: true }).click();
    await expect(page.getByTestId("geometry-publish-construction-scene")).toBeEnabled();
    await page.getByTestId("geometry-publish-construction-scene").click();
    await expect(page.getByTestId("geometry-mode-procedural")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("unified-object-tree")).toContainText("Scratch construction");
    const newWorkbookEntry = page.getByTestId("geometry-professional-expanded-new-workbook");
    if (!(await newWorkbookEntry.isVisible())) await clickGeometryControl(page, "geometry-professional-action-new");
    await newWorkbookEntry.click();
    await expect(page.getByTestId("geometry-mode-workbook")).toHaveAttribute("aria-pressed", "true");

    await clickGeometryControl(page, "geometry-professional-action-demo");
    await expect(page.getByTestId("geometry-mode-demo")).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("geometry-mode-workflow-expand").click();
    await clickGeometryControl(page, "geometry-mode-procedural");
    await expect(page.getByTestId("geometry-mode-procedural")).toHaveAttribute("aria-pressed", "true");
  } finally {
    if (app) await app.close();
    rmSync(profileDir, { recursive: true, force: true });
  }
});

test("Geometry Inspector edits the selected object's material color", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-inspector-color-"));
  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp({ APPDATA: profileDir, LOCALAPPDATA: profileDir });
    app = launched.app;
    const { page } = launched;
    await page.setViewportSize({ width: 1680, height: 1000 });
    await resetStorage(page);
    await openProceduralGeometry(page);

    const summary = page.getByTestId("geometry-inspector-summary");
    const inspector = page.getByTestId("geometry-right-panel");
    const appearance = inspector.getByRole("tab", { name: "Appearance", exact: true });
    const properties = inspector.getByRole("tab", { name: "Properties", exact: true });
    const color = inspector.getByLabel("Material color", { exact: true });
    await expect(summary).toContainText("Box");
    await appearance.click();
    await expect(color).toBeInViewport();
    await color.fill("#21a364");

    await properties.click();
    await page.getByTestId("geometry-right-open-object").click();
    const detailsColor = page.getByTestId("geometry-left-panel").locator('input[type="color"]');
    await expect(detailsColor).toHaveValue("#21a364");
    await expect(summary).toHaveAttribute("data-phase", "selected");
    await page.getByTestId("geometry-object-param-width").focus();
    await expect(summary.getByTestId("geometry-inspector-interaction")).toHaveText("Editing Box parameters");
    await appearance.click();
    await expect(summary).toHaveAttribute("data-phase", "selected");

    await clickGeometryControl(page, "geometry-professional-action-gallery");
    await page.getByTestId("geometry-gallery-card-cone").dblclick();
    await expect(summary).toContainText("Cone");
    await appearance.click();
    await expect(color).not.toHaveValue("#21a364");

    await openGeometrySceneTree(page);
    const boxRow = page.getByTestId("unified-object-tree").getByRole("button", { name: "Box", exact: true });
    await boxRow.click();
    await expect(color).toHaveValue("#21a364");
    await boxRow.click();
    await expect(color).toHaveCount(0);
  } finally {
    if (app) await app.close();
    rmSync(profileDir, { recursive: true, force: true });
  }
});

test("Geometry Inspector edits and explains a sphere with source-aware actions", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-sphere-inspector-"));
  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp({ APPDATA: profileDir, LOCALAPPDATA: profileDir });
    app = launched.app;
    const { page } = launched;
    await page.setViewportSize({ width: 1680, height: 1000 });
    await resetStorage(page);
    await openProceduralGeometry(page);
    await page.getByTestId("geometry-primary-create").click();
    await page.getByTestId("geometry-gallery-card-sphere").dblclick();
    const inspector = page.getByTestId("geometry-right-panel");
    const tab = (name: string) => inspector.getByRole("tab", { name, exact: true });
    const action = (name: string) => inspector.getByRole("button", { name, exact: true });
    await expect(tab("Properties")).toHaveAttribute("aria-selected", "true");
    await expect(inspector.getByTestId("geometry-inspector-summary")).toContainText("Analytic solid · Parametric · Valid");
    await expect(inspector.getByTestId("geometry-properties-mesh")).toContainText("610");
    const faces = inspector.getByTestId("geometry-properties-mesh").locator("dl > div")
      .filter({ hasText: "Faces" }).locator("dd");
    await expect.poll(async () => (await faces.innerText()).replace(/\D/g, "")).toBe("1216");
    const radius = inspector.getByRole("spinbutton", { name: "Radius", exact: true });
    await radius.fill("2");
    await radius.press("Enter");
    await expect(inspector.getByTestId("geometry-properties-selected-object").locator("dl > div")
      .filter({ hasText: "Diameter" }).locator("dd")).toHaveText("4");

    await tab("Transform").click();
    const x = inspector.getByRole("spinbutton", { name: "World position X", exact: true });
    await x.fill("3");
    await x.press("Enter");
    await tab("Mathematics").click();
    await expect(inspector.getByTestId("geometry-inspector-equation")).toHaveText("(x − 3)² + y² + z² = 4");
    const area = inspector.getByRole("row").filter({ hasText: "Surface area" });
    await expect(area).toContainText("16π");
    await expect(area).toContainText(/50[.,]265482/);

    await action("Analyze curvature").click();
    await expect(tab("Analysis")).toHaveAttribute("aria-selected", "true");
    await expect(inspector.getByTestId("geometry-inspector-invariants").getByRole("row").filter({ hasText: "Gaussian curvature" }))
      .toContainText("1/(2)²");
    await expect(inspector.getByText("Intersection with drawing plane", { exact: true })).toBeVisible();
    await action("Show normals").click();
    await expect(action("Show normals")).toHaveAttribute("aria-pressed", "true");
    await action("Send to Kernel").click();
    await expect(page.getByTestId("geometry-kernel-inspector-input")).toContainText("(x - 3)^2 + y^2 + z^2 - 4");
    await action("Add to Workbook").click();
    await expect(page.getByTestId("geometry-bottom-content-workbook").getByRole("button", { name: /Explain/ })).toBeVisible();

    await tab("History").click();
    await expect(inspector.getByText("Updated procedural parameter")).toBeVisible();
    await tab("Mathematics").click();
    await action("Create tangent plane").click();
    await expect(inspector.getByTestId("geometry-inspector-summary")).toContainText("Tangent plane to Sphere");
    await expect(inspector.getByTestId("geometry-inspector-object-definition")).toContainText("TangentPlane(Sphere, (3, 0, 2))");
    await tab("Dependencies").click();
    await inspector.getByRole("button", { name: "Sphere", exact: true }).click();
    await expect(inspector.getByTestId("geometry-inspector-summary")).toContainText("Sphere");
    await tab("Mathematics").click();
    await action("Open in Surfaces").click();
    await expect(page.getByTestId("workspace-nav-surfaces")).toHaveAttribute("aria-pressed", "true");
  } finally {
    if (app) await app.close();
    rmSync(profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("Geometry sphere display measurements converge as tessellation increases", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-sphere-comparison-"));
  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp({ APPDATA: profileDir, LOCALAPPDATA: profileDir });
    app = launched.app;
    const { page } = launched;
    await page.setViewportSize({ width: 1680, height: 1000 });
    await resetStorage(page);
    await openProceduralGeometry(page);
    await page.getByTestId("geometry-primary-create").click();
    await page.getByTestId("geometry-gallery-card-sphere").dblclick();
    const status = page.getByTestId("app-status-bar");
    await expect(status).toContainText("Source: Analytic sphere");
    await expect(status).toContainText("Display: Triangle mesh");

    const inspector = page.getByTestId("geometry-right-panel");
    const representation = inspector.getByTestId("geometry-properties-mesh");
    const selector = representation.getByLabel("Inspect representation");
    await selector.selectOption("parametric");
    await expect(representation.getByRole("button", { name: "Open parametric surface" })).toBeVisible();
    await selector.selectOption("editable");
    await expect(representation.getByRole("button", { name: "Open current triangles in Mesh" })).toBeVisible();
    await selector.selectOption("comparison");
    const comparison = representation.getByTestId("geometry-sphere-mesh-comparison");
    const row = (name: string) => comparison.getByRole("row").filter({ has: page.getByRole("rowheader", { name, exact: true }) });
    const relativeError = async (name: string) => Number(await row(name).locator("[data-relative-error]").getAttribute("data-relative-error"));
    await expect(row("Gaussian curvature").locator("[data-relative-error]")).toBeVisible();
    const initialAreaError = await relativeError("Surface area");
    const initialVolumeError = await relativeError("Enclosed volume");
    expect(initialAreaError).toBeGreaterThan(0);
    expect(initialVolumeError).toBeGreaterThan(0);
    await expect(row("Euler characteristic")).toContainText("Validated");

    const slider = representation.getByRole("slider", { name: "Tessellation resolution" });
    await slider.press("End");
    await expect(slider).toHaveAttribute("aria-valuetext", "128 longitude and 80 latitude segments");
    await expect.poll(() => relativeError("Surface area")).toBeLessThan(initialAreaError);
    await expect.poll(() => relativeError("Enclosed volume")).toBeLessThan(initialVolumeError);
    await expect(row("Surface area")).toContainText("4π");
    await expect(row("Euler characteristic")).toContainText("Validated");

    await selector.selectOption("display");
    const longitude = representation.locator("dl > div").filter({ hasText: "Longitude segments" }).locator("dd");
    await expect(longitude).toHaveText("128");
    await inspector.getByRole("tab", { name: "Mathematics", exact: true }).click();
    await expect(inspector.getByTestId("geometry-inspector-equation")).toHaveText("x² + y² + z² = 1");
    await inspector.getByRole("tab", { name: "Appearance", exact: true }).click();
    await inspector.getByRole("checkbox", { name: "Visible in scene" }).uncheck();
    await expect(status).toContainText("Source: Analytic sphere");
    await expect(status).not.toContainText("Display: Triangle mesh");
    await expect(status).not.toContainText("vertices");
  } finally {
    if (app) await app.close();
    rmSync(profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("Object/scene behavior: create, toggle visibility, remove, overlay state remains consistent", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-obj-"));
  const env = {
    APPDATA: profileDir,
    LOCALAPPDATA: profileDir,
  };

  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp(env);
    app = launched.app;
    const page = launched.page;

    await resetStorage(page);
    await openProceduralGeometry(page);
    await openGeometrySceneTree(page);

    const initialStats = await readGeometryStats(page);

    await page.getByTestId("geometry-left-panel").getByRole("button", { name: "Add object", exact: true }).click();
    await page.getByTestId("geometry-gallery-card-box").dblclick();
    await expect.poll(async () => (await readGeometryStats(page)).objectCount).toBe(initialStats.objectCount + 1);
    const createdStats = await readGeometryStats(page);
    expect(createdStats.visibleCount).toBe(initialStats.visibleCount + 1);

    await openGeometrySceneTree(page);
    const sceneTree = page.getByTestId("unified-object-tree");
    expect(await page.getByTestId("geometry-left-panel").evaluate((element) => element.scrollTop)).toBe(0);
    const sceneSearch = sceneTree.getByRole("searchbox", { name: "Search scene contents" });
    await sceneSearch.fill("no matching scene object exists");
    await expect(sceneTree).toContainText("No matching scene items.");
    await sceneSearch.fill("");
    const sceneRows = sceneTree.getByTestId("scene-tree-rows");
    await expect(sceneRows).toBeVisible();
    await expect(sceneRows.getByRole("button", { name: /Objects \(/ })).toHaveCount(0);
    await expect(sceneRows.getByRole("button", { name: /Overlays \(/ })).toHaveAttribute("aria-expanded", "false");
    await expect(sceneRows.getByRole("button", { name: /Derived results \(/ })).toHaveAttribute("aria-expanded", "false");
    const listOptions = sceneTree.getByTestId("scene-tree-panel-menu");
    await listOptions.locator("summary").click();
    await listOptions.getByRole("button", { name: "Flat" }).click();
    await expect(sceneRows.getByRole("button", { name: /Overlays \(/ })).toHaveCount(0);
    await listOptions.locator("summary").click();
    await listOptions.getByRole("button", { name: "Grouped" }).click();
    await expect(sceneRows.getByRole("button", { name: /Overlays \(/ })).toHaveAttribute("aria-expanded", "false");
    expect(await sceneRows.evaluate((element) => getComputedStyle(element).overflowY)).toBe("visible");
    expect(await sceneRows.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(1);
    expect(await sceneRows.evaluate((element) => element.scrollTop)).toBe(0);
    const leftPanel = page.getByTestId("geometry-left-panel");
    expect(await leftPanel.evaluate((element) => getComputedStyle(element).overflowY)).toBe("auto");
    const hideButton = sceneTree.getByRole("button", { name: /^Hide$/ }).first();
    await expect(hideButton).toBeVisible();
    await expect(hideButton).toContainText("👁");
    await hideButton.click();
    await expect(sceneTree.getByRole("button", { name: /^Show$/ }).first()).toHaveAttribute("title", "Hidden — click to show");
    await expect.poll(async () => {
      const stats = await readGeometryStats(page);
      return stats.visibleCount;
    }).toBe(createdStats.visibleCount - 1);

    const actionMenu = sceneTree.getByTitle("Actions").first();
    const rowsHeightBeforeMenu = await sceneRows.evaluate((element) => element.getBoundingClientRect().height);
    await actionMenu.click();
    expect(await sceneRows.evaluate((element) => element.getBoundingClientRect().height)).toBe(rowsHeightBeforeMenu);
    await sceneTree.getByRole("button", { name: "Delete", exact: true }).first().click();
    const deletePreview = page.getByTestId("scene-explorer-delete-preview");
    await expect(deletePreview).toBeVisible();
    await deletePreview.getByRole("button", { name: "Delete", exact: true }).click();
    await expect.poll(async () => (await readGeometryStats(page)).objectCount).toBe(initialStats.objectCount);
    const finalStats = await readGeometryStats(page);
    expect(finalStats.objectCount).toBe(initialStats.objectCount);
    expect(finalStats.visibleCount).toBe(initialStats.visibleCount);

    await expect(page.getByTestId("unified-object-tree")).toBeVisible();
    await expect(page.getByTestId("app-status-bar")).toContainText("Viewport (procedural)");
  } finally {
    if (app) {
      await app.close();
    }
    rmSync(profileDir, { recursive: true, force: true });
  }
});

test("Scene Explorer shows live algebra, construction links, and deletion impact", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-scene-explorer-"));
  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp({ APPDATA: profileDir, LOCALAPPDATA: profileDir });
    app = launched.app;
    const page = launched.page;
    await page.setViewportSize({ width: 1700, height: 1000 });
    await resetStorage(page);
    await openProceduralGeometry(page);
    page.setDefaultTimeout(10_000);
    const addPoint = async (name: string) => {
      await page.getByTestId("geometry-primary-create").click();
      await page.getByTestId("geometry-gallery-card-point").dblclick();
      await openGeometrySceneTree(page);
      const tree = page.getByTestId("unified-object-tree");
      const point = tree.locator("[data-scene-node-id]").filter({ has: page.getByRole("button", { name: "Point", exact: true }) });
      const nodeId = await point.getAttribute("data-scene-node-id");
      const row = tree.locator(`[data-scene-node-id="${nodeId}"]`);
      await row.getByTitle("Actions", { exact: true }).click();
      await row.getByRole("button", { name: "Rename", exact: true }).click();
      await row.getByRole("textbox", { name: "Object name" }).fill(name);
      await row.getByRole("button", { name: "Save", exact: true }).click();
    };
    await addPoint("A");
    await addPoint("B");
    const quickControls = await geometryControl(page, "geometry-object-quick-controls");
    await quickControls.getByLabel("Selected object position x").fill("4");
    // Compact selection controls must never spill into adjacent Scene navigation.
    const selectionSummary = page.getByTestId("geometry-selection-options");
    if (await selectionSummary.isVisible()) {
      const strip = page.getByTestId("geometry-viewer-controls-strip");
      const bounds = await strip.boundingBox();
      const selection = await quickControls.boundingBox();
      expect(bounds).not.toBeNull();
      expect(selection).not.toBeNull();
      expect(selection!.x).toBeGreaterThanOrEqual(bounds!.x - 1);
      expect(selection!.x + selection!.width).toBeLessThanOrEqual(bounds!.x + bounds!.width + 1);
    }

    await page.getByTestId("geometry-professional-tool-construct").click();
    const points = page.getByTestId("geometry-construct-category-points");
    if (await points.getAttribute("open") === null) await points.locator("summary").click();
    await points.getByTestId("geometry-point-tool-midpoint").click();
    await points.getByTestId("geometry-point-create-button").click();
    await openGeometrySceneTree(page);

    const explorer = page.getByTestId("geometry-scene-explorer");
    await explorer.getByRole("tab", { name: "Algebra" }).click();
    const algebra = explorer.getByRole("tabpanel", { name: "Algebra" });
    await expect(algebra.getByRole("button", { name: "A", exact: true })).toContainText("(0, 0, 0)");
    await expect(algebra.getByRole("button", { name: "B", exact: true })).toContainText("(4, 0, 0)");
    const midpoint = algebra.getByRole("button", { name: "Midpoint 1", exact: true });
    await expect(midpoint).toContainText(/Midpoint\((?:A, B|B, A)\)/);
    await expect(midpoint).toContainText("(2, 0, 0)");
    await midpoint.click();
    await algebra.getByText("Actions for Midpoint 1", { exact: true }).click();
    await algebra.getByRole("button", { name: "Edit parameters", exact: true }).click();
    const pointA = algebra.getByRole("combobox", { name: "Point A" });
    const pointB = algebra.getByRole("combobox", { name: "Point B" });
    const first = await pointA.inputValue();
    const second = await pointB.inputValue();
    await pointA.selectOption(second);
    await algebra.getByRole("button", { name: "Apply parameters", exact: true }).click();
    await expect(algebra.getByRole("alert")).toContainText("Choose distinct source points.");
    await pointB.selectOption(first);
    await algebra.getByRole("button", { name: "Apply parameters", exact: true }).click();
    await expect(midpoint).toContainText("(2, 0, 0)");
    const inspector = page.getByTestId("geometry-right-panel");
    await inspector.getByRole("tab", { name: "Dependencies", exact: true }).click();
    const firstReference = inspector.getByRole("combobox", { name: "Point A" });
    const secondReference = inspector.getByRole("combobox", { name: "Point B" });
    await expect(firstReference).toHaveValue(second);
    await expect(secondReference).toHaveValue(first);
    await firstReference.selectOption(first);
    await secondReference.selectOption(second);
    await inspector.getByRole("button", { name: "Apply references", exact: true }).click();
    await expect(midpoint).toContainText("(2, 0, 0)");
    await explorer.getByRole("tab", { name: "Dependencies" }).click();
    const dependsOn = explorer.getByRole("region", { name: "Depends on", exact: true });
    await expect(dependsOn.getByRole("button", { name: "A", exact: true })).toBeVisible();
    await dependsOn.getByRole("button", { name: "B", exact: true }).click();
    await expect(explorer.getByRole("region", { name: "Used by", exact: true })).toContainText("Midpoint 1");
    await explorer.getByText("Actions for B", { exact: true }).click();
    await explorer.getByRole("button", { name: "Hide", exact: true }).click();
    await explorer.getByRole("tab", { name: "Algebra" }).click();
    await expect(midpoint).toContainText("(2, 0, 0)");
    await expect(algebra.getByRole("button", { name: "B", exact: true })).toContainText("Hidden");
    await explorer.getByRole("tab", { name: "Dependencies" }).click();
    await explorer.getByText("Actions for B", { exact: true }).click();
    await explorer.getByRole("button", { name: "Delete", exact: true }).click();
    const preview = page.getByTestId("scene-explorer-delete-preview");
    await expect(preview).toContainText("Midpoint 1");
    await preview.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(preview).toHaveCount(0);

    await explorer.getByRole("tab", { name: "Hierarchy" }).click();
    const tree = page.getByTestId("unified-object-tree");
    const row = tree.locator("[data-scene-node-id]").filter({ has: page.getByRole("button", { name: "B", exact: true }) });
    await row.getByTitle("Actions", { exact: true }).click();
    await row.getByRole("button", { name: "Show label", exact: true }).click();
    await row.getByTitle("Actions", { exact: true }).click();
    await expect(row.getByRole("button", { name: "Hide label", exact: true })).toBeVisible();
    await row.getByRole("button", { name: "Lock", exact: true }).click();
    await row.getByTitle("Actions", { exact: true }).click();
    await expect(row.getByRole("button", { name: "Delete", exact: true })).toBeDisabled();
    await row.getByTitle("Actions", { exact: true }).click();
    const aRow = tree.locator("[data-scene-node-id]").filter({ has: page.getByRole("button", { name: "A", exact: true }) });
    await aRow.getByTitle("Actions", { exact: true }).click();
    await aRow.getByRole("button", { name: "Isolate", exact: true }).click();
    await expect.poll(async () => (await readGeometryStats(page)).visibleCount).toBe(1);
    await page.getByRole("button", { name: "End isolation", exact: true }).click();
    await expect.poll(async () => (await readGeometryStats(page)).visibleCount).toBe(2);

    await aRow.getByTitle("Actions", { exact: true }).click();
    await aRow.getByRole("button", { name: "Move to group", exact: true }).click();
    await aRow.getByRole("textbox", { name: "Group name" }).fill("Reference points");
    await aRow.getByRole("button", { name: "Apply group", exact: true }).click();
    const group = tree.locator("summary").filter({ hasText: "Reference points (1)" });
    await group.click();
    await expect(aRow.getByRole("button", { name: "A", exact: true })).toBeVisible();
  } finally {
    if (app) await app.close();
    rmSync(profileDir, { recursive: true, force: true });
  }
});

test("Geometry viewport exposes sphere contact, board dimensions, camera projection, and scene focus", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-viewport-reference-"));
  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp({ APPDATA: profileDir, LOCALAPPDATA: profileDir });
    app = launched.app;
    const page = launched.page;
    await page.setViewportSize({ width: 1700, height: 1000 });
    await resetStorage(page);
    await openProceduralGeometry(page);
    await page.getByTestId("geometry-primary-create").click();
    await page.getByTestId("geometry-gallery-card-sphere").click();
    const placement = page.getByTestId("geometry-placement-toolbar");
    await expect(placement.getByText("Preview", { exact: true })).toBeVisible();
    await expect(placement).toContainText("XY plane");
    await placement.getByRole("button", { name: "Create at origin", exact: true }).click();

    const selection = page.getByTestId("geometry-scene-selection");
    await expect(selection).toContainText("In scene");
    await selection.getByRole("button").click();
    await expect(selection).toContainText("x² + y² + z² = 1");
    await expect(selection).toContainText("Centre (0, 0, 0) · r = 1");

    const toolbar = page.getByTestId("geometry-viewport-tools");
    await toolbar.getByText("References", { exact: true }).click();
    const references = toolbar.getByTestId("geometry-reference-menu");
    await references.getByRole("checkbox", { name: "Checkerboard", exact: true }).check();
    await references.getByRole("spinbutton", { name: "Rows", exact: true }).fill("4");
    await references.getByRole("spinbutton", { name: "Columns", exact: true }).fill("6");
    await references.getByRole("spinbutton", { name: "Cell size", exact: true }).fill("0.5");
    await expect(page.getByTestId("geometry-reference-readout")).toContainText("6 × 4 cells · 3 × 2 units");
    await expect(page.getByTestId("geometry-plane-relation")).toContainText("Plane section");
    const offset = references.getByRole("spinbutton", { name: "Plane offset", exact: true });
    await offset.fill("-1");
    await expect(page.getByTestId("geometry-plane-relation")).toContainText("Tangent to plane at (0, 0, -1)");
    await offset.fill("1");
    await expect(page.getByTestId("geometry-plane-relation")).toContainText("Tangent to plane at (0, 0, 1)");
    await offset.fill("2");
    await expect(page.getByTestId("geometry-plane-relation")).toContainText("1 unit");
    await toolbar.getByText("References", { exact: true }).click();

    await toolbar.getByText("Camera", { exact: true }).click();
    const projection = toolbar.getByLabel("Camera projection");
    await projection.selectOption("orthographic");
    await expect(projection).toHaveValue("orthographic");
    const viewer = page.getByTestId("main-viewer");
    const orientation = viewer.getByTestId("surface-view-orientation");
    const direction = toolbar.getByLabel("Camera direction");
    await direction.selectOption("xy");
    await expect(orientation).toBeVisible();
    await toolbar.getByText("Camera", { exact: true }).click();
    await orientation.getByRole("button", { name: "Open view menu" }).click();
    await orientation.getByRole("menuitem", { name: "Isometric" }).click();
    await expect(orientation).toContainText("Isometric");
    await expect(page.getByTestId("geometry-view-scale")).toContainText("units");

    const viewerBounds = await viewer.boundingBox();
    const orientationBounds = await orientation.boundingBox();
    expect(viewerBounds && orientationBounds && orientationBounds.x > viewerBounds.x + viewerBounds.width / 2).toBe(true);
    expect(viewerBounds && orientationBounds && orientationBounds.y < viewerBounds.y + 35).toBe(true);

    await page.keyboard.press("F11");
    await expect(page.getByTestId("app-shell")).toHaveAttribute("data-geometry-focus", "true");
    await expect(page.getByTestId("geometry-left-panel")).toBeHidden();
    await expect(page.getByRole("heading", { name: /^math3d$/i, level: 1 })).toBeHidden();
    await expect(orientation).toBeVisible();
    await toolbar.getByRole("button", { name: "Exit focus", exact: true }).click();
    await expect(page.getByTestId("geometry-left-panel")).toBeVisible();
  } finally {
    if (app) await app.close();
    rmSync(profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("Geometry Scene Wireframe eye updates the Draft viewport", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-wireframe-"));
  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp({ APPDATA: profileDir, LOCALAPPDATA: profileDir });
    app = launched.app;
    const page = launched.page;
    await page.setViewportSize({ width: 2048, height: 1031 });
    await resetStorage(page);
    await openProceduralGeometry(page);
    await openGeometrySceneTree(page);

    const viewer = page.getByTestId("geometry-viewer-panel");
    await setGeometryViewportQuality(viewer, "Draft");
    await chooseGeometryOrientation(viewer, "xy");
    const references = viewer.getByTestId("geometry-viewport-tools").getByText("References", { exact: true });
    await references.click();
    for (const name of ["XYZ axes", "Adaptive XY grid", "Origin marker", "Axis names", "Centre marker"]) {
      await viewer.getByRole("checkbox", { name, exact: true }).uncheck();
    }
    await references.click();
    await viewer.getByText("Display options", { exact: true }).click();
    const wireframe = viewer.getByRole("checkbox", { name: "Wireframe", exact: true });
    await expect(wireframe).not.toBeChecked();

    const sceneTree = page.getByTestId("unified-object-tree");
    await sceneTree.getByRole("button", { name: /Overlays \(/ }).click();
    const wireframeRow = sceneTree.locator("[data-scene-node-id]").filter({
      has: page.getByRole("button", { name: "Wireframe", exact: true }),
    });
    const show = wireframeRow.getByRole("button", { name: "Show", exact: true });
    const hide = wireframeRow.getByRole("button", { name: "Hide", exact: true });
    const canvas = viewer.getByTestId("surface-viewer-canvas-host").locator("canvas");
    const shadedCoverage = () => canvas.evaluate((element: HTMLCanvasElement) => {
      window.dispatchEvent(new Event("resize"));
      const gl = element.getContext("webgl2") ?? element.getContext("webgl");
      if (!gl) throw new Error("Missing Geometry WebGL context");
      const width = Math.floor(gl.drawingBufferWidth * 0.15);
      const height = Math.floor(gl.drawingBufferHeight * 0.15);
      const pixels = new Uint8Array(width * height * 4);
      gl.readPixels(Math.floor((gl.drawingBufferWidth - width) / 2), Math.floor((gl.drawingBufferHeight - height) / 2),
        width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      let colored = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]];
        if (Math.max(r, g, b) - Math.min(r, g, b) > 25) colored++;
      }
      return colored / (width * height);
    });

    await expect.poll(shadedCoverage).toBeGreaterThan(0.65);
    await show.click();
    await expect(wireframe).toBeChecked();
    await expect(hide).toBeVisible();
    await expect.poll(shadedCoverage).toBeLessThan(0.3);

    await hide.click();
    await expect(wireframe).not.toBeChecked();
    await expect.poll(shadedCoverage).toBeGreaterThan(0.65);

    await wireframe.check();
    await expect(hide).toBeVisible();
  } finally {
    if (app) await app.close();
    rmSync(profileDir, { recursive: true, force: true });
  }
});

test("Geometry gallery stages placement, creates defaults, and filters objects", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-gallery-"));
  const env = {
    APPDATA: profileDir,
    LOCALAPPDATA: profileDir,
  };

  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp(env);
    app = launched.app;
    const page = launched.page;

    await resetStorage(page);
    await openProceduralGeometry(page);
    const baseCount = (await readGeometryStats(page)).objectCount;

    const solidCards = page.getByRole("region", { name: "Elementary solids", exact: true })
      .locator('[data-testid^="geometry-gallery-card-"]');
    const firstBounds = await solidCards.evaluateAll(cards => cards.map(card => card.getBoundingClientRect().top));
    if (firstBounds[0] === firstBounds[1]) {
      await solidCards.first().press("ArrowRight");
      await expect(solidCards.nth(1)).toBeFocused();
    }
    const firstRowCount = await solidCards.evaluateAll((cards) => {
      const firstTop = cards[0].getBoundingClientRect().top;
      return cards.filter((card) => card.getBoundingClientRect().top === firstTop).length;
    });
    expect(firstRowCount).toBeGreaterThanOrEqual(3);
    expect(firstRowCount).toBeLessThanOrEqual(4);
    await solidCards.first().press("ArrowDown");
    await expect(solidCards.nth(firstRowCount)).toBeFocused();

    const sphereCard = page.getByTestId("geometry-gallery-card-sphere");
    await expect(sphereCard).toBeVisible();
    await sphereCard.press("Space");
    await expect(sphereCard).toHaveAttribute("aria-pressed", "true");
    const favoriteSphere = page.getByRole("button", { name: "Favorite Sphere", exact: true });
    await favoriteSphere.press("Enter");
    await expect(favoriteSphere).toHaveAttribute("aria-pressed", "true");
    await expect.poll(async () => (await readGeometryStats(page)).objectCount).toBe(baseCount);

    await page.getByTestId("geometry-placement-toolbar").getByRole("button", { name: "Create at origin" }).click();
    await expect.poll(async () => (await readGeometryStats(page)).objectCount).toBe(baseCount + 1);

    const quickAddTorus = page.getByTestId("geometry-gallery-card-torus");
    await expect(quickAddTorus).toBeVisible();
    await expect(quickAddTorus).toBeEnabled();
    await quickAddTorus.dblclick();
    await expect.poll(async () => (await readGeometryStats(page)).objectCount).toBe(baseCount + 2);

    const search = page.getByTestId("geometry-gallery-search");
    await page.getByRole("button", { name: "Favorites", exact: true }).click();
    await expect(sphereCard).toBeVisible();
    await expect(quickAddTorus).toHaveCount(0);
    await page.getByRole("button", { name: "Recent", exact: true }).click();
    await expect(quickAddTorus).toBeVisible();
    await page.getByRole("button", { name: "My constructions", exact: true }).click();
    await page.getByRole("button", { name: "Save selected construction" }).click();
    await expect(page.getByRole("button", { name: "Torus preset", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Catalogue", exact: true }).click();
    await search.fill("sphere");
    await expect(page.getByRole("button", { name: "Sphere through four points", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sphere-plane intersection", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "List", exact: true }).click();
    await expect(sphereCard).toHaveAttribute("aria-keyshortcuts", "Alt+1");
    await search.press("Alt+1");
    await expect(page.getByTestId("geometry-placement-toolbar")).toBeVisible();
    await page.keyboard.press("Escape");

    await search.fill("zzzz-no-match");
    await expect(page.getByText("No objects, constructions, or commands match.")).toBeVisible();

    await page.getByTestId("geometry-gallery-search").fill("");
    await page.getByTestId("geometry-gallery-category-filter").selectOption("regular-polyhedra");
    await expect(page.getByTestId("geometry-gallery-card-cube")).toBeVisible();
    await expect(page.getByTestId("geometry-gallery-card-sphere")).toHaveCount(0);

    const options = page.getByText("Gallery options", { exact: true });
    await page.getByRole("button", { name: "Grid", exact: true }).click();
    await options.click();
    await page.getByRole("button", { name: "Formula", exact: true }).click();
    const gallery = page.getByTestId("geometry-gallery");
    await expect(gallery).toHaveAttribute("data-catalogue-view", "grid");
    await expect(gallery).toHaveAttribute("data-card-view", "formula");
    await expect(gallery.locator(".geometry-add-formula").first()).toBeVisible();
    await page.getByTestId("geometry-gallery-category-filter").selectOption("all");
    await search.fill("sphere four points");
    await search.press("Enter");
    const sphereConstruction = page.getByTestId("geometry-construct-draft");
    await expect(sphereConstruction.getByText("Sphere through four points", { exact: true })).toBeVisible();
    await expect(sphereConstruction.getByTestId("geometry-construct-reference-3")).toBeVisible();

  } finally {
    if (app) {
      await app.close();
    }
    rmSync(profileDir, { recursive: true, force: true });
  }
});

test("Geometry gallery remains reachable at desktop and short window heights", async ({}, info) => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-gallery-layout-"));
  const env = { APPDATA: profileDir, LOCALAPPDATA: profileDir };

  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp(env);
    app = launched.app;
    const page = launched.page;
    await resetStorage(page);
    await page.setViewportSize({ width: 2048, height: 1031 });
    await openProceduralGeometry(page);

    const panel = page.getByTestId("geometry-left-panel");
    const gallery = page.getByTestId("geometry-gallery");
    await expect(gallery).toBeVisible();
    await panel.screenshot({ path: info.outputPath("geometry-add-object-desktop.png") });
    const normalLayout = await panel.evaluate((element) => {
      const cards = element.querySelector<HTMLElement>('[data-testid="geometry-gallery"]');
      return {
        panelBottom: element.getBoundingClientRect().bottom,
        galleryBottom: cards?.getBoundingClientRect().bottom ?? Infinity,
        overflowY: getComputedStyle(element).overflowY,
        hasScrollRange: element.scrollHeight > element.clientHeight,
      };
    });
    expect(
      normalLayout.galleryBottom <= normalLayout.panelBottom + 1 ||
      (normalLayout.overflowY === "auto" && normalLayout.hasScrollRange)
    ).toBe(true);

    await page.setViewportSize({ width: 1600, height: 760 });
    await panel.screenshot({ path: info.outputPath("geometry-add-object-short.png") });
    const layout = await panel.evaluate((element) => {
      const cards = element.querySelector<HTMLElement>('[data-testid="geometry-gallery"]');
      return {
        overflowY: getComputedStyle(element).overflowY,
        galleryHeight: cards?.getBoundingClientRect().height ?? 0,
        galleryOverflow: cards && getComputedStyle(cards).overflowY,
        horizontalOverflow: element.scrollWidth - element.clientWidth,
      };
    });
    expect(layout.overflowY).toBe("auto");
    expect(layout.galleryHeight).toBeGreaterThan(80);
    expect(layout.galleryOverflow).toBe("visible");
    expect(layout.horizontalOverflow).toBeLessThanOrEqual(1);
    const placeButton = panel.getByRole("button", { name: "Create at origin", exact: true });
    expect((await placeButton.boundingBox())?.height).toBeGreaterThanOrEqual(40);
    await expect(placeButton).toBeInViewport();

    const bounds = await panel.boundingBox();
    if (!bounds) throw new Error("Geometry panel has no visible bounds.");
    await page.mouse.move(bounds.x + 20, bounds.y + Math.min(90, bounds.height / 2));
    await page.mouse.wheel(0, 900);
    await expect.poll(() => panel.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  } finally {
    if (app) await app.close();
    rmSync(profileDir, { recursive: true, force: true });
  }
});

test("Persistence: save workspace and reopen restores scene", async ({}, testInfo) => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-persist-"));
  const env = {
    APPDATA: profileDir,
    LOCALAPPDATA: profileDir,
  };

  let firstApp: ElectronApplication | null = null;
  let secondApp: ElectronApplication | null = null;
  let savedWorkspacePath: string | null = null;
  try {
    const first = await launchApp(env);
    firstApp = first.app;
    const firstPage = first.page;
    await resetStorage(firstPage);
    await openProceduralGeometry(firstPage);
    const baseCount = (await readGeometryStats(firstPage)).objectCount;

    await firstPage.getByTestId("geometry-gallery-card-box").dblclick();
    await expect.poll(async () => (await readGeometryStats(firstPage)).objectCount).toBe(baseCount + 1);
    const savedStats = await readGeometryStats(firstPage);

    savedWorkspacePath = await saveWorkspace(firstPage, testInfo);
    const savedWorkspaceText = readFileSync(savedWorkspacePath, "utf8");
    expect(savedWorkspaceText).toContain('"sceneIdentities"');
    expect(savedWorkspaceText).toContain('"selectedSceneEntityId"');
    expect(savedWorkspaceText).toContain('"moduleKind": "geometry"');
    expect(savedWorkspaceText).toContain('"metadataSchema": "geometry-object-metadata-v1"');
    expect(savedWorkspaceText).toContain('"representation": "parametric-procedural"');
    await expect.poll(async () => {
      return firstPage.evaluate(() => Number(localStorage.getItem("math3d.workbook.manualSaveAt.v1") ?? 0));
    }).toBeGreaterThan(0);

    await firstApp.close();
    firstApp = null;

    const second = await launchApp(env);
    secondApp = second.app;
    const secondPage = second.page;

    await openWorkspace(secondPage, savedWorkspacePath);
    await openProceduralGeometry(secondPage);
    await expect.poll(async () => (await readGeometryStats(secondPage)).objectCount).toBe(savedStats.objectCount);
    const reopenedStats = await readGeometryStats(secondPage);
    expect(reopenedStats.objectCount).toBe(savedStats.objectCount);
    expect(reopenedStats.visibleCount).toBe(savedStats.visibleCount);
    await secondPage.getByTestId("geometry-right-panel-tab-dependencies").click();
    await secondPage.getByTestId("geometry-inspector-lineage-details").locator("summary").click();
    await expect(secondPage.getByTestId("geometry-canonical-metadata")).toContainText("geometry-object-metadata-v1");
    await expect(secondPage.getByTestId("app-status-bar")).toContainText("Viewport (procedural)");
  } finally {
    if (firstApp) {
      await firstApp.close();
    }
    if (secondApp) {
      await secondApp.close();
    }
    if (savedWorkspacePath) {
      rmSync(savedWorkspacePath, { force: true });
    }
    rmSync(profileDir, { recursive: true, force: true });
  }
});
