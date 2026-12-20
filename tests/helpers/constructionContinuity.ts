import { expect, type Page } from "@playwright/test";
import { fitGeometryViewport } from "../e2e/helpers/geometryViewportControls";
import { clickGeometryControl } from "./geometryControl";

export async function proceduralEditor(page: Page) {
  const editor = page.getByTestId("geometry-procedural-script-editor");
  const navigation = page.getByTestId("workspace-nav-geometry");
  await expect(navigation).toBeVisible();
  if (!(await editor.isVisible()) && (await navigation.getAttribute("aria-pressed")) !== "true")
    await navigation.click();
  // On reopen the editor can be docked with the primary navigation collapsed.
  await expect
    .poll(
      async () =>
        (await editor.isVisible()) || (await page.getByTestId("geometry-primary-navigation").isVisible()),
    )
    .toBe(true);
  if (!(await editor.isVisible())) {
    await clickGeometryControl(page, "geometry-mode-procedural");
    await clickGeometryControl(page, "geometry-open-script-workspace");
  }
  await expect(editor).toBeVisible();
  return editor;
}

const commands = 'M3DSceneSet["linked","Width"->9]';
const initial =
  "clear\nadd box as linked width=4 height=2 depth=3 color=#3366ff\nhide linked\nshow linked\nselect linked";
const finalScript = "set linked width=6";
export async function exerciseContinuity(page: Page) {
  await page.setViewportSize({ width: 1600, height: 1050 });
  const editor = await proceduralEditor(page);
  const status = page.getByTestId("geometry-script-execution-status");
  const current = page.getByLabel("Current geometry scene script", { exact: true });
  const width = async (n: number) => {
    await expect(current).toHaveValue(new RegExp("add box as linked width=" + n + "\\s"));
    await expect(current).toHaveValue(/select linked$/);
    await expect(page.getByTestId("geometry-scene-stats")).toContainText(/1 objects?\s+[·|]\s+1 visible/);
  };
  await editor.fill(initial);
  await editor.press("Control+Enter");
  await expect(status).toHaveText("Run applied");
  await width(4);
  const open = page.getByTestId("open-command-bar");
  const bar = page.getByRole("dialog", { name: "Math3D command bar" });
  const draft = bar.getByRole("textbox", { name: "Command bar" });
  await open.click();
  await draft.fill(commands);
  await draft.press("Control+Enter");
  await expect(bar.getByRole("region", { name: "Geometry changes" })).toContainText("width 4 → 9");
  await draft.press("Control+Shift+Enter");
  await expect(bar).toHaveCount(0);
  await proceduralEditor(page);
  await width(9);
  await expect(editor).toHaveValue(initial);
  await editor.fill(finalScript);
  await page.getByTestId("geometry-script-to-scene").click();
  await width(6);
  const undo = page.getByRole("button", { name: "Undo scene edit", exact: true });
  await undo.click();
  await width(9);
  await undo.click();
  await width(4);
  for (const n of [9, 6]) {
    await page.getByRole("button", { name: "Redo scene edit", exact: true }).click();
    await width(n);
  }
  await expect(editor).toHaveValue(finalScript);
  await page.getByRole("button", { name: "Construction exports" }).click();
  const panel = page.getByRole("dialog", { name: "Construction exports" });
  await expect(panel.getByRole("table")).toContainText("6 × 2 × 3");
  const history = panel.getByRole("list", { name: "Applied construction edits" });
  await expect(history.getByRole("listitem")).toHaveCount(3);
  await expect(history).toContainText(commands);
  await expect(panel.getByRole("button", { name: "Export snapshot" })).toBeEnabled();
  await expect(panel.getByRole("button", { name: "Export recorded history" })).toBeEnabled();
  await panel.getByRole("button", { name: "Close", exact: true }).click();
  await open.click();
  await expect(draft).toHaveValue(commands);
  await bar.getByRole("button", { name: "Close", exact: true }).click();
}

const constructionCoverage = async (page: Page) => {
  const canvas = page
    .getByTestId("geometry-viewer-panel")
    .getByTestId("surface-viewer-canvas-host")
    .locator("canvas")
    .first();
  return canvas.evaluate((element: HTMLCanvasElement) => {
    // Read a fresh GPU frame, not a page screenshot that can include HTML cards or controls.
    window.dispatchEvent(new Event("resize"));
    const gl = element.getContext("webgl2") ?? element.getContext("webgl");
    if (!gl) throw new Error("Geometry WebGL context is unavailable.");
    const pixels = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
    gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    let objectPixels = 0;
    for (let index = 0; index < pixels.length; index += 4) {
      const r = pixels[index],
        g = pixels[index + 1],
        b = pixels[index + 2],
        a = pixels[index + 3];
      // The selected surface can be drawn with the warm selection overlay.
      const material = b > 120 && b > r + 35 && b > g + 15;
      const selection = r > 165 && r > g + 40 && r > b + 35;
      if (a > 0 && (material || selection)) objectPixels += 1;
    }
    return objectPixels / (gl.drawingBufferWidth * gl.drawingBufferHeight);
  });
};
export async function compareTranslatedRender(page: Page) {
  const editor = await proceduralEditor(page);
  await editor.fill(initial);
  await editor.press("Control+Enter");
  await expect(page.getByTestId("geometry-script-execution-status")).toHaveText("Run applied");
  const source = page.getByLabel("Current geometry scene script", { exact: true });
  const snapshot = await source.inputValue();
  await fitGeometryViewport(page);
  // Reject a blank frame or coordinate axes alone.
  await expect.poll(() => constructionCoverage(page)).toBeGreaterThan(0.04);
  const area = await constructionCoverage(page);
  await page.getByRole("button", { name: "Preview translation" }).click();
  await page.getByRole("button", { name: "Review in command bar" }).click();
  const bar = page.getByRole("dialog", { name: "Math3D command bar" });
  const draft = bar.getByRole("textbox", { name: "Command bar" });
  await draft.press("Control+Enter");
  await expect(bar.getByRole("region", { name: "Geometry changes" })).toContainText("M3DSceneClear[]");
  await draft.press("Control+Shift+Enter");
  await expect(bar).toHaveCount(0);
  await proceduralEditor(page);
  await expect(source).toHaveValue(snapshot);
  await fitGeometryViewport(page);
  await expect
    .poll(async () => Math.abs((await constructionCoverage(page)) - area) / area)
    .toBeLessThan(0.02);
}
