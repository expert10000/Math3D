import { chooseGeometryOrientation, fitGeometryViewport, openGeometryInspectorAdvancedTab, setGeometryViewportQuality } from "./helpers/geometryViewportControls";
import { clickGeometryControl, geometryControl } from "../helpers/geometryControl";
import { expect, test, type Page } from "@playwright/test";
import type { ElectronApplication } from "playwright";
import { mkdtempSync, rmSync } from "node:fs";
import { PNG } from "pngjs";
import os from "node:os";
import path from "node:path";
import { launchRepoElectron } from "./helpers/electronLauncher";
import { runContextualActionFlow, runContextualObjectModeCheck } from "./helpers/contextualToolbar";
import { contextualSelectionLabelPatterns } from "./helpers/contextualSelectionLabels";
import { expectViewerControlsResponsiveLayout } from "./helpers/viewerControlsLayout";
import { pointGrid, surfaceViewerPickBox } from "./helpers/viewerPicking";

const repoRoot = path.resolve(__dirname, "..", "..");
const COMPUTE_ENGINE_FIRST_LAUNCH_KEY = "math3d.computeEngines.firstLaunchSeen";
const GEOMETRY_CONSTRUCT_PANEL_KEY = "math3d.ui.geometryConstructPanel.v1";

type PickMode = "object" | "face" | "edge" | "vertex";
type EdgePickCandidate = {
  edgeLabel: string;
  objectId: string;
  vertices: [number, number];
};

const launchApp = async (profileDir: string): Promise<{ app: ElectronApplication; page: Page }> => {
  const launchEnv: Record<string, string | undefined> = {
    ...process.env,
    APPDATA: profileDir,
    LOCALAPPDATA: profileDir,
    ELECTRON_ENABLE_LOGGING: "1",
    MATH3D_E2E: "1",
  };
  delete launchEnv.ELECTRON_RUN_AS_NODE;

  const app = await launchRepoElectron({
    args: ["."],
    cwd: repoRoot,
    env: launchEnv,
  });
  const page = await app.firstWindow();
  await page.waitForLoadState("domcontentloaded");
  await expect(page.getByRole("heading", { name: /^math3d$/i, level: 1 })).toBeVisible();
  return { app, page };
};

const resetStorage = async (page: Page) => {
  await page.evaluate((firstLaunchKey) => {
    localStorage.clear();
    localStorage.setItem(firstLaunchKey, "1");
  }, COMPUTE_ENGINE_FIRST_LAUNCH_KEY);
  await page.reload();
  await page.waitForLoadState("domcontentloaded");
  await expect(page.getByRole("heading", { name: /^math3d$/i, level: 1 })).toBeVisible();
};

const removeProfileDir = async (profileDir: string) => {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    try {
      rmSync(profileDir, { recursive: true, force: true });
      return;
    } catch (error) {
      if (attempt === 9) {
        console.warn(`Unable to remove temporary profile ${profileDir}:`, error);
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
    }
  }
};

const clickFirstVisibleButton = async (page: Page, name: string | RegExp) => {
  const buttons = page.getByRole("button", typeof name === "string" ? { name, exact: true } : { name });
  const count = await buttons.count();
  for (let i = 0; i < count; i += 1) {
    const button = buttons.nth(i);
    if (!(await button.isVisible().catch(() => false))) continue;
    await button.click();
    return;
  }
  throw new Error(`Visible button not found: ${String(name)}`);
};

const findFirstVisibleButton = async (page: Page, name: string | RegExp) => {
  const buttons = page.getByRole("button", typeof name === "string" ? { name, exact: true } : { name });
  const count = await buttons.count();
  for (let i = 0; i < count; i += 1) {
    const button = buttons.nth(i);
    if (await button.isVisible().catch(() => false)) return button;
  }
  return null;
};

const selectConstructPanelTab = async (
  page: Page,
  tabId: "create" | "edit" | "relations" | "measure" | "tree" | "inspect"
) => {
  const tab = await geometryControl(page, `geometry-construct-panel-tab-${tabId}`);
  await expect(tab).toBeVisible();
  await tab.click();
  await expect(tab).toHaveAttribute("aria-pressed", "true");
};

const collapseGeometryTasks = async (page: Page) => {
  const browse = page.getByTestId("geometry-journey-browse");
  if ((await browse.getAttribute("aria-expanded")) === "true") await browse.click();
};

const configureGeometryViewerForConstructionPicking = async (page: Page) => {
  const moveButtons = page.getByRole("button", { name: "Move", exact: true });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const moveCount = await moveButtons.count();
    let clicked = false;
    for (let i = 0; i < moveCount; i += 1) {
      const button = moveButtons.nth(i);
      if (!(await button.isVisible().catch(() => false))) continue;
      if ((await button.getAttribute("aria-pressed").catch(() => null)) === "true") {
        await button.click();
        clicked = true;
        break;
      }
    }
    if (!clicked) break;
    await page.waitForTimeout(100);
  }
  await expect.poll(async () => {
    const moveCount = await moveButtons.count();
    for (let i = 0; i < moveCount; i += 1) {
      const button = moveButtons.nth(i);
      if (!(await button.isVisible().catch(() => false))) continue;
      if ((await button.getAttribute("aria-pressed").catch(() => null)) === "true") return false;
    }
    return true;
  }).toBe(true);

  const showControls = page.getByRole("button", { name: "Show viewer controls" });
  if (await showControls.isVisible().catch(() => false)) {
    await showControls.click();
  }

  const modeControl = page.getByTestId("geometry-viewer-controls-mode");
  await expect(modeControl).toHaveCount(1);
  await expect(modeControl).toBeVisible();
  if ((await modeControl.getAttribute("data-mode").catch(() => null)) !== "normal") {
    await page.getByTestId("geometry-viewer-controls-mode-button").click();
    await page.getByTestId("geometry-viewer-controls-mode-normal").click();
  }
  await expect(modeControl).toHaveAttribute("data-mode", "normal");
};

const openProceduralGeometry = async (page: Page, quickAddId = "torus") => {
  await clickFirstVisibleButton(page, "Geometry");
  await expect(page.getByTestId("geometry-primary-navigation")).toBeVisible();
  if (await page.getByTestId("geometry-mode-workflow-expand").isVisible()) await page.getByTestId("geometry-mode-workflow-expand").click();
  await clickGeometryControl(page, "geometry-mode-procedural");
  await expect(page.getByTestId("geometry-scene-stats")).toBeVisible();
  const quickAdd = page.getByTestId(`geometry-gallery-card-${quickAddId}`);
  await expect(quickAdd).toBeVisible();
  await quickAdd.dblclick();
  await expect(page.getByTestId("geometry-inspector-summary")).toHaveAttribute("data-phase", "selected");
};

const selectPickMode = async (page: Page, mode: PickMode) => {
  await openGeometryInspectorAdvancedTab(page, "selection");
  await page.getByTestId(`geometry-pick-mode-${mode}`).click();
  await expect(page.getByTestId(`geometry-pick-mode-${mode}`)).toHaveAttribute("aria-pressed", "true");
};

const selectContextOrInspectorPickMode = async (page: Page, mode: PickMode) => {
  const contextButton = page.getByTestId(`geometry-context-pick-${mode}`);
  if (await contextButton.isVisible().catch(() => false)) {
    await contextButton.click();
    await expect(contextButton).toHaveAttribute("aria-pressed", "true");
    return;
  }
  await selectPickMode(page, mode);
};

const clickViewerUntilSelectionLabel = async (page: Page, mode: PickMode, pattern: RegExp) => {
  await selectPickMode(page, mode);
  const label = page.getByTestId("geometry-context-selection-label");
  if (pattern.test(await label.innerText().catch(() => ""))) return;

  const pickBox = await surfaceViewerPickBox(page);
  for (const point of pointGrid(pickBox)) {
    await page.mouse.click(point.x, point.y);
    if (pattern.test(await label.innerText().catch(() => ""))) return;
  }
  throw new Error(`Unable to commit ${mode} pick with visible selection label after canvas clicks`);
};

const commitDeterministicGeometryPick = async (
  page: Page,
  mode: PickMode,
  options: { useContextOrInspectorMode?: boolean } = {}
) => {
  if (options.useContextOrInspectorMode) {
    await selectContextOrInspectorPickMode(page, mode);
  } else {
    await selectPickMode(page, mode);
  }
  const result = await page.evaluate((kind) => {
    const picker = (window as Window & {
      __MATH3D_E2E_GEOMETRY_PICK__?: {
        commitGeometryPick: (request: { kind: PickMode }) => { ok: boolean; error?: string };
      };
    }).__MATH3D_E2E_GEOMETRY_PICK__;
    return picker?.commitGeometryPick({ kind });
  }, mode);
  expect(result?.ok, result?.error ?? "Deterministic geometry picker is unavailable.").toBe(true);
  await expect(page.getByTestId("geometry-pick-committed-entity")).toContainText(mode);
  await expect(page.getByTestId("geometry-pick-committed-status")).toHaveText("valid");
};

const commitDeterministicEdgePickCandidate = async (page: Page): Promise<EdgePickCandidate> => {
  await commitDeterministicGeometryPick(page, "edge");
  const candidate = await readCommittedEdgeCandidate(page);
  if (!candidate) throw new Error("Deterministic edge pick did not produce a committed edge candidate.");
  return candidate;
};

const parseEdgeVertices = (edgeLabel: string): [number, number] | null => {
  const match = edgeLabel.match(/\[(\d+),\s*(\d+)\]/);
  if (!match) return null;
  return [Number(match[1]), Number(match[2])];
};

const readCommittedEdgeCandidate = async (page: Page): Promise<EdgePickCandidate | null> => {
  const entity = (await page.getByTestId("geometry-pick-committed-entity").innerText()).toLowerCase();
  const status = (await page.getByTestId("geometry-pick-committed-status").innerText()).trim();
  if (!entity.includes("edge") || status !== "valid") return null;

  const edgeLabel = (await page.getByTestId("geometry-pick-edge").innerText()).trim();
  const vertices = parseEdgeVertices(edgeLabel);
  if (!vertices) return null;

  const objectId = (await page.getByTestId("geometry-pick-committed-object").getAttribute("data-object-id"))?.trim() ?? "";
  if (!objectId) return null;

  return { edgeLabel, objectId, vertices };
};

const extendCommittedEdge = async (page: Page, candidate: EdgePickCandidate) => {
  await expect(page.getByTestId("geometry-pick-committed-entity")).toContainText("edge");
  await expect(page.getByTestId("geometry-pick-committed-status")).toHaveText("valid");
  await expect(page.getByTestId("geometry-pick-edge")).toHaveText(candidate.edgeLabel);
  await expect(page.getByTestId("geometry-pick-committed-object")).toHaveAttribute("data-object-id", candidate.objectId);
  await openGeometryInspectorAdvancedTab(page, "actions");
  await clickFirstVisibleButton(page, /^Extend$/);
  await openGeometryInspectorAdvancedTab(page, "selection");
};

const selectValue = async (page: Page, testId: string) =>
  page.getByTestId(testId).evaluate((element) => (element as HTMLSelectElement).value);

const isDetailsOpen = async (page: Page, testId: string) =>
  page.getByTestId(testId).evaluate((element) => (element as HTMLDetailsElement).open);

const linePairSourceIds = async (page: Page) =>
  page
    .getByTestId("geometry-line-pair-source-a")
    .locator("option")
    .evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value).filter(Boolean));

