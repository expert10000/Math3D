import { expect, test, type Page } from "@playwright/test";
import type { ElectronApplication } from "playwright";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { PROCEDURAL_SCENE_SCRIPT_ROUND_TRIP_FIXTURE } from "../../renderer/src/geometry/scripting/sceneScriptExamples";
import { launchRepoElectron } from "./helpers/electronLauncher";

const openGeometryExtra = async (page: Page, testId: string) => {
  const button = page.getByTestId(testId);
  if (!(await button.isVisible())) await page.getByTestId("geometry-professional-action-more").click();
  await button.click();
};

const repoRoot = path.resolve(__dirname, "..", "..");
const COMPUTE_ENGINE_FIRST_LAUNCH_KEY = "math3d.computeEngines.firstLaunchSeen";
const countConstructionPixels = async (page: Page) => {
  const canvas = page.getByTestId("geometry-viewer-panel").getByTestId("surface-viewer-canvas-host").locator("canvas").first();
  return canvas.evaluate((element: HTMLCanvasElement) => {
    // Read a fresh GPU frame, not a page screenshot that can include HTML cards or controls.
    window.dispatchEvent(new Event("resize"));
    const gl = element.getContext("webgl2") ?? element.getContext("webgl");
    if (!gl) throw new Error("Geometry WebGL context is unavailable.");
    const pixels = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
    gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    let bluePixels = 0;
    for (let index = 0; index < pixels.length; index += 4) {
      const r = pixels[index], g = pixels[index + 1], b = pixels[index + 2], a = pixels[index + 3];
      if (a > 0 && b > 120 && b > r + 35 && b > g + 15) bluePixels += 1;
    }
    return bluePixels;
  });
};

const constructionFrame = async (page: Page) => {
  const canvas = page.getByTestId("geometry-viewer-panel").getByTestId("surface-viewer-canvas-host").locator("canvas").first();
  return canvas.evaluate((element: HTMLCanvasElement) => {
    window.dispatchEvent(new Event("resize"));
    const gl = element.getContext("webgl2") ?? element.getContext("webgl");
    if (!gl) throw new Error("Missing WebGL context");
    const width = gl.drawingBufferWidth, height = gl.drawingBufferHeight;
    const pixels = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    const ratio = width / element.clientWidth;
    let minX = width, minY = height, maxX = -1, maxY = -1;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4, r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
      if (pixels[i + 3] && b > 120 && b > r + 35 && b > g + 15) {
        minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      }
    }
    return { left: minX / ratio, right: (width - maxX) / ratio, top: (height - maxY) / ratio, bottom: minY / ratio };
  });
};

const blueCircleWidth = async (page: Page, testId: string) => page.getByTestId(testId).locator("canvas").first().evaluate((element: HTMLCanvasElement) => {
  window.dispatchEvent(new Event("resize"));
  const gl = element.getContext("webgl2") ?? element.getContext("webgl");
  if (!gl) throw new Error("Missing WebGL context");
  const width = gl.drawingBufferWidth, height = gl.drawingBufferHeight;
  const pixels = new Uint8Array(width * height * 4);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  let min = width, max = -1;
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
    if (pixels[i + 3] && r < 100 && b > 190 && b > g + 60) { const x = (i / 4) % width; min = Math.min(min, x); max = Math.max(max, x); }
  }
  return Math.max(0, max - min) / (width / element.clientWidth);
});

const scenePoint = async (page: Page, id: string) => {
  const source = await page.getByLabel("Current scene script", { exact: true }).inputValue();
  const row = source.split("\n").find(line => line.startsWith(`point ${id} `));
  if (!row) throw new Error(`Missing point ${id} in scene source`);
  return row.trim().split(/\s+/).slice(2, 5).map(Number);
};
const vertexHandlePixelDistance = async (page: Page, id: string) => {
  const box = (await page.getByTestId(`geometry-detail-vertex-${id}`).boundingBox())!;
  return page.getByTestId("geometry-diagram-detail").locator("canvas").first().evaluate((element: HTMLCanvasElement, center) => {
    window.dispatchEvent(new Event("resize"));
    const gl = element.getContext("webgl2") ?? element.getContext("webgl");
    if (!gl) throw new Error("Missing WebGL context");
    const rect = element.getBoundingClientRect(), width = gl.drawingBufferWidth, height = gl.drawingBufferHeight;
    const pixels = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    let distance = Infinity;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (pixels[i + 3] && pixels[i] > 170 && pixels[i + 1] < 130 && pixels[i + 2] < 140) {
        distance = Math.min(distance, Math.hypot(rect.left + x * rect.width / width - center.x, rect.top + (height - y) * rect.height / height - center.y));
      }
    }
    return distance;
  }, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
};
const canvasFingerprint = async (page: Page, testId: string) => page.getByTestId(testId).locator("canvas").first().evaluate((element: HTMLCanvasElement) => {
  window.dispatchEvent(new Event("resize"));
  const gl = element.getContext("webgl2") ?? element.getContext("webgl");
  if (!gl) throw new Error("Missing WebGL context");
  const pixels = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
  gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  let hash = 2166136261;
  for (let i = 0; i < pixels.length; i++) hash = Math.imul(hash ^ pixels[i], 16777619);
  return hash >>> 0;
});

const launchApp = async (profileDir: string): Promise<{ app: ElectronApplication; page: Page }> => {
  const env: Record<string, string | undefined> = {
    ...process.env,
    APPDATA: profileDir,
    LOCALAPPDATA: profileDir,
    ELECTRON_ENABLE_LOGGING: "1",
  };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await launchRepoElectron({ args: [process.env.MATH3D_GEOMETRY_APP_PATH ?? "."], cwd: repoRoot, env });
  const page = await app.firstWindow();
  await page.waitForLoadState("domcontentloaded");
  await expect(page.getByRole("heading", { name: /^math3d$/i, level: 1 })).toBeVisible();
  return { app, page };
};

const resetStorage = async (page: Page, scriptPlacement: "sidebar" | "docked" = "sidebar") => {
  await page.evaluate(({ firstLaunchKey, scriptPlacement }) => {
    localStorage.clear();
    localStorage.setItem(firstLaunchKey, "1");
    // Keep legacy sidebar/overlay workflows covered independently of the new dock.
    if (scriptPlacement === "sidebar") localStorage.setItem("math3d.ui.geometryScriptPlacement.v2", "sidebar");
  }, { firstLaunchKey: COMPUTE_ENGINE_FIRST_LAUNCH_KEY, scriptPlacement });
  await page.reload();
  await expect(page.getByRole("heading", { name: /^math3d$/i, level: 1 })).toBeVisible();
};

const clickFirstVisibleButton = async (page: Page, name: string) => {
  const buttons = page.getByRole("button", { name, exact: true });
  for (let index = 0; index < (await buttons.count()); index += 1) {
    const button = buttons.nth(index);
    if (!(await button.isVisible())) continue;
    await button.click();
    return;
  }
  throw new Error(`Visible button not found: ${name}`);
};

const readStats = async (page: Page) => {
  const text = await page.getByTestId("geometry-scene-stats").innerText();
  const match = text.match(/(\d+)\s+objects\s+(?:\||\u00b7)\s+(\d+)\s+visible/i);
  if (!match) throw new Error(`Unable to parse Geometry scene stats: ${text}`);
  return { objects: Number(match[1]), visible: Number(match[2]) };
};

const openSceneScriptPanel = async (page: Page) => {
  await clickFirstVisibleButton(page, "Geometry");
  await expect(page.getByTestId("geometry-viewer-panel")).toBeVisible();
  if (await page.getByTestId("geometry-mode-workflow-expand").isVisible()) await page.getByTestId("geometry-mode-workflow-expand").click();
  await clickFirstVisibleButton(page, "Procedural");
  await expect(page.getByTestId("geometry-scene-stats")).toBeVisible();
  await openGeometryExtra(page, "geometry-open-script-workspace");
  await expect(page.getByText("Procedural scripting", { exact: true })).toBeVisible();
  await expect(page.getByTestId("geometry-procedural-script-editor")).toBeVisible();
};

