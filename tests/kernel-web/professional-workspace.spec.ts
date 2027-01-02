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

  const viewMenu = page.locator(".workspace-view-menu");
  await viewMenu.getByRole("button", { name: "View", exact: true }).click();
  await viewMenu.getByText("Portable workspace layout", { exact: true }).click();
  const downloadRequest = page.waitForEvent("download");
  await viewMenu.getByRole("button", { name: "Export layout" }).click();
  const download = await downloadRequest;
  expect(download.suggestedFilename()).toBe("math3d-graphs-layout.json");
  const file = await download.path();
  expect(file).toBeTruthy();
  await layout.selectOption("visualization");
  if (!await viewMenu.locator(".workspace-view-menu-popover").isVisible())
    await viewMenu.getByRole("button", { name: "View", exact: true }).click();
  if (!await viewMenu.getByLabel("Import layout").isVisible())
    await viewMenu.getByText("Portable workspace layout", { exact: true }).click();
  await viewMenu.getByLabel("Import layout").setInputFiles(file!);
  await expect(viewMenu.getByRole("status")).toHaveText("Workspace layout restored.");
  await expect(layout).toHaveValue("standard");
  await expect(splitter).toHaveAttribute("aria-valuenow", "320");
});

test("HC-159 opens real scientific viewers at desktop, compact and mobile sizes", async ({ page }, info) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/");
  await page.getByTestId("workspace-nav-graphs").click();
  const graph = page.getByTestId("graphs-workspace");
  const viewer = graph.getByTestId("main-viewer");
  await expect(viewer).toBeVisible();
  const start = graph.getByRole("button", { name: /Cubic turning points/ });
  const tools = graph.locator(".graph2d-toolbar");
  await expect.poll(async () => {
    const [button, toolbar] = await Promise.all([start.boundingBox(), tools.boundingBox()]);
    return !!button && !!toolbar && button.y >= toolbar.y + toolbar.height;
  }).toBe(true);
  await start.click();
  await expect(viewer.locator("[data-graph2d-path]").first()).toBeVisible();
  for (const [width, height] of [[1920, 1080], [1440, 900], [1366, 768], [1024, 768], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(async () => (await viewer.boundingBox())?.width ?? 0).toBeGreaterThan(200);
    await expect(viewer).toBeInViewport();
    const path = info.outputPath(`graph-${width}x${height}.png`);
    await page.screenshot({ path, animations: "disabled" });
    await info.attach(`Graph ${width} × ${height}`, { path, contentType: "image/png" });
  }
});