test("Geometry pick readout commits object, face, edge, and vertex modes", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-pick-"));
  let app: ElectronApplication | null = null;

  try {
    const launched = await launchApp(profileDir);
    app = launched.app;
    const page = launched.page;

    await resetStorage(page);
    await openProceduralGeometry(page);
    await clickGeometryControl(page, "geometry-workflow-step-transform");
    await expect(page.getByTestId("geometry-workflow-step-transform")).toHaveAttribute("aria-current", "step");

    await commitDeterministicGeometryPick(page, "object");
    await expect(page.getByTestId("geometry-pick-committed-entity")).toContainText("object");
    await expect(page.getByTestId("geometry-pick-object-id")).not.toHaveText("");
    await expect(page.getByTestId("geometry-pick-committed-type")).not.toHaveText("n/a");
    await page.getByTestId("geometry-right-panel-tab-properties").click();
    await expect(page.getByTestId("geometry-properties-selected-object")).toBeVisible();
    await expect(page.getByTestId("geometry-properties-mesh")).toBeVisible();
    await openGeometryInspectorAdvancedTab(page, "actions");
    await expect(page.getByTestId("geometry-context-actions-panel")).toBeVisible();
    await openGeometryInspectorAdvancedTab(page, "selection");
    await expect(page.getByTestId("unified-selection-semantic-entity")).toContainText("body:");
    await expect(page.getByTestId("unified-selection-scene-source")).toContainText("geometry:");

    await commitDeterministicGeometryPick(page, "face");
    await expect(page.getByTestId("geometry-pick-committed-entity")).toContainText("face");
    await expect(page.getByTestId("geometry-pick-face")).not.toContainText("n/a");
    await expect(page.getByTestId("geometry-pick-world-point")).not.toContainText("none");

    await commitDeterministicGeometryPick(page, "edge");
    await expect(page.getByTestId("geometry-pick-committed-entity")).toContainText("edge");
    await expect(page.getByTestId("geometry-pick-edge")).not.toContainText("n/a");

    await commitDeterministicGeometryPick(page, "vertex");
    await expect(page.getByTestId("geometry-pick-committed-entity")).toContainText("vertex");
    await expect(page.getByTestId("geometry-pick-vertex")).not.toContainText("n/a");
  } finally {
    if (app) await app.close().catch(() => undefined);
    await removeProfileDir(profileDir);
  }
});

for (const mode of ["face", "edge", "vertex"] as const) {
  test(`Geometry Draft shows hovered and multiple selected sphere ${mode} picks`, async ({}, testInfo) => {
    const profileDir = mkdtempSync(path.join(os.tmpdir(), `math3d-e2e-${mode}-highlight-`));
    let app: ElectronApplication | null = null;
    try {
      const launched = await launchApp(profileDir);
      app = launched.app;
      const { page } = launched;
      await resetStorage(page);
      // Roomy desktop fixture for genuine pixel/pointer acceptance, not compact-layout testing.
      await page.setViewportSize({ width: 1680, height: 1100 });
      await openProceduralGeometry(page, "sphere");
      await collapseGeometryTasks(page);
      await configureGeometryViewerForConstructionPicking(page);
      await fitGeometryViewport(page);
      await setGeometryViewportQuality(page, "Draft");
      await selectPickMode(page, mode);

      const tooltip = page.getByTestId("geometry-edge-hover-tooltip");
      const liveHover = page.getByTestId("geometry-live-hover-highlight");
      const hoverLabelPattern = mode === "edge" ? /^Sphere edge \[\d+,\s*\d+\]$/i : new RegExp(`^Sphere ${mode} #\\d+$`, "i");
      const hoverEntity = page.getByTestId("geometry-pick-hover").getByText(hoverLabelPattern);
      const box = await surfaceViewerPickBox(page);
      expect(box.width, "Sphere picking needs a usable canvas width").toBeGreaterThan(120);
      expect(box.height, "Sphere picking needs a usable canvas height below the toolbars").toBeGreaterThan(120);
      // Observe genuine canvas events only (no synthetic hover or application
      // state changes). If capture loses the hover, retain the evidence.
      const readPointerEvidence = await page.evaluateHandle(() => {
        const events: Array<{ type: string; x: number; y: number; time: number }> = [];
        for (const type of ["pointerenter", "pointermove", "pointerleave"]) {
          document.addEventListener(type, event => {
            if (!(event instanceof PointerEvent) || !event.isTrusted ||
                !(event.target instanceof HTMLCanvasElement) ||
                !event.target.closest('[data-testid="surface-viewer-canvas-host"]')) return;
            events.push({ type, x: event.clientX, y: event.clientY, time: performance.now() });
            if (events.length > 32) events.shift();
          }, true);
        }
        return events;
      });
      const idPattern = mode === "edge" ? /\[\d+,\s*\d+\]/ : /#\d+/;
      type CanvasBounds = { x: number; y: number; width: number; height: number };
      type RealPick = { x: number; y: number; id: string; canvas: CanvasBounds };
      const readCanvasBounds = async (): Promise<CanvasBounds> => {
        const canvas = await page.getByTestId("surface-viewer-canvas-host").locator("canvas").boundingBox();
        if (!canvas || canvas.width <= 0 || canvas.height <= 0) throw new Error("Missing live pick canvas bounds.");
        return canvas;
      };
      // The context toolbar may grow after committing a vertex, moving and
      // resizing the canvas. The viewer preserves camera pose/vertical FOV on
      // resize (camera.aspect changes), so reproject around the new canvas
      // center using the height ratio, rather than looking at a stale screen
      // coordinate. No pixel search, radius increase or color relaxation.
      const currentPickPoint = (pick: RealPick, canvas: CanvasBounds) => {
        const scale = canvas.height / pick.canvas.height;
        return {
          x: canvas.x + canvas.width / 2 + (pick.x - pick.canvas.x - pick.canvas.width / 2) * scale,
          y: canvas.y + canvas.height / 2 + (pick.y - pick.canvas.y - pick.canvas.height / 2) * scale,
        };
      };
      const findPick = async (previous?: RealPick): Promise<RealPick> => {
        const currentBox = await surfaceViewerPickBox(page);
        expect(currentBox.width).toBeGreaterThan(120);
        expect(currentBox.height).toBeGreaterThan(120);
        const canvas = await readCanvasBounds();
        const previousPoint = previous ? currentPickPoint(previous, canvas) : undefined;
        const candidates = pointGrid(currentBox).filter(point =>
          point.x > currentBox.x + 14 && point.x < currentBox.x + currentBox.width - 14 &&
          point.y > currentBox.y + 14 && point.y < currentBox.y + currentBox.height - 14);
        for (const point of candidates) {
          if (previousPoint && Math.hypot(previousPoint.x - point.x, previousPoint.y - point.y) < 40) continue;
          await page.mouse.move(point.x, point.y);
          if (mode !== "vertex") await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())));
          let id: string | undefined;
          try {
            await expect.poll(async () => {
              const label = mode === "vertex"
                ? await hoverEntity.textContent({ timeout: 100 }).catch(() => null)
                : await liveHover.getAttribute("data-pick-label", { timeout: 100 }).catch(() => null);
              id = label?.match(idPattern)?.[0];
              return !!id && id !== previous?.id;
            }, { timeout: 360, intervals: [70, 100] }).toBe(true);
          } catch {
            continue;
          }
          if (id) {
            expect(await readCanvasBounds(), "Canvas must be stable during the real hover pick").toEqual(canvas);
            return { ...point, id, canvas };
          }
        }
        throw new Error(`The sphere did not expose a distinct ${mode} pick.`);
      };
      const first = await findPick();
      if (mode === "edge") {
        await expect(tooltip).toBeVisible();
        await page.mouse.move(first.x + 2, first.y);
        await expect(tooltip).toBeHidden();
        await page.mouse.move(first.x, first.y);
        await expect(tooltip).toBeHidden();
        await expect(tooltip).toContainText(first.id);
        const tooltipBox = (await tooltip.boundingBox())!;
        expect(first.x < tooltipBox.x || first.x > tooltipBox.x + tooltipBox.width ||
          first.y < tooltipBox.y || first.y > tooltipBox.y + tooltipBox.height,
        `Tooltip ${JSON.stringify(tooltipBox)} must clear pointer ${JSON.stringify(first)}`).toBe(true);
      }

      let lastCapture: Buffer | undefined;
      let lastCaptureEvidence: Record<string, unknown> | undefined;
      const readCaptureViewport = (point: { x: number; y: number }) => page.evaluate(({ x, y }) => {
        const canvas = document.querySelector('[data-testid="surface-viewer-canvas-host"] canvas');
        const target = document.elementFromPoint(x, y);
        const bounds = canvas?.getBoundingClientRect();
        return {
          time: performance.now(), width: window.innerWidth, height: window.innerHeight,
          devicePixelRatio: window.devicePixelRatio, visualScale: window.visualViewport?.scale,
          canvas: bounds && { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height },
          pointerTarget: target?.tagName, pointerTargetTestId: target?.closest('[data-testid]')?.getAttribute("data-testid"),
        };
      }, point);
      const countHighlightPixels = async (pick: RealPick, color: "hover" | "selected") => {
        const radius = mode === "face" ? 22 : 15;
        const canvas = await readCanvasBounds();
        const point = color === "hover" ? pick : currentPickPoint(pick, canvas);
        const left = Math.round(point.x - radius);
        const top = Math.round(point.y - radius);
        const size = radius * 2;
        const hoverLabel = async () => ({
          readout: await hoverEntity.textContent({ timeout: 100 }).catch(() => null),
          overlay: mode === "vertex" ? null : await liveHover.getAttribute("data-pick-label", { timeout: 100 }).catch(() => null),
        });
        const before = color === "hover" ? await hoverLabel() : null;
        const viewportBefore = await readCaptureViewport(point);
        // CDP's small-clip capture can change the compositor's capture viewport.
        // Capture the complete current CSS viewport instead and read exactly
        // the same local square in Node, without moving the real pointer.
        lastCapture = await page.screenshot({ scale: "css", caret: "initial" });
        const viewportAfter = await readCaptureViewport(point);
        const after = color === "hover" ? await hoverLabel() : null;
        const { data, width, height } = PNG.sync.read(lastCapture);
        lastCaptureEvidence = { pick, point, canvas, color, before, after, viewportBefore, viewportAfter, width, height, left, top, size };
        expect(viewportBefore.canvas).toEqual(canvas);
        expect(viewportAfter.canvas).toEqual(canvas);
        expect(width).toBe(viewportBefore.width);
        expect(height).toBe(viewportBefore.height);
        expect(left).toBeGreaterThanOrEqual(0);
        expect(top).toBeGreaterThanOrEqual(0);
        expect(left + size).toBeLessThanOrEqual(width);
        expect(top + size).toBeLessThanOrEqual(height);
        let pixels = 0;
        for (let y = top; y < top + size; y++) {
          for (let x = left; x < left + size; x++) {
            const i = (y * width + x) * 4;
            const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
            if (color === "hover" ? r > 225 && g >= 155 && g < 215 && b < 90
              : r < 60 && g > 155 && b > 190 && b - g >= 10 && b - g < 65) pixels++;
          }
        }
        lastCaptureEvidence.pixels = pixels;
        if (color === "hover" && (before?.readout?.match(idPattern)?.[0] !== pick.id ||
            after?.readout?.match(idPattern)?.[0] !== pick.id ||
            (mode !== "vertex" && (before?.overlay?.match(idPattern)?.[0] !== pick.id ||
              after?.overlay?.match(idPattern)?.[0] !== pick.id)))) return 0;
        return pixels;
      };
      const expectHighlight = async (point: RealPick, color: "hover" | "selected", visible = true) => {
        try {
          const observed = expect.poll(() => countHighlightPixels(point, color));
          if (visible) await observed.toBeGreaterThan(14);
          else await observed.toBeLessThan(8);
        } catch (error) {
          const pointerEvents = await readPointerEvidence.jsonValue().catch(() => null);
          await testInfo.attach("highlight-capture-evidence", {
            body: JSON.stringify({ ...lastCaptureEvidence, pointerEvents }, null, 2),
            contentType: "application/json",
          });
          if (lastCapture) await testInfo.attach("highlight-capture-viewport", {
            body: lastCapture, contentType: "image/png",
          });
          throw error;
        }
      };
      if (mode !== "vertex") {
        await expect(liveHover).toHaveAttribute("data-pick-label", `Sphere ${mode} ${first.id}`);
        await expect(liveHover).toBeVisible();
        const paintedPixels = await liveHover.evaluate(element => {
          if (!(element instanceof HTMLCanvasElement)) throw new Error("Missing hover canvas");
          const pixels = element.getContext("2d")?.getImageData(0, 0, element.width, element.height).data;
          let count = 0;
          for (let index = 0; pixels && index < pixels.length; index += 4) {
            if (pixels[index] > 225 && pixels[index + 1] >= 155 && pixels[index + 1] < 215 &&
              pixels[index + 2] < 90 && pixels[index + 3] > 200) count++;
          }
          return count;
        });
        expect(paintedPixels).toBeGreaterThan(14);
      }
      // Bitmap evidence is additional; require the actual composited viewport too.
      await expect(hoverEntity).toContainText(first.id);
      await expectHighlight(first, "hover");

      await page.mouse.click(first.x, first.y);
      const committed = page.getByTestId(`geometry-pick-${mode}`);
      await expect(committed).toContainText(first.id);
      const sceneSummary = page.getByTestId("shared-scene-selection");
      await expect(sceneSummary).toContainText(new RegExp(`Sphere.*${mode}`, "i"));
      await expect(sceneSummary).not.toContainText("geometry:");
      await expect(page.getByTestId("unified-selection-inspector").getByText("Technical IDs")).toBeVisible();
      const second = await findPick(first);
      if (mode !== "vertex") {
        // Additional deterministic frame-coalescing regression from main:
        // actual hover discovery and pixel acceptance above remain genuine pointer events.
        const nextFrame = await liveHover.evaluate(async (overlay, targets) => {
          const viewport = overlay.previousElementSibling?.querySelector("canvas");
          if (!viewport) throw new Error("Missing pick viewport");
          for (const point of targets) {
            viewport.dispatchEvent(new PointerEvent("pointermove", {
              bubbles: true, clientX: point.x, clientY: point.y, pointerId: 1, pointerType: "mouse",
            }));
          }
          await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
          const popup = document.querySelector('[data-testid="geometry-edge-hover-tooltip"]');
          return {
            label: overlay.getAttribute("data-pick-label"),
            popupVisible: popup ? getComputedStyle(popup).visibility === "visible" : false,
          };
        }, [second, currentPickPoint(first, await readCanvasBounds()), second]);
        expect(nextFrame).toEqual({ label: `Sphere ${mode} ${second.id}`, popupVisible: false });
        await expect(hoverEntity).toContainText(second.id);
        if (mode === "edge") await expect(tooltip).toContainText(second.id);
      }
      const clickWith = async (pick: RealPick, key: "Shift" | "Control") => {
        const point = currentPickPoint(pick, await readCanvasBounds());
        await page.keyboard.down(key);
        try { await page.mouse.click(point.x, point.y); }
        finally { await page.keyboard.up(key); }
      };
      await clickWith(second, "Shift");
      await expect(committed).toContainText(second.id);
      const count = page.getByTestId("geometry-active-selection-card-selection-count");
      const plural = mode === "vertex" ? "vertices" : `${mode}s`;
      await expect(count).toHaveText(`2 ${plural} selected`);
      await expect(page.getByTestId("unified-selection-multi-headline")).toHaveText(`2 ${plural} selected`);
      const selectedIds = page.getByTestId("unified-selection-multi-ids");
      for (const pick of [first, second]) {
        const id = mode === "edge" ? pick.id.replace(/[\[\]]/g, "").replace(/,\s*/, "-") : pick.id.slice(1);
        await expect(selectedIds).toContainText(id);
      }

      const toolbar = page.getByTestId("geometry-viewport-tools");
      await toolbar.hover();
      await expect(hoverEntity).toBeHidden();
      if (mode !== "vertex") await expect(liveHover).toBeHidden();
      await expectHighlight(first, "selected");
      await expectHighlight(second, "selected");

      await clickWith(second, "Control");
      await expect(count).toHaveText(`1 ${mode} selected`);
      await toolbar.hover();
      await expectHighlight(first, "selected");
      await expectHighlight(second, "selected", false);
      await readPointerEvidence.dispose();
    } finally {
      if (app) await app.close().catch(() => undefined);
      await removeProfileDir(profileDir);
    }
  });
}

