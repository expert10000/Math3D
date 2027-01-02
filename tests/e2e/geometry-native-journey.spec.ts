import { chooseGeometryOrientation, fitGeometryViewport, setGeometryViewportQuality } from "./helpers/geometryViewportControls";
import { clickGeometryControl } from "../helpers/geometryControl";
import {test,expect,type Locator,type Page} from "@playwright/test";
import { PNG } from "pngjs";
import {launchSurfaceApp,closeSurfaceApp,resetSurfaceAppState,resizeSurfaceAppWindow,type LaunchedSurfaceApp} from "./helpers/surfaceAppHarness";
import definition from "../../renderer/src/journeys/definitions/geometry-navigation.v2.json";

async function findGizmoHandle(page: Page, canvas: Locator, channel: 1 | 2, radius: number, outside = false) {
  const bounds = await canvas.boundingBox();
  if (!bounds) return null;
  const { width, height, data } = PNG.sync.read(await page.screenshot({ clip: bounds, scale: "css" }));
  const matches = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    return data[i] < 35 && data[i + channel] > 220 && data[i + 3 - channel] < 35;
  };
  const isSelectedSurface = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    return data[i] > 210 && data[i + 1] > 80 && data[i + 1] < 200 && data[i] - data[i + 2] > 55;
  };
  for (let y = radius + 1; y < height - radius - 1; y++) {
    for (let x = radius + 1; x < width - radius - 1; x++) {
      if (matches(x, y) && matches(x - radius, y) && matches(x + radius, y) &&
          matches(x, y - radius) && matches(x, y + radius)) {
        if (outside && (y + 10 >= height || isSelectedSurface(x - radius, y + 10) ||
            isSelectedSurface(x, y + 10) || isSelectedSurface(x + radius, y + 10))) continue;
        return { x: bounds.x + x, y: bounds.y + y };
      }
    }
  }
  return null;
}

async function giveGizmoRoom(page: Page, canvas: Locator) {
  const bounds = (await canvas.boundingBox())!;
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await page.mouse.wheel(0, 3600);
  await page.mouse.move(bounds.x + bounds.width - 30, bounds.y + bounds.height - 30);
}

async function findPurplePlaneHandle(page: Page, canvas: Locator, radius = 4) {
  const bounds = await canvas.boundingBox();
  if (!bounds) return null;
  const { width, height, data } = PNG.sync.read(await page.screenshot({ clip: bounds, scale: "css" }));
  const purple = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    return data[i + 2] > data[i] + 35 && data[i] > data[i + 1] + 42;
  };
  for (let y = radius + 1; y < height - radius - 1; y++) {
    for (let x = radius + 1; x < width - radius - 1; x++) {
      if (purple(x, y) && purple(x - radius, y) && purple(x + radius, y) && purple(x, y - radius) && purple(x, y + radius)) {
        return { x: bounds.x + x, y: bounds.y + y };
      }
    }
  }
  return null;
}

test("Geometry Section drags the cut live through a box in Draft mode", async () => {
  const app = await launchSurfaceApp();
  try {
    const { page } = app;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1100);
    await page.getByTestId("workspace-nav-geometry").click();
    await clickGeometryControl(page, "geometry-mode-procedural");
    await clickGeometryControl(page, "geometry-open-script-workspace");
    await page.getByTestId("geometry-procedural-script-editor").fill(
      "clear\nadd box as target width=2 height=2 depth=2 name=SectionStock\nselect target");
    await page.getByRole("button", { name: "Run script → scene", exact: true }).click();
    await clickGeometryControl(page, "geometry-professional-tool-modify");
    await setGeometryViewportQuality(page, "Draft");
    await chooseGeometryOrientation(page, "xy");
    await page.getByTestId("geometry-modify-command-body-section").click();

    const panel = page.getByTestId("geometry-viewport-section-panel");
    await expect(panel).toContainText("SectionStock");
    const offset = panel.getByLabel("Offset", { exact: true });
    const sidebarOffset = page.getByLabel("Section offset", { exact: true });
    const positiveVolume = page.getByTestId("geometry-section-positive-volume");
    await expect(offset).toHaveValue("0");
    await expect(positiveVolume).toHaveText("4.000000");
    const canvas = page.getByTestId("geometry-viewer-panel").getByTestId("surface-viewer-canvas-host").locator("canvas").first();
    await expect.poll(() => findPurplePlaneHandle(page, canvas)).not.toBeNull();
    const handle = (await findPurplePlaneHandle(page, canvas))!;
    await page.mouse.move(handle.x, handle.y);
    await page.mouse.down();
    await page.mouse.move(handle.x, handle.y - 36, { steps: 6 });
    await expect.poll(async () => Number(await offset.inputValue())).toBeGreaterThan(0.01);
    await expect.poll(async () => Number(await positiveVolume.textContent())).toBeLessThan(3.99);
    const draggedOffset = await offset.inputValue();
    await expect(sidebarOffset).toHaveValue(draggedOffset);
    await page.mouse.up();
    await expect(offset).toHaveValue(draggedOffset);
    await panel.getByRole("button", { name: "Center plane" }).click();
    await expect(sidebarOffset).toHaveValue("0");
    await expect(positiveVolume).toHaveText("4.000000");
  } finally { await closeSurfaceApp(app); }
});

test("Geometry Boolean opens a viewport panel that previews and applies the selected operation", async () => {
  const app = await launchSurfaceApp();
  try {
    const { page } = app;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1100);
    await page.getByTestId("workspace-nav-geometry").click();
    await clickGeometryControl(page, "geometry-mode-procedural");
    await clickGeometryControl(page, "geometry-open-script-workspace");
    await page.getByTestId("geometry-procedural-script-editor").fill(
      "clear\nadd box as stock width=2 height=2 depth=2 name=Stock\n" +
      "add box as cutter width=1.5 height=1.5 depth=2.5 x=0.7 name=Cutter\nselect stock");
    await page.getByRole("button", { name: "Run script → scene", exact: true }).click();
    await clickGeometryControl(page, "geometry-professional-tool-modify");
    await page.getByTestId("geometry-modify-command-body-boolean").click();

    const panel = page.getByTestId("geometry-viewport-boolean-panel");
    await expect(panel).toBeVisible();
    await expect(panel.getByLabel("Body A").locator("option:checked")).toHaveText("Stock");
    await panel.getByLabel("Body B").selectOption({ label: "Cutter" });
    await panel.getByLabel(/^Operation/).selectOption("difference");
    await panel.getByLabel(/^Solver/).selectOption("fast");
    await panel.getByRole("button", { name: "Preview", exact: true }).click();
    await expect(panel.getByRole("status")).toContainText("Preview difference");
    await panel.getByRole("button", { name: "Apply", exact: true }).click();
    await expect(panel.getByRole("status")).toContainText("Applied difference");
    await expect(page.getByTestId("geometry-scene-stats")).toContainText("3 objects");
    await panel.getByRole("button", { name: "Close Boolean operation" }).click();
    await expect(panel).toBeHidden();
  } finally { await closeSurfaceApp(app); }
});

