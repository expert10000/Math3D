import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, openLastSavedProject, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

test("desktop restores the Full Mesh Journey offline and retains the exact face in Native mode", async () => {
  let app = await launchSurfaceApp();
  try {
    let page = app.page;
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-geometry").click();
    await page.getByTestId("geometry-mesh-flow").click();
    const flow = page.getByTestId("mesh-flow");
    await flow.getByRole("button", { name: "Start Journey" }).click();
    await page.getByTestId("flow-next").click();
    await flow.getByLabel("Source triangle").fill("5");
    await page.getByTestId("flow-next").click();
    await flow.getByRole("button", { name: "Full", exact: true }).click();
    await expect(page.getByTestId("surface-primary-viewer")).toHaveAttribute("data-study-face", "7");
    await page.getByTestId("projects-toggle").click();
    const projects = page.getByTestId("project-explorer-panel");
    await projects.getByTestId("project-new-geometry-mesh").click();
    await projects.getByTestId("project-title").fill("Native Mesh inspection");
    await projects.getByTestId("project-save").click();
    await expect(projects.getByTestId("project-message")).toContainText("Saved");
    const profile = app.profileDir;
    await app.app.close();
    app = await launchSurfaceApp({}, profile);
    page = app.page;
    const context = page.context();
    await context.setOffline(true);
    try {
      await openLastSavedProject(page);
      await page.getByTestId("flow-next").click();
      await expect(page.getByTestId("surface-primary-viewer")).toHaveAttribute("data-study-face", "7");
      const restored = page.getByTestId("mesh-flow");
      await expect(restored.getByRole("button", { name: "Full", exact: true })).toHaveAttribute("aria-pressed", "true");
      await restored.getByRole("button", { name: "Native", exact: true }).click();
      await expect(page.getByTestId("surface-primary-viewer")).toHaveAttribute("data-study-face", "7");
    } finally { await context.setOffline(false); }
  } finally { await closeSurfaceApp(app); }
});