for (const command of ["split", "trim"] as const) {
  test(`Geometry Modify ${command} completes with several sphere edges selected in Draft`, async () => {
    const profileDir = mkdtempSync(path.join(os.tmpdir(), `math3d-e2e-curve-${command}-`));
    let app: ElectronApplication | null = null;
    try {
      const launched = await launchApp(profileDir);
      app = launched.app;
      const { page } = launched;
      await resetStorage(page);
      await page.setViewportSize({ width: 1680, height: 1100 });
      if (command === "split") {
        expect(await page.evaluate(() => window.appRuntime?.sha256Hex?.(new TextEncoder().encode("abc"))))
          .toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
      }
      await openProceduralGeometry(page, "sphere");
      await collapseGeometryTasks(page);
      await clickGeometryControl(page, "geometry-professional-tool-modify");
      await fitGeometryViewport(page);
      await setGeometryViewportQuality(page, "Draft");
      await selectPickMode(page, "edge");
      const box = await surfaceViewerPickBox(page);
      const marker = page.getByTestId("geometry-live-hover-highlight");
      const selected: Array<{ x: number; y: number; label: string }> = [];
      const count = page.getByTestId("geometry-active-selection-card-selection-count");
      for (const point of pointGrid(box)) {
        if (selected.some(item => Math.hypot(item.x - point.x, item.y - point.y) < 40)) continue;
        await page.mouse.move(point.x, point.y);
        await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())));
        const label = await marker.evaluateAll(nodes => nodes[0]?.getAttribute("data-pick-label"));
        if (!label || selected.some(item => item.label === label)) continue;
        const pair = label.match(/\[\d+,\s*\d+\]/)?.[0];
        if (!pair) continue;
        if (selected.length) await page.keyboard.down("Shift");
        try {
          await page.mouse.click(point.x, point.y);
        } finally {
          if (selected.length) await page.keyboard.up("Shift");
        }
        await expect(page.getByTestId("geometry-pick-edge")).toContainText(pair);
        selected.push({ ...point, label });
        await expect(count).toHaveText(`${selected.length} ${selected.length === 1 ? "edge" : "edges"} selected`);
        if (selected.length === 3) break;
      }
      await expect(count).toHaveText("3 edges selected");
      const originalLength = command === "trim"
        ? Number(await page.getByTestId("geometry-pick-committed").getByText("Edge length", { exact: true })
            .evaluate(label => label.nextElementSibling?.textContent))
        : 0;
      await page.getByTestId(`geometry-modify-command-curve-${command}`).click({ timeout: 5000 });
      if (command === "split") {
        await expect(page.getByTestId("geometry-pick-vertex")).toHaveText("#610", { timeout: 7000 });
        await expect(page.getByTestId("geometry-context-selection-label")).toContainText(/vertex/i);
      } else {
        const notice = page.getByTestId("geometry-viewer-panel").getByText(/^Trimmed segment created · length /);
        await expect(notice).toBeVisible({ timeout: 7000 });
        const length = Number((await notice.innerText()).split("length ").at(-1));
        expect(length).toBeGreaterThan(0);
        expect(length).toBeLessThan(originalLength);
        await expect(page.getByTestId("geometry-transform-panel-title")).toBeVisible();
      }
      await expect(page.getByTestId("geometry-primary-navigation")).toBeVisible();
    } finally {
      if (app) await app.close().catch(() => undefined);
      await removeProfileDir(profileDir);
    }
  });
}

test("selected Geometry object follows direct Mesh navigation and returns to its source", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-shared-scene-selection-"));
  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp(profileDir);
    app = launched.app;
    const page = launched.page;
    await resetStorage(page);
    await page.setViewportSize({ width: 1600, height: 900 });
    await openProceduralGeometry(page, "box");
    await clickGeometryControl(page, "geometry-workflow-step-transform");
    await configureGeometryViewerForConstructionPicking(page);
    await commitDeterministicGeometryPick(page, "object");
    const sourceId = await page.getByTestId("geometry-pick-object-id").innerText();
    await page.getByTestId("geometry-context-toolbar").getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(page.getByTestId("geometry-context-preview")).toHaveCount(0);
    await expect(page.getByTestId("shared-scene-selection")).toContainText("Box");
    await expect(page.getByTestId("unified-selection-scene-source")).toContainText(`geometry:${sourceId}`);
    await clickFirstVisibleButton(page, "Mesh");
    await expect(page.getByTestId("workspace-header").getByRole("button", { name: "Mesh", exact: true })).toHaveAttribute("aria-pressed", "true", { timeout: 20_000 });
    await expect(page.getByTestId("mesh-context-selection-label")).toContainText(/Selected object:/, { timeout: 20_000 });
    await clickFirstVisibleButton(page, "Geometry");
    await expect(page.getByTestId("shared-scene-selection")).toContainText("Box", { timeout: 20_000 });
    await expect(page.getByTestId("scene-representations")).toContainText("Editable Mesh");
    await page.getByTestId("scene-representations").getByLabel(/Editable Mesh/).check();
    await expect(page.getByTestId("unified-selection-scene-source")).toContainText(`geometry:${sourceId}`);
    await page.getByTestId("scene-representations").getByRole("button", { name: "Edit Mesh", exact: true }).click();
    await expect(page.getByTestId("mesh-context-selection-label")).toContainText(/Selected object:/);
    await expect(page.getByTestId("scene-history").first()).toBeVisible();
    const browser = page.getByTestId("mesh-component-browser");
    await browser.getByRole("button", { name: "Show component selection list" }).click();
    await browser.getByRole("textbox", { name: "Component ID filter" }).fill("0");
    await browser.getByRole("button", { name: "face 0", exact: true }).click();
    await expect(page.getByTestId("mesh-context-selection-label")).toContainText(/face/i);
    await browser.getByRole("combobox", { name: "Region visibility" }).selectOption("through");
    await browser.getByRole("button", { name: "Box select" }).click();
    const regionOverlay = page.getByTestId("mesh-region-selection-overlay");
    const dragVisibleRegion = async (lasso: boolean) => {
      await expect(regionOverlay).toBeVisible();
      const bounds = await regionOverlay.boundingBox(), viewport = page.viewportSize();
      expect(bounds).not.toBeNull(); expect(viewport).not.toBeNull();
      const left = Math.max(0, bounds!.x) + 8, top = Math.max(0, bounds!.y) + 8;
      const right = Math.min(viewport!.width, bounds!.x + bounds!.width) - 8;
      const bottom = Math.min(viewport!.height, bounds!.y + bounds!.height) - 8;
      expect(right).toBeGreaterThan(left); expect(bottom).toBeGreaterThan(top);
      await page.mouse.move(left, top); await page.mouse.down();
      if (lasso) await page.mouse.move(right, top, { steps: 5 });
      await page.mouse.move(right, bottom, { steps: 5 });
      if (lasso) await page.mouse.move(left, bottom, { steps: 5 });
      await page.mouse.up();
    };
    await dragVisibleRegion(false);
    await expect(regionOverlay).toHaveCount(0);
    await expect(page.getByText(/Selected \d+ face components by box/).first()).toBeVisible();
    expect(Number((await page.getByText(/Selected \d+ face components by box/).first().innerText()).match(/Selected (\d+)/)?.[1])).toBeGreaterThan(0);
    await browser.getByRole("button", { name: "Lasso select" }).click();
    await dragVisibleRegion(true);
    await expect(page.getByText(/Selected \d+ face components by lasso/).first()).toBeVisible();
    expect(Number((await page.getByText(/Selected \d+ face components by lasso/).first().innerText()).match(/Selected (\d+)/)?.[1])).toBeGreaterThan(0);
    await browser.getByRole("combobox", { name: "Region visibility" }).selectOption("xray");
    await expect(browser.getByRole("combobox", { name: "Region visibility" })).toHaveValue("xray");
    await page.setViewportSize({ width: 960, height: 600 });
    const compactFacePick = page.getByTestId("mesh-context-toolbar").getByRole("button", { name: "Face", exact: true });
    await expect(compactFacePick).toBeVisible();
    await compactFacePick.focus();
    await page.keyboard.press("Enter");
    await expect(compactFacePick).toHaveAttribute("aria-pressed", "true");
    await page.setViewportSize({ width: 1600, height: 900 });
    await browser.getByRole("button", { name: "face 0", exact: true }).click();
    await page.getByRole("button", { name: "Subdivide Face", exact: true }).first().click();
    const modifiers = page.getByTestId("linked-mesh-modifiers").first();
    await expect(modifiers).toContainText("Face Subdivide");
    await modifiers.getByRole("checkbox").first().uncheck();
    await expect(modifiers.getByRole("checkbox").first()).not.toBeChecked();
    await modifiers.getByRole("checkbox").first().check();
    await expect(modifiers.getByRole("checkbox").first()).toBeChecked();
    await browser.getByRole("button", { name: "face 0", exact: true }).click();
    const derived = page.getByTestId("mesh-derived-geometry");
    await derived.getByRole("combobox", { name: "Mesh-derived Geometry kind" }).selectOption("face-plane");
    await derived.getByRole("button", { name: "Create in Geometry" }).click();
    await expect(page.getByText(/Derived object created: Plane Through Face Centroid/).first()).toBeVisible();
  } finally {
    if (app) await app.close().catch(() => undefined);
    await removeProfileDir(profileDir);
  }
});

