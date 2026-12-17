import { chooseGeometryOrientation, setGeometryViewportQuality, fitGeometryViewport } from "./helpers/geometryViewportControls";
import { clickGeometryControl } from "../helpers/geometryControl";
import { test, expect, type Page } from "@playwright/test";
import { PNG } from "pngjs";
import { readFile } from "node:fs/promises";
import type { GeometryReportEvidence } from "../../renderer/src/geometry/geometryReport";
import { launchSurfaceApp, closeSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

function geometryReportExportCapture(page: Page) {
  const captureExports = () => page.evaluate(() => {
    const blobs = new Map<string, Blob>();
    const create = URL.createObjectURL.bind(URL), click = HTMLAnchorElement.prototype.click;
    const state = window as Window & { geometryReportExports?: Record<string, Promise<string>> };
    const exports: Record<string, Promise<string>> = {};
    state.geometryReportExports = exports;
    URL.createObjectURL = (body: Blob | MediaSource) => {
      const url = create(body);
      if (body instanceof Blob) blobs.set(url, body);
      return url;
    };
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
      const blob = blobs.get(this.href);
      if (!this.download.startsWith("geometry-report-") || !blob) return click.call(this);
      const key = this.download.startsWith("geometry-report-saved-") ? "saved" : this.download.split(".").at(-1)!;
      exports[key] = blob.text();
    };
  });
  const readExport = (key: string) => page.evaluate((format) => {
    const state = window as Window & { geometryReportExports?: Record<string, Promise<string>> };
    return state.geometryReportExports?.[format] ?? null;
  }, key);
  return { captureExports, readExport };
}

test("Geometry measures and isolates both sides of a solid section in the main viewer", async ({}, info) => {
  test.setTimeout(240000);
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const page = app.page, errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1100);
    await page.getByTestId("workspace-nav-geometry").click();
    if (await page.getByTestId("geometry-mode-workflow-expand").isVisible()) await page.getByTestId("geometry-mode-workflow-expand").click();
    await clickGeometryControl(page, "geometry-mode-procedural");
    await clickGeometryControl(page, "geometry-professional-action-more");
    await page.getByTestId("geometry-procedural-script-editor").fill(
      "clear\nadd box as cut width=2 height=2 depth=2 x=-1.25 color=#f02020 name=Cut\n" +
      "add box as witness width=2 height=2 depth=2 x=1.25 color=#2050f0 name=Witness\nselect cut");
    await page.getByRole("button", { name: "Run script → scene", exact: true }).click();
    await page.getByTestId("geometry-professional-panel-analysis").click();
    const viewer = page.getByTestId("geometry-viewer-panel");
    await chooseGeometryOrientation(viewer, "xy");
    await expect(page.getByTestId("app-status-bar")).toContainText("camera planar · XY");
    await fitGeometryViewport(viewer);

    const offset = page.getByLabel("Section offset", { exact: true });
    const pos = page.getByTestId("geometry-section-positive-volume");
    const neg = page.getByTestId("geometry-section-negative-volume");
    const view = page.getByLabel("Section view", { exact: true });
    const measure = page.getByRole("button", { name: "Measure both sides", exact: true });
    const expectVolumes = async (positive: number, negative: number) => {
      await expect(pos).toHaveText(positive.toPrecision(7));
      await expect(neg).toHaveText(negative.toPrecision(7));
    };
    await offset.fill("0.5");
    const presets = page.getByRole("region", { name: "Layer presets", exact: true });
    const sectionPreset = presets.getByRole("button", { name: "Section and volume", exact: true });
    await expect(sectionPreset).toHaveAttribute("aria-pressed", "false");
    await sectionPreset.click();
    await expect(sectionPreset).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("geometry-section-volume-target")).toBeFocused();
    await expect(page.getByLabel("Show curve", { exact: true })).toBeChecked();
    const cap = page.getByLabel("Show cap", { exact: true });
    await expect(cap).toBeChecked();
    await expect(page.getByTestId("app-status-bar")).toContainText(/\bCut\b/);
    await expect(measure).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Create mesh from this side", exact: true })).toHaveCount(0);
    await expectVolumes(2, 6);
    await expect(page.getByTestId("geometry-section-area")).toHaveText("area: 4.0000");
    await cap.uncheck();
    await expect(sectionPreset).toHaveAttribute("aria-pressed", "false");

    // Look along Z and cut along X so the change in side size is visible without moving the camera.
    await page.getByLabel("Section plane", { exact: true }).selectOption("yz");
    const host = viewer.getByTestId("surface-viewer-canvas-host");
    const canvas = host.locator("canvas");
    await expect(host).toHaveAttribute("data-rendered-mesh-count", "2");
    const countSolidPixels = async (screenshot?: string) => {
      const { data } = PNG.sync.read(await canvas.screenshot(screenshot ? { path: screenshot } : {}));
      let red = 0, blue = 0;
      for (let i = 0; i < data.length; i += 4) {
        const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
        if (r > g + 35 && r > b + 35) red++;
        if (b > r + 35 && b > g + 35) blue++;
      }
      return { red, blue };
    };
    const whole = await countSolidPixels();
    expect(whole.red).toBeGreaterThan(100);
    expect(whole.blue).toBeGreaterThan(100);
    await view.selectOption("positive");
    await expect.poll(async () => {
      const { red, blue } = await countSolidPixels();
      return red > whole.red * .12 && red < whole.red * .4 && blue > whole.blue * .85;
    }).toBe(true);
    await countSolidPixels(info.outputPath("section-positive-side.png"));
    await view.selectOption("negative");
    await expect.poll(async () => {
      const { red, blue } = await countSolidPixels();
      return red > whole.red * .6 && red < whole.red * .9 && blue > whole.blue * .85;
    }).toBe(true);
    await countSolidPixels(info.outputPath("section-negative-side.png"));
    await offset.fill("0");
    await expectVolumes(4, 4);
    await expect(view).toHaveValue("negative");
    await view.selectOption("whole");
    await expect.poll(async () => (await countSolidPixels()).red).toBeGreaterThan(whole.red * .95);

    await clickGeometryControl(page, "geometry-professional-panel-object");
    await page.getByTestId("geometry-object-param-depth").fill("3");
    await page.getByTestId("geometry-professional-panel-analysis").click();
    await expectVolumes(6, 6);
    await expect(page.getByTestId("geometry-section-area")).toHaveText("area: 6.0000");
    await offset.fill("1");
    await expect(page.getByTestId("geometry-section-volume-unavailable")).toContainText("clean plane crossing");
    await expect(view).toHaveCount(0);

    expect(errors).toEqual([]);
  } finally { await closeSurfaceApp(app); }
});

test("Geometry finds a target volume, then moves and reopens the editable half", async () => {
  test.setTimeout(240000);
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const page = app.page, errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1100);
    await page.getByTestId("workspace-nav-geometry").click();
    const expand = page.getByTestId("geometry-mode-workflow-expand");
    if (await expand.isVisible()) await expand.click();
    await clickGeometryControl(page, "geometry-mode-procedural");
    await clickGeometryControl(page, "geometry-open-script-workspace");
    await page.getByTestId("geometry-procedural-script-editor").fill(
      "clear\nadd box as cut_stock width=2 height=2 depth=2 name=CutStock\nselect cut_stock");
    await page.getByRole("button", { name: "Run script → scene", exact: true }).click();
    const analysis = page.getByTestId("geometry-professional-panel-analysis");
    const scenePanel = page.getByTestId("geometry-professional-panel-scene");
    const provenance = page.getByTestId("geometry-section-mesh-provenance");
    const verifyVolume = async (value: string) => {
      await analysis.click();
      await page.getByRole("button", { name: "volume / area / centroid / bounds" }).click();
      await expect(page.getByTestId("geometry-analysis-active-result")).toContainText(`Volume: ${value}`);
    };
    await analysis.click();
    const offset = page.getByLabel("Section offset", { exact: true });
    const target = page.getByLabel("Positive-side volume target (%)", { exact: true });
    const find = page.getByRole("button", { name: "Find offset", exact: true });
    const view = page.getByLabel("Section view", { exact: true });
    await offset.fill("-0.25");
    await target.fill("100");
    await find.click();
    await expect(page.getByTestId("geometry-section-target-error")).toContainText("less than 100%");
    await expect(offset).toHaveValue("-0.25");

    const create = page.getByRole("button", { name: "Create mesh from this side", exact: true });
    await target.fill("50");
    await find.click();
    await expect(offset).toHaveValue("0");
    await expect(page.getByTestId("geometry-section-positive-share")).toHaveText("50.0000%");
    await expect(create).toHaveCount(0);
    await view.selectOption("positive");
    await target.fill("25");
    await target.press("Enter");
    await expect(offset).toHaveValue("0.5");
    await expect(view).toHaveValue("positive");
    await expect(page.getByTestId("geometry-section-positive-share")).toHaveText("25.0000%");
    await expect(page.getByTestId("geometry-section-positive-volume")).toHaveText("2.000000");
    await expect(page.getByTestId("geometry-section-negative-volume")).toHaveText("6.000000");
    await expect(page.getByTestId("geometry-section-target-error")).toHaveCount(0);
    await expect(page.getByTestId("geometry-viewer-panel").getByTestId("surface-viewer-canvas-host"))
      .toHaveAttribute("data-rendered-mesh-count", "1");
    await create.click();
    await expect(provenance).toContainText("CutStock · source revision 1 · positive section side");
    await expect(provenance).toContainText("Plane origin");
    const recordedCut = await provenance.innerText();
    await verifyVolume("2.0000");

    const transform = page.getByTestId("geometry-professional-tool-modify");
    const positionX = page.getByTestId("geometry-transform-position-x");
    await transform.click();
    await expect(positionX).toHaveValue("0");
    await positionX.fill("4");
    await clickGeometryControl(page, "geometry-professional-panel-object");
    await transform.click();
    await expect(positionX).toHaveValue("4");

    await page.getByTestId("projects-toggle").click();
    const projects = page.getByTestId("project-explorer-panel");
    await projects.getByTestId("project-new-geometry-mesh").click({ timeout: 90000 });
    await projects.getByTestId("project-title").fill("Editable section half");
    await projects.getByTestId("project-save").click();
    await expect(projects.getByTestId("project-message")).toContainText("Saved", { timeout: 30000 });

    await page.reload();
    await page.getByTestId("projects-toggle").click();
    await projects.getByTestId("project-view-saved").click();
    await projects.getByTestId("project-restore-saved").click();
    await projects.getByTestId("project-import-open").click();
    await expect(page.getByTestId("project-geometry-editor")).toBeVisible();
    const closeProjects = projects.getByRole("button", { name: "Close project explorer", exact: true });
    if (await closeProjects.isVisible()) await closeProjects.click();
    await page.getByTestId("workspace-nav-geometry").click();
    if (await expand.isVisible()) await expand.click();
    await scenePanel.click();
    const rows = page.getByTestId("scene-tree-rows").first();
    const selectObject = async (name: string) => {
      const row = rows.locator("button[aria-pressed]").filter({ has: page.getByText(name, { exact: true }) });
      if (await row.getAttribute("aria-pressed") !== "true") await row.click();
      await expect(row).toHaveAttribute("aria-pressed", "true");
    };
    await selectObject("CutStock");
    await transform.click();
    await expect(positionX).toHaveValue("0");
    await scenePanel.click();
    await selectObject("CutStock · positive section half");
    await clickGeometryControl(page, "geometry-professional-panel-object");
    await expect(provenance).toHaveText(recordedCut, { useInnerText: true });
    await transform.click();
    await expect(positionX).toHaveValue("4");
    await verifyVolume("2.0000");
    expect(errors).toEqual([]);
  } finally { await closeSurfaceApp(app); }
});