test("Scene rename, focus and compact controls preserve the editing context", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-scene-refinement-"));
  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp(profileDir); app = launched.app;
    const { page } = launched;
    await resetStorage(page);
    await app.evaluate(({ BrowserWindow }) => { const window = BrowserWindow.getAllWindows()[0]; window.unmaximize(); window.setContentSize(1500, 1000); });
    await clickFirstVisibleButton(page, "Geometry");
    if (await page.getByTestId("geometry-mode-workflow-expand").isVisible()) await page.getByTestId("geometry-mode-workflow-expand").click();
    await page.getByTestId("geometry-mode-procedural").click();
    await openGeometryExtra(page, "geometry-open-script-workspace");
    await page.getByTestId("geometry-procedural-script-editor").fill("clear\nadd box as left width=1 x=-2 name=Left\nadd sphere as right radius=1 x=2 name=Right\nselect left");
    await page.getByRole("button", { name: "Run script → scene", exact: true }).click();
    await expect.poll(() => readStats(page)).toEqual({ objects: 2, visible: 2 });
    await page.getByTestId("geometry-professional-panel-scene").click();
    const tree = page.getByTestId("unified-object-tree"), controls = page.getByTestId("geometry-object-quick-controls");
    const row = tree.locator('[data-scene-node-id="scene:left"]');
    await expect(tree).toBeVisible();
    await expect(controls).toHaveAttribute("data-placement", "toolbar");
    await expect(page.getByTestId("geometry-viewer-controls-mode")).toHaveAttribute("data-mode", "compact");
    await expect(page.getByTestId("geometry-mode-workflow")).toBeHidden();
    await expect(page.getByTestId("geometry-object-selection-glow")).toHaveCount(0);
    const display = page.getByText("Display options", { exact: true });
    await display.click(); await expect(page.getByRole("checkbox", { name: "Wireframe", exact: true })).toBeVisible(); await display.click();
    const rename = async () => { await row.getByTitle("Actions", { exact: true }).click(); await row.getByRole("button", { name: "Rename", exact: true }).click(); };
    await rename();
    const name = page.getByRole("textbox", { name: "Object name", exact: true });
    await expect(name).toBeFocused(); await expect(name).toHaveValue("Left");
    await name.fill("   "); await name.press("Enter"); await expect(page.getByRole("alert").filter({ hasText: "Enter an object name." })).toBeVisible();
    await name.press("Escape"); await expect(name).toHaveCount(0);
    await expect(controls.getByRole("combobox")).toContainText("Left");
    await rename(); await name.fill("  My cube  "); await name.press("Enter");
    await expect(name).toHaveCount(0); await expect(row).toContainText("My cube");
    await expect(controls.getByRole("combobox")).toHaveValue("left");
    await expect(controls.getByRole("spinbutton", { name: "Selected object position x" })).toHaveValue("-2");
    await page.getByTestId("geometry-viewer-controls-strip").getByRole("button", { name: "Fit scene", exact: true }).click();
    const before = await canvasFingerprint(page, "main-viewer");
    await row.getByTitle("Actions", { exact: true }).click(); await row.getByRole("button", { name: "Focus", exact: true }).click();
    await expect(tree).toBeVisible(); await expect.poll(() => canvasFingerprint(page, "main-viewer")).not.toBe(before);
    await row.getByRole("button", { name: "Open in Object", exact: true }).click(); await expect(tree).toHaveCount(0);
    await page.getByTestId("geometry-professional-panel-scene").click(); await expect(tree).toBeVisible();
    await page.getByTestId("geometry-context-pick-face").click(); await expect(page.getByTestId("geometry-context-pick-object")).toBeVisible();
    await page.getByTestId("geometry-context-pick-object").click();
    await expect(controls).toHaveCount(1);
    await page.getByTestId("geometry-viewer-controls-mode-button").click(); await page.getByTestId("geometry-viewer-controls-mode-normal").click();
    await expect(controls).toHaveAttribute("data-placement", "overlay");
    await page.getByTestId("geometry-viewer-controls-mode-button").click(); await page.getByTestId("geometry-viewer-controls-mode-compact").click();
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1280, 900));
    await expect(controls).toHaveAttribute("data-placement", "toolbar");
    await page.screenshot({ path: path.join(repoRoot, "output", "geometry-scene-refined-compact.png"), fullPage: true });
  } finally { if (app) await app.close(); rmSync(profileDir, { recursive: true, force: true }); }
});

test("Detail retains zoom and pan after a vertex drag until Reset", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-detail-camera-"));
  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp(profileDir); app = launched.app; const { page } = launched;
    await resetStorage(page); await clickFirstVisibleButton(page, "Geometry"); await openGeometryExtra(page, "geometry-open-olympiad");
    await app.evaluate(({ BrowserWindow }) => { const window = BrowserWindow.getAllWindows()[0]; window.unmaximize(); window.setContentSize(1500, 1000); });
    await page.getByRole("region", { name: "Olympiad workflow", exact: true }).getByRole("button", { name: "Construction / script", exact: true }).click();
    const detail = page.getByTestId("geometry-diagram-detail");
    await expect.poll(() => blueCircleWidth(page, "geometry-diagram-detail")).toBeGreaterThan(140);
    const initial = await blueCircleWidth(page, "geometry-diagram-detail");
    await detail.locator("canvas").hover({ position: { x: 12, y: 12 } }); await page.mouse.wheel(0, -180);
    await expect.poll(() => blueCircleWidth(page, "geometry-diagram-detail")).toBeGreaterThan(initial * 1.05);
    const canvas = (await detail.locator("canvas").boundingBox())!;
    await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2); await page.mouse.down({ button: "right" });
    await page.mouse.move(canvas.x + canvas.width / 2 + 12, canvas.y + canvas.height / 2 + 8, { steps: 4 }); await page.mouse.up({ button: "right" });
    await expect.poll(() => vertexHandlePixelDistance(page, "A")).toBeLessThan(4);
    const b = page.getByTestId("geometry-detail-vertex-B"), bBefore = (await b.boundingBox())!;
    const a = (await page.getByTestId("geometry-detail-vertex-A").boundingBox())!;
    const originalA = await scenePoint(page, "A");
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down();
    await page.mouse.move(a.x + a.width / 2 - 7, a.y + a.height / 2 - 4, { steps: 4 });
    await expect.poll(() => scenePoint(page, "A")).not.toEqual(originalA); await page.mouse.up();
    await expect(page.getByTestId("geometry-detail-checks")).not.toContainText("Dragging");
    await expect.poll(async () => { const after = (await b.boundingBox())!; return Math.hypot(after.x - bBefore.x, after.y - bBefore.y); }).toBeLessThan(2);
    await detail.getByRole("button", { name: "Reset detail view", exact: true }).click();
    await expect.poll(async () => { const after = (await b.boundingBox())!; return Math.hypot(after.x - bBefore.x, after.y - bBefore.y); }).toBeGreaterThan(5);
    await page.screenshot({ path: path.join(repoRoot, "output", "geometry-detail-camera-preserved.png"), fullPage: true });
  } finally { if (app) await app.close(); rmSync(profileDir, { recursive: true, force: true }); }
});

test("Geometry UI preserves a complete Script -> Scene -> Script round trip atomically", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-scene-script-"));
  let app: ElectronApplication | null = null;

  try {
    const launched = await launchApp(profileDir);
    app = launched.app;
    const { page } = launched;
    await resetStorage(page);
    await openSceneScriptPanel(page);

    const editor = page.getByTestId("geometry-procedural-script-editor");
    await page.getByTestId("geometry-run-scene-script-self-test").click();
    await expect(page.getByTestId("geometry-procedural-script-status")).toContainText("PASS");
    await expect.poll(() => readStats(page)).toEqual({ objects: 3, visible: 2 });
    expect(await editor.inputValue()).toContain("select box_alpha");

    await editor.fill(PROCEDURAL_SCENE_SCRIPT_ROUND_TRIP_FIXTURE);
    await page.getByTestId("geometry-script-to-scene").click();
    await expect(page.getByTestId("geometry-procedural-script-status")).toContainText("Applied 3 objects");
    await expect.poll(() => readStats(page)).toEqual({ objects: 3, visible: 2 });

    await page.getByTestId("geometry-scene-to-script").click();
    await expect(page.getByTestId("geometry-procedural-script-status")).toHaveText(
      "Scene -> script generated from 3 objects."
    );
    const canonicalScript = await editor.inputValue();
    expect(canonicalScript).toContain("add box as box_alpha");
    expect(canonicalScript).toContain("width=2.75");
    expect(canonicalScript).toContain("x=-1.5");
    expect(canonicalScript).toContain("rx=0.1");
    expect(canonicalScript).toContain("sx=1.1");
    expect(canonicalScript).toContain("color=#123abc");
    expect(canonicalScript).toContain("opacity=0.65");
    expect(canonicalScript).toContain('"name=Primary Box"');
    expect(canonicalScript).toContain('"group=roundtrip group"');
    expect(canonicalScript).toContain("add sphere as sphere_beta");
    expect(canonicalScript).toContain("visible=false");
    expect(canonicalScript).toContain("add torus as torus_gamma");
    expect(canonicalScript).toContain("select box_alpha");

    await page.getByTestId("geometry-scene-script-roundtrip").click();
    await expect(page.getByTestId("geometry-procedural-script-status")).toHaveText(
      "Scene -> script -> render matched 3 objects."
    );
    await page.getByTestId("geometry-scene-to-script").click();
    expect(await editor.inputValue()).toBe(canonicalScript);
    await expect.poll(() => readStats(page)).toEqual({ objects: 3, visible: 2 });

    await editor.fill(["set box_alpha width=4", "add sphere as broken radius=not-a-number", "delete torus_gamma"].join("\n"));
    await page.getByTestId("geometry-script-to-scene").click();
    await expect(page.getByTestId("geometry-procedural-script-error")).toContainText("invalid number for radius");
    await expect.poll(() => readStats(page)).toEqual({ objects: 3, visible: 2 });

    await page.getByTestId("geometry-scene-to-script").click();
    expect(await editor.inputValue()).toBe(canonicalScript);
    const renderedViewport = page.getByTestId("surface-viewer-canvas-host");
    await expect(renderedViewport).toHaveAttribute("data-rendered-mesh-count", /^[1-9]\d*$/);

    await page.getByTestId("geometry-professional-action-new").click();
    await expect.poll(() => readStats(page)).toEqual({ objects: 0, visible: 0 });
    await expect(renderedViewport).toHaveAttribute("data-rendered-mesh-count", "0");
    await expect(page.getByTestId("geometry-empty-scene")).toContainText("Empty Geometry scene");
    await expect(page.getByTestId("geometry-professional-expanded-group")).toContainText("New workspace");
    await expect(page.getByTestId("geometry-professional-action-new")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("geometry-professional-action-gallery")).toHaveAttribute("aria-pressed", "false");

    const preparedShortcuts = page.getByTestId("geometry-prepared-scene-shortcuts");
    await page.getByTestId("geometry-primary-library").click();
    await expect(preparedShortcuts).toBeVisible();
    await page.getByTestId("geometry-primary-create").click();
    const capturedThumbnail = page.getByTestId("geometry-gallery-card-mobius-strip").locator("img");
    await capturedThumbnail.scrollIntoViewIfNeeded();
    await expect.poll(() => capturedThumbnail.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    expect(await capturedThumbnail.getAttribute("src")).toContain("gallery-images/captured/objects/mobius-strip.png");
    for (const objectCount of [5, 10, 20]) {
      await page.getByTestId("geometry-primary-library").click();
      await page.getByTestId(`geometry-open-prepared-scene-${objectCount}`).click();
      await expect.poll(() => readStats(page)).toEqual({ objects: objectCount, visible: objectCount });
      await expect(renderedViewport).toHaveAttribute("data-rendered-mesh-count", String(objectCount));
      await page.getByTestId("geometry-professional-action-new").click();
      await expect.poll(() => readStats(page)).toEqual({ objects: 0, visible: 0 });
      await expect(renderedViewport).toHaveAttribute("data-rendered-mesh-count", "0");
    }
    await page.getByTestId("geometry-primary-library").click();
    await page.getByTestId("geometry-browse-prepared-scene-scripts").click();
    await page.getByText("Prepared scene scripts", { exact: true }).click();
    await expect(page.getByTestId("geometry-prepared-scene-scripts")).toContainText("Twenty-object atlas");
    await page.getByTestId("geometry-prepared-scene-edit-five-symmetry").click();
    expect(await editor.inputValue()).toContain("Five-point symmetry");
    await page.getByTestId("geometry-professional-action-new").click();

    await page.getByTestId("geometry-professional-action-gallery").click();
    await expect(page.getByTestId("geometry-professional-expanded-group")).toContainText("Gallery choices");
    await expect(page.getByTestId("geometry-professional-action-gallery")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("geometry-professional-action-new")).toHaveAttribute("aria-pressed", "false");

    await page.getByTestId("geometry-professional-action-new").click();
    await expect(page.getByTestId("geometry-professional-expanded-group")).toContainText("New workspace");
    await page.getByTestId("geometry-professional-expanded-new-object").click();
    await page.getByTestId("geometry-gallery-card-box").dblclick();
    await expect.poll(() => readStats(page)).toEqual({ objects: 1, visible: 1 });
    await expect(renderedViewport).toHaveAttribute("data-rendered-mesh-count", "1");
    await expect(page.getByTestId("geometry-empty-scene")).toHaveCount(0);
    await page.getByTestId("geometry-primary-library").click();
    await expect(page.getByTestId("geometry-create-object-preset-shortcuts")).toContainText(
      "Built-in presets and validation"
    );
    await page.getByTestId("geometry-open-current-scene-script").click();
    await expect(editor).toBeVisible();
    expect(await editor.inputValue()).toContain("add box as");

    await page.getByTestId("geometry-workflow-command-create-presets").click();
    await expect(page.getByTestId("geometry-debug-scene-gallery")).toBeVisible();
    await expect(page.getByTestId("geometry-scene-script-validation-preset")).toBeVisible();
    await page.getByTestId("geometry-run-scene-script-self-test-preset").click();
    await expect(page.getByTestId("geometry-procedural-script-status")).toContainText("PASS");
    await expect.poll(() => readStats(page)).toEqual({ objects: 3, visible: 2 });
  } finally {
    if (app) await app.close();
    rmSync(profileDir, { recursive: true, force: true });
  }
});

