import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { WOLFRAM_TORUS_INPUT, WOLFRAM_TORUS_OPERATION, type WolframTorusResult } from "../../src/shared/wolframTorusContract";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

const value = (inputForm: string, latex = inputForm) => ({ inputForm, latex });
const curvature = Array.from({ length: WOLFRAM_TORUS_INPUT.sampleCount }, (_, ring) => {
  const cosine = Math.cos(2 * Math.PI * ring / WOLFRAM_TORUS_INPUT.sampleCount);
  return { gaussian: cosine / (3 + cosine), mean: (3 + 2 * cosine) / (2 * (3 + cosine)) };
});
const example: WolframTorusResult = {
  schemaVersion: 2, operation: WOLFRAM_TORUS_OPERATION, provider: "wolfram", version: "15.0",
  input: WOLFRAM_TORUS_INPUT,
  formulas: {
    firstForm: value("{{(3 + Cos[v])^2, 0}, {0, 1}}", "\\begin{pmatrix}(3+\\cos v)^2&0\\\\0&1\\end{pmatrix}"),
    secondForm: value("{{(3 + Cos[v]) Cos[v], 0}, {0, 1}}"),
    gaussian: value("Cos[v]/(3 + Cos[v])", "\\frac{\\cos v}{3+\\cos v}"),
    mean: value("(3 + 2 Cos[v])/(2 (3 + Cos[v]))", "\\frac{3+2\\cos v}{2(3+\\cos v)}"),
    area: value("12 Pi^2", "12\\pi^2"),
  },
  checks: { outer: value("1/4", "\\frac{1}{4}"), inner: value("-1/2", "-\\frac{1}{2}"), total: value("0") },
  measurements: { outer: 0.25, inner: -0.5, total: 0, area: 12 * Math.PI ** 2 },
  samples: { gaussian: curvature.map(row => row.gaussian), mean: curvature.map(row => row.mean) },
};