test("Geometry measures analytic sections of a rotated ellipsoid", async () => {
  test.setTimeout(180_000);
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const { page } = app, errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1100);
    await page.getByTestId("workspace-nav-geometry").click();
    await clickGeometryControl(page, "geometry-mode-procedural");
    await clickGeometryControl(page, "geometry-open-script-workspace");
    await page.getByTestId("geometry-procedural-script-editor").fill(
      "clear\nadd sphere as ellipsoid radius=1 widthSegments=7 heightSegments=4 x=3 y=-2 z=5 sx=2 rz=90 name=Ellipsoid\nselect ellipsoid");
    await page.getByRole("button", { name: "Run script → scene", exact: true }).click();

    await clickGeometryControl(page, "geometry-professional-panel-analysis");
    const section = page.getByTestId("geometry-section-controls");
    const plane = section.getByLabel("Section plane", { exact: true });
    const offset = section.getByLabel("Section offset", { exact: true });
    const analytic = section.getByRole("region", { name: "Analytic section", exact: true });
    const meshArea = section.getByTestId("geometry-section-area");
    const area = analytic.getByTestId("geometry-analytic-section-area");
    const expectVolumes = async (positive: number, negative: number) => {
      const format = (value: number) => value === 0 ? "0" : value.toPrecision(7);
      await expect(analytic.getByTestId("geometry-analytic-section-positive-volume")).toHaveText(`${format(positive)} scene units³`);
      await expect(analytic.getByTestId("geometry-analytic-section-negative-volume")).toHaveText(`${format(negative)} scene units³`);
    };

    await plane.selectOption("xz");
    await offset.fill("1");
    const expectedArea = (3 * Math.PI / 4).toPrecision(7) + " scene units²";
    await expect(area).toHaveText(expectedArea);
    await expectVolumes(5 * Math.PI / 12, 9 * Math.PI / 4);
    const coarse = await meshArea.innerText();

    await clickGeometryControl(page, "geometry-professional-panel-object");
    await page.getByTestId("geometry-object-param-widthSegments").fill("32");
    await page.getByTestId("geometry-object-param-heightSegments").fill("20");
    await clickGeometryControl(page, "geometry-professional-panel-analysis");
    await expect(meshArea).not.toHaveText(coarse);
    await expect(area).toHaveText(expectedArea);
    await expectVolumes(5 * Math.PI / 12, 9 * Math.PI / 4);

    await plane.selectOption("custom");
    await section.getByRole("spinbutton", { name: "ny", exact: true }).fill("-1");
    await section.getByRole("spinbutton", { name: "nz", exact: true }).fill("0");
    await offset.fill("-1");
    await expect(area).toHaveText(expectedArea);
    await expectVolumes(9 * Math.PI / 4, 5 * Math.PI / 12);

    await plane.selectOption("xz");
    await offset.fill("2");
    await expect(analytic.getByText("Tangent contact", { exact: true })).toBeVisible();
    await expect(area).toHaveText("0 scene units²");
    await expectVolumes(0, 8 * Math.PI / 3);
    expect(errors).toEqual([]);
  } finally { await closeSurfaceApp(app); }
});

test("Geometry creates a slice between offsets and reopens its editable mesh and planes", async () => {
  test.setTimeout(240_000);
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const { page } = app, errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1100);
    await page.getByTestId("workspace-nav-geometry").click();
    await clickGeometryControl(page, "geometry-mode-procedural");
    await clickGeometryControl(page, "geometry-open-script-workspace");
    await page.getByTestId("geometry-procedural-script-editor").fill(
      "clear\nadd box as cut_stock width=2 height=2 depth=2 z=5 name=CutStock\nselect cut_stock");
    await page.getByRole("button", { name: "Run script → scene", exact: true }).click();

    const rows = page.getByTestId("scene-tree-rows").first();
    const sourceRow = rows.getByText("CutStock", { exact: true });
    const sliceRow = rows.getByText("CutStock · section slice", { exact: true });
    const controls = page.getByRole("group", { name: "Slice between offsets" });
    const lower = controls.getByLabel("Lower offset", { exact: true });
    const upper = controls.getByLabel("Upper offset", { exact: true });
    const create = controls.getByRole("button", { name: "Create mesh between offsets", exact: true });
    const provenance = page.getByTestId("geometry-section-mesh-provenance");
    const verifyVolume = async () => {
      await clickGeometryControl(page, "geometry-professional-panel-analysis");
      await page.getByRole("button", { name: "volume / area / centroid / bounds" }).click();
      await expect(page.getByTestId("geometry-analysis-active-result")).toContainText("Volume: 4.0000");
    };
    await clickGeometryControl(page, "geometry-professional-panel-analysis");
    const currentOffset = page.getByLabel("Section offset", { exact: true });
    await currentOffset.fill("0.25");
    await lower.fill("-0.5");
    await upper.fill("-0.5");
    await create.click();
    await expect(controls.getByRole("alert")).toHaveText("The upper offset must be greater than the lower offset.");
    await expect(currentOffset).toHaveValue("0.25");
    await clickGeometryControl(page, "geometry-professional-panel-scene");
    await expect(sourceRow).toBeVisible();
    await expect(sliceRow).toHaveCount(0);

    await clickGeometryControl(page, "geometry-professional-panel-analysis");
    await lower.fill("-0.5");
    await upper.fill("0.5");
    await create.click();
    await clickGeometryControl(page, "geometry-professional-panel-object");
    await expect(provenance).toContainText(/CutStock · source revision \d+ · section slice/);
    await expect(provenance).toContainText("Lower plane origin (0.0000, 0.0000, 4.5000) · offset -0.5000");
    await expect(provenance).toContainText("Upper plane origin (0.0000, 0.0000, 5.5000) · offset 0.5000");
    await expect(provenance).toContainText("Normal (0.0000, 0.0000, 1.0000)");
    const recorded = await provenance.innerText();
    await verifyVolume();

    await clickGeometryControl(page, "geometry-professional-tool-modify");
    await page.getByTestId("geometry-transform-position-x").fill("4");
    await page.getByTestId("projects-toggle").click();
    const projects = page.getByTestId("project-explorer-panel");
    await projects.getByTestId("project-new-geometry-mesh").click({ timeout: 90000 });
    await projects.getByTestId("project-title").fill("Editable section slice");
    await projects.getByTestId("project-save").click();
    await expect(projects.getByTestId("project-message")).toContainText("Saved", { timeout: 30000 });

    await page.reload();
    await page.getByTestId("projects-toggle").click();
    await projects.getByTestId("project-view-saved").click();
    await projects.getByTestId("project-restore-saved").click();
    await projects.getByTestId("project-import-open").click();
    await expect(page.getByTestId("project-geometry-editor")).toBeVisible();
    const closeProjects = projects.getByRole("button", { name: "Close project explorer", exact: true });
    if (await closeProjects.isVisible()) await closeProjects.click();
    await page.getByTestId("workspace-nav-geometry").click();
    await clickGeometryControl(page, "geometry-professional-panel-scene");
    await expect(sourceRow).toBeVisible();
    await sliceRow.click();
    await clickGeometryControl(page, "geometry-professional-panel-object");
    await expect(provenance).toHaveText(recorded, { useInnerText: true });
    await clickGeometryControl(page, "geometry-professional-tool-modify");
    await expect(page.getByTestId("geometry-transform-position-x")).toHaveValue("4");
    await verifyVolume();
    expect(errors).toEqual([]);
  } finally { await closeSurfaceApp(app); }
});

