import { expect, test } from "@playwright/test";
import {
  closeSurfaceApp,
  launchSurfaceApp,
  resetSurfaceAppState,
  resizeSurfaceAppWindow,
  type LaunchedSurfaceApp,
} from "./helpers/surfaceAppHarness";

test("active Surfaces toggles types without resetting the surface or analysis", async () => {
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const page = app.page;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1440, 900);
    await page.getByTestId("surface-family-implicit").click();
    await page.getByRole("button", { name: "Hyperboloid", exact: true }).click();
    await page.getByTestId("surfaces-left-tab-analysis").click();
    await page.getByTestId("surface-computation-curvature-field").click();
    const source = page.getByTestId("surface-representation-source");
    await expect(source).toContainText("Hyperboloid");
    const originalSource = await source.innerText();
    const surfaces = page.getByTestId("workspace-nav-surfaces");
    const types = page.getByTestId("surface-type-submenu");

    await surfaces.click();
    await expect(surfaces).toHaveAttribute("aria-expanded", "false");
    await expect(types).toBeHidden();
    await expect(page.getByTestId("surface-nav-context")).toHaveText("· Implicit");
    await expect(page.getByRole("button", { name: "Surfaces", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("surface-analysis-computation-panel")).toBeVisible();
    await expect(page.getByTestId("surface-computation-curvature-field")).toHaveAttribute("aria-pressed", "true");
    await expect(source).toHaveText(originalSource);

    await surfaces.focus();
    await page.keyboard.press("Space");
    await expect(types).toBeVisible();
    await expect(page.getByTestId("surface-nav-context")).toHaveCount(0);
    await expect(surfaces).toHaveAttribute("aria-expanded", "true");
    await expect(source).toHaveText(originalSource);

    await page.getByTestId("workspace-nav-geometry").click();
    await surfaces.click();
    await expect(types).toBeVisible();
    await expect(surfaces).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("surface-family-parametric").click();
    await surfaces.click();
    await expect(page.getByTestId("surface-nav-context")).toHaveText("· Parametric");
  } finally {
    await closeSurfaceApp(app);
  }
});

test("workspace submenus remain reachable and fit narrower windows", async () => {
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const page = app.page;
    await resetSurfaceAppState(page);
    const toggle = page.getByTestId("workspace-tools-toggle");
    const controls = page.getByTestId("workspace-tools-panel");
    if (await controls.isVisible()) await toggle.click();
    await page.getByTestId("workspace-nav-surfaces").click();
    await expect(page.getByTestId("surface-nav-context")).toHaveText("· Implicit");

    for (const size of [
      { width: 1440, height: 900 },
      { width: 980, height: 700 },
      { width: 780, height: 420 },
      { width: 600, height: 800 },
      { width: 390, height: 844 },
      { width: 320, height: 760 },
    ]) {
      await resizeSurfaceAppWindow(app, size.width, size.height);
      await toggle.focus();
      await page.keyboard.press("Enter");
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
      await expect(page.getByTestId("workspace-dock-reset-recommended")).toBeVisible();
      const bounds = await controls.boundingBox();
      expect(bounds).not.toBeNull();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(size.width);
      await expect.poll(() => page.getByTestId("workspace-header").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      const modeBounds = await toggle.boundingBox();
      const toolbarBounds = await page.getByTestId("workspace-header-toggle").boundingBox();
      expect(modeBounds).not.toBeNull();
      expect(toolbarBounds).not.toBeNull();
      expect(Math.abs(modeBounds!.height - toolbarBounds!.height)).toBeLessThanOrEqual(1);
      if (size.width > 600) {
        expect(Math.abs(modeBounds!.y - toolbarBounds!.y)).toBeLessThanOrEqual(1);
      }
      const overlapX = Math.min(modeBounds!.x + modeBounds!.width, toolbarBounds!.x + toolbarBounds!.width) - Math.max(modeBounds!.x, toolbarBounds!.x);
      const overlapY = Math.min(modeBounds!.y + modeBounds!.height, toolbarBounds!.y + toolbarBounds!.height) - Math.max(modeBounds!.y, toolbarBounds!.y);
      expect(overlapX <= 0 || overlapY <= 0).toBe(true);

      await controls.getByRole("button", { name: "View", exact: true }).click();
      const viewBounds = await page.locator(".workspace-view-menu-popover").boundingBox();
      expect(viewBounds).not.toBeNull();
      expect(viewBounds!.x).toBeGreaterThanOrEqual(0);
      expect(viewBounds!.x + viewBounds!.width).toBeLessThanOrEqual(size.width);
      await controls.getByRole("button", { name: "View", exact: true }).click();

      await toggle.click();
      await expect(controls).toBeHidden();
    }

    await page.getByTestId("workspace-nav-graphs").click();
    const graphNavigation = page.locator(".graph2d-mobile-navigation");
    await expect(graphNavigation).toBeVisible();
    await graphNavigation.click();
    await page.getByTestId("workspace-nav-surfaces").click();
    await expect(page.getByTestId("surface-type-submenu")).toBeVisible();
  } finally {
    await closeSurfaceApp(app);
  }
});