test("Geometry Body Split drags and applies a live plane cut in the viewport, with a cutter-body option", async () => {
  const app = await launchSurfaceApp();
  try {
    const { page } = app;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1100);
    await page.getByTestId("workspace-nav-geometry").click();
    await clickGeometryControl(page, "geometry-mode-procedural");
    const openScene = async (script: string) => {
      await clickGeometryControl(page, "geometry-open-script-workspace");
      await page.getByTestId("geometry-procedural-script-editor").fill(script);
      await page.getByRole("button", { name: "Run script → scene", exact: true }).click();
      await clickGeometryControl(page, "geometry-professional-tool-modify");
    };
    const target = "clear\nadd box as target width=1.6 height=1.2 depth=1 x=0.74257499";
    await openScene(`${target} z=2 name=Target\nselect target`);
    await setGeometryViewportQuality(page, "Draft");
    const composer = page.getByTestId("geometry-boolean-composer");
    const panel = page.getByTestId("geometry-viewport-split-panel");
    const split = page.getByTestId("geometry-modify-command-body-split");
    const preview = panel.getByRole("button", { name: "Preview split", exact: true });
    const apply = panel.getByRole("button", { name: "Apply split", exact: true });
    const cutter = panel.getByLabel("Cutter", { exact: true });
    const offset = panel.getByLabel("Offset", { exact: true });
    const viewportPreview = page.getByTestId("geometry-plane-split-viewport");
    const viewer = page.getByTestId("geometry-viewer-panel").getByTestId("surface-viewer-canvas-host");
    const stats = page.getByTestId("geometry-scene-stats");
    await expect(composer).toBeHidden();
    await split.click();
    await expect(panel).toBeVisible();
    await expect(panel.getByRole("alert")).toContainText("must cross the interior");
    await expect(apply).toBeDisabled();
    await expect(viewportPreview).toBeHidden();
    await panel.getByRole("button", { name: "Center on body" }).click();
    await expect(offset).toHaveValue("2");
    await expect(viewportPreview).toBeVisible();
    await expect(apply).toBeEnabled();

    await openScene(`${target} name=Target\nadd box as cutter width=1.5 height=1.5 depth=2.5 x=0.2 name=Cutter\nselect target`);
    await split.click();
    await panel.getByLabel("Split with").selectOption("body");
    await expect(viewportPreview).toBeHidden();
    await expect(cutter.locator("option")).toHaveText(["Choose a cutter", "Cutter"]);
    await cutter.selectOption({ label: "Cutter" });
    await preview.click();
    await expect(panel).toContainText(/Preview split: [\d,]+ verts, [\d,]+ tris, [1-9][\d,]* curve segments\./);
    await expect(apply).toHaveCount(0);
    await expect(stats).toContainText("2 objects");

    await openScene(`${target} name=Target\nselect target`);
    await chooseGeometryOrientation(page, "xy");
    await split.click();
    await expect(panel.getByLabel("Split with")).toHaveValue("plane");
    await expect(viewportPreview).toHaveText("Split preview · two solids");
    await expect(viewer).toHaveAttribute("data-rendered-mesh-count", "2");
    await expect(apply).toBeEnabled();
    await expect(stats).toContainText("1 objects · 1 visible");
    await panel.getByRole("button", { name: "Hide preview" }).click();
    await expect(viewportPreview).toBeHidden();
    await expect(viewer).toHaveAttribute("data-rendered-mesh-count", "1");
    await expect(apply).toBeDisabled();
    await preview.click();
    const positiveVolume = panel.getByTestId("geometry-split-positive-volume");
    const negativeVolume = panel.getByTestId("geometry-split-negative-volume");
    await expect(positiveVolume).toHaveText("0.96000");
    const canvas = viewer.locator("canvas").first();
    await expect.poll(() => findPurplePlaneHandle(page, canvas)).not.toBeNull();
    const handle = (await findPurplePlaneHandle(page, canvas))!;
    await page.mouse.move(handle.x, handle.y);
    await page.mouse.down();
    await page.mouse.move(handle.x, handle.y - 24, { steps: 6 });
    await expect.poll(async () => Number(await offset.inputValue())).toBeGreaterThan(0.01);
    await expect.poll(async () => Number(await positiveVolume.textContent())).toBeLessThan(0.95);
    await expect.poll(async () => Number(await negativeVolume.textContent())).toBeGreaterThan(0.97);
    await expect(viewer).toHaveAttribute("data-rendered-mesh-count", "2");
    await page.mouse.up();
    const appliedOffset = Number(await offset.inputValue());
    await apply.click();
    await expect(page.getByTestId("geometry-viewer-panel").getByRole("status")
      .filter({ hasText: "Split Target into two solids. The original is hidden in the scene." })).toBeVisible();
    await expect(panel).toBeHidden();
    await expect(viewportPreview).toBeHidden();
    await expect(viewer).toHaveAttribute("data-rendered-mesh-count", "2");
    await expect(stats).toContainText("3 objects · 2 visible");
    await clickGeometryControl(page, "geometry-professional-panel-scene");
    const rows = page.getByTestId("scene-tree-rows").first();
    await expect(rows.getByText("Target · positive section half", { exact: true })).toBeVisible();
    await expect(rows.getByText("Target · negative section half", { exact: true })).toBeVisible();
    await clickGeometryControl(page, "geometry-professional-panel-object");
    const provenance = page.getByTestId("geometry-section-mesh-provenance");
    await expect(provenance).toContainText("positive section side");
    const origin = (await provenance.innerText()).match(/Plane origin \(([^)]+)\)/)?.[1];
    expect(Number(origin?.split(",").at(-1))).toBeCloseTo(appliedOffset, 3);
  } finally { await closeSurfaceApp(app); }
});

test("Geometry Mirror previews a draggable plane and applies a reflected copy in Draft mode", async () => {
  const app = await launchSurfaceApp();
  try {
    const { page } = app;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1100);
    await page.getByTestId("workspace-nav-geometry").click();
    await clickGeometryControl(page, "geometry-mode-procedural");
    await clickGeometryControl(page, "geometry-open-script-workspace");
    await page.getByTestId("geometry-procedural-script-editor").fill(
      "clear\nadd box as stock width=1.6 height=1.2 depth=1 x=0.4 z=1.5 rx=25 name=Stock\nselect stock");
    await page.getByRole("button", { name: "Run script → scene", exact: true }).click();
    await clickGeometryControl(page, "geometry-professional-tool-modify");
    await setGeometryViewportQuality(page, "Draft");
    await chooseGeometryOrientation(page, "xy");

    const mirror = page.getByTestId("geometry-modify-command-body-mirror");
    const panel = page.getByTestId("geometry-viewport-mirror-panel");
    const viewer = page.getByTestId("geometry-viewer-panel").getByTestId("surface-viewer-canvas-host");
    const stats = page.getByTestId("geometry-scene-stats");
    const offset = panel.getByLabel("Offset", { exact: true });
    await mirror.click();
    await expect(panel.getByLabel("Body to mirror").locator("option:checked")).toHaveText("Stock");
    await expect(viewer).toHaveAttribute("data-rendered-mesh-count", "2");
    await expect(stats).toContainText("1 objects · 1 visible");
    await panel.getByLabel("Keep original visible").uncheck();
    await expect(viewer).toHaveAttribute("data-rendered-mesh-count", "1");
    await panel.getByRole("button", { name: "Close Mirror body" }).click();
    await expect(viewer).toHaveAttribute("data-rendered-mesh-count", "1");
    await expect(stats).toContainText("1 objects · 1 visible");

    await mirror.click();
    const canvas = viewer.locator("canvas").first();
    // Sample a region wider than the purple plane outline so the pointer lands on the handle.
    await expect.poll(() => findPurplePlaneHandle(page, canvas, 12)).not.toBeNull();
    const handle = (await findPurplePlaneHandle(page, canvas, 12))!;
    await page.mouse.move(handle.x, handle.y);
    await page.mouse.down();
    await page.mouse.move(handle.x, handle.y - 30, { steps: 6 });
    await expect.poll(async () => Number(await offset.inputValue())).toBeGreaterThan(0.01);
    await page.mouse.up();
    const reflectedZ = 2 * Number(await offset.inputValue()) - 1.5;
    await panel.getByRole("button", { name: "Apply mirror", exact: true }).click();
    await expect(panel).toBeHidden();
    await expect(stats).toContainText("2 objects · 2 visible");
    await expect(page.getByTestId("geometry-viewport-selection-breadcrumb")).toContainText("Stock mirror copy");
    await expect.poll(async () => Number(await page.getByTestId("geometry-transform-position-z").inputValue())).toBeCloseTo(reflectedZ, 4);
  } finally { await closeSurfaceApp(app); }
});