test("Geometry gallery Pyramid measures enclosed volume and creates both qualified section halves", async () => {
  test.setTimeout(240000);
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const page = app.page, errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1100);
    await page.getByTestId("workspace-nav-geometry").click();
    const expand = page.getByTestId("geometry-mode-workflow-expand");
    if (await expand.isVisible()) await expand.click();
    await clickGeometryControl(page, "geometry-mode-procedural");
    await clickGeometryControl(page, "geometry-professional-action-gallery");
    await page.getByTestId("geometry-gallery-search").fill("Pyramid");
    await page.getByTestId("geometry-gallery-card-pyramid").dblclick();

    const analysis = page.getByTestId("geometry-professional-panel-analysis");
    const scene = page.getByTestId("geometry-professional-panel-scene");
    const left = page.getByTestId("geometry-left-panel");
    const provenance = page.getByTestId("geometry-section-mesh-provenance");
    const area = page.getByTestId("geometry-section-area");
    const offset = page.getByLabel("Section offset", { exact: true });
    const target = page.getByLabel("Positive-side volume target (%)", { exact: true });
    const find = page.getByRole("button", { name: "Find offset", exact: true });
    const measure = page.getByRole("button", { name: "Measure both sides", exact: true });
    const view = page.getByLabel("Section view", { exact: true });
    const create = page.getByRole("button", { name: "Create mesh from this side", exact: true });
    const expectVolume = async (value: string) => {
      await analysis.click();
      await page.getByRole("button", { name: "volume / area / centroid / bounds" }).click();
      await expect(page.getByTestId("geometry-analysis-active-result")).toContainText(`Volume: ${value}`);
    };
    const selectPyramid = async () => {
      await scene.click();
      await page.getByTestId("scene-tree-rows").first().getByText("Pyramid", { exact: true }).click();
    };

    await clickGeometryControl(page, "geometry-professional-panel-object");
    await expect(left.getByLabel("Cap", { exact: true })).toBeChecked();
    await left.getByRole("spinbutton", { name: "Radius", exact: true }).fill(String(Math.SQRT2));
    await left.getByRole("spinbutton", { name: "Height", exact: true }).fill("2");
    await expectVolume("2.6667");

    await offset.fill("-1");
    await expect(area).toHaveText("area: 4.0000");
    await expect(left.getByText("Face-aligned section", { exact: true })).toBeVisible();

    await target.fill("25");
    await find.click();
    expect(Number(await offset.inputValue())).toBeCloseTo(1 - Math.cbrt(2), 8);
    await expect(page.getByTestId("geometry-section-positive-share")).toHaveText("25.0000%");
    await expect(page.getByTestId("geometry-section-positive-volume")).toHaveText("0.6666666");
    await expect(page.getByTestId("geometry-section-negative-volume")).toHaveText("2.000000");
    await view.selectOption("positive");
    await create.click();
    await expect(provenance).toContainText(/Pyramid · source revision \d+ · positive section side/);
    await expectVolume("0.6667");

    await selectPyramid();
    await analysis.click();
    await measure.click();
    await view.selectOption("negative");
    await create.click();
    await expect(provenance).toContainText(/Pyramid · source revision \d+ · negative section side/);
    await expectVolume("2.0000");

    await selectPyramid();
    await clickGeometryControl(page, "geometry-professional-panel-object");
    await left.getByLabel("Cap", { exact: true }).uncheck();
    await analysis.click();
    const validOffset = await offset.inputValue();
    await find.click();
    await expect(page.getByTestId("geometry-section-target-error")).toContainText("closed");
    await expect(offset).toHaveValue(validOffset);
    await expect(view).toHaveCount(0);
    await expect(create).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally { await closeSurfaceApp(app); }
});

test("Geometry samples a section area profile and moves the live cut", async ({}, info) => {
  test.setTimeout(180000);
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const page = app.page, errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1100);
    await page.getByTestId("workspace-nav-geometry").click();
    const expand = page.getByTestId("geometry-mode-workflow-expand");
    if (await expand.isVisible()) await expand.click();
    await clickGeometryControl(page, "geometry-mode-procedural");
    await clickGeometryControl(page, "geometry-professional-action-more");
    await page.getByTestId("geometry-procedural-script-editor").fill(
      "clear\nadd polyhedron as taper family=pyramid n=4 radius=1.4142135623730951 height=2 name=Taper\n" +
      "add plane as sheet width=2 height=2 z=3 name=Sheet\nselect taper");
    await page.getByRole("button", { name: "Run script → scene", exact: true }).click();

    const analysis = page.getByTestId("geometry-professional-panel-analysis");
    await analysis.click();
    const profile = page.getByRole("region", { name: "Section area profile", exact: true });
    const run = profile.getByRole("button", { name: "Sample area profile", exact: true });
    const chart = profile.getByRole("img", { name: "Sampled material area by section offset" });
    const sample = profile.getByRole("combobox", { name: "Profile sample", exact: true });
    const point = (index: number) => profile.getByTestId(`geometry-section-profile-point-${index}`);
    const offset = page.getByLabel("Section offset", { exact: true });
    const area = page.getByTestId("geometry-section-area");
    const plane = page.getByLabel("Section plane", { exact: true });
    await run.click();
    await expect(chart).toBeVisible({ timeout: 20_000 });
    await expect(profile.getByTestId(/^geometry-section-profile-point-/)).toHaveCount(17);
    await expect(point(0).locator("title")).toHaveText("Offset -1 · area 4");
    await expect(point(4).locator("title")).toHaveText("Offset -0.5 · area 2.25");
    await expect(point(8).locator("title")).toHaveText("Offset 0 · area 1");
    await expect(point(12).locator("title")).toHaveText("Offset 0.5 · area 0.25");
    await expect(point(16)).toHaveAttribute("data-available", "true");
    await expect(point(16).locator("title")).toHaveText("Offset 1 · area 0");

    await point(4).click();
    await expect(offset).toHaveValue("-0.5");
    await expect(area).toHaveText("area: 2.2500");
    await expect(point(4)).toHaveAttribute("data-selected", "true");
    await sample.selectOption("12");
    await expect(offset).toHaveValue("0.5");
    await expect(area).toHaveText("area: 0.2500");
    await expect(point(12)).toHaveAttribute("data-selected", "true");
    await profile.screenshot({ path: info.outputPath("geometry-section-area-profile.png") });

    await page.getByTestId("geometry-professional-tool-modify").click();
    const positionZ = page.getByTestId("geometry-transform-position-z");
    await positionZ.fill("2");
    await expect(positionZ).toHaveValue("2");
    await analysis.click();
    await expect(chart).toHaveCount(0);
    await run.click();
    await expect(chart).toBeVisible({ timeout: 20_000 });
    await expect(point(12).locator("title")).toHaveText("Offset 0.5 · area 0.25");
    await plane.selectOption("yz");
    await expect(chart).toHaveCount(0);

    await page.getByTestId("geometry-professional-panel-scene").click();
    await page.getByTestId("scene-tree-rows").first().getByText("Sheet", { exact: true }).click();
    await analysis.click();
    await expect(chart).toHaveCount(0);
    await run.click();
    await expect(chart).toBeVisible({ timeout: 20_000 });
    await expect(point(8)).toHaveAttribute("data-available", "false");
    await expect(profile.getByTestId("geometry-section-profile-line")).toHaveAttribute("d", "");
    await expect(point(8).locator("title")).toContainText("boundary is open");
    await sample.selectOption("8");
    await expect(offset).toHaveValue("0");
    await expect(profile.getByLabel("Selected profile sample")).toContainText("boundary is open");
    expect(errors).toEqual([]);
  } finally { await closeSurfaceApp(app); }
});

