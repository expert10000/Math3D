import { expect, test, type Locator, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { CanonicalSurfaceDefinition, SurfaceConvergencePayload } from "../../renderer/src/surfaceAnalysis/contracts";
import { closeSurfaceApp, launchSurfaceApp, openParametricSurface, resetSurfaceAppState, resizeSurfaceAppWindow, selectSurfaceFamily,
  type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";
import { readSurfaceSnapshotFixtures } from "./helpers/surfaceSnapshots";

type ExportedSurfaceReport = {
  source: Pick<CanonicalSurfaceDefinition, "identity" | "sampling">;
  data: { convergence: SurfaceConvergencePayload | null } | null;
};

async function openIntegrals(page: Page) {
  await page.getByTestId("surfaces-left-tab-analysis").click();
  await page.getByTestId("surface-computation-surface-integrals").click();
  return page.getByTestId("surface-integrals-compute").getByTestId("surface-convergence");
}

async function openSamplingEditor(page: Page) {
  const editor = page.getByTestId("surface-formula-editor-sheet");
  if (!await editor.isVisible()) await page.getByRole("button", { name: "Surface editor", exact: true }).first().click();
  const advanced = editor.getByRole("button", { name: /^Advanced settings/ });
  if ((await advanced.getAttribute("aria-expanded")) !== "true") await advanced.click();
  return editor;
}

async function setDisplaySampling(page: Page, resolution: number) {
  const editor = await openSamplingEditor(page);
  const density = editor.getByRole("spinbutton", { name: "Mesh density", exact: true });
  await density.fill(String(resolution));
  await expect(density).toHaveValue(String(resolution));
  await editor.getByRole("button", { name: "Close", exact: true }).click();
}

async function enterBounds(convergence: Locator, bounds: readonly number[], crossUSeam = false) {
  const form = convergence.getByTestId("surface-chart-bounds");
  if ((await form.getAttribute("open")) === null) {
    await form.getByText("Measure by chart bounds", { exact: true }).click();
  }
  if (crossUSeam) await form.getByRole("checkbox", { name: "Cross u seam", exact: true }).check();
  const axes = [crossUSeam ? "u start" : "u minimum", crossUSeam ? "u end" : "u maximum", "v minimum", "v maximum"];
  for (const [index, name] of axes.entries()) {
    await form.getByRole("spinbutton", { name, exact: true }).fill(String(bounds[index]));
  }
  return form;
}

async function captureDownload(ctx: LaunchedSurfaceApp, button: Locator, path: string) {
  await ctx.app.evaluate(({ session }, target) => {
    const download = { state: "pending" };
    Reflect.set(globalThis, "surfaceChartBoundsReportDownload", download);
    session.defaultSession.once("will-download", (_event, item) => {
      item.setSavePath(target);
      item.once("done", (_doneEvent, state) => { download.state = state; });
    });
  }, path);
  await button.click();
  await expect.poll(() => ctx.app.evaluate(() => Reflect.get(globalThis, "surfaceChartBoundsReportDownload").state)).toBe("completed");
  return readFile(path, "utf8");
}

async function exportReport(ctx: LaunchedSurfaceApp, report: Locator, path: string) {
  return JSON.parse(await captureDownload(ctx, report.getByRole("button", { name: "JSON", exact: true }), path)) as ExportedSurfaceReport;
}

test("Surface measures a narrow Plane chart patch, marks stale results and restores the saved study", async () => {
  test.setTimeout(300_000);
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    const { page } = ctx;
    await openParametricSurface(page);
    await page.getByRole("button", { name: "Edit custom σ(u,v)", exact: true }).first().click();
    const editor = await openSamplingEditor(page);
    for (const [label, value] of [["x(u,v)", "u"], ["y(u,v)", "v"], ["z(u,v)", "0"]]) {
      await editor.getByRole("textbox", { name: label, exact: true }).fill(value);
    }
    for (const [label, value] of [["U min", "0"], ["U max", "1"], ["V min", "0"], ["V max", "1"]]) {
      await editor.getByRole("spinbutton", { name: label, exact: true }).fill(value);
    }
    await setDisplaySampling(page, 20);
    const convergence = await openIntegrals(page);
    const identity = page.getByTestId("surface-analysis-contract-identity");
    const coarseIdentity = await identity.innerText();
    const patch = [0.201, 0.211, 0.4, 0.6];
    const form = await enterBounds(convergence, [0.201, 0.2, 0.4, 0.6]);
    const measure = form.getByRole("button", { name: "Measure patch", exact: true });
    const maxU = form.getByRole("spinbutton", { name: "u maximum", exact: true });
    await measure.click();
    await expect(maxU).toHaveAttribute("aria-invalid", "true");
    await expect(maxU).toBeFocused();
    await expect(form.getByText("Maximum must be greater than minimum.")).toBeVisible();
    await expect(convergence.getByRole("table", { name: "Surface convergence by resolution" })).toHaveCount(0);
    await expect(convergence.getByText(/Evaluating fixed domain/)).toHaveCount(0);

    await enterBounds(convergence, [0.201, 0.211, 0.4, 999]);
    await measure.click();
    const maxV = form.getByRole("spinbutton", { name: "v maximum", exact: true });
    await expect(maxV).toHaveAttribute("aria-invalid", "true");
    await expect(form.getByText(/Enter a value between/)).toBeVisible();
    await expect(convergence.getByRole("table", { name: "Surface convergence by resolution" })).toHaveCount(0);
    await expect(convergence.getByText(/Evaluating fixed domain/)).toHaveCount(0);

    await enterBounds(convergence, patch);
    await measure.click();
    const values = convergence.getByTestId("surface-convergence-area").locator("td strong");
    await expect(values).toHaveText(["0.00200000", "0.00200000", "0.00200000"]);
    await expect(convergence.getByTestId("surface-convergence-patch-bounds")).toHaveText("u [0.201, 0.211] · v [0.4, 0.6]");

    await setDisplaySampling(page, 64);
    await expect(identity).not.toHaveText(coarseIdentity);
    await expect(convergence.getByRole("status")).toContainText("previous source revision");
    await expect(values).toHaveCount(0);
    await enterBounds(convergence, patch);
    await measure.click();
    await expect(values).toHaveText(["0.00200000", "0.00200000", "0.00200000"]);

    await page.getByTestId("surface-analysis-open-report").click();
    const report = page.getByTestId("surface-analysis-report");
    await expect(report.getByTestId("surface-convergence-patch-bounds")).toHaveText("u [0.201, 0.211] · v [0.4, 0.6]");
    const json = await exportReport(ctx, report, test.info().outputPath("plane-chart-bounds.json"));
    expect(json.source.sampling).toMatchObject({ uSegments: 64, vSegments: 64 });
    const study = json.data?.convergence;
    expect(study).toMatchObject({
      scope: "chart-bounds", footprint: null, domain: { kind: "parameter", u: { min: 0.201, max: 0.211 }, v: { min: 0.4, max: 0.6 } },
    });
    expect(study?.rows.map(row => row.resolution)).toEqual([16, 32, 64]);
    for (const row of study!.rows) expect(row.measured.area).toBeCloseTo(0.002, 8);

    await report.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByTestId("surface-saved-result-message")).toContainText("Exact Surface snapshot saved");
    await expect(page.getByTestId("surface-snapshot-storage-busy")).toHaveCount(0);
    const [saved] = await readSurfaceSnapshotFixtures(page);
    const archive = JSON.parse(JSON.parse(saved.snapshot).body);
    expect(archive.report.definition.identity).toEqual(json.source.identity);
    expect(archive.report.convergence).toEqual(study);

    const profile = ctx.profileDir;
    await ctx.app.close();
    ctx = await launchSurfaceApp({}, profile);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    await selectSurfaceFamily(ctx.page, "implicit");
    await ctx.page.getByRole("button", { name: /^Edit custom f\(x,y,z\)$/i }).first().click();
    const tabs = ctx.page.getByRole("button", { name: /^Show Scene\/Object tabs$/i }).first();
    if (await tabs.isVisible()) await tabs.click();
    await ctx.page.getByTestId("surfaces-left-tab-analysis").click();
    await ctx.page.getByTestId("surface-saved-results").locator(":scope > summary").click();
    await ctx.page.getByTestId("surface-saved-result").getByRole("button", { name: "Inspect saved result", exact: true }).click();
    const snapshot = ctx.page.getByTestId("surface-saved-snapshot");
    const recorded = snapshot.getByTestId("surface-saved-convergence");
    await recorded.getByText("Recorded convergence", { exact: true }).click();
    await expect(recorded.getByTestId("surface-convergence-patch-bounds")).toHaveText("u [0.201, 0.211] · v [0.4, 0.6]");
    await expect(recorded.getByRole("button", { name: "Open recorded mesh in Mesh", exact: true })).toHaveCount(0);
    await expect(recorded.getByTestId("surface-convergence-area").locator("td strong")).toHaveText(["0.00200000", "0.00200000", "0.00200000"]);
    await expect(snapshot.getByText(/^Read-only recorded data/)).toContainText(`${json.source.identity.surfaceId}@${json.source.identity.surfaceRevision}`);
    expect(await readSurfaceSnapshotFixtures(ctx.page)).toEqual([saved]);
  } finally { await closeSurfaceApp(ctx); }
});