test("shared scene history undoes and redoes Geometry and Mesh edits on one object", async () => {
  test.setTimeout(120_000);
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-shared-history-"));
  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp(profileDir);
    app = launched.app;
    const page = launched.page;
    await resetStorage(page);
    await openProceduralGeometry(page, "box");
    await clickGeometryControl(page, "geometry-workflow-step-transform");
    await commitDeterministicGeometryPick(page, "object");
    await clickFirstVisibleButton(page, "Mesh");
    await expect(page.getByTestId("mesh-context-selection-label")).toContainText(/Selected object:/);
    await clickFirstVisibleButton(page, "Geometry");
    await page.getByTestId("scene-representations").getByLabel(/Editable Mesh/).check();
    await page.getByTestId("scene-representations").getByRole("button", { name: "Edit Mesh", exact: true }).click();
    const browser = page.getByTestId("mesh-component-browser");
    await browser.getByRole("button", { name: "Show component selection list" }).click();
    await browser.getByRole("button", { name: "face 0", exact: true }).click();
    await page.getByRole("button", { name: "Subdivide Face", exact: true }).first().click();
    const history = page.getByTestId("scene-history").first();
    await expect(history.getByTestId("scene-history-operation").first()).toContainText("Mesh");
    await expect(history.getByTestId("scene-history-operation").first()).toContainText(/subdivide/i);
    await history.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(history.getByRole("button", { name: "Redo", exact: true })).toBeEnabled();
    await clickFirstVisibleButton(page, "Geometry");
    await expect(page.getByTestId("geometry-context-selection-label")).toContainText(/Box/);
    const geometryHistory = page.getByTestId("scene-history").first();
    await expect(geometryHistory.getByTestId("scene-history-operation").first()).toContainText("Geometry");
    await geometryHistory.getByRole("button", { name: "Undo", exact: true }).click();
    await geometryHistory.getByRole("button", { name: "Redo", exact: true }).click();
    await expect(geometryHistory.getByRole("button", { name: "Redo", exact: true })).toBeEnabled();
    await geometryHistory.getByRole("button", { name: "Redo", exact: true }).click();
    await expect(geometryHistory.getByTestId("scene-history-operation").first()).toContainText("Mesh");
  } finally {
    if (app) await app.close().catch(() => undefined);
    await removeProfileDir(profileDir);
  }
});

test("linked modifier replays after a Geometry edit and can recover from changed topology", async () => {
  test.setTimeout(120_000);
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-linked-modifier-"));
  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp(profileDir);
    app = launched.app;
    const page = launched.page;
    await resetStorage(page);
    await openProceduralGeometry(page, "box");
    await clickGeometryControl(page, "geometry-workflow-step-transform");
    await commitDeterministicGeometryPick(page, "object");
    await clickFirstVisibleButton(page, "Mesh");
    await clickFirstVisibleButton(page, "Geometry");
    await page.getByTestId("scene-representations").getByLabel(/Editable Mesh/).check();
    await page.getByTestId("scene-representations").getByRole("button", { name: "Edit Mesh", exact: true }).click();
    const browser = page.getByTestId("mesh-component-browser");
    await browser.getByRole("button", { name: "Show component selection list" }).click();
    await browser.getByRole("button", { name: "face 0", exact: true }).click();
    await page.getByRole("button", { name: "Subdivide Face", exact: true }).first().click();
    await expect(page.getByTestId("linked-mesh-modifiers").first()).toContainText("Face Subdivide");
    await clickFirstVisibleButton(page, "Geometry");
    await clickGeometryControl(page, "geometry-professional-panel-object");
    await page.getByTestId("geometry-object-param-width").fill("3");
    await clickFirstVisibleButton(page, "Mesh");
    await page.getByTestId("mesh-panel-tools").click();
    await page.getByTestId("mesh-workspace-left-tab-topology").click();
    const modifiers = page.getByTestId("linked-mesh-modifiers").first();
    await expect(modifiers).toContainText("applied", { timeout: 20_000 });
    await clickFirstVisibleButton(page, "Geometry");
    await clickGeometryControl(page, "geometry-professional-panel-object");
    await page.getByTestId("geometry-object-param-widthSegments").fill("2");
    await clickFirstVisibleButton(page, "Mesh");
    await page.getByTestId("mesh-panel-tools").click();
    await page.getByTestId("mesh-workspace-left-tab-topology").click();
    await expect(modifiers).toContainText("failed", { timeout: 20_000 });
    await modifiers.getByRole("checkbox").first().uncheck();
    await expect(modifiers).toContainText("disabled");
    await modifiers.getByRole("button", { name: "Detach", exact: true }).click();
    await expect(page.getByTestId("linked-mesh-modifiers")).toHaveCount(0);
    await expect(page.getByTestId("scene-representations")).toContainText(/detached/i);
  } finally {
    if (app) await app.close().catch(() => undefined);
    await removeProfileDir(profileDir);
  }
});

test("a Mesh face region opens its source and result Geometry with a retained link", async () => {
  test.setTimeout(120_000);
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-derived-region-"));
  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp(profileDir);
    app = launched.app;
    const page = launched.page;
    await resetStorage(page);
    await openProceduralGeometry(page, "box");
    await clickGeometryControl(page, "geometry-workflow-step-transform");
    await commitDeterministicGeometryPick(page, "object");
    await clickFirstVisibleButton(page, "Mesh");
    await clickFirstVisibleButton(page, "Geometry");
    await page.getByTestId("scene-representations").getByLabel(/Editable Mesh/).check();
    await page.getByTestId("scene-representations").getByRole("button", { name: "Edit Mesh", exact: true }).click();
    const browser = page.getByTestId("mesh-component-browser");
    await browser.getByRole("button", { name: "Show component selection list" }).click();
    await browser.getByRole("button", { name: "face 0", exact: true }).click();
    const derived = page.getByTestId("mesh-derived-geometry");
    await derived.getByRole("combobox", { name: "Mesh-derived Geometry kind" }).selectOption("face-region-surface");
    await derived.getByRole("button", { name: "Create in Geometry" }).click();
    await expect(page.getByTestId("geometry-viewer-panel")).toBeVisible();
    await clickFirstVisibleButton(page, "Mesh");
    await page.getByTestId("mesh-panel-tools").click();
    await page.getByTestId("mesh-workspace-left-tab-topology").click();
    await expect(derived).toContainText("Face region · linked");
    await derived.getByRole("button", { name: "Source", exact: true }).click();
    await expect(page.getByTestId("geometry-viewer-panel")).toBeVisible();
    await expect(page.getByTestId("geometry-context-selection-label")).toContainText(/Mesh Snapshot/i);
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0]?.webContents.send("app:menu-command", { command: "edit:delete-object" });
    });
    await clickFirstVisibleButton(page, "Mesh");
    await page.getByTestId("mesh-panel-tools").click();
    await page.getByTestId("mesh-workspace-left-tab-topology").click();
    await expect(derived).toContainText("Face region · missing");
    await derived.getByRole("button", { name: "Result", exact: true }).click();
    await expect(page.getByTestId("geometry-viewer-panel")).toBeVisible();
    await expect(page.getByTestId("geometry-context-selection-label")).toContainText(/face region/i);
  } finally {
    if (app) await app.close().catch(() => undefined);
    await removeProfileDir(profileDir);
  }
});

test("Geometry–Mesh flagship Project keeps measurements, edit lineage and representations after restart", async () => {
  test.setTimeout(180_000);
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-geometry-mesh-project-"));
  let app: ElectronApplication | null = null;
  try {
    let launched = await launchApp(profileDir);
    app = launched.app;
    let page = launched.page;
    await resetStorage(page);
    await openProceduralGeometry(page, "box");
    await clickGeometryControl(page, "geometry-professional-panel-object");
    for (const [key, value] of [["width", "2"], ["height", "3"], ["depth", "4"]] as const)
      await page.getByTestId(`geometry-object-param-${key}`).fill(value);
    await expect(page.getByTestId("geometry-object-measurement-method")).toContainText("Box definition");
    await expect(page.getByTestId("geometry-object-space-diagonal")).toContainText(/5\.385/);
    await expect(page.getByTestId("geometry-object-volume")).toContainText("24.0 scene-unit³");
    await expect(page.getByTestId("geometry-object-surface-area")).toContainText("52.0 scene-unit²");
    await commitDeterministicGeometryPick(page, "object");
    await clickFirstVisibleButton(page, "Mesh");
    await clickFirstVisibleButton(page, "Geometry");
    await page.getByTestId("scene-representations").getByLabel(/Editable Mesh/).check();
    await page.getByTestId("scene-representations").getByRole("button", { name: "Edit Mesh", exact: true }).click();
    const browser = page.getByTestId("mesh-component-browser");
    await browser.getByRole("button", { name: "Show component selection list" }).click();
    await browser.getByRole("button", { name: "face 0", exact: true }).click();
    await page.getByRole("button", { name: "Subdivide Face", exact: true }).first().click();
    await clickFirstVisibleButton(page, "Geometry");
    const history = page.getByTestId("scene-history").first();
    await expect(history.getByTestId("scene-history-operation").first()).toContainText("Mesh");
    await history.getByRole("button", { name: "Undo", exact: true }).click();
    await history.getByRole("button", { name: "Redo", exact: true }).click();
    await expect(history.getByTestId("scene-history-operation").first()).toContainText("Mesh");
    await expect(history.getByTestId("scene-history-operation").first()).toContainText("Box / Mesh Snapshot");
    await page.getByTestId("projects-toggle").click();
    const panel = page.getByTestId("project-explorer-panel");
    await panel.getByTestId("project-new-geometry-mesh").click();
    await panel.getByTestId("project-title").fill("Geometry Mesh flagship");
    await panel.getByTestId("project-save").click();
    await expect(panel.getByTestId("project-message")).toContainText("Saved");
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.project.v1")!));
    expect(saved.workspace.entries.map((entry: { module: string }) => entry.module).sort()).toEqual(["geometry", "mesh"]);
    await app.close();
    launched = await launchApp(profileDir);
    app = launched.app; page = launched.page;
    await page.getByTestId("projects-toggle").click();
    const restoredPanel = page.getByTestId("project-explorer-panel");
    await restoredPanel.getByTestId("project-view-saved").click();
    await restoredPanel.getByTestId("project-restore-saved").click();
    await restoredPanel.getByTestId("project-import-open").click();
    const geometryEntry = saved.workspace.entries.find((entry: { module: string }) => entry.module === "geometry");
    await page.getByTestId(`project-tree-document-${geometryEntry.expected.id}`).click();
    await expect(page.getByTestId("project-geometry-editor")).toBeVisible();
    await expect(page.getByTestId("project-geometry-param-width")).toHaveValue("2");
    await expect(page.getByTestId("project-geometry-param-height")).toHaveValue("3");
    await expect(page.getByTestId("project-geometry-param-depth")).toHaveValue("4");
  } finally {
    if (app) await app.close().catch(() => undefined);
    await removeProfileDir(profileDir);
  }
});