test("Geometry applies a construction plane to independently selected solids", async () => {
  test.setTimeout(180000);
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp({ MATH3D_E2E: "1" });
    const page = app.page, errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1100);
    await page.getByTestId("workspace-nav-geometry").click();
    const expand = page.getByTestId("geometry-mode-workflow-expand");
    if (await expand.isVisible()) await expand.click();
    await clickGeometryControl(page, "geometry-mode-procedural");
    await clickGeometryControl(page, "geometry-professional-action-more");
    await page.getByTestId("geometry-procedural-script-editor").fill(
      "clear\nadd box as guide width=2 height=2 depth=2 x=1 name=Guide\n" +
      "add box as centered width=2 height=2 depth=2 name=Centered\n" +
      "add box as shifted width=2 height=2 depth=2 z=0.5 name=Shifted\nselect guide");
    await page.getByRole("button", { name: "Run script → scene", exact: true }).click();

    const construct = page.getByRole("button", { name: "Construct", exact: true }).filter({ visible: true }).first();
    await construct.click();
    await page.getByTestId("geometry-construct-panel-tab-create").filter({ visible: true }).first().click();
    const planes = page.getByTestId("geometry-construct-category-planes");
    if (await planes.getAttribute("open") === null) await planes.locator("summary").click();
    await planes.getByTestId("geometry-plane-method-through-3-points").click();
    // The Guide vertices are (2,-1,-1), (2,1,-1), and (0,-1,1).
    for (const [label, vertexIndex] of [["Point A", 3], ["Point B", 1], ["Point C", 7]] as const) {
      await planes.getByRole("button", { name: label, exact: true }).click();
      const pick = await page.evaluate((index) => {
        const picker = (window as Window & {
          __MATH3D_E2E_GEOMETRY_PICK__?: {
            commitGeometryPick: (request: { kind: "vertex"; objectId: string; vertexIndex: number }) => { ok: boolean; error?: string };
          };
        }).__MATH3D_E2E_GEOMETRY_PICK__;
        return picker?.commitGeometryPick({ kind: "vertex", objectId: "guide", vertexIndex: index });
      }, vertexIndex);
      expect(pick?.ok, pick?.error).toBe(true);
    }
    const createPlane = planes.getByTestId("geometry-plane-create-button");
    await expect(createPlane).toBeEnabled();
    await createPlane.click();

    const scene = page.getByTestId("geometry-professional-panel-scene");
    const analysis = page.getByTestId("geometry-professional-panel-analysis");
    const rows = page.getByTestId("scene-tree-rows").first();
    const chooser = page.getByRole("combobox", { name: "Construction plane", exact: true });
    const planeOption = (label: string) => chooser.locator("option").filter({ hasText: label });
    const apply = page.getByRole("button", { name: "Use construction plane", exact: true });
    const offset = page.getByLabel("Section offset", { exact: true });
    const expectVolumes = async (positive: number, negative: number, area: number) => {
      await expect(page.getByTestId("geometry-section-positive-volume")).toHaveText(positive.toPrecision(7));
      await expect(page.getByTestId("geometry-section-negative-volume")).toHaveText(negative.toPrecision(7));
      await expect(page.getByTestId("geometry-section-area")).toHaveText(`area: ${area.toFixed(4)}`);
    };
    const applyTo = async (name: string, expectedOffset: number) => {
      await scene.click();
      await rows.getByText(name, { exact: true }).click();
      await analysis.click();
      await expect(planeOption("Plane Through 3 Points · Guide · frozen")).not.toHaveAttribute("disabled", "");
      await chooser.selectOption({ label: "Plane Through 3 Points · Guide · frozen" });
      await apply.click();
      await expect(page.getByTestId("app-status-bar")).toContainText(name);
      await expect(page.getByLabel("Section plane", { exact: true })).toHaveValue("custom");
      expect(Number(await offset.inputValue())).toBeCloseTo(expectedOffset, 12);
      await expect(page.getByLabel("Show curve", { exact: true })).toBeChecked();
      await expect(page.getByRole("button", { name: "Create mesh from this side", exact: true })).toHaveCount(0);
      await page.getByRole("button", { name: "Measure both sides", exact: true }).click();
    };

    await applyTo("Centered", Math.SQRT1_2);
    await expectVolumes(1, 7, 2 * Math.SQRT2);
    await page.getByRole("button", { name: "Sample area profile", exact: true }).click();
    const obliquePoint = page.getByTestId("geometry-section-profile-point-12");
    await expect(obliquePoint.locator("title")).toHaveText("Offset 0.70711 · area 2.8284", { timeout: 20_000 });
    await obliquePoint.click();
    expect(Number(await offset.inputValue())).toBeCloseTo(Math.SQRT1_2, 12);
    await expectVolumes(1, 7, 2 * Math.SQRT2);

    await applyTo("Shifted", Math.SQRT1_2 / 2);
    await expect(obliquePoint).toHaveCount(0);
    await expectVolumes(2.25, 5.75, 3 * Math.SQRT2);
    const appliedOffset = await offset.inputValue();

    await construct.click();
    await page.getByTestId("geometry-construct-panel-tab-tree").filter({ visible: true }).first().click();
    await page.getByRole("button", { name: "Unfreeze", exact: true }).click();
    const invalidPlane = planeOption("Plane Through 3 Points · Guide · unavailable");
    await analysis.click();
    await expect(invalidPlane).toHaveAttribute("disabled", "");
    await expect(apply).toBeDisabled();
    await expect(offset).toHaveValue(appliedOffset);
    await expectVolumes(2.25, 5.75, 3 * Math.SQRT2);

    await scene.click();
    const guide = rows.locator("[data-scene-node-id]").filter({ has: page.getByText("Guide", { exact: true }) });
    await guide.getByTitle("Actions").click();
    await guide.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(guide).toHaveCount(0);
    await analysis.click();
    await expect(planeOption("Plane Through 3 Points · guide · unavailable")).toHaveAttribute("disabled", "");
    await expect(apply).toBeDisabled();
    await expect(offset).toHaveValue(appliedOffset);
    await expectVolumes(2.25, 5.75, 3 * Math.SQRT2);

    await page.getByLabel("Section view", { exact: true }).selectOption("positive");
    await page.getByRole("button", { name: "Create mesh from this side", exact: true }).click();
    const provenance = page.getByTestId("geometry-section-mesh-provenance");
    await expect(provenance).toContainText(/Shifted · source revision \d+ · positive section side/);
    await expect(provenance).toContainText(/Plane origin \(0\.2500, 0\.0000, 0\.7500\)/);
    await analysis.click();
    await page.getByRole("button", { name: "volume / area / centroid / bounds" }).click();
    await expect(page.getByTestId("geometry-analysis-active-result")).toContainText("Volume: 2.2500");
    expect(errors).toEqual([]);
  } finally { await closeSurfaceApp(app); }
});

test("Geometry measures disjoint imported solids independently of face winding", async () => {
  test.setTimeout(180000);
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const page = app.page, errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1100);

    const corners = [
      [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
      [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1],
    ];
    const faces = [
      [0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7],
      [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5],
      [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7],
    ];
    const obj = [{ x: -3, halfSide: 1, inward: false }, { x: 3, halfSide: 0.5, inward: true }]
      .flatMap(({ x, halfSide, inward }, part) => [
        ...corners.map(([u, v, w]) => `v ${x + u * halfSide} ${v * halfSide} ${w * halfSide}`),
        ...faces.map(([a, b, c]) => {
          const offset = part * corners.length + 1;
          const order = inward ? [a, c, b] : [a, b, c];
          return "f " + order.map(index => index + offset).join(" ");
        }),
      ]).join("\n") + "\n";

    await page.getByTestId("workspace-nav-mesh").click();
    await page.getByRole("button", { name: "Mesh tools", exact: true }).filter({ visible: true }).first().click();
    const source = page.getByTestId("mesh-workspace-source-summary");
    if (await source.isVisible()) await source.getByRole("button", { name: "+ Add" }).click();
    const importPanel = page.getByTestId("mesh-workspace-open-mesh-file");
    await importPanel.locator('input[type="file"]').setInputFiles({
      name: "geometry-disjoint-solids.obj", mimeType: "text/plain", buffer: Buffer.from(obj),
    });
    const finishImport = importPanel.getByRole("button", { name: "Done", exact: true });
    await expect(source.or(finishImport).filter({ visible: true })).toBeVisible();
    if (await finishImport.isVisible()) await finishImport.click();
    await expect(source).toContainText("geometry-disjoint-solids");
    await page.getByTestId("mesh-open-in-geometry").filter({ visible: true }).first().click();
    await expect(page.getByTestId("geometry-viewer-panel")).toBeVisible();
    const expand = page.getByTestId("geometry-mode-workflow-expand");
    if (await expand.isVisible()) await expand.click();
    await page.getByTestId("geometry-professional-panel-analysis").click();
    await page.getByRole("button", { name: "volume / area / centroid / bounds" }).click();
    const quick = page.getByTestId("geometry-analysis-active-result");
    await expect(quick).toContainText("Volume: 9.0000");
    await expect(quick.getByText("Center of mass (uniform density):", { exact: true }).locator("..")).toContainText("(-2.3333,");

    const section = page.getByTestId("geometry-section-controls");
    const plane = section.getByLabel("Section plane", { exact: true });
    const offset = section.getByLabel("Section offset", { exact: true });
    const expectSideVolumes = async (positive: number, negative: number) => {
      await expect(section.getByTestId("geometry-section-positive-volume")).toHaveText(positive.toPrecision(7));
      await expect(section.getByTestId("geometry-section-negative-volume")).toHaveText(negative.toPrecision(7));
    };
    // X bounds are -4 to 3.5. Section offsets are relative to their midpoint, -0.25.
    await plane.selectOption("yz");
    await offset.fill("3.25");
    await section.getByRole("button", { name: "Measure both sides", exact: true }).click();
    await expectSideVolumes(.5, 8.5);
    await expect(section).toContainText("Volumes combine 2 separate solids.");
    await expect(section.getByLabel("Section view", { exact: true })).toHaveCount(0);

    await offset.fill(".25");
    await expectSideVolumes(1, 8);
    await expect(section.getByTestId("geometry-section-length")).toHaveText("curve length: 0.0000");
    await page.getByRole("button", { name: "Measure section", exact: true }).click();

    await plane.selectOption("custom");
    await section.getByRole("spinbutton", { name: "nx", exact: true }).fill("-1");
    await section.getByRole("spinbutton", { name: "nz", exact: true }).fill("0");
    await offset.fill("-3.25");
    await expectSideVolumes(8.5, .5);

    const { captureExports, readExport } = geometryReportExportCapture(page);
    await clickGeometryControl(page, "geometry-professional-panel-analysis");
    await clickGeometryControl(page, "geometry-open-report");
    const report = page.getByTestId("geometry-report");
    const measurements = report.getByTestId("geometry-report-section-measurements");
    await measurements.getByRole("button", { name: "Recompute", exact: true }).click();
    const ready = measurements.locator('.geometry-report-result[data-status="current"]')
      .filter({ hasText: "Center of mass (uniform density)" });
    await expect(ready.first()).toContainText("-2.33333");
    await captureExports();
    const menu = report.locator(".geometry-report-export");
    await menu.locator("summary").click();
    await menu.getByRole("button", { name: "JSON", exact: true }).click();
    const evidence = JSON.parse((await readExport("json"))!) as GeometryReportEvidence;
    const current = evidence.results.filter(result => result.kind === "basic-metrics" && result.status === "current");
    expect(current.length).toBeGreaterThan(0);

    await menu.getByRole("button", { name: "CSV", exact: true }).click();
    const csv = await readExport("csv");
    const gap = evidence.results.find(result => result.kind === "section-analysis" && result.status === "current");
    expect(gap?.sectionPlane).toEqual({ origin: { x: 0, y: 0, z: 0 }, normal: { x: 1, y: 0, z: 0 } });
    expect(gap?.outputs).toContainEqual(expect.objectContaining({ id: "section-area", value: 0 }));
    for (const [id, label, expected] of [
      ["section-positive-volume", "Positive-side volume", 1],
      ["section-negative-volume", "Negative-side volume", 8],
    ] as const) {
      const output = gap?.outputs.find(entry => entry.id === id);
      if (output?.kind !== "scalar") throw new Error(`Missing ${label} in JSON`);
      expect(output.value).toBeCloseTo(expected, 10);
      expect(csv).toContain(`"${label}","${output.value}","scene-unit³"`);
    }
    for (const result of current) {
      const volume = result.outputs.find(output => output.id === "volume");
      const center = result.outputs.find(output => output.id === "center-of-mass");
      if (volume?.kind !== "scalar" || center?.kind !== "point") throw new Error("Missing solid measurements");
      expect(volume.value).toBeCloseTo(9, 10);
      expect(center.value[0]).toBeCloseTo(-7 / 3, 10);
      expect(center.value[1]).toBeCloseTo(0, 10);
      expect(center.value[2]).toBeCloseTo(0, 10);
      expect(csv).toContain(`"Volume","${volume.value}","scene-unit³"`);
      expect(csv).toContain(`"Center of mass (uniform density)","${JSON.stringify(center.value)}","scene-unit"`);
    }

    const gapCard = measurements.locator('.geometry-report-result[data-status="current"]')
      .filter({ hasText: "Positive-side volume" });
    await gapCard.locator("summary").click();
    await gapCard.getByRole("button", { name: "Restore measured cut", exact: true }).click();
    await expect(report).toHaveCount(0);
    await expect(offset).toHaveValue("0.25");
    await expectSideVolumes(1, 8);

    await clickGeometryControl(page, "geometry-professional-tool-modify");
    const position = page.getByTestId("geometry-transform-position-x");
    await position.fill("1");
    await position.blur();
    await page.getByRole("button", { name: "Open Geometry Report", exact: true }).click();
    const staleSection = measurements.locator('.geometry-report-result[data-status="stale"]')
      .filter({ has: page.getByText("Sections", { exact: true }) });
    await staleSection.locator("summary").click();
    await expect(staleSection.getByRole("button", { name: "Restore measured cut", exact: true })).toBeDisabled();
    await expect(staleSection.getByText("Positive-side volume", { exact: true })).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally { await closeSurfaceApp(app); }
});

