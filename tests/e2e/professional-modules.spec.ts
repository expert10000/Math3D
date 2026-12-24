import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow } from "./helpers/surfaceAppHarness";

test("Curve gallery leaves space for the live canvas and Graph probe controls fit the inspector", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx, 1390, 850);
    await page.getByRole("button", { name: "Curves", exact: true }).first().click();
    const toggle = page.getByRole("button", { name: "Equations", exact: true });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect.poll(() => page.getByTestId("curve-viewer-canvas").evaluate(e => e.clientWidth)).toBeGreaterThan(350);
    await expect(page.getByTestId("curve-viewer-canvas")).toBeInViewport({ ratio: 0.8 });
    await toggle.click();
    await expect(page.locator("#curve-stage-definition")).toBeVisible();
    await toggle.click();
    await expect(page.locator("#curve-stage-definition")).toBeHidden();
    await page.getByTestId("workspace-nav-graphs").click();
    const probes = page.getByTestId("graph2d-probes").filter({ visible: true }).first();
    await expect(probes).toBeVisible();
    expect(await probes.evaluate(e => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  } finally { await closeSurfaceApp(ctx); }
});
