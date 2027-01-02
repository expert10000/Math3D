import { expect, test } from "@playwright/test";
import { inspectLiveComparison } from "./helpers/liveComparison";
import { launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow, closeSurfaceApp } from "./helpers/surfaceAppHarness";
test("desktop compares native meshes and returns the selected child",async({},info)=>{
  const app=await launchSurfaceApp();
  try { await resetSurfaceAppState(app.page); await inspectLiveComparison(app.page,info); }
  finally {await closeSurfaceApp(app);}
});

test("HC-156 reports the active WebGL backend from the native viewer", async ({}, info) => {
  const app = await launchSurfaceApp();
  try {
    const { page } = app;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1440, 900);
    await page.getByTestId("workspace-nav-surfaces").click();
    const canvas = page.getByTestId("surface-viewer-canvas-host").locator("canvas").first();
    await expect(canvas).toBeVisible();
    const actual = await canvas.evaluate(node => {
      const gl = (node as HTMLCanvasElement).getContext("webgl2");
      const adapter = gl?.getExtension("WEBGL_debug_renderer_info");
      return String(gl?.getParameter(adapter ? adapter.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "");
    });
    expect(actual).toBeTruthy();
    const workspace = page.getByTestId("workspace-tools-toggle");
    if (await workspace.getAttribute("aria-expanded") !== "true") await workspace.click();
    await page.locator(".workspace-view-menu").getByRole("button", { name: "View", exact: true }).click();
    await page.getByText("Rendering diagnostics", { exact: true }).click();
    await page.getByRole("button", { name: "Inspect active viewers" }).click();
    const diagnostics = page.getByRole("region", { name: "Active graphics backends" });
    await expect(diagnostics).toContainText(actual);
    await expect(diagnostics).toContainText("Electron WebGL");
    const screenshot = info.outputPath("electron-rendering-diagnostics.png");
    await page.screenshot({ path: screenshot });
    await info.attach("Electron rendering diagnostics", { path: screenshot, contentType: "image/png" });
    await info.attach("Active WebGL adapter", { body: await diagnostics.innerText(), contentType: "text/plain" });
  } finally { await closeSurfaceApp(app); }
});