test("Geometry measures the surface centroid and center of mass of the gallery Pyramid", async () => {
  test.setTimeout(180000);
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const page = app.page, errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1100);
    await page.getByTestId("workspace-nav-geometry").click();
    const expand = page.getByTestId("geometry-mode-workflow-expand");
    if (await expand.isVisible()) await expand.click();
    await clickGeometryControl(page, "geometry-mode-procedural");
    await clickGeometryControl(page, "geometry-professional-action-gallery");
    await page.getByTestId("geometry-gallery-search").fill("Pyramid");
    await page.getByTestId("geometry-gallery-card-pyramid").dblclick();
    await clickGeometryControl(page, "geometry-professional-panel-object");
    const left = page.getByTestId("geometry-left-panel");
    await left.getByRole("spinbutton", { name: "Radius", exact: true }).fill(String(Math.SQRT2));
    await left.getByRole("spinbutton", { name: "Height", exact: true }).fill("2");

    await page.getByTestId("geometry-professional-panel-analysis").click();
    await page.getByRole("button", { name: "volume / area / centroid / bounds" }).click();
    const quick = page.getByTestId("geometry-analysis-active-result");
    await expect(quick.getByText("Surface centroid:", { exact: true }).locator("..")).toContainText(", -0.5393)");
    await expect(quick.getByText("Center of mass (uniform density):", { exact: true }).locator("..")).toContainText(", -0.5000)");

    const { captureExports, readExport } = geometryReportExportCapture(page);
    await page.getByTestId("geometry-open-report").click();
    const report = page.getByTestId("geometry-report");
    const measurements = report.getByTestId("geometry-report-section-measurements");
    await measurements.getByRole("button", { name: "Recompute", exact: true }).click();
    const ready = measurements.locator('.geometry-report-result[data-status="current"]')
      .filter({ hasText: "Center of mass (uniform density)" });
    await expect(ready.first()).toContainText("Surface centroid");
    await captureExports();
    const menu = report.locator(".geometry-report-export");
    await menu.locator("summary").click();
    await menu.getByRole("button", { name: "JSON", exact: true }).click();
    const evidence = JSON.parse((await readExport("json"))!) as GeometryReportEvidence;
    const current = evidence.results.filter(result => result.kind === "basic-metrics" && result.status === "current");
    expect(current.length).toBeGreaterThan(0);

    await menu.getByRole("button", { name: "CSV", exact: true }).click();
    const csv = await readExport("csv");
    const surfaceZ = (-1 - Math.sqrt(5) / 3) / (1 + Math.sqrt(5));
    for (const result of current) {
      for (const [id, label, z] of [
        ["surface-centroid", "Surface centroid", surfaceZ],
        ["center-of-mass", "Center of mass (uniform density)", -0.5],
      ] as const) {
        const coordinate = result.outputs.find(output => output.id === id);
        if (coordinate?.kind !== "point") throw new Error(`Missing exported point ${id}`);
        expect(coordinate.label).toBe(label);
        expect(coordinate.value[0]).toBeCloseTo(0, 6);
        expect(coordinate.value[1]).toBeCloseTo(0, 6);
        expect(coordinate.value[2]).toBeCloseTo(z, 6);
        expect(csv).toContain(`"${label}","${JSON.stringify(coordinate.value)}","scene-unit"`);
      }
    }
    expect(errors).toEqual([]);
  } finally { await closeSurfaceApp(app); }
});

test("Geometry withholds the twisted Prism volume in Basic Metrics and exported reports", async () => {
  test.setTimeout(240000);
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const page = app.page, errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1100);
    const openGeometry = async () => {
      await page.getByTestId("workspace-nav-geometry").click();
      const expand = page.getByTestId("geometry-mode-workflow-expand");
      if (await expand.isVisible()) await expand.click();
      await clickGeometryControl(page, "geometry-mode-procedural");
    };
    await openGeometry();
    await clickGeometryControl(page, "geometry-professional-action-more");
    await page.getByTestId("geometry-procedural-script-editor").fill(
      "clear\nadd polyhedron as prism family=prism n=4 radius=1 height=2 twistAngle=120 name=Prism\nselect prism");
    await page.getByRole("button", { name: "Run script → scene", exact: true }).click();

    const analysis = page.getByTestId("geometry-professional-panel-analysis");
    const basic = page.getByRole("button", { name: "volume / area / centroid / bounds" });
    const quick = page.getByTestId("geometry-analysis-active-result");
    const refusal = "Enclosed volume withheld: The boundary has intersecting triangles.";
    await analysis.click();
    await basic.click();
    await expect(quick).toContainText(refusal);
    await expect(quick).toContainText("Unavailable for this mesh");
    await expect(quick).toContainText("18.7502");

    const { captureExports, readExport } = geometryReportExportCapture(page);

    await page.getByTestId("geometry-open-report").click();
    const report = page.getByTestId("geometry-report");
    const measurements = report.getByTestId("geometry-report-section-measurements");
    await measurements.getByRole("button", { name: "Recompute", exact: true }).click();
    await expect(measurements.locator('.geometry-report-result[data-status="current"]')
      .filter({ hasText: refusal }).first()).toBeVisible();
    await captureExports();
    const menu = report.locator(".geometry-report-export");
    await menu.locator("summary").click();
    await menu.getByRole("button", { name: "JSON", exact: true }).click();
    const evidence = JSON.parse((await readExport("json"))!) as GeometryReportEvidence;
    const current = evidence.results.filter(result => result.kind === "basic-metrics" && result.status === "current");
    expect(current.length).toBeGreaterThan(0);
    for (const result of current) {
      expect(result.warnings).toContain(refusal);
      expect(result.outputs.map(output => output.id)).toEqual(["area", "surface-centroid", "bounds"]);
    }
    expect(evidence.sources.find(source => source.id === "prism")?.volume).toBeNull();
    await menu.getByRole("button", { name: "CSV", exact: true }).click();
    expect(await readExport("csv")).toContain(refusal);

    await report.getByRole("button", { name: "Close Geometry Report", exact: true }).click();
    await clickGeometryControl(page, "geometry-professional-panel-object");
    await page.getByRole("spinbutton", { name: "Twist angle (deg)", exact: true }).fill("0");
    await analysis.click();
    await basic.click();
    await expect(quick).toContainText("Volume: 4.0000");
    await expect(quick.getByText("Center of mass (uniform density):", { exact: true }).locator("..")).toContainText("0.0000)");
    await expect(quick).not.toContainText(refusal);

    const legacy = { ...evidence, results: [{ ...current[0], method: "triangulated-object-metrics-v3",
      outputs: [...current[0].outputs.filter(output => output.id !== "surface-centroid"),
        { id: "centroid", label: "Centroid", kind: "point", value: [0, 0, 0], unit: "scene-unit" }],
    }] };
    await page.evaluate(serialized => localStorage.setItem("math3d.geometry.reports.v1", serialized), JSON.stringify([legacy]));
    await page.reload();
    await openGeometry();
    await analysis.click();
    await page.getByTestId("geometry-open-report").click();
    await report.getByRole("tab", { name: "Saved (1)", exact: true }).click();
    await expect(report.getByText("Measurements need recomputing with the current analysis.", { exact: true })).toBeVisible();
    await captureExports();
    await report.locator(".geometry-report-saved").getByRole("button", { name: "JSON", exact: true }).click();
    const archived = JSON.parse((await readExport("saved"))!) as GeometryReportEvidence;
    expect(archived.results[0]).toMatchObject({ status: "stale", reason: expect.stringContaining("Recompute"), outputs: [] });
    expect(archived.sources.find(source => source.id === "prism")?.volume).toBeNull();
    expect(errors).toEqual([]);
  } finally { await closeSurfaceApp(app); }
});