test("Geometry scale handles outside the object stay active throughout a drag", async () => {
  const app = await launchSurfaceApp();
  try {
    const { page } = app;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1100);
    await page.getByTestId("workspace-nav-geometry").click();
    await clickGeometryControl(page, "geometry-mode-procedural");
    await clickGeometryControl(page, "geometry-open-script-workspace");
    await page.getByTestId("geometry-procedural-script-editor").fill(
      "clear\nadd box as target width=1 height=1 depth=1 name=Scale target\nselect target");
    await page.getByRole("button", { name: "Run script → scene", exact: true }).click();
    await clickGeometryControl(page, "geometry-professional-tool-modify");
    const panel = page.getByTestId("geometry-left-panel");
    const scale = panel.getByTestId("geometry-transform-scale-y");
    await expect(scale).toHaveValue("1");
    await expect.poll(() => panel.evaluate(sidebar => {
      const left = sidebar.getBoundingClientRect().left + sidebar.clientLeft;
      const right = left + sidebar.clientWidth;
      return [...sidebar.querySelectorAll<HTMLElement>(
        '[data-testid^="geometry-modify-command-"], [data-testid^="geometry-transform-position-"], ' +
        '[data-testid^="geometry-transform-rotation-"], [data-testid^="geometry-transform-scale-"]'
      )].filter(control => {
        const bounds = control.getBoundingClientRect();
        return bounds.width > 0 && (bounds.left < left - 1 || bounds.right > right + 1);
      }).map(control => control.dataset.testid);
    })).toEqual([]);
    await panel.getByTestId("geometry-modify-command-scale").click();
    await panel.getByLabel("Uniform scale lock", { exact: true }).check();
    await chooseGeometryOrientation(page, "xy");
    const canvas = page.getByTestId("geometry-viewer-panel").getByTestId("surface-viewer-canvas-host").locator("canvas").first();
    const bounds = (await canvas.boundingBox())!;
    await giveGizmoRoom(page, canvas);
    await expect.poll(() => findGizmoHandle(page, canvas, 1, 3, true)).not.toBeNull();
    const point = (await findGizmoHandle(page, canvas, 1, 3, true))!;
    await page.mouse.move(point.x, point.y);
    await page.mouse.down();
    await page.mouse.move(point.x, point.y - 20);
    await expect(scale).toHaveValue("1");
    await page.mouse.move(point.x, point.y - 85, { steps: 4 });
    await expect(scale).toHaveValue("1");
    await page.mouse.up();
    await expect.poll(async () => Number(await scale.inputValue())).toBeGreaterThan(1.35);
    const finalScale = await scale.inputValue();
    await expect(panel.getByTestId("geometry-transform-scale-x")).toHaveValue(finalScale);
    await expect(panel.getByTestId("geometry-transform-scale-z")).toHaveValue(finalScale);
    await page.mouse.move(bounds.x + bounds.width - 30, bounds.y + bounds.height - 30);
    await expect.poll(() => findGizmoHandle(page, canvas, 1, 3)).not.toBeNull();
  } finally { await closeSurfaceApp(app); }
});

for (const tool of [
  { command: "translate", field: "position-y", channel: 1, radius: 3, dx: 0, dy: -75, minimum: 0.1 },
  { command: "rotate", field: "rotation-z", channel: 2, radius: 1, dx: 85, dy: 0, minimum: 10 },
] as const) {
  test(`Geometry ${tool.command} handles outside the object stay active throughout a drag`, async () => {
    const app = await launchSurfaceApp();
    try {
      const { page } = app;
      await resetSurfaceAppState(page);
      await resizeSurfaceAppWindow(app, 1680, 1100);
      await page.getByTestId("workspace-nav-geometry").click();
      await clickGeometryControl(page, "geometry-mode-procedural");
      await clickGeometryControl(page, "geometry-open-script-workspace");
      await page.getByTestId("geometry-procedural-script-editor").fill(
        "clear\nadd box as target width=1 height=0.65 depth=0.5 name=Transform target\nselect target");
      await page.getByRole("button", { name: "Run script → scene", exact: true }).click();
      await clickGeometryControl(page, "geometry-professional-tool-modify");
      const panel = page.getByTestId("geometry-left-panel");
      const field = panel.getByTestId(`geometry-transform-${tool.field}`);
      await expect(field).toHaveValue("0");
      await chooseGeometryOrientation(page, "xy");
      const canvas = page.getByTestId("geometry-viewer-panel").getByTestId("surface-viewer-canvas-host").locator("canvas").first();
      await giveGizmoRoom(page, canvas);
      if (tool.command === "rotate") await clickGeometryControl(page, "geometry-context-pick-face");
      const command = panel.getByTestId(`geometry-modify-command-${tool.command}`);
      await expect(command).toHaveAttribute("aria-pressed", "false");
      await command.click();
      await expect(command).toHaveAttribute("aria-pressed", "true");
      if (tool.command === "rotate") {
        await expect(command).toContainText("Drag a ring to rotate the object.");
        await expect(page.getByTestId("geometry-context-pick-object")).toHaveAttribute("aria-pressed", "true");
      }
      const outsideHandle = () => findGizmoHandle(page, canvas, tool.channel, tool.radius, true);
      await expect.poll(outsideHandle).not.toBeNull();
      const point = (await outsideHandle())!;
      await page.mouse.move(point.x, point.y);
      await page.mouse.down();
      await page.mouse.move(point.x + tool.dx / 2, point.y + tool.dy / 2, { steps: 3 });
      await expect(field).toHaveValue("0");
      await page.mouse.move(point.x + tool.dx, point.y + tool.dy, { steps: 3 });
      await expect(field).toHaveValue("0");
      await page.mouse.up();
      await expect.poll(async () => Math.abs(Number(await field.inputValue()))).toBeGreaterThan(tool.minimum);
      const bounds = (await canvas.boundingBox())!;
      await page.mouse.move(bounds.x + bounds.width - 30, bounds.y + bounds.height - 30);
      if (tool.command === "rotate") {
        await expect(canvas).not.toHaveAttribute("data-transform-axis", "Z");
        await page.mouse.move(point.x, point.y);
        await expect(canvas).toHaveAttribute("data-transform-axis", "Z");
        const appliedAngle = Number(await field.inputValue());
        await page.mouse.down();
        await page.mouse.move(point.x + tool.dx, point.y, { steps: 6 });
        await expect.poll(async () => Number(await field.inputValue())).toBeCloseTo(appliedAngle, 5);
        await page.mouse.up();
        await expect.poll(async () => Math.abs(Number(await field.inputValue()) - appliedAngle)).toBeGreaterThan(tool.minimum);
      } else {
        await expect.poll(() => findGizmoHandle(page, canvas, tool.channel, tool.radius)).not.toBeNull();
      }
    } finally { await closeSurfaceApp(app); }
  });
}