test("Geometry editor recovers edited snapshots and supports keyboard execution", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-script-recovery-"));
  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp(profileDir); app = launched.app;
    const { page } = launched;
    await resetStorage(page); await clickFirstVisibleButton(page, "Geometry");
    const expand = page.getByTestId("geometry-mode-workflow-expand");
    if (await expand.isVisible()) await expand.click();
    if (await page.getByTestId("geometry-mode-workflow-expand").isVisible()) await page.getByTestId("geometry-mode-workflow-expand").click();
    await page.getByTestId("geometry-mode-procedural").click();
    await openGeometryExtra(page, "geometry-open-script-workspace");
    const workspace = page.getByTestId("geometry-script-workspace");
    const editor = page.getByTestId("geometry-procedural-script-editor");
    await expect.poll(() => editor.evaluate(element => Number.parseFloat(getComputedStyle(element).paddingLeft))).toBeGreaterThanOrEqual(40);
    const authored = "# retain authored notes\nclear\nadd box as recovered width=1.23456789012345 x=0.00000000000001";
    await editor.fill(authored); await editor.press("Control+Enter");
    await expect(workspace.getByTestId("geometry-script-execution-status")).toHaveText("Run applied");
    await workspace.getByRole("button", { name: "Scene → script", exact: true }).click();
    const valid = await editor.inputValue();
    const invalid = valid.replace(/^clear$/m, "clears");
    await editor.fill(invalid);
    await expect(workspace.getByTestId("geometry-script-syntax-error")).toContainText("unknown command 'clears'");
    await page.getByTestId("geometry-professional-panel-scene").click();
    await openGeometryExtra(page, "geometry-open-script-workspace");
    await expect(editor).toHaveValue(invalid);
    await workspace.getByRole("button", { name: "Scene → script", exact: true }).click();
    await expect(editor).toHaveValue(valid);
    await workspace.getByText("Snapshot history (1, last 10 edited copies)", { exact: true }).click();
    await workspace.getByRole("button", { name: "Restore snapshot 1", exact: true }).click();
    await expect(editor).toHaveValue(invalid);
    await editor.press("Control+Enter");
    await expect(workspace.getByTestId("geometry-script-execution-status")).toHaveText("Run failed · line 3");
    await expect.poll(() => readStats(page)).toEqual({ objects: 1, visible: 1 });
    await editor.fill(valid); await editor.press("Control+Home"); await editor.press("Tab");
    await expect(editor).toHaveValue(`  ${valid}`);
    await editor.press("Shift+Tab"); await expect(editor).toHaveValue(valid);
    await editor.press("Control+Enter");
    await expect(workspace.getByTestId("geometry-script-execution-status")).toHaveText("Run applied");
    await page.reload();
    await expect(page.getByRole("heading", { name: /^math3d$/i, level: 1 })).toBeVisible();
    await openGeometryExtra(page, "geometry-open-script-workspace");
    await workspace.getByRole("button", { name: "Restore recovered draft", exact: true }).click();
    await workspace.getByRole("button", { name: "Authored draft", exact: true }).click();
    await expect(editor).toHaveValue(authored);
  } finally { if (app) await app.close(); rmSync(profileDir, { recursive: true, force: true }); }
});

test("Olympiad path retains constructions, assumptions and exported proof notes", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-olympiad-path-"));
  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp(profileDir); app = launched.app;
    const { page } = launched;
    await resetStorage(page); await clickFirstVisibleButton(page, "Geometry");
    await openGeometryExtra(page, "geometry-open-olympiad");
    const pathPanel = page.getByTestId("geometry-olympiad-path");
    const problem = pathPanel.getByRole("combobox", { name: "Olympiad problem", exact: true });
    await problem.selectOption("om78-2");
    await expect(pathPanel.getByTestId("geometry-olympiad-status")).toContainText("Assumptions valid");
    await pathPanel.getByRole("button", { name: "Construction / script", exact: true }).click();
    const workspace = page.getByTestId("geometry-script-workspace");
    const editor = workspace.locator("textarea").first();
    await expect(editor).toHaveValue(/# task: om78-2/);
    await editor.press("Control+Enter");
    await expect(workspace.getByTestId("geometry-script-execution-status")).toHaveText("Run applied");
    const validProblemSource = await editor.inputValue();
    await editor.fill(validProblemSource.replace("as tangentP", "as tangentPd").replace("equal-distance A M M B", "equal-distance Aaaaa M M B"));
    await expect(workspace.getByTestId("geometry-script-syntax-error")).toContainText("Aaaaa");
    await expect(workspace.getByTestId("geometry-script-syntax-error")).toContainText("tangentP");
    const viewerError = page.getByTestId("geometry-viewer-script-error");
    await expect(viewerError).toContainText("Aaaaa");
    await editor.press("Control+Enter");
    await expect(workspace.getByRole("alert")).toContainText("Scene unchanged");
    await expect(pathPanel.getByTestId("geometry-olympiad-status")).toContainText("7/7");
    await editor.fill(validProblemSource);
    await expect(editor).toHaveValue(validProblemSource);
    await editor.press("Control+Enter");
    await expect(workspace.getByTestId("geometry-script-execution-status")).toHaveText("Run applied");
    await expect(viewerError).toHaveCount(0);
    const overlay = page.getByTestId("geometry-scene-overlay");
    await overlay.getByRole("button", { name: "Problem & legend", exact: true }).click();
    await expect(overlay.getByText("Tangents QP and QN", { exact: true })).toBeVisible();
    await expect(overlay.getByText("Goal segments AQ and QM", { exact: true })).toBeVisible();
    await expect(overlay.getByText("Description", { exact: true })).toBeVisible();
    await editor.fill(validProblemSource.replace("equal-distance A M M B", "equal-distance Aaaaa M M B"));
    await expect(viewerError).toBeVisible();
    await expect(viewerError.getByText("Script needs correction", { exact: true })).toBeInViewport();
    await expect.poll(async () => {
      const errorBox = await viewerError.boundingBox();
      const legendBox = await overlay.getByRole("button", { name: "Hide problem & legend", exact: true }).boundingBox();
      return !!errorBox && !!legendBox && errorBox.y < legendBox.y;
    }).toBe(true);
    await editor.fill(validProblemSource);
    await expect(viewerError).toHaveCount(0);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.maximize());
    await page.getByRole("button", { name: "Fit scene", exact: true }).click();
    await overlay.locator(".geometry-problem-overlay").screenshot({ path: path.join(repoRoot, "output", "geometry-problem-card.png") });
    await page.screenshot({ path: path.join(repoRoot, "output", "geometry-olympiad-description-overlay.png"), fullPage: true });
    await overlay.getByRole("button", { name: "Hide problem & legend", exact: true }).click();
    await pathPanel.getByRole("button", { name: "Checks", exact: true }).click();
    await expect(pathPanel.getByTestId("geometry-olympiad-status")).toContainText("7/7");
    await pathPanel.getByRole("button", { name: "Proof notes", exact: true }).click();
    const notes = page.getByRole("textbox", { name: "Olympiad proof notes", exact: true });
    const proof = "Use equal tangent lengths and the midpoint relations. The numerical equality is supporting evidence, not the proof.";
    await notes.fill(proof);
    await page.evaluate(() => {
      const state = window as any;
      const create = URL.createObjectURL.bind(URL);
      URL.createObjectURL = value => { if (value instanceof Blob) state.__proofExport = value.text(); return create(value); };
      HTMLAnchorElement.prototype.click = function () {};
    });
    await page.getByRole("button", { name: "Export scene with proof notes", exact: true }).click();
    const exported = await page.evaluate(async () => JSON.parse(await (window as any).__proofExport));
    expect(exported.scene.extensions.constructionLab.proofNotes).toBe(proof);
    expect(exported.scene.extensions.constructionLab.taskId).toBe("om78-2");
    await problem.selectOption("incircle-reflection");
    await expect(pathPanel.getByTestId("geometry-olympiad-status")).toContainText("2/2");
    await pathPanel.getByRole("button", { name: "Construction / script", exact: true }).click();
    await expect(editor).toHaveValue(/second-intersection B_to_MX mirrorB exclude B as Bp/);
    await editor.fill((await editor.inputValue()).replace("point A -0.35 1.35 0", "point A -0.2 1.6 0"));
    await editor.press("Control+Enter");
    await expect(pathPanel.getByTestId("geometry-olympiad-status")).toContainText("Assumptions valid · 2/2");
    await problem.selectOption("om78-2");
    await pathPanel.getByRole("button", { name: "Proof notes", exact: true }).click();
    await expect(notes).toHaveValue(proof);
    await problem.selectOption("incircle-reflection");
    await pathPanel.getByRole("button", { name: "Construction / script", exact: true }).click();
    await expect(editor).toHaveValue(/point A -0.2 1.6 0/);
    const validIncircle = await editor.inputValue();
    await editor.fill(validIncircle.replace("point A -0.2 1.6 0", "point A -3 1 0"));
    await editor.press("Control+Enter");
    await expect(pathPanel.getByTestId("geometry-olympiad-status")).toContainText("must be acute");
    await editor.fill(validIncircle); await editor.press("Control+Enter");
    await expect(pathPanel.getByTestId("geometry-olympiad-status")).toContainText("2/2");
    await editor.fill((await editor.inputValue()).replace("point A -0.2 1.6 0", "point A 0 0 0"));
    await editor.press("Control+Enter");
    await expect(workspace.getByRole("alert")).toBeVisible();
    await expect(pathPanel.getByTestId("geometry-olympiad-status")).toContainText("2/2");
    await page.reload();
    await expect(page.getByRole("heading", { name: /^math3d$/i, level: 1 })).toBeVisible();
    await openGeometryExtra(page, "geometry-open-olympiad");
    await problem.selectOption("om78-2");
    await pathPanel.getByRole("button", { name: "Proof notes", exact: true }).click();
    await expect(notes).toHaveValue(proof);
    await pathPanel.getByRole("button", { name: "Problem", exact: true }).click();
    await page.screenshot({ path: path.join(repoRoot, "output", "geometry-olympiad-path.png"), fullPage: true });
  } finally { if (app) await app.close(); rmSync(profileDir, { recursive: true, force: true }); }
});