test("Surface flags aliased chart area and keeps the qualification through cold portable import", async () => {
  test.setTimeout(360_000);
  const env = { MATH3D_SKIP_AUTOSAVE_RECOVERY: "1" };
  const checkRows = async (evidence: Locator) => {
    await expect(evidence.getByTestId("surface-convergence-area-qualification")).toContainText("Surface area unresolved");
    for (const kind of ["area", "meshArea"]) {
      const row = evidence.getByTestId("surface-convergence-" + kind);
      await expect(row.locator("td strong")).toHaveText(["1.00000", "1.00000", "1.00000"]);
      await expect(row.locator("td small")).toHaveCount(0);
    }
    await expect(evidence.getByRole("row", { name: /^Mesh − chart/ }).locator("td")).toHaveText(["—", "—", "—"]);
  };
  const recordedCsv = async (app: LaunchedSurfaceApp, filename: string) => {
    const recorded = app.page.getByTestId("surface-saved-convergence");
    await recorded.getByText("Recorded convergence", { exact: true }).click();
    await checkRows(recorded);
    return captureDownload(app, recorded.getByRole("button", { name: "Download convergence CSV", exact: true }),
      test.info().outputPath(filename));
  };
  const watchJobs = (page: Page) => {
    const urls: string[] = [];
    page.on("worker", worker => { if (/surfaceConvergenceWorker/.test(worker.url())) urls.push(worker.url()); });
    return urls;
  };

  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp(env);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    const { page } = ctx;
    await openParametricSurface(page);
    await page.getByRole("button", { name: "Edit custom σ(u,v)", exact: true }).first().click();
    const editor = await openSamplingEditor(page);
    for (const [label, value] of [["x(u,v)", "u"], ["y(u,v)", "v"], ["z(u,v)", "1-cos(256*pi*u)"]]) {
      await editor.getByRole("textbox", { name: label, exact: true }).fill(value);
    }
    for (const [label, value] of [["U min", "0"], ["U max", "1"], ["V min", "0"], ["V max", "1"]]) {
      await editor.getByRole("spinbutton", { name: label, exact: true }).fill(value);
    }
    await setDisplaySampling(page, 20);
    const convergence = await openIntegrals(page);
    await convergence.getByRole("button", { name: "Compare resolutions" }).click();
    await checkRows(convergence);
    const form = await enterBounds(convergence, [0, 1, 0, 1]);
    await form.getByRole("button", { name: "Measure patch", exact: true }).click();
    await expect(convergence.getByTestId("surface-convergence-patch-bounds")).toHaveText("u [0, 1] · v [0, 1]");
    await checkRows(convergence);

    await page.getByTestId("surface-analysis-open-report").click();
    const report = page.getByTestId("surface-analysis-report");
    await checkRows(report);
    const json = await exportReport(ctx, report, test.info().outputPath("corrugated-report.json"));
    expect(json.data?.convergence).toMatchObject({ scope: "chart-bounds", areaQualification: "offset-disagreement" });
    expect(json.data?.convergence?.rows[2]).toMatchObject({
      chartMeshDifference: null, coverage: { chart: 4096, mesh: 4096 }, change: { area: null, meshArea: null },
    });
    await report.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByTestId("surface-saved-result-message")).toContainText("Exact Surface snapshot saved");
    const [saved] = await readSurfaceSnapshotFixtures(page);
    const profile = ctx.profileDir;
    await ctx.app.close();

    ctx = await launchSurfaceApp(env, profile);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    const list = await openSavedResultsOnImplicit(ctx.page);
    const restartJobs = watchJobs(ctx.page);
    await list.getByRole("button", { name: "Inspect saved result", exact: true }).click();
    const portablePath = test.info().outputPath("corrugated-snapshot.json");
    await captureDownload(ctx, ctx.page.getByRole("button", { name: "Export portable snapshot", exact: true }), portablePath);
    const restartedCsv = await recordedCsv(ctx, "corrugated-restarted.csv");
    expect(restartedCsv).toContain("area_qualification");
    expect(restartedCsv.match(/offset-disagreement/g)).toHaveLength(3);
    expect(restartJobs).toEqual([]);
    expect(await readSurfaceSnapshotFixtures(ctx.page)).toEqual([saved]);
    await closeSurfaceApp(ctx); ctx = null;

    ctx = await launchSurfaceApp(env);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    await openSavedResultsOnImplicit(ctx.page);
    const importJobs = watchJobs(ctx.page);
    await ctx.page.getByLabel("Import Surface snapshot", { exact: true }).setInputFiles(portablePath);
    await expect(ctx.page.getByTestId("surface-saved-result-message")).toContainText("Portable Surface snapshot imported");
    expect(await recordedCsv(ctx, "corrugated-imported.csv")).toBe(restartedCsv);
    expect(importJobs).toEqual([]);
    expect((await readSurfaceSnapshotFixtures(ctx.page)).map(entry => entry.snapshot)).toEqual([saved.snapshot]);
  } finally { await closeSurfaceApp(ctx); }
});

test("Surface measures signed patch flux and reopens its portable report", async () => {
  test.setTimeout(300_000);
  const env = { MATH3D_SKIP_AUTOSAVE_RECOVERY: "1" };
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp(env);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    const { page } = ctx;
    await openParametricSurface(page);
    await page.getByRole("button", { name: "Edit custom σ(u,v)", exact: true }).first().click();
    const editor = await openSamplingEditor(page);
    for (const [label, value] of [["x(u,v)", "u"], ["y(u,v)", "v"], ["z(u,v)", "u+2*v"]]) {
      await editor.getByRole("textbox", { name: label, exact: true }).fill(value);
    }
    for (const [label, value] of [["U min", "0"], ["U max", "1"], ["V min", "0"], ["V max", "1"]]) {
      await editor.getByRole("spinbutton", { name: label, exact: true }).fill(value);
    }
    await setDisplaySampling(page, 20);
    const convergence = await openIntegrals(page);
    const finest = (view: Locator, field: string) => view.getByTestId("surface-convergence-" + field).locator("td").last();
    const measureFlux = async (z: string, value: string) => {
      const form = await enterBounds(convergence, [0, 1, 0, 1]);
      await form.getByRole("checkbox", { name: "Measure signed flux", exact: true }).check();
      await form.getByRole("textbox", { name: "Fz(x,y,z)", exact: true }).fill(z);
      await form.getByRole("button", { name: "Measure patch", exact: true }).click();
      await expect(finest(convergence, "flux")).toHaveText(value, { timeout: 60_000 });
    };
    await measureFlux("x+y", "1.00000");
    await measureFlux("sqrt(x-0.5)", "—");
    await expect(finest(convergence, "flux-coverage")).toHaveText(/2[^\d]?048 \/ 4[^\d]?096/);

    const swap = await openSamplingEditor(page);
    await swap.getByRole("textbox", { name: "x(u,v)", exact: true }).fill("v");
    await swap.getByRole("textbox", { name: "y(u,v)", exact: true }).fill("u");
    await swap.getByRole("textbox", { name: "z(u,v)", exact: true }).fill("v+2*u");
    await swap.getByRole("button", { name: "Close", exact: true }).click();
    await expect(convergence.getByRole("status")).toContainText("previous source revision");
    await measureFlux("x+y", "-1.00000");
    await page.getByTestId("surface-analysis-open-report").click();
    const report = page.getByTestId("surface-analysis-report");
    const json = await exportReport(ctx, report, test.info().outputPath("signed-patch-flux.json"));
    const study = json.data?.convergence;
    expect(study?.fluxField).toEqual({ x: "0", y: "0", z: "x+y" });
    expect(study?.rows.at(-1)?.flux?.value).toBeCloseTo(-1, 10);
    await report.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByTestId("surface-saved-result-message")).toContainText("Exact Surface snapshot saved");
    await page.getByTestId("surface-report-viewer-bar").getByRole("button", { name: "Close report", exact: true }).click();
    const list = page.getByTestId("surface-saved-results");
    if (await list.getAttribute("open") === null) await list.locator(":scope > summary").click();
    await list.getByRole("button", { name: "Inspect saved result", exact: true }).click();
    const portablePath = test.info().outputPath("signed-patch-flux-portable.json");
    await captureDownload(ctx, page.getByRole("button", { name: "Export portable snapshot", exact: true }), portablePath);
    await closeSurfaceApp(ctx); ctx = null;

    ctx = await launchSurfaceApp(env);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    const jobs: string[] = [];
    ctx.page.on("worker", worker => { if (/surfaceConvergenceWorker/.test(worker.url())) jobs.push(worker.url()); });
    await openSavedResultsOnImplicit(ctx.page);
    await ctx.page.getByLabel("Import Surface snapshot", { exact: true }).setInputFiles(portablePath);
    await expect(ctx.page.getByTestId("surface-saved-result-message")).toContainText("Portable Surface snapshot imported");
    const recorded = ctx.page.getByTestId("surface-saved-convergence");
    await recorded.getByText("Recorded convergence", { exact: true }).click();
    await expect(recorded.getByTestId("surface-convergence-flux-field")).toContainText("F(x,y,z) = (0, 0, x+y)");
    await expect(finest(recorded, "flux")).toHaveText("-1.00000");
    const csv = await captureDownload(ctx, recorded.getByRole("button", { name: "Download convergence CSV", exact: true }),
      test.info().outputPath("signed-patch-flux.csv"));
    const [header, ...rows] = csv.trim().split("\r\n");
    const columns = header.split(",");
    const fine = rows.at(-1)!.split(",");
    expect(fine[columns.indexOf("flux_fz")]).toBe("x+y");
    expect(Number(fine[columns.indexOf("signed_flux")])).toBeCloseTo(-1, 10);
    expect(Number(fine[columns.indexOf("coverage_flux")])).toBe(4096);
    expect(jobs).toEqual([]);
  } finally { await closeSurfaceApp(ctx); }
});

