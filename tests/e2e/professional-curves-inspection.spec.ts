import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

test("the guided Curves viewer shows the native osculating radius and masks it at a cusp", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByRole("button", { name: "Curves", exact: true }).first().click();
    await page.getByTestId("open-module-study").click();
    const study = page.getByTestId("module-study");
    const source = study.getByLabel("Curve source");
    await source.selectOption("circle2d");
    await study.getByRole("navigation", { name: "Curves study steps" })
      .getByRole("button", { name: /Frames & contacts/ }).click();
    await study.getByLabel("Osculating circle").check();
    await expect(study.getByText(/^Osculating radius/).locator("..").locator("dd")).toHaveText("1");
    await expect(study.getByTestId("curve-viewer-canvas")).toBeVisible();

    await source.selectOption("semicubicalCusp");
    await study.getByRole("slider", { name: "Curve station", exact: true }).press("Home");
    await expect(study.getByText(/^Osculating radius/)).toBeVisible();
    const canvas = study.getByTestId("curve-viewer-canvas").locator("canvas");
    await canvas.evaluate(element => { element.setAttribute("data-cusp-probe", "initial"); });
    await study.getByRole("button", { name: "Next singular station" }).click();
    await expect(study.getByRole("status")).toContainText("No finite osculating circle at this station.");
    await expect(study.getByText(/^Osculating radius/)).toHaveCount(0);
    expect(await canvas.getAttribute("data-cusp-probe")).toBe("initial");
    await study.getByRole("slider", { name: "Curve station", exact: true }).press("End");
    await study.getByTestId("study-full-workspace").click();
    await expect(page.getByRole("slider", { name: "Curve probe position", exact: true })).toHaveValue("1");
  } finally {
    await closeSurfaceApp(ctx);
  }
});
