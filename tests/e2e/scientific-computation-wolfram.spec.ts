import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { WOLFRAM_TORUS_INPUT, WOLFRAM_TORUS_OPERATION, type WolframTorusRequest, type WolframTorusResult } from "../../packages/core/src/wolframTorusContract";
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
    await expect(run).toBeDisabled();
    await workspace.getByRole("button",{name:"Turn off Offline mode for local Wolfram"}).click();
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
    await expect(page.getByTestId("surface-primary-viewer").locator("canvas").first()).toBeVisible();
    await expect(workspace.getByLabel("Wolfram curvature scale")).toContainText("Gaussian curvature");
    await workspace.getByRole("button", { name: "Mean curvature", exact: true }).click();
    await expect(workspace.getByLabel("Wolfram curvature scale")).toContainText("Mean curvature");
    await page.getByTestId("workspace-nav-mesh").click();
    await expect(page.getByTestId("surface-primary-viewer").locator("canvas").first()).toBeVisible();
    await expect(workspace.getByLabel("Wolfram curvature scale")).toContainText("Mean curvature");
    await flow.getByRole("button", { name: "Verify", exact: true }).click();
    await expect(workspace.getByLabel("Wolfram verification values")).toContainText("Integrated Gaussian curvature");

    await workspace.getByRole("button", { name: "Exit Scientific Computation" }).click();
    await page.getByTestId("workspace-nav-scientific-computation").click();
    await flow.getByRole("button", { name: "Record", exact: true }).click();
    const record = workspace.getByRole("region", { name: "Investigation record" });
    await expect(record).toContainText("Recent verified source revisions are saved on this device");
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
    expect(rows[1].split(",")).toEqual(["0", "0", "0.25", "0.625", "3", "1", "1", evidence.source.structuralHash, evidence.runId]);
  } finally {
    await closeSurfaceApp(ctx);
  }
});

function widerTubeResult(): WolframTorusResult {
  const values = Array.from({ length: 24 }, (_, index) => {
    const cosine = Math.cos(index * Math.PI / 12);
    return {
      gaussian: cosine / (2 * (3 + 2 * cosine)),
      mean: (3 + 4 * cosine) / (4 * (3 + 2 * cosine)),
    };
  });
  return { ...example, input: { ...example.input, minor: 2 },
    formulas: {
      firstForm: value("{{(3 + 2 Cos[v])^2, 0}, {0, 4}}"),
      secondForm: value("{{(3 + 2 Cos[v]) Cos[v], 0}, {0, 2}}"),
      gaussian: value("Cos[v]/(2 (3 + 2 Cos[v]))", "\\frac{\\cos v}{2(3+2\\cos v)}"),
      mean: value("(3 + 4 Cos[v])/(4 (3 + 2 Cos[v]))"),
      area: value("24 Pi^2", "24\\pi^2"),
    },
    checks: { outer: value("1/10"), inner: value("-1/2"), total: value("0") },
    measurements: { outer: 0.1, inner: -0.5, total: 0, area: 24 * Math.PI ** 2 },
    samples: { gaussian: values.map(row => row.gaussian), mean: values.map(row => row.mean) },
  };
}