test("Scientific Computation checks the engine, preserves verified evidence and exports the torus record (IPC fixture)", async ({}, info) => {
  const ctx = await launchSurfaceApp();
  try {
    await resetSurfaceAppState(ctx.page);
    await ctx.app.evaluate(({ ipcMain }, fixture) => {
      ipcMain.removeHandler("wolfram:torus-status");
      ipcMain.removeHandler("wolfram:torus-run");
      ipcMain.removeHandler("wolfram:torus-cancel");
      let probes = 0;
      let runs = 0;
      let finishCancelledRun: (() => void) | undefined;
      ipcMain.handle("wolfram:torus-status", (_event, probe) => {
        if (probe) probes++;
        return probes === 1 ? { available: false, message: "Activate the local Wolfram Engine." }
          : { available: true, message: "Local Wolfram kernel ready." };
      });
      ipcMain.handle("wolfram:torus-run", async () => {
        runs++;
        if (runs === 2) return { ok: true, result: fixture };
        if (runs === 4) {
          await new Promise<void>(resolve => { finishCancelledRun = resolve; });
          return { ok: false, message: "Computation cancelled." };
        }
        const invalid = structuredClone(fixture);
        if (runs === 1) invalid.samples.gaussian[0] = 99;
        else invalid.measurements.total = 1;
        return { ok: true, result: invalid };
      });
      ipcMain.handle("wolfram:torus-cancel", () => { finishCancelledRun?.(); });
    }, example);

    const page = ctx.page;
    await page.getByTestId("workspace-nav-scientific-computation").click();
    const workspace = page.getByRole("region", { name: "Scientific Computation", exact: true });
    const flow = workspace.getByRole("navigation", { name: "Scientific Computation flow" });
    await flow.getByRole("button", { name: "Compute", exact: true }).click();
    const compute = workspace.getByRole("region", { name: "Exact torus curvature" });
    const run = compute.getByRole("button", { name: "Run with Wolfram" });
    await expect(compute.getByRole("status")).toContainText("Activate the local Wolfram Engine.");
    await expect(run).toBeDisabled();
    await expect(compute.getByRole("button", { name: "Installation and activation" })).toBeVisible();
    await compute.getByRole("button", { name: "Check engine" }).click();
    await expect(run).toBeEnabled();
    await run.click();
    await expect(compute.getByRole("alert")).toContainText("did not match the torus operation contract");
    await expect(compute.getByRole("definition")).toHaveCount(0);
    await run.click();
    await expect(compute).toContainText("Wolfram Engine 15.0");
    await expect(compute.getByText("Surface area", { exact: true })).toBeVisible();
    const rerun = compute.getByRole("button", { name: "Run again" });
    await rerun.click();
    await expect(compute.getByRole("alert")).toContainText("The last verified result is still shown below.");
    await expect(compute.getByText("Surface area", { exact: true })).toBeVisible();
    await rerun.click();
    await compute.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(compute.getByRole("status")).toContainText("Computation cancelled.");
    await expect(rerun).toBeEnabled();
    await compute.getByRole("button", { name: "Explore Wolfram curvature" }).click();
    await expect(workspace.locator('[aria-label="Torus Surface viewer"] canvas').first()).toBeVisible();
    await expect(workspace.getByLabel("Wolfram curvature scale")).toContainText("Gaussian curvature");
    await workspace.getByRole("button", { name: "Mean curvature", exact: true }).click();
    await expect(workspace.getByLabel("Wolfram curvature scale")).toContainText("Mean curvature");
    await workspace.getByRole("button", { name: "Mesh", exact: true }).click();
    await expect(workspace.locator('[aria-label="Torus Mesh viewer"] canvas').first()).toBeVisible();
    await expect(workspace.getByLabel("Wolfram curvature scale")).toContainText("Mean curvature");
    await flow.getByRole("button", { name: "Verify", exact: true }).click();
    await expect(workspace.getByLabel("Wolfram verification values")).toContainText("Integrated Gaussian curvature");

    await workspace.getByRole("button", { name: "Exit Scientific Computation" }).click();
    await page.getByTestId("workspace-nav-scientific-computation").click();
    await flow.getByRole("button", { name: "Record", exact: true }).click();
    const record = workspace.getByRole("region", { name: "Investigation record" });
    await expect(record).toContainText("latest verified run is saved on this device");
    const jsonFile = info.outputPath("torus-evidence.json");
    await ctx.app.evaluate(({ session }, target) => session.defaultSession.once("will-download", (_event, item) => item.setSavePath(target)), jsonFile);
    await record.getByRole("button", { name: "Download evidence JSON" }).click();
    await expect.poll(() => readFile(jsonFile, "utf8").catch(() => "")).toContain('"ringsChecked": 24');
    const evidence = JSON.parse(await readFile(jsonFile, "utf8"));
    expect(evidence.result).toEqual(example);
    expect(evidence.verification.ringsChecked).toBe(24);
    expect(evidence.source.structuralHash).toBeTruthy();
    const csvFile = info.outputPath("torus-curvature.csv");
    await ctx.app.evaluate(({ session }, target) => session.defaultSession.once("will-download", (_event, item) => item.setSavePath(target)), csvFile);
    await record.getByRole("button", { name: "Download curvature CSV" }).click();
    const readRows = async () => (await readFile(csvFile, "utf8").catch(() => "")).trim().split(/\r?\n/);
    await expect.poll(async () => (await readRows()).length).toBe(25);
    const rows = await readRows();
    expect(rows).toHaveLength(25);
    expect(rows[1]).toBe("0,0,0.25,0.625");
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
    await expect(compute.getByRole("definition").first()).toContainText("cos");
    await expect(compute.getByRole("definition").first()).not.toContainText("sec");
    await compute.getByRole("button", { name: "Explore Wolfram curvature" }).click();
    await expect(page.getByLabel("Wolfram curvature scale")).toBeVisible();
    const ring = page.getByRole("slider", { name: "Tube angle v" });
    await ring.focus();
    for (let index = 0; index < 6; index++) await ring.press("ArrowRight");
    await expect(page.getByLabel("Selected ring")).toContainText("Upper parabolic ring · 90°");
    await expect(page.getByLabel("Selected ring")).toContainText("K = 0");
  } finally {
    await closeSurfaceApp(ctx);
  }
});
