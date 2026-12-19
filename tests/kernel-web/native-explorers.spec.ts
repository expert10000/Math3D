import {expect, test, type Page} from "@playwright/test";

async function openLab(page: Page) {
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/");
  await page.getByTestId("kernel-workspace-toggle").click();
  await page.getByTestId("kernel-open-lab").click();
  return page.getByRole("region", {name: "Kernel Lab", exact: true});
}

test("Native explorers invalidate edited results and retain the original session records", async ({page}) => {
  const lab = await openLab(page);
  await lab.getByText("Matrix and SVD Explorer", {exact: true}).click();
  await lab.getByLabel("Matrix · one row per line").fill("1 0\n0 0.00000001");
  const threshold = lab.getByLabel("Relative rank threshold");
  await threshold.fill("0.0000001");
  await lab.getByRole("button", {name: "Decompose matrix"}).click();
  const loss = lab.getByText(/Some exact directions fell below/);
  await expect(loss).toBeVisible();
  await threshold.fill("0.0000000001");
  await expect(loss).toHaveCount(0);

  await lab.getByText("ODE solver · Trajectories and events", {exact: true}).click();
  await lab.getByRole("button", {name: "Integrate trajectory"}).click();
  await expect(lab.getByText(/Terminal event at t = 0\.693/)).toBeVisible();
  await lab.getByText("Optimization Explorer · Box constraints", {exact: true}).click();
  await lab.getByRole("button", {name: "Minimize objective"}).click();
  await expect(lab.getByText("x upper", {exact: true})).toBeVisible();

  await lab.locator("summary").filter({hasText: /^Computation history/}).click();
  await lab.getByLabel("Filter history").fill("Matrix SVD");
  const record = lab.locator("summary").filter({hasText: /^Matrix SVD · Native/});
  await expect(record).toBeVisible();
  await lab.getByRole("button", {name: "Clear session only"}).click();
  await expect(record).toHaveCount(0);
});

test("rotation preserves the world probe and a plane above the vertex clears it", async ({page}) => {
  const lab = await openLab(page);
  await lab.getByText("Geometry studies · Torus and moving section", {exact: true}).click();
  await lab.getByLabel("Section sample").press("ArrowRight");
  const probe = lab.locator("p").filter({hasText: /^Probe 1 · XYZ/});
  await expect(probe).toBeVisible();
  const world = await probe.innerText();
  await lab.getByLabel("Rotate world view").press("End");
  await expect(probe).toHaveText(world);
  await lab.getByRole("slider", {name: /^Plane z =/}).press("End");
  await expect(lab.getByText(/empty · No intersection/)).toBeVisible();
  await expect(lab.getByLabel("Section sample")).toHaveCount(0);
  await expect(probe).toHaveCount(0);
});
