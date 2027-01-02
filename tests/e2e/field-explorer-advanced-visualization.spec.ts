import { expect, test } from "@playwright/test";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow } from "./helpers/surfaceAppHarness";
import { launchRepoElectron } from "./helpers/electronLauncher";

async function launchGpuVolume(mode: "hardware" | "swiftshader") {
  const rawArgs = process.env.FEX_ACCEPT_GPU_ARGS;
  if (!rawArgs) return launchSurfaceApp({ MATH3D_GPU_MODE: mode });
  const profileDir = await mkdtemp(join(tmpdir(), "math3d-e2e-surface-"));
  const app = await launchRepoElectron({ args: [...rawArgs.split(" ").filter(Boolean), "."], cwd: process.cwd(),
    env: { ...process.env, APPDATA: profileDir, LOCALAPPDATA: profileDir, MATH3D_GPU_MODE: mode } });
  const page = await app.firstWindow();
  await expect(page.getByRole("heading", { name: /^math3d$/i, level: 1 })).toBeVisible();
  return { app, page, profileDir };
}

test("FEX-81/82/99 rays render on the requested WebGL backend with transferable opacity and point fallback", async ({}, info) => {
  test.setTimeout(180_000);
  const mode = process.env.FEX_ACCEPT_GPU === "hardware" ? "hardware" : "swiftshader";
  const desktop = await launchGpuVolume(mode);
  try {
    const page = desktop.page;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(desktop, 1440, 900);
    await page.getByTestId("workspace-nav-graphs").click();
    const menu = page.locator(".graph2d-toolbar-menu > summary");
    const dialog = page.getByRole("dialog", { name: "Import verified scientific dataset" });
    const preset = async (label: string) => {
      await menu.click();
      await page.getByRole("button", { name: "Scientific field presets" }).click();
      await page.getByRole("dialog", { name: "Scientific field presets" }).getByRole("button", { name: label }).click();
    };
    await preset("Quadratic potential volume");
    await dialog.getByRole("button", { name: "View verified volume" }).click();
    await expect(dialog.getByRole("figure", { name: /Verified volume for Potential scalar/ })).toBeVisible();
    await dialog.getByRole("button", { name: "Save field reference" }).click();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await preset("Swirling flow volume");
    await dialog.getByRole("button", { name: "Open in Field Explorer" }).click();
    await page.getByRole("button", { name: /Open Potential · scalar from dataset library/ }).click();
    const layer = page.getByTestId("scientific-explorer-field-layer");
    const rays = layer.getByTestId("field-ray-volume");
    const canvas = rays.locator("canvas");
    await expect(canvas).toBeVisible();
    await expect.poll(() => canvas.evaluate((el: HTMLCanvasElement) => {
      const bounds = el.getBoundingClientRect(), dpr = Math.min(1.5, Math.max(1, devicePixelRatio));
      return bounds.height > 0 && Math.abs(el.width - bounds.width * dpr) < 2 &&
        Math.abs(el.height - bounds.height * dpr) < 2;
    })).toBe(true);
    const graphics = await canvas.evaluate((el: HTMLCanvasElement) => {
      const gl = el.getContext("webgl2")!;
      const debug = gl.getExtension("WEBGL_debug_renderer_info");
      return { renderer: String(debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)),
        vendor: String(debug && gl.getParameter(debug.UNMASKED_VENDOR_WEBGL)),
        max3d: Number(gl.getParameter(gl.MAX_3D_TEXTURE_SIZE)),
        width: el.width, height: el.height };
    });
    const from = await desktop.app.evaluate(({ app }) => ({
      feature: app.getGPUFeatureStatus(), memory: app.getAppMetrics().filter(p => p.type === "GPU"),
    }));
    console.log(`Requested ${mode}; actual WebGL renderer is ${graphics.renderer}.`);
    if (mode === "hardware") {
      expect(graphics.renderer).toMatch(process.env.FEX_ACCEPT_REQUIRE_NVIDIA === "1" ? /NVIDIA/i : /NVIDIA|Intel|AMD/i);
      expect(from.feature.webgl2).toMatch(/^enabled/);
    } else expect(graphics.renderer).toMatch(/SwiftShader/i);
    expect(graphics.max3d).toBeGreaterThanOrEqual(64);
    await layer.getByText("GPU diagnostics", { exact: true }).click();
    await expect(layer.getByText(graphics.renderer, { exact: false })).toBeVisible();
    const steps = layer.getByText(/active ray steps/);
    await expect(steps).toContainText("96 active ray steps");
    await canvas.scrollIntoViewIfNeeded();
    const bounds = (await canvas.boundingBox())!;
    const x = bounds.x + bounds.width / 2, y = bounds.y + bounds.height / 2;
    await expect.poll(() => canvas.evaluate((el, point) => document.elementFromPoint(point.x, point.y) === el,
      { x, y })).toBe(true);
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 0; i < 21; i++) await page.mouse.move(x + i * 2, y + i % 4);
    await expect(steps).toContainText("32 active ray steps");
    await page.mouse.up();
    await expect(steps).toContainText("96 active ray steps");
    const orbitReadout = await layer.getByText(/drawing buffer · frame interval/).innerText();
    await layer.getByText("GPU diagnostics", { exact: true }).click();
    await layer.getByText("Volume transfer function", { exact: true }).click();
    const midpoint = layer.getByRole("group", { name: "Transfer stop 2" }).getByRole("slider", { name: "Opacity" });
    const opacity = layer.getByRole("group", { name: "Transfer stop 3" }).getByRole("slider", { name: "Opacity" });
    const packed = await layer.getByText(/intensity quantization step/).innerText();
    const initial = await canvas.screenshot();
    const times: number[] = [];
    for (const key of ["Home", "End", "Home", "End", "Home", "End"]) {
      const start = Date.now();
      await opacity.press(key);
      await expect(opacity).toHaveValue(key === "Home" ? "0" : "1");
      await page.evaluate(() => new Promise<void>(finish => requestAnimationFrame(() => requestAnimationFrame(() => finish()))));
      times.push(Date.now() - start);
    }
    await opacity.press("Home");
    await midpoint.press("Home");
    await expect(midpoint).toHaveValue("0");
    await page.evaluate(() => new Promise<void>(finish => requestAnimationFrame(() => requestAnimationFrame(() => finish()))));
    const changed = await canvas.screenshot();
    const pixelDelta = await page.evaluate(async ({ before, after }) => {
      const pixels = async (bytes: number[]) => {
        const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
        const copy = document.createElement("canvas");
        copy.width = 64; copy.height = 64;
        const ctx = copy.getContext("2d")!;
        ctx.drawImage(bitmap, 0, 0, 64, 64); bitmap.close();
        return ctx.getImageData(0, 0, 64, 64).data;
      };
      const a = await pixels(before), b = await pixels(after);
      return a.reduce((count, value, i) => count + (Math.abs(value - b[i]!) > 8 ? 1 : 0), 0);
    }, { before: [...initial], after: [...changed] });
    expect(pixelDelta).toBeGreaterThan(30);
    const after = await desktop.app.evaluate(({ app }) => app.getAppMetrics().filter(p => p.type === "GPU"));
    await info.attach(mode + "-rays-performance.json", { body: JSON.stringify({
      mode, graphics, feature: from.feature, firstGpuMetrics: from.memory, lastGpuMetrics: after,
      opacityChangeMs: times, changedChannelsOf16384: pixelDelta, transfer: packed, orbitReadout,
    }, null, 2), contentType: "application/json" });
    console.log(`FEX ray volume ${mode}: ${JSON.stringify({graphics, times, pixelDelta, packed, orbitReadout,
      feature: from.feature.webgl2, gpuWorkingSetKiB: after[0]?.memory?.workingSetSize})}`);
    // Lose the established context. Calling getContext on a replacement canvas
    // before R3F mounts would create a different context before its listener.
    await canvas.evaluate((el: HTMLCanvasElement) =>
      el.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext());
    await expect(layer.getByText(/ray volume unavailable/i)).toBeVisible();
    await expect(layer.getByRole("figure", { name: /Verified volume for Potential scalar/ })).toBeVisible();
    const explorer = page.getByRole("region", { name: "Scientific Field Explorer" });
    await explorer.getByRole("button", { name: "Quad views" }).click();
    const xy = layer.getByRole("figure", { name: "X/Y scalar slice" });
    await expect(xy).toBeVisible();
    await xy.locator('[data-scalar-sample="4-4"]').click();
    await expect(layer.getByTestId("scientific-explorer-linked-probe")).toContainText("Linked point");
    await expect(layer.getByRole("figure", { name: "X/Z scalar slice" })).toBeVisible();
    await expect(layer.getByRole("figure", { name: "Y/Z scalar slice" })).toBeVisible();
    await layer.getByRole("button", { name: "Retry WebGL volume" }).click();
    await expect(canvas).toBeVisible();
    const settings = explorer.getByText("View settings", { exact: true });
    await settings.click();
    const lighting = explorer.getByRole("slider", { name: "Volume gradient lighting" });
    await lighting.press("End");
    await expect(lighting).toHaveValue("1");
    await settings.click();
    await layer.getByText("Volume transfer function", { exact: true }).click();
    await midpoint.press("End");
    const pngPath = info.outputPath("field-scalar-volume-figure.png");
    const jsonPath = info.outputPath("field-scalar-volume-figure.json");
    await desktop.app.evaluate(({ BrowserWindow }, paths) => {
      BrowserWindow.getAllWindows()[0]!.webContents.session.on("will-download", (_, item) => {
        if (item.getFilename() === "field-scalar-volume-figure.png") item.setSavePath(paths.pngPath);
        if (item.getFilename() === "field-scalar-volume-figure.json") item.setSavePath(paths.jsonPath);
      });
    }, { pngPath, jsonPath });
    await layer.getByRole("button", { name: "Export scalar volume figure" }).click();
    await expect(layer.getByRole("status").filter({ hasText: "Scalar volume PNG and source metadata exported." }))
      .toBeVisible();
    await expect.poll(async () => (await readFile(pngPath).catch(() => null))?.length ?? 0).toBeGreaterThan(32);
    await expect.poll(async () => (await readFile(jsonPath).catch(() => null))?.length ?? 0).toBeGreaterThan(32);
    const png = await readFile(pngPath);
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([2200, 1600]);
    const colored = await page.evaluate(async bytes => {
      const image = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
      const plate = document.createElement("canvas");
      plate.width = 64; plate.height = 64;
      const context = plate.getContext("2d")!;
      context.drawImage(image, 80, 150, 2040, 1200, 0, 0, plate.width, plate.height);
      image.close();
      const pixels = context.getImageData(0, 0, 64, 64).data;
      let nonBackground = 0;
      for (let i = 0; i < pixels.length; i += 4)
        if (Math.abs(pixels[i]! - 13) + Math.abs(pixels[i + 1]! - 23) + Math.abs(pixels[i + 2]! - 38) > 40)
          nonBackground++;
      return nonBackground;
    }, Array.from(png));
    expect(colored).toBeGreaterThan(40);
    const caption = JSON.parse(await readFile(jsonPath, "utf8"));
    expect(caption.format).toBe("math3d.field-scalar-volume-figure");
    expect(caption.verification.sampleShape).toEqual([17, 17, 17]);
    expect(caption.verification.sceneFingerprint).toBe(caption.source.reference.sceneFingerprint);
    expect(caption.verification.sampleSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(caption.camera.projection).toHaveLength(16);
    expect(caption.probe).toHaveLength(3);
    expect(caption.rendering.stops[1].opacity).toBe(1);
    expect(caption.rendering.lighting).toBe(1);
    await info.attach("scalar-volume-figure.png", { body: png, contentType: "image/png" });
    await layer.getByLabel("Volume representation").selectOption("points");
    await expect(layer.getByRole("figure", { name: /Verified volume for Potential scalar/ })).toBeVisible();
    await expect(canvas).toHaveCount(0);
  } finally { await closeSurfaceApp(desktop); }
});

