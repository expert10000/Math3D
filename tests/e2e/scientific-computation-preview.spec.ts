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
    const launcher = gallery.getByRole("button", { name: "Open Scientific Computation" });
    await launcher.click();

    const preview = page.getByRole("dialog", { name: "Scientific Computation · design preview" });
    const flow = preview.frameLocator('iframe[title="Scientific Computation flow"]');
    await expect(flow.getByRole("heading", { name: "Scientific Computation" })).toBeVisible();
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