test("dense Mesh selection pages remain keyboard operable in a low-height layout", async () => {
  test.setTimeout(120_000);
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-mesh-dense-selection-"));
  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp(profileDir);
    app = launched.app;
    const page = launched.page;
    await resetStorage(page);
    await openProceduralGeometry(page, "box");
    await clickGeometryControl(page, "geometry-professional-panel-object");
    await page.getByTestId("geometry-object-param-widthSegments").fill("20");
    await commitDeterministicGeometryPick(page, "object");
    await clickFirstVisibleButton(page, "Mesh");
    await clickFirstVisibleButton(page, "Geometry");
    await page.getByTestId("scene-representations").getByLabel(/Editable Mesh/).check();
    await page.getByTestId("scene-representations").getByRole("button", { name: "Edit Mesh", exact: true }).click();
    const browser = page.getByTestId("mesh-component-browser");
    await browser.getByRole("button", { name: "Show component selection list" }).click();
    await page.setViewportSize({ width: 1600, height: 600 });
    const pageControls = browser.getByTestId("mesh-component-browser-page");
    await expect(pageControls).toContainText(/1–100 of \d{3,}/);
    const next = pageControls.getByRole("button", { name: "Next component page" });
    await next.click();
    await expect(browser.getByRole("button", { name: "face 100", exact: true })).toBeVisible();
    await browser.getByRole("textbox", { name: "Component ID filter" }).fill("157");
    const face = browser.getByRole("button", { name: "face 157", exact: true });
    await face.click();
    await expect(page.getByTestId("mesh-context-selection-label")).toContainText(/face 157/i);
    const history = page.getByTestId("scene-history").first();
    const before = await history.getByTestId("scene-history-operation").count();
    await page.getByTestId("mesh-context-toolbar").getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(history.getByTestId("scene-history-operation")).toHaveCount(before);
    await face.click();
    const subdivide = page.getByRole("button", { name: "Subdivide Face", exact: true }).first();
    await subdivide.focus(); await page.keyboard.press("Enter");
    await expect(history.getByTestId("scene-history-operation").first()).toContainText(/subdivide/i);
  } finally {
    if (app) await app.close().catch(() => undefined);
    await removeProfileDir(profileDir);
  }
});

test("Geometry withholds solid volume for an unqualified non-Box display mesh", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-geometry-volume-claim-"));
  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp(profileDir);
    app = launched.app;
    const page = launched.page;
    await resetStorage(page);
    await openProceduralGeometry(page, "torus");
    await clickGeometryControl(page, "geometry-professional-panel-object");
    await expect(page.getByTestId("geometry-object-measurement-method")).toContainText("solid volume unqualified");
    await expect(page.getByTestId("geometry-object-volume")).toContainText("n/a · requires qualified closed solid");
    await expect(page.getByTestId("geometry-object-surface-area")).toContainText("mesh estimate");
  } finally {
    if (app) await app.close().catch(() => undefined);
    await removeProfileDir(profileDir);
  }
});

test("Geometry analysis shortcuts focus their controls and Pick modes stay in sync", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-geometry-controls-"));
  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp(profileDir);
    app = launched.app;
    const page = launched.page;
    await resetStorage(page);
    await openProceduralGeometry(page, "box");

    await clickGeometryControl(page, "geometry-workflow-step-analyze");
    await clickGeometryControl(page, "geometry-workflow-command-analyze-gaussian");
    await expect(page.getByTestId("geometry-workflow-command-analyze-gaussian")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("geometry-sampled-field-controls")).toBeInViewport();
    await expect(page.getByTestId("geometry-sampled-field-quantity")).toHaveValue("K");

    await clickGeometryControl(page, "geometry-workflow-command-analyze-curvature");
    await expect(page.getByTestId("geometry-workflow-command-analyze-curvature")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("geometry-exact-surface-analysis-controls")).toBeInViewport();

    await clickGeometryControl(page, "geometry-workflow-command-analyze-measurements");
    await expect(page.getByTestId("geometry-workflow-command-analyze-measurements")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("geometry-measure-group")).toBeInViewport();

    await openGeometryInspectorAdvancedTab(page, "actions");
    await clickGeometryControl(page, "geometry-context-pick-face");
    await expect(page.getByTestId("geometry-right-panel-tab-selection")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("geometry-pick-mode-face")).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("geometry-pick-mode-vertex").click();
    await expect(page.getByTestId("geometry-context-pick-vertex")).toHaveAttribute("aria-pressed", "true");
  } finally {
    if (app) await app.close().catch(() => undefined);
    await removeProfileDir(profileDir);
  }
});

test("Geometry box topology distinguishes raw indices from requested position interpretation", async ({}, info) => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-geometry-topology-"));
  let app: ElectronApplication | null = null;
  try {
    const launched = await launchApp(profileDir);
    app = launched.app;
    const page = launched.page;
    await resetStorage(page);
    await openProceduralGeometry(page, "box");
    await clickGeometryControl(page, "geometry-workflow-step-analyze");
    await page.setViewportSize({ width: 1680, height: 1100 });
    await collapseGeometryTasks(page);
    await clickGeometryControl(page, "geometry-workflow-command-analyze-topology");
    await page.getByRole("button", { name: "Close Geometry Report", exact: true }).click();

    const left = page.getByTestId("geometry-left-panel");
    const definition = page.getByTestId("geometry-topology-box-definition");
    await expect(definition).toContainText("V=8 · E=18 · F=12 · χ=2");
    await expect(definition).toContainText("triangulated parametric box boundary");
    const initialRevision = Number((await definition.innerText()).match(/\br(\d+)/)?.[1]);
    expect(Number.isFinite(initialRevision)).toBe(true);
    const sceneTopology = page.getByTestId("geometry-scene-topology");
    const raw = page.getByTestId("geometry-topology-raw-diagnostics");
    const lab = page.getByTestId("geometry-topology-lab");
    await expect(sceneTopology).toBeVisible();
    await expect(page.getByTestId("geometry-professional-panel-analysis")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("geometry-topology-source-context")).toContainText("Box · source r");
    await expect(raw).not.toHaveAttribute("open", "");
    await expect(lab).not.toHaveAttribute("open", "");
    await expect(lab.getByRole("img", { name: "Fundamental polygon edge identifications" })).toHaveCount(0);
    await expect(left.getByText("Geometry Analyze", { exact: true })).toHaveCount(0);
    await page.setViewportSize({ width: 1680, height: 1100 });
    await sceneTopology.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("geometry-topology-scene.png"), fullPage: true });
    await raw.locator("summary").click();
    await expect(left).toContainText("Raw indexed display-mesh topology");
    await expect(left).toContainText("V = 24 , E = 30 , F = 12 , chi = V - E + F = 6");
    await expect(left).toContainText("Indexed components: 6 · boundary edges: 24");
    await expect(page.getByTestId("geometry-topology-exact-position-result")).toHaveCount(0);

    await page.getByTestId("geometry-topology-identify-exact-positions").click();
    const interpreted = page.getByTestId("geometry-topology-exact-position-result");
    await expect(interpreted).toContainText("V=8 · E=18 · F=12 · χ=2");
    await expect(interpreted).toContainText("Components: 1 · boundary edges: 0");
    await expect(left).toContainText("tolerance 0 scene units");

    await clickGeometryControl(page, "geometry-professional-panel-object");
    await page.getByTestId("geometry-object-param-width").fill("2.5");
    await expect(page.getByTestId("geometry-object-param-width")).toHaveValue("2.5");
    await page.getByTestId("geometry-professional-panel-analysis").click();
    await clickGeometryControl(page, "geometry-workflow-command-analyze-topology");
    await raw.locator("summary").click();
    await expect(page.getByTestId("geometry-topology-exact-position-result")).toHaveCount(0);
    await expect(page.getByTestId("geometry-topology-exact-position-stale")).toBeVisible();
    await expect(page.getByTestId("geometry-topology-box-definition")).toContainText("V=8 · E=18 · F=12 · χ=2");
    await expect.poll(async () => Number((await definition.innerText()).match(/\br(\d+)/)?.[1])).toBeGreaterThan(initialRevision);
    await page.getByTestId("geometry-topology-identify-exact-positions").click();
    await expect(page.getByTestId("geometry-topology-exact-position-stale")).toHaveCount(0);
    await expect(page.getByTestId("geometry-topology-exact-position-result")).toContainText("χ=2");

    const sourceBeforeLab = await definition.innerText();
    await lab.locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(lab.getByRole("img", { name: "Fundamental polygon edge identifications" })).toBeVisible();
    await expect(lab).toContainText("They do not analyze, classify or change the current scene");
    await lab.getByRole("button", { name: "Projective (aa)", exact: true }).click();
    expect(await definition.innerText()).toBe(sourceBeforeLab);
    await lab.getByRole("button", { name: "Animate gluing", exact: true }).click();
    await expect(lab.getByRole("button", { name: "Pause gluing", exact: true })).toBeVisible();
    await lab.locator("summary").click();
    await lab.locator("summary").click();
    await expect(lab.getByRole("button", { name: "Animate gluing", exact: true })).toBeVisible();
    await lab.locator("summary").click();
    await page.getByTestId("geometry-topology-compute-report").click();
    const report = page.getByTestId("geometry-report");
    await expect(report.getByTestId("geometry-report-section-topology")).toContainText("Geometric Euler characteristic");
    await report.getByRole("button", { name: "Close Geometry Report" }).click();

    await clickGeometryControl(page, "geometry-professional-action-gallery");
    await page.getByTestId("geometry-gallery-card-box").dblclick();
    await clickGeometryControl(page, "geometry-workflow-step-analyze");
    await collapseGeometryTasks(page);
    await clickGeometryControl(page, "geometry-workflow-command-analyze-topology");
    await page.getByRole("button", { name: "Close Geometry Report", exact: true }).click();
    await left.getByRole("button", { name: "Scene total" }).click();
    await raw.locator("summary").click();
    const sceneObjectCount = Number((await page.getByTestId("geometry-scene-stats").innerText()).match(/(\d+) objects?/)?.[1]);
    expect(sceneObjectCount).toBeGreaterThan(1);
    await expect(left).toContainText(`V = ${24 * sceneObjectCount} , E = ${30 * sceneObjectCount} , F = ${12 * sceneObjectCount} , chi = V - E + F = ${6 * sceneObjectCount}`);
    await expect(left).toContainText("counts are summed per mesh, with no cross-object identification");
    await expect(page.getByTestId("geometry-topology-box-definition")).toHaveCount(0);
    const sceneContext = page.getByTestId("geometry-topology-scene-context");
    await expect(sceneContext).toContainText(`Visible scene objects (${sceneObjectCount})`);
    await expect(sceneContext.getByRole("button")).toHaveCount(sceneObjectCount);
    await sceneContext.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("geometry-topology-scene-total.png"), fullPage: true });
    await sceneContext.getByRole("button").first().click();
    await expect(page.getByTestId("geometry-topology-source-context")).toBeVisible();
    await expect(left.getByRole("button", { name: "Selected object", exact: true })).toHaveAttribute("aria-pressed", "true");
  } finally {
    if (app) await app.close().catch(() => undefined);
    await removeProfileDir(profileDir);
  }
});

