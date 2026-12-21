import { test, expect } from "@playwright/test";
test("MK-I110–113 select a refined bracket and retain the previous branch on an invalid edit", async ({
  page,
}) => {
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
  await panel.getByText("Continue F(x,y) = 0").click();
  await panel.getByText(/Events and refinement/).click();
  await panel.getByText("After", { exact: true }).click();
  await expect(
    panel.getByLabel("Branch sample", { exact: true }),
  ).not.toHaveValue("0");
  await panel.getByLabel("F", { exact: true }).fill("x*y");
  await panel.getByText("Trace branch").click();
  await expect(panel).toContainText("Historical branch");
  await panel.getByText("Cancel edits").click();
  await expect(panel).not.toContainText("Historical branch");
  await panel.getByText("Numerical and provider evidence").click();
  await panel.getByText("Compare Sage and Wolfram").click();
  await expect(
    panel.getByRole("table", { name: "Section evidence" }),
  ).toContainText("radius 2");
});