test("Geometry mode controls collapse while stages and the compact Journey stay available", async ({}, testInfo) => {
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const page = app.page;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1000);
    const geometry = page.getByTestId("workspace-nav-geometry");
    await geometry.click();
    if (await page.getByTestId("geometry-mode-workflow-expand").isVisible()) await page.getByTestId("geometry-mode-workflow-expand").click();
    await page.getByTestId("geometry-mode-procedural").click();
    await page.getByTestId("geometry-workflow-step-analyze").click();
    const group = page.getByTestId("geometry-mode-workflow");
    const tools = page.getByTestId("geometry-tools-strip");
    await expect(group).toBeVisible();
    await expect(tools).toBeVisible();
    const toolsBefore = await tools.textContent();
    const header = page.getByTestId("workspace-header");
    const expandedHeight = (await header.boundingBox())!.height;
    await header.screenshot({ path: testInfo.outputPath("geometry-header-expanded.png") });

    const collapse = page.getByTestId("geometry-mode-workflow-collapse");
    await collapse.focus();
    await page.keyboard.press("Enter");
    const expand = page.getByTestId("geometry-mode-workflow-expand");
    await expect(expand).toBeVisible();
    await expect(expand).toBeFocused();
    await expect(expand).toHaveAttribute("aria-expanded", "false");
    await expect(expand).toContainText("Procedural");
    await expect(expand).toContainText("4 Analyze");
    await expect(geometry).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByTestId("geometry-mode-strip")).toBeHidden();
    await expect(page.getByTestId("geometry-workflow-strip")).toBeVisible();
    await expect(page.getByTestId("geometry-journey")).toBeVisible();
    await expect(tools).toBeVisible();
    await expect(tools).toHaveText(toolsBefore!);
    const toolsBounds = (await tools.boundingBox())!;
    const workflowBounds = (await expand.boundingBox())!;
    expect(toolsBounds.x + toolsBounds.width).toBeLessThanOrEqual(workflowBounds.x + 1);
    await tools.getByRole("button").last().focus();
    await page.keyboard.press("Tab");
    await expect(expand).toBeFocused();
    expect((await header.boundingBox())!.height).toBeLessThan(expandedHeight);
    await header.screenshot({ path: testInfo.outputPath("geometry-header-collapsed.png") });
    await page.keyboard.press("Space");
    await expect(group).toBeVisible();
    await expect(collapse).toBeFocused();
    await expect(geometry).toHaveAttribute("aria-expanded", "true");
    await collapse.click();
    await expect(group).toBeVisible();
    await expect(page.getByTestId("geometry-mode-strip")).toBeHidden();

    const toolbar = page.getByTestId("workspace-header-toggle");
    await toolbar.focus();
    await page.keyboard.press("Space");
    await expect(header).toHaveAttribute("data-collapsed", "true");
    await expect(toolbar).toBeFocused();
    await page.keyboard.press("Space");
    await expect(header).toHaveAttribute("data-collapsed", "false");
    await expect(toolbar).toBeFocused();
    await expect(group).toBeVisible();
    await expect(page.getByTestId("geometry-mode-strip")).toBeHidden();
    await page.reload();
    await expect(geometry).toHaveAttribute("aria-expanded", "false");
    await expect(group).toBeVisible();
    await expect(page.getByTestId("geometry-mode-strip")).toBeHidden();
    await expect(expand).toBeVisible();
    await expect(expand).toContainText("4 Analyze");
    await resizeSurfaceAppWindow(app, 1280, 800);
    expect(await expand.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
    const laptopTools = (await tools.boundingBox())!;
    expect((await expand.boundingBox())!.y).toBeGreaterThanOrEqual(laptopTools.y + laptopTools.height - 1);
    await header.screenshot({ path: testInfo.outputPath("geometry-header-collapsed-laptop.png") });

    await geometry.focus();
    await page.keyboard.press("Space");
    await expect(group).toBeVisible();
    await expect(page.getByTestId("geometry-mode-procedural")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("geometry-workflow-step-analyze")).toHaveAttribute("aria-current", "step");
    await resizeSurfaceAppWindow(app, 980, 800);
    await expect(page.getByTestId("geometry-mode-strip")).toBeVisible();
    await expect(page.getByTestId("geometry-workflow-strip")).toBeVisible();
    const mode = (await page.getByTestId("geometry-mode-strip").boundingBox())!;
    const workflow = (await page.getByTestId("geometry-workflow-strip").boundingBox())!;
    expect(workflow.y).toBeGreaterThanOrEqual(mode.y + mode.height - 1);
    await header.screenshot({ path: testInfo.outputPath("geometry-header-narrow.png") });
    await geometry.click();
    await expect(group).toBeVisible();
    await expect(page.getByTestId("geometry-mode-strip")).toBeHidden();
    await expect(tools).toBeVisible();
    await resizeSurfaceAppWindow(app, 1680, 1000);
    await expand.click();
    await page.getByTestId("geometry-workflow-step-create").click();
    await collapse.click();
    await expect(tools).toContainText("Create tools");
    await expect(expand).toContainText("1 Create");
    const createToolsBounds = (await tools.boundingBox())!;
    expect(createToolsBounds.x + createToolsBounds.width).toBeLessThanOrEqual((await expand.boundingBox())!.x + 1);
    await header.screenshot({ path: testInfo.outputPath("geometry-create-tools-left.png") });
  } finally {
    await closeSurfaceApp(app);
  }
});

test("the header omits empty controls while keeping module-specific controls", async () => {
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    const page = app.page;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1440, 900);
    const controls = page.getByTestId("global-module-controls");
    await expect(controls).toHaveCount(0);
    await expect(page.getByTestId("workspace-context-label")).toHaveCount(0);
    const workspace = page.getByTestId("workspace-tools-toggle");
    if (!(await page.getByTestId("workspace-tools-panel").isVisible())) await workspace.click();
    await page.getByRole("button", { name: "L2", exact: true }).click();
    await expect(controls).toBeVisible();
    expect(await controls.locator("button, input, select").count()).toBeGreaterThan(0);
    await page.getByRole("button", { name: "L1", exact: true }).click();
    await expect(controls).toHaveCount(0);

    for (const module of ["geometry", "curves", "topology", "complex_analysis"]) {
      await page.getByTestId(`workspace-nav-${module}`).click();
      await expect(controls).toBeVisible();
      expect(await controls.locator("button, input, select").count()).toBeGreaterThan(0);
    }
  } finally {
    await closeSurfaceApp(app);
  }
});
