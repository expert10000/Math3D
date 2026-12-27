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
