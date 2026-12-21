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
test("MK-I126–129 inspect an adaptive torus profile and jump across a change", async ({
  page,
}) => {
  const p = await openStudy(page);
  await p.getByText("Vertical cut", { exact: true }).click();
  await p.getByText("Volume from parallel sections", { exact: true }).click();
  await p.getByLabel("Slab count").selectOption("16");
  await p.getByLabel("Adaptive refinement").check();
  await p.getByLabel("Evaluation budget").selectOption("48");
  await p.getByRole("button", { name: "Estimate volume" }).click();
  const r = p.getByRole("region", { name: "Volume comparison" });
  await expect(r).toContainText("48 of 48 evaluations");
  await expect(r).toContainText("Seed (16 slabs)");
  const details = r.getByRole("region", { name: "Refinement details" });
  await details.getByText(/Remaining intervals \(/).click();
  const row = details
    .getByRole("listitem")
    .filter({ hasText: "Topology change" })
    .first();
  const buttons = row.getByRole("button");
  await buttons.first().click();
  const before = await p.getByLabel("Plane distance").inputValue();
  await buttons.last().click();
  await expect(p.getByLabel("Plane distance")).not.toHaveValue(before);
  await p.getByLabel("Normal y").fill("0.5");
  await expect(r).toHaveCount(0);
});
