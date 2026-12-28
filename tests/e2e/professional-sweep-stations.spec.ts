import { expect, test, type Page } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, openLastSavedProject, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

async function openStudy(page: Page) {
  await page.getByTestId("open-module-study").click();
  return page.getByTestId("module-study");
}

test("a welded sweep face returns to either original Curve station after cold project reopen", async () => {
  test.setTimeout(120000);
  let ctx = await launchSurfaceApp();
  try {
    let { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByRole("button", { name: "Curves", exact: true }).first().click();
    const curves = await openStudy(page);
    await curves.getByLabel("Curve source").selectOption("circle2d");
    await curves.getByTestId("study-next").click();
    await curves.getByTestId("study-next").click();
    await curves.getByRole("button", { name: "Open snapshot in Mesh" }).click();

    await page.getByTestId("projects-toggle").click();
    const projects = page.getByTestId("project-explorer-panel");
    await projects.getByTestId("project-new").click();
    await projects.getByTestId("project-title").fill("Sweep station recovery");
    await projects.getByTestId("project-save").click();
    await expect(projects.getByTestId("project-message")).toContainText("Saved");
    await ctx.app.close();
    ctx = await launchSurfaceApp({}, ctx.profileDir);
    page = ctx.page;
    await openLastSavedProject(page);
    await page.getByRole("button", { name: "Mesh", exact: true }).first().click();

    await page.getByTestId("project-mesh-guided-study").click();
    const mesh = page.getByTestId("module-study");
    const face = mesh.getByRole("spinbutton", { name: "Source face value" });
    await face.fill("2280");
    await face.press("Enter");
    const stations = mesh.getByRole("group", { name: "Source Curve stations" });
    const branches = stations.getByRole("button");
    await expect(branches).toHaveCount(2);
    await expect(branches.first()).toHaveText("Show Curve at t = 0");
    expect(Number((await branches.nth(1).textContent())!.split("=")[1])).toBeCloseTo(95 * 2 * Math.PI / 96, 8);
    await branches.nth(1).click();
    await expect(page.getByTestId("curve-viewer-canvas")).toBeVisible();
    const source = await openStudy(page);
    await expect(source.getByRole("heading", { name: /Circle/ })).toBeVisible();
    await expect(source.getByRole("slider", { name: "Curve station", exact: true })).toHaveValue("95");
  } finally {
    await closeSurfaceApp(ctx);
  }
});

test("a helical tube returns from an exact Graph quality bin to its original Curve stations", async () => {
  test.setTimeout(120000);
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByRole("button", { name: "Curves", exact: true }).first().click();
    const study = await openStudy(page);
    const measure = (label: string) => study.getByText(label, { exact: true }).locator("..").locator("dd");
    await study.getByLabel("Curve source").selectOption("helix3d");
    await expect.poll(async () => Number(await measure("Curvature κ").innerText())).toBeCloseTo(1 / 1.04, 5);
    await study.getByRole("navigation", { name: "Curves study steps" }).getByRole("button", { name: /Sweep/ }).click();
    await expect(measure("Triangles")).toHaveText("2328");
    await study.getByRole("button", { name: "Open snapshot in Mesh" }).click();
    await openStudy(page);
    await expect(measure("Euler χ")).toHaveText("2");
    await expect(measure("Boundary edges")).toHaveText("0");
    const face = study.getByRole("spinbutton", { name: "Source face value" });
    await face.fill("1176");
    await face.press("Enter");
    const stations = study.getByRole("group", { name: "Source Curve stations" }).getByRole("button");
    await expect(stations).toHaveCount(2);
    const parameters = await stations.allTextContents();
    for (const [index, label] of parameters.entries()) {
      expect(Number(label.split("=")[1])).toBeCloseTo((49 + index) * 10 * Math.PI / 96, 7);
    }
    await study.getByRole("button", { name: "Plot distribution in Graph" }).click();
    const link = page.getByTestId("study-profile-return");
    await expect(link.getByRole("status")).toContainText("Face 1176");
    await link.getByRole("button", { name: "Open profile in Kernel Lab" }).click();
    const notebook = page.getByRole("region", { name: "Linked Graph profile" });
    await expect(notebook).toContainText("Mesh analysis");
    await expect(notebook).toContainText("· exact ·");
    await expect(notebook.getByRole("cell", { name: "12", exact: true })).toBeVisible();
    await notebook.getByRole("button", { name: "Return to Graph" }).click();
    await expect(link.getByRole("status")).toContainText("Face 1176");
    await link.getByRole("button", { name: "Show in Mesh analysis" }).click();
    await expect(face).toHaveValue("1176");
    await expect(stations).toHaveText(parameters);
    await stations.last().click();
    await expect(page.getByTestId("curve-viewer-canvas")).toBeVisible();
    await openStudy(page);
    await expect(study.getByRole("slider", { name: "Curve station", exact: true })).toHaveValue("50");
  } finally {
    await closeSurfaceApp(ctx);
  }
});