test("Geometry keeps a sphere tangent while moving and supports a relative position", async () => {
  const app = await launchSurfaceApp();
  try {
    const { page } = app;
    await resetSurfaceAppState(page);
    await page.evaluate(() => localStorage.setItem("math3d.geometry.scene-references.v1", JSON.stringify({
      axis: "xy", offset: 2, board: { enabled: true, rows: 8, columns: 8, cellSize: 1 },
    })));
    await page.reload();
    await resizeSurfaceAppWindow(app, 1680, 1100);
    await page.getByTestId("workspace-nav-geometry").click();
    await clickGeometryControl(page, "geometry-mode-procedural");
    await clickGeometryControl(page, "geometry-open-script-workspace");
    await page.getByTestId("geometry-procedural-script-editor").fill(
      "clear\nadd box as reference width=2 height=2 depth=2 x=2 y=3 name=Reference\nselect reference");
    await page.getByRole("button", { name: "Run script → scene", exact: true }).click();
    await clickGeometryControl(page, "geometry-professional-panel-scene");
    await page.getByTestId("geometry-left-panel").getByRole("button", { name: "Add object", exact: true }).click();
    await page.getByTestId("geometry-gallery-card-sphere").click();
    const placement = page.getByTestId("geometry-placement-toolbar");
    await placement.getByLabel("Sphere placement", { exact: true }).selectOption("tangent-to-plane");
    await placement.getByRole("spinbutton", { name: "radius", exact: true }).fill("1");
    await placement.getByRole("checkbox", { name: "Maintain contact after placement", exact: true }).check();
    const canvas = page.getByTestId("geometry-viewer-panel").getByTestId("surface-viewer-canvas-host").locator("canvas").first();
    const rect = (await canvas.boundingBox())!;
    await canvas.hover({ position: { x: rect.width / 2, y: rect.height * 0.35 } });
    await expect(placement.getByTestId("geometry-placement-status")).toContainText("Snap · Plane tangency");
    await placement.getByRole("button", { name: "Confirm placement", exact: true }).click();
    await expect(placement).toBeHidden();

    await clickGeometryControl(page, "geometry-professional-tool-modify");
    const z = page.getByTestId("geometry-transform-position-z");
    await expect(z).toHaveValue("3");
    await z.fill("8");
    await expect(z).toHaveValue("3");
    await page.getByTestId("geometry-transform-scale-z").fill("2");
    await expect(z).toHaveValue("4");
    await page.getByRole("button", { name: "Release plane contact", exact: true }).click();
    await page.getByText("Relative placement", { exact: true }).click();
    await page.getByLabel("Reference centre", { exact: true }).selectOption({ label: "Reference" });
    await page.getByLabel("Offset Z", { exact: true }).fill("2");
    await page.getByRole("button", { name: "Apply relative position", exact: true }).click();
    await expect(page.getByTestId("geometry-transform-position-x")).toHaveValue("2");
    await expect(page.getByTestId("geometry-transform-position-y")).toHaveValue("3");
    await expect(z).toHaveValue("2");
  } finally { await closeSurfaceApp(app); }
});

test("Geometry workspace densities reclaim the top of the desktop viewport", async ({}, info) => {
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const { page } = app;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1000);
    await page.getByTestId("workspace-nav-geometry").click();

    const density = page.getByTestId("geometry-workspace-density");
    const toolbar = page.getByTestId("geometry-professional-shell");
    const journey = page.getByTestId("geometry-journey");
    const stages = page.getByTestId("geometry-workflow-strip");
    const tools = page.getByTestId("geometry-tools-strip");
    const toolsToggle = page.getByTestId("geometry-context-tools-toggle");
    const viewer = page.getByTestId("main-viewer");
    const viewerTop = async () => (await viewer.boundingBox())!.y;

    await expect(density).toHaveValue("standard");
    await expect(toolbar.locator(".geometry-primary-tools button")).toHaveText(["Scene", "Create", "Construct", "Modify", "Analyze", "Library", "View"]);
    await expect(stages).toBeHidden();
    await expect(journey).toBeHidden();
    await expect(tools).toBeHidden();
    await page.getByTestId("geometry-viewer-controls-mode-button").click();
    await page.getByTestId("geometry-viewer-controls-mode-compact").click();
    const standardTop = await viewerTop();
    expect(standardTop).toBeLessThanOrEqual(180);
    await page.screenshot({ path: info.outputPath("geometry-compact-controls.png") });
    const sceneTools = page.getByTestId("geometry-viewport-tools").getByRole("button", { name: "Scene tools", exact: true });
    await sceneTools.click();
    await expect(page.getByTestId("geometry-mesh-flow")).toBeVisible();
    expect(await viewerTop()).toBeCloseTo(standardTop, 0);
    await sceneTools.press("Escape");
    await expect(sceneTools).toBeFocused();
    const selection = page.getByTestId("geometry-selection-options");
    await selection.click();
    await expect(page.getByTestId("geometry-object-quick-controls")).toBeVisible();
    expect(await viewerTop()).toBeCloseTo(standardTop, 0);
    await expect(selection).toHaveAttribute("aria-expanded", "true");
    const viewport = page.getByTestId("geometry-viewport-tools");
    const camera = viewport.getByRole("button", { name: "Camera", exact: true });
    await camera.click();
    await expect(selection).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByTestId("geometry-object-quick-controls")).toBeHidden();
    await expect(viewport.getByLabel("Camera direction")).toBeVisible();
    await camera.click();
    await expect(viewport.getByLabel("Camera direction")).toBeHidden();
    await selection.click();
    await page.keyboard.press("Escape");
    await expect(selection).toBeFocused();
    await expect(selection).toHaveAttribute("aria-expanded", "false");

    await page.getByTestId("geometry-viewer-controls-mode-button").click();
    await page.getByTestId("geometry-viewer-controls-mode-normal").click();
    await expect(viewport).toHaveAttribute("data-presentation", "inline");
    await expect(page.getByTestId("geometry-viewer-controls-mode")).toContainText("Controls: Inline");
    const inlineTop = await viewerTop();
    await selection.click();
    await expect(page.getByTestId("geometry-object-quick-controls")).toBeVisible();
    await expect.poll(viewerTop).toBeGreaterThan(inlineTop);
    await selection.click();
    await expect.poll(viewerTop).toBeCloseTo(inlineTop, 0);
    const references = viewport.getByRole("button", { name: "References", exact: true });
    await references.click();
    await expect(viewport.getByTestId("geometry-reference-menu")).toBeVisible();
    await expect.poll(viewerTop).toBeGreaterThan(inlineTop);
    await camera.click();
    await expect(viewport.getByTestId("geometry-reference-menu")).toBeHidden();
    await camera.click();
    await expect.poll(viewerTop).toBeCloseTo(inlineTop, 0);
    await page.getByTestId("geometry-viewer-controls-mode-button").click();
    await page.getByTestId("geometry-viewer-controls-mode-compact").click();
    await expect(viewport).toHaveAttribute("data-presentation", "compact");
    await toolsToggle.click();
    await expect(tools).toBeVisible();
    await expect(journey).toBeHidden();
    await toolsToggle.click();

    await density.selectOption("guided");
    await expect(stages).toBeVisible();
    await expect(journey).toBeHidden();
    await expect(tools).toBeHidden();
    const guidedTop = await viewerTop();
    expect(guidedTop).toBeGreaterThan(standardTop);
    expect(guidedTop).toBeLessThan(standardTop + 40);
    await page.getByTestId("geometry-mode-workflow-expand").click();
    await expect(journey).toBeVisible();

    await density.selectOption("compact");
    await expect(stages).toBeHidden();
    await expect(journey).toBeHidden();
    const compactTop = await viewerTop();
    expect(compactTop).toBeLessThan(standardTop);
    await page.getByTestId("geometry-mode-workflow-expand").click();
    await expect(stages.getByRole("button", { name: /Place/ })).toBeVisible();
    await expect(journey).toBeVisible();
    await page.getByTestId("geometry-mode-workflow-collapse").click();

    const panels = page.getByTestId("geometry-toolbar-panels");
    const actions = page.getByTestId("geometry-toolbar-actions");
    const toolbarTools = page.getByTestId("geometry-toolbar-tools");
    const inlineTools = page.getByTestId("geometry-toolbar-inline");
    await panels.click();
    await expect(panels.locator(".workspace-submenu-indicator")).toHaveCount(0);
    const objectPanel = inlineTools.getByTestId("geometry-professional-panel-object");
    await expect(objectPanel).toBeVisible();
    await expect(toolbar.getByRole("button", { name: "Scene", exact: true })).toBeVisible();
    const toolbarBounds = (await toolbar.boundingBox())!;
    const commandBounds = (await objectPanel.boundingBox())!;
    expect(commandBounds.y).toBeGreaterThanOrEqual(toolbarBounds.y);
    expect(commandBounds.y + commandBounds.height).toBeLessThanOrEqual(toolbarBounds.y + toolbarBounds.height);
    expect(await viewerTop()).toBeCloseTo(compactTop, 0);
    await actions.click();
    await expect(page.getByTestId("geometry-professional-panel-object")).toBeHidden();
    await expect(page.getByTestId("geometry-professional-action-gallery")).toBeVisible();
    await actions.click();
    await expect(page.getByTestId("geometry-professional-action-gallery")).toBeHidden();
    await toolbarTools.click();
    await expect(page.getByTestId("geometry-professional-tool-navigate")).toBeVisible();
    await toolbarTools.press("Escape");
    await expect(toolbarTools).toBeFocused();
    await expect(page.getByTestId("geometry-professional-tool-navigate")).toBeHidden();

    await page.reload();
    await expect(density).toHaveValue("compact");
    await expect(journey).toBeHidden();
    await resizeSurfaceAppWindow(app, 980, 800);
    await expect(density).toBeVisible();
    await panels.click();
    await expect(inlineTools).toBeVisible();
    await expect(objectPanel).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    console.log(`Geometry viewport top at 1680×1000 (CSS px) — Guided ${guidedTop}, Standard ${standardTop}, Compact ${compactTop}`);
  } finally {
    await closeSurfaceApp(app);
  }
});

