import { test, expect, type Page } from "@playwright/test";
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"),
  );
  await page.goto("/");
});
async function study(page: Page) {
  await page.getByTestId("workspace-nav-graphs").click();
  const graph = page.getByTestId("graphs-workspace");
  await graph.getByLabel("Graph toolstrip").selectOption("Panel");
  await graph.getByRole("button", { name: "Study · Experiments" }).click();
  return page.getByRole("dialog", { name: "Graph experiments" });
}
test("GUX-19 link a ring, check revision and return both curvature series", async ({
  page,
}) => {
  const modal = await study(page);
  const run = modal.getByRole("button", { name: "Run experiment" });
  await run.click();
  await expect(modal.getByTestId("experiment-result")).toContainText(
    "max |ΔK|",
  );
  await modal.getByText("Add ring profile").click();
  await expect(modal).toContainText("Historical result");
  await run.click();
  await expect(modal.getByText("Open surface", { exact: true })).toBeVisible();
  await expect(modal.getByText("Save linked revolution project")).toBeVisible();
  await modal.getByLabel("Major radius").fill("4");
  await run.click();
  await expect(modal.getByText("Open surface", { exact: true })).toHaveCount(0);
  await modal.getByText("Add comparison to Graph").click();
  await expect(modal).toContainText("Two series added");
  await page.keyboard.press("Escape");
  await expect(modal).toHaveCount(0);
});
test("GUX-20–23 inspect signed circulation and an integer witness in portrait and landscape", async ({
  page,
}) => {
  const modal = await study(page);
  await page.setViewportSize({ width: 412, height: 846 });
  await modal.getByText("Rotational field", { exact: true }).click();
  await modal.getByLabel("Orientation", { exact: true }).fill("-1");
  const run = modal.getByRole("button", { name: "Run experiment" });
  await run.click();
  await expect(modal).toContainText("circulation ≈ -");
  await modal.getByText("Explore XY field and streamline").click();
  await expect(modal.getByLabel("Seed x")).toHaveValue("2");
  await page.setViewportSize({ width: 840, height: 410 });
  await modal.getByText("Real cubic", { exact: true }).click();
  await run.click();
  await expect(modal).toContainText("nonsingular");
  await expect(modal).toContainText("on curve");
  await modal.getByText("Stage polynomial for Algebra").click();
  await expect(modal).toContainText("Right-hand side staged");
  await modal.getByText("Close experiments").click();
  const graph = page.getByTestId("graphs-workspace");
  await graph.getByLabel("Graph toolstrip").selectOption("Panel");
  await graph.getByRole("button", { name: "Project · Report" }).click();
  const report = page.getByTestId("graph2d-report");
  const file = page.waitForEvent("download");
  await report.getByText("Export figure and evidence").click();
  expect((await file).suggestedFilename()).toBe("math3d-cubic-experiment.html");
});
test("MK-I102–105 save, cold reload, rerun and retain history on invalid input", async ({
  page,
}) => {
  async function notebook() {
    await page.getByTestId("workspace-nav-kernel-lab").click();
    const lab = page.getByRole("region", { name: "Kernel Lab workspace" });
    await lab
      .getByRole("toolbar", { name: "Kernel Lab tools" })
      .getByRole("button", { name: "Notebook", exact: true })
      .click();
    await lab
      .locator("summary")
      .filter({ hasText: "Scientific experiments" })
      .click();
    return lab.getByRole("region", { name: "Scientific experiments" });
  }
  let panel = await notebook();
  await panel.getByLabel("Major radius").fill("4");
  await panel.getByText("Run experiment", { exact: true }).click();
  await panel.getByText("Save experiment", { exact: true }).click();
  await expect(panel).toContainText("Saved in this browser");
  await page.reload();
  panel = await notebook();
  await panel.getByText("Saved experiments (1)").click();
  await panel.getByText("Rerun cell 1").click();
  await expect(panel).toContainText("Reproduced saved evidence");
  await panel.getByLabel("Major radius").fill("1");
  await panel.getByText("Run experiment", { exact: true }).click();
  await expect(panel.getByRole("alert")).toContainText("R > r");
  await expect(panel).toContainText("Historical result");
});
