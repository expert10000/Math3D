import { expect, type Page } from "@playwright/test";

export async function saveLandscape(page: Page) {
  await page.getByTestId("workspace-nav-complex_analysis").click();
  await page.getByRole("button", { name: "RH Laboratory", exact: true }).click();
  const lab = page.getByRole("region", { name: "RH Laboratory workspace" });
  await lab.getByLabel("Landscape height").selectOption("log-modulus");
  await lab.getByLabel("Sampled phase contour").selectOption("45");
  await lab.getByRole("button", { name: "Research Library", exact: true }).click();
  await lab.getByRole("button", { name: "Save Project", exact: true }).click();
  await expect(lab.getByText(/^Saved in Projects · RH Laboratory/)).toBeVisible();
  return page.evaluate((): string => JSON.parse(localStorage.getItem("math3d.project-library.v1")!).entries[0].id);
}

export async function reopenLandscape(page: Page, id: string) {
  await page.getByTestId("projects-toggle").click();
  await page.getByTestId(`project-open-saved-${id}`).click();
  const lab = page.getByRole("region", { name: "RH Laboratory workspace" });
  await expect(lab.getByLabel("Landscape height")).toHaveValue("log-modulus");
  await expect(lab.getByLabel("Sampled phase contour")).toHaveValue("45");
  await expect(lab.locator('canvas[aria-label^="Complex height surface"]')).toBeVisible();
  await expect(lab.getByLabel("Viewer layout")).toHaveValue("2");
}
