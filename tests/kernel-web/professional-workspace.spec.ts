import { expect, test } from "@playwright/test";

test("HC-141–144 restores named and custom Graph docks without replacing the mounted viewer", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/");
  await page.getByTestId("workspace-nav-graphs").click();
  const graph = page.getByTestId("graphs-workspace");
  const viewer = graph.getByTestId("main-viewer");
  const layout = page.getByLabel("Workspace layout", { exact: true });
  await expect(viewer).toBeVisible();
  await viewer.evaluate((node) => node.setAttribute("data-hc-mounted", "original"));

  const splitter = graph.getByRole("separator", { name: "Resize object browser" });
  await splitter.focus();
  await splitter.press("ArrowRight");
  await expect(splitter).toHaveAttribute("aria-valuenow", "332");
  await expect(layout).toHaveValue("custom");

  await layout.selectOption("visualization");
  await expect(graph.getByRole("complementary", { name: "Graph functions" })).toHaveCount(0);
  await expect(graph.getByRole("complementary", { name: "Graph inspector" })).toHaveCount(0);
  await expect(viewer).toHaveAttribute("data-hc-mounted", "original");

  await layout.selectOption("analysis");
  await expect(graph.getByRole("complementary", { name: "Graph inspector" })).toBeVisible();
  await expect(graph.getByRole("complementary", { name: "Graph functions" })).toHaveCount(0);
  await layout.selectOption("custom");
  await expect(splitter).toHaveAttribute("aria-valuenow", "332");
  await expect(viewer).toHaveAttribute("data-hc-mounted", "original");

  await page.reload();
  await page.getByTestId("workspace-nav-graphs").click();
  await expect(layout).toHaveValue("custom");
  await expect(splitter).toHaveAttribute("aria-valuenow", "332");
  await page.getByTestId("workspace-dock-reset-recommended").click();
  await expect(layout).toHaveValue("standard");
  await expect(splitter).toHaveAttribute("aria-valuenow", "320");
});
