import { test, expect, type Page } from "@playwright/test";
async function sections(page: Page, restored = false) {
  await page.goto("/");
  if (!restored) await page.getByTestId("workspace-nav-graphs").click();
  const graph = page.getByTestId("graphs-workspace");
  await graph.getByLabel("Graph toolstrip").selectOption("Panel");
  await graph.getByRole("button", { name: "Study · Sections" }).click();
  return page.getByRole("dialog", { name: "Linked sections" });
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"),
  );
});
test("GUX-25–29 link a plane, probe and safely refresh the Graph circle", async ({
  page,
}) => {
  const d = await sections(page),
    link = d.getByTestId("cut-link");
  await expect(d.getByTestId("cut-result")).toContainText("two circles");
  await d.getByText("Add to Graph").click();
  await expect(link).toContainText("current");
  await d.getByText("Select probe in Graph").click();
  await expect(d).toContainText("Probe selected in Graph");
  await d.getByLabel("Section h", { exact: true }).fill("1.2");
  await expect(d.getByTestId("cut-result")).toContainText("empty");
  await expect(link).toContainText("stale");
  await d.getByText("Recompute linked object").click();
  await expect(d).toContainText("Plane misses");
  await d.getByLabel("Section h", { exact: true }).fill("1");
  await d.getByText("Recompute linked object").click();
  await expect(link).toContainText("current");
  await expect(d.getByText("Open 3D Curve")).toBeVisible();
  await d.getByText("Detach", { exact: true }).click();
  await expect(link).toContainText("unlinked");
});
test("GUX-30 save and cold-reopen a section in portrait with undo and redo", async ({
  page,
}) => {
  let d = await sections(page);
  await page.setViewportSize({ width: 412, height: 846 });
  await d.getByLabel("Section R", { exact: true }).fill("4");
  await d.getByLabel("Section h", { exact: true }).fill("-1");
  await d.getByText("Save section", { exact: true }).click();
  await expect(d).toContainText("Section saved");
  d = await sections(page, true);
  await expect(d.getByTestId("cut-result")).toContainText("tangent");
  await expect(d.getByLabel("Section R", { exact: true })).toHaveValue("4");
  await d.getByText("Undo parameters").click();
  await expect(d.getByTestId("cut-result")).toContainText("two circles");
  await d.getByText("Redo parameters").click();
  await expect(d.getByTestId("cut-result")).toContainText("tangent");
  expect(
    await d.evaluate((node) => node.scrollWidth - node.clientWidth),
  ).toBeLessThan(3);
  await d.getByText("Height fields", { exact: true }).click();
  await d.getByLabel("Second height").fill("1+x");
  await d.getByText("Add to Graph").click();
  await expect(d.getByTestId("cut-link")).toContainText("current");
  await expect(d.getByLabel("Regular component")).toBeVisible();
  await d.getByText("Curve family and envelope").click();
  await d.getByText("Use envelope", { exact: true }).click();
  await expect(d.getByLabel("First height")).toHaveValue("y-x^2");
});
