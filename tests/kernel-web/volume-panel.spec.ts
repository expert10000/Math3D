import { test, expect } from "@playwright/test";
test("MK-I122–125 compare slab volumes, select a slice and discard stale values", async ({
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
  await lab.getByText("Arbitrary plane sections", { exact: true }).click();
  const p = lab.getByRole("region", { name: "Plane study" });
  await p.getByLabel("Surface recipe").selectOption("Sphere[3]");
  await p.getByText("Volume from parallel sections", { exact: true }).click();
  await p.getByLabel("Slab count").selectOption("16");
  await p.getByRole("button", { name: "Estimate volume" }).click();
  const report = p.getByRole("region", { name: "Volume comparison" });
  await expect(report).toContainText("113.0973");
  await expect(report).toContainText("Coarse (8 slabs)");
  await report
    .getByRole("button", { name: "Inspect slab 1", exact: true })
    .click();
  await expect(p.getByLabel("Plane distance")).toHaveValue("-2.8125");
  await p.getByLabel("Grid", { exact: true }).selectOption("64");
  await expect(report).toHaveCount(0);
  await p.getByLabel("Surface recipe").selectOption("Cylinder[2]");
  await expect(
    p.getByText("Volume from parallel sections", { exact: true }),
  ).toHaveCount(0);
});