test("Olympiad diagrams remain visibly rendered in Fast, Auto and Full quality", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-olympiad-visible-"));
  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp(profileDir); app = launched.app;
    const { page } = launched;
    await resetStorage(page); await clickFirstVisibleButton(page, "Geometry");
    await openGeometryExtra(page, "geometry-open-olympiad");
    const problem = page.getByRole("combobox", { name: "Olympiad problem", exact: true });
    await expect(problem).toHaveValue("olympiad-arc");
    // Read the canvas itself: checks and SVG legend icons cannot satisfy this assertion.
    for (const id of ["olympiad-arc", "om78-2", "incircle-reflection"]) {
      await problem.selectOption(id);
      await page.getByRole("button", { name: "Fit scene", exact: true }).click();
      await expect.poll(async () => Math.min(...Object.values(await constructionFrame(page))), { message: `${id} must fit all curves inside the canvas` }).toBeGreaterThan(15);
      for (const quality of ["Fast", "Auto", "Full"]) {
        await page.getByRole("button", { name: quality, exact: true }).click();
        await expect.poll(() => countConstructionPixels(page), { message: `${id} must draw its circles in ${quality} mode` }).toBeGreaterThan(300);
      }
    }
    await problem.selectOption("om78-2");
    await page.getByRole("button", { name: "Problem & legend", exact: true }).click();
    await page.getByRole("button", { name: "Fit scene", exact: true }).click();
    await expect.poll(async () => (await constructionFrame(page)).left).toBeGreaterThan(320);
    await page.screenshot({ path: path.join(repoRoot, "output", "geometry-olympiad-thin-diagram.png"), fullPage: true });
    await page.getByRole("button", { name: "Hide problem & legend", exact: true }).click();
    await problem.selectOption("olympiad-arc");
    await page.getByRole("button", { name: "Fast", exact: true }).click();
    await page.reload();
    await expect(problem).toHaveValue("olympiad-arc");
    await expect.poll(() => countConstructionPixels(page), { message: "Arc must be visible immediately after a Fast-mode reload" }).toBeGreaterThan(300);
    await page.getByRole("button", { name: "Problem & legend", exact: true }).click();
    await expect(page.getByTestId("geometry-scene-overlay").getByText("Perpendicular bisector of PQ", { exact: true })).toBeVisible();
    await expect(page.getByTestId("geometry-scene-overlay").getByText("Perpendicular to BC through A", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Fit scene", exact: true }).click();
    await expect.poll(async () => Math.min(...Object.values(await constructionFrame(page)))).toBeGreaterThan(15);
    await page.screenshot({ path: path.join(repoRoot, "output", "geometry-arc-fast-mode.png"), fullPage: true });
  } finally { if (app) await app.close(); rmSync(profileDir, { recursive: true, force: true }); }
});

test("Olympiad keeps the retained diagram visible beside compact draft errors at narrow and tall desktop sizes", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-olympiad-draft-layout-"));
  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp(profileDir); app = launched.app;
    const { page } = launched;
    await resetStorage(page); await clickFirstVisibleButton(page, "Geometry");
    await openGeometryExtra(page, "geometry-open-olympiad");
    await page.getByRole("combobox", { name: "Olympiad problem", exact: true }).selectOption("om78-2");
    await page.getByRole("region", { name: "Olympiad workflow", exact: true }).getByRole("button", { name: "Construction / script", exact: true }).click();
    const editor = page.getByRole("textbox", { name: "Editable scene script draft", exact: true });
    const valid = await editor.inputValue();
    const invalid = valid.replace("as tangentP\n", "as tangentPd\n").replace("equal-distance A M M B", "equal-distance Aaaaa M M B");
    await editor.fill(invalid); await editor.press("Control+Enter");
    const error = page.getByTestId("geometry-viewer-script-error");
    await expect(error).toContainText("3 errors");
    await page.getByRole("button", { name: "Problem & legend", exact: true }).click();
    for (const [width, height] of [[1280, 900], [1100, 1200]]) {
      await app.evaluate(({ BrowserWindow }, size) => { const window = BrowserWindow.getAllWindows()[0]; window.unmaximize(); window.setContentSize(size[0], size[1]); }, [width, height]);
      await page.getByRole("button", { name: "Fit scene", exact: true }).click();
      await expect.poll(() => countConstructionPixels(page)).toBeGreaterThan(300);
      await expect.poll(async () => (await error.boundingBox())?.height ?? Infinity).toBeLessThan(140);
      const canvas = await page.getByTestId("geometry-viewer-panel").getByTestId("surface-viewer-canvas-host").boundingBox();
      expect(canvas).not.toBeNull();
      expect(canvas!.x + canvas!.width).toBeLessThanOrEqual((await page.evaluate(() => innerWidth)) + 2);
      await expect.poll(async () => Math.min(...Object.values(await constructionFrame(page)))).toBeGreaterThan(15);
    }
    await page.screenshot({ path: path.join(repoRoot, "output", "geometry-compact-errors-and-diagram.png"), fullPage: true });
    await error.getByText("3 errors · line 18", { exact: true }).click();
    await expect(error.getByText(/Unknown object 'Aaaaa'/)).toBeVisible();
    await editor.fill(valid); await editor.press("Control+Enter");
    await expect(error).toHaveCount(0);
    await expect(page.getByTestId("geometry-olympiad-status")).toContainText("7/7");
    await expect.poll(() => countConstructionPixels(page)).toBeGreaterThan(300);
    await page.screenshot({ path: path.join(repoRoot, "output", "geometry-larger-primary-labels.png"), fullPage: true });
  } finally { if (app) await app.close(); rmSync(profileDir, { recursive: true, force: true }); }
});

test("Olympiad shows a live zoomed ABC and X detail independently of the complete overview", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-olympiad-detail-"));
  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp(profileDir); app = launched.app;
    const { page } = launched;
    await resetStorage(page); await clickFirstVisibleButton(page, "Geometry");
    await openGeometryExtra(page, "geometry-open-olympiad");
    await app.evaluate(({ BrowserWindow }) => { const window = BrowserWindow.getAllWindows()[0]; window.unmaximize(); window.setContentSize(1500, 1000); });
    const detail = page.getByTestId("geometry-diagram-detail"), overview = page.getByTestId("geometry-diagram-overview");
    await expect(detail.getByRole("heading", { name: "Triangle ABC & X", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Fit scene", exact: true }).click();
    await expect.poll(() => blueCircleWidth(page, "geometry-diagram-detail")).toBeGreaterThan(140);
    await expect.poll(async () => (await blueCircleWidth(page, "geometry-diagram-detail")) / (await blueCircleWidth(page, "geometry-diagram-overview"))).toBeGreaterThan(2.5);
    const before = await constructionFrame(page), initialDetailWidth = await blueCircleWidth(page, "geometry-diagram-detail");
    await detail.locator("canvas").hover({ position: { x: 12, y: 12 } }); await page.mouse.wheel(0, -240);
    await expect.poll(() => blueCircleWidth(page, "geometry-diagram-detail")).toBeGreaterThan(initialDetailWidth * 1.1);
    expect(await constructionFrame(page)).toEqual(before);
    await detail.getByRole("button", { name: "Reset detail view", exact: true }).click();
    await expect.poll(() => blueCircleWidth(page, "geometry-diagram-detail")).toBeGreaterThan(140);
    const overviewBox = (await overview.boundingBox())!, detailBox = (await detail.boundingBox())!;
    expect(overviewBox.x + overviewBox.width).toBeLessThanOrEqual(detailBox.x + 2);
    await page.screenshot({ path: path.join(repoRoot, "output", "geometry-arc-overview-detail.png"), fullPage: true });
    await detail.getByRole("button", { name: "Hide detail view", exact: true }).click(); await expect(detail).toHaveCount(0);
    await page.getByRole("button", { name: "Show detail view", exact: true }).click(); await expect(detail).toBeVisible();
    await page.getByRole("region", { name: "Olympiad workflow", exact: true }).getByRole("button", { name: "Construction / script", exact: true }).click();
    const editor = page.getByRole("textbox", { name: "Editable scene script draft", exact: true });
    await editor.fill((await editor.inputValue()).replace("point A -0.2 1.35 0", "point A -0.2 1.5 0")); await editor.press("Control+Enter");
    await expect(page.getByTestId("geometry-olympiad-status")).toContainText("1/1");
    await expect.poll(() => blueCircleWidth(page, "geometry-diagram-detail")).toBeGreaterThan(140);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1100, 1100));
    await expect.poll(async () => { const a = await overview.boundingBox(), b = await detail.boundingBox(); return !!a && !!b && a.y + a.height <= b.y + 2; }).toBe(true);
    await expect.poll(() => blueCircleWidth(page, "geometry-diagram-detail")).toBeGreaterThan(140);
    await expect.poll(async () => Math.min(...Object.values(await constructionFrame(page)))).toBeGreaterThan(15);
    await page.getByRole("button", { name: "Problem & legend", exact: true }).click();
    await expect.poll(async () => { const a = await page.getByTestId("geometry-scene-overlay").boundingBox(), b = await detail.boundingBox(); return !!a && !!b && a.y + a.height <= b.y; }).toBe(true);
    await page.screenshot({ path: path.join(repoRoot, "output", "geometry-arc-stacked-detail.png"), fullPage: true });
  } finally { if (app) await app.close(); rmSync(profileDir, { recursive: true, force: true }); }
});

