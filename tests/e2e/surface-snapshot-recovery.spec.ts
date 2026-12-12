import { expect, test, type Locator, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import type { SurfaceConvergenceRow } from "../../renderer/src/surfaceAnalysis/contracts";
import { closeSurfaceApp, launchSurfaceApp, openParametricSurface, openSurfaceGenerator, selectSurfaceFamily,
  setSurfaceExpression, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";
import { readSurfaceSnapshotFixtures } from "./helpers/surfaceSnapshots";

const workspaceKey = "math3d.surfaceAnalysis.workspace.v1";
type Saved = { id: string; kind: string; snapshot: string };

async function countConvergenceStarts(page: Page) {
  await page.evaluate(() => {
    const count = { starts: 0 };
    Object.assign(window, { savedConvergenceJobs: count });
    window.Worker = new Proxy(window.Worker, {
      construct(target, args, newTarget) {
        if (/surfaceConvergenceWorker/.test(String(args[0]))) count.starts++;
        return Reflect.construct(target, args, newTarget);
      },
    });
  });
  return () => page.evaluate(() => (window as Window & { savedConvergenceJobs?: { starts: number } }).savedConvergenceJobs!.starts);
}

async function expectRecordedConvergence(snapshot: Locator, expected: { scope: string; table: string; notes: string[]; warnings: string[] }) {
  const recorded = snapshot.getByTestId("surface-saved-convergence");
  await recorded.getByText("Recorded convergence", { exact: true }).press("Enter");
  await expect(recorded).toHaveAttribute("open", "");
  await expect(recorded.getByTestId("surface-convergence-scope")).toHaveText(expected.scope, { useInnerText: true });
  const table = recorded.getByRole("table", { name: "Surface convergence by resolution" });
  await expect(table).toHaveText(expected.table, { useInnerText: true });
  await expect(table.getByRole("columnheader")).toHaveText(["Intervals / axis", "16", "32", "64"]);
  for (const note of [...expected.notes, ...expected.warnings]) await expect(recorded).toContainText(note);
  await expect(recorded.getByRole("button", { name: /^Compare|Cancel$/ })).toHaveCount(0);
}

async function openRecordedRegion(convergence: Locator) {
  const region = convergence.getByTestId("surface-convergence-region");
  await expect(region.locator("canvas")).toHaveCount(0);
  await region.getByText("Recorded region", { exact: true }).press("Enter");
  const canvas = region.getByRole("img", { name: /^Recorded selected samples/ });
  await expect(canvas).toBeVisible();
  await expect(region.getByText("3.14159", { exact: true })).toHaveAttribute("title", String(Math.PI));
  await expect.poll(() => canvas.evaluate(element => {
    const plot = element as HTMLCanvasElement;
    const pixels = plot.getContext("2d")?.getImageData(0, 0, plot.width, plot.height).data;
    return pixels?.some((value, index) => index % 4 === 3 && value > 0) ?? false;
  })).toBe(true);
  return {
    axes: await canvas.getAttribute("aria-label"),
    raster: await canvas.evaluate(element => (element as HTMLCanvasElement).toDataURL()),
    bounds: await region.locator("figcaption").innerText(),
  };
}

async function downloadSurfaceReportFile(ctx: LaunchedSurfaceApp, button: Locator, path: string): Promise<Buffer> {
  await ctx.app.evaluate(({ session }, target) => {
    const download = { state: "pending" };
    Reflect.set(globalThis, "surfaceReportDownload", download);
    session.defaultSession.once("will-download", (_event, item) => {
      item.setSavePath(target);
      item.once("done", (_doneEvent, state) => { download.state = state; });
    });
  }, path);
  await button.click();
  await expect.poll(() => ctx.app.evaluate(() => Reflect.get(globalThis, "surfaceReportDownload").state)).toBe("completed");
  return readFile(path);
}

test("Surface reports and exports Mesh area for a small-scale implicit formula", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    const { page } = ctx;
    await openSurfaceGenerator(page);
    const formula = "10^(-100)*(x*x + y*y + z*z - 0.64)";
    await setSurfaceExpression(page, formula);
    await page.getByTestId("surfaces-left-tab-analysis").click();
    await page.getByTestId("surface-analysis-open-report").click();
    const report = page.getByTestId("surface-analysis-report");
    const convergence = report.getByTestId("surface-convergence");
    const starts = await countConvergenceStarts(page);
    await convergence.getByRole("button", { name: "Compare resolutions", exact: true }).click();
    await expect(convergence.getByRole("columnheader", { name: "64", exact: true })).toBeVisible();
    expect(await starts()).toBe(1);

    const jsonFile = await downloadSurfaceReportFile(ctx, report.getByRole("button", { name: "JSON", exact: true }),
      test.info().outputPath("scaled-implicit-report.json"));
    const evidence = JSON.parse(jsonFile.toString("utf8"));
    expect(evidence.source.definition.expressions.formula).toBe(formula);
    expect(evidence.data.convergence).toMatchObject({ scope: "whole", method: "implicit-isosurface" });
    const rows: SurfaceConvergenceRow[] = evidence.data.convergence.rows;
    expect(rows.map(row => row.resolution)).toEqual([16, 32, 64]);
    expect(rows[2].measured.meshArea).toBeCloseTo(4 * Math.PI * 0.64, 1);
    const csv = (await downloadSurfaceReportFile(ctx, report.getByRole("button", { name: "CSV", exact: true }),
      test.info().outputPath("scaled-implicit-report.csv"))).toString("utf8");
    const meshCells = convergence.getByTestId("surface-convergence-meshArea").getByRole("cell");
    for (const [index, row] of rows.entries()) {
      expect(row.coverage.mesh).toBe((row.resolution + 1) ** 3);
      expect(row.measured.meshArea).toBeGreaterThan(0);
      await expect(meshCells.nth(index).locator("strong")).toHaveText(row.measured.meshArea!.toPrecision(6));
      expect(csv).toContain(`"data.convergence.rows[${index}].measured.meshArea","${row.measured.meshArea}"\r\n`);
    }
  } finally { await closeSurfaceApp(ctx); }
});