test("Surface withholds aliased patch flux and preserves its warning after portable reopen", async () => {
  test.setTimeout(300_000);
  const env = { MATH3D_SKIP_AUTOSAVE_RECOVERY: "1" };
  const aliased = "1-cos(256*pi*x)";
  const finest = (view: Locator, field: string) => view.getByTestId("surface-convergence-" + field).locator("td").last();
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp(env);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    const { page } = ctx;
    await openParametricSurface(page);
    await page.getByRole("button", { name: "Edit custom σ(u,v)", exact: true }).first().click();
    const editor = await openSamplingEditor(page);
    for (const [label, value] of [["x(u,v)", "u"], ["y(u,v)", "v"], ["z(u,v)", "0"]]) {
      await editor.getByRole("textbox", { name: label, exact: true }).fill(value);
    }
    for (const [label, value] of [["U min", "0"], ["U max", "1"], ["V min", "0"], ["V max", "1"]]) {
      await editor.getByRole("spinbutton", { name: label, exact: true }).fill(value);
    }
    await setDisplaySampling(page, 20);
    const convergence = await openIntegrals(page);
    const form = await enterBounds(convergence, [0, 1, 0, 1]);
    await form.getByRole("checkbox", { name: "Measure signed flux", exact: true }).check();
    for (const [field, expected] of [["x-0.5", 0], ["x+y", 1]] as const) {
      await form.getByRole("textbox", { name: "Fz(x,y,z)", exact: true }).fill(field);
      await form.getByRole("button", { name: "Measure patch", exact: true }).click();
      await expect(convergence.getByTestId("surface-convergence-flux-field")).toContainText(field, { timeout: 60_000 });
      expect(Number(await finest(convergence, "flux").innerText())).toBeCloseTo(expected, 8);
      await expect(convergence.getByTestId("surface-convergence-flux-qualification")).toHaveCount(0);
    }
    await form.getByRole("textbox", { name: "Fz(x,y,z)", exact: true }).fill(aliased);
    await form.getByRole("button", { name: "Measure patch", exact: true }).click();
    await expect(convergence.getByTestId("surface-convergence-flux-qualification")).toContainText("Offset samples disagreed", { timeout: 60_000 });
    await expect(finest(convergence, "flux")).toHaveText("—");
    await expect(finest(convergence, "flux-coverage")).toHaveText(/4[^\d]?096 \/ 4[^\d]?096/);
    await expect(convergence.getByTestId("surface-convergence-area").locator("td strong").last()).toHaveText("1.00000");

    await page.getByTestId("surface-analysis-open-report").click();
    const report = page.getByTestId("surface-analysis-report");
    await report.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByTestId("surface-saved-result-message")).toContainText("Exact Surface snapshot saved");
    await page.getByTestId("surface-report-viewer-bar").getByRole("button", { name: "Close report", exact: true }).click();
    const list = page.getByTestId("surface-saved-results");
    if (await list.getAttribute("open") === null) await list.locator(":scope > summary").click();
    await list.getByRole("button", { name: "Inspect saved result", exact: true }).click();
    const portablePath = test.info().outputPath("aliased-patch-flux-portable.json");
    await captureDownload(ctx, page.getByRole("button", { name: "Export portable snapshot", exact: true }), portablePath);
    await closeSurfaceApp(ctx); ctx = null;

    ctx = await launchSurfaceApp(env);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    const jobs: string[] = [];
    ctx.page.on("worker", worker => { if (/surfaceConvergenceWorker/.test(worker.url())) jobs.push(worker.url()); });
    await openSavedResultsOnImplicit(ctx.page);
    await ctx.page.getByLabel("Import Surface snapshot", { exact: true }).setInputFiles(portablePath);
    await expect(ctx.page.getByTestId("surface-saved-result-message")).toContainText("Portable Surface snapshot imported");
    const recorded = ctx.page.getByTestId("surface-saved-convergence");
    await recorded.getByText("Recorded convergence", { exact: true }).click();
    await expect(recorded.getByTestId("surface-convergence-flux-field")).toContainText(aliased);
    await expect(recorded.getByTestId("surface-convergence-flux-qualification")).toContainText("Offset samples disagreed");
    await expect(finest(recorded, "flux")).toHaveText("—");
    const csv = await captureDownload(ctx, recorded.getByRole("button", { name: "Download convergence CSV", exact: true }),
      test.info().outputPath("aliased-patch-flux.csv"));
    const [header, ...rows] = csv.trim().split("\r\n");
    const columns = header.split(","), fine = rows.at(-1)!.split(",");
    expect(fine[columns.indexOf("flux_qualification")]).toBe("offset-disagreement");
    expect(fine[columns.indexOf("signed_flux")]).toBe("");
    expect(Number(fine[columns.indexOf("coverage_flux")])).toBe(4096);
    expect(jobs).toEqual([]);
  } finally { await closeSurfaceApp(ctx); }
});

test("Surface measures a curved Torus chart patch in the native Integrals tool", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    await openParametricSurface(ctx.page);
    const convergence = await openIntegrals(ctx.page);
    const form = await enterBounds(convergence, [0, Math.PI / 2, -Math.PI / 6, Math.PI / 6]);
    await form.getByRole("button", { name: "Measure patch", exact: true }).click();
    const value = convergence.getByTestId("surface-convergence-area").locator("td strong").last();
    await expect(value).toBeVisible();
    expect(Math.abs(Number(await value.innerText()) / 1.5441529284924824 - 1)).toBeLessThan(0.001);
    await expect(convergence.getByTestId("surface-patch-gauss-bonnet-residual")).toBeVisible();

    await enterBounds(convergence, [-Math.PI, Math.PI, -Math.PI / 6, Math.PI / 6]);
    await form.getByRole("button", { name: "Measure patch", exact: true }).click();
    await expect(convergence.getByTestId("surface-patch-gauss-bonnet")).toContainText("A full turn identifies opposite edges.");
    await expect(convergence.getByTestId("surface-patch-gauss-bonnet-residual")).toHaveCount(0);
    expect(Number(await value.innerText())).toBeGreaterThan(6);
  } finally { await closeSurfaceApp(ctx); }
});

test("Surface measures and saves one continuous Torus patch across the u seam", async () => {
  test.setTimeout(300_000);
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    const { page } = ctx;
    await openParametricSurface(page);
    const convergence = await openIntegrals(page);
    const vMin = -Math.PI / 6, vMax = Math.PI / 6;
    const form = await enterBounds(convergence, [-Math.PI / 6, Math.PI / 6, vMin, vMax]);
    const measure = form.getByRole("button", { name: "Measure patch", exact: true });
    await measure.click();
    const area = convergence.getByTestId("surface-convergence-area").locator("td strong").last();
    const integral = convergence.getByTestId("surface-convergence-gaussian").locator("td strong").last();
    const triangles = convergence.getByRole("row", { name: /^Mesh triangles/ }).getByRole("cell").last();
    const residual = convergence.getByTestId("surface-patch-gauss-bonnet-residual").getByRole("cell").last();
    await expect(residual).toBeVisible();
    const centered = { area: Number(await area.innerText()), integral: Number(await integral.innerText()),
      triangles: await triangles.innerText(), residual: Number(await residual.innerText()) };
    const start = 5 * Math.PI / 6, end = -5 * Math.PI / 6;
    await enterBounds(convergence, [start, end, vMin, vMax], true);
    await measure.click();
    const boundsText = `u start ${start} → end ${end} (crosses u seam) · v [${vMin}, ${vMax}]`;
    await expect(convergence.getByTestId("surface-convergence-patch-bounds")).toHaveText(boundsText);
    await expect(triangles).toHaveText(centered.triangles);
    expect(Math.abs(Number(await area.innerText()) / centered.area - 1)).toBeLessThan(0.001);
    expect(Math.abs(Number(await integral.innerText()) / centered.integral - 1)).toBeLessThan(0.001);
    expect(Math.abs(Number(await residual.innerText()) - centered.residual)).toBeLessThan(5e-5);
    expect(Math.abs(Number(await residual.innerText()))).toBeLessThan(5e-5);
    const boundaryText = await convergence.getByTestId("surface-patch-gauss-bonnet").innerText();
    expect(boundaryText).toContain("v minimum -0.523599");
    expect(boundaryText).toContain("v maximum -0.523599");
    expect(boundaryText).toContain("Four exterior turns of π/2");

    await page.getByTestId("surface-analysis-open-report").click();
    const report = page.getByTestId("surface-analysis-report");
    const json = await exportReport(ctx, report, test.info().outputPath("torus-seam-patch.json"));
    const study = json.data?.convergence;
    expect(study).toMatchObject({
      scope: "chart-bounds", seam: { axis: "u", start, end, period: 2 * Math.PI },
      domain: { kind: "parameter", u: { min: start, max: end + 2 * Math.PI }, v: { min: vMin, max: vMax } },
    });
    expect(study?.rows.map(row => row.resolution)).toEqual([16, 32, 64]);
    for (const row of study!.rows) {
      const cells = row.resolution ** 2;
      expect(row.coverage).toEqual({ requested: cells, chart: cells, curvature: cells, mesh: cells });
      expect(row.meshTriangles).toBe(2 * cells);
    }
    const finest = study!.rows[2];
    expect(Math.abs(finest.measured.area! / 1.029435285661655 - 1)).toBeLessThan(0.001);
    expect(Math.abs(finest.measured.gaussian! / (Math.PI / 3) - 1)).toBeLessThan(0.001);
    const check = study?.patchGaussBonnet;
    if (check?.status !== "measured") throw new Error("Missing exported disk check");
    expect(check.expected).toBe(2 * Math.PI);
    expect(check.edgeTerms.vMin).toBeCloseTo(-Math.PI / 6, 12);
    expect(check.edgeTerms.vMax).toBeCloseTo(-Math.PI / 6, 12);
    expect([check.edgeTerms.uEnd, check.edgeTerms.uStart]).toEqual([0, 0]);
    expect(check.cornerTurns).toEqual(Array(4).fill(Math.PI / 2));
    expect(Math.abs(check.residuals[2]!)).toBeLessThan(5e-5);
    await expect(report.getByTestId("surface-patch-gauss-bonnet")).toHaveText(boundaryText, { useInnerText: true });

    await report.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByTestId("surface-saved-result-message")).toContainText("Exact Surface snapshot saved");
    await expect(page.getByTestId("surface-snapshot-storage-busy")).toHaveCount(0);
    const [saved] = await readSurfaceSnapshotFixtures(page);
    expect(JSON.parse(JSON.parse(saved.snapshot).body).report.convergence).toEqual(study);

    const profile = ctx.profileDir;
    await ctx.app.close();
    ctx = await launchSurfaceApp({}, profile);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    await selectSurfaceFamily(ctx.page, "implicit");
    await ctx.page.getByRole("button", { name: /^Edit custom f\(x,y,z\)$/i }).first().click();
    const tabs = ctx.page.getByRole("button", { name: /^Show Scene\/Object tabs$/i }).first();
    if (await tabs.isVisible()) await tabs.click();
    await ctx.page.getByTestId("surfaces-left-tab-analysis").click();
    await ctx.page.getByTestId("surface-saved-results").locator(":scope > summary").click();
    const workerUrls: string[] = [];
    ctx.page.on("worker", worker => workerUrls.push(worker.url()));
    await ctx.page.context().setOffline(true);
    await ctx.page.getByTestId("surface-saved-result").getByRole("button", { name: "Inspect saved result", exact: true }).click();
    const recorded = ctx.page.getByTestId("surface-saved-convergence");
    await recorded.getByText("Recorded convergence", { exact: true }).click();
    await expect(recorded.getByTestId("surface-convergence-patch-bounds")).toHaveText(boundsText);
    await expect(recorded.getByTestId("surface-convergence-area").locator("td strong").last()).toHaveText(finest.measured.area!.toPrecision(6));
    await expect(recorded.getByTestId("surface-convergence-gaussian").locator("td strong").last()).toHaveText(finest.measured.gaussian!.toPrecision(6));
    await expect(recorded.getByTestId("surface-patch-gauss-bonnet")).toHaveText(boundaryText, { useInnerText: true });
    await expect(recorded.getByTestId("surface-patch-gauss-bonnet-residual").getByRole("cell").last()).toHaveText(check.residuals[2]!.toPrecision(6));
    expect(workerUrls.filter(url => /surfaceConvergenceWorker/.test(url))).toEqual([]);
    expect(await readSurfaceSnapshotFixtures(ctx.page)).toEqual([saved]);
  } finally { await closeSurfaceApp(ctx); }
});