test("Geometry toolbar can hide while Scratch editor stays reachable from Mode", async () => {
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const { page } = app;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1000);
    const geometry = page.getByTestId("workspace-nav-geometry");
    await geometry.click();

    const toolbar = page.getByTestId("geometry-professional-shell");
    const toggle = page.getByTestId("geometry-toolbar-toggle");
    const contextTools = page.getByTestId("geometry-tools-strip");
    const journey = page.getByTestId("geometry-journey");
    const mode = page.getByTestId("geometry-toolbar-mode");
    const scratch = page.getByTestId("geometry-more-mode-scratch");

    await page.getByTestId("geometry-context-tools-toggle").click();
    await page.getByTestId("geometry-mode-workflow-expand").click();
    await expect(contextTools).toBeVisible();
    await expect(journey).toBeVisible();
    await mode.click();
    await expect(scratch).toBeVisible();
    await toggle.click();
    await expect(toolbar).toBeHidden();
    await expect(contextTools).toBeHidden();
    await expect(journey).toBeHidden();
    await expect(geometry).toBeVisible();
    await expect(page.getByTestId("main-viewer")).toBeVisible();

    await toggle.press("Enter");
    await expect(toolbar).toBeVisible();
    await expect(contextTools).toBeVisible();
    await expect(journey).toBeVisible();
    await expect(scratch).toBeHidden();
    await page.getByTestId("geometry-mode-workflow-collapse").click();
    await mode.click();
    await scratch.click();
    await expect(page.getByTestId("geometry-left-panel").getByText("Guided build:", { exact: true })).toBeVisible();
    await expect(page.getByTestId("geometry-mode-workflow-expand")).toBeVisible();

    await toggle.click();
    await page.reload();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toolbar).toBeHidden();
    await expect(page.getByTestId("geometry-left-panel").getByText("Guided build:", { exact: true })).toBeVisible();
    await toggle.click();
    await mode.click();
    await expect(scratch).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("geometry-more-mode-procedural").click();
    await expect(page.getByTestId("geometry-add-object-panel")).toBeVisible();
  } finally {
    await closeSurfaceApp(app);
  }
});

test("Geometry Add object opens the Gallery and placement works with the workflow collapsed", async () => {
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const { page } = app;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1100);
    await page.getByTestId("workspace-nav-geometry").click();
    await page.getByTestId("geometry-primary-library").click();
    await page.getByTestId("geometry-open-prepared-scene-5").click();
    const sceneTab = page.getByTestId("geometry-primary-scene");
    const scene = page.getByTestId("geometry-left-panel");
    const stats = scene.getByTestId("geometry-scene-stats");
    await sceneTab.click();
    await scene.getByRole("button", { name: "Add object", exact: true }).click();

    const cone = page.getByTestId("geometry-gallery-card-cone");
    const placement = page.getByTestId("geometry-placement-toolbar");
    const canvas = page.getByTestId("main-viewer").getByTestId("surface-viewer-canvas-host").locator("canvas").first();
    await cone.click();
    await expect(placement).toContainText("Place Cone");
    await expect(stats).toHaveText(/^5 objects/);
    await expect(page.getByTestId("app-status-bar")).toContainText("Click the scene to position Cone");
    const bounds = await canvas.boundingBox();
    if (!bounds) throw new Error("Geometry canvas has no visible bounds.");
    await canvas.click({ position: { x: bounds.width * 0.8, y: bounds.height * 0.6 } });
    await expect(placement.getByTestId("geometry-placement-status")).toContainText("Target");
    await expect(stats).toHaveText(/^5 objects/);
    await page.keyboard.press("Enter");
    await expect(placement).toHaveCount(0);
    await expect(stats).toHaveText(/^6 objects/);

    await cone.click();
    await page.keyboard.press("Escape");
    await expect(placement).toHaveCount(0);
    await expect(stats).toHaveText(/^6 objects/);
    await cone.dblclick();
    await expect(stats).toHaveText(/^7 objects/);

    await page.getByTestId("kernel-workspace-toggle").click();
    await expect(page.getByTestId("geometry-bottom-content-kernel").getByTestId("kernel-workspace-panel")).toBeVisible();
    await page.getByTestId("geometry-bottom-history").click();
    await expect(page.getByTestId("geometry-operation-history")).toBeVisible();
    await page.getByTestId("geometry-bottom-results").click();
    await expect(page.getByTestId("geometry-bottom-content-results")).toBeVisible();
    await page.getByTestId("geometry-bottom-workbook").click();
    await expect(page.getByTestId("geometry-bottom-content-workbook")).toBeVisible();
    await page.getByTestId("geometry-bottom-workbook").click();
    await expect(page.getByTestId("geometry-bottom-content-workbook")).toHaveCount(0);
  } finally {
    await closeSurfaceApp(app);
  }
});

