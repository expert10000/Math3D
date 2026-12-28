import { expect, test, type Page } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, openLastSavedProject, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

type CapturedWindow = Window & { deliverOldMeshProgress?: () => void; deliverOldMeshStudy?: () => void };

async function openMeshPreset(page: Page, preset: string) {
  await page.getByRole("button", { name: "Mesh", exact: true }).first().click();
  await page.getByRole("button", { name: "Mesh presets", exact: true }).first().click();
  await page.getByTestId(`mesh-preset-card-${preset}`).click();
}

test("a superseded Mesh worker cannot publish into another stage", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await openMeshPreset(page, "mesh_icosphere");

    await page.evaluate(() => {
      const postMessage = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function (message, options) {
        if (message?.stage === "quality" && message.source?.positions instanceof Float32Array) {
          Worker.prototype.postMessage = postMessage;
          const receive = this.onmessage;
          this.onmessage = event => {
            const captured = window as CapturedWindow;
            if (event.data.progress) {
              captured.deliverOldMeshProgress = () => receive?.call(this, event);
              receive?.call(this, event);
            } else {
              captured.deliverOldMeshStudy = () => receive?.call(this, event);
            }
          };
        }
        postMessage.call(this, message, options ?? {});
      };
    });

    await page.getByTestId("open-module-study").click();
    const study = page.getByTestId("module-study");
    const exportReport = study.getByRole("button", { name: "Export report" });
    await page.waitForFunction(() => !!(window as CapturedWindow).deliverOldMeshStudy);
    await expect(study.getByRole("status")).toHaveText("Estimating curvature");
    await expect(exportReport).toHaveCount(0);
    await study.getByRole("button", { name: "Cancel calculation" }).click();
    await page.evaluate(() => {
      (window as CapturedWindow).deliverOldMeshProgress?.();
      (window as CapturedWindow).deliverOldMeshStudy?.();
    });
    await expect(study.getByRole("button", { name: "Recalculate" })).toBeVisible();
    await expect(exportReport).toHaveCount(0);
    await study.getByRole("button", { name: "Recalculate" }).click();
    await expect(exportReport).toBeEnabled();
    await study.getByTestId("study-next").click();
    const saveCopy = study.getByRole("button", { name: "Save copy in Geometry" });
    await expect(saveCopy).toBeEnabled();
    await expect(exportReport).toBeEnabled();

    await page.evaluate(() => (window as CapturedWindow).deliverOldMeshStudy?.());
    await expect(saveCopy).toBeEnabled();
    await expect(exportReport).toBeEnabled();
    await expect(study.getByRole("columnheader", { name: "Preview" })).toBeVisible();
  } finally {
    await closeSurfaceApp(ctx);
  }
});

test("a Graph profile rejects an unrelated Mesh and recovers its saved face after a cold launch", async () => {
  test.setTimeout(120000);
  let ctx = await launchSurfaceApp();
  try {
    let { page } = ctx;
    await resetSurfaceAppState(page);
    await openMeshPreset(page, "mesh_icosphere");
    await page.getByTestId("open-module-study").click();
    const study = page.getByTestId("module-study");
    await study.getByRole("button", { name: "Plot distribution in Graph" }).click();
    const source = page.getByTestId("study-profile-return");
    const open = source.getByRole("button", { name: "Show in Mesh analysis" });
    await expect(open).toBeEnabled();
    const reading = await source.getByRole("status").innerText();
    const face = reading.match(/Face (\d+)/)?.[1];
    expect(face).toBeDefined();

    await page.getByTestId("projects-toggle").click();
    const projects = page.getByTestId("project-explorer-panel");
    await projects.getByTestId("project-new").click();
    await projects.getByTestId("project-title").fill("Mesh face recovery");
    await projects.getByTestId("project-save").click();
    await expect(projects.getByTestId("project-message")).toContainText("Saved");

    await openMeshPreset(page, "mesh_torus");
    await page.getByTestId("workspace-nav-graphs").click();
    await expect(source.getByRole("status")).toContainText("Source or series changed");
    await expect(open).toHaveCount(0);

    await ctx.app.close();
    ctx = await launchSurfaceApp({}, ctx.profileDir);
    page = ctx.page;
    await openLastSavedProject(page);
    await page.getByTestId("workspace-nav-graphs").click();
    const reopened = page.getByTestId("study-profile-return");
    await expect(reopened.getByRole("status")).toHaveText(reading);
    await reopened.getByRole("button", { name: "Show in Mesh analysis" }).click();
    await expect(page.getByTestId("module-study").getByRole("slider", { name: "Source face" })).toHaveValue(face!);
  } finally {
    await closeSurfaceApp(ctx);
  }
});
