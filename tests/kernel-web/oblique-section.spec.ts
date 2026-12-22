import { test, expect } from "@playwright/test";
test("MK-I118–121 rotate the view, select a disconnected contour and inspect a sphere", async ({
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
  await p.getByText("Vertical cut", { exact: true }).click();
  await expect(p).toContainText("2 contours");
  await p.getByRole("button", { name: "Path 2" }).click();
  await expect(p).toContainText("Path 2 · first point");
  await p.getByLabel("View angle").fill("80");
  await p.getByLabel("Surface recipe").selectOption("Sphere[3]");
  await p.getByLabel("Plane distance").fill("2");
  await expect(p.getByLabel("Analytic comparison")).toContainText("15.70796");
  await p.getByLabel("Normal x").fill("0");
  await expect(p).toContainText("nonzero normal");
  await expect(p.getByLabel("Contour measurements")).toHaveCount(0);
});
