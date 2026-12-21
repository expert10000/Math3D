import { test, expect } from "@playwright/test";
test("MK-I106–109 inspect, continue and verify ring cuts", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"),
  );
  await page.goto("/");
  await page.getByTestId("workspace-nav-kernel-lab").click();
  const lab = page.getByRole("region", { name: "Kernel Lab workspace" });
  await lab
    .getByRole("toolbar", { name: "Kernel Lab tools" })
    .getByRole("button", { name: "Notebook", exact: true })
    .click();
  await lab.getByText("Sections and continuation", { exact: true }).click();
  const panel = lab.getByRole("region", { name: "Section laboratory" });
  await panel.getByText("Point and tangent plane").click();
  await expect(panel).toContainText("saddle");
  await panel.getByText("Continue F(x,y) = 0").click();
  await expect(panel).toContainText("1 turning");
  await panel.getByLabel("Section h", { exact: true }).fill("1");
  await expect(panel.getByTestId("cut-result")).toContainText("tangent");
  await panel.getByText("Numerical and provider evidence").click();
  await panel.getByText("Compare Sage and Wolfram").click();
  await expect(panel).toContainText("Native exact r² − h² = 0");
  await expect(panel).toContainText("unverified");
});
