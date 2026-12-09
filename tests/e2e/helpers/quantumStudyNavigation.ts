import { expect, type Locator } from "@playwright/test";

/** Saved-project verification changes the explorer layout asynchronously. */
export async function openSavedQuantumStudy(projects: Locator, projectId: string, studyId: string): Promise<void> {
  await projects.getByTestId(`project-open-saved-${projectId}`).click();
  // Do not inspect/toggle the gallery while source verification and restoration
  // are still running: their final placement would overwrite that navigation.
  await expect(projects.getByTestId("project-message")).toContainText("Opened supported project workspace", { timeout: 60_000 });
  if (await projects.getAttribute("aria-label") !== "Projects Gallery")
    await projects.getByTestId("project-gallery-layout-toggle").first().click();
  const studies = projects.getByTestId("project-research-nav-studies");
  await expect(studies).toBeVisible();
  await studies.click();
  await projects.getByTestId(`project-study-open-${studyId}`).click();
}