test("Geometry canvas picker commits a visible object pick", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-canvas-pick-"));
  let app: ElectronApplication | null = null;

  try {
    const launched = await launchApp(profileDir);
    app = launched.app;
    const page = launched.page;

    await resetStorage(page);
    await runContextualObjectModeCheck({
      page,
      workspace: "geometry",
      pickMode: "object",
      openWorkspace: async () => {
        await openProceduralGeometry(page, "box");
        await configureGeometryViewerForConstructionPicking(page);
        await clickGeometryControl(page, "geometry-workflow-step-transform");
        await expect(page.getByTestId("geometry-workflow-step-transform")).toHaveAttribute("aria-current", "step");
      },
      selectObject: async () => {
        await commitDeterministicGeometryPick(page, "object", { useContextOrInspectorMode: true });
      },
      chipLabel: "Object",
      selectionLabel: /Selected object:/i,
      preview: "Preview: open selected object details",
      viewportPreview: "Viewport preview: open selected object details",
      wholeObjectBadgeTestId: "geometry-object-selection-glow",
      wholeObjectBadgeLabel: "Whole object selected",
      actionExpectations: [
        { testId: "geometry-context-open-object", label: "Open Object Details", enabled: true },
        { testId: "geometry-context-transform", label: "Transform" },
        { testId: "geometry-context-history", label: "History" },
      ],
      forbiddenSelectionHints: ["Click a face to enable Extrude", "Click an edge to enable Split / Mirror / Offset"],
    });
    await expect(page.getByTestId("geometry-active-selection-card")).toBeVisible();
    await expect(page.getByTestId("geometry-active-selection-card-type")).toHaveText("Object");
    await expect(page.getByTestId("geometry-active-selection-card-actions")).toContainText(
      "Open Object Details, Transform, History"
    );
  } finally {
    if (app) await app.close().catch(() => undefined);
    await removeProfileDir(profileDir);
  }
});

test("Geometry Planar view keeps Draft viewport and Scene selections in sync", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-planar-pick-"));
  let app: ElectronApplication | null = null;

  try {
    const launched = await launchApp(profileDir);
    app = launched.app;
    const page = launched.page;
    await page.setViewportSize({ width: 2048, height: 1031 });
    await resetStorage(page);
    await openProceduralGeometry(page, "sphere");
    const addCone = page.getByTestId("geometry-gallery-card-cone");
    if (!(await addCone.isVisible())) await clickGeometryControl(page, "geometry-professional-action-gallery");
    await addCone.dblclick();
    await clickGeometryControl(page, "geometry-professional-tool-navigate");

    const viewer = page.getByTestId("geometry-viewer-panel");
    const objectControls = await geometryControl(page, "geometry-object-quick-controls");
    await objectControls.getByLabel("Selected object position z").fill("2.5");
    const sceneTree = page.getByTestId("unified-object-tree");
    const sphereRow = sceneTree.getByRole("button", { name: "Sphere", exact: true });
    const coneRow = sceneTree.getByRole("button", { name: "Cone", exact: true });
    await sphereRow.click();
    const selectedObject = objectControls.getByLabel("Scene object to move").locator("option:checked");
    await expect(selectedObject).toHaveText("Sphere");

    await setGeometryViewportQuality(viewer, "Draft");
    await chooseGeometryOrientation(viewer, "xy");
    await expect(page.getByTestId("app-status-bar")).toContainText("camera planar · XY");

    // Both solids intersect this ray in XY view. The cone sits in front of the sphere.
    const canvas = viewer.getByTestId("surface-viewer-canvas-host").locator("canvas");
    const x = 0.53, y = 0.56;
    const readConeColor = () => canvas.evaluate((element: HTMLCanvasElement, point) => {
      window.dispatchEvent(new Event("resize"));
      const gl = element.getContext("webgl2") ?? element.getContext("webgl");
      if (!gl) throw new Error("Missing Geometry WebGL context");
      const pixel = new Uint8Array(4);
      gl.readPixels(Math.floor(point.x * gl.drawingBufferWidth), Math.floor((1 - point.y) * gl.drawingBufferHeight),
        1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      return pixel[0] - pixel[2];
    }, { x, y });
    await expect.poll(readConeColor).toBeLessThan(0);
    const box = (await canvas.boundingBox())!;
    await page.mouse.click(box.x + x * box.width, box.y + y * box.height);
    await expect(selectedObject).toHaveText("Cone");
    await openGeometryInspectorAdvancedTab(page, "selection");
    const inspector = page.getByTestId("geometry-active-selection-card-id");
    const sceneSelection = viewer.getByTestId("geometry-scene-selection");
    await expect(inspector).toHaveText("Cone");
    await expect(sceneSelection).toContainText("Cone");

    await expect(coneRow).toHaveAttribute("aria-pressed", "true");
    await coneRow.click();
    await expect(coneRow).toHaveAttribute("aria-pressed", "false");
    await expect(inspector).toHaveText("Select an object");
    await expect(sceneSelection).toBeHidden();
    await expect.poll(readConeColor).toBeLessThan(0);
    await coneRow.press("Enter");
    await expect(coneRow).toHaveAttribute("aria-pressed", "true");
    await expect(inspector).toHaveText("Cone");
    await expect(sceneSelection).toContainText("Cone");

    await sphereRow.click();
    await expect(selectedObject).toHaveText("Sphere");
    await expect(inspector).toHaveText("Sphere");
    await expect(sceneSelection).toContainText("Sphere");
    await page.mouse.move(box.x + x * box.width, box.y + y * box.height);
    // Let the transient selection feedback and Fast interaction settle under the pointer.
    await page.waitForTimeout(3500);
    await expect(selectedObject).toHaveText("Sphere");
    await expect(inspector).toHaveText("Sphere");
    await expect.poll(readConeColor).toBeLessThan(0);

    await page.mouse.click(box.x + x * box.width, box.y + y * box.height);
    await expect(inspector).toHaveText("Cone");
    await expect(sceneSelection).toContainText("Cone");
    await page.getByTestId("geometry-active-selection-card-clear").click();
    await expect.poll(readConeColor).toBeLessThan(0);
    await chooseGeometryOrientation(viewer, "free");
    await expect(page.getByTestId("app-status-bar")).toContainText("camera free");
  } finally {
    if (app) await app.close().catch(() => undefined);
    await removeProfileDir(profileDir);
  }
});

test("Geometry contextual strip switches to face picking and runs extrude", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-geometry-context-face-"));
  let app: ElectronApplication | null = null;

  try {
    const launched = await launchApp(profileDir);
    app = launched.app;
    const page = launched.page;

    await resetStorage(page);
    await page.setViewportSize({ width: 1680, height: 980 });
    await openProceduralGeometry(page, "box");
    await configureGeometryViewerForConstructionPicking(page);
    await clickGeometryControl(page, "geometry-workflow-step-transform");
    await expect(page.getByTestId("geometry-workflow-step-transform")).toHaveAttribute("aria-current", "step");
    await expect(page.getByTestId("geometry-viewer-controls-strip")).toBeVisible();
    await expect(page.getByTestId("geometry-viewer-controls-mode")).toHaveAttribute("data-mode", "normal");
    await expect(page.getByTestId("geometry-viewer-controls-mode")).toContainText("Controls: Inline");
    await expectViewerControlsResponsiveLayout(page, "geometry", "normal");
    await page.getByTestId("geometry-viewer-controls-mode-button").click();
    await page.getByTestId("geometry-viewer-controls-mode-compact").click();
    await expect(page.getByTestId("geometry-viewer-controls-mode")).toHaveAttribute("data-mode", "compact");
    await expect(page.getByTestId("geometry-viewer-controls-mode")).toContainText("Controls: Compact");
    await expect(page.getByTestId("geometry-viewer-controls-strip")).toHaveAttribute("data-density", "compact");
    await expectViewerControlsResponsiveLayout(page, "geometry", "compact");
    await page.reload();
    await expect(page.getByTestId("geometry-viewer-controls-strip")).toBeVisible();
    await expect(page.getByTestId("geometry-viewer-controls-mode")).toHaveAttribute("data-mode", "compact");
    await expect(page.getByTestId("geometry-viewer-controls-strip")).toHaveAttribute("data-density", "compact");
    await page.getByTestId("geometry-viewer-controls-mode-button").click();
    await page.getByTestId("geometry-viewer-controls-mode-hidden").click();
    await expect(page.getByTestId("geometry-viewer-controls-strip")).toBeHidden();
    await expect(page.getByTestId("geometry-viewer-controls-show")).toBeVisible();
    await expect(page.getByTestId("geometry-viewer-controls-show")).toHaveText("Show controls");
    await expectViewerControlsResponsiveLayout(page, "geometry", "hidden");
    await page.reload();
    await expect(page.getByTestId("geometry-viewer-controls-strip")).toBeHidden();
    await expect(page.getByTestId("geometry-viewer-controls-show")).toBeVisible();
    await expect(page.getByTestId("geometry-viewer-controls-show")).toHaveText("Show controls");
    await page.getByTestId("geometry-viewer-controls-show").click();
    await expect(page.getByTestId("geometry-viewer-controls-strip")).toBeVisible();
    await expect(page.getByTestId("geometry-viewer-controls-mode")).toHaveAttribute("data-mode", "compact");
    await page.keyboard.press("Control+Shift+V");
    await expect(page.getByTestId("geometry-viewer-controls-strip")).toBeHidden();
    await page.keyboard.press("Control+Shift+V");
    await expect(page.getByTestId("geometry-viewer-controls-strip")).toBeVisible();
    await expect(page.getByTestId("geometry-viewer-controls-mode")).toHaveAttribute("data-mode", "normal");
    await configureGeometryViewerForConstructionPicking(page);
    await clickGeometryControl(page, "geometry-workflow-step-transform");
    await expect(page.getByTestId("geometry-workflow-step-transform")).toHaveAttribute("aria-current", "step");

    await runContextualActionFlow({
      page,
      workspace: "geometry",
      pickMode: "face",
      actionTestId: "geometry-active-selection-action-extrude-face",
      preview: /Preview: Face \d+ -> extrude 0\.15/,
      viewportPreview: /Viewport preview: Face \d+ -> extrude 0\.15/,
      clickViewportPreview: true,
      checkOverlayToggle: true,
      checkDisplayToolbarOverlayToggle: true,
      checkSettingsOverlayToggle: true,
      checkHighVisibilityToggle: true,
      checkActiveSelectionPreviewAccessibility: true,
      confirmation: /Done: Face \d+ extruded, V \d+ -> \d+, F \d+ -> \d+/,
      pickEntity: async () => {
        await commitDeterministicGeometryPick(page, "face", { useContextOrInspectorMode: true });
        await expect(page.getByTestId("geometry-context-selection-label")).toContainText(
          contextualSelectionLabelPatterns.face
        );
        await expect(page.getByTestId("geometry-active-selection-card")).toBeVisible();
        await expect(page.getByTestId("geometry-active-selection-card-workspace")).toHaveText("Geometry");
        await expect(page.getByTestId("geometry-active-selection-card-type")).toHaveText("Face");
        await expect(page.getByTestId("geometry-active-selection-card-id")).toContainText(/Face \d+/);
        await expect(page.getByTestId("geometry-active-selection-card-actions")).toContainText(
          "Extrude, Inset, Delete"
        );
        await expect(page.getByTestId("geometry-selection-event-toast")).toContainText(/Selected face \d+/);
      },
    });
    await expect(page.getByTestId("geometry-active-selection-confirmation")).toContainText(
      /Done: Face \d+ extruded, V \d+ -> \d+, F \d+ -> \d+/
    );
    await expect(page.getByTestId("geometry-active-selection-last-command")).toBeVisible();
    await expect(page.getByTestId("geometry-active-selection-undo-last")).toBeVisible();
    await expect(page.getByTestId("geometry-context-last-command")).toContainText(/Last: Face \d+ extruded/);
    await page.getByTestId("geometry-context-open-history").click();
    await openGeometryInspectorAdvancedTab(page, "actions");
    await expect(page.getByTestId("geometry-direct-edit-last")).toBeVisible();
    await expect(page.getByTestId("geometry-direct-edit-last")).toContainText("Face extrude");
    await expect(page.getByTestId("geometry-direct-edit-topology-summary")).toContainText("Face");
    await openGeometryInspectorAdvancedTab(page, "selection");
    await page.getByTestId("geometry-active-selection-card-clear").click();
    await expect(page.getByTestId("geometry-selection-event-toast")).toContainText("Selection cleared");
    await expect(page.getByTestId("geometry-active-selection-card-id")).toContainText("Choose a face to enable Extrude");
    await expect(page.getByTestId("geometry-context-selection-label")).toContainText("Choose a face to enable Extrude");
  } finally {
    if (app) await app.close().catch(() => undefined);
    await removeProfileDir(profileDir);
  }
});