test("Surface measures, bakes, and cold-reopens the inner Torus patch across the v seam", async () => {
  test.setTimeout(300_000);
  const env = { MATH3D_SKIP_AUTOSAVE_RECOVERY: "1" };
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp(env);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    const { page } = ctx;
    await openParametricSurface(page);
    const convergence = await openIntegrals(page);
    const initial = await enterBounds(convergence, [0, Math.PI / 2, -0.5, 0.5]);
    const cross = (form: Locator) => form.getByRole("checkbox", { name: "Cross v seam", exact: true });
    await expect(cross(initial)).toBeDisabled();
    await expect(cross(initial)).toHaveAccessibleDescription("Crossing the v seam requires a full-turn Torus v domain.");

    const editor = await openSamplingEditor(page);
    await editor.getByRole("spinbutton", { name: "V min", exact: true }).fill(String(-Math.PI));
    await editor.getByRole("spinbutton", { name: "V max", exact: true }).fill(String(Math.PI));
    await editor.getByRole("button", { name: "Close", exact: true }).click();
    const form = await enterBounds(convergence, [0, Math.PI / 2, -0.5, 0.5]);
    const start = 5 * Math.PI / 6, end = -5 * Math.PI / 6;
    await cross(form).check();
    await form.getByRole("spinbutton", { name: "v start", exact: true }).fill(String(start));
    await form.getByRole("spinbutton", { name: "v end", exact: true }).fill(String(end));
    await form.getByRole("button", { name: "Measure patch", exact: true }).click();
    const boundsText = "u [0, " + Math.PI / 2 + "] · v start " + start + " → end " + end + " (crosses v seam)";
    await expect(convergence.getByTestId("surface-convergence-patch-bounds")).toHaveText(boundsText, { timeout: 60_000 });
    const finestText = (view: Locator, quantity: string) => view.getByTestId("surface-convergence-" + quantity).locator("td strong").last().innerText();
    const area = await finestText(convergence, "area"), gaussian = await finestText(convergence, "gaussian");
    expect(Math.abs(Number(area) - 0.7587547650950344)).toBeLessThan(5e-5);
    expect(Math.abs(Number(gaussian) + Math.PI / 2)).toBeLessThan(5e-5);
    await convergence.getByRole("button", { name: "Bake patch and open in Mesh", exact: true }).click();
    const source = page.getByTestId("surface-mesh-source-handoff");
    await expect(source.getByTestId("surface-mesh-patch-bounds")).toHaveText(boundsText + " · 64 intervals per axis");
    await page.getByTestId("shared-inspector-tab-diagnostics").click();
    await expect(page.getByTestId("mesh-topology-indexed-source")).toContainText("Boundary edges 256 · Boundary loops 1 · Non-manifold edges 0 · Components 1");
    await source.getByRole("button", { name: "Open Surface Source", exact: true }).click();
    await openIntegrals(page);
    await page.getByTestId("surface-analysis-open-report").click();
    const report = page.getByTestId("surface-analysis-report");
    const json = await exportReport(ctx, report, test.info().outputPath("torus-v-seam.json"));
    expect(json.data?.convergence?.seam).toEqual({ axis: "v", start, end, period: 2 * Math.PI });
    await report.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByTestId("surface-saved-result-message")).toContainText("Exact Surface snapshot saved");
    const profile = ctx.profileDir;
    await ctx.app.close();

    ctx = await launchSurfaceApp(env, profile);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    const workerUrls: string[] = [];
    ctx.page.on("worker", worker => workerUrls.push(worker.url()));
    const list = await openSavedResultsOnImplicit(ctx.page);
    await list.getByRole("button", { name: "Inspect saved result", exact: true }).click();
    const recorded = ctx.page.getByTestId("surface-saved-convergence");
    await recorded.getByText("Recorded convergence", { exact: true }).click();
    await expect(recorded.getByTestId("surface-convergence-patch-bounds")).toHaveText(boundsText);
    expect(await finestText(recorded, "area")).toBe(area);
    expect(await finestText(recorded, "gaussian")).toBe(gaussian);
    await recorded.getByRole("button", { name: "Open recorded mesh in Mesh", exact: true }).click();
    await expect(ctx.page.getByTestId("surface-mesh-patch-bounds")).toHaveText(boundsText + " · 64 intervals per axis");
    await ctx.page.getByTestId("shared-inspector-tab-diagnostics").click();
    await expect(ctx.page.getByTestId("mesh-topology-indexed-source")).toContainText("Boundary edges 256 · Boundary loops 1 · Non-manifold edges 0 · Components 1");
    expect(workerUrls.filter(url => /surfaceConvergenceWorker/.test(url))).toEqual([]);
  } finally { await closeSurfaceApp(ctx); }
});

test("Surface bakes a full-turn Torus band with two rims and keeps a nearly full turn open", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    const { page } = ctx;
    await openParametricSurface(page);
    const convergence = await openIntegrals(page);
    const identity = await page.getByTestId("surface-analysis-contract-identity").innerText();
    const revision = (await page.getByTestId("surface-representation-source").innerText()).match(/revision (\d+)/)?.[1];
    expect(revision).toBeDefined();
    const vMin = -Math.PI / 6, vMax = Math.PI / 6;
    const cases = [
      { end: Math.PI, vertices: 4160, edges: 12352, boundaryEdges: 128, loops: 2, stitched: " · u seam stitched" },
      { end: Math.PI - 0.001, vertices: 4225, edges: 12416, boundaryEdges: 256, loops: 1, stitched: "" },
    ];
    const workerUrls: string[] = [];
    page.on("worker", worker => workerUrls.push(worker.url()));
    for (const fixture of cases) {
      const form = await enterBounds(convergence, [-Math.PI, fixture.end, vMin, vMax]);
      await form.getByRole("button", { name: "Measure patch", exact: true }).click();
      const bounds = `u [${-Math.PI}, ${fixture.end}] · v [${vMin}, ${vMax}]`;
      await expect(convergence.getByTestId("surface-convergence-patch-bounds")).toHaveText(bounds);
      const area = convergence.getByTestId("surface-convergence-meshArea").locator("td strong").last();
      const measuredArea = await area.innerText();
      if (fixture.loops === 2) expect(Math.abs(Number(measuredArea) - 6.17339074457412)).toBeLessThan(1e-6);
      workerUrls.length = 0;
      await convergence.getByRole("button", { name: "Bake patch and open in Mesh", exact: true }).click();
      const source = page.getByTestId("surface-mesh-source-handoff");
      await expect(source).toContainText(`Torus · source revision ${revision}`);
      await expect(source.getByTestId("surface-mesh-patch-bounds")).toHaveText(
        `${bounds} · 64 intervals per axis${fixture.stitched}`,
      );

      await page.getByTestId("shared-inspector-tab-diagnostics").click();
      const indexed = page.getByTestId("mesh-topology-indexed-source");
      await expect(indexed).toContainText(`Vertices ${fixture.vertices} · Faces 8192 · Edges ${fixture.edges}`);
      await expect(indexed).toContainText(`Boundary edges ${fixture.boundaryEdges} · Boundary loops ${fixture.loops} · Non-manifold edges 0 · Components 1`);
      await expect(indexed).toContainText("Closed no · Watertight no");
      await source.getByRole("button", { name: "Open Surface Source", exact: true }).click();
      await openIntegrals(page);
      await expect(page.getByTestId("surface-analysis-contract-identity")).toHaveText(identity);
      await expect(convergence.getByTestId("surface-convergence-patch-bounds")).toHaveText(bounds);
      await expect(area).toHaveText(measuredArea);
      expect(workerUrls.filter(url => /surfaceConvergenceWorker/.test(url))).toEqual([]);
    }
  } finally { await closeSurfaceApp(ctx); }
});

test("Surface probes Torus rims as boundaries and reports only certified seams", async () => {
  test.setTimeout(240_000);
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    const { page } = ctx;
    await openParametricSurface(page);
    const workerUrls: string[] = [];
    page.on("worker", worker => workerUrls.push(worker.url()));

    // The full-u band has 64 vertices per row. The open patch has 65.
    const fixtures = [
      { bounds: [-Math.PI, Math.PI, -1, 1], seams: "u", u: -Math.PI,
        picks: [{ vertex: 0, v: -1 }, { vertex: 64 * 64, v: 1 }] },
      { bounds: [-0.5, 0.5, -1, 1], seams: "none", u: 0.5,
        picks: [{ vertex: 32 * 65 + 64, v: 0 }] },
    ];
    for (const fixture of fixtures) {
      if (fixture.seams === "none") {
        const editor = await openSamplingEditor(page);
        await editor.getByRole("spinbutton", { name: "U min", exact: true }).fill("-0.5");
        await editor.getByRole("spinbutton", { name: "U max", exact: true }).fill("0.5");
        await editor.getByRole("button", { name: "Close", exact: true }).click();
      }
      await page.getByTestId("surfaces-left-tab-analysis").click();
      await page.getByTestId("surface-computation-chart-diagnostics").click();
      await page.getByTestId("surface-chart-compute-button").click();
      await expect(page.getByTestId("surface-chart-result")).toContainText(`Periodic seams: ${fixture.seams} ·`);

      const convergence = await openIntegrals(page);
      const form = await enterBounds(convergence, fixture.bounds);
      await form.getByRole("button", { name: "Measure patch", exact: true }).click();
      const bake = convergence.getByRole("button", { name: "Bake patch and open in Mesh", exact: true });
      await expect(bake).toBeEnabled();
      workerUrls.length = 0;
      for (const { vertex, v } of fixture.picks) {
        await bake.click();
        await page.getByTestId("mesh-workspace-left-tab-topology").click();
        await page.getByTestId("mesh-topology-compact-pick-vertex").click();
        const advanced = page.getByTestId("mesh-topology-advanced-ids").first();
        if (await advanced.getAttribute("open") === null) await advanced.locator("summary").click();
        const vertexId = advanced.getByLabel("Advanced vertex id");
        await vertexId.fill("1");
        await vertexId.fill(String(vertex));
        await page.getByTestId("mesh-workspace-left-tab-analyze").click();
        await page.getByTestId("surface-mesh-source-handoff")
          .getByRole("button", { name: "Probe selected vertex on Surface", exact: true }).click();

        const probe = page.getByTestId("surface-local-probe-result");
        const json = await captureDownload(ctx, probe.getByRole("button", { name: "Export JSON", exact: true }),
          test.info().outputPath(`torus-edge-${vertex}.json`));
        const evidence = JSON.parse(json);
        const cosV = Math.cos(v);
        const radius = 1.4 + 0.5 * cosV;
        const expected = [radius * Math.cos(fixture.u), radius * Math.sin(fixture.u), 0.5 * Math.sin(v)];
        expect(evidence.probe.domainCoordinate).toEqual({ kind: "uv", u: fixture.u, v });
        expected.forEach((coordinate, axis) => expect(evidence.probe.position[axis]).toBeCloseTo(coordinate, 8));
        expect(Math.abs(evidence.probe.gaussianCurvature - cosV / (0.5 * radius))).toBeLessThan(1e-4);
        await openIntegrals(page);
      }
      expect(workerUrls.filter(url => /surfaceConvergenceWorker/.test(url))).toEqual([]);
    }
  } finally { await closeSurfaceApp(ctx); }
});