test("Dragging A B C in the zoomed detail updates both rendered views and checks before pointer release", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-detail-vertex-drag-"));
  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp(profileDir); app = launched.app;
    const { page } = launched;
    await resetStorage(page); await clickFirstVisibleButton(page, "Geometry"); await openGeometryExtra(page, "geometry-open-olympiad");
    await app.evaluate(({ BrowserWindow }) => { const window = BrowserWindow.getAllWindows()[0]; window.unmaximize(); window.setContentSize(1500, 1000); });
    await page.getByRole("region", { name: "Olympiad workflow", exact: true }).getByRole("button", { name: "Construction / script", exact: true }).click();
    const detail = page.getByTestId("geometry-diagram-detail"), checks = page.getByTestId("geometry-detail-checks");
    await expect(checks).toHaveAttribute("data-state", "ok");
    for (const id of ["A", "B", "C"]) {
      const handle = page.getByTestId(`geometry-detail-vertex-${id}`);
      await expect(handle).toBeVisible();
      await expect.poll(() => vertexHandlePixelDistance(page, id)).toBeLessThan(4);
      const original = await scenePoint(page, id), box = (await handle.boundingBox())!;
      const overviewBefore = await canvasFingerprint(page, "geometry-diagram-overview"), detailBefore = await canvasFingerprint(page, "geometry-diagram-detail");
      await page.mouse.move(box.x + box.width / 2 + 5, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + (id === "C" ? 23 : -13), box.y + box.height / 2 - 12, { steps: 6 });
      await expect.poll(() => scenePoint(page, id)).not.toEqual(original);
      const live = await scenePoint(page, id); expect(live[2]).toBe(original[2]);
      await expect(checks).toContainText(`Dragging ${id}`);
      await expect(checks).toHaveAttribute("data-state", "ok");
      await expect.poll(() => canvasFingerprint(page, "geometry-diagram-overview")).not.toBe(overviewBefore);
      await expect.poll(() => canvasFingerprint(page, "geometry-diagram-detail")).not.toBe(detailBefore);
      await page.mouse.up();
      await expect(checks).not.toContainText("Dragging");
    }
    await detail.locator("canvas").hover({ position: { x: 12, y: 12 } }); await page.mouse.wheel(0, -160);
    await expect.poll(() => vertexHandlePixelDistance(page, "B")).toBeLessThan(4);
    const b = page.getByTestId("geometry-detail-vertex-B"), box = (await b.boundingBox())!, original = await scenePoint(page, "B");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 - 10, box.y + box.height / 2 + 8, { steps: 4 });
    await expect.poll(() => scenePoint(page, "B")).not.toEqual(original); await page.mouse.up();
    await expect(page.getByTestId("geometry-olympiad-status")).toContainText("1/1");
    await expect.poll(() => vertexHandlePixelDistance(page, "B")).toBeLessThan(4);
    await page.screenshot({ path: path.join(repoRoot, "output", "geometry-detail-live-vertex-drag.png"), fullPage: true });
  } finally { if (app) await app.close(); rmSync(profileDir, { recursive: true, force: true }); }
});

test("Detail dragging survives a degenerate triangle, supports one-step Undo and Escape cancellation", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-detail-drag-history-"));
  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp(profileDir); app = launched.app;
    const { page } = launched;
    await resetStorage(page); await clickFirstVisibleButton(page, "Geometry"); await openGeometryExtra(page, "geometry-open-olympiad");
    await app.evaluate(({ BrowserWindow }) => { const window = BrowserWindow.getAllWindows()[0]; window.unmaximize(); window.setContentSize(1500, 1000); });
    await page.getByRole("region", { name: "Olympiad workflow", exact: true }).getByRole("button", { name: "Construction / script", exact: true }).click();
    const original = await scenePoint(page, "A"), handle = page.getByTestId("geometry-detail-vertex-A"), checks = page.getByTestId("geometry-detail-checks");
    const a = (await handle.boundingBox())!, b = (await page.getByTestId("geometry-detail-vertex-B").boundingBox())!;
    const x = a.x + a.width / 2, y = a.y + a.height / 2;
    await page.mouse.move(x, y); await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
    await expect(checks).toHaveAttribute("data-state", "error");
    await expect(page.getByTestId("geometry-diagram-detail")).toBeVisible();
    await page.mouse.move(x - 18, y - 10, { steps: 8 });
    await expect(checks).toHaveAttribute("data-state", "ok"); await page.mouse.up();
    const moved = await scenePoint(page, "A"); expect(moved).not.toEqual(original);
    await page.getByRole("button", { name: "Undo", exact: true }).click(); await expect.poll(() => scenePoint(page, "A")).toEqual(original);
    await page.getByRole("button", { name: "Redo", exact: true }).click(); await expect.poll(() => scenePoint(page, "A")).toEqual(moved);
    const beforeCancel = await scenePoint(page, "A"), current = (await handle.boundingBox())!;
    await page.mouse.move(current.x + current.width / 2, current.y + current.height / 2); await page.mouse.down();
    await page.mouse.move(current.x + current.width / 2 + 20, current.y + current.height / 2 - 15, { steps: 5 });
    await expect.poll(() => scenePoint(page, "A")).not.toEqual(beforeCancel);
    await page.keyboard.press("Escape"); await page.mouse.up();
    await expect.poll(() => scenePoint(page, "A")).toEqual(beforeCancel); await expect(checks).toHaveAttribute("data-state", "ok");
    const beforeResize = await scenePoint(page, "B"), resizeHandle = (await page.getByTestId("geometry-detail-vertex-B").boundingBox())!;
    await page.mouse.move(resizeHandle.x + resizeHandle.width / 2, resizeHandle.y + resizeHandle.height / 2); await page.mouse.down();
    await page.mouse.move(resizeHandle.x + resizeHandle.width / 2 - 15, resizeHandle.y + resizeHandle.height / 2 - 10, { steps: 4 });
    await expect.poll(() => scenePoint(page, "B")).not.toEqual(beforeResize);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1400, 950));
    await expect.poll(() => scenePoint(page, "B")).toEqual(beforeResize);
    await expect(checks).not.toContainText("Dragging"); await page.mouse.up();
  } finally { if (app) await app.close(); rmSync(profileDir, { recursive: true, force: true }); }
});

test("Olympiad links point and script selection, restores valid geometry and resizes its dock", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-workspace-links-")); let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp(profileDir); app = launched.app; const { page } = launched;
    await resetStorage(page, "docked"); await clickFirstVisibleButton(page, "Geometry"); await openGeometryExtra(page, "geometry-open-olympiad");
    await app.evaluate(({ BrowserWindow }) => { const window = BrowserWindow.getAllWindows()[0]; window.unmaximize(); window.setContentSize(1600, 1000); });
    await openGeometryExtra(page, "geometry-open-script-workspace"); const workspace = page.getByTestId("geometry-script-workspace");
    await workspace.getByRole("button", { name: "Live scene source", exact: true }).click();
    const live = workspace.getByRole("textbox", { name: "Live scene source", exact: true });
    await live.fill((await live.inputValue()) + "\n# keep this pending note");
    await page.getByTestId("geometry-overview-select-B").click();
    await expect(workspace.getByTestId("geometry-script-selected-object")).toHaveText("Selected: B");
    await expect.poll(() => live.evaluate((element: HTMLTextAreaElement) => element.value.slice(element.selectionStart, element.selectionEnd))).toBe("point B -1.4 -0.7 0");
    const before = await canvasFingerprint(page, "geometry-diagram-overview");
    await live.press("Control+Home"); for (let i = 0; i < 8; i++) await live.press("ArrowDown");
    await expect(page.getByTestId("geometry-linked-selection")).toHaveText("Selected: AB");
    await expect.poll(() => canvasFingerprint(page, "geometry-diagram-overview")).not.toBe(before);
    const dock = page.getByTestId("geometry-script-dock-host"), originalWidth = (await dock.boundingBox())!.width;
    const resizer = workspace.getByRole("separator", { name: "Script dock width" });
    await resizer.press("ArrowRight"); await resizer.press("ArrowRight");
    await expect.poll(async () => (await dock.boundingBox())!.width).toBeGreaterThan(originalWidth + 35);
    const originalA = await scenePoint(page, "A");
    const makeDegenerate = async () => {
      const a = (await page.getByTestId("geometry-detail-vertex-A").boundingBox())!, b = (await page.getByTestId("geometry-detail-vertex-B").boundingBox())!;
      await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 6 }); await page.mouse.up();
      await expect(page.getByTestId("geometry-viewer-construction-error")).toBeVisible();
    };
    await makeDegenerate();
    await page.getByTestId("geometry-viewer-construction-error").getByRole("button", { name: "Undo last drag", exact: true }).click();
    await expect.poll(() => scenePoint(page, "A")).toEqual(originalA);
    await live.fill((await live.inputValue()).replace(/^point A .*$/m, "point A -0.9468003222777619 0.9959610726555832 0")); await live.press("Control+Enter");
    const warning = page.getByTestId("geometry-viewer-construction-error"); await expect(warning).toContainText("Q–A–C");
    await warning.locator("summary").click(); await warning.getByRole("button", { name: "Highlight Q, A, C", exact: true }).click();
    await expect(page.getByTestId("geometry-diagram-layout")).toHaveAttribute("data-selected-objects", "Q A C");
    await expect.poll(() => live.evaluate((element: HTMLTextAreaElement) => element.value.slice(element.selectionStart, element.selectionEnd))).toContain("as Q");
    await warning.getByRole("button", { name: "Restore last valid construction", exact: true }).click();
    await expect.poll(() => scenePoint(page, "A")).toEqual(originalA); await expect(live).toHaveValue(/# keep this pending note/);
    await expect(page.getByTestId("geometry-detail-checks")).toHaveAttribute("data-state", "ok");
    const savedWidth = (await dock.boundingBox())!.width;
    await page.reload(); await expect(page.getByRole("heading", { name: /^math3d$/i, level: 1 })).toBeVisible();
    await clickFirstVisibleButton(page, "Geometry"); await openGeometryExtra(page, "geometry-open-olympiad"); await openGeometryExtra(page, "geometry-open-script-workspace");
    await expect.poll(async () => (await dock.boundingBox())!.width).toBe(savedWidth);
    await page.screenshot({ path: path.join(repoRoot, "output", "geometry-linked-recovery-workspace.png"), fullPage: true });
  } finally { if (app) await app.close(); rmSync(profileDir, { recursive: true, force: true }); }
});