test("Geometry construct panel remembers workflow and search opens matching sections", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-construct-prefs-"));
  let app: ElectronApplication | null = null;

  try {
    const launched = await launchApp(profileDir);
    app = launched.app;
    const page = launched.page;

    await resetStorage(page);
    await page.setViewportSize({ width: 1680, height: 1100 });
    await openProceduralGeometry(page, "box");
    await clickFirstVisibleButton(page, "Construct");
    await expect(page.getByTestId("geometry-workflow-step-create")).toHaveAttribute("aria-current", "step");
    await expect(page.getByRole("button", { name: "Transform tools", exact: true })).toHaveCount(0);

    await clickGeometryControl(page, "geometry-workflow-step-transform");
    await expect(page.getByTestId("geometry-workflow-step-transform")).toHaveAttribute("aria-current", "step");
    await expect(page.getByText("GEOMETRY TRANSFORM", { exact: true })).toBeVisible();
    await expect(page.getByTestId("geometry-construct-panel-tab-create")).toHaveCount(0);

    await clickGeometryControl(page, "geometry-workflow-step-create");
    await clickFirstVisibleButton(page, "Construct");
    await selectConstructPanelTab(page, "create");

    await collapseGeometryTasks(page);
    await page.getByTestId("geometry-point-tool-face-centroid").click();
    await expect(page.getByTestId("geometry-current-tool-sticky")).toContainText("POINTS");

    const pointSection = page.getByTestId("geometry-construct-category-points");
    await pointSection.evaluate((element) => {
      const details = element as HTMLDetailsElement;
      details.open = false;
      details.dispatchEvent(new Event("toggle", { bubbles: true }));
    });
    await expect.poll(() => isDetailsOpen(page, "geometry-construct-category-points")).toBe(false);

    await page.getByTestId("geometry-construct-tool-search").fill("coordinate");
    await expect.poll(() => isDetailsOpen(page, "geometry-construct-category-points")).toBe(true);
    await expect(page.getByTestId("geometry-point-tool-vertex-coordinate-label")).toBeVisible();

    await page.getByTestId("geometry-construct-tool-search-clear").click();
    await expect.poll(() => isDetailsOpen(page, "geometry-construct-category-points")).toBe(false);

    await selectConstructPanelTab(page, "relations");
    await expect
      .poll(() =>
        page.evaluate((key) => {
          const raw = localStorage.getItem(key);
          return raw ? JSON.parse(raw) : null;
        }, GEOMETRY_CONSTRUCT_PANEL_KEY)
      )
      .toEqual(expect.objectContaining({
        activeTab: "relations",
        activeCreateFamily: "points",
      }));

    await page.reload();
    await page.waitForLoadState("domcontentloaded");
    await expect(page.getByRole("heading", { name: /^math3d$/i, level: 1 })).toBeVisible();
    await clickGeometryControl(page, "geometry-workflow-step-create");
    await clickGeometryControl(page, "geometry-workflow-command-create-construct");
    const relations = await geometryControl(page, "geometry-construct-panel-tab-relations");
    await expect(relations).toHaveAttribute("aria-pressed", "true");
    await selectConstructPanelTab(page, "create");
    await expect(page.getByTestId("geometry-current-tool-sticky")).toContainText("POINTS");
  } finally {
    if (app) await app.close().catch(() => undefined);
    await removeProfileDir(profileDir);
  }
});

test("Geometry scene gallery filters and opens construct operations playground", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-construct-playground-"));
  let app: ElectronApplication | null = null;

  try {
    const launched = await launchApp(profileDir);
    app = launched.app;
    const page = launched.page;

    await resetStorage(page);
    await page.setViewportSize({ width: 1600, height: 900 });
    await openProceduralGeometry(page, "box");
    await clickGeometryControl(page, "geometry-workflow-command-create-presets");
    await expect(page.getByText("Scene presets", { exact: true })).toBeVisible();

    await expect(page.getByTestId("geometry-scene-preset-filter-chips")).toBeVisible();
    await page.getByTestId("geometry-scene-preset-filter-playgrounds").click();
    await expect(page.getByTestId("geometry-scene-preset-filter-playgrounds")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText(/\d+\s*\/\s*\d+\s+presets/)).toBeVisible();
    await expect(page.getByTestId("geometry-debug-scene-card-scene:construct-operations-playground")).toBeVisible();

    await page.getByTestId("geometry-debug-scene-open-scene:construct-operations-playground").click();
    await expect(page.getByTestId("geometry-workflow-step-create")).toHaveAttribute("aria-current", "step");
    await selectConstructPanelTab(page, "tree");
    await expect(page.getByTestId("geometry-derived-construction-construct-playground-principal-plane")).toBeVisible();
    await expect(page.getByTestId("geometry-plane-construction-method-construct-playground-principal-plane")).toContainText("Principal Plane");
    await expect(page.getByTestId("geometry-plane-construction-result-construct-playground-principal-plane")).toContainText("Plane");
  } finally {
    if (app) await app.close().catch(() => undefined);
    await removeProfileDir(profileDir);
  }
});

test("Geometry construct panel stays readable in narrow landscape layout", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-construct-responsive-"));
  let app: ElectronApplication | null = null;

  try {
    const launched = await launchApp(profileDir);
    app = launched.app;
    const page = launched.page;

    await resetStorage(page);
    await openProceduralGeometry(page, "box");
    await page.setViewportSize({ width: 900, height: 520 });
    await clickFirstVisibleButton(page, "Construct");
    await selectConstructPanelTab(page, "create");

    const layout = await page.evaluate(() => {
      const rectOf = (selector: string) => {
        const element = document.querySelector(selector);
        if (!element) return null;
        const rect = element.getBoundingClientRect();
        return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height };
      };
      const left = rectOf("[data-testid='geometry-left-panel']");
      const right = rectOf("[data-testid='geometry-scene-stats']");
      const sticky = rectOf("[data-testid='geometry-current-tool-sticky']");
      const stickyElement = document.querySelector("[data-testid='geometry-current-tool-sticky']") as HTMLElement | null;
      const slots = Array.from(document.querySelectorAll("[data-testid^='geometry-current-tool-input-']")).map((element) => {
        const rect = element.getBoundingClientRect();
        return { left: rect.left, right: rect.right, width: rect.width, scrollWidth: (element as HTMLElement).scrollWidth };
      });
      const cards = Array.from(document.querySelectorAll("[data-testid^='geometry-plane-method-']")).map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          width: rect.width,
          height: rect.height,
          text: (element.textContent ?? "").trim(),
          scrollWidth: (element as HTMLElement).scrollWidth,
        };
      });
      const stats = document.querySelector("[data-testid='geometry-scene-stats']") as HTMLElement | null;
      return {
        viewport: { width: window.innerWidth, height: window.innerHeight },
        bodyScrollWidth: document.documentElement.scrollWidth,
        left,
        right,
        sticky,
        stickyStyle: stickyElement
          ? {
              position: getComputedStyle(stickyElement).position,
              overflowY: getComputedStyle(stickyElement).overflowY,
              maxHeight: getComputedStyle(stickyElement).maxHeight,
            }
          : null,
        slots,
        cards,
        stats: stats
          ? {
              width: stats.getBoundingClientRect().width,
              scrollWidth: stats.scrollWidth,
              whiteSpace: getComputedStyle(stats).whiteSpace,
              overflow: getComputedStyle(stats).overflow,
              textOverflow: getComputedStyle(stats).textOverflow,
            }
          : null,
      };
    });

    expect(layout.viewport).toEqual({ width: 900, height: 520 });
    expect(layout.bodyScrollWidth).toBeLessThanOrEqual(900);
    expect(layout.left).not.toBeNull();
    expect(layout.right).not.toBeNull();
    expect(layout.sticky).not.toBeNull();
    expect(layout.stickyStyle).toEqual(expect.objectContaining({
      position: "relative",
      overflowY: "auto",
    }));
    expect(layout.left!.width).toBeLessThanOrEqual(900);
    expect(layout.slots.length).toBeGreaterThan(0);
    for (const slot of layout.slots) {
      expect(slot.left).toBeGreaterThanOrEqual(layout.left!.left - 1);
      expect(slot.right).toBeLessThanOrEqual(layout.left!.right + 1);
      expect(slot.scrollWidth).toBeLessThanOrEqual(Math.ceil(slot.width) + 1);
    }
    expect(layout.cards.length).toBeGreaterThan(0);
    for (const card of layout.cards) {
      expect(card.width).toBeGreaterThanOrEqual(58);
      expect(card.height).toBeGreaterThanOrEqual(30);
      expect(card.scrollWidth).toBeLessThanOrEqual(Math.ceil(card.width) + 4);
      expect(card.text.length).toBeGreaterThan(0);
    }
    expect(layout.stats).toEqual(expect.objectContaining({
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis",
    }));
    expect(layout.stats!.scrollWidth).toBeGreaterThanOrEqual(Math.floor(layout.stats!.width));
  } finally {
    if (app) await app.close().catch(() => undefined);
    await removeProfileDir(profileDir);
  }
});