test("Mesh probes an exact live-baked Torus vertex and withholds edited or stale handoffs", async () => {
  test.setTimeout(240_000);
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp({ MATH3D_E2E: "1", MATH3D_SKIP_AUTOSAVE_RECOVERY: "1" });
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    const { page } = ctx;
    await openParametricSurface(page);
    await setDisplaySampling(page, 30);
    const convergence = await openIntegrals(page);
    const sourceIdentity = await page.getByTestId("surface-analysis-contract-identity").innerText();
    const form = await enterBounds(convergence, [-Math.PI, Math.PI, -Math.PI / 6, Math.PI / 6]);
    await form.getByRole("button", { name: "Measure patch", exact: true }).click();
    const bake = convergence.getByRole("button", { name: "Bake patch and open in Mesh", exact: true });
    const handoff = page.getByTestId("surface-mesh-source-handoff");
    const probeVertex = handoff.getByRole("button", { name: "Probe selected vertex on Surface", exact: true });
    await expect(bake).toBeEnabled();

    const workerUrls: string[] = [];
    page.on("worker", worker => workerUrls.push(worker.url()));
    await bake.click();
    await expect(handoff).toContainText("64 intervals per axis · u seam stitched");

    const topology = page.getByTestId("mesh-workspace-left-tab-topology");
    const analyze = page.getByTestId("mesh-workspace-left-tab-analyze");
    await topology.click();
    const advanced = page.getByTestId("mesh-topology-advanced-ids").first();
    if (await advanced.getAttribute("open") === null) await advanced.locator("summary").click();
    await page.getByTestId("mesh-topology-compact-pick-face").click();
    await analyze.click();
    await expect(probeVertex).toBeDisabled();
    await expect(probeVertex).toHaveAccessibleDescription("Select a mesh vertex to probe its chart coordinates.");

    await topology.click();
    await page.getByTestId("mesh-topology-compact-pick-vertex").click();
    if (await advanced.getAttribute("open") === null) await advanced.locator("summary").click();
    const vertexId = advanced.getByLabel("Advanced vertex id");
    await vertexId.fill("1");
    await vertexId.fill("0");
    await analyze.click();
    await expect(probeVertex).toBeEnabled();
    await probeVertex.click();

    await expect(page.getByTestId("surface-analysis-contract-identity")).toHaveText(sourceIdentity);
    const probe = page.getByTestId("surface-local-probe-result");
    await expect(probe).toContainText(/K \/ H:\s*0\.\d+/);
    const json = await captureDownload(ctx, probe.getByRole("button", { name: "Export JSON", exact: true }),
      test.info().outputPath("torus-baked-vertex-probe.json"));
    const evidence = JSON.parse(json);
    expect(evidence.source.identity).toMatchObject({
      surfaceId: "param:torus", surfaceRevision: Number(sourceIdentity.match(/revision (\d+)/)?.[1]),
    });
    expect(evidence.result.method).toBe("numerical-derivatives");
    expect(evidence.probe.domainCoordinate).toEqual({ kind: "uv", u: -Math.PI, v: -Math.PI / 6 });
    expect(evidence.probe.position[0]).toBeCloseTo(-1.8330127018922193, 10);
    expect(evidence.probe.position[1]).toBeCloseTo(0, 10);
    expect(evidence.probe.position[2]).toBeCloseTo(-0.25, 10);
    expect(Math.abs(evidence.probe.gaussianCurvature - 0.9449202429316944)).toBeLessThan(1e-4);
    await page.keyboard.press("Escape");
    await expect(probe).toHaveCount(0);

    await openIntegrals(page);
    await bake.click();
    const before = await meshBufferBytes(page);
    await topology.click();
    await page.getByTestId("mesh-topology-compact-pick-face").click();
    if (await advanced.getAttribute("open") === null) await advanced.locator("summary").click();
    const faceId = advanced.getByLabel("Advanced face id");
    await faceId.fill("1");
    await faceId.fill("0");
    await page.getByRole("button", { name: "Subdivide Face", exact: true }).filter({ visible: true }).first().click();
    await expect.poll(async () => (await meshBufferBytes(page)).revision).toBeGreaterThan(before.revision);
    await page.getByTestId("mesh-topology-compact-pick-vertex").click();
    await analyze.click();
    await expect(probeVertex).toBeDisabled();
    await expect(probeVertex).toHaveAccessibleDescription("The active Mesh differs from the original patch.");

    await handoff.getByRole("button", { name: "Open Surface Source", exact: true }).click();
    await setDisplaySampling(page, 28);
    await expect(page.getByTestId("surface-analysis-contract-identity")).not.toHaveText(sourceIdentity);
    await page.getByTestId("surface-derived-mesh-record").selectOption({ label: "Torus · measured chart patch · frozen-snapshot" });
    await page.getByTestId("surface-derived-mesh-open-analysis").click();
    await expect(probeVertex).toBeDisabled();
    await expect(probeVertex).toHaveAccessibleDescription("The Torus source revision has changed. Bake the patch again to probe its vertices.");
    expect(workerUrls.filter(url => /surfaceConvergenceWorker/.test(url))).toEqual([]);
  } finally { await closeSurfaceApp(ctx); }
});