test("Geometry withholds open-sheet volume in the Inspector, worker report and saved evidence", async ({}, info) => {
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const page = app.page, errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1100);
    await page.getByTestId("workspace-nav-geometry").click();
    if (await page.getByTestId("geometry-mode-workflow-expand").isVisible()) await page.getByTestId("geometry-mode-workflow-expand").click();
    await clickGeometryControl(page, "geometry-mode-procedural");
    await clickGeometryControl(page, "geometry-professional-action-more");
    await page.getByTestId("geometry-procedural-script-editor").fill("clear\nadd plane as sheet width=2 height=2 z=5 name=Sheet\nselect sheet");
    await page.getByRole("button", { name: "Run script → scene", exact: true }).click();
    await page.getByTestId("geometry-professional-panel-analysis").click();
    const offset = page.getByLabel("Section offset", { exact: true });
    await offset.fill("0.25");
    await page.getByRole("button", { name: "Find offset", exact: true }).click();
    await expect(page.getByTestId("geometry-section-target-error")).toContainText("closed");
    await expect(offset).toHaveValue("0.25");
    await page.getByRole("button", { name: "Measure both sides", exact: true }).click();
    await expect(page.getByTestId("geometry-section-volume-unavailable")).toContainText("closed");
    await expect(page.getByRole("button", { name: "Create mesh from this side", exact: true })).toHaveCount(0);
    await expect(page.getByLabel("Section view", { exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "volume / area / centroid / bounds" }).click();
    await expect(page.getByTestId("geometry-analysis-active-result")).toContainText("Basic metrics");
    await expect(page.getByTestId("geometry-analysis-active-result")).toContainText("Unavailable for this mesh");
    await expect(page.getByTestId("geometry-analysis-active-result")).toContainText("Enclosed volume withheld");
    await page.getByTestId("geometry-open-report").click();
    const report = page.getByTestId("geometry-report"), group = report.getByTestId("geometry-report-section-measurements");
    await group.getByRole("button", { name: "Recompute", exact: true }).click();
    await expect(group.locator('.geometry-report-result[data-status="current"]')).toContainText("Enclosed volume withheld");
    await expect(group).toContainText("discrete display Mesh");
    await report.locator(".geometry-report-export > summary").click();
    await report.getByRole("button", { name: "Save", exact: true }).click();
    const evidence = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.geometry.reports.v1") ?? "[]")[0]);
    const metrics = evidence.results.find((result: any) => result.kind === "basic-metrics" && result.status === "current");
    expect(metrics.outputs.some((output: any) => output.id === "volume" || output.id === "center-of-mass")).toBe(false);
    expect(metrics.outputs.find((output: any) => output.id === "surface-centroid").value).toEqual([0, 0, 5]);
    expect(metrics.outputs.find((output: any) => output.id === "area").value).toBe(4);
    expect(evidence.sources.find((source: any) => source.id === "sheet").volume).toBeNull();
    await page.screenshot({ path: info.outputPath("geometry-open-sheet-qualified.png"), fullPage: true });
    expect(errors).toEqual([]);
  } finally { await closeSurfaceApp(app); }
});

test("Geometry restores measured cuts on their recorded source and rejects stale evidence", async () => {
  test.setTimeout(240000);
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const page = app.page, errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1100);
    await page.getByTestId("workspace-nav-geometry").click();
    await clickGeometryControl(page, "geometry-mode-procedural");
    await clickGeometryControl(page, "geometry-professional-action-more");
    await page.getByTestId("geometry-procedural-script-editor").fill(
      "clear\nadd polyhedron as pyramid family=pyramid n=4 radius=1.4142135623730951 height=2 name=Pyramid\n" +
      "add box as plate width=2 height=2 depth=2 x=3 y=-2 z=5 name=Plate\nselect pyramid");
    await page.getByRole("button", { name: "Run script → scene", exact: true }).click();

    const analysis = page.getByTestId("geometry-professional-panel-analysis");
    const section = page.getByTestId("geometry-section-controls");
    const offset = section.getByLabel("Section offset", { exact: true });
    const plane = section.getByLabel("Section plane", { exact: true });
    const area = section.getByTestId("geometry-section-area");
    const centroid = section.getByTestId("geometry-section-material-centroid");
    const measure = page.getByRole("button", { name: "Measure section", exact: true });
    const report = page.getByTestId("geometry-report");
    const measurements = report.getByTestId("geometry-report-section-measurements");
    const row = (name: string) => measurements.locator(".geometry-report-result").filter({
      has: page.locator("summary small").filter({ hasText: `${name} · r` }),
    });
    const openReport = () => clickGeometryControl(page, "geometry-open-report");
    const closeReport = () => report.getByRole("button", { name: "Close Geometry Report", exact: true }).click();
    const select = async (name: string) => {
      await page.getByTestId("geometry-professional-panel-scene").click();
      await page.getByTestId("scene-tree-rows").first().getByText(name, { exact: true }).click();
      await analysis.click();
    };
    const restore = async (name: string) => {
      await openReport();
      const entry = row(name);
      await entry.locator("summary").click();
      await entry.getByRole("button", { name: "Restore measured cut", exact: true }).click();
      await expect(report).toHaveCount(0);
    };

    await analysis.click();
    await plane.selectOption("xy");
    await offset.fill("-0.5");
    await expect(area).toHaveText("area: 2.2500");
    await measure.click();
    await offset.fill("0.5");
    await expect(area).toHaveText("area: 0.2500");
    await restore("Pyramid");
    await expect(offset).toHaveValue("-0.5");
    await expect(area).toHaveText("area: 2.2500");
    await expect(centroid).toContainText("-0.5000)");
    await expect(section.getByLabel("Show curve", { exact: true })).toBeChecked();
    await expect(section.getByTestId("geometry-section-length")).toHaveText("curve length: 6.0000");

    await select("Plate");
    await plane.selectOption("custom");
    await section.getByLabel("nx", { exact: true }).fill("1");
    await section.getByLabel("ny", { exact: true }).fill("0");
    await section.getByLabel("nz", { exact: true }).fill("1");
    await offset.fill(String(Math.SQRT1_2));
    await expect(area).toHaveText("area: 2.8284");
    await measure.click();
    await select("Pyramid");
    await plane.selectOption("xy");
    await offset.fill("0.5");
    await expect(area).toHaveText("area: 0.2500");

    await openReport();
    const { captureExports, readExport } = geometryReportExportCapture(page);
    await captureExports();
    const menu = report.locator(".geometry-report-export");
    await menu.locator("summary").click();
    await menu.getByRole("button", { name: "JSON", exact: true }).click();
    const evidence = JSON.parse((await readExport("json"))!) as GeometryReportEvidence;
    const plate = evidence.results.find(result => result.kind === "section-analysis" && result.sourceLabel === "Plate");
    const worldPlane = plate?.sectionPlane;
    if (!worldPlane) throw new Error("Missing world-space plane in report");
    const { origin, normal } = worldPlane;
    expect(origin.x).toBeCloseTo(3.5, 12);
    expect(origin.y).toBeCloseTo(-2, 12);
    expect(origin.z).toBeCloseTo(5.5, 12);
    expect(normal.x).toBeCloseTo(Math.SQRT1_2, 12);
    expect(normal.y).toBe(0);
    expect(normal.z).toBeCloseTo(Math.SQRT1_2, 12);
    await menu.getByRole("button", { name: "CSV", exact: true }).click();
    const csv = await readExport("csv");
    expect(csv).toContain(`"Section plane origin (world)","${JSON.stringify([origin.x, origin.y, origin.z])}","scene-unit"`);
    expect(csv).toContain(`"Section plane normal (world)","${JSON.stringify([normal.x, normal.y, normal.z])}",""`);
    await closeReport();

    await restore("Plate");
    await expect(analysis).toHaveAttribute("aria-pressed", "true");
    const inspector = page.getByTestId("geometry-inspector-summary");
    await expect(inspector).toContainText("Plate");
    await expect(inspector).not.toHaveAttribute("data-phase", /placing|previewing/);
    await expect(plane).toHaveValue("custom");
    expect(Number(await offset.inputValue())).toBeCloseTo(Math.SQRT1_2, 12);
    await expect(area).toHaveText("area: 2.8284");
    await expect(centroid).toContainText("(3.5000, -2.0000, 5.5000)");

    await page.getByTestId("geometry-professional-tool-modify").click();
    await page.getByTestId("geometry-transform-position-x").fill("4");
    await select("Pyramid");
    await plane.selectOption("xy");
    await offset.fill("0.5");
    await openReport();
    await expect(row("Plate")).toHaveAttribute("data-status", "stale");
    await row("Plate").locator("summary").click();
    await expect(row("Plate").getByRole("button", { name: "Restore measured cut", exact: true })).toBeDisabled();
    await closeReport();
    await expect(inspector).toContainText("Pyramid");
    await expect(offset).toHaveValue("0.5");
    await expect(area).toHaveText("area: 0.2500");
    expect(errors).toEqual([]);
  } finally { await closeSurfaceApp(app); }
});