test("Geometry primitive placement snaps to geometric edges and confirms the preview", async () => {
  test.setTimeout(240_000);
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const page = app.page, errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1100);
    await page.getByTestId("workspace-nav-geometry").click();
    await clickGeometryControl(page, "geometry-mode-procedural");
    await clickGeometryControl(page, "geometry-open-script-workspace");
    await page.getByTestId("geometry-procedural-script-editor").fill(
      "clear\nadd box as reference width=2 height=2 depth=2 name=Reference\nselect reference");
    await page.getByRole("button", { name: "Run script → scene", exact: true }).click();

    await clickGeometryControl(page, "geometry-professional-panel-scene");
    const viewer = page.getByTestId("geometry-viewer-panel");
    await chooseGeometryOrientation(viewer, "xy");
    await fitGeometryViewport(viewer);
    await expect(page.getByTestId("app-status-bar")).toContainText("camera planar · XY");
    await page.getByTestId("geometry-left-panel").getByRole("button", { name: "Add object", exact: true }).click();
    await page.getByTestId("geometry-gallery-card-cone").click();
    const placement = page.getByTestId("geometry-placement-toolbar");
    await expect(placement).toContainText("Place Cone");

    const canvas = viewer.getByTestId("surface-viewer-canvas-host").locator("canvas").first();
    const snap = placement.getByRole("combobox").filter({ has: page.locator('option[value="along-selected-edge"]') });
    const status = placement.getByTestId("geometry-placement-status").locator("span");
    const confirm = placement.getByRole("button", { name: "Confirm placement", exact: true });
    const snapAtCenter = async (label: string) => {
      await snap.selectOption({ label });
      const rect = await canvas.boundingBox();
      if (!rect) throw new Error("Geometry canvas is missing");
      const position = { x: rect.width / 2, y: rect.height / 2 };
      await canvas.hover({ position });
      await expect(confirm).toBeEnabled();
      await canvas.click({ position });
      await expect(status).toContainText("Target");
      const match = (await status.innerText()).match(/Target \(([^)]+)\)/);
      if (!match) throw new Error("Missing placement coordinates");
      return match[1].split(",").map(Number);
    };

    for (const [mode, height] of [["Free", 0], ["Grid", 0], ["Face", 1]] as const) {
      const [x, y, z] = await snapAtCenter(mode);
      expect(Math.abs(x)).toBeLessThan(0.1);
      expect(Math.abs(y)).toBeLessThan(0.1);
      expect(Math.abs(z)).toBeCloseTo(height, 3);
    }
    const [vx, vy, vz] = await snapAtCenter("Vertex");
    expect([Math.abs(vx), Math.abs(vy), Math.abs(vz)]).toEqual([1, 1, 1]);
    const preview = await snapAtCenter("Edge");
    const [x, y, z] = preview.map(Math.abs);
    expect(Math.max(x, y)).toBeCloseTo(1, 3);
    expect(Math.min(x, y)).toBeLessThan(0.1);
    expect(z).toBeCloseTo(1, 3);

    await confirm.click();
    await expect(placement).toHaveCount(0);
    await clickGeometryControl(page, "geometry-professional-tool-modify");
    for (const [i, axis] of ["x", "y", "z"].entries()) {
      const field = page.getByTestId(`geometry-transform-position-${axis}`);
      await expect(field).toBeVisible();
      expect(Number(await field.inputValue())).toBeCloseTo(preview[i], 3);
    }
    expect(errors).toEqual([]);
  } finally { await closeSurfaceApp(app); }
});

test("Geometry seats a primitive base on a translated and rotated box face", async () => {
  test.setTimeout(240_000);
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const page = app.page, errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1100);
    await page.getByTestId("workspace-nav-geometry").click();
    await clickGeometryControl(page, "geometry-mode-procedural");
    await clickGeometryControl(page, "geometry-open-script-workspace");
    await page.getByTestId("geometry-procedural-script-editor").fill(
      "clear\nadd box as reference width=2 height=2 depth=2 x=3 y=-2 z=5 rx=25 name=Reference\nselect reference");
    await page.getByRole("button", { name: "Run script → scene", exact: true }).click();

    await clickGeometryControl(page, "geometry-professional-panel-scene");
    const viewer = page.getByTestId("geometry-viewer-panel");
    await chooseGeometryOrientation(viewer, "xy");
    await fitGeometryViewport(viewer);
    await expect(page.getByTestId("app-status-bar")).toContainText("camera planar · XY");
    await page.getByTestId("geometry-left-panel").getByRole("button", { name: "Add object", exact: true }).click();
    await page.getByTestId("geometry-gallery-card-cylinder").click();
    const placement = page.getByTestId("geometry-placement-toolbar");
    const snap = placement.getByRole("combobox").filter({ has: page.locator('option[value="seat-on-face"]') });
    const status = placement.getByTestId("geometry-placement-status").locator("span");
    const confirm = placement.getByRole("button", { name: "Confirm placement", exact: true });
    await snap.selectOption("seat-on-face");

    const canvas = viewer.getByTestId("surface-viewer-canvas-host").locator("canvas").first();
    const rect = await canvas.boundingBox();
    if (!rect) throw new Error("Geometry canvas is missing");
    await canvas.click({ position: { x: rect.width * 0.88, y: rect.height * 0.5 } });
    await expect(status).toContainText("Choose a face on a procedural box.");
    await expect(confirm).toBeDisabled();
    await canvas.click({ position: { x: rect.width / 2, y: rect.height / 2 } });
    await expect(confirm).toBeEnabled();

    // Editing the height after picking the face must keep the new base seated.
    await placement.getByRole("spinbutton", { name: "height", exact: true }).fill("1");
    const theta = 25 * Math.PI / 180;
    const projectedPosition = async () => {
      const match = (await status.innerText()).match(/Target \(([^)]+)\)/);
      if (!match) throw new Error("Missing seated position");
      return match[1].split(",").map(Number);
    };
    await expect.poll(async () => {
      const [, y, z] = await projectedPosition();
      return Math.abs(-(y + 2) * Math.sin(theta) + (z - 5) * Math.cos(theta));
    }).toBeCloseTo(1.5, 3);

    const preview = await projectedPosition();
    const normalDirection = Math.sign(preview[2] - 5);
    const expectedXRotation = normalDirection > 0 ? 115 : -65;
    await confirm.click();
    await expect(placement).toHaveCount(0);
    await clickGeometryControl(page, "geometry-professional-tool-modify");
    for (const [i, axis] of ["x", "y", "z"].entries()) {
      const field = page.getByTestId(`geometry-transform-position-${axis}`);
      await expect(field).toBeVisible();
      expect(Number(await field.inputValue())).toBeCloseTo(preview[i], 3);
    }
    for (const [axis, expected] of [["x", expectedXRotation], ["y", 0], ["z", 0]] as const) {
      expect(Number(await page.getByTestId(`geometry-transform-rotation-${axis}`).inputValue())).toBeCloseTo(expected, 3);
    }
    expect(errors).toEqual([]);
  } finally { await closeSurfaceApp(app); }
});

