import { expect, test } from "@playwright/test";

test("browser Field Explorer switches native layouts and retains keyboard panel choices", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/");
  await page.getByTestId("workspace-nav-graphs").click();
  const explorer = page.getByTestId("scientific-field-explorer");
  const open = async () => {
    if (!await explorer.isVisible()) {
      await page.locator(".graph2d-toolbar-menu > summary").click();
      await page.getByRole("button", { name: "Scientific Field Explorer", exact: true }).click();
    }
    await expect(explorer).toBeVisible();
  };
  await open();
  const tools = explorer.getByRole("group", { name: "Field workspace tools" });
  await tools.getByLabel("Sources width").press("ArrowRight");
  await expect(tools.getByLabel("Sources width")).toHaveValue("305");
  await tools.getByRole("button", { name: "− Inspector" }).press("Enter");
  await expect(explorer.locator("#fex-inspector")).toBeHidden();
  await tools.getByRole("button", { name: "Split views" }).click();
  await expect(explorer).toHaveAttribute("data-layout", "split");
  await tools.getByRole("button", { name: "Quad views" }).click();
  await expect(explorer.locator(".vector-field3d-linked-cell")).toHaveCount(4);
  await tools.getByRole("button", { name: "Single view" }).click();
  await tools.getByRole("button", { name: "Back to Graphs" }).click();
  await open();
  await expect(explorer.locator("#fex-inspector")).toBeHidden();
  await page.setViewportSize({ width: 740, height: 800 });
  await tools.getByRole("button", { name: "Reset panels" }).click();
  await expect(explorer.locator("#fex-inspector")).toBeVisible();
  await expect(explorer.locator(".scientific-field-explorer-viewer")).toBeVisible();
});
