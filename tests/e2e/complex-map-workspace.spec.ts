import { expect, test } from "@playwright/test";
import { PerspectiveCamera, Vector3 } from "three";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow } from "./helpers/surfaceAppHarness";

test("Complex identity opens and resets at a clear angle, and Fit preserves axial views and manual orbit", async () => {
  test.setTimeout(300_000);
  const ctx = await launchSurfaceApp({ MATH3D_E2E: "1" });
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    await page.getByTestId("workspace-nav-complex_analysis").click();
    await page.getByRole("banner").getByRole("button", { name: "Complex map", exact: true }).click();
    const panel = page.getByTestId("complex-map-controls");
    const viewer = page.getByTestId("surface-primary-viewer");
    await expect(panel.getByLabel("Complex map real expression", { exact: true })).toHaveValue("u");
    await expect(panel.getByLabel("Complex map imaginary expression", { exact: true })).toHaveValue("v");
    await expect(panel.getByTestId("complex-map-build-status")).toHaveText("Surface matches controls", { timeout: 30000 });
    await expect(viewer).toHaveAttribute("data-complex-map-camera", /position/);
    await page.getByRole("checkbox", { name: "Viewport panel", exact: true }).first().check();
    const camera = async () => {
      const { fov, aspect, position, target } = JSON.parse((await viewer.getAttribute("data-complex-map-camera"))!);
      const eye = new Vector3(position.x, position.y, position.z);
      const center = new Vector3(target.x, target.y, target.z);
      return { fov, aspect, eye, center, direction: eye.clone().sub(center).normalize() };
    };
    // The v-sweep embeds identity as (v,u,v), on x=z.
    const normal = new Vector3(1, 0, -1).normalize();
    await expect.poll(async () => Math.abs((await camera()).direction.dot(normal))).toBeGreaterThan(.6);
    const frameExtent = async () => {
      const { fov, aspect, eye, center } = await camera();
      const perspective = new PerspectiveCamera(fov, aspect, .01, 1000);
      perspective.position.copy(eye);
      perspective.lookAt(center);
      perspective.updateMatrixWorld(true);
      return Math.max(...[-2, 2].flatMap(u => [-2, 2].map(v => {
        const corner = new Vector3(v, u, v).project(perspective);
        return Math.max(Math.abs(corner.x), Math.abs(corner.y));
      })));
    };
    const separated = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
      a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
    for (const [width, height] of [[1700, 1050], [1120, 820]]) {
      await resizeSurfaceAppWindow(ctx, width, height);
      const canvas = viewer.locator("canvas").first();
      await expect.poll(async () => (await canvas.boundingBox())!.width).toBeGreaterThan(440);
      await expect.poll(frameExtent).toBeLessThan(.99);
      await expect.poll(frameExtent).toBeGreaterThan(.45);
      const overlays = await Promise.all([
        viewer.getByTestId("complex-map-viewport-legend"), viewer.getByTestId("surface-view-orientation"),
        viewer.getByTestId("surface-viewport-panel"), viewer.getByRole("button", { name: "Save options", exact: true }),
      ].map(locator => locator.boundingBox()));
      for (let i = 0; i < overlays.length; i++) {
        expect(overlays[i]).toBeTruthy();
        for (let j = 0; j < i; j++) expect(separated(overlays[i]!, overlays[j]!)).toBe(true);
      }
      await page.screenshot({path:test.info().outputPath(`complex-identity-${width}.png`)});
    }

    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    const fit = panel.getByRole("button", { name: "Fit surface", exact: true });
    await panel.getByRole("button", { name: "Top", exact: true }).click();
    await expect.poll(async () => (await camera()).direction.y).toBeGreaterThan(.999);
    await fit.click();
    await expect.poll(async () => (await camera()).direction.y).toBeGreaterThan(.999);
    await page.getByRole("button", { name: "Reset camera", exact: true }).click();
    await expect.poll(async () => Math.abs((await camera()).direction.dot(normal))).toBeGreaterThan(.6);

    const beforeOrbit = (await camera()).direction;
    const orbitControl = viewer.getByLabel(/^Camera orientation control/);
    const box = (await orbitControl.boundingBox())!;
    await page.mouse.move(box.x + box.width * .3, box.y + box.height * .46);
    await page.mouse.down();
    // The viewer publishes controls snapshots at most every 220 ms. Use one
    // movement after that window to observe the final angle instead of a partial drag.
    await page.waitForTimeout(250);
    await page.mouse.move(box.x + box.width * .7, box.y + box.height * .57);
    await page.mouse.up();
    await expect.poll(async () => (await camera()).direction.dot(beforeOrbit)).toBeLessThan(.98);
    const orbited = (await camera()).direction;
    await page.getByRole("button", { name: "Fit mesh", exact: true }).click();
    await expect.poll(async () => (await camera()).direction.dot(orbited)).toBeGreaterThan(.995);
  } finally { await closeSurfaceApp(ctx); }
});

