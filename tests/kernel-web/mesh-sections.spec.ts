import { test, expect } from "@playwright/test";
test("MK-I114–117 inspect a mesh contour and export the measured height", async ({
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
  const panel = lab.getByRole("region", { name: "Section laboratory" });

  await panel.getByText("Triangle mesh sections").click();
  await panel.getByText("Measure contours").click();
  const measured = panel.getByLabel("Mesh slice measurements");
  await expect(measured).toContainText("2 matched contours");
  await measured.getByText("32²").click();
  await expect(measured.getByLabel("Segments per axis")).toHaveValue("32");
  await panel.getByLabel("Section h", { exact: true }).fill("1.2");
  await expect(measured).toContainText("Historical");
  const href = await measured
    .getByText("Export measured run")
    .getAttribute("href");
  expect(JSON.parse(decodeURIComponent(href!.split(",")[1]))).toMatchObject({
    selected: 32,
    command: "M3DMeshSection[3,1,0.6]",
  });
  await panel.getByText("Measure contours").click();
  await expect(measured).toContainText("No sampled contour");
});
