import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

test("CAS matrix explorer certifies a p-adic rank when sufficient digits are supplied", async () => {
  const ctx = await launchSurfaceApp({ MATH3D_SAGE_SERVICE_URL: "http://127.0.0.1:1" });
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-cas").click();
    const explorer = page.getByTestId("cas-matrix-explorer");
    await explorer.getByText("p-adic Matrix Explorer", { exact: true }).click();
    await explorer.getByLabel("Row 2, column 2").fill("126");
    await explorer.getByLabel("Entry type").selectOption("finite");
    const results = explorer.getByTestId("cas-matrix-residue-analysis").locator("dd");
    await expect(results).toHaveText(["2 × 2", "1 to 2 (bounds)", "O(5^3)", "≥ 3", "1", "0, ≥ 3"]);
    await expect(explorer.getByRole("button", { name: /open Smith and Hermite forms/i })).toHaveCount(0);

    await explorer.getByLabel("Precision N").selectOption("4");
    await expect(results).toHaveText(["2 × 2", "2 (certified)", "125 + O(5^4)", "3", "1", "0, 3"]);
    await expect(explorer.getByLabel("Row 2, column 2")).toHaveValue("126");

    await explorer.getByLabel("Entry type").selectOption("exact");
    await expect(explorer.getByTestId("cas-matrix-analysis").locator("dd")).toHaveText(["2 × 2", "2", "125", "3", "1"]);

    await explorer.getByLabel("Row 1, column 1").fill("5");
    await explorer.getByLabel("Row 1, column 2").fill("0");
    await explorer.getByLabel("Row 2, column 1").fill("0");
    await explorer.getByLabel("Row 2, column 2").fill("5");
    await explorer.getByLabel("Entry type").selectOption("finite");
    await explorer.getByLabel("Precision N").selectOption("2");
    await expect(results).toHaveText(["2 × 2", "2 (certified)", "O(5^2)", "2", "0", "1, 1"]);
  } finally { await closeSurfaceApp(ctx); }
});