test("Geometry construct panel stacks without panel collision on phone landscape", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-construct-phone-"));
  let app: ElectronApplication | null = null;

  try {
    const launched = await launchApp(profileDir);
    app = launched.app;
    const page = launched.page;

    await resetStorage(page);
    await openProceduralGeometry(page, "box");
    await page.setViewportSize({ width: 760, height: 430 });
    await clickFirstVisibleButton(page, "Construct");
    await selectConstructPanelTab(page, "create");

    const layout = await page.evaluate(() => {
      const rectOf = (selector: string) => {
        const element = document.querySelector(selector);
        if (!element) return null;
        const rect = element.getBoundingClientRect();
        return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height };
      };
      return {
        viewport: { width: window.innerWidth, height: window.innerHeight },
        left: rectOf("[data-testid='geometry-left-panel']"),
        viewer: rectOf("[data-testid='geometry-viewer-panel']"),
        sticky: rectOf("[data-testid='geometry-current-tool-sticky']"),
        stickyStyle: (() => {
          const element = document.querySelector("[data-testid='geometry-current-tool-sticky']") as HTMLElement | null;
          return element
            ? {
                position: getComputedStyle(element).position,
                overflowY: getComputedStyle(element).overflowY,
              }
            : null;
        })(),
        bodyScrollWidth: document.documentElement.scrollWidth,
      };
    });

    expect(layout.viewport).toEqual({ width: 760, height: 430 });
    expect(layout.bodyScrollWidth).toBeLessThanOrEqual(760);
    expect(layout.left).not.toBeNull();
    expect(layout.viewer).not.toBeNull();
    expect(layout.sticky).not.toBeNull();
    expect(layout.stickyStyle).toEqual(expect.objectContaining({
      position: "relative",
      overflowY: "auto",
    }));
    expect(layout.left!.top).toBeGreaterThanOrEqual(layout.viewer!.bottom - 1);
    expect(layout.left!.height).toBeLessThanOrEqual(Math.ceil(430 * 0.38) + 2);
  } finally {
    if (app) await app.close().catch(() => undefined);
    await removeProfileDir(profileDir);
  }
});

test("Geometry construct: edge extension auto-fills line-pair source", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-edge-plane-"));
  let app: ElectronApplication | null = null;

  try {
    const launched = await launchApp(profileDir);
    app = launched.app;
    const page = launched.page;

    await resetStorage(page);
    await openProceduralGeometry(page, "box");
    await clickFirstVisibleButton(page, "Construct");
    await selectConstructPanelTab(page, "relations");
    await expect(page.getByTestId("geometry-line-pair-panel")).toHaveCount(1);
    await configureGeometryViewerForConstructionPicking(page);
    const edgeA = await commitDeterministicEdgePickCandidate(page);

    await extendCommittedEdge(page, edgeA);
    await selectConstructPanelTab(page, "relations");
    await expect.poll(() => selectValue(page, "geometry-line-pair-source-a")).not.toBe("");
    const lineAId = await selectValue(page, "geometry-line-pair-source-a");
    expect(await linePairSourceIds(page)).toContain(lineAId);
    await expect(page.getByTestId("geometry-line-pair-source-b")).toHaveValue("");
  } finally {
    if (app) await app.close().catch(() => undefined);
    await removeProfileDir(profileDir);
  }
});

test("Geometry construct: one face pick supplies face-backed plane previews", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-relation-plane-preview-"));
  let app: ElectronApplication | null = null;

  try {
    const launched = await launchApp(profileDir);
    app = launched.app;
    const page = launched.page;

    await resetStorage(page);
    await openProceduralGeometry(page, "box");
    await clickFirstVisibleButton(page, "Construct");
    await selectConstructPanelTab(page, "create");
    await configureGeometryViewerForConstructionPicking(page);

    await page.getByTestId("geometry-plane-method-parallel").click();
    await commitDeterministicGeometryPick(page, "face");
    await expect(page.getByTestId("geometry-plane-parallel-preview-status")).toContainText("Preview plane is shown");
    await expect(page.getByTestId("geometry-plane-create-button")).toBeEnabled();

    await page.getByTestId("geometry-plane-method-offset").click();
    await expect(page.getByTestId("geometry-plane-offset-preview-status")).toContainText("Preview plane is shown");
    await expect(page.getByTestId("geometry-plane-create-button")).toBeEnabled();

    await page.getByTestId("geometry-plane-method-tangent-plane").click();
    await expect(page.getByTestId("geometry-plane-tangent-plane-preview-status")).toContainText("Preview plane is shown");
    await expect(page.getByTestId("geometry-plane-create-button")).toBeEnabled();

    await page.getByTestId("geometry-plane-method-perpendicular").click();
    await commitDeterministicGeometryPick(page, "edge");
    await expect(page.getByTestId("geometry-plane-perpendicular-preview-status")).toContainText("Preview plane is shown");
    await expect(page.getByTestId("geometry-plane-create-button")).toBeEnabled();
  } finally {
    if (app) await app.close().catch(() => undefined);
    await removeProfileDir(profileDir);
  }
});

test("Geometry construct: plane method readiness uses stable messages and preset inputs", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-plane-readiness-"));
  let app: ElectronApplication | null = null;

  try {
    const launched = await launchApp(profileDir);
    app = launched.app;
    const page = launched.page;

    await resetStorage(page);
    await page.setViewportSize({ width: 1600, height: 900 });
    await clickFirstVisibleButton(page, "Geometry");
    await clickGeometryControl(page, "geometry-mode-procedural");
    await clickFirstVisibleButton(page, "Construct");
    await selectConstructPanelTab(page, "create");

    const expectPlaneMethodMessage = async (method: string, message: RegExp) => {
      await page.getByTestId(`geometry-plane-method-${method}`).click();
      const createButton = page.getByTestId("geometry-plane-create-button");
      await expect(createButton).toBeDisabled();
      await expect(createButton).toHaveAttribute("title", message);
    };

    await expectPlaneMethodMessage("parallel", /face/);
    await expectPlaneMethodMessage("perpendicular", /face/);
    await expectPlaneMethodMessage("tangent-plane", /Choose a face|surface point/);
    await expectPlaneMethodMessage("through-2-lines", /Choose two derived lines/);
    await expectPlaneMethodMessage("mid-plane", /parallel|mid plane|Choose two/);

    await page.getByTestId("geometry-plane-method-symmetry-plane").click();
    await expect(page.getByTestId("geometry-plane-create-button")).toHaveAttribute(
      "title",
      "Ready: selected object can generate a symmetry-plane preview."
    );
    await expect(page.getByTestId("geometry-plane-create-button")).toBeEnabled();

    await page.getByTestId("geometry-plane-method-principal-plane").click();
    await expect(page.getByTestId("geometry-plane-principal-plane-preview-status")).toContainText("Preview plane is shown");
    await expect(page.getByTestId("geometry-plane-create-button")).toBeEnabled();

    await page.getByTestId("geometry-plane-method-best-fit-plane").click();
    await expect(page.getByTestId("geometry-plane-best-fit-plane-preview-status")).toContainText("Preview plane is shown");
    await expect(page.getByTestId("geometry-plane-create-button")).toBeEnabled();

    await clickFirstVisibleButton(page, /^1 Create$/);
    await clickFirstVisibleButton(page, "Presets");
    await page.getByTestId("geometry-debug-scene-open-scene:construct-operations-playground").click();
    await clickFirstVisibleButton(page, /^1 Create$/);
    await clickFirstVisibleButton(page, "Construct");
    await selectConstructPanelTab(page, "tree");
    const bestFitPlaneCard = page.locator('[data-construction-type="object-best-fit-plane"]').first();
    await expect(bestFitPlaneCard).toBeVisible();
    await expect(bestFitPlaneCard).toContainText("Best Fit Plane");
    await expect(bestFitPlaneCard).toContainText("RMS:");
    await expect(bestFitPlaneCard).toContainText("Result");
    await selectConstructPanelTab(page, "relations");
    await expect.poll(() => selectValue(page, "geometry-line-pair-source-a")).not.toBe("");
    await expect.poll(() => selectValue(page, "geometry-line-pair-source-b")).not.toBe("");
    await selectConstructPanelTab(page, "create");

    await page.getByTestId("geometry-plane-method-through-2-lines").click();
    await expect(page.getByTestId("geometry-plane-through-lines-preview-status")).toContainText("Preview plane is shown");
    await expect(page.getByTestId("geometry-plane-create-button")).toBeEnabled();

    await page.getByTestId("geometry-plane-method-mid-plane").click();
    await expect(page.getByTestId("geometry-plane-mid-plane-preview-status")).toContainText("Preview plane is shown");
    await expect(page.getByTestId("geometry-plane-create-button")).toBeEnabled();

    await page.getByTestId("geometry-plane-method-principal-plane").click();
    await expect(page.getByTestId("geometry-plane-principal-plane-preview-status")).toContainText("Preview plane is shown");
    await expect(page.getByTestId("geometry-plane-create-button")).toBeEnabled();

    await page.getByTestId("geometry-plane-method-best-fit-plane").click();
    await expect(page.getByTestId("geometry-plane-best-fit-plane-preview-status")).toContainText("Preview plane is shown");
    await expect(page.getByTestId("geometry-plane-create-button")).toBeEnabled();
  } finally {
    if (app) await app.close().catch(() => undefined);
    await removeProfileDir(profileDir);
  }
});

test("Geometry preset: torus line-plane construction restores lines and plane", async () => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-e2e-torus-plane-preset-"));
  let app: ElectronApplication | null = null;

  try {
    const launched = await launchApp(profileDir);
    app = launched.app;
    const page = launched.page;

    await resetStorage(page);
    await page.setViewportSize({ width: 1600, height: 900 });
    await clickFirstVisibleButton(page, "Geometry");
    await clickGeometryControl(page, "geometry-mode-procedural");
    await clickGeometryControl(page, "geometry-workflow-step-create");
    await clickGeometryControl(page, "geometry-workflow-command-create-presets");
    await page.getByTestId("geometry-debug-scene-open-scene:torus-line-plane-construction").click();
    await configureGeometryViewerForConstructionPicking(page);
    await clickFirstVisibleButton(page, /^1 Create$/);
    await clickFirstVisibleButton(page, "Construct");

    await selectConstructPanelTab(page, "tree");
    await expect(page.locator('[data-construction-type="edge-line-through-two-vertices"]')).toHaveCount(2);
    await expect(page.locator('[data-construction-type="line-pair-plane-through-lines"]')).toHaveCount(1);
    await expect(page.getByTestId("geometry-derived-construction-torus-plane-through-lines")).toBeVisible();
    await expect(page.getByTestId("geometry-plane-construction-method-torus-plane-through-lines")).toHaveText("Through 2 Lines");
    await expect(page.getByTestId("geometry-plane-construction-input-torus-plane-through-lines-0")).toHaveText("Line A: Line A - extended torus edge");
    await expect(page.getByTestId("geometry-plane-construction-input-torus-plane-through-lines-1")).toHaveText("Line B: Line B - extended torus edge");
    await expect(page.getByTestId("geometry-plane-construction-input-torus-plane-through-lines-2")).toHaveText("Relation: Intersecting");
    await expect(page.getByTestId("geometry-plane-construction-result-torus-plane-through-lines")).toHaveText("Plane");
    await selectConstructPanelTab(page, "relations");
    await expect.poll(() => selectValue(page, "geometry-line-pair-source-a")).not.toBe("");
    await expect.poll(() => selectValue(page, "geometry-line-pair-source-b")).not.toBe("");
    await selectConstructPanelTab(page, "create");
    await page.getByTestId("geometry-plane-method-through-2-lines").click();
    await expect(page.getByTestId("geometry-plane-through-lines-preview-status")).toContainText("Preview plane is shown");
    await expect(page.getByTestId("geometry-plane-create-button")).toBeEnabled();
    await expect(page.getByTestId("geometry-plane-method-panel")).toBeVisible();
  } finally {
    if (app) await app.close().catch(() => undefined);
    await removeProfileDir(profileDir);
  }
});
