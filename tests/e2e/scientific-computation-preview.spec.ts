import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

test("Projects → Journeys opens the Scientific Computation design and returns to the journey list", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByTestId("projects-toggle").click();
    const gallery = page.getByTestId("project-explorer-panel");
    await gallery.getByRole("button", { name: "Journeys", exact: true }).click();
    const launcher = gallery.getByRole("button", { name: "Preview Scientific Computation" });
    await launcher.click();

    const preview = page.getByRole("dialog", { name: "Scientific Computation · design preview" });
    const flow = preview.frameLocator('iframe[title="Scientific Computation flow"]');
    await expect(flow.getByRole("heading", { name: "Scientific Computation" })).toBeVisible();
    await expect(flow.getByText("Surface · example data", { exact: true })).toBeVisible();
    const operation = flow.getByLabel("Operation template");
    await expect(operation).toHaveValue("torus");
    await flow.getByRole("button", { name: "Mesh", exact: true }).click();
    await expect(flow.getByRole("heading", { name: "Derived torus mesh" })).toBeVisible();
    await operation.selectOption("matrix");
    await expect(flow.getByRole("heading", { name: "Matrix definition" })).toBeVisible();
    await operation.selectOption("torus");
    await expect(flow.getByRole("heading", { name: "Derived torus mesh" })).toBeVisible();

    await preview.getByRole("button", { name: "Back to Journeys" }).click();
    await expect(preview).toBeHidden();
    await expect(launcher).toBeFocused();
    await expect(gallery.getByTestId("curated-study-card-surface-mesh-probe")).toBeVisible();
  } finally {
    await closeSurfaceApp(ctx);
  }
});

test("Torus tools use the native Surface and Mesh viewers with an optional guided journey", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    const launcher = page.getByTestId("workspace-nav-scientific-computation");
    await launcher.click();
    const workspace = page.getByRole("region", { name: "Scientific Computation", exact: true });
    const flow = workspace.getByRole("navigation", { name: "Scientific Computation flow" });
    const nativeViewer = page.getByTestId("surface-primary-viewer");
    const mainCanvas = nativeViewer.locator("canvas").first();
    await expect(launcher).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("torus-native-inspector").getByRole("region", { name: "Scientific Computation", exact: true })).toBeVisible();
    await expect(workspace).toHaveAttribute("data-native-tools", "surface");
    await expect(mainCanvas).toBeVisible();
    await expect(flow.getByRole("button", { name: "Source" })).toHaveAttribute("aria-current", "step");
    await expect(workspace.getByLabel("Major radius R")).toHaveValue("3");
    await expect(workspace.getByLabel("Minor radius r")).toHaveValue("1");
    await workspace.getByLabel("Minor radius r").fill("2");
    await workspace.getByRole("button", { name: "Apply radii" }).click();
    await expect(workspace).toContainText("R = 3, r = 2 · Revision 2");
    await expect(nativeViewer).toHaveAttribute("data-torus-source-revision", "2");
    await expect(page.getByTestId("app-status-bar")).toContainText("Torus Surface");
    await expect(page.getByTestId("app-status-bar")).not.toContainText("Box");
    await mainCanvas.evaluate(canvas => canvas.setAttribute("data-torus-test-canvas", "persistent"));

    await flow.getByRole("button", { name: "Compute", exact: true }).click();
    const formulas = workspace.getByRole("region", { name: "Exact formulas for the outward normal" });
    await expect(formulas).toContainText("II = diag(ρ cos(v), r)");
    await expect(formulas).toContainText("k₁ = 1/r, k₂ = cos(v)/ρ");
    for (const phase of ["Compute", "Verify", "Record", "Curvature"]) {
      await flow.getByRole("button", { name: phase, exact: true }).click();
      await expect(mainCanvas).toBeVisible();
      await expect(mainCanvas).toHaveAttribute("data-torus-test-canvas", "persistent");
    }
    await workspace.getByRole("button", { name: "First principal curvature", exact: true }).click();
    await expect(workspace.getByLabel("Reference curvature scale")).toContainText("Constant at 0.5");
    await expect(nativeViewer).toHaveAttribute("data-torus-curvature-field", "k1");
    await workspace.getByRole("button", { name: "Second principal curvature", exact: true }).click();
    await expect(workspace.getByLabel("Selected ring")).toContainText("k₂ = 0.2");
    await expect(nativeViewer).toHaveAttribute("data-torus-curvature-field", "k2");
    const ring = workspace.getByRole("slider", { name: "Tube angle v" });
    await ring.focus();
    await ring.press("ArrowRight");
    await expect(workspace.getByLabel("Selected ring")).toContainText("15°");

    await page.getByTestId("workspace-nav-mesh").click();
    await expect(workspace).toHaveAttribute("data-native-tools", "mesh");
    await expect(flow.getByRole("button", { name: "Curvature" })).toHaveAttribute("aria-current", "step");
    await expect(page.getByTestId("mesh-workspace-left-tab-analyze")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("mesh-analysis-context-breadcrumb")).toContainText("Torus curvature mesh (R = 3, r = 2)");
    await expect(nativeViewer).toHaveAttribute("data-torus-curvature-field", "k2");
    await expect(nativeViewer.getByTestId("surface-viewer-canvas-host")).toHaveAttribute("data-surface-mesh-color-count", "1152");
    await workspace.getByRole("button", { name: "Guided journey" }).click();
    await expect(workspace.getByLabel("Torus Mesh viewer").locator("canvas").first()).toBeVisible();
    await expect(nativeViewer).toBeHidden();
    await expect(ring).toHaveValue("1");
    await workspace.getByRole("button", { name: "Main workspace" }).click();
    await expect(workspace).toHaveAttribute("data-native-tools", "mesh");
    await expect(nativeViewer).toHaveAttribute("data-torus-source-revision", "2");
    await expect(nativeViewer).toHaveAttribute("data-torus-curvature-field", "k2");
    await expect(ring).toHaveValue("1");

    await workspace.getByRole("button", { name: "Exit Scientific Computation" }).click();
    await expect(workspace).toBeHidden();
    await expect(launcher).toBeFocused();
    await page.getByTestId("projects-toggle").click();
    const gallery = page.getByTestId("project-explorer-panel");
    await gallery.getByRole("button", { name: "Journeys", exact: true }).click();
    await gallery.getByRole("button", { name: "Open Scientific Computation" }).click();
    await expect(workspace).toHaveAttribute("data-native-tools", "surface");
    await expect(gallery).toBeHidden();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  } finally {
    await closeSurfaceApp(ctx);
  }
});