test("Olympiad resolves conflicts per line and fits an offscreen Run while preserving a visible detail camera", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-workspace-fit-")); let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp(profileDir); app = launched.app; const { page } = launched;
    await resetStorage(page, "docked"); await clickFirstVisibleButton(page, "Geometry"); await openGeometryExtra(page, "geometry-open-olympiad");
    await app.evaluate(({ BrowserWindow }) => { const window = BrowserWindow.getAllWindows()[0]; window.unmaximize(); window.setContentSize(1600, 1000); });
    await openGeometryExtra(page, "geometry-open-script-workspace"); const workspace = page.getByTestId("geometry-script-workspace");
    await workspace.getByRole("button", { name: "Live scene source", exact: true }).click(); const live = workspace.getByRole("textbox", { name: "Live scene source", exact: true });
    const mine = (await live.inputValue()).replace("point A -0.2", "point A -0.16").replace("point B -1.4", "point B -1.36") + "\n# per-line pending note";
    await live.fill(mine);
    for (const id of ["A", "B"]) {
      const handle = (await page.getByTestId(`geometry-detail-vertex-${id}`).boundingBox())!;
      await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2); await page.mouse.down();
      await page.mouse.move(handle.x + handle.width / 2 - 7, handle.y + handle.height / 2 - 4, { steps: 4 }); await page.mouse.up();
    }
    const conflicts = workspace.getByTestId("geometry-script-live-conflict"); await expect(conflicts).toContainText("(2)");
    await conflicts.getByText("Review overlapping lines", { exact: true }).click();
    await conflicts.getByRole("button", { name: "Use scene on line 2", exact: true }).click();
    await expect(conflicts).toContainText("(1)"); await expect(live).toHaveValue(/point B -1\.36 -0\.7 0/);
    await conflicts.getByRole("button", { name: "Keep my edit on line 3", exact: true }).click();
    await expect(conflicts).toHaveCount(0); await live.press("Control+Enter");
    await expect.poll(() => scenePoint(page, "B")).toEqual([-1.36, -0.7, 0]); await expect(live).toHaveValue(/# per-line pending note/);
    const detail = page.getByTestId("geometry-diagram-detail"); await detail.locator("canvas").hover({ position: { x: 12, y: 12 } }); await page.mouse.wheel(0, 700);
    await expect.poll(() => vertexHandlePixelDistance(page, "B")).toBeLessThan(5);
    const before = (await page.getByTestId("geometry-detail-vertex-B").boundingBox())!;
    await live.fill((await live.inputValue()).replace(/^point A (\S+)/m, (_, x) => `point A ${Number(x) + .001}`)); await live.press("Control+Enter");
    await expect(workspace.getByTestId("geometry-script-execution-status")).toHaveText("Run applied");
    await expect.poll(async () => { const box = (await page.getByTestId("geometry-detail-vertex-B").boundingBox())!; return Math.hypot(box.x - before.x, box.y - before.y); }).toBeLessThan(2);
    await live.fill((await live.inputValue()).replace(/^point ([ABC]) (\S+)/gm, (_, id, x) => `point ${id} ${Number(x) + 100}`)); await live.press("Control+Enter");
    await expect.poll(async () => (await scenePoint(page, "B"))[0]).toBeGreaterThan(90);
    for (const id of ["A", "B", "C"]) await expect(page.getByTestId(`geometry-detail-vertex-${id}`)).toBeInViewport();
    await expect.poll(() => blueCircleWidth(page, "geometry-diagram-overview")).toBeGreaterThan(20);
    await expect.poll(() => blueCircleWidth(page, "geometry-diagram-detail")).toBeGreaterThan(100);
    await page.screenshot({ path: path.join(repoRoot, "output", "geometry-run-fit-and-conflicts.png"), fullPage: true });
  } finally { if (app) await app.close(); rmSync(profileDir, { recursive: true, force: true }); }
});