test("Surface bakes a measured custom patch from a restored document and returns to its study", async () => {
  test.setTimeout(480_000);
  const env = { MATH3D_SKIP_AUTOSAVE_RECOVERY: "1" };
  const core: typeof import("@math3d/core") = require(resolve("packages/core/src/index.ts"));
  const checkpoint = core.createSurfaceDocument({
    stableKey: "measured-custom-patch", metadata: { title: "Calibrated tilted plane" },
    source: {
      representation: "parametric", definition: { familyId: "custom", expressions: { x: "u", y: "v", z: "u+2*v" } },
      domain: { kind: "parameter", u: { min: 0, max: 1, periodic: false }, v: { min: 0, max: 1, periodic: false } },
      parameters: {}, units: { length: "m" }, orientation: { sign: 1 }, branchPolicy: null,
    },
  });
  const workspace = core.createMixedWorkspaceDocument({
    entries: [{ module: "surface", checkpoint, expected: checkpoint.identity, replay: null }],
    activeDocumentIds: [checkpoint.identity.id], results: [], artifacts: [], relations: [], constructions: [], committedSelection: null,
  });
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp(env);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.evaluate(serialized => localStorage.setItem("math3d.mixed-workspace.v1", serialized), core.serializeMixedWorkspaceDocument(workspace));
    const toggle = page.getByTestId("kernel-workspace-toggle");
    await toggle.click();
    await page.getByTestId("kernel-workspace-reopen").click();
    await expect(page.getByTestId("kernel-workspace-message")).toContainText("Reopened and replay-verified");
    await page.getByTestId("kernel-workspace-entry-surface").filter({ hasText: checkpoint.identity.id }).getByRole("button").click();
    await toggle.click();

    const convergence = await openIntegrals(page);
    const identity = page.getByTestId("surface-analysis-contract-identity");
    const sourceIdentity = ["parametric", "revision " + checkpoint.identity.revision, checkpoint.identity.id].join(" · ");
    await expect(identity).toHaveText(sourceIdentity);
    const form = await enterBounds(convergence, [0.25, 0.75, 0.2, 0.6]);
    const bake = convergence.getByRole("button", { name: "Bake patch and open in Mesh", exact: true });
    await form.getByRole("button", { name: "Measure patch", exact: true }).click();
    const meshArea = convergence.getByTestId("surface-convergence-meshArea").locator("td strong").last();
    await expect(meshArea).toHaveText("0.489898", { timeout: 60_000 });
    await expect(bake).toBeEnabled();
    await expect(convergence.getByTestId("surface-convergence-meshArea").locator("th small")).toHaveText("m²");
    const convergenceJobs: string[] = [];
    page.on("worker", worker => { if (/surfaceConvergenceWorker/.test(worker.url())) convergenceJobs.push(worker.url()); });

    await bake.click();
    const source = page.getByTestId("surface-mesh-source-handoff");
    await expect(source).toContainText("Calibrated tilted plane · source revision " + checkpoint.identity.revision);
    await expect(source).toContainText(/frozen-snapshot · mesh revision \d+ · m ·/);
    await expect(source.getByTestId("surface-mesh-patch-bounds")).toHaveText("u [0.25, 0.75] · v [0.2, 0.6] · 64 intervals per axis");
    await page.getByTestId("shared-inspector-tab-diagnostics").click();
    const indexed = page.getByTestId("mesh-topology-indexed-source");
    await expect(indexed).toContainText("Vertices 4225 · Faces 8192 · Edges 12416");
    await expect(indexed).toContainText("Boundary edges 256 · Boundary loops 1 · Non-manifold edges 0 · Components 1");

    const buffers = await meshBufferBytes(page);
    const positions = Buffer.from(buffers.positions, "base64");
    const indices = Buffer.from(buffers.indices, "base64");
    const coordinate = (vertex: number, axis: number) => positions.readFloatLE((vertex * 3 + axis) * 4);
    let bakedArea = 0;
    for (let offset = 0; offset < indices.byteLength; offset += 12) {
      const a = indices.readUInt32LE(offset), b = indices.readUInt32LE(offset + 4), c = indices.readUInt32LE(offset + 8);
      const [x, y, z] = [0, 1, 2].map(axis => coordinate(b, axis) - coordinate(a, axis));
      const [u, v, w] = [0, 1, 2].map(axis => coordinate(c, axis) - coordinate(a, axis));
      bakedArea += 0.5 * Math.hypot(y * w - z * v, z * u - x * w, x * v - y * u);
    }
    expect(Math.abs(bakedArea - 0.2 * Math.sqrt(6))).toBeLessThan(1e-6);

    await source.getByRole("button", { name: "Open Surface Source", exact: true }).click();
    await openIntegrals(page);
    await expect(identity).toHaveText(sourceIdentity);
    await expect(meshArea).toHaveText("0.489898");
    await expect(convergence.getByTestId("surface-convergence-patch-bounds")).toHaveText("u [0.25, 0.75] · v [0.2, 0.6]");
    await expect(bake).toBeEnabled();
    expect(convergenceJobs).toEqual([]);

    await page.getByTestId("surface-analysis-open-report").click();
    const report = page.getByTestId("surface-analysis-report");
    const exported = await exportReport(ctx, report, test.info().outputPath("custom-measured-patch.json"));
    expect(exported.source.identity.surfaceId).toBe(checkpoint.identity.id);
    expect(exported.data?.convergence?.areaQualification).toBe("offset-checked");
    await report.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByTestId("surface-saved-result-message")).toContainText("Exact Surface snapshot saved");
    const [saved] = await readSurfaceSnapshotFixtures(page);
    const archive = JSON.parse(JSON.parse(saved.snapshot).body);
    expect(archive.report.convergence).toEqual(exported.data?.convergence);
    expect(archive.report.recordedPatchMesh).toMatchObject({
      positions: { bytes: buffers.positions }, indices: { bytes: buffers.indices },
    });
    await page.getByTestId("surface-report-viewer-bar").getByRole("button", { name: "Close report", exact: true }).click();

    const z = page.getByTestId("project-surface-z");
    await z.fill("1-cos(256*pi*u)");
    await expect(convergence.getByRole("status")).toContainText("previous source revision");
    await expect(bake).toHaveCount(0);
    const full = await enterBounds(convergence, [0, 1, 0, 1]);
    await full.getByRole("button", { name: "Measure patch", exact: true }).click();
    await expect(convergence.getByTestId("surface-convergence-area-qualification")).toContainText("Surface area unresolved", { timeout: 60_000 });
    await expect(bake).toHaveCount(0);

    await page.getByTestId("project-surface-y").fill("0");
    await z.fill("0");
    const degenerate = await enterBounds(convergence, [0, 1, 0, 1]);
    await degenerate.getByRole("button", { name: "Measure patch", exact: true }).click();
    await expect(meshArea).toHaveText("—", { timeout: 60_000 });
    await expect(bake).toHaveCount(0);

    await page.getByTestId("project-surface-y").fill("v");
    await z.fill("2*u+2*v");
    const edited = await enterBounds(convergence, [0.25, 0.75, 0.2, 0.6]);
    await edited.getByRole("button", { name: "Measure patch", exact: true }).click();
    await expect(meshArea).toHaveText("0.600000", { timeout: 60_000 });
    await expect(bake).toBeEnabled();

    const profile = ctx.profileDir;
    await ctx.app.close();
    ctx = await launchSurfaceApp(env, profile);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    const watchStudies = (page: Page) => {
      const jobs: string[] = [];
      page.on("worker", worker => { if (/surfaceConvergenceWorker/.test(worker.url())) jobs.push(worker.url()); });
      return jobs;
    };
    const restartJobs = watchStudies(ctx.page);
    const savedList = await openSavedResultsOnImplicit(ctx.page);
    await savedList.getByRole("button", { name: "Inspect saved result", exact: true }).click();
    const portablePath = test.info().outputPath("custom-measured-patch-portable.json");
    const portable = await captureDownload(ctx, ctx.page.getByRole("button", { name: "Export portable snapshot", exact: true }), portablePath);
    const recordedCsv = (app: LaunchedSurfaceApp, name: string) => captureDownload(app,
      app.page.getByTestId("surface-saved-convergence").getByRole("button", { name: "Download convergence CSV", exact: true }),
      test.info().outputPath(name));
    const openVerifiedPatch = async (app: LaunchedSurfaceApp, name: string) => {
      const recorded = app.page.getByTestId("surface-saved-convergence");
      await recorded.getByText("Recorded convergence", { exact: true }).click();
      const open = recorded.getByRole("button", { name: "Open recorded mesh in Mesh", exact: true });
      await expect(open).toBeDisabled();
      await recorded.getByRole("button", { name: "Verify recorded mesh", exact: true }).click();
      const verification = recorded.getByTestId("surface-recorded-mesh-verification");
      await expect(verification).toContainText("Recorded mesh verified");
      const area = Number((await verification.innerText()).match(/triangle area ([\d.]+)/)?.[1]);
      expect(Math.abs(area - 0.2 * Math.sqrt(6))).toBeLessThan(1e-6);
      const csv = await recordedCsv(app, name);
      await open.click();
      await expect(app.page.getByTestId("surface-mesh-source-handoff")).toContainText("source revision " + checkpoint.identity.revision);
      expect(await meshBufferBytes(app.page)).toMatchObject({ positions: buffers.positions, indices: buffers.indices });
      return csv;
    };
    const restartedCsv = await openVerifiedPatch(ctx, "custom-restarted.csv");
    expect(restartJobs).toEqual([]);
    await closeSurfaceApp(ctx); ctx = null;

    ctx = await launchSurfaceApp(env);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    const importJobs = watchStudies(ctx.page);
    await openSavedResultsOnImplicit(ctx.page);
    await ctx.page.getByLabel("Import Surface snapshot", { exact: true }).setInputFiles(portablePath);
    await expect(ctx.page.getByTestId("surface-saved-result-message")).toContainText("Portable Surface snapshot imported");
    expect(await openVerifiedPatch(ctx, "custom-imported.csv")).toBe(restartedCsv);
    const original = await meshBufferBytes(ctx.page);
    await ctx.page.getByTestId("mesh-workspace-left-tab-topology").click();
    await ctx.page.getByTestId("mesh-topology-compact-pick-face").click();
    const faceIds = ctx.page.getByTestId("mesh-topology-advanced-ids").first();
    if (await faceIds.getAttribute("open") === null) await faceIds.locator("summary").click();
    const faceId = faceIds.getByLabel("Advanced face id");
    await faceId.fill("1");
    await faceId.fill("0");
    await ctx.page.getByRole("button", { name: "Subdivide Face", exact: true }).filter({ visible: true }).first().click();
    await expect.poll(async () => (await meshBufferBytes(ctx!.page)).revision).toBeGreaterThan(original.revision);
    expect((await meshBufferBytes(ctx.page)).indices).not.toBe(original.indices);
    await ctx.page.getByTestId("mesh-workspace-left-tab-analyze").click();
    await ctx.page.getByRole("button", { name: "Back to Surface", exact: true }).click();
    expect((await readSurfaceSnapshotFixtures(ctx.page)).map(entry => entry.snapshot)).toEqual([saved.snapshot]);

    await ctx.page.getByTestId("surfaces-left-tab-analysis").click();
    const importedList = ctx.page.getByTestId("surface-saved-results");
    if (await importedList.getAttribute("open") === null) await importedList.locator(":scope > summary").click();
    const tampered = rewritePortableMeshBuffer(portable, "positions", (bytes, little) => {
      if (little) bytes.writeFloatLE(bytes.readFloatLE(8) + 0.25, 8);
      else bytes.writeFloatBE(bytes.readFloatBE(8) + 0.25, 8);
    });
    await ctx.page.getByLabel("Import Surface snapshot", { exact: true }).setInputFiles({
      name: "altered-custom-patch.json", mimeType: "application/json", buffer: tampered,
    });
    const alteredSnapshot = JSON.parse(tampered.toString()).snapshot;
    await expect.poll(async () => (await readSurfaceSnapshotFixtures(ctx!.page)).map(entry => entry.snapshot))
      .toEqual(expect.arrayContaining([saved.snapshot, alteredSnapshot]));
    const recorded = ctx.page.getByTestId("surface-saved-convergence");
    await recorded.getByText("Recorded convergence", { exact: true }).click();
    await recorded.getByRole("button", { name: "Verify recorded mesh", exact: true }).click();
    await expect(recorded.getByTestId("surface-recorded-mesh-verification")).toContainText("Vertex position disagrees with the recorded formula chart at vertex 0.");
    await expect(recorded.getByRole("button", { name: "Open recorded mesh in Mesh", exact: true })).toBeDisabled();
    await expect(ctx.page.getByTestId("surface-mesh-source-handoff")).toHaveCount(0);
    expect(await recordedCsv(ctx, "custom-tampered.csv")).toBe(restartedCsv);
    expect(importJobs).toEqual([]);
  } finally { await closeSurfaceApp(ctx); }
});

test("Surface bakes the measured Torus seam patch as one open Mesh and returns to the study", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    const { page } = ctx;
    await openParametricSurface(page);
    const convergence = await openIntegrals(page);
    const vMin = -Math.PI / 6, vMax = Math.PI / 6;
    const start = 5 * Math.PI / 6, end = -5 * Math.PI / 6;
    const form = await enterBounds(convergence, [start, end, vMin, vMax], true);
    const bake = convergence.getByRole("button", { name: "Bake patch and open in Mesh", exact: true });
    await form.getByRole("button", { name: "Measure patch", exact: true }).click();
    await expect(bake).toBeEnabled();
    const identity = await page.getByTestId("surface-analysis-contract-identity").innerText();
    const area = convergence.getByTestId("surface-convergence-meshArea").locator("td strong").last();
    const measuredArea = await area.innerText();
    expect(Number(measuredArea)).toBeCloseTo(1.0294035257941059, 5);
    const workerUrls: string[] = [];
    page.on("worker", worker => workerUrls.push(worker.url()));
    await bake.click();
    const source = page.getByTestId("surface-mesh-source-handoff");
    await expect(source).toBeVisible();
    await expect(source).toContainText("frozen-snapshot");
    await expect(source.getByTestId("surface-mesh-patch-bounds")).toHaveText(
      `u start ${start} → end ${end} (crosses u seam) · v [${vMin}, ${vMax}] · 64 intervals per axis`,
    );

    await page.getByTestId("shared-inspector-tab-diagnostics").click();
    const indexed = page.getByTestId("mesh-topology-indexed-source");
    await expect(indexed).toContainText("Vertices 4225 · Faces 8192 · Edges 12416");
    await expect(indexed).toContainText("Boundary edges 256 · Boundary loops 1 · Non-manifold edges 0 · Components 1");
    await expect(indexed).toContainText("Closed no · Watertight no");
    await source.getByRole("button", { name: "Open Surface Source", exact: true }).click();
    await openIntegrals(page);
    await expect(page.getByTestId("surface-analysis-contract-identity")).toHaveText(identity);
    await expect(area).toHaveText(measuredArea);
    expect(workerUrls.filter(url => /surfaceConvergenceWorker/.test(url))).toEqual([]);

    const editor = await openSamplingEditor(page);
    await editor.getByRole("spinbutton", { name: "U max", exact: true }).fill("3");
    await editor.getByRole("button", { name: "Close", exact: true }).click();
    await expect(convergence.getByRole("status")).toContainText("previous source revision");
    await expect(bake).toHaveCount(0);
  } finally { await closeSurfaceApp(ctx); }
});