test("an edited torus rejects a delayed old run and saves both verified source revisions in a Project", async ({}, info) => {
  let ctx = await launchSurfaceApp();
  try {
    await resetSurfaceAppState(ctx.page);
    await ctx.app.evaluate(({ ipcMain }, { original, revised }) => {
      const requests: WolframTorusRequest[] = [];
      ipcMain.removeHandler("wolfram:torus-status");
      ipcMain.removeHandler("wolfram:torus-run");
      ipcMain.removeHandler("wolfram:torus-cancel");
      ipcMain.handle("wolfram:torus-status", () => ({ available: true, message: "Local Wolfram kernel ready." }));
      ipcMain.handle("wolfram:torus-run", async (_event, request: WolframTorusRequest) => {
        requests.push(request);
        if (requests.length === 2) await new Promise<void>(resolve => ipcMain.once("fixture:finish-old-torus", () => resolve()));
        return { ok: true, result: requests.length < 4 ? original : revised };
      });
      // Simulate a result already in flight when cancellation is requested.
      ipcMain.handle("wolfram:torus-cancel", () => undefined);
      ipcMain.on("fixture:torus-requests", (_event, reply: (value: WolframTorusRequest[]) => void) => reply(requests));
    }, { original: example, revised: widerTubeResult() });

    const page = ctx.page;
    await page.getByTestId("workspace-nav-scientific-computation").click();
    const workspace = page.getByRole("region", { name: "Scientific Computation", exact: true });
    const flow = workspace.getByRole("navigation", { name: "Scientific Computation flow" });
    const step = (name: string) => flow.getByRole("button", { name, exact: true }).click();
    const compute = workspace.getByRole("region", { name: "Exact torus curvature" });
    const run = compute.getByRole("button", { name: "Run with Wolfram" });
    const again = compute.getByRole("button", { name: "Run again" });
    const record = workspace.getByRole("region", { name: "Investigation record" });
    const minor = workspace.getByLabel("Minor radius r");
    const apply = workspace.getByRole("button", { name: "Apply radii" });

    await minor.fill("3");
    await expect(minor).toHaveAttribute("aria-invalid", "true");
    await expect(apply).toBeDisabled();
    await minor.fill("1.5");
    await expect(apply).toBeDisabled();
    await minor.fill("1");
    await step("Compute");
    await workspace.getByRole("button",{name:"Turn off Offline mode for local Wolfram"}).click();
    await run.click();
    await expect(compute.getByRole("status")).toContainText("checked all 24 curvature rings");
    await again.click();
    await expect.poll(() => ctx.app.evaluate(({ ipcMain }) => ipcMain.listenerCount("fixture:finish-old-torus"))).toBe(1);

    await step("Source");
    await minor.fill("2");
    await apply.click();
    await expect(workspace).toContainText("R = 3, r = 2 · Revision 2");
    await step("Curvature");
    await expect(workspace.getByLabel("Reference curvature scale")).toBeVisible();
    await expect(workspace.getByLabel("Wolfram curvature scale")).toHaveCount(0);
    await step("Record");
    await expect(record).toContainText("Earlier source · Revision 1 · R = 3, r = 1");

    await ctx.app.evaluate(({ ipcMain }) => ipcMain.emit("fixture:finish-old-torus"));
    await step("Compute");
    await expect(compute.getByRole("status")).toContainText("Radii changed");
    await expect(compute.getByRole("definition")).toHaveCount(0);
    await run.click();
    await expect(compute.getByRole("alert")).toContainText("did not match the torus operation contract");
    await run.click();
    await expect(compute.getByRole("status")).toContainText("checked all 24 curvature rings");
    await step("Verify");
    await expect(workspace.getByRole("row", { name: /Outer equator/ })).toContainText("0.1");
    await step("Record");
    await expect(record).toContainText("Current source · Revision 2 · R = 3, r = 2");

    async function downloadRecord(name: string) {
      const file = info.outputPath(name);
      await ctx.app.evaluate(({ session }, target) =>
        session.defaultSession.once("will-download", (_event, item) => item.setSavePath(target)), file);
      await record.getByRole("button", { name: "Download evidence JSON" }).click();
      await expect.poll(() => readFile(file, "utf8").catch(() => "")).toContain('"ringsChecked": 24');
      return JSON.parse(await readFile(file, "utf8"));
    }
    const current = await downloadRecord("revision-2.json");
    await record.getByLabel("Verified run").selectOption({ label: "Revision 1 · R = 3, r = 1" });
    const earlier = await downloadRecord("revision-1.json");
    const requests = await ctx.app.evaluate(({ ipcMain }) =>
      new Promise<WolframTorusRequest[]>(resolve => { ipcMain.emit("fixture:torus-requests", undefined, resolve); }));
    expect(requests.map(request => [request.input.minor, request.source.revision])).toEqual([[1, 1], [1, 1], [2, 2], [2, 2]]);
    expect(current).toMatchObject({ runId: requests[3].jobId, source: requests[3].source, result: { input: requests[3].input } });
    expect(earlier).toMatchObject({ runId: requests[0].jobId, source: requests[0].source, result: { input: requests[0].input } });
    expect(current.source.structuralHash).not.toBe(earlier.source.structuralHash);
    await workspace.getByRole("button", { name: "Save investigation as Project" }).click();
    await expect(workspace.getByRole("status")).toContainText("Saved “Torus curvature · R = 3, r = 2” in Projects.");

    await workspace.getByRole("button", { name: "Exit Scientific Computation" }).click();
    await page.getByTestId("workspace-nav-scientific-computation").click();
    await expect(workspace.getByLabel("Minor radius r")).toHaveValue("2");
    await step("Record");
    await expect(record.getByLabel("Verified run").locator("option")).toHaveCount(2);

    await step("Source");
    await minor.fill("1");
    await apply.click();
    await expect(workspace).toContainText("R = 3, r = 1 · Revision 3");
    await step("Compute");
    await expect(compute.getByRole("definition")).toHaveCount(0);

    const profile = ctx.profileDir;
    await ctx.app.close();
    ctx = await launchSurfaceApp({}, profile);
    const reopened = ctx.page;
    await reopened.evaluate(() => localStorage.removeItem("math3d.scientific-computation.torus-investigation.v1"));
    await ctx.app.evaluate(({ ipcMain }) => {
      let engineRequests = 0;
      ipcMain.removeHandler("wolfram:torus-status");
      ipcMain.removeHandler("wolfram:torus-run");
      ipcMain.handle("wolfram:torus-status", () => { engineRequests++; return { available: false, message: "Offline fixture" }; });
      ipcMain.handle("wolfram:torus-run", () => { engineRequests++; return { ok: false, message: "Offline fixture" }; });
      ipcMain.on("fixture:torus-reopen-requests", (_event, reply: (count: number) => void) => reply(engineRequests));
    });
    await reopened.getByTestId("projects-toggle").click();
    await reopened.getByRole("button", { name: "Open Torus curvature · R = 3, r = 2", exact: true }).click();
    const restored = reopened.getByRole("region", { name: "Scientific Computation", exact: true });
    await expect(restored).toHaveAttribute("data-native-tools", "surface");
    await expect(restored).toContainText("R = 3, r = 2 · Revision 2");
    await expect(restored.getByRole("row", { name: /Outer equator/ })).toContainText("0.1");
    await restored.getByRole("button", { name: "Record", exact: true }).click();
    const restoredRecord = restored.getByRole("region", { name: "Investigation record" });
    await expect(restoredRecord.getByLabel("Verified run").locator("option")).toHaveCount(2);
    const reopenedFile = info.outputPath("project-reopened-current.json");
    await ctx.app.evaluate(({ session }, target) =>
      session.defaultSession.once("will-download", (_event, item) => item.setSavePath(target)), reopenedFile);
    await restoredRecord.getByRole("button", { name: "Download evidence JSON" }).click();
    await expect.poll(() => readFile(reopenedFile, "utf8").catch(() => "")).toContain('"ringsChecked": 24');
    expect(JSON.parse(await readFile(reopenedFile, "utf8"))).toEqual(current);
    const engineRequests = await ctx.app.evaluate(({ ipcMain }) =>
      new Promise<number>(resolve => { ipcMain.emit("fixture:torus-reopen-requests", undefined, resolve); }));
    expect(engineRequests).toBe(0);
  } finally {
    await closeSurfaceApp(ctx);
  }
});