test("Geometry records section centroids and principal area moments in native reports", async () => {
  test.setTimeout(180000);
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const page = app.page, errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1100);
    await page.getByTestId("workspace-nav-geometry").click();
    const expandedWorkflow = page.getByTestId("geometry-mode-workflow-expand");
    if (await expandedWorkflow.isVisible()) await expandedWorkflow.click();
    await clickGeometryControl(page, "geometry-mode-procedural");
    await clickGeometryControl(page, "geometry-professional-action-more");
    await page.getByTestId("geometry-procedural-script-editor").fill(
      "clear\nadd box as plate width=4 height=2 depth=2 x=3 y=-2 z=5 name=Plate\n" +
      "add plane as sheet width=4 height=2 z=5 name=Sheet\nselect plate");
    await page.getByRole("button", { name: "Run script → scene", exact: true }).click();

    const analysis = page.getByTestId("geometry-professional-panel-analysis");
    const plane = page.getByLabel("Section plane", { exact: true });
    const momentsText = "min 2.666667 · max 10.66667";
    const centroidText = "(3.0000, -2.0000, 5.0000)";
    await analysis.click();
    await plane.selectOption("xy");
    await expect(page.getByTestId("geometry-section-area")).toHaveText("area: 8.0000");
    await expect(page.getByTestId("geometry-section-material-centroid")).toContainText(centroidText);
    await expect(page.getByTestId("geometry-section-principal-moments")).toContainText(momentsText);

    await plane.selectOption("custom");
    await page.getByLabel("nz", { exact: true }).fill("-1");
    await expect(page.getByTestId("geometry-section-material-centroid")).toContainText(centroidText);
    await expect(page.getByTestId("geometry-section-principal-moments")).toContainText(momentsText);
    await page.getByRole("button", { name: "Measure section", exact: true }).click();
    const quick = page.getByTestId("geometry-analysis-active-result");
    await expect(quick.getByTestId("geometry-section-principal-moments")).toContainText(momentsText);

    const { captureExports, readExport } = geometryReportExportCapture(page);
    await page.getByTestId("geometry-open-report").click();
    const report = page.getByTestId("geometry-report");
    const measurements = report.getByTestId("geometry-report-section-measurements");
    const recorded = measurements.locator('.geometry-report-result[data-status="current"]')
      .filter({ hasText: "geometry-section-measurement-v4" });
    await expect(recorded).toBeVisible();
    await recorded.locator("summary").click();
    await expect(recorded).toContainText("Minimum principal second moment");
    await captureExports();
    const menu = report.locator(".geometry-report-export");
    await menu.locator("summary").click();
    await menu.getByRole("button", { name: "JSON", exact: true }).click();
    const evidence = JSON.parse((await readExport("json"))!) as GeometryReportEvidence;
    const result = evidence.results.find(entry => entry.kind === "section-analysis" && entry.status === "current");
    expect(result?.outputs.find(output => output.id === "section-centroid")).toMatchObject({
      kind: "point", value: [3, -2, 5], unit: "scene-unit",
    });
    await menu.getByRole("button", { name: "CSV", exact: true }).click();
    const csv = await readExport("csv");
    expect(csv).toContain('"Section material centroid","[3,-2,5]","scene-unit"');
    for (const [which, label, expected] of [["min", "Minimum", 8 / 3], ["max", "Maximum", 32 / 3]] as const) {
      const moment = result?.outputs.find(output => output.id === `section-principal-moment-${which}`);
      if (moment?.kind !== "scalar") throw new Error(`Missing ${which} section moment`);
      expect(moment.value).toBeCloseTo(expected, 12);
      expect(csv).toContain(`"${label} principal second moment","${moment.value}","scene-unit⁴"`);
    }

    await report.getByRole("button", { name: "Close Geometry Report", exact: true }).click();
    await page.getByTestId("geometry-professional-panel-scene").click();
    await page.getByTestId("scene-tree-rows").first().getByText("Sheet", { exact: true }).click();
    await analysis.click();
    await plane.selectOption("yz");
    await page.getByRole("button", { name: "Measure section", exact: true }).click();
    await expect(quick).toContainText("boundary is open");
    await expect(page.getByTestId("geometry-section-length")).toHaveText("curve length: 2.0000");
    await expect(page.getByTestId("geometry-section-material-centroid")).toHaveCount(0);
    await expect(page.getByTestId("geometry-section-principal-moments")).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally { await closeSurfaceApp(app); }
});