async function openSavedResultsOnImplicit(page: Page) {
  await selectSurfaceFamily(page, "implicit");
  await page.getByRole("button", { name: /^Edit custom f\(x,y,z\)$/i }).first().click();
  const tabs = page.getByRole("button", { name: /^Show Scene\/Object tabs$/i }).first();
  if (await tabs.isVisible()) await tabs.click();
  await page.getByTestId("surfaces-left-tab-analysis").click();
  const list = page.getByTestId("surface-saved-results");
  if (await list.getAttribute("open") === null) await list.locator(":scope > summary").click();
  return list;
}

async function meshBufferBytes(page: Page) {
  const mesh = await page.evaluate(() => {
    const source = (window as Window & { __MATH3D_E2E_MESH_TOPOLOGY_SOURCE__?: () => {
      revision: number; positions: number[]; indices: number[];
    } | null }).__MATH3D_E2E_MESH_TOPOLOGY_SOURCE__?.();
    if (!source) throw new Error("Mesh document is unavailable");
    return source;
  });
  return { revision: mesh.revision, positions: Buffer.from(Float32Array.from(mesh.positions).buffer).toString("base64"),
    indices: Buffer.from(Uint32Array.from(mesh.indices).buffer).toString("base64") };
}

type RecordedMeshBuffer = { bytes: string; endian: "LE" | "BE" };

function rewritePortableMeshBuffer(portable: string, key: "positions" | "indices",
  edit: (buffer: Buffer, littleEndian: boolean) => void) {
  const packet = JSON.parse(portable);
  const envelope = JSON.parse(packet.snapshot);
  const body = JSON.parse(envelope.body);
  const encoded = body.report.recordedPatchMesh[key] as RecordedMeshBuffer;
  const buffer = Buffer.from(encoded.bytes, "base64");
  edit(buffer, encoded.endian === "LE");
  encoded.bytes = buffer.toString("base64");
  envelope.body = JSON.stringify(body);
  // Preserve the envelope checksum to exercise the verifier with internally inconsistent evidence.
  let checksum = 2166136261;
  for (let i = 0; i < envelope.body.length; i++) checksum = Math.imul(checksum ^ envelope.body.charCodeAt(i), 16777619);
  envelope.checksum = (checksum >>> 0).toString(16).padStart(8, "0");
  packet.snapshot = JSON.stringify(envelope);
  return Buffer.from(JSON.stringify(packet));
}

test("Surface verifies the closed Torus after restart and portable import before Mesh handoff", async () => {
  test.setTimeout(360_000);
  const env = { MATH3D_E2E: "1", MATH3D_SKIP_AUTOSAVE_RECOVERY: "1" };
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    const min = -Math.PI;
    const max = Math.PI;
    ctx = await launchSurfaceApp(env);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    const { page } = ctx;
    await openParametricSurface(page);
    const editor = await openSamplingEditor(page);
    await editor.getByRole("spinbutton", { name: "V min", exact: true }).fill(String(min));
    await editor.getByRole("spinbutton", { name: "V max", exact: true }).fill(String(max));
    await editor.getByRole("button", { name: "Close", exact: true }).click();

    const convergence = await openIntegrals(page);
    const openEnd = max - 0.001;
    const openBounds = await enterBounds(convergence, [min, max, min, openEnd]);
    await openBounds.getByRole("button", { name: "Measure patch", exact: true }).click();
    await expect(convergence.getByTestId("surface-convergence-patch-bounds")).toContainText(`v [${min}, ${openEnd}]`);
    await expect(convergence.getByTestId("surface-convergence-mesh-volume")).toHaveCount(0);

    const bounds = await enterBounds(convergence, [min, max, min, max]);
    await bounds.getByRole("button", { name: "Measure patch", exact: true }).click();
    await expect(convergence.getByTestId("surface-convergence-volume-reference")).toContainText("6.908723");
    const assertVolumeRows = async (scope: Locator) => {
      const values = scope.getByTestId("surface-convergence-mesh-volume").locator("td");
      await expect.poll(async () => (await values.allTextContents()).map(Number)).toEqual([
        expect.closeTo(6.560808, 6), expect.closeTo(6.820394, 6), expect.closeTo(6.886555, 6),
      ]);
    };
    await assertVolumeRows(convergence);
    await expect(convergence.getByRole("button", { name: "Bake patch and open in Mesh", exact: true })).toBeEnabled();

    await page.getByTestId("surface-analysis-open-report").click();
    const report = page.getByTestId("surface-analysis-report");
    await report.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByTestId("surface-saved-result-message")).toContainText("Exact Surface snapshot saved");
    await expect(page.getByTestId("surface-snapshot-storage-busy")).toHaveCount(0);
    const [saved] = await readSurfaceSnapshotFixtures(page);
    const revision = (saved.identity as { surfaceRevision: number }).surfaceRevision;
    const { report: archived } = JSON.parse(JSON.parse(saved.snapshot).body);
    const recorded = archived.recordedPatchMesh;
    const exact = { positions: recorded.positions.bytes as string, indices: recorded.indices.bytes as string };
    expect(recorded).toMatchObject({ resolution: 64, stitchedU: true, stitchedV: true,
      bounds: { horizontalMin: min, horizontalMax: max, verticalMin: min, verticalMax: max } });
    expect(archived.definition.identity.surfaceRevision).toBe(revision);
    expect(archived.convergence.rows.at(-1).measured.meshArea).toBeCloseTo(27.596075521210444, 7);
    const uv = Buffer.from(recorded.parameterCoordinates.bytes, "base64");
    expect(uv.length).toBe(4096 * 16);
    const readUV = (byte: number) => recorded.parameterCoordinates.endian === "LE"
      ? uv.readDoubleLE(byte) : uv.readDoubleBE(byte);
    expect([readUV(0), readUV(8)]).toEqual([min, min]);
    expect([readUV(uv.length - 16), readUV(uv.length - 8)]).toEqual(Array(2).fill(min + 63 * (max - min) / 64));

    const captureConvergenceWorkers = (meshPage: Page) => {
      const urls: string[] = [];
      meshPage.on("worker", worker => { if (/surfaceConvergenceWorker/.test(worker.url())) urls.push(worker.url()); });
      return urls;
    };
    const assertClosedMesh = async (meshPage: Page, fromSaved: boolean) => {
      const handoff = meshPage.getByTestId("surface-mesh-source-handoff");
      await expect(handoff).toContainText(fromSaved ? "From saved Surface report" : "frozen-snapshot");
      await expect(handoff).toContainText(`Torus · source revision ${revision}`);
      await expect(handoff.getByTestId("surface-mesh-patch-bounds")).toHaveText(
        `u [${min}, ${max}] · v [${min}, ${max}] · 64 intervals per axis · u and v seams stitched`,
      );
      await meshPage.getByTestId("shared-inspector-tab-diagnostics").click();
      const indexed = meshPage.getByTestId("mesh-topology-indexed-source");
      await expect(indexed).toContainText("Vertices 4096 · Faces 8192 · Edges 12288");
      await expect(indexed).toContainText("Boundary edges 0 · Boundary loops 0 · Non-manifold edges 0 · Components 1");
      await expect(indexed).toContainText("Closed yes · Watertight yes");
      expect(await meshBufferBytes(meshPage)).toMatchObject(exact);
    };

    const liveWorkers = captureConvergenceWorkers(page);
    await report.getByRole("button", { name: "Bake patch and open in Mesh", exact: true }).click();
    await assertClosedMesh(page, false);
    const components = page.getByTestId("mesh-topology-components");
    await components.getByRole("button", { name: "Inspect components" }).click();
    await expect(components.getByTestId("mesh-component-volume")).toHaveText("Signed +6.886555 · Magnitude 6.886555 mesh units³");
    expect(liveWorkers).toEqual([]);
    const profile = ctx.profileDir;
    await ctx.app.close();

    ctx = await launchSurfaceApp(env, profile);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    const list = await openSavedResultsOnImplicit(ctx.page);
    const restartWorkers = captureConvergenceWorkers(ctx.page);
    await list.getByRole("button", { name: "Inspect saved result", exact: true }).click();
    const portablePath = test.info().outputPath("closed-torus-portable.json");
    const portable = await captureDownload(ctx, ctx.page.getByRole("button", { name: "Export portable snapshot", exact: true }), portablePath);
    const openRecordedMesh = async (savedApp: LaunchedSurfaceApp, csvName: string) => {
      const recordedConvergence = savedApp.page.getByTestId("surface-saved-convergence");
      await recordedConvergence.getByText("Recorded convergence", { exact: true }).click();
      await assertVolumeRows(recordedConvergence);
      const csv = await captureDownload(savedApp, recordedConvergence.getByRole("button", { name: "Download convergence CSV", exact: true }),
        test.info().outputPath(csvName));
      expect(csv).toContain("signed_mesh_volume,reference_volume,mesh_minus_reference_volume,relative_volume_error_percent");
      const open = recordedConvergence.getByRole("button", { name: "Open recorded mesh in Mesh", exact: true });
      await expect(open).toBeDisabled();
      await recordedConvergence.getByRole("button", { name: "Verify recorded mesh", exact: true }).click();
      await expect(recordedConvergence.getByTestId("surface-recorded-mesh-verification")).toContainText(
        /Recorded mesh verified · triangle area 27\.596075\d+ · recorded area 27\.596075\d+/,
      );
      await open.click();
      return csv;
    };
    const restoredCsv = await openRecordedMesh(ctx, "restarted-volume.csv");
    await assertClosedMesh(ctx.page, true);
    expect(restartWorkers).toEqual([]);
    expect(await readSurfaceSnapshotFixtures(ctx.page)).toEqual([saved]);
    await closeSurfaceApp(ctx); ctx = null;

    ctx = await launchSurfaceApp(env);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    await openSavedResultsOnImplicit(ctx.page);
    const importWorkers = captureConvergenceWorkers(ctx.page);
    await ctx.page.getByLabel("Import Surface snapshot", { exact: true }).setInputFiles(portablePath);
    await expect(ctx.page.getByTestId("surface-saved-result-message")).toContainText("Portable Surface snapshot imported");
    const importedCsv = await openRecordedMesh(ctx, "imported-volume.csv");
    expect(importedCsv).toBe(restoredCsv);
    await assertClosedMesh(ctx.page, true);
    expect(importWorkers).toEqual([]);
    expect((await readSurfaceSnapshotFixtures(ctx.page)).map(entry => entry.snapshot)).toEqual([saved.snapshot]);

    await ctx.page.getByRole("button", { name: "Back to Surface", exact: true }).click();
    const savedResults = ctx.page.getByTestId("surface-saved-results");
    await ctx.page.getByTestId("surfaces-left-tab-analysis").click();
    if (await savedResults.getAttribute("open") === null) await savedResults.locator(":scope > summary").click();
    const doubled = rewritePortableMeshBuffer(portable, "positions", (buffer, little) => {
      for (let offset = 0; offset < buffer.length; offset += 4) {
        if (little) buffer.writeFloatLE(buffer.readFloatLE(offset) * 2, offset);
        else buffer.writeFloatBE(buffer.readFloatBE(offset) * 2, offset);
      }
    });
    await ctx.page.getByLabel("Import Surface snapshot", { exact: true }).setInputFiles({
      name: "scaled-torus.json", mimeType: "application/json", buffer: doubled,
    });
    await expect(ctx.page.getByTestId("surface-saved-result-message")).toContainText("Portable Surface snapshot imported");
    const doubledSnapshot = JSON.parse(doubled.toString()).snapshot;
    const readFixtures = () => readSurfaceSnapshotFixtures(ctx!.page);
    await expect.poll(async () => (await readFixtures()).map(entry => entry.snapshot))
      .toEqual(expect.arrayContaining([saved.snapshot, doubledSnapshot]));
    const beforeAudit = await readFixtures();
    const inconsistent = ctx.page.getByTestId("surface-saved-convergence");
    await inconsistent.getByText("Recorded convergence", { exact: true }).click();
    await inconsistent.getByRole("button", { name: "Verify recorded mesh", exact: true }).click();
    await expect(inconsistent.getByTestId("surface-recorded-mesh-verification")).toHaveText(
      "Mesh verification failed. Vertex position disagrees with the Torus chart at vertex 0.",
    );
    await expect(inconsistent.getByRole("button", { name: "Open recorded mesh in Mesh", exact: true })).toBeDisabled();
    const csv = await captureDownload(ctx, inconsistent.getByRole("button", { name: "Download convergence CSV", exact: true }),
      test.info().outputPath("scaled-torus-reported-convergence.csv"));
    expect(csv).toContain(String(archived.convergence.rows.at(-1).measured.meshArea));
    expect(await readSurfaceSnapshotFixtures(ctx.page)).toEqual(beforeAudit);
    expect(importWorkers).toEqual([]);
  } finally { await closeSurfaceApp(ctx); }
});

