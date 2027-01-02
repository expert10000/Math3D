import { expect, test } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { browserScientificBundle } from "../fixtures/graph-field/browserScientificBundle";
import { expectProjectOpened } from "../helpers/projectOpen";

const { zipSync } = createRequire(resolve("renderer/package.json"))("fflate");

test("browser Field Explorer switches native layouts and retains keyboard panel choices", async ({ page }, testInfo) => {
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/");
  const panel = page.getByTestId("project-explorer-panel");
  await page.getByTestId("projects-toggle").click();
  const header = panel.getByTestId("project-explorer-header");
  if (!await header.getByText("More", { exact: true }).isVisible()) {
    const details = header.getByTestId("project-detail-toggle");
    if (!await details.isVisible()) await header.getByTestId("project-gallery-layout-toggle").click();
    if (!await header.getByText("More", { exact: true }).isVisible()) await details.click();
  }
  await header.getByText("More", { exact: true }).click();
  await header.getByRole("button", { name: "Import / export" }).click();
  await panel.getByTestId("scientific-import-zip").setInputFiles({ name: "flow.sscene.zip",
    mimeType: "application/zip", buffer: Buffer.from(zipSync(Object.fromEntries(
      browserScientificBundle().map(file => [file.path, file.bytes])))) });
  await panel.getByTestId("project-import-open").click();
  await expectProjectOpened(panel);
  if (await panel.isVisible()) await page.getByTestId("projects-toggle").click();
  await page.getByTestId("workspace-nav-graphs").click();
  const explorer = page.getByTestId("scientific-field-explorer");
  await expect(explorer).toBeVisible();
  const tools = explorer.getByRole("group", { name: "Field workspace tools" });
  const pipeline = explorer.getByRole("region", { name: "Visualization pipeline" });
  await expect(pipeline.getByText("Orthogonal slices", { exact: false })).toBeVisible();
  await tools.getByLabel("Sources width").press("ArrowRight");
  await expect(tools.getByLabel("Sources width")).toHaveValue("305");
  await tools.getByRole("button", { name: "− Inspector" }).press("Enter");
  await expect(explorer.locator("#fex-inspector")).toBeHidden();
  await tools.getByRole("button", { name: "Split views" }).click();
  await expect(explorer).toHaveAttribute("data-layout", "split");
  const before = await page.evaluate(() => {
    const pressure = new Uint8Array(32 * 1024 * 1024);
    pressure.fill(1);
    Reflect.set(window, "__fexMemoryPressure", pressure);
    const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
    const sampling = { peak: memory?.usedJSHeapSize ?? null, frame: 0 };
    const measure = () => {
      if (memory) sampling.peak = Math.max(sampling.peak ?? 0, memory.usedJSHeapSize);
      sampling.frame = requestAnimationFrame(measure);
    };
    sampling.frame = requestAnimationFrame(measure);
    Reflect.set(window, "__fexMemorySampling", sampling);
    return { at: performance.now(), jsHeapBytes: memory?.usedJSHeapSize ?? null };
  });
  await tools.getByRole("button", { name: "Quad views" }).click();
  await expect(explorer.locator(".vector-field3d-linked-cell")).toHaveCount(4);
  await tools.getByRole("button", { name: "Link slice cameras" }).click();
  await expect(tools.getByRole("button", { name: "Link slice cameras" })).toHaveAttribute("aria-pressed", "true");
  await tools.getByRole("button", { name: "+ Inspector" }).click();
  await explorer.getByRole("button", { name: "Preview all views", exact: true }).first().click();
  await explorer.getByRole("button", { name: "Zoom xy in" }).click();
  await explorer.getByRole("button", { name: "Pan xz right" }).click();
  const maps = explorer.locator(".vector-field3d-linked-cell .vector-field3d-slice > svg");
  await expect(maps).toHaveCount(3);
  const camera = explorer.getByRole("group", { name: "3D camera viewport" }).locator("canvas");
  await expect(camera).toBeVisible();
  const cameraBounds = (await camera.boundingBox())!;
  expect(cameraBounds.height).toBeGreaterThanOrEqual(260);
  expect(cameraBounds.height).toBeLessThanOrEqual(640);
  const sample = await page.evaluate(() => {
    const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
    const sampling = Reflect.get(window, "__fexMemorySampling") as { peak: number | null; frame: number };
    cancelAnimationFrame(sampling.frame);
    Reflect.deleteProperty(window, "__fexMemorySampling");
    Reflect.deleteProperty(window, "__fexMemoryPressure");
    return { at: performance.now(), jsHeapBytes: memory?.usedJSHeapSize ?? null, peak: sampling.peak };
  });
  const profile = testInfo.outputPath("quad-resource-sample.json");
  await writeFile(profile, JSON.stringify({ fixture: "browser field bundle", pressureBytes: 32 * 1024 * 1024,
    elapsedMs: sample.at - before.at, jsHeapBeforeBytes: before.jsHeapBytes,
    jsHeapAfterBytes: sample.jsHeapBytes, sampledPeakJsHeapBytes: sample.peak }, null, 2));
  await testInfo.attach("quad-resource-sample.json", { contentType: "application/json", path: profile });
  const boxes = await maps.evaluateAll(nodes => nodes.map(n => n.getAttribute("viewBox")));
  expect(new Set(boxes).size).toBe(1);
  expect(boxes[0]).not.toBe("0 0 640 560");
  const checkpoint = () => page.evaluate(() => sessionStorage.getItem("math3d.scientific-field-explorer.session.v1"));
  const saved = await checkpoint();
  expect(saved).toBeTruthy();
  const mode = tools.getByLabel("Field workspace mode");
  await mode.selectOption("guided");
  await expect(explorer.getByRole("list", { name: "Guided field workflow" })).toBeVisible();
  await mode.selectOption("native");
  await expect(explorer.locator("#fex-sources")).toBeHidden();
  await expect(explorer.locator("#fex-inspector")).toBeHidden();
  await expect(explorer).toHaveAttribute("data-layout", "quad");
  await explorer.getByText("Clipping and slice plane", { exact: true }).click();
  await expect(explorer.getByRole("slider", { name: "Slide x min clip face" })).toBeVisible();
  await mode.selectOption("full");
  await expect(explorer.locator("#fex-inspector")).toBeVisible();
  expect(await checkpoint()).toBe(saved);
  expect(await maps.evaluateAll(nodes => nodes.map(n => n.getAttribute("viewBox")))).toEqual(boxes);
  const settings = tools.getByText("View settings", { exact: true });
  await settings.click();
  await tools.getByLabel("Vector color map").selectOption("viridis");
  await tools.getByLabel("Preset name").fill("Linked quad");
  await tools.getByRole("button", { name: "Save view preset" }).click();
  await settings.click();
  await tools.getByRole("button", { name: "Single view" }).click();
  await settings.click();
  await tools.getByLabel("Vector color map").selectOption("gray");
  await tools.getByRole("button", { name: "Restore Linked quad" }).click();
  await expect(explorer).toHaveAttribute("data-layout", "quad");
  await expect(tools.getByLabel("Vector color map")).toHaveValue("viridis");
  await settings.click();
  await expect(maps).toHaveCount(3);
  expect(await maps.evaluateAll(nodes => nodes.map(n => n.getAttribute("viewBox")))).toEqual(boxes);
  await explorer.screenshot({ path: testInfo.outputPath("field-studio-desktop.png") });
  await tools.getByRole("button", { name: "− Inspector" }).click();
  await tools.getByRole("button", { name: "Single view" }).click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.field-explorer.panels.v1")!)))
    .toMatchObject({ sources: 305, hideInspector: true });
  await expect(explorer.locator("#fex-inspector")).toBeHidden();
  await page.setViewportSize({ width: 740, height: 800 });
  await tools.getByRole("button", { name: "Reset panels" }).click();
  await expect(explorer.locator("#fex-inspector")).toBeVisible();
  const viewer = explorer.locator(".scientific-field-explorer-viewer");
  await expect(viewer).toBeVisible();
  expect((await viewer.boundingBox())!.y).toBeLessThan((await explorer.locator("#fex-sources").boundingBox())!.y);
  await tools.getByRole("button", { name: "Quad views" }).click();
  await explorer.getByRole("button", { name: "Preview all views", exact: true }).first().click();
  await expect(maps).toHaveCount(3);
  await viewer.evaluate(element => element.scrollIntoView({ block: "start" }));
  await explorer.screenshot({ path: testInfo.outputPath("field-studio-narrow.png") });
  await page.setViewportSize({ width: 1440, height: 900 });
  await tools.getByText("Scientific tools", { exact: true }).click();
  await tools.getByText("VTK exchange", { exact: true }).click();
  const vtk = tools.getByText("VTK exchange", { exact: true }).locator("..");
  const vtkFrame = (name: string, speed: number) => ({ name, mimeType: "text/plain", buffer: Buffer.from(
    "# vtk DataFile Version 3.0\nAdvection\nASCII\nDATASET STRUCTURED_POINTS\n" +
    "DIMENSIONS 2 2 2\nORIGIN 0 0 0\nSPACING 1 1 1\nPOINT_DATA 8\nVECTORS drift double\n" +
    `${speed} 0 0\n`.repeat(8)) });
  await vtk.getByLabel("VTK source files").setInputFiles([vtkFrame("early.vtk", 1), vtkFrame("late.vtk", 2)]);
  await vtk.getByLabel("early.vtk frame time (s)").fill("0");
  await vtk.getByLabel("late.vtk frame time (s)").fill("2");
  const converted = page.waitForEvent("download");
  await vtk.getByRole("button", { name: "Convert VTK to Project" }).click();
  const archived = JSON.parse(await readFile((await (await converted).path())!, "utf8"));
  expect(archived.project.workspace.timeSources[0].source.frames.map((frame: { time: number }) => frame.time)).toEqual([0, 2]);
  await tools.getByText("VTK exchange", { exact: true }).click();
  await tools.getByText("Cross-module return selection", { exact: true }).click();
  const handoff = tools.getByText("Cross-module return selection", { exact: true }).locator("..");
  await handoff.getByLabel("Destination").selectOption("kernel-lab");
  const returnFile = page.waitForEvent("download");
  await handoff.getByRole("button", { name: "Export return selection" }).click();
  const checkpointBytes = await readFile((await (await returnFile).path())!);
  expect(JSON.parse(checkpointBytes.toString("utf8")).destination).toBe("kernel-lab");
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(handoff).toHaveAttribute("open", "");
  await tools.getByRole("button", { name: "Single view" }).click();
  await expect(explorer).toHaveAttribute("data-layout", "three-pane");
  await expect(handoff).toHaveAttribute("open", "");
  await handoff.getByLabel("Restore return selection").setInputFiles({
    name: "field-workspace-return.json", mimeType: "application/json", buffer: checkpointBytes,
  });
  await expect(handoff.getByRole("status")).toContainText("Exact return selection restored.");
  await expect(explorer).toHaveAttribute("data-layout", "quad");
  await page.setViewportSize({ width: 1440, height: 900 });
  await tools.getByText("Scientific tools", { exact: true }).click();
  await tools.getByText("Scientific studies", { exact: true }).click();
  await tools.getByLabel("Scientific field study").selectOption("heat-3");
  await tools.getByRole("button", { name: "Open study field" }).click();
  const reference = explorer.getByRole("region", { name: "Scientific study reference" });
  await expect(reference.getByRole("heading")).toHaveText("Gaussian heat pulse · t = 3 s");
  await expect(reference.getByRole("row", { name: /Temperature above ambient/ })).toContainText(" K");
  await expect(reference.getByRole("caption")).toHaveText("Analytic reference at (1, 0, 0)");
  await expect(explorer.getByRole("figure", { name: "3D vector arrow renderer" })).toBeVisible();
  for (const [study, quantity, reading] of [
    ["helical-vortex", "Q criterion", "4 1/s²"],
    ["crossed-drift", "Guiding-center drift y", "-2 m/s"],
  ] as const) {
    const studies = tools.getByLabel("Scientific field study");
    if (!await studies.isVisible()) await tools.getByText("Scientific studies", { exact: true }).click();
    await studies.selectOption(study);
    await tools.getByRole("button", { name: "Open study field" }).click();
    await expect(reference.getByRole("row", { name: new RegExp(quantity) }).getByRole("cell")).toHaveText(reading);
  }
  const studies = tools.getByLabel("Scientific field study");
  if (!await studies.isVisible()) await tools.getByText("Scientific studies", { exact: true }).click();
  await studies.selectOption("abc-1");
  await tools.getByLabel("Experiment parameter").selectOption("abc-2");
  await tools.getByRole("button", { name: "Open study field" }).click();
  await expect(reference.getByRole("row", { name: /Curl magnitude/ }).getByRole("cell")).toHaveText(/3[.,]464 1\/s/);
  if (!await studies.isVisible()) await tools.getByText("Scientific studies", { exact: true }).click();
  await studies.selectOption("gaussian-vortex-core");
  await tools.getByRole("button", { name: "Open study field" }).click();
  await expect(reference.getByRole("heading")).toHaveText("Gaussian vortex core");
  const analysis = explorer.locator(".fex-scientific-tools");
  await analysis.getByText("Scientific tools", { exact: true }).click();
  await analysis.getByText("Vortex core scan", { exact: true }).click();
  const scan = analysis.getByText("Vortex core scan", { exact: true }).locator("..");
  await scan.getByLabel("Samples per scan axis").selectOption("5");
  await scan.getByRole("button", { name: "Extract vortex core candidates" }).click();
  await expect(scan.getByRole("status")).toContainText("5 core candidates · 1 core traces");
  const download = page.waitForEvent("download");
  await scan.getByRole("button", { name: "Export core scan" }).click();
  const report = JSON.parse(await readFile((await (await download).path())!, "utf8"));
  expect(report.traces).toEqual([[0, 1, 2, 3, 4]]);
  expect(report.candidates.map((item: { position: number[] }) => item.position)).toEqual(
    [-4, -2, 0, 2, 4].map(z => [0, 0, z]));
  await scan.getByLabel("Minimum Q contrast").fill("2");
  await scan.getByLabel("Minimum Q contrast").press("Tab");
  await scan.getByRole("button", { name: "Extract vortex core candidates" }).click();
  await expect(scan.getByRole("status")).toContainText("0 core candidates · 0 core traces");
});