test("FEX-83/84/95/98 concurrent native surfaces, exact measurements and figure survive Project reopen", async ({}, info) => {
  test.setTimeout(180_000);
  const desktop = await launchSurfaceApp({ MATH3D_GPU_MODE: "swiftshader" });
  try {
    const page = desktop.page;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(desktop, 1440, 900);
    await page.getByTestId("workspace-nav-graphs").click();
    await page.locator(".graph2d-toolbar-menu > summary").click();
    await page.getByRole("button", { name: "Scientific Field Explorer" }).click();
    let explorer = page.getByRole("region", { name: "Scientific Field Explorer" });
    await explorer.getByRole("button", { name: "Place probe at selected coordinates" }).click();
    const viewTools = explorer.getByRole("group", { name: "Field workspace tools" });
    await viewTools.getByText("View settings", { exact: true }).click();
    await viewTools.getByLabel("Preset name").fill("Native probe");
    await viewTools.getByRole("button", { name: "Save view preset" }).click();
    await viewTools.getByText("View settings", { exact: true }).click();
    let tools = explorer.locator(".fex-scientific-tools");
    await tools.getByText("Scientific tools", { exact: true }).click();
    await tools.getByText("Volume, surfaces and flow geometry", { exact: true }).click();
    await tools.getByLabel(/Speed isosurface levels/).fill("1, 2");
    await tools.getByRole("button", { name: "Apply speed levels" }).click();
    await expect(tools.getByRole("status")).toContainText(/1: [1-9]\d* triangles.*2: [1-9]\d* triangles/);
    await tools.getByRole("button", { name: "Clip through physical probe" }).click();
    await tools.getByLabel("Clip normal x, y, z").fill("0, 1, 0");
    await tools.getByRole("button", { name: "Clip through physical probe" }).click();
    await tools.getByText("Volume, surfaces and flow geometry", { exact: true }).click();
    await tools.getByText("Physical measurements", { exact: true }).click();
    await tools.getByRole("button", { name: "Use current probe as A" }).click();
    await tools.getByText("Scientific tools", { exact: true }).click();
    const pngPath = info.outputPath("field-explorer-figure.png");
    const captionPath = info.outputPath("field-explorer-figure.json");
    await desktop.app.evaluate(({ BrowserWindow }, paths) => {
      BrowserWindow.getAllWindows()[0]!.webContents.session.on("will-download", (_, item) => {
        if (item.getFilename() === "field-explorer-figure.png") item.setSavePath(paths.pngPath);
        if (item.getFilename() === "field-explorer-figure.json") item.setSavePath(paths.captionPath);
      });
    }, { pngPath, captionPath });
    await explorer.getByRole("button", { name: "Export publication figure" }).click();
    await expect.poll(async () => (await readFile(pngPath).catch(() => null))?.length ?? 0).toBeGreaterThan(32);
    await expect.poll(async () => (await readFile(captionPath).catch(() => null))?.length ?? 0).toBeGreaterThan(32);
    const png = await readFile(pngPath);
    const caption = JSON.parse(await readFile(captionPath, "utf8"));
    expect(png.readUInt32BE(16)).toBe(2200); expect(png.readUInt32BE(20)).toBe(1600);
    expect(caption.verification.levels.map((s: {triangles: number}) => s.triangles)).toHaveLength(2);
    await info.attach("field-figure.png", { body: png, contentType: "image/png" });
    await explorer.getByRole("button", { name: "Save document" }).click();
    await explorer.getByRole("button", { name: "Back to Graphs" }).click();
    await page.getByTestId("projects-toggle").click();
    const panel = page.getByTestId("project-explorer-panel");
    await panel.getByTestId("project-save").click();
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.project.v1")!));
    const checkpoint = saved.workspace.entries.find((item: {module: string}) => item.module === "vector3d");
    expect(checkpoint.checkpoint.workspace.advancedDisplay).toMatchObject({
      levels: [1, 2], planes: [{ normal: [1, 0, 0] }, { normal: [0, 1, 0] }],
      measurementPoints: [checkpoint.checkpoint.workspace.probe],
    });
    expect(checkpoint.checkpoint.workspace.studio.presets[0]).toMatchObject({ name: "Native probe",
      source: checkpoint.expected, view: { probe: checkpoint.checkpoint.workspace.probe } });
    await page.reload();
    if (!await panel.isVisible()) await page.getByTestId("projects-toggle").click();
    await panel.getByTestId(`project-preview-${saved.identity.id}`).click();
    await panel.getByTestId(`project-open-field-explorer-${checkpoint.expected.id}`).click();
    if (await panel.isVisible()) await page.getByTestId("projects-toggle").click();
    explorer = page.getByRole("region", { name: "Scientific Field Explorer" });
    tools = explorer.locator(".fex-scientific-tools");
    await tools.getByText("Scientific tools", { exact: true }).click();
    await tools.getByText("Volume, surfaces and flow geometry", { exact: true }).click();
    await expect(tools.getByLabel(/Speed isosurface levels/)).toHaveValue("1, 2");
    await expect(tools.getByRole("button", { name: "Remove plane 2" })).toBeVisible();
    await tools.getByText("Scientific tools", { exact: true }).click();
    await explorer.getByText("View settings", { exact: true }).click();
    await explorer.getByRole("button", { name: "Restore Native probe" }).click();
    await expect(explorer.getByTestId("vector-field3d-3d-probe")).toBeVisible();
  } finally { await closeSurfaceApp(desktop); }
});