test("Editable live script merges drags, protects unsaved edits and resolves overlaps before Run", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-editable-live-"));
  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp(profileDir); app = launched.app; const { page } = launched;
    await resetStorage(page, "docked"); await clickFirstVisibleButton(page, "Geometry"); await openGeometryExtra(page, "geometry-open-olympiad");
    await app.evaluate(({ BrowserWindow }) => { const window = BrowserWindow.getAllWindows()[0]; window.unmaximize(); window.setContentSize(1500, 1000); });
    await openGeometryExtra(page, "geometry-open-script-workspace");
    const workspace = page.getByTestId("geometry-script-workspace");
    await workspace.getByRole("button", { name: "Live scene source", exact: true }).click();
    const live = workspace.getByRole("textbox", { name: "Live scene source", exact: true });
    await expect(live).toBeEditable();
    const currentB = await scenePoint(page, "B");
    const withNotes = (await live.inputValue()).replace("point B -1.4 -0.7 0", "point B -1.35 -0.7 0") + "\n# unsaved proof note";
    await live.fill(withNotes); await expect(workspace.getByTestId("geometry-script-execution-status")).toHaveText("Unsaved live edits");
    expect(await scenePoint(page, "B")).toEqual(currentB);
    const drag = async (id: string) => {
      const handle = (await page.getByTestId(`geometry-detail-vertex-${id}`).boundingBox())!;
      const original = await scenePoint(page, id);
      await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2); await page.mouse.down();
      await page.mouse.move(handle.x + handle.width / 2 - 7, handle.y + handle.height / 2 - 4, { steps: 4 });
      await expect.poll(() => scenePoint(page, id)).not.toEqual(original);
      await expect(live).toHaveValue(/# unsaved proof note/); await page.mouse.up();
    };
    await drag("A"); await drag("C");
    await expect(live).toHaveValue(/point B -1\.35 -0\.7 0/);
    await expect(workspace.getByTestId("geometry-script-live-conflict")).toHaveCount(0);
    const merged = await live.inputValue(); await live.press("Control+Enter");
    await expect(workspace.getByTestId("geometry-script-execution-status")).toHaveText("Run applied");
    await expect.poll(() => scenePoint(page, "B")).toEqual([-1.35, -0.7, 0]); await expect(live).toHaveValue(merged);
    const invalid = merged + "\nunknown-live-command";
    await live.fill(invalid); await live.press("Control+Enter");
    await expect(workspace.getByTestId("geometry-script-execution-status")).toContainText("Run failed");
    await expect(live).toHaveValue(invalid); expect(await scenePoint(page, "B")).toEqual([-1.35, -0.7, 0]);
    await live.fill(merged);
    const sceneA = await scenePoint(page, "A"), editedA = [sceneA[0] + .04, sceneA[1], sceneA[2]];
    await live.fill(merged.replace(/^point A .*$/m, `point A ${editedA.join(" ")}`));
    await drag("A");
    const conflict = workspace.getByTestId("geometry-script-live-conflict"); await expect(conflict).toBeVisible();
    await expect(live).toHaveValue(new RegExp(`point A ${String(editedA[0]).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
    await expect(workspace.getByRole("button", { name: "Run script → scene", exact: true })).toBeDisabled();
    const draggedA = await scenePoint(page, "A"); await live.press("Control+Enter"); expect(await scenePoint(page, "A")).toEqual(draggedA);
    await conflict.getByRole("button", { name: "Keep my edits", exact: true }).click(); await live.press("Control+Enter");
    await expect.poll(() => scenePoint(page, "A")).toEqual(editedA); await expect(live).toHaveValue(/# unsaved proof note/);
    const nextEdit = (await live.inputValue()).replace(/^point A .*$/m, `point A ${editedA[0] + .03} ${editedA[1]} 0`) + "\n# second pending note";
    await live.fill(nextEdit); await drag("A");
    const latestA = await scenePoint(page, "A");
    await conflict.getByRole("button", { name: "Use scene changes", exact: true }).click();
    await expect(conflict).toHaveCount(0); await expect(live).toHaveValue(/# second pending note/);
    expect((await live.inputValue()).split("\n").find(line => line.startsWith("point A "))).toBe(`point A ${latestA.join(" ")}`);
    const pending = (await live.inputValue()) + "\n# retained across reload"; await live.fill(pending);
    await page.getByRole("button", { name: "Task", exact: true }).click(); await openGeometryExtra(page, "geometry-open-script-workspace");
    await expect(live).toHaveValue(pending);
    await page.reload();
    await expect(page.getByRole("heading", { name: /^math3d$/i, level: 1 })).toBeVisible();
    await clickFirstVisibleButton(page, "Geometry"); await openGeometryExtra(page, "geometry-open-olympiad"); await openGeometryExtra(page, "geometry-open-script-workspace");
    const restore = workspace.getByRole("button", { name: "Restore recovered draft", exact: true });
    if (await restore.isVisible()) await restore.click();
    await expect(live).toHaveValue(/# retained across reload/);
    await page.screenshot({ path: path.join(repoRoot, "output", "geometry-editable-live-script.png"), fullPage: true });
  } finally { if (app) await app.close(); rmSync(profileDir, { recursive: true, force: true }); }
});

test("Docked Olympiad editor follows live vertex edits and preserves both editable versions across placements", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-docked-script-"));
  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp(profileDir); app = launched.app;
    const { page } = launched;
    await resetStorage(page, "docked"); await clickFirstVisibleButton(page, "Geometry"); await openGeometryExtra(page, "geometry-open-olympiad");
    await app.evaluate(({ BrowserWindow }) => { const window = BrowserWindow.getAllWindows()[0]; window.unmaximize(); window.setContentSize(1500, 1000); });
    await openGeometryExtra(page, "geometry-open-script-workspace");
    const dock = page.getByTestId("geometry-script-dock-host"), workspace = page.getByTestId("geometry-script-workspace");
    await expect(dock).toBeVisible(); await expect(dock.getByTestId("geometry-script-workspace")).toBeVisible();
    await expect(workspace).toHaveCount(1);
    const editor = workspace.getByRole("textbox", { name: "Editable scene script draft", exact: true });
    const draft = `${await editor.inputValue()}\n# pending authored comments`;
    await editor.fill(draft);
    await workspace.getByRole("button", { name: "Live scene source", exact: true }).click();
    const live = workspace.getByRole("textbox", { name: "Live scene source", exact: true });
    await expect(live).toBeEditable();
    await expect(workspace.getByTestId("geometry-script-execution-status")).toHaveText("Following scene");
    await expect(workspace.getByRole("button", { name: "Run script → scene", exact: true })).toBeEnabled();
    const sourceBefore = await live.inputValue(), before = await canvasFingerprint(page, "geometry-diagram-overview");
    await workspace.getByRole("tab", { name: "Checks (1/1)", exact: true }).click();
    const checks = workspace.getByRole("tabpanel");
    await expect(checks).toContainText("Checks for the displayed scene");
    await expect(checks).toContainText("Residual");
    const a = (await page.getByTestId("geometry-detail-vertex-A").boundingBox())!;
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down();
    await page.mouse.move(a.x + a.width / 2 - 15, a.y + a.height / 2 - 10, { steps: 6 });
    await expect(live).not.toHaveValue(sourceBefore);
    await expect(page.getByTestId("geometry-detail-checks")).toContainText("Dragging A");
    await expect.poll(() => canvasFingerprint(page, "geometry-diagram-overview")).not.toBe(before);
    await expect(workspace.getByRole("tab", { name: "Checks (1/1)", exact: true })).toHaveAttribute("aria-selected", "true");
    await page.mouse.up();
    await workspace.getByRole("button", { name: "Scene → script", exact: true }).click();
    const snapshot = workspace.getByRole("textbox", { name: "Editable scene snapshot", exact: true });
    const snapshotText = `${await snapshot.inputValue()}\n# edited snapshot retained`;
    await snapshot.fill(snapshotText);
    await workspace.getByRole("button", { name: "Viewport", exact: true }).click();
    await expect(page.getByTestId("geometry-script-viewport-panel")).toBeVisible();
    await expect(snapshot).toHaveValue(snapshotText);
    await page.getByRole("button", { name: "Dock beside scene", exact: true }).click();
    await expect(dock).toBeVisible(); await expect(snapshot).toHaveValue(snapshotText);
    await workspace.getByRole("button", { name: "Authored draft", exact: true }).click();
    await expect(editor).toHaveValue(draft);
    await workspace.getByRole("button", { name: "Live scene source", exact: true }).click();
    await expect(live).not.toHaveValue(draft);
    const dockBox = (await dock.boundingBox())!, sceneBox = (await page.getByTestId("geometry-viewer-panel").boundingBox())!;
    expect(dockBox.x + dockBox.width).toBeLessThanOrEqual(sceneBox.x);
    expect((await live.boundingBox())!.height).toBeGreaterThan(160);
    await page.screenshot({ path: path.join(repoRoot, "output", "geometry-docked-live-scene-script.png"), fullPage: true });
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1100, 1100));
    await expect(live).toBeVisible(); await expect(page.getByTestId("geometry-diagram-detail")).toBeVisible();
    expect((await live.boundingBox())!.height).toBeGreaterThan(100);
    await page.screenshot({ path: path.join(repoRoot, "output", "geometry-docked-scene-script-narrow.png"), fullPage: true });
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(900, 1000));
    await expect(live).toBeInViewport({ ratio: .25 });
    await expect(page.getByTestId("geometry-diagram-overview")).toBeInViewport({ ratio: .25 });
    expect((await live.boundingBox())!.height).toBeGreaterThan(100);
    await expect.poll(() => countConstructionPixels(page)).toBeGreaterThan(300);
    await page.screenshot({ path: path.join(repoRoot, "output", "geometry-docked-scene-script-stacked.png"), fullPage: true });
  } finally { if (app) await app.close(); rmSync(profileDir, { recursive: true, force: true }); }
});

test("Docked procedural scripting keeps errors above the editor and captures direct object moves as an editable copy", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-docked-procedural-"));
  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp(profileDir); app = launched.app; const { page } = launched;
    await resetStorage(page, "docked"); await clickFirstVisibleButton(page, "Geometry");
    const expand = page.getByTestId("geometry-mode-workflow-expand"); if (await expand.isVisible()) await expand.click();
    await page.getByTestId("geometry-mode-procedural").click(); await openGeometryExtra(page, "geometry-open-script-workspace");
    const workspace = page.getByTestId("geometry-script-workspace"), editor = page.getByTestId("geometry-procedural-script-editor");
    const draft = "# authored comment\nclear\nadd box as b x=-2\nadd sphere as s x=2";
    await editor.fill(draft.replace("clear\n", "clears\n"));
    await workspace.getByRole("button", { name: "Run script → scene", exact: true }).click();
    await expect(workspace.getByRole("alert")).toContainText("unknown command 'clears'");
    await expect(editor).toBeFocused();
    expect((await workspace.getByRole("alert").boundingBox())!.y).toBeLessThan((await editor.boundingBox())!.y);
    await editor.fill(draft); await editor.press("Control+Enter");
    await expect.poll(() => readStats(page)).toEqual({ objects: 2, visible: 2 });
    await workspace.getByRole("button", { name: "Live scene source", exact: true }).click();
    const live = workspace.getByRole("textbox", { name: "Live scene source", exact: true });
    const controls = page.getByTestId("geometry-object-quick-controls");
    await controls.getByRole("combobox", { name: "Scene object to move", exact: true }).selectOption("b");
    await controls.getByRole("spinbutton", { name: "Selected object position x", exact: true }).fill("4");
    await expect(live).toHaveValue(/add box as b[^\n]* x=4 /);
    await workspace.getByRole("button", { name: "Scene → script", exact: true }).click();
    await expect(workspace.getByRole("textbox", { name: "Editable scene snapshot", exact: true })).toHaveValue(/add box as b[^\n]* x=4 /);
    await workspace.getByRole("button", { name: "Authored draft", exact: true }).click(); await expect(editor).toHaveValue(draft);
    await expect(workspace).toHaveCount(1);
  } finally { if (app) await app.close(); rmSync(profileDir, { recursive: true, force: true }); }
});

test("Restored Olympiad construction stays connected to the viewer across workspace switches", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-olympiad-restore-"));
  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp(profileDir); app = launched.app;
    const { page } = launched;
    await resetStorage(page); await clickFirstVisibleButton(page, "Geometry");
    await openGeometryExtra(page, "geometry-open-olympiad");
    const problem = page.getByRole("combobox", { name: "Olympiad problem", exact: true });
    await problem.selectOption("om78-2");
    await expect(page.getByTestId("geometry-olympiad-status")).toContainText("7/7");
    await page.getByTestId("geometry-mode-workflow-expand").click();
    await page.getByTestId("geometry-mode-procedural").click();
    await openGeometryExtra(page, "geometry-open-olympiad");
    await expect(problem).toHaveValue("om78-2");
    await page.getByRole("button", { name: "Build", exact: true }).click();
    // The local problem panel can look correct while the parent viewer has lost its scene.
    await expect(page.getByTestId("geometry-mode-workflow")).toBeHidden();
    const viewer = page.getByTestId("geometry-viewer-panel").getByTestId("surface-viewer-canvas-host");
    await expect(viewer).toHaveAttribute("data-rendered-mesh-count", "0");
    await expect(page.getByTestId("geometry-scene-stats")).toContainText("7 points");
    await page.getByTestId("geometry-mode-workflow-expand").click();
    await page.getByTestId("geometry-mode-procedural").click();
    await openGeometryExtra(page, "geometry-open-olympiad");
    await page.getByRole("button", { name: "Build", exact: true }).click();
    await expect(page.getByTestId("geometry-mode-workflow")).toBeHidden();
    await expect(viewer).toHaveAttribute("data-rendered-mesh-count", "0");
    await expect(page.getByTestId("geometry-scene-stats")).toContainText("7 points");
    await page.screenshot({ path: path.join(repoRoot, "output", "geometry-olympiad-restored-viewer.png"), fullPage: true });
  } finally { if (app) await app.close(); rmSync(profileDir, { recursive: true, force: true }); }
});

