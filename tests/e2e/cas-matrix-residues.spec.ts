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

    await explorer.getByRole("checkbox", { name: "Solve Ax = b" }).check();
    const firstRight = explorer.getByLabel("Right-hand side, row 1");
    const secondRight = explorer.getByLabel("Right-hand side, row 2");
    const solve = explorer.getByTestId("cas-matrix-residue-solution");
    const family = solve.getByRole("region", { name: "Complete solution family" });
    await firstRight.fill("10");
    await secondRight.fill("15");
    await expect(solve).toContainText("x ≡ (2, 3) (mod 5)");
    await expect(solve).toContainText("1 certified digit per coordinate");
    await expect(family).toContainText("25 solutions modulo 25");
    await firstRight.fill("1");
    await expect(solve).toContainText("No integral solution");
    await expect(solve).toContainText("valuation 0");
    await expect(family).toHaveCount(0);

    await explorer.getByLabel("Row 1, column 2").fill("5");
    await explorer.getByLabel("Row 2, column 2").fill("25");
    await firstRight.fill("10");
    await secondRight.fill("0");
    await expect(solve).toContainText("Rank unresolved at this precision");
    await expect(solve).toContainText("1 of 2 pivots are certified");
    await expect(family).toContainText("Particular solution (2, 0)");
    await expect(family).toContainText("125 solutions modulo 25");
    const generators = family.getByRole("table", { name: "Solution generators" });
    await expect(generators.getByRole("row", { name: /^t1 / }).getByRole("cell")).toHaveText(["(5, 0)", "0 ≤ t1 < 5"]);
    await expect(generators.getByRole("row", { name: /^t2 / }).getByRole("cell")).toHaveText(["(24, 1)", "0 ≤ t2 < 25"]);
  } finally { await closeSurfaceApp(ctx); }
});