test("Journey stage, subflow and mode controls open their own tools and keep the breadcrumb aligned",async({},info)=>{
  test.setTimeout(240000);let app:LaunchedSurfaceApp|null=null;
  try{
    app=await launchSurfaceApp();const page=app.page;const errors:string[]=[];page.on("pageerror",error=>errors.push(error.message));
    await resetSurfaceAppState(page);await resizeSurfaceAppWindow(app,1680,1100);
    await page.getByTestId("workspace-nav-geometry").click();await clickGeometryControl(page, "geometry-mode-procedural");
    await page.getByTestId("geometry-primary-library").click();
    await page.getByTestId("geometry-open-prepared-scene-5").click();
    const journey=page.getByTestId("geometry-journey"),report=page.getByTestId("geometry-report");
    const openBrowser=async()=>{if(await journey.getByTestId("geometry-journey-browse").getAttribute("aria-expanded")==="false")await journey.getByTestId("geometry-journey-browse").click();};
    const breadcrumb=journey.getByRole("navigation",{name:"Current Journey path"});
    const source=await journey.locator(".geometry-journey-source").innerText();
    await clickGeometryControl(page, "geometry-workflow-step-analyze");
    await expect(report).toBeVisible();await expect(report.getByTestId("geometry-report-section-measurements")).toBeInViewport();
    const subflows=journey.getByRole("navigation",{name:"Geometry subflows"});
    // Regression: this previously changed only the child row, leaving Measurements active.
    await subflows.getByRole("button",{name:"Topology and validity",exact:true}).click();
    await expect(journey.getByTestId("geometry-journey-task-source-topology")).toHaveAttribute("aria-current","step");
    await expect(breadcrumb).toContainText("Topology and validity / Source and display topology");
    await expect(page.getByTestId("geometry-scene-topology")).toBeVisible();await expect(report).toBeHidden();
    await page.screenshot({path:info.outputPath("geometry-journey-topology-navigation.png"),fullPage:true});
    await subflows.getByRole("button",{name:"Surface curvature",exact:true}).click();
    await expect(breadcrumb).toContainText("Surface curvature / Choose the analysis basis");
    await expect(report.locator(".geometry-report-basis-controls")).toBeInViewport();
    const header=page.getByTestId("workspace-header"),viewer=page.getByTestId("main-viewer");
    await expect.poll(async()=>{const h=await header.boundingBox(),v=await viewer.boundingBox();return !!h&&!!v&&v.y>=h.y+h.height;}).toBe(true);
    await page.screenshot({path:info.outputPath("geometry-journey-report-navigation.png"),fullPage:true});
    await subflows.getByRole("button",{name:"Curves and edges",exact:true}).click();
    await expect(breadcrumb).toContainText("Curves and edges");await expect(report.getByTestId("geometry-report-section-curves")).toBeInViewport();
    await subflows.getByRole("button",{name:"Lineage and refresh",exact:true}).click();
    await expect(page.getByTestId("geometry-construction-lineage-atlas")).toBeVisible();await expect(breadcrumb).toContainText("Lineage and refresh");
    await subflows.getByRole("button",{name:"Derive and compare",exact:true}).click();
    await expect(page.getByTestId("geometry-journey-promotion-mode")).toBeInViewport();await expect(breadcrumb).toContainText("Derive and compare");
    // Mode switches expose different navigation, clear search and retain a consistent branch.
    await openBrowser();await journey.getByRole("button",{name:"Guided",exact:true}).click();
    const study=journey.getByRole("combobox",{name:"Guided Journey"});await expect(study).toBeVisible();await expect(subflows).toBeHidden();
    for(const [recipe,first] of [["build-inspect","primitive"],["geometry-mesh","derive-mesh"],["refresh","atlas"],["surface-study","basis"]]){
      await study.selectOption(recipe);await expect(journey.getByTestId(`geometry-journey-task-${first}`)).toHaveAttribute("aria-current","step");
    }
    await expect(journey.getByRole("button",{name:"Next →",exact:true})).toBeDisabled();
    await journey.getByRole("button",{name:"Mark reviewed",exact:true}).click();await journey.getByRole("button",{name:"Next →",exact:true}).click();
    await expect(journey.getByTestId("geometry-journey-task-curvature")).toHaveAttribute("aria-current","step");await expect(report.getByTestId("geometry-evidence-panel")).toBeInViewport();
    await openBrowser();await journey.getByRole("textbox",{name:"Find a Geometry task"}).fill("unused search");
    await openBrowser();await journey.getByRole("button",{name:"Explore",exact:true}).click();
    await expect(study).toBeHidden();await expect(subflows).toBeVisible();
    await expect(journey.getByRole("textbox",{name:"Find a Geometry task"})).toHaveValue("");
    await expect(subflows.getByRole("button",{name:"Surface curvature",exact:true})).toHaveAttribute("aria-pressed","true");
    // Every curated report task must reveal its target, including repeated navigation in an open report.
    const sections:Record<string,string>={metrics:"measurements","curve-analysis":"curves","mesh-compare":"comparison",advanced:"intrinsic"};
    for(const task of definition.nodes.filter(node=>node.kind==="task"&&node.route==="geometry.report")){
      await openBrowser();await journey.getByRole("textbox",{name:"Find a Geometry task"}).fill(task.label);
      await journey.getByTestId(`geometry-journey-task-${task.id}`).click();await expect(report).toBeVisible();
      await expect(breadcrumb).toContainText(task.label);
      if(sections[task.id])await expect(report.getByTestId(`geometry-report-section-${sections[task.id]}`)).toBeInViewport();
      if(task.target?.startsWith("evidence")||task.target==="resolution")await expect(report.getByTestId("geometry-evidence-panel")).toBeInViewport();
      if(task.target==="views")await expect(report.getByRole("tab",{name:"Views",exact:true})).toHaveAttribute("aria-selected","true");
      if(task.target==="compare")await expect(report.getByRole("tab",{name:"Compare",exact:true})).toHaveAttribute("aria-selected","true");
      if(task.target==="save")await expect(report.locator(".geometry-report-export")).toHaveAttribute("open","");
    }
    for(const [id,query] of [["feature-geometry-report","Geometry Report"],["feature-geometry-report-queue","Scene analysis queue"]]){
      await openBrowser();await journey.getByRole("textbox",{name:"Find a Geometry task"}).fill(query);await journey.getByTestId(`geometry-journey-task-${id}`).click();await expect(report).toBeVisible();
    }
    await expect(report.locator(".geometry-report-queue-controls")).toBeInViewport();
    await report.getByRole("tab",{name:/Registry/}).click();
    await report.locator(".geometry-report-feature").filter({hasText:"geometry.report-views ·"}).click();
    await expect(report.getByRole("tab",{name:"Views",exact:true})).toHaveAttribute("aria-selected","true");
    await expect(report.locator('.geometry-report-result[data-status="current"]')).toHaveCount(0);
    await expect(journey.locator(".geometry-journey-source")).toHaveText(source);
    await report.getByRole("button",{name:"← Journey",exact:true}).click();
    await openBrowser();await journey.getByRole("textbox",{name:"Find a Geometry task"}).fill("Geometry Journey");
    await journey.getByTestId("geometry-journey-task-feature-geometry-journey").click();
    await expect(page.getByTestId("geometry-workflow-step-place")).toHaveAttribute("aria-current","step");
    await expect(breadcrumb).toContainText("Place / More registered tools / Geometry Journey");
    await resizeSurfaceAppWindow(app,980,900);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await openBrowser();await journey.getByRole("textbox",{name:"Find a Geometry task"}).fill("Choose the analysis basis");
    await journey.getByTestId("geometry-journey-task-basis").click();await expect(report).toBeVisible();
    await expect.poll(async()=>{const h=await header.boundingBox(),v=await viewer.boundingBox();return !!h&&!!v&&v.y>=h.y+h.height;}).toBe(true);
    await expect.poll(async()=>{const title=await report.getByRole("heading",{name:"Geometry Report",exact:true}).boundingBox(),panel=await report.boundingBox();return !!title&&!!panel&&title.y>=panel.y;}).toBe(true);
    await expect.poll(()=>report.locator(".geometry-report-body").evaluate(element=>element.clientHeight)).toBeGreaterThan(40);
    await openBrowser();await journey.getByRole("button",{name:"Explore",exact:true}).click();
    await page.screenshot({path:info.outputPath("geometry-journey-controls-laptop.png"),fullPage:true});
    expect(errors).toEqual([]);
  }finally{await closeSurfaceApp(app);}
});

