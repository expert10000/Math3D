import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow } from "./helpers/surfaceAppHarness";

test("linked Graph samples retain keyboard focus across consecutive exact rows", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByRole("button", { name: "Curves", exact: true }).first().click();
    await page.getByTestId("open-module-study").click();
    const study = page.getByTestId("module-study");
    await study.getByLabel("Curve source").selectOption("helix3d");
    await study.getByRole("button", { name: /Plot .* in Graph/ }).click();

    const source = page.getByTestId("study-profile-return");
    const sample = source.getByLabel("Linked study sample");
    await sample.press("Home");
    await page.keyboard.press("ArrowRight");
    await expect(sample).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(sample).toHaveValue("2");
    await expect(source.getByRole("status")).toContainText("Sample 3 /");
  } finally {
    await closeSurfaceApp(ctx);
  }
});

test("linked readings and controls fit at 200 percent zoom in both themes", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await page.emulateMedia({ colorScheme: "light" });
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx, 1280, 850);
    await page.getByRole("button", { name: "Curves", exact: true }).first().click();
    await page.getByTestId("open-module-study").click();
    const study = page.getByTestId("module-study");
    await study.getByLabel("Curve source").selectOption("helix3d");
    await study.getByRole("button", { name: /Plot .* in Graph/ }).click();
    const link = page.getByTestId("study-profile-return");
    const sample = link.getByLabel("Linked study sample");
    const open = link.getByRole("button", { name: "Show in Curves" });
    await ctx.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.setZoomFactor(2));
    await expect.poll(() => page.evaluate(() => innerWidth)).toBeLessThanOrEqual(640);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
      await expect.poll(() => link.evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
      await expect(open).toBeInViewport();
      await sample.press("Home");
      await expect(sample).toBeFocused();
    }
  } finally {
    await closeSurfaceApp(ctx);
  }
});
