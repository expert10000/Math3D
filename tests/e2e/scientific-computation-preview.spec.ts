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

test("Scientific Computation is a workspace with one flow across native Surface and Mesh views", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    const launcher = page.getByTestId("workspace-nav-scientific-computation");
    await launcher.click();
    const workspace = page.getByRole("region", { name: "Scientific Computation", exact: true });
    const flow = workspace.getByRole("navigation", { name: "Scientific Computation flow" });
    const surface = workspace.locator('[aria-label="Torus Surface viewer"]');
    const mesh = workspace.locator('[aria-label="Torus Mesh viewer"]');
    await expect(launcher).toHaveAttribute("aria-pressed", "true");
    await expect(surface.locator("canvas").first()).toBeVisible();
    await expect(flow.getByRole("button", { name: "Set up" })).toHaveAttribute("aria-current", "step");
    await expect(workspace.getByLabel("Major radius R")).toHaveValue("3");
    await expect(workspace.getByLabel("Minor radius r")).toHaveValue("1");
    await workspace.getByLabel("Minor radius r").fill("2");
    await workspace.getByRole("button", { name: "Apply radii" }).click();
    await expect(workspace).toContainText("R = 3, r = 2 · Revision 2");
    const mainCanvas = surface.locator("canvas").first();
    await mainCanvas.evaluate(canvas => canvas.setAttribute("data-journey-test-canvas", "persistent"));
    for (const phase of ["Compute", "Verify", "Record", "Explore"]) {
      await flow.getByRole("button", { name: phase, exact: true }).click();
      await expect(mainCanvas).toBeVisible();
      await expect(mainCanvas).toHaveAttribute("data-journey-test-canvas", "persistent");
      if (phase === "Compute") {
        const formulas = workspace.getByRole("region", { name: "Exact formulas for the outward normal" });
        await expect(formulas).toContainText("II = diag(ρ cos(v), r)");
        await expect(formulas).toContainText("k₁ = 1/r, k₂ = cos(v)/ρ");
      }
    }
    await workspace.getByRole("button", { name: "First principal curvature", exact: true }).click();
    await expect(workspace.getByLabel("Reference curvature scale")).toContainText("Constant at 0.5");
    await expect(workspace.getByLabel("Selected ring")).toContainText("k₁ = 0.5");
    await workspace.getByRole("button", { name: "Second principal curvature", exact: true }).click();
    const ring = workspace.getByRole("slider", { name: "Tube angle v" });
    await ring.focus();
    await ring.press("ArrowRight");
    await expect(ring).toHaveValue("1");
    await expect(workspace.getByLabel("Selected ring")).toContainText("15°");
    await ring.press("Home");
    await expect(workspace.getByLabel("Selected ring")).toContainText("k₂ = 0.2");
    await ring.press("ArrowRight");
    await workspace.getByRole("button", { name: "Open in Surfaces" }).click();
    await expect(workspace).toHaveAttribute("data-native-tools", "surface");
    await expect(page.getByTestId("surface-primary-viewer").locator("canvas").first()).toBeVisible();
    await expect(flow.getByRole("button", { name: "Explore" })).toHaveAttribute("aria-current", "step");
    await page.getByTestId("workspace-nav-mesh").click();
    await expect(workspace).toHaveAttribute("data-native-tools", "mesh");
    await expect(page.getByTestId("mesh-workspace-left-tab-analyze")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("mesh-analysis-context-breadcrumb")).toContainText("Torus curvature mesh (R = 3, r = 2)");
    await workspace.getByRole("button", { name: "Back to torus journey" }).click();
    await expect(mesh.locator("canvas").first()).toBeVisible();
    await expect(ring).toHaveValue("1");
    await expect(flow).toContainText("Compute");
    await flow.getByRole("button", { name: "Verify" }).click();

    await page.getByTestId("workspace-nav-mesh").click();
    await expect(mesh.locator("canvas").first()).toBeVisible();
    await expect(flow.getByRole("button", { name: "Verify" })).toHaveAttribute("aria-current", "step");
    await expect(workspace).toContainText("Torus curvature · R = 3, r = 2");
    await workspace.getByRole("navigation", { name: "Scientific Computation views" })
      .getByRole("button", { name: "Surface", exact: true }).click();
    await expect(surface.locator("canvas").first()).toBeVisible();
    await expect(flow.getByRole("button", { name: "Verify" })).toHaveAttribute("aria-current", "step");
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await workspace.getByRole("button", { name: "Exit Scientific Computation" }).click();
    await expect(workspace).toBeHidden();
    await expect(launcher).toBeFocused();
    await page.getByTestId("projects-toggle").click();
    const gallery = page.getByTestId("project-explorer-panel");
    await gallery.getByRole("button", { name: "Journeys", exact: true }).click();
    await gallery.getByRole("button", { name: "Open Scientific Computation" }).click();
    await expect(workspace).toBeVisible();
    await expect(gallery).toBeHidden();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  } finally {
    await closeSurfaceApp(ctx);
  }
});