test("horizontal Geometry Journey navigates without executing, tracks evidence and resumes a Project",async({},info)=>{
  test.setTimeout(360000);let app:LaunchedSurfaceApp|null=null;
  try{
    app=await launchSurfaceApp();const page=app.page;const errors:string[]=[];page.on("pageerror",error=>errors.push(error.message));
    await resetSurfaceAppState(page);await resizeSurfaceAppWindow(app,1680,1100);
    await page.getByTestId("workspace-nav-geometry").click();await clickGeometryControl(page, "geometry-mode-procedural");
    await page.getByTestId("geometry-primary-library").click();
    await page.getByTestId("geometry-open-prepared-scene-5").click();
    const journey=page.getByTestId("geometry-journey"),search=journey.getByRole("textbox",{name:"Find a Geometry task"});
    const openBrowser=async()=>{if(await journey.getByTestId("geometry-journey-browse").getAttribute("aria-expanded")==="false")await journey.getByTestId("geometry-journey-browse").click();};
    await expect(journey).toBeVisible();await openBrowser();
    const source=await journey.locator(".geometry-journey-source").innerText();expect(source).toMatch(/r\d/);
    await openBrowser();await search.fill("primitive");await journey.getByTestId("geometry-journey-task-primitive").click();
    await expect(page.getByTestId("geometry-construct-tool-primitive-box")).toHaveAttribute("aria-pressed","true");
    await expect(journey.locator(".geometry-journey-source")).toHaveText(source);
    await clickGeometryControl(page, "geometry-workflow-step-analyze");
    await expect(journey.getByRole("navigation",{name:"Geometry subflows"})).toBeVisible();
    await openBrowser();await search.fill("principal");await journey.getByTestId("geometry-journey-task-directions").click();
    const report=page.getByTestId("geometry-report");await expect(report).toBeVisible();
    await expect(report.getByTestId("geometry-evidence-panel").getByRole("checkbox",{name:"Principal directions"})).toBeChecked();
    await expect(report.locator('.geometry-report-result[data-status="current"]')).toHaveCount(0);
    await report.getByRole("button",{name:"← Journey",exact:true}).click();
    await expect(journey.getByTestId("geometry-journey-task-status")).toHaveText("Ready to compute in the tool.");
    await expect(journey.locator(".geometry-journey-source")).toHaveText(source);
    await openBrowser();await search.fill("area");await journey.getByTestId("geometry-journey-task-metrics").click();
    const metrics=report.getByTestId("geometry-report-section-measurements");
    await expect(metrics).toBeInViewport();await metrics.getByRole("button",{name:"Compute",exact:true}).click();
    await expect(metrics.locator('.geometry-report-result[data-status="current"]')).toHaveCount(1);
    await report.getByRole("button",{name:"← Journey",exact:true}).click();
    await expect(journey.getByTestId("geometry-journey-task-status")).toHaveAttribute("data-state", "current");
    await expect(journey.getByTestId("geometry-journey-task-status")).toHaveAttribute("data-phase", "completed");
    await openBrowser();await search.fill("not-a-real-geometry-tool");await expect(journey.getByRole("status")).toContainText("No tasks match");
    await openBrowser();await search.fill("Mesh quality");await journey.getByTestId("geometry-journey-task-mesh-quality").click();
    await expect(journey.getByTestId("geometry-journey-task-status")).toHaveText("Needs a retained Mesh handoff.");
    await expect(journey.locator(".geometry-journey-source")).toHaveText(source);
    await openBrowser();await search.fill("curvature");await journey.getByTestId("geometry-journey-task-basis").click();
    await expect(report.locator(".geometry-report-basis-controls")).toBeInViewport();
    await report.getByRole("button",{name:"← Journey",exact:true}).click();
    await openBrowser();await journey.getByRole("button",{name:"Guided",exact:true}).click();
    await expect(journey.getByRole("combobox",{name:"Guided Journey"})).toHaveValue("surface-study");
    await expect(journey.getByRole("button",{name:"Next →",exact:true})).toBeDisabled();
    await journey.getByRole("button",{name:"Mark reviewed",exact:true}).click();
    await expect(journey.getByRole("button",{name:"Next →",exact:true})).toBeEnabled();
    await journey.getByRole("navigation",{name:"Geometry tasks"}).getByRole("button").first().focus();
    await page.keyboard.press("End");await expect(journey.getByTestId("geometry-journey-task-save-report")).toBeFocused();
    await page.keyboard.press("Home");await expect(journey.getByTestId("geometry-journey-task-basis")).toBeFocused();
    await page.screenshot({path:info.outputPath("geometry-journey-guided-desktop.png"),fullPage:true});
    await resizeSurfaceAppWindow(app,980,900);
    expect(await journey.evaluate(element=>element.scrollWidth<=element.clientWidth+1)).toBe(true);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await page.screenshot({path:info.outputPath("geometry-journey-guided-laptop.png"),fullPage:true});
    await resizeSurfaceAppWindow(app,1680,1100);
    await page.getByTestId("geometry-mode-workflow-collapse").click();
    const expand=page.getByTestId("geometry-mode-workflow-expand");await expect(expand).toBeVisible();
    await expect(journey).toBeHidden();await expect(page.getByTestId("geometry-workflow-strip")).toBeHidden();await expand.click();
    await expect(journey.getByTestId("geometry-journey-task-status")).toHaveText("Reviewed for this source revision.");
    // Saving a Project stores the native cursor and reviewed source revision. Opening it does not compute.
    await page.getByTestId("projects-toggle").click();const projects=page.getByTestId("project-explorer-panel");
    await projects.getByTestId("project-new-geometry-mesh").click({timeout:90000});await projects.getByTestId("project-title").fill("Native Geometry Journey");
    await projects.getByTestId("project-save").click();await expect(projects.getByTestId("project-message")).toContainText("Saved",{timeout:30000});
    await page.evaluate(()=>localStorage.removeItem("math3d.geometryJourney.v1"));await page.reload();
    await page.getByTestId("projects-toggle").click();await projects.getByTestId("project-view-saved").click();
    await projects.getByTestId("project-restore-saved").click();await projects.getByTestId("project-import-open").click();
    await expect(page.getByTestId("project-geometry-editor")).toBeVisible();
    await page.getByTestId("workspace-nav-geometry").click();
    if(await expand.isVisible())await expand.click();
    await openBrowser();await expect(journey.getByRole("button",{name:"Guided",exact:true})).toHaveAttribute("aria-pressed","true");
    await expect(journey.getByRole("navigation",{name:"Current Journey path"})).toContainText("Choose the analysis basis");
    await expect(journey.getByTestId("geometry-journey-task-status")).toHaveText("Reviewed for this source revision.");
    await clickGeometryControl(page, "geometry-professional-panel-object");
    const width=page.getByTestId("geometry-object-param-width");
    await expect(width).toBeVisible();await width.fill(String(Number(await width.inputValue())+.1));
      await expect(journey.getByTestId("geometry-journey-task-status")).toHaveText("Source changed; review again.");
    expect(errors).toEqual([]);
  }finally{await closeSurfaceApp(app);}
});