test("Complex Analysis layer presets update the viewer and keep the function and saved contour", async () => {
  test.setTimeout(300_000);
  const ctx = await launchSurfaceApp({ MATH3D_E2E: "1" });
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    await page.getByTestId("workspace-nav-complex_analysis").click();
    await page.getByRole("banner").getByRole("button", { name: "Complex map", exact: true }).click();
    const panel = page.getByTestId("complex-map-controls");
    const viewer = page.getByTestId("surface-primary-viewer");
    await panel.getByRole("button", { name: "1/z", exact: true }).click();
    await expect(panel.getByTestId("complex-map-build-status")).toHaveText("Surface matches controls", { timeout: 30000 });
    const presets = panel.getByRole("region", { name: "Layer presets" });
    const phase = presets.getByRole("button", { name: /^Phase and planes/ });
    const magnitude = presets.getByRole("button", { name: /^Phase and magnitude/ });
    const contours = presets.getByRole("button", { name: /^Zeros, poles and contours/ });
    await expect(phase).toHaveAttribute("aria-pressed", "true");
    await expect(presets.getByRole("button", { name: /^Branch structure/ })).toHaveCount(0);
    await contours.click();
    await expect(contours).toHaveAttribute("aria-pressed", "true");
    await expect(panel.getByRole("button", { name: "Contours", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(viewer.getByTestId("complex-map-viewport-legend")).toHaveCount(0);
    const saved = panel.getByTestId("complex-map-saved-contours");
    await saved.getByRole("button", { name: "Save contour", exact: true }).click();
    await expect(saved.getByRole("combobox")).toHaveValue("map-contour-1");
    const revision = await saved.getAttribute("data-document-revision");

    await magnitude.focus();
    await magnitude.press("Enter");
    await expect(magnitude).toHaveAttribute("aria-pressed", "true");
    await expect(panel.getByLabel("Magnitude bands", { exact: true })).toBeChecked();
    await expect(viewer.getByTestId("complex-map-viewport-legend")).toContainText("magnitude rings");
    await panel.getByLabel("Magnitude bands", { exact: true }).uncheck();
    await expect(magnitude).toHaveAttribute("aria-pressed", "false");
    await phase.click();
    await expect(phase).toHaveAttribute("aria-pressed", "true");
    await expect(panel.getByTestId("complex-map-z-plane")).toBeAttached();
    await expect(panel.getByTestId("complex-map-w-plane")).toBeAttached();
    await contours.click();
    await expect(saved).toHaveAttribute("data-document-revision", revision!);
    await expect(saved.getByRole("combobox")).toHaveValue("map-contour-1");
    await expect(panel.getByLabel("Complex map function", { exact: true })).toHaveValue("1/z");

    await panel.getByLabel("Live update", { exact: true }).uncheck();
    await panel.getByLabel("Complex map function", { exact: true }).fill("2/z");
    await expect(contours).toBeDisabled();
    await expect(contours).toHaveAttribute("aria-pressed", "false");

    await panel.getByLabel("Complex map function", { exact: true }).fill("z");
    await panel.getByText("Sheets, sampling & clipping", { exact: true }).click();
    await panel.getByLabel("Complex map model", { exact: true }).selectOption("riemann");
    await panel.getByLabel("Visible sheets", { exact: true }).selectOption("single");
    await panel.getByRole("button", { name: "Build surface", exact: true }).click();
    await expect(panel.getByTestId("complex-map-build-status")).toHaveText("Surface matches controls", { timeout: 30000 });
    const branches = presets.getByRole("button", { name: /^Branch structure/ });
    await branches.click();
    await expect(branches).toHaveAttribute("aria-pressed", "true");
    await expect(panel.getByLabel("Show branch cuts", { exact: true })).toBeChecked();
    await expect(panel.getByLabel("Show poles", { exact: true })).not.toBeChecked();
    await expect(panel.getByLabel("Visible sheets", { exact: true })).toHaveValue("single");
    await expect(panel.getByLabel("Complex map function", { exact: true })).toHaveValue("z");
  } finally { await closeSurfaceApp(ctx); }
});

test("Complex map links plane and surface picks, pins points, and preserves framing during edits", async () => {
  const ctx = await launchSurfaceApp({ MATH3D_E2E: "1" });
  try {
    const page = ctx.page;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx, 1600, 1000);
    await page.getByTestId("workspace-nav-complex_analysis").click();
    await page.getByRole("banner").getByRole("button", { name: "Complex map", exact: true }).click();
    const panel = page.getByTestId("complex-map-controls");
    await expect(panel).toBeVisible();
    await expect(page.getByText("Complex mode uses workspace tools; switch to Mesh to use mesh presets.")).toHaveCount(0);
    await panel.getByLabel("Map input", { exact: true }).selectOption("fz");
    await panel.getByLabel("Complex map function", { exact: true }).fill("z+1");
    await panel.getByLabel("Complex map representation", { exact: true }).selectOption("re");
    await expect(panel.getByTestId("complex-map-build-status")).toHaveText("Surface matches controls", { timeout: 30000 });
    await expect(panel.getByTestId("complex-map-analysis-status")).toHaveAttribute("data-state", "ready", { timeout: 30000 }); await expect(panel.getByTestId('complex-map-grid-status')).toHaveAttribute('data-state','ready',{timeout:30000});
    await panel.getByRole("button", { name: "Isometric", exact: true }).click();
    const viewer = page.getByTestId("surface-primary-viewer");
    await expect(viewer).toHaveAttribute("data-complex-map-camera", /position/);
    const camera = async () => JSON.parse((await viewer.getAttribute("data-complex-map-camera"))!);
    await expect.poll(async () => (await camera()).target.y).toBeCloseTo(1, 2);

    await panel.getByLabel("Probe real coordinate", { exact: true }).fill("0.5");
    await panel.getByLabel("Probe imaginary coordinate", { exact: true }).fill("0.25");
    await panel.getByRole("button", { name: "Inspect coordinates", exact: true }).click();
    const values = panel.getByTestId("complex-map-point-values");
    await expect(values).toHaveAttribute("data-u", "0.5");
    await expect(values).toContainText("1.5 + 0.25i");
    await expect(panel.getByTestId("complex-map-z-marker")).toHaveCount(1);
    await expect(panel.getByTestId("complex-map-w-marker")).toHaveCount(1);
    await expect(viewer).toHaveAttribute("data-complex-map-highlight-count", "1");
    await panel.getByTestId("complex-map-z-plane").hover({ position: { x: 65, y: 65 } });
    await expect(values).toHaveAttribute("data-u", "0.5");

    await panel.getByRole("button", { name: "Unpin point", exact: true }).click();
    const zPlane = panel.getByTestId("complex-map-z-plane");
    const zBox = (await zPlane.boundingBox())!;
    await zPlane.click({ position: { x: zBox.width * 0.65, y: zBox.height * 0.45 } });
    await expect(values).toHaveAttribute("data-source", "z");
    const wPlane = panel.getByTestId("complex-map-w-plane");
    const wBox = (await wPlane.boundingBox())!;
    await wPlane.click({ position: { x: wBox.width * 0.6, y: wBox.height * 0.4 } });
    await expect(values).toHaveAttribute("data-source", "w");
    await expect(values).toContainText("refined numerical preimage");

    // Click through the actual raycaster into the framed plane, then verify both planes update.
    await panel.getByRole("button", { name: "Front", exact: true }).click();
    await expect.poll(async () => { const c = await camera(); return Math.abs(c.position.x - c.target.x) + Math.abs(c.position.y - c.target.y); }).toBeLessThan(0.01);
    const canvas = viewer.locator("canvas").first();
    const box = (await canvas.boundingBox())!;
    await canvas.click({ position: { x: box.width / 2, y: box.height / 2 } });
    await expect(values).toHaveAttribute("data-source", "surface");
    await expect(panel.getByTestId("complex-map-z-marker")).toHaveCount(1);
    await expect(panel.getByTestId("complex-map-w-marker")).toHaveCount(1);

    await panel.getByRole("button", { name: "Top", exact: true }).click();
    await expect.poll(async () => { const c = await camera(); return Math.abs(c.position.x - c.target.x) + Math.abs(c.position.z - c.target.z); }).toBeLessThan(0.01);
    const before = await camera();
    await panel.getByLabel("Complex map function", { exact: true }).fill("z+2");
    await expect(panel.getByTestId("complex-map-build-status")).toHaveText("Surface matches controls", { timeout: 30000 });
    await expect(panel.getByTestId("complex-map-analysis-status")).toHaveAttribute("data-state", "ready", { timeout: 30000 }); await expect(panel.getByTestId('complex-map-grid-status')).toHaveAttribute('data-state','ready',{timeout:30000});
    await expect(values).toHaveCount(0);
    const after = await camera();
    expect(after.position).toEqual(before.position); expect(after.target).toEqual(before.target);
    await panel.getByRole("button", { name: "Fit surface", exact: true }).click();
    await expect.poll(async () => (await camera()).target.y).toBeCloseTo(2, 2);
    await panel.getByRole("button", { name: "Isometric", exact: true }).click();
    await page.getByTestId("surface-left-panel").evaluate((el) => { el.scrollTop = 0; });
    await page.screenshot({ path: test.info().outputPath("complex-map-workspace.png") });
  } finally { await closeSurfaceApp(ctx); }
});

test("Complex map prevents stale picks and reports invalid builds", async () => {
  const ctx = await launchSurfaceApp({ MATH3D_E2E: "1" });
  try {
    const page = ctx.page;
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-complex_analysis").click();
    await page.getByRole("banner").getByRole("button", { name: "Complex map", exact: true }).click();
    const panel = page.getByTestId("complex-map-controls");
    await expect(panel.getByTestId("complex-map-build-status")).toHaveText("Surface matches controls", { timeout: 30000 });
    await expect(panel.getByTestId("complex-map-analysis-status")).toHaveAttribute("data-state", "ready", { timeout: 30000 }); await expect(panel.getByTestId('complex-map-grid-status')).toHaveAttribute('data-state','ready',{timeout:30000});
    await panel.getByLabel("Live update", { exact: true }).uncheck();
    await panel.getByLabel("Map input", { exact: true }).selectOption("fz");
    await panel.getByLabel("Complex map function", { exact: true }).fill("sin(");
    await expect(panel.getByRole("alert")).toBeVisible();
    await expect(panel.getByRole("button", { name: "Inspect coordinates", exact: true })).toBeDisabled();
    await panel.getByLabel("Complex map function", { exact: true }).fill("z");
    await panel.getByRole("button", { name: "Build surface", exact: true }).click();
    await expect(panel.getByTestId("complex-map-build-status")).toHaveText("Surface matches controls", { timeout: 30000 });
    await expect(panel.getByTestId("complex-map-analysis-status")).toHaveAttribute("data-state", "ready", { timeout: 30000 }); await expect(panel.getByTestId('complex-map-grid-status')).toHaveAttribute('data-state','ready',{timeout:30000});
    await panel.getByLabel("Re(z) min", { exact: true }).fill("2");
    await panel.getByRole("button", { name: "Build surface", exact: true }).click();
    await expect(panel.getByRole("alert")).toContainText("nonzero width and height");
    await expect(panel.getByRole("button", { name: "Inspect coordinates", exact: true })).toBeDisabled();
  } finally { await closeSurfaceApp(ctx); }
});
