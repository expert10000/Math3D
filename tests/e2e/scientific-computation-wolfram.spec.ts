import { expect, test } from "@playwright/test";
import { WOLFRAM_TORUS_INPUT, WOLFRAM_TORUS_OPERATION, type WolframTorusResult } from "../../src/shared/wolframTorusContract";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

const value = (inputForm: string, latex = inputForm) => ({ inputForm, latex });
const curvature = Array.from({ length: WOLFRAM_TORUS_INPUT.sampleCount }, (_, ring) => {
  const cosine = Math.cos(2 * Math.PI * ring / WOLFRAM_TORUS_INPUT.sampleCount);
  return { gaussian: cosine / (3 + cosine), mean: (3 + 2 * cosine) / (2 * (3 + cosine)) };
});
const example: WolframTorusResult = {
  schemaVersion: 1, operation: WOLFRAM_TORUS_OPERATION, provider: "wolfram", version: "15.0",
  input: WOLFRAM_TORUS_INPUT,
  formulas: {
    firstForm: value("{{(3 + Cos[v])^2, 0}, {0, 1}}", "\\begin{pmatrix}(3+\\cos v)^2&0\\\\0&1\\end{pmatrix}"),
    secondForm: value("{{(3 + Cos[v]) Cos[v], 0}, {0, 1}}"),
    gaussian: value("Cos[v]/(3 + Cos[v])", "\\frac{\\cos v}{3+\\cos v}"),
    mean: value("(3 + 2 Cos[v])/(2 (3 + Cos[v]))", "\\frac{3+2\\cos v}{2(3+\\cos v)}"),
    area: value("12 Pi^2", "12\\pi^2"),
  },
  checks: { outer: value("1/4", "\\frac{1}{4}"), inner: value("-1/2", "-\\frac{1}{2}"), total: value("0") },
  samples: { gaussian: curvature.map(row => row.gaussian), mean: curvature.map(row => row.mean) },
};

test("Scientific Computation rejects invalid Wolfram output and displays a validated reply in the main workspace (IPC fixture)", async () => {
  const ctx = await launchSurfaceApp();
  try {
    await resetSurfaceAppState(ctx.page);
    await ctx.app.evaluate(({ ipcMain }, fixture) => {
      ipcMain.removeHandler("wolfram:torus-status");
      ipcMain.removeHandler("wolfram:torus-run");
      ipcMain.handle("wolfram:torus-status", () => ({ available: true, message: "Engine test fixture" }));
      let first = true;
      ipcMain.handle("wolfram:torus-run", () => {
        if (!first) return { ok: true, result: fixture };
        first = false;
        const invalid = structuredClone(fixture);
        invalid.samples.gaussian[0] = 99;
        return { ok: true, result: invalid };
      });
    }, example);

    const page = ctx.page;
    await page.getByTestId("workspace-nav-scientific-computation").click();
    const workspace = page.getByRole("region", { name: "Scientific Computation", exact: true });
    const flow = workspace.getByRole("navigation", { name: "Scientific Computation flow" });
    await flow.getByRole("button", { name: "Compute", exact: true }).click();
    const compute = workspace.getByRole("region", { name: "Exact torus curvature" });
    const run = compute.getByRole("button", { name: "Run with Wolfram" });
    await run.click();
    await expect(compute.getByRole("alert")).toContainText("did not match the torus operation contract");
    await expect(compute.getByRole("definition")).toHaveCount(0);
    await run.click();
    await expect(compute).toContainText("Wolfram Engine 15.0");
    await expect(compute.getByText("Surface area", { exact: true })).toBeVisible();
    await compute.getByRole("button", { name: "Explore Wolfram curvature" }).click();
    await expect(workspace.locator('[aria-label="Torus Surface viewer"] canvas').first()).toBeVisible();
    await expect(workspace.getByLabel("Wolfram curvature scale")).toContainText("Gaussian curvature");
    await workspace.getByRole("button", { name: "Mean curvature", exact: true }).click();
    await expect(workspace.getByLabel("Wolfram curvature scale")).toContainText("Mean curvature");
    await flow.getByRole("button", { name: "Verify", exact: true }).click();
    await expect(workspace.getByLabel("Wolfram verification values")).toContainText("Integrated Gaussian curvature");
  } finally {
    await closeSurfaceApp(ctx);
  }
});

test("an activated local Wolfram Engine returns the torus result through the desktop bridge", async () => {
  test.skip(process.env.MATH3D_TEST_WOLFRAM_LIVE !== "1", "Requires an activated local Wolfram Engine");
  const ctx = await launchSurfaceApp();
  try {
    const page = ctx.page;
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-scientific-computation").click();
    await page.getByRole("navigation", { name: "Scientific Computation flow" }).getByRole("button", { name: "Compute" }).click();
    const compute = page.getByRole("region", { name: "Exact torus curvature" });
    await compute.getByRole("button", { name: "Run with Wolfram" }).click();
    await expect(compute.getByRole("status")).toContainText("Math3D checked all 24 curvature rings", { timeout: 60_000 });
    await expect(compute).toContainText(/Wolfram Engine \d+\.\d+/);
  } finally {
    await closeSurfaceApp(ctx);
  }
});
