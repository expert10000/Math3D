import { test, expect, type Page } from "@playwright/test";
async function openStudy(page: Page) {
  await page.addInitScript(() =>
    localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"),
  );
  await page.goto("/");
  await page.getByTestId("workspace-nav-graphs").click();
  const g = page.getByTestId("graphs-workspace");
  await g.getByLabel("Graph toolstrip").selectOption("Panel");
  await g.getByRole("button", { name: "Study · Sections" }).click();
  const dialog = page.getByRole("dialog", { name: "Linked sections" });
  await dialog.getByText("Arbitrary plane sections", { exact: true }).click();
  return dialog.getByRole("region", { name: "Plane study" });
}
test("GUX-43–48 drag a plane, compare paths, export and replay a project offline", async ({
  page,
  browser,
}) => {
  const p = await openStudy(page);
  await p.getByText("Vertical cut", { exact: true }).click();
  await p.getByRole("button", { name: "Path 2", exact: true }).click();
  await p.getByLabel("Linked sample").fill("50");
  await expect(p.getByTestId("world-probe")).toBeVisible();
  await expect(p.getByTestId("plane-probe")).toBeVisible();
  await p.getByText("Pin plane", { exact: true }).click();
  const spatial = p.getByLabel("Surface and cutting plane");
  await spatial.scrollIntoViewIfNeeded();
  const bounds = (await spatial.boundingBox())!;
  await page.mouse.move(bounds.x + 5, bounds.y + bounds.height * 0.4);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 5, bounds.y + bounds.height * 0.35, {
    steps: 4,
  });
  await page.mouse.up();
  await expect(p.getByLabel("Plane distance")).not.toHaveValue("0");
  await p.getByLabel("Plane distance").fill("0.5");
  await expect(p.getByTestId("pinned-plane-path")).toHaveCount(2);
  await expect(p).toContainText("area change");
  await p.getByText("Section sweep", { exact: true }).click();
  await p.getByText("Scan offsets", { exact: true }).click();
  await expect(p.getByLabel("Section sweep samples")).toContainText("changed");
  const download = page.waitForEvent("download");
  await p.getByText("Export Surface and Curves", { exact: true }).click();
  const path = await (await download).path();
  await p.getByText("Plot selected path in Graph").click();
  await expect(p).toContainText("Projected path added");
  const next = await browser.newPage({
    baseURL: new URL(page.url()).origin,
    viewport: { width: 412, height: 846 },
  });
  try {
    const q = await openStudy(next);
    await next.context().setOffline(true);
    const input = q.getByLabel("Reopen plane project");
    await input.setInputFiles({
      name: "bad.json",
      mimeType: "application/json",
      buffer: Buffer.from("{}"),
    });
    await expect(q.getByLabel("Plane distance")).toHaveValue("0");
    await input.setInputFiles(path);
    await expect(q).toContainText("Replayed the saved Surface");
    await expect(q.getByLabel("Plane distance")).toHaveValue("0.5");
    await q.getByRole("button", { name: /Recall 1/ }).click();
    await expect(
      q.getByRole("button", { name: "Path 2", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(q.getByLabel("Plane distance")).toHaveValue("0");
  } finally {
    await next.close();
  }
});