test("an activated local Wolfram Engine verifies both radius pairs through the desktop bridge", async () => {
  test.skip(process.env.MATH3D_TEST_WOLFRAM_LIVE !== "1", "Requires an activated local Wolfram Engine");
  const ctx = await launchSurfaceApp();
  try {
    const page = ctx.page;
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-scientific-computation").click();
    await page.getByRole("navigation", { name: "Scientific Computation flow" }).getByRole("button", { name: "Compute" }).click();
    const compute = page.getByRole("region", { name: "Exact torus curvature" });
    await page.getByRole("button",{name:"Turn off Offline mode for local Wolfram"}).click();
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

    const flow = page.getByRole("navigation", { name: "Scientific Computation flow" });
    await flow.getByRole("button", { name: "Source" }).click();
    await page.getByLabel("Minor radius r").fill("2");
    await page.getByRole("button", { name: "Apply radii" }).click();
    await flow.getByRole("button", { name: "Compute" }).click();
    await expect(compute.getByRole("definition")).toHaveCount(0);
    await compute.getByRole("button", { name: "Run with Wolfram" }).click();
    await expect(compute.getByRole("status")).toContainText("Math3D checked all 24 curvature rings", { timeout: 60_000 });
    await flow.getByRole("button", { name: "Verify" }).click();
    await expect(page.getByRole("row", { name: /Outer equator/ })).toContainText("0.1");
    await flow.getByRole("button", { name: "Record" }).click();
    await expect(page.getByText("Current source · Revision 2 · R = 3, r = 2", { exact: true })).toBeVisible();
    await expect(page.getByLabel("Verified run").locator("option")).toHaveCount(2);
  } finally {
    await closeSurfaceApp(ctx);
  }
});