test("Geometry cross-section measures and fills a torus ring while leaving its center open", async ({}, info) => {
  test.setTimeout(180000);
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const page = app.page, errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1100);
    await page.getByTestId("workspace-nav-geometry").click();
    if (await page.getByTestId("geometry-mode-workflow-expand").isVisible()) await page.getByTestId("geometry-mode-workflow-expand").click();
    await clickGeometryControl(page, "geometry-mode-procedural");
    await clickGeometryControl(page, "geometry-professional-action-more");
    await page.getByTestId("geometry-procedural-script-editor").fill(
      "clear\nadd torus as ring radius=2 tube=0.5 radialSegments=12 tubularSegments=48 name=Ring\nselect ring");
    await page.getByRole("button", { name: "Run script → scene", exact: true }).click();
    await page.getByTestId("geometry-professional-panel-analysis").click();
    const viewer = page.getByTestId("geometry-viewer-panel");
    await setGeometryViewportQuality(viewer, "Draft");
    await chooseGeometryOrientation(viewer, "xy");
    await expect(page.getByTestId("app-status-bar")).toContainText("camera planar · XY");

    const area = 96 * Math.sin(Math.PI / 24);
    await expect(page.getByTestId("geometry-section-area")).toHaveText(`area: ${area.toFixed(4)}`);
    await page.getByRole("button", { name: "Measure section", exact: true }).click();
    await expect(page.getByTestId("geometry-analysis-active-result")).toContainText(`Section enclosed area: ${area.toFixed(4)}`);

    const canvas = viewer.getByTestId("surface-viewer-canvas-host").locator("canvas");
    const cap = page.getByLabel("Show cap", { exact: true });
    await cap.uncheck();
    const before = PNG.sync.read(await canvas.screenshot({ path: info.outputPath("section-before-cap.png") }));
    await cap.check();
    await expect.poll(async () => {
      const after = PNG.sync.read(await canvas.screenshot({ path: info.outputPath("section-with-cap.png") }));
      if (before.width !== after.width || before.height !== after.height) return { materialChanged: false, changedInOpening: -1 };
      let changed = 0, changedInOpening = 0;
      const cx = before.width / 2, cy = before.height / 2;
      for (let y = Math.floor(cy * .22); y < cy * 1.78; y += 3) {
        for (let x = Math.floor(cx * .22); x < cx * 1.78; x += 3) {
          const pixel = (y * before.width + x) * 4;
          const difference = [0, 1, 2].reduce((sum, channel) =>
            sum + Math.abs(after.data[pixel + channel] - before.data[pixel + channel]), 0);
          if (difference < 24) continue;
          changed++;
          if (Math.abs(x - cx) < before.height * .04 && Math.abs(y - cy) < before.height * .04) changedInOpening++;
        }
      }
      return { materialChanged: changed > 100, changedInOpening };
    }).toEqual({ materialChanged: true, changedInOpening: 0 });
    await page.screenshot({ path: info.outputPath("geometry-section-ring-cap.png"), fullPage: true });

    expect(errors).toEqual([]);
  } finally { await closeSurfaceApp(app); }
});
test("Geometry sends all section boundaries to Curves and reopens them as a Project", async ({}, info) => {
  test.setTimeout(180000);
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    let page = app.page;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1100);
    await page.getByRole("button", { name: "Curves", exact: true }).first().click();
    await page.getByTestId("curve-panel-scene").click();
    const beforeScene = page.getByTestId("curve-scene-panel");
    await beforeScene.getByRole("button", { name: "New 2D Curve", exact: true }).click();
    const rename = beforeScene.getByLabel("Rename Curve 1", { exact: true });
    await rename.fill("Existing curve");
    await rename.press("Tab");
    await expect(beforeScene.getByRole("button", { name: "Existing curve", exact: true })).toBeVisible();

    await page.getByTestId("workspace-nav-geometry").click();
    if (await page.getByTestId("geometry-mode-workflow-expand").isVisible()) await page.getByTestId("geometry-mode-workflow-expand").click();
    await clickGeometryControl(page, "geometry-mode-procedural");
    await clickGeometryControl(page, "geometry-professional-action-more");
    await page.getByTestId("geometry-procedural-script-editor").fill(
      "clear\nadd torus as ring radius=2 tube=0.5 radialSegments=12 tubularSegments=48 name=Ring\nselect ring");
    await page.getByRole("button", { name: "Run script → scene", exact: true }).click();
    await page.getByTestId("geometry-professional-panel-analysis").click();
    await page.getByRole("button", { name: "Send section boundaries to Curves", exact: true }).click();

    const outerName = "Ring section · Outer boundary 1", holeName = "Ring section · Hole boundary 1";
    const view = (p: typeof page, name: string) => p.getByTestId("curve-scene-entry").filter({ has: p.getByRole("button", { name, exact: true }) });
    const checkBoundary = async (p: typeof page, name: string, radius: number, role: string, edited = false) => {
      const row = view(p, name);
      await expect(row).toContainText("polyline · Ring section · scene-unit");
      const current = row.getByTestId("geometry-section-curve-current");
      const provenance = row.getByTestId("geometry-section-curve-provenance");
      await expect(current).toContainText(edited ? "Current · 3 segments · Closed · Length 12 scene-unit" : "Current · 48 segments · Closed");
      await expect(provenance).toContainText(`Imported from Geometry r1 · ${role} · 48 segments`);
      const lengthFrom = (text: string | null) => Number(text?.match(/Length ([\d.e+-]+)/)?.[1]);
      const originalLength = 96 * radius * Math.sin(Math.PI / 48);
      expect(lengthFrom(await current.textContent())).toBeCloseTo(edited ? 12 : originalLength, 4);
      expect(lengthFrom(await provenance.textContent())).toBeCloseTo(originalLength, 4);
    };
    await expect(page.getByTestId("curve-scene-viewer")).toHaveAttribute("data-visible-curves", "3");
    await expect(view(page, "Existing curve")).toBeVisible();
    await checkBoundary(page, outerName, 2.5, "Outer boundary");
    await checkBoundary(page, holeName, 1.5, "Hole boundary");
    await expect(view(page, outerName)).toHaveAttribute("data-active", "true");
    await view(page, holeName).getByRole("button", { name: holeName, exact: true }).click();
    await expect(view(page, holeName)).toHaveAttribute("data-active", "true");
    const scene = page.getByTestId("curve-scene-panel");
    await scene.getByLabel("Scene curve points", { exact: true }).fill("[[0,0,0],[3,0,0],[0,4,0]]");
    await scene.getByRole("button", { name: "Apply scene vertices", exact: true }).click();
    await checkBoundary(page, holeName, 1.5, "Hole boundary", true);

    await scene.getByText("Curve laboratory · contacts, distance, spline, exchange", { exact: true }).click();
    const lab = scene.getByTestId("curve-scene-laboratory");
    await lab.getByRole("button", { name: "Fit & exchange", exact: true }).click();
    const exchange = lab.getByTestId("curve-scene-exchange");
    const expectedPaths = {
      CSV: "segment,t,x,y,z,valid\n1,0,0,0,0,1\n1,0.3333333333333333,3,0,0,1\n1,0.6666666666666666,0,4,0,1\n1,1,0,0,0,1",
      OBJ: "\nv 0 0 0\nv 3 0 0\nv 0 4 0\nv 0 0 0\nl 1 2 3 4\n",
      SVG: 'd="M40.00000,400.00000 L295.00000,400.00000 L40.00000,60.00000 L40.00000,400.00000"',
    } as const;
    for (const format of ["CSV", "OBJ", "SVG"] as const) {
      const target = info.outputPath("edited-hole." + format.toLowerCase());
      await app.app.evaluate(({ session }, path) => session.defaultSession.once("will-download", (_event, item) => item.setSavePath(path)), target);
      await exchange.getByRole("button", { name: "Export curve " + format, exact: true }).click();
      await expect.poll(() => readFile(target, "utf8").catch(() => "")).toContain(expectedPaths[format]);
      const raw = await readFile(target, "utf8");
      if (format === "SVG") {
        expect(raw).toContain("XY projection · scene-unit · recorded vertices");
        expect(raw).toContain("section-boundary");
      } else {
        expect(JSON.parse(raw.split("\n")[0].slice(2))).toMatchObject({
          revision: 2, method: "recorded polyline vertices", closed: true,
          dependencies: [{ module: "geometry", revision: "1", relation: "section-boundary" }],
        });
      }
    }

    await page.getByTestId("projects-toggle").click();
    const projectPanel = page.getByTestId("project-explorer-panel");
    await projectPanel.getByTestId("project-title").fill("Section boundaries");
    await projectPanel.getByTestId("project-save").click();
    await expect(projectPanel.getByTestId("project-message")).toContainText("Saved “Section boundaries”");
    const path = info.outputPath("section-boundaries.math3d.project-package.json");
    await app.app.evaluate(({ session }, target) => session.defaultSession.once("will-download", (_event, item) => item.setSavePath(target)), path);
    await projectPanel.getByTestId("project-export-resources").click();
    await expect.poll(() => readFile(path, "utf8").catch(() => "")).toContain("section-boundary");
    const exported = JSON.parse(await readFile(path, "utf8")).project.workspace.curveWorkspace.payload.scene;
    expect(exported.entries.filter((entry: { group: string }) => entry.group === "Ring section")).toHaveLength(2);

    await closeSurfaceApp(app); app = null;
    app = await launchSurfaceApp(); page = app.page;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1100);
    await page.getByRole("button", { name: "Curves", exact: true }).first().click();
    await page.getByTestId("projects-toggle").click();
    const incoming = page.getByTestId("project-explorer-panel");
    await incoming.getByTestId("project-import-file").setInputFiles(path);
    await expect(incoming.getByTestId("project-import-open")).toBeEnabled();
    await incoming.getByTestId("project-import-open").click();
    await page.getByTestId("projects-toggle").click();
    await page.getByRole("button", { name: "Curves", exact: true }).first().click();
    await page.getByTestId("curve-panel-scene").click();
    await expect(page.getByTestId("curve-scene-viewer")).toHaveAttribute("data-visible-curves", "3");
    await checkBoundary(page, outerName, 2.5, "Outer boundary");
    await checkBoundary(page, holeName, 1.5, "Hole boundary", true);
    await expect(view(page, holeName)).toHaveAttribute("data-active", "true");
    const restored = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1")!).scene);
    expect(restored).toEqual(exported);
  } finally { await closeSurfaceApp(app); }
});

test("Geometry measures a face-aligned box and sends its four-edge boundary to Curves", async () => {
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const page = app.page, errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1100);
    await page.getByTestId("workspace-nav-geometry").click();
    if (await page.getByTestId("geometry-mode-workflow-expand").isVisible()) await page.getByTestId("geometry-mode-workflow-expand").click();
    await clickGeometryControl(page, "geometry-mode-procedural");
    await clickGeometryControl(page, "geometry-professional-action-more");
    await page.getByTestId("geometry-procedural-script-editor").fill(
      "clear\nadd box as facebox width=2 height=2 depth=2 name=FaceBox\nselect facebox");
    await page.getByRole("button", { name: "Run script → scene", exact: true }).click();
    await page.getByTestId("geometry-professional-panel-analysis").click();
    const viewer = page.getByTestId("geometry-viewer-panel");
    await setGeometryViewportQuality(viewer, "Draft");
    await chooseGeometryOrientation(viewer, "xy");
    await expect(page.getByTestId("app-status-bar")).toContainText("camera planar · XY");

    const area = page.getByTestId("geometry-section-area");
    const offset = page.getByLabel("Section offset", { exact: true });
    const alignLabel = page.getByText("Face-aligned section", { exact: true });
    await offset.fill("1");
    await expect(area).toHaveText("area: 4.0000");
    await expect(page.getByTestId("geometry-section-length")).toHaveText("curve length: 8.0000");
    await expect(alignLabel).toBeVisible();
    await offset.fill("1.1");
    await expect(area).toHaveText("area: 0.0000");
    await expect(alignLabel).toHaveCount(0);
    await offset.fill("1");
    await expect(area).toHaveText("area: 4.0000");

    const canvas = viewer.getByTestId("surface-viewer-canvas-host").locator("canvas");
    const cap = page.getByLabel("Show cap", { exact: true });
    await cap.uncheck();
    const centerRgb = async () => {
      const screenshot = PNG.sync.read(await canvas.screenshot());
      const center = (Math.floor(screenshot.height / 2) * screenshot.width + Math.floor(screenshot.width / 2)) * 4;
      return [...screenshot.data.subarray(center, center + 3)];
    };
    const before = await centerRgb();
    await cap.check();
    await expect.poll(async () => (await centerRgb()).reduce((sum, channel, i) => sum + Math.abs(channel - before[i]), 0))
      .toBeGreaterThan(24);

    await page.getByRole("button", { name: "Measure section", exact: true }).click();
    const result = page.getByTestId("geometry-analysis-active-result");
    await expect(result).toContainText("Face-aligned section");
    await expect(result).toContainText("Section enclosed area: 4.0000");
    await page.getByRole("button", { name: "Send section boundaries to Curves", exact: true }).click();
    await expect(page.getByTestId("curve-scene-entry")).toHaveCount(1);
    await expect(page.getByTestId("geometry-section-curve-current")).toHaveText("Current · 4 segments · Closed · Length 8 scene-unit");
    await expect(page.getByTestId("geometry-section-curve-provenance")).toHaveText("Imported from Geometry r1 · Outer boundary · 4 segments · Length 8 scene-unit");
    expect(errors).toEqual([]);
  } finally { await closeSurfaceApp(app); }
});
