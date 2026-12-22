import { test, expect, type Page } from "@playwright/test";
async function open(page: Page) {
  await page.addInitScript(() =>
    localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"),
  );
  await page.goto("/");
  await page.getByTestId("workspace-nav-graphs").click();
  return dialog(page);
}
async function dialog(page: Page) {
  const g = page.getByTestId("graphs-workspace");
  await g.getByLabel("Graph toolstrip").selectOption("Panel");
  await g.getByRole("button", { name: "Study · Sections" }).click();
  return page.getByRole("dialog", { name: "Linked sections" });
}
test("GUX-31–34 inspect two cuts, cancel a preview and regenerate together", async ({
  page,
}) => {
  const d = await open(page);
  const add = d.getByText("Add to Graph", { exact: true });
  await add.click();
  await d.getByLabel("Section h", { exact: true }).fill("0");
  await add.click();
  await expect(d).toContainText("Study dependencies · 2");
  await d.getByLabel("Section R", { exact: true }).fill("4");
  await d.getByText("Preview regeneration").click();
  await expect(d).toContainText("2 changes · 0 conflicts");
  await d.getByText("Cancel preview").click();
  await expect(d.getByTestId("cut-link")).toContainText("stale");
  await d.getByText("Preview regeneration").click();
  await d.getByText("Apply regeneration").click();
  await expect(d.getByTestId("cut-link")).toContainText("current");
  await d.getByText("Undo regeneration").click();
  await expect(d.getByTestId("cut-link")).toContainText("stale");
  await d.getByLabel("Section layout").selectOption("XY");
  await expect(d.getByLabel("Torus plane")).toBeHidden();
  await d.getByText("Enter exact parameters").click();
  await d.getByLabel("Exact h").fill("0.625");
  await d.getByText("Apply parameters").click();
  await expect(d.getByTestId("cut-result")).toContainText("0.625");
});
test("GUX-35–36 transfer a linked project into a fresh browser with no prior section data", async ({
  page,
  browser,
}) => {
  const d = await open(page);
  await d.getByText("Add to Graph", { exact: true }).click();
  await d.getByText("Portable study and report").click();
  const download = page.waitForEvent("download");
  await d.getByText("Export study", { exact: true }).click();
  const path = await (await download).path();
  const other = await browser.newPage({ baseURL: new URL(page.url()).origin });
  try {
    const copy = await open(other);
    await copy.getByText("Portable study and report").click();
    await copy.getByLabel("Review study file").setInputFiles(path);
    await expect(copy.getByLabel("Imported study preview")).toContainText(
      "2 documents · 1 relations",
    );
    await copy.getByText("Import into Projects").click();
    await expect(copy).toContainText("Imported into Projects Gallery");
    await other.reload();
    await other.getByTestId("projects-toggle").click();
    const panel = other.getByTestId("project-explorer-panel");
    await panel.getByRole("button", { name: /Open Linked sections/ }).click();
    await expect(panel).toHaveAttribute("aria-label", "Open project");
    await other.getByTestId("workspace-nav-graphs").click();
    const restored = await dialog(other);
    await expect(restored.getByTestId("cut-link")).toContainText("current");
    await expect(restored.getByTestId("cut-result")).toContainText("3.8");
  } finally {
    await other.close();
  }
});
test("GUX-36 restrict the family envelope and retain one undo step per drag", async ({
  page,
}) => {
  const d = await open(page);
  const slider = d.getByLabel("Section h", { exact: true });
  await slider.scrollIntoViewIfNeeded();
  const box = (await slider.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height / 2, {
    steps: 8,
  });
  await page.mouse.up();
  await d.getByText("Undo parameters").click();
  await expect(slider).toHaveValue("0.6");
  await d.getByText("Curve family and envelope").click();
  await d.getByText("Use envelope").click();
  await expect(d).toContainText("−2 ≤ x ≤ 2".replace("−", "-"));
  await d.getByText("Add to Graph", { exact: true }).click();
  await expect(d.getByTestId("cut-link")).toContainText("current");
  await expect(d.getByLabel("Height residuals")).toBeVisible();
});
