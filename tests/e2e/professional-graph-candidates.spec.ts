import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

test("the guided Graph study distinguishes endpoint and possibly even zeros from a pole", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-graphs").click();
    await page.getByTestId("open-module-study").click();
    const study = page.getByTestId("module-study");
    await study.getByLabel("Function model").selectOption("custom");
    await study.getByTestId("study-next").click();
    const expression = study.getByLabel("Expression in x");
    await expression.fill("x-2");
    const endpoint = study.getByRole("button", { name: "Endpoint zero" });
    await expect(endpoint).toBeVisible();
    await endpoint.click();
    await expect(study.getByRole("slider", { name: "Probe x" })).toHaveValue("2");

    await expression.fill("x^2");
    const even = study.getByRole("button", { name: /possibly even/ });
    await expect(even).toHaveCount(1);
    const row = study.getByRole("row").filter({ has: page.getByRole("button", { name: /possibly even/ }) });
    await expect(row.getByRole("cell").last()).toHaveText("sample");

    await expression.fill("1/x");
    await expect(study.getByText(/^Critical scan · Unresolved x-intervals/)).toBeVisible();
    await expect(study.getByRole("button", { name: /zero/i })).toHaveCount(0);
    await expect(study.getByRole("alert")).toContainText("Integral unresolved");
  } finally {
    await closeSurfaceApp(ctx);
  }
});