test("Surface probes, curve/feature layers and complete reports survive a cold restart exactly", async () => {
  test.setTimeout(300_000);
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await ctx.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1700, 1050));
    const page = ctx.page;
    await openParametricSurface(page);
    await page.getByTestId("surfaces-left-tab-analysis").click();
    await page.getByTestId("surface-analysis-preset-local-frame").click();
    const probe = page.getByTestId("surface-local-probe-result");
    await expect(probe).toBeVisible();
    await page.getByTestId("surface-probe-angle").fill("73");
    await probe.getByRole("button", { name: "Pin probe", exact: true }).click();
    await expect.poll(() => page.evaluate(key => JSON.parse(localStorage.getItem(key)!).savedResults[0]?.snapshotArtifact, workspaceKey)).toBeTruthy();
    // Replace the live default probe while retaining the original saved angle.
    await page.getByTestId("surface-probe-angle").fill("11");

    await page.getByTestId("surface-analysis-preset-principal-flow").click();
    const curve = page.getByTestId("surface-result-layer-principal-k1");
    await expect(curve).toBeVisible();
    const recordedCurveText = await curve.innerText();
    await curve.getByRole("button", { name: "Save", exact: true }).click();
    await curve.getByRole("button", { name: "Remove", exact: true }).click();
    await expect(curve).toHaveCount(0);

    await page.getByTestId("surface-analysis-preset-feature-map").click();
    const feature = page.getByTestId("surface-result-layer-critical-point");
    await expect(feature).toBeVisible();
    await feature.getByRole("button", { name: "Save", exact: true }).click();
    await feature.getByRole("button", { name: "Remove", exact: true }).click();
    await expect(feature).toHaveCount(0);

    await page.getByTestId("surface-analysis-open-report").click();
    const report = page.getByTestId("surface-analysis-report");
    await expect(report).toBeVisible();
    const liveStarts = await countConvergenceStarts(page);
    await report.getByTestId("surface-report-overview-K").click();
    await report.getByRole("group", { name: "K sampled distribution" }).getByRole("button", { disabled: false }).last().click();
    const liveConvergence = report.getByTestId("surface-convergence");
    await liveConvergence.getByRole("button", { name: "Compare selected region", exact: true }).click();
    await expect(liveConvergence.getByTestId("surface-convergence-scope")).toContainText("Selected region snapshot");
    const liveRegion = await openRecordedRegion(liveConvergence);
    expect(await liveStarts()).toBe(1);
    const liveScope = await liveConvergence.getByTestId("surface-convergence-scope").innerText();
    const liveTable = await liveConvergence.getByRole("table", { name: "Surface convergence by resolution" }).innerText();
    await expect(report.getByTestId("surface-report-overview-H")).not.toContainText("Unavailable");
    await report.getByTestId("surface-report-overview-H").click();
    await report.getByLabel("Report curvature palette", { exact: true }).selectOption("grayscale");
    await report.getByLabel("Report curvature range", { exact: true }).selectOption("percentile");
    await report.getByRole("button", { name: "Save", exact: true }).click();
    await expect.poll(() => page.evaluate(key => JSON.parse(localStorage.getItem(key)!).savedResults.filter((item: { snapshotArtifact?: unknown }) => !!item.snapshotArtifact).length, workspaceKey)).toBe(4);
    // Metadata can become observable before the asynchronous save finishes publishing.
    // A cold-restart acceptance run must close only after the user-facing completion.
    await expect(page.getByTestId("surface-saved-result-message")).toHaveText(/^Exact Surface snapshot saved in artifact storage: Surface report/);
    await expect(page.getByTestId("surface-snapshot-storage-busy")).toHaveCount(0);
    const saved: Saved[] = await readSurfaceSnapshotFixtures(page);
    const body = (kind: string) => JSON.parse(JSON.parse(saved.find(item => item.kind === kind)!.snapshot).body);
    expect(body("surface-probe").result.payload.data.normalCurvature.angleDeg).toBe(73);
    expect(body("surface-curves").result.payload.data.layers).toHaveLength(1);
    const recordedCurve = body("surface-curves").result.payload.data.layers[0];
    expect(recordedCurveText).toContain(`${recordedCurve.statistics.curveCount} curves · ${recordedCurve.statistics.pointCount} points`);
    expect(recordedCurve.statistics.pointCount).toBe(recordedCurve.polylines.reduce((count: number, line: unknown[]) => count + line.length, 0));
    expect(body("surface-features").result.payload.data.layers[0].confidence.$surfaceArray).toBe("Float32Array");
    const savedReport = body("surface-report");
    expect(savedReport.report.curvature.gaussianCurvature.$surfaceArray).toBe("Float64Array");
    expect(savedReport.reportView).toMatchObject({ field: "H", palette: "grayscale", rangeMode: "percentile" });
    expect(savedReport.report.convergence).toMatchObject({ scope: "selection", method: "chart-midpoint" });
    const { u, v } = savedReport.report.convergence.domain;
    expect(liveRegion.axes).toContain(`u increases to the right from ${u.min} to ${u.max}`);
    expect(liveRegion.axes).toContain(`v increases upward from ${v.min} to ${v.max}`);
    expect(savedReport.report.convergence.rows.map((row: { resolution: number }) => row.resolution)).toEqual([16, 32, 64]);
    const convergenceSection = savedReport.report.sections.find((entry: { kind: string }) => entry.kind === "surface-convergence");
    const selectedSamples = Buffer.from(savedReport.report.convergence.footprint.selected.bytes, "base64")
      .reduce((count, flag) => count + Number(flag !== 0), 0);
    const recordedConvergence = {
      scope: liveScope,
      table: liveTable,
      notes: savedReport.report.convergence.notes as string[],
      warnings: convergenceSection.warnings as string[],
    };
    expect(recordedConvergence.notes.length).toBeGreaterThan(0);
    const savedMeanText = (await report.getByTestId("surface-report-overview-H").textContent())!;

    const profile = ctx.profileDir;
    await ctx.app.close();
    ctx = await launchSurfaceApp({}, profile);
    await ctx.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1700, 1050));
    // Recover while a different source is active; recovery must not switch or recompute it.
    await selectSurfaceFamily(ctx.page, "implicit");
    await ctx.page.getByRole("button", { name: /^Edit custom f\(x,y,z\)$/i }).first().click();
    const tabs = ctx.page.getByRole("button", { name: /^Show Scene\/Object tabs$/i }).first();
    if (await tabs.isVisible()) await tabs.click();
    await ctx.page.getByTestId("surfaces-left-tab-analysis").click();
    const coldStarts = await countConvergenceStarts(ctx.page);
    const identity = await ctx.page.getByTestId("surface-analysis-contract-identity").innerText();
    const restored: Saved[] = await readSurfaceSnapshotFixtures(ctx.page);
    expect(restored.map(reference => reference.id)).toEqual(saved.map(reference => reference.id));
    for (const reference of saved) expect(restored.find(entry => entry.id === reference.id)).toEqual(reference);
    await ctx.page.getByTestId("surface-saved-results").locator("summary").click();
    await ctx.page.evaluate(() => {
      const blobs = new Map<string, Blob>();
      const originalURL = URL.createObjectURL.bind(URL), originalClick = HTMLAnchorElement.prototype.click;
      URL.createObjectURL = (blob: Blob | MediaSource) => { const url = originalURL(blob); if (blob instanceof Blob) blobs.set(url, blob); return url; };
      HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
        if (this.download.startsWith("surface-snapshot-")) {
          void blobs.get(this.href)!.text().then(value => { (window as any).snapshotExport = value; });
        } else originalClick.call(this);
      };
    });
    const portable: Array<{ kind: string; text: string; snapshot: string }> = [];
    let coldCsv: Buffer | undefined;
    for (const reference of saved) {
      const row = ctx.page.getByTestId("surface-saved-result").filter({ hasText: reference.kind });
      await expect(row).toHaveAttribute("data-status", "artifact");
      if (reference.kind === "surface-report") {
        await row.getByRole("button", { name: "Back up versions", exact: true }).click();
        await row.getByTestId("surface-snapshot-backup-latest").getByRole("button", { name: "Inspect this version", exact: true }).click();
      } else {
        await row.getByRole("button", { name: "Inspect saved result", exact: true }).click();
      }
      const recovered = ctx.page.getByTestId("surface-saved-snapshot");
      await expect(recovered).toBeVisible();
      if (reference.kind === "surface-probe") await expect(recovered.getByTestId("surface-saved-probe-values")).toContainText("Angle: 73°");
      if (reference.kind === "surface-curves" || reference.kind === "surface-features") await expect(recovered.getByTestId("surface-saved-layer-values")).toBeVisible();
      if (reference.kind === "surface-report") {
        await expect(recovered.getByTestId("surface-saved-snapshot-version")).toContainText("Latest saved version");
        await expect(recovered.getByLabel("Saved report field", { exact: true })).toHaveValue("H");
        await expect(recovered.getByTestId("surface-report-overview-H")).toHaveText(savedMeanText);
        await expect(recovered.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
        await expectRecordedConvergence(recovered, recordedConvergence);
        const downloadCsv = recovered.getByRole("button", { name: "Download convergence CSV", exact: true });
        coldCsv = await downloadSurfaceReportFile(ctx, downloadCsv, test.info().outputPath("cold-convergence.csv"));
        expect(await openRecordedRegion(recovered)).toEqual(liveRegion);
        const previewCsv = await downloadSurfaceReportFile(ctx, downloadCsv, test.info().outputPath("preview-convergence.csv"));
        expect(previewCsv).toEqual(coldCsv);
        // The Torus fixture uses simple text identifiers and has no analytic reference label.
        const [header, ...lines] = coldCsv.toString("utf8").trimEnd().split("\r\n");
        const columns = header.split(",");
        expect(lines).toHaveLength(3);
        const data = lines.map(line => {
          const cells = line.split(",");
          expect(cells).toHaveLength(columns.length);
          return Object.fromEntries(columns.map((column, i) => [column, cells[i]]));
        });
        const text = (value: number | null) => value === null ? "" : String(value);
        const recordedRows: SurfaceConvergenceRow[] = savedReport.report.convergence.rows;
        expect(data.map(row => row.intervals_per_axis)).toEqual(["16", "32", "64"]);
        for (const [i, row] of recordedRows.entries()) {
          expect(data[i]).toMatchObject({
            surface_id: savedReport.report.definition.identity.surfaceId,
            surface_revision: text(savedReport.report.definition.identity.surfaceRevision),
            report_version: text(savedReport.result.resultVersion),
            report_recorded_at_ms: text(savedReport.result.updatedAt),
            study_result_version: text(convergenceSection.resultVersion),
            scope: "selection",
            method: "chart-midpoint",
            length_unit: savedReport.report.definition.units.length,
            selected_original_samples: text(selectedSamples),
            coverage_unit: "parameter_cells",
            chart_area: text(row.measured.area),
            mesh_area: text(row.measured.meshArea),
            gaussian_integral: text(row.measured.gaussian),
            mean_integral: text(row.measured.mean),
            chart_area_change: text(row.change.area),
            mesh_area_change: text(row.change.meshArea),
            gaussian_integral_change: text(row.change.gaussian),
            mean_integral_change: text(row.change.mean),
            mesh_minus_chart_area: text(row.chartMeshDifference),
            coverage_requested: text(row.coverage.requested),
            coverage_chart: text(row.coverage.chart),
            coverage_curvature: text(row.coverage.curvature),
            coverage_mesh: text(row.coverage.mesh),
            mesh_triangles: text(row.meshTriangles),
          });
        }
        expect(await coldStarts()).toBe(0);
        await recovered.getByTestId("surface-saved-convergence").screenshot({ path: test.info().outputPath("recorded-convergence.png") });
        await expect.poll(() => recovered.getByTestId("surface-report-curvature-overview").locator("button").evaluateAll(cards =>
          cards.every(card => card.scrollWidth <= card.clientWidth + 1))).toBe(true);
        await recovered.getByTestId("surface-report-curvature-overview").screenshot({ path: test.info().outputPath("recovered-report.png") });
      }
      await recovered.getByRole("button", { name: "Export exact snapshot JSON", exact: true }).click();
      await expect.poll(() => ctx!.page.evaluate(() => (window as any).snapshotExport)).toBe(reference.snapshot);
      await ctx.page.evaluate(() => { (window as any).snapshotExport = null; });
      await recovered.getByRole("button", { name: "Export portable snapshot", exact: true }).click();
      await expect.poll(() => ctx!.page.evaluate(() => (window as any).snapshotExport)).toBeTruthy();
      const text = await ctx.page.evaluate(() => (window as any).snapshotExport as string);
      expect(JSON.parse(text).snapshot).toBe(reference.snapshot);
      portable.push({ kind: reference.kind, text, snapshot: reference.snapshot });
      await expect(ctx.page.getByTestId("surface-analysis-contract-identity")).toHaveText(identity);
      await recovered.getByRole("button", { name: "Close saved snapshot", exact: true }).click();
    }
    await expect(ctx.page.getByTestId("error-banner")).toHaveCount(0);

    // The full report and both layer families must also transfer to another profile,
    // rather than merely remaining readable from the original profile's database.
    await closeSurfaceApp(ctx); ctx = null;
    ctx = await launchSurfaceApp();
    await selectSurfaceFamily(ctx.page, "implicit");
    await ctx.page.getByRole("button", { name: /^Edit custom f\(x,y,z\)$/i }).first().click();
    const freshTabs = ctx.page.getByRole("button", { name: /^Show Scene\/Object tabs$/i }).first();
    if (await freshTabs.isVisible()) await freshTabs.click();
    await ctx.page.getByTestId("surfaces-left-tab-analysis").click();
    await ctx.page.getByTestId("surface-saved-results").locator("summary").click();
    const importStarts = await countConvergenceStarts(ctx.page);
    expect(await readSurfaceSnapshotFixtures(ctx.page)).toHaveLength(0);
    const importedIdentity = await ctx.page.getByTestId("surface-analysis-contract-identity").innerText();
    for (const packet of portable) {
      await ctx.page.getByLabel("Import Surface snapshot", { exact: true }).setInputFiles({
        name: `${packet.kind}.json`, mimeType: "application/json", buffer: Buffer.from(packet.text, "utf8"),
      });
      await expect(ctx.page.getByTestId("surface-saved-result-message")).toContainText("Portable Surface snapshot imported");
      await expect(ctx.page.getByTestId("surface-snapshot-storage-busy")).toHaveCount(0);
      const recovered = ctx.page.getByTestId("surface-saved-snapshot");
      await expect(recovered).toBeVisible();
      if (packet.kind === "surface-report") {
        await expect(recovered.getByLabel("Saved report field", { exact: true })).toHaveValue("H");
        await expect(recovered.getByTestId("surface-report-overview-H")).toHaveText(savedMeanText);
        await expect(recovered.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
        await expectRecordedConvergence(recovered, recordedConvergence);
        expect(await openRecordedRegion(recovered)).toEqual(liveRegion);
        expect(coldCsv).toBeDefined();
        const downloadCsv = recovered.getByRole("button", { name: "Download convergence CSV", exact: true });
        const importedCsv = await downloadSurfaceReportFile(ctx, downloadCsv, test.info().outputPath("imported-convergence.csv"));
        expect(importedCsv).toEqual(coldCsv);
        expect(await importStarts()).toBe(0);
      }
      await expect(ctx.page.getByTestId("surface-analysis-contract-identity")).toHaveText(importedIdentity);
    }
    const imported = await readSurfaceSnapshotFixtures(ctx.page);
    expect(imported).toHaveLength(saved.length);
    for (const original of saved) expect(imported.find(entry => entry.kind === original.kind)!.snapshot).toBe(original.snapshot);
    await expect(ctx.page.getByTestId("error-banner")).toHaveCount(0);
  } finally { await closeSurfaceApp(ctx); }
});