test("Geometry can place the editor in the viewport and move one of two objects", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-script-overlay-"));
  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp(profileDir);
    app = launched.app;
    const { page } = launched;
    await resetStorage(page);
    await clickFirstVisibleButton(page, "Geometry");
    const expand = page.getByTestId("geometry-mode-workflow-expand");
    if (await expand.isVisible()) await expand.click();
    if (await page.getByTestId("geometry-mode-workflow-expand").isVisible()) await page.getByTestId("geometry-mode-workflow-expand").click();
    await page.getByTestId("geometry-mode-procedural").click();
    await openGeometryExtra(page, "geometry-open-script-workspace");
    const workspace = page.getByTestId("geometry-script-workspace");
    const editor = page.getByTestId("geometry-procedural-script-editor");
    const source = workspace.getByRole("textbox", { name: "Current geometry scene script", exact: true, includeHidden: true });
    const authored = "# two separate objects\nclear\nadd box as left width=1 x=-2\nadd sphere as right radius=1 x=2\nselect left";
    await editor.fill(authored);
    await workspace.getByRole("button", { name: "Run script → scene", exact: true }).click();
    await expect.poll(() => readStats(page)).toEqual({ objects: 2, visible: 2 });
    await workspace.getByRole("button", { name: "Scene → script", exact: true }).click();
    const snapshot = `${await editor.inputValue()}\n# retain snapshot edits while docking`;
    await editor.fill(snapshot);
    await workspace.getByRole("button", { name: "Viewport", exact: true }).click();
    const host = page.getByTestId("geometry-script-viewport-host");
    const panel = page.getByTestId("geometry-script-viewport-panel");
    await expect(host.getByTestId("geometry-script-workspace")).toBeVisible();
    expect((await host.boundingBox())!.height).toBeGreaterThan(180);
    await expect(workspace).toHaveCount(1);
    await expect(editor).toHaveValue(snapshot);
    await panel.getByRole("button", { name: "Collapse script editor", exact: true }).click();
    await expect(editor).toBeHidden();
    await panel.getByRole("button", { name: "Expand script editor", exact: true }).click();
    await expect(editor).toHaveValue(snapshot);
    const beforeDrag = await panel.boundingBox();
    const handle = await panel.getByRole("button", { name: "Move script editor", exact: true }).boundingBox();
    await page.mouse.move(handle!.x + handle!.width / 2, handle!.y + handle!.height / 2);
    await page.mouse.down();
    await page.mouse.move(handle!.x + handle!.width / 2 + 25, handle!.y + handle!.height / 2 + 15, { steps: 4 });
    await page.mouse.up();
    await expect.poll(async () => (await panel.boundingBox())!.x).toBeGreaterThan(beforeDrag!.x);

    const controls = page.getByTestId("geometry-object-quick-controls");
    const pick = controls.getByRole("combobox", { name: "Scene object to move", exact: true });
    await pick.selectOption("left");
    await controls.getByRole("button", { name: "Move selected object", exact: true }).click();
    await expect(controls.getByRole("button", { name: "Move selected object", exact: true })).toHaveAttribute("aria-pressed", "true");
    const sphereBefore = (await source.inputValue()).split("\n").find(line => line.startsWith("add sphere as right"));
    await controls.getByRole("spinbutton", { name: "Selected object position x", exact: true }).fill("5");
    await expect(source).toHaveValue(/add box as left[^\n]* x=5 /);
    expect((await source.inputValue()).split("\n").find(line => line.startsWith("add sphere as right"))).toBe(sphereBefore);
    const boxAfter = (await source.inputValue()).split("\n").find(line => line.startsWith("add box as left"));
    await pick.selectOption("right");
    await controls.getByRole("spinbutton", { name: "Selected object position y", exact: true }).fill("3");
    await expect(source).toHaveValue(/add sphere as right[^\n]* y=3 /);
    expect((await source.inputValue()).split("\n").find(line => line.startsWith("add box as left"))).toBe(boxAfter);
    await expect(editor).toHaveValue(snapshot);
    await panel.getByRole("button", { name: "Dock in sidebar", exact: true }).click();
    await expect(page.getByTestId("geometry-left-panel").getByTestId("geometry-script-workspace")).toBeVisible();
    await expect(editor).toHaveValue(snapshot);
    await workspace.getByRole("button", { name: "Authored draft", exact: true }).click();
    await expect(editor).toHaveValue(authored);
    await openGeometryExtra(page, "geometry-script-viewport-toggle");
    await expect(panel).toBeVisible();
    await expect(editor).toHaveValue(authored);
    await page.screenshot({ path: path.join(repoRoot, "output", "geometry-script-viewport-and-object-move.png"), fullPage: true });
  } finally {
    if (app) await app.close();
    rmSync(profileDir, { recursive: true, force: true });
  }
});

test("Geometry shares script capture and execution across native scene modes without losing drafts", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-general-script-"));
  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp(profileDir);
    app = launched.app;
    const { page } = launched;
    await resetStorage(page);
    await clickFirstVisibleButton(page, "Geometry");
    const openScript = async () => {
      await openGeometryExtra(page, "geometry-open-script-workspace");
      await expect(page.getByTestId("geometry-script-workspace")).toBeVisible();
    };
    const chooseMode = async (mode: string) => {
      const expand = page.getByTestId("geometry-mode-workflow-expand");
      if (await expand.isVisible()) await expand.click();
      await page.getByTestId(`geometry-mode-${mode}`).click();
      await openScript();
      await expect(page.getByTestId(`geometry-mode-${mode}`)).toHaveAttribute("aria-pressed", "true");
    };
    const workspace = page.getByTestId("geometry-script-workspace");
    const editor = () => workspace.locator("textarea").first();
    const run = () => workspace.getByRole("button", { name: "Run script → scene", exact: true }).click();
    const capture = () => workspace.getByRole("button", { name: "Scene → script", exact: true }).click();
    const draft = () => workspace.getByRole("button", { name: "Authored draft", exact: true }).click();

    await chooseMode("procedural");
    const proceduralDraft = `${PROCEDURAL_SCENE_SCRIPT_ROUND_TRIP_FIXTURE}\n# retain procedural comments`;
    await editor().fill(proceduralDraft);
    await run();
    await expect.poll(() => readStats(page)).toEqual({ objects: 3, visible: 2 });
    await capture();
    await expect(workspace).toContainText("Your authored draft is retained");
    const snapshotSource = await editor().inputValue();
    await editor().fill(snapshotSource.replace(/^clear$/m, "clears"));
    await expect(workspace.getByTestId("geometry-script-execution-status")).toHaveText("Syntax error · line 3");
    await run();
    await expect(workspace.getByTestId("geometry-script-execution-status")).toHaveText("Run failed · line 3");
    await expect(workspace.getByRole("alert")).toContainText("unknown command 'clears'");
    await expect(editor()).toHaveAttribute("aria-invalid", "true");
    await expect(editor()).toBeFocused();
    await expect.poll(() => editor().evaluate(input => {
      const field = input as HTMLTextAreaElement;
      return field.value.slice(field.selectionStart, field.selectionEnd);
    })).toBe("clears");
    const alertBounds = await workspace.getByRole("alert").boundingBox();
    const editorBounds = await editor().boundingBox();
    expect(alertBounds!.y + alertBounds!.height).toBeLessThan(editorBounds!.y);
    await expect.poll(() => readStats(page)).toEqual({ objects: 3, visible: 2 });
    await editor().fill(snapshotSource);
    await expect(workspace.getByRole("alert")).toHaveCount(0);
    await editor().fill((await editor().inputValue()).replace("width=2.75", "width=4.25"));
    await run();
    await expect(workspace.getByTestId("geometry-script-execution-status")).toHaveText("Run applied");
    await draft();
    await expect(editor()).toHaveValue(proceduralDraft);
    await expect(workspace.getByRole("textbox", { name: "Current geometry scene script", exact: true, includeHidden: true })).toHaveValue(/width=4.25/);
    await editor().fill("set box_alpha width=9\nadd sphere as broken radius=invalid");
    await run();
    await expect(workspace.getByRole("alert")).toContainText("invalid number");
    await workspace.getByRole("button", { name: "Go to line 2", exact: true }).click();
    await expect.poll(() => editor().evaluate(input => (input as HTMLTextAreaElement).selectionStart)).toBe(22);
    await expect(workspace.getByRole("textbox", { name: "Current geometry scene script", exact: true, includeHidden: true })).toHaveValue(/width=4.25/);
    await editor().fill(proceduralDraft);

    await chooseMode("scratch");
    await expect(workspace).toContainText("Construction commands");
    const scratchDraft = "point A 0 0 0\npoint B 2 0 0\nline A B as AB\n# retain scratch comments";
    await editor().fill(scratchDraft);
    await run();
    await expect(workspace).toContainText("Applied 3 construction objects");
    await capture();
    await editor().fill((await editor().inputValue()).replace("point A 0 0 0", "point A 0 1 0"));
    await run();
    await draft();
    await expect(editor()).toHaveValue(scratchDraft);
    await expect(workspace.getByRole("textbox", { name: "Current scene script", exact: true, includeHidden: true })).toHaveValue(/point A 0 1 0/);
    await editor().fill("point A 0 0 0\nline A missing as broken");
    await run();
    await expect(workspace.getByRole("alert")).toBeVisible();
    await expect(workspace.getByRole("textbox", { name: "Current scene script", exact: true, includeHidden: true })).toHaveValue(/point A 0 1 0/);
    await editor().fill(scratchDraft);

    await chooseMode("demo");
    await expect(workspace).toContainText("Scene JSON");
    const demoDraft = '{"points":[{"id":"demo_point","x":1,"y":2,"z":0}]}';
    await editor().fill(demoDraft);
    await run();
    await expect(workspace).toContainText("Applied demo scene source");
    await capture();
    await editor().fill((await editor().inputValue()).replace('"x": 1', '"x": 3'));
    await run();
    await draft();
    await expect(editor()).toHaveValue(demoDraft);
    await expect(workspace.getByRole("textbox", { name: "Current demo scene source", exact: true, includeHidden: true })).toHaveValue(/"x": 3/);
    await editor().fill('{"points":[{"x":0}]}');
    await run();
    await expect(workspace.getByRole("alert")).toContainText("Invalid points");
    await expect(workspace.getByRole("textbox", { name: "Current demo scene source", exact: true, includeHidden: true })).toHaveValue(/"x": 3/);
    await editor().fill(demoDraft);

    await chooseMode("workbook");
    const workbookDraft = "point W 4 5 0\n# workbook-specific draft";
    await editor().fill(workbookDraft);
    await run();
    await expect(workspace).toContainText("Applied 1 construction objects");
    await chooseMode("scratch");
    await expect(editor()).toHaveValue(scratchDraft);
    await chooseMode("workbook");
    await expect(editor()).toHaveValue(workbookDraft);
    await chooseMode("demo");
    await expect(editor()).toHaveValue(demoDraft);
    await chooseMode("procedural");
    await expect(editor()).toHaveValue(proceduralDraft);
  } finally {
    if (app) await app.close();
    rmSync(profileDir, { recursive: true, force: true });
  }
});
