import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow } from "./helpers/surfaceAppHarness";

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