test("Surface opens a byte-identical recorded Torus band after restart and portable import", async () => {
  test.setTimeout(360_000);
  const env = { MATH3D_E2E: "1", MATH3D_SKIP_AUTOSAVE_RECOVERY: "1" };
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp(env);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    await openParametricSurface(ctx.page);
    const convergence = await openIntegrals(ctx.page);
    const vMin = -Math.PI / 6, vMax = Math.PI / 6;
    const form = await enterBounds(convergence, [-Math.PI, Math.PI, vMin, vMax]);
    await form.getByRole("button", { name: "Measure patch", exact: true }).click();
    await expect(convergence.getByRole("button", { name: "Bake patch and open in Mesh", exact: true })).toBeEnabled();
    await ctx.page.getByTestId("surface-analysis-open-report").click();
    const report = ctx.page.getByTestId("surface-analysis-report");
    await report.getByRole("button", { name: "Save", exact: true }).click();
    await expect(ctx.page.getByTestId("surface-saved-result-message")).toContainText("Exact Surface snapshot saved");
    await expect(ctx.page.getByTestId("surface-snapshot-storage-busy")).toHaveCount(0);
    const [saved] = await readSurfaceSnapshotFixtures(ctx.page);
    const recorded = JSON.parse(JSON.parse(saved.snapshot).body).report.recordedPatchMesh;
    const exact = { positions: recorded.positions.bytes as string, indices: recorded.indices.bytes as string };
    expect(recorded).toMatchObject({ resolution: 64, stitchedU: true,
      bounds: { horizontalMin: -Math.PI, horizontalMax: Math.PI, verticalMin: vMin, verticalMax: vMax } });

    await report.getByRole("button", { name: "Bake patch and open in Mesh", exact: true }).click();
    await expect(ctx.page.getByTestId("surface-mesh-source-handoff")).toContainText("frozen-snapshot");
    expect(await meshBufferBytes(ctx.page)).toMatchObject(exact);
    const profile = ctx.profileDir;
    await ctx.app.close();

    const assertRecordedMesh = async (page: Page) => {
      const section = page.getByTestId("surface-saved-convergence");
      await section.getByText("Recorded convergence", { exact: true }).click();
      const workerUrls: string[] = [];
      page.on("worker", worker => workerUrls.push(worker.url()));
      await section.getByRole("button", { name: "Open recorded mesh in Mesh", exact: true }).click();
      const source = page.getByTestId("surface-mesh-source-handoff");
      await expect(source).toContainText("From saved Surface report");
      await expect(source.getByTestId("surface-mesh-probe-source-vertex")).toHaveCount(0);
      await expect(source).toContainText(`Torus · source revision ${(saved.identity as { surfaceRevision: number }).surfaceRevision}`);
      await expect(source.getByTestId("surface-mesh-patch-bounds")).toHaveText(
        `u [${-Math.PI}, ${Math.PI}] · v [${vMin}, ${vMax}] · 64 intervals per axis · u seam stitched`,
      );
      await page.getByTestId("shared-inspector-tab-diagnostics").click();
      const indexed = page.getByTestId("mesh-topology-indexed-source");
      await expect(indexed).toContainText("Vertices 4160 · Faces 8192 · Edges 12352");
      await expect(indexed).toContainText("Boundary edges 128 · Boundary loops 2 · Non-manifold edges 0 · Components 1");
      expect(await meshBufferBytes(page)).toMatchObject(exact);
      expect(workerUrls.filter(url => /surfaceConvergenceWorker/.test(url))).toEqual([]);
      return source.getByRole("button", { name: "Back to Surface", exact: true });
    };

    ctx = await launchSurfaceApp(env, profile);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    const list = await openSavedResultsOnImplicit(ctx.page);
    const identity = await ctx.page.getByTestId("surface-analysis-contract-identity").innerText();
    await list.getByRole("button", { name: "Inspect saved result", exact: true }).click();
    const portablePath = test.info().outputPath("recorded-patch-portable.json");
    const portable = await captureDownload(ctx, ctx.page.getByRole("button", { name: "Export portable snapshot", exact: true }), portablePath);
    const back = await assertRecordedMesh(ctx.page);
    await back.click();
    await expect(ctx.page.getByTestId("surface-analysis-contract-identity")).toHaveText(identity);
    expect(await readSurfaceSnapshotFixtures(ctx.page)).toEqual([saved]);
    await closeSurfaceApp(ctx); ctx = null;

    ctx = await launchSurfaceApp(env);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    await openSavedResultsOnImplicit(ctx.page);
    const importInput = ctx.page.getByLabel("Import Surface snapshot", { exact: true });
    await importInput.setInputFiles(portablePath);
    await expect(ctx.page.getByTestId("surface-saved-result-message")).toContainText("Portable Surface snapshot imported");
    const backFromCopy = await assertRecordedMesh(ctx.page);
    const before = await meshBufferBytes(ctx.page);
    await ctx.page.getByTestId("mesh-workspace-left-tab-topology").click();
    await ctx.page.getByTestId("mesh-topology-compact-pick-face").click();
    const faceIds = ctx.page.getByTestId("mesh-topology-advanced-ids").first();
    if (await faceIds.getAttribute("open") === null) await faceIds.locator("summary").click();
    const faceId = faceIds.getByLabel("Advanced face id");
    await faceId.fill("1");
    await faceId.fill("0");
    await ctx.page.getByRole("button", { name: "Subdivide Face", exact: true }).filter({ visible: true }).first().click();
    await expect.poll(async () => (await meshBufferBytes(ctx!.page)).revision).toBeGreaterThan(before.revision);
    expect((await meshBufferBytes(ctx.page)).indices).not.toBe(before.indices);
    await ctx.page.getByTestId("mesh-workspace-left-tab-analyze").click();
    await backFromCopy.click();
    const archived = await readSurfaceSnapshotFixtures(ctx.page);
    expect(archived.map(entry => entry.snapshot)).toEqual([saved.snapshot]);

    const malformed = rewritePortableMeshBuffer(portable, "indices", (indices, little) => {
      if (little) indices.writeUInt32LE(0xffffffff, 0);
      else indices.writeUInt32BE(0xffffffff, 0);
    });
    const importedList = ctx.page.getByTestId("surface-saved-results");
    await ctx.page.getByTestId("surfaces-left-tab-analysis").click();
    if (await importedList.getAttribute("open") === null) await importedList.locator(":scope > summary").click();
    await importInput.setInputFiles({ name: "malformed-grid.json", mimeType: "application/json", buffer: malformed });
    await expect(ctx.page.getByTestId("surface-saved-result-message")).toContainText("could not be imported");
    expect(await readSurfaceSnapshotFixtures(ctx.page)).toEqual(archived);
  } finally { await closeSurfaceApp(ctx); }
});

test("Surface explains why a trimmed Torus cannot cross the u seam", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    await openParametricSurface(ctx.page);
    const editor = await openSamplingEditor(ctx.page);
    await editor.getByRole("spinbutton", { name: "U min", exact: true }).fill("-2.8");
    await editor.getByRole("spinbutton", { name: "U max", exact: true }).fill("2.8");
    await editor.getByRole("button", { name: "Close", exact: true }).click();
    const convergence = await openIntegrals(ctx.page);
    const form = await enterBounds(convergence, [5 * Math.PI / 6, -5 * Math.PI / 6, -Math.PI / 6, Math.PI / 6]);
    const crossing = form.getByRole("checkbox", { name: "Cross u seam", exact: true });
    await expect(crossing).toBeDisabled();
    await expect(crossing).toHaveAccessibleDescription("Crossing the u seam requires a full-turn Torus u domain.");
    await form.getByRole("button", { name: "Measure patch", exact: true }).click();
    await expect(form.getByRole("spinbutton", { name: "u maximum", exact: true })).toHaveAttribute("aria-invalid", "true");
    await expect(convergence.getByTestId("surface-convergence-area")).toHaveCount(0);
  } finally { await closeSurfaceApp(ctx); }
});
