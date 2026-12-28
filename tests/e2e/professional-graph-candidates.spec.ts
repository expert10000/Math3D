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

test("the full Graph Function Inspector measures a classified branch and restores the interval", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByTestId("workspace-nav-graphs").click();
    await page.getByTestId("open-module-study").click();
    const study = page.getByTestId("module-study");
    await study.getByLabel("Function model").selectOption("custom");
    await study.getByLabel("Expression in x").fill("x^2");
    await expect(study.getByRole("heading", { name: "f(x) = x^2", exact: true })).toBeVisible();
    await study.getByRole("button", { name: "Add to Graph", exact: true }).click();
    const inspector = page.getByRole("region", { name: "Function Inspector", exact: true });
    await inspector.getByRole("button", { name: "Interval", exact: true }).click();
    const interval = inspector.locator("form.graph2d-function-inspector-position");
    await interval.getByLabel("From x").fill("-2");
    await interval.getByLabel("To x").fill("2");
    await inspector.getByRole("button", { name: "Analyze interval" }).click();
    const measure = inspector.getByRole("button", { name: "Measure area from 0 to 2", exact: true });
    await measure.click();
    await expect(inspector.getByText("Region against y = 0 · x ∈ [0, 2]")).toBeVisible();
    await expect(inspector.getByRole("row", { name: /Geometric area/ })).toContainText("2.666667");
    await inspector.getByRole("button", { name: "Undo interval" }).click();
    await expect(measure).toBeVisible();
    await expect(interval.getByLabel("From x")).toHaveValue("-2");
  } finally { await closeSurfaceApp(ctx); }
});
