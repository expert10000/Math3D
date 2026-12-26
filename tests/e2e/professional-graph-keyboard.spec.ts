import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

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