test("an interrupted snapshot index commit preserves the last acknowledged save after restart", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await openParametricSurface(ctx.page);
    await ctx.page.getByTestId("surfaces-left-tab-analysis").click();
    await ctx.page.getByTestId("surface-analysis-preset-local-frame").click();
    const probe = ctx.page.getByTestId("surface-local-probe-result");
    await expect(probe).toBeVisible();
    await ctx.page.getByTestId("surface-probe-angle").fill("15");
    await probe.getByRole("button", { name: "Pin probe", exact: true }).click();
    await expect(ctx.page.getByTestId("surface-saved-result-message")).toContainText("Exact Surface snapshot saved");
    const before = await ctx.page.evaluate(key => JSON.parse(localStorage.getItem(key)!).savedResults, workspaceKey);
    expect(before).toHaveLength(1);
    await ctx.page.getByTestId("surface-probe-angle").fill("80");
    await ctx.page.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (value, key) {
        const request = key === undefined ? put.call(this, value) : put.call(this, value, key);
        if (this.name === "snapshots") {
          request.transaction!.addEventListener("complete", () => { (window as any).newSurfaceBytesCommitted = true; }, { once: true });
        }
        if (this.name === "references") {
          request.addEventListener("success", () => request.transaction!.abort(), { once: true });
        }
        return request;
      };
    });
    await probe.getByRole("button", { name: "Pin probe", exact: true }).click();
    await expect(ctx.page.getByTestId("surface-saved-result-message")).toHaveText(/not saved:.*index.*aborted/i);
    expect(await ctx.page.evaluate(() => (window as any).newSurfaceBytesCommitted)).toBe(true);
    expect(await ctx.page.evaluate(key => JSON.parse(localStorage.getItem(key)!).savedResults, workspaceKey)).toEqual(before);
    await ctx.page.evaluate(key => localStorage.removeItem(key), workspaceKey);
    const profile = ctx.profileDir;
    await ctx.app.close();
    ctx = await launchSurfaceApp({}, profile);
    await selectSurfaceFamily(ctx.page, "implicit");
    await ctx.page.getByRole("button", { name: /^Edit custom f\(x,y,z\)$/i }).first().click();
    const tabs = ctx.page.getByRole("button", { name: /^Show Scene\/Object tabs$/i }).first();
    if (await tabs.isVisible()) await tabs.click();
    await ctx.page.getByTestId("surfaces-left-tab-analysis").click();
    await ctx.page.getByTestId("surface-saved-results").locator("summary").click();
    await ctx.page.getByTestId("surface-saved-result").getByRole("button", { name: "Inspect saved result", exact: true }).click();
    await expect(ctx.page.getByTestId("surface-saved-probe-values")).toContainText("Angle: 15°");
    expect(await ctx.page.evaluate(key => JSON.parse(localStorage.getItem(key)!).savedResults, workspaceKey)).toEqual(before);
    await expect(ctx.page.getByTestId("error-banner")).toHaveCount(0);
  } finally { await closeSurfaceApp(ctx); }
});
