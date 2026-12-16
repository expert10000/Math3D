import { expect, test, type Locator, type Page } from "@playwright/test";
import type { Math3DProject, ProjectResourceSidecar } from "@math3d/core";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { PNG } from "pngjs";
import { closeSurfaceApp, launchSurfaceApp, openLastSavedProject, resetSurfaceAppState, resizeSurfaceAppWindow, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test.describe("Volume v1 acceptance", () => {
  test("Volume measures and exports threshold regions in the full affine grid", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      const { app, page } = ctx;
      await resizeSurfaceAppWindow(ctx, 1680, 1050);
      await resetSurfaceAppState(page);
      await page.getByTestId("workspace-nav-volume").click();
      const inspector = page.getByTestId("volume-inspector");
      const analysisTab = page.getByTestId("shared-inspector-tab-analysis");
      const heading = page.getByTestId("volume-view-switcher");
      const bytes = Buffer.alloc(24 * 8);
      bytes.writeDoubleLE(5, 0);
      bytes.writeDoubleLE(5, 8);
      const importRaw = async (name: string, direction: number[]) => {
        const raw = test.info().outputPath(`${name}.raw`);
        const sidecar = test.info().outputPath(`${name}.json`);
        await writeFile(raw, bytes);
        await writeFile(sidecar, JSON.stringify({
          dimensions: [4, 3, 2], spacing: [-1, 2, 3], origin: [10, 20, 30], direction,
          centering: "cell", positionUnits: "mm", scalarType: "float64", components: 1, byteOrder: "little-endian",
        }));
        await app.evaluate(({ dialog }, files) => {
          dialog.showOpenDialog = async () => ({ canceled: false, filePaths: files });
        }, [raw, sidecar]);
        await page.getByTestId("shared-inspector-tab-provenance").click();
        await inspector.getByTestId("volume-import-scientific").click();
        await expect(heading).toContainText(`${name}.raw`);
      };
      await importRaw("sheared-region", [2,1,0,0,1,0,0,0,1]);
      await analysisTab.click();
      const view = inspector.getByLabel("Analysis view");
      await view.selectOption("analysis");
      const analysis = inspector.getByTestId("volume-analysis-card");
      const analysisStatus = analysis.getByTestId("volume-analysis-status");
      const reportButton = analysis.getByRole("button", { name: "Export JSON", exact: true });
      await analysis.getByLabel("Volume analysis threshold").fill("1");
      await analysis.getByTestId("volume-run-analysis").click();
      await expect(analysisStatus).toHaveText("Volume analysis complete.");
      await expect(analysis).toContainText("2 voxels · 24 mm³");
      await expect(analysis).toContainText(/Boundary area\s*56[.,]971 mm²/);

      const target = test.info().outputPath("affine-region-analysis.json");
      await app.evaluate(({ session }, filename) => {
        session.defaultSession.once("will-download", (_event, item) => item.setSavePath(filename));
      }, target);
      await reportButton.click();
      await expect.poll(async () => {
        try { return (await readFile(target)).length; } catch { return 0; }
      }).toBeGreaterThan(0);
      const report = JSON.parse(await readFile(target, "utf8"));
      const region = report.analysis.region;
      expect(region).toMatchObject({ voxelCount: 2, physicalVolume: 24, centroid: [9,20,30] });
      expect(region.surfaceContactArea).toBeCloseTo(40 + 12 * Math.sqrt(2), 12);
      expect(region.components[0]).toMatchObject({ physicalVolume: 24, surfaceContactArea: region.surfaceContactArea });
      expect(report.publication.summary.region).toMatchObject({ physicalVolume: 24, surfaceContactArea: region.surfaceContactArea });

      await view.selectOption("segmentation");
      const labels = inspector.getByTestId("volume-segmentation-card");
      await labels.getByLabel("Volume segmentation threshold").fill("1");
      await labels.getByTestId("volume-segmentation-preview").click();
      await labels.getByTestId("volume-segmentation-apply").click();
      await expect(labels.getByTestId("volume-segmentation-status")).toContainText("current");
      await expect(labels.getByTestId("volume-segmentation-label")).toContainText("2 voxels · 24 mm³");

      await importRaw("singular-region", [1,1,0,0,0,0,0,0,1]);
      await analysisTab.click();
      await view.selectOption("analysis");
      await analysis.getByTestId("volume-run-analysis").click();
      await expect(analysisStatus).toContainText("grid transform is singular");
      await expect(reportButton).toBeDisabled();
      await expect(analysis.getByText("Boundary area", { exact: true })).toHaveCount(0);
    } finally { await closeSurfaceApp(ctx); }
  });

  test("Volume separates threshold boundary area by neighboring sample status", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      const { app, page } = ctx;
      await resizeSurfaceAppWindow(ctx, 1680, 1050);
      await resetSurfaceAppState(page);
      await page.getByTestId("workspace-nav-volume").click();
      const inspector = page.getByTestId("volume-inspector");
      const analysis = inspector.getByTestId("volume-analysis-card");
      const exportJson = analysis.getByRole("button", { name: "Export JSON", exact: true });
      const exportCsv = analysis.getByRole("button", { name: "Export CSV", exact: true });
      const download = async (name: string, button: Locator) => {
        const target = test.info().outputPath(name);
        await app.evaluate(({ session }, filename) => {
          session.defaultSession.once("will-download", (_event, item) => item.setSavePath(filename));
        }, target);
        await button.click();
        await expect.poll(async () => {
          try { return (await readFile(target)).length; } catch { return 0; }
        }).toBeGreaterThan(0);
        return readFile(target, "utf8");
      };

      for (const neighbor of [NaN, 0]) {
        const missing = Number.isNaN(neighbor);
        const name = missing ? "missing-neighbor" : "known-neighbor";
        const raw = test.info().outputPath(`${name}.raw`);
        const sidecar = test.info().outputPath(`${name}.json`);
        const bytes = Buffer.alloc(27 * 8);
        bytes.writeDoubleLE(2, 12 * 8);
        bytes.writeDoubleLE(neighbor, 13 * 8);
        await writeFile(raw, bytes);
        await writeFile(sidecar, JSON.stringify({
          dimensions: [3, 3, 3], spacing: [2, 3, 4], centering: "cell", positionUnits: "mm",
          scalarType: "float64", components: 1, byteOrder: "little-endian",
        }));
        await app.evaluate(({ dialog }, files) => {
          dialog.showOpenDialog = async () => ({ canceled: false, filePaths: files });
        }, [raw, sidecar]);
        await page.getByTestId("shared-inspector-tab-provenance").click();
        await inspector.getByTestId("volume-import-scientific").click();
        await expect(page.getByTestId("volume-view-switcher")).toContainText(`${name}.raw`);
        await page.getByTestId("shared-inspector-tab-analysis").click();
        await inspector.getByLabel("Analysis view").selectOption("analysis");
        await expect(exportJson).toBeDisabled();
        await analysis.getByLabel("Volume analysis threshold").fill("1");
        await analysis.getByTestId("volume-run-analysis").click();
        await expect(analysis.getByTestId("volume-analysis-status")).toHaveText("Volume analysis complete.");

        const boundaryAreas = { known: missing ? 28 : 40, missing: missing ? 12 : 0, exterior: 12 };
        const areas = [
          ["Against known unselected cells", boundaryAreas.known],
          ["Against missing samples", boundaryAreas.missing],
          ["At loaded grid exterior", boundaryAreas.exterior],
        ] as const;
        const rowValue = (label: string) => analysis.locator(".volume-inspector-row")
          .filter({ has: page.getByText(label, { exact: true }) }).locator("strong");
        await expect(rowValue("Region")).toContainText("24 mm³");
        await expect(rowValue("Boundary area")).toHaveText("52 mm²");
        for (const [label, value] of areas) await expect(rowValue(label)).toHaveText(`${value} mm²`);

        const report = JSON.parse(await download(`${name}.analysis.json`, exportJson));
        expect(report.analysis.region).toMatchObject({ physicalVolume: 24, surfaceContactArea: 52, boundaryAreas });
        expect(report.publication.summary.region.boundaryAreas).toEqual(boundaryAreas);
        const csv = await download(`${name}.analysis.csv`, exportCsv);
        expect(csv).toContain(`"regionBoundaryKnownArea","${boundaryAreas.known}"`);
        expect(csv).toContain(`"regionBoundaryMissingArea","${boundaryAreas.missing}"`);
        expect(csv).toContain('"regionBoundaryExteriorArea","12"');

        await analysis.getByTestId("volume-open-reports").click();
        const reports = page.getByTestId("volume-reports");
        await reports.getByTestId("volume-report-entry").filter({ hasText: "Threshold region" })
          .and(reports.locator('[data-status="current"]')).click();
        const detail = reports.getByTestId("volume-report-detail");
        await expect(detail).toHaveAttribute("data-evidence-status", "current");
        const table = detail.getByTestId("volume-report-measurements");
        for (const [label, value] of areas) {
          const row = table.getByRole("row").filter({ has: page.getByRole("rowheader", { name: label, exact: true }) });
          await expect(row.getByRole("cell").nth(0)).toHaveText(String(value));
          await expect(row.getByRole("cell").nth(1)).toHaveText("mm²");
        }
      }
    } finally { await closeSurfaceApp(ctx); }
  });

  test("Volume reports a mixed-curvature saddle on a rotated sampled grid", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      const { app, page } = ctx;
      const raw = test.info().outputPath("mixed-curvature.raw");
      const sidecar = test.info().outputPath("mixed-curvature.json");
      const c = Math.SQRT1_2;
      const payload = Buffer.alloc(125 * 8);
      for (let k = 0; k < 5; k++) for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) {
        const x = c * (i - j), y = c * (i + j - 4), z = k - 2;
        payload.writeDoubleLE(x * x + y * y + z * z + 4 * x * y, (i + 5 * (j + 5 * k)) * 8);
      }
      await writeFile(raw, payload);
      await writeFile(sidecar, JSON.stringify({
        dimensions: [5, 5, 5], scalarType: "float64", components: 1, centering: "point", byteOrder: "little-endian",
        origin: [0, -4 * c, -2], spacing: [1, 1, 1], direction: [c, -c, 0, c, c, 0, 0, 0, 1],
      }));
      await app.evaluate(({ dialog }, files) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: files });
      }, [raw, sidecar]);
      await resizeSurfaceAppWindow(ctx, 1680, 1050);
      await resetSurfaceAppState(page);
      await page.getByTestId("workspace-nav-volume").click();
      const inspector = page.getByTestId("volume-inspector");
      await page.getByTestId("shared-inspector-tab-provenance").click();
      await inspector.getByTestId("volume-import-scientific").click();
      await expect(page.getByTestId("volume-view-switcher")).toContainText("mixed-curvature.raw");
      await page.getByTestId("shared-inspector-tab-analysis").click();
      await inspector.getByLabel("Analysis view").selectOption("analysis");
      const analysis = inspector.getByTestId("volume-analysis-card");
      await analysis.getByTestId("volume-run-analysis").click();
      await expect(analysis.getByTestId("volume-analysis-status")).toHaveText("Volume analysis complete.");
      await analysis.getByTestId("volume-open-reports").click();
      const reports = page.getByTestId("volume-reports");
      await reports.getByTestId("volume-report-entry").filter({ hasText: "Critical-point candidates" }).click();
      const detail = reports.getByTestId("volume-report-detail");
      await expect(detail).toHaveAttribute("data-evidence-status", "current");
      await expect(detail).toContainText("eigenvalue signs of the full world-space Hessian");
      await expect(detail.getByTestId("volume-report-chart-critical-types")).toContainText("classification method recorded in this report");
      const table = detail.getByTestId("volume-report-measurements");
      const displayedValue = (quantity: string) => table.getByRole("row")
        .filter({ has: page.getByRole("rowheader", { name: quantity, exact: true }) }).getByRole("cell").first();
      await expect(displayedValue("Candidates")).toHaveText("1");
      await expect(displayedValue("minimum-candidate")).toHaveText("0");
      await expect(displayedValue("saddle-candidate")).toHaveText("1");
      await expect(displayedValue("Relative eigenvalue tolerance")).toHaveText("0.000001");

      const target = test.info().outputPath("mixed-curvature.report.json");
      await app.evaluate(({ session }, filename) => {
        session.defaultSession.once("will-download", (_event, item) => item.setSavePath(filename));
      }, target);
      await reports.getByRole("button", { name: "Export report JSON", exact: true }).click();
      await expect.poll(async () => {
        try { return JSON.parse(await readFile(target, "utf8")); } catch { return null; }
      }).toMatchObject({
        title: "Critical-point candidates", qualification: { status: "current" },
        method: expect.stringContaining("eigenvalue signs of the full world-space Hessian"),
        measurements: expect.arrayContaining([
          { quantity: "minimum-candidate", value: 0, unit: "count" },
          { quantity: "saddle-candidate", value: 1, unit: "count" },
          { quantity: "Relative eigenvalue tolerance", value: 1e-6, unit: "dimensionless" },
          expect.objectContaining({ quantity: "Candidate details (first 64)", value: [
            expect.objectContaining({ voxel: [2, 2, 2], world: [0, 0, 0], classification: "saddle-candidate" }),
          ] }),
        ]),
      });
    } finally { await closeSurfaceApp(ctx); }
  });

  test("Volume layer presets apply viewer settings on the current source", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      const { page } = ctx;
      await resizeSurfaceAppWindow(ctx, 1680, 1050);
      await resetSurfaceAppState(page);
      await page.getByTestId("workspace-nav-volume").click();
      const source = page.getByTestId("volume-view-switcher").getByRole("heading").first();
      await expect(source).toHaveText("Sphere");
      const grid = page.getByTestId("volume-slice-grid");
      const analysisTab = page.getByTestId("shared-inspector-tab-analysis");
      await page.getByTestId("shared-inspector-tab-selection").click();
      const linked = page.getByTestId("volume-navigation-linked");
      await linked.uncheck();
      await analysisTab.click();
      const card = page.getByTestId("volume-analysis-card");
      const presets = card.getByRole("region", { name: "Layer presets" });
      const contours = presets.getByRole("button", { name: /^Linked contours/ });
      const isoRegions = presets.getByRole("button", { name: /^Iso-aligned regions/ });
      await contours.click();
      await expect(grid).toHaveAttribute("data-volume-layout", "slices");
      await expect(contours).toHaveAttribute("aria-pressed", "true");
      await page.getByTestId("shared-inspector-tab-selection").click();
      await expect(linked).toBeChecked();
      await analysisTab.click();
      await expect(contours).toHaveAttribute("aria-pressed", "true");
      const threshold = card.getByLabel("Volume analysis threshold");
      const iso = await card.getByText("Iso level", { exact: true }).locator("..").locator("strong").innerText();
      await threshold.fill("1234");
      await isoRegions.click();
      await expect(grid).toHaveAttribute("data-volume-layout", "quad");
      await expect(threshold).toHaveValue(iso);
      await expect(isoRegions).toHaveAttribute("aria-pressed", "true");
      await expect(contours).toHaveAttribute("aria-pressed", "false");
      await expect(source).toHaveText("Sphere");
      await expect(card).toContainText("0 records");
      await expect(card.getByTestId("volume-cancel-analysis")).toHaveCount(0);
      await threshold.fill("1234");
      await expect(isoRegions).toHaveAttribute("aria-pressed", "false");
      await contours.click();
      await expect(contours).toHaveAttribute("aria-pressed", "true");
      await page.getByTestId("volume-preset-card-ellipsoid").click();
      await expect(source).toHaveText("Ellipsoid");
      await expect(contours).toHaveAttribute("aria-pressed", "false");
    } finally { await closeSurfaceApp(ctx); }
  });

  test("descending RAW spacing keeps the CPU slice image and probes aligned", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      const { app, page } = ctx;
      const raw = test.info().outputPath("descending-ramp.raw");
      const sidecar = test.info().outputPath("descending-ramp.json");
      const bytes = Buffer.alloc(24 * 8);
      for (let index = 0; index < 24; index++) bytes.writeDoubleLE(index % 4, index * 8);
      await writeFile(raw, bytes);
      await writeFile(sidecar, JSON.stringify({
        dimensions: [4, 3, 2], origin: [10, 20, 30], spacing: [-2, 3, 1],
        scalarType: "float64", components: 1, centering: "point", byteOrder: "little-endian", valueUnits: "K",
      }));
      await app.evaluate(({ dialog }, files) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: files });
      }, [raw, sidecar]);
      await resizeSurfaceAppWindow(ctx, 1680, 1050);
      await resetSurfaceAppState(page);
      await page.getByTestId("workspace-nav-volume").click();
      await page.getByTestId("shared-inspector-tab-provenance").click();
      await page.getByTestId("volume-inspector").getByTestId("volume-import-scientific").click();
      await expect(page.getByTestId("volume-view-switcher")).toContainText("descending-ramp");
      await page.getByRole("button", { name: "Focus XY pane" }).click();
      const viewer = page.getByTestId("volume-slice-viewer-xy");
      await expect(viewer).toHaveAttribute("aria-label", /scientific orientation/);
      const canvas = viewer.locator("canvas").first();
      await expect(canvas).toBeVisible();
      const bounds = (await canvas.boundingBox())!;
      const span = Math.min(bounds.width, bounds.height);
      const y = bounds.y + bounds.height / 2 - span * 0.13;
      const middle = bounds.x + bounds.width / 2;
      const probe = viewer.getByTestId("volume-color-legend").locator("p b");
      const readProbe = async () => Number((await probe.innerText()).replace(",", "."));
      await page.mouse.move(middle - span * 0.21, y);
      await expect.poll(readProbe).toBeGreaterThan(2);
      await page.mouse.move(middle + span * 0.21, y);
      await expect.poll(readProbe).toBeLessThan(1);

      // Move the hover marker out of the samples before reading the frame.
      await page.mouse.move(middle, bounds.y - 5);
      // The bright end of the ramp should be on the same side as the high probe value.
      await expect.poll(async () => {
        const snapshot = PNG.sync.read(await canvas.screenshot());
        const imageSpan = Math.min(snapshot.width, snapshot.height);
        const row = Math.round(snapshot.height / 2 - imageSpan * 0.13);
        const redAt = (offset: number) => snapshot.data[4 * (row * snapshot.width +
          Math.round(snapshot.width / 2 + offset * imageSpan))];
        return redAt(-0.21) - redAt(0.21);
      }).toBeGreaterThan(40);
    } finally {
      await closeSurfaceApp(ctx);
    }
  });

  test("Volume plots and exports a physical line profile between two pinned probes", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      const { app, page } = ctx;
      await resizeSurfaceAppWindow(ctx, 1680, 1050);
      await resetSurfaceAppState(page);
      await page.getByTestId("workspace-nav-volume").click();
      const inspector = page.getByTestId("volume-inspector");
      const heading = page.getByTestId("volume-view-switcher");
      const slice = inspector.getByTestId("volume-slice-card");
      const profile = slice.getByTestId("volume-line-profile");
      const integral = profile.getByTestId("volume-line-integral");
      const exportButton = profile.getByRole("button", { name: "Export profile CSV" });
      const row = (name: string) => slice.getByTestId("volume-pinned-probe")
        .filter({ has: page.getByText(name, { exact: true }) });
      const importRaw = async (label: string, values: number[]) => {
        const raw = test.info().outputPath(`${label}.raw`);
        const sidecar = test.info().outputPath(`${label}.json`);
        const payload = Buffer.alloc(45 * 8);
        for (let i = 0; i < 45; i++) payload.writeDoubleLE(values[i % 5], i * 8);
        await writeFile(raw, payload);
        await writeFile(sidecar, JSON.stringify({
          dimensions: [5, 3, 3], origin: [10, 20, 30], spacing: [-2, 1, 1], direction: [0,-1,0,1,0,0,0,0,1],
          positionUnits: "mm", valueUnits: "K", coordinateSystem: "lab", missingValuePolicy: "nan",
          scalarType: "float64", components: 1, centering: "point", byteOrder: "little-endian",
        }));
        await app.evaluate(({ dialog }, files) => {
          dialog.showOpenDialog = async () => ({ canceled: false, filePaths: files });
        }, [raw, sidecar]);
        await page.getByTestId("shared-inspector-tab-provenance").click();
        await inspector.getByTestId("volume-import-scientific").click();
        await expect(heading).toContainText(`${label}.raw`);
        await page.getByTestId("shared-inspector-tab-selection").click();
      };
      const selectPair = async (prefix: string) => {
        await slice.getByTestId("volume-navigation-linked").check();
        await slice.getByTestId("volume-navigation-snap").check();
        await heading.getByRole("button", { name: "Quad", exact: true }).click();
        await slice.getByTestId("volume-reset-probe").click();
        const yz = page.getByTestId("volume-slice-viewer-yz");
        const pin = async (name: string, index: number) => {
          await slice.getByLabel("Pinned probe name").fill(name);
          await slice.getByTestId("volume-pin-probe").click();
          await expect(row(name)).toContainText(`voxel (${index}, 1, 1)`);
          await row(name).getByRole("checkbox", { name: "Compare" }).check();
        };
        await yz.press("ArrowLeft");
        await yz.press("ArrowLeft");
        await pin(`${prefix} start`, 0);
        for (let i = 0; i < 4; i++) await yz.press("ArrowRight");
        await pin(`${prefix} end`, 4);
        await profile.getByLabel("Profile samples").fill("5");
        await profile.getByText("Profile samples", { exact: true }).click();
      };
      const download = async (filename: string) => {
        const target = test.info().outputPath(filename);
        await app.evaluate(({ session }, file) => {
          session.defaultSession.once("will-download", (_event, item) => item.setSavePath(file));
        }, target);
        await exportButton.click();
        const read = () => readFile(target, "utf8").catch(() => "");
        await expect.poll(read).not.toBe("");
        return read();
      };
      const plottedBands = () => profile.locator("canvas").evaluate((canvas: HTMLCanvasElement) => {
        const context = canvas.getContext("2d")!;
        return [0.1, 0.4].map(fraction => {
          const band = context.getImageData(fraction * canvas.width, 0, 0.25 * canvas.width, canvas.height).data;
          for (let i = 0; i < band.length; i += 4) {
            if (band[i] === 18 && band[i + 1] === 126 && band[i + 2] === 134) return true;
          }
          return false;
        });
      });

      await importRaw("line-peak", [0, 1, 3, 1, 0]);
      await selectPair("Peak");
      await expect(profile.getByRole("status")).toHaveText("8 mm · 5 finite · 0 missing");
      const values = () => profile.locator("tbody tr").evaluateAll(rows => rows.map(row =>
        [...row.querySelectorAll("td")].map(cell => cell.textContent)));
      await expect.poll(values).toEqual([["0", "0"], ["2", "1"], ["4", "3"], ["6", "1"], ["8", "0"]]);
      await expect.poll(plottedBands).toEqual([true, true]);
      await expect(integral).toContainText("10 K·mm");
      await expect(integral).toContainText("8 of 8 mm covered");
      const csv = await download("line-peak.csv");
      expect(csv).toContain('"3","4","9","16","31","3","finite","mm","K","lab"');
      expect(csv).toContain('"sampledGridFingerprint","startProbeId","endProbeId","interpolation"');
      const exportedIntegral = csv.match(/,"([0-9.e+-]+)","K·mm","8","0","complete","trilinear-cell-gauss-legendre-2"/)?.[1];
      expect(Number(exportedIntegral)).toBeCloseTo(10, 12);
      await profile.getByLabel("Profile samples").fill("2");
      await expect.poll(values).toEqual([["0", "0"], ["8", "0"]]);
      await expect(integral).toContainText("10 K·mm");
      const start = row("Peak start").getByRole("checkbox", { name: "Compare" });
      await start.uncheck();
      await start.check();
      await expect(integral).toContainText("10 K·mm");
      await profile.getByLabel("Profile samples").fill("257");
      await expect(exportButton).toBeDisabled();
      await expect(profile.getByRole("status")).toContainText("2 to 256");
      await profile.getByLabel("Profile samples").fill("5");
      await expect(exportButton).toBeEnabled();

      await importRaw("line-gap", [0, 1, NaN, 1, 0]);
      await expect(profile.getByRole("img")).toHaveCount(0);
      await expect(integral).toHaveCount(0);
      await expect(profile.getByRole("status")).toContainText("current Volume and sampled grid revisions");
      await expect(exportButton).toBeDisabled();
      await selectPair("Gap");
      await expect(profile.getByRole("status")).toHaveText("8 mm · 4 finite · 1 missing");
      await expect.poll(values).toEqual([["0", "0"], ["2", "1"], ["4", "Missing"], ["6", "1"], ["8", "0"]]);
      await expect.poll(plottedBands).toEqual([true, false]);
      await expect(integral).toContainText("Unavailable (missing data)");
      await expect(integral).toContainText("4 of 8 mm covered");
      const gapCsv = await download("line-gap.csv");
      expect(gapCsv).toContain('"3","4","9","16","31","","missing","mm","K","lab"');
      expect(gapCsv).toContain('"trilinear","","K·mm","4","4","missing","trilinear-cell-gauss-legendre-2"');
    } finally { await closeSurfaceApp(ctx); }
  });

  test("Volume reopens and transfers signed-spacing probe evidence as an editable Project", async () => {
    test.setTimeout(240_000);
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      const { app, page } = ctx;
      await resizeSurfaceAppWindow(ctx, 1680, 1050);
      await resetSurfaceAppState(page);
      await page.getByTestId("workspace-nav-volume").click();
      const inspector = page.getByTestId("volume-inspector");
      const heading = page.getByTestId("volume-view-switcher");
      const slice = inspector.getByTestId("volume-slice-card");
      const selectSlice = () => page.getByTestId("shared-inspector-tab-selection").click();
      const detail = (card: Locator, label: string) => card.locator(".volume-inspector-row")
        .filter({ has: card.page().getByText(label, { exact: true }) }).locator("strong");
      const row = (name: string) => slice.getByTestId("volume-pinned-probe")
        .filter({ has: page.getByText(name, { exact: true }) });
      const pin = async (name: string) => {
        await slice.getByLabel("Pinned probe name").fill(name);
        await slice.getByTestId("volume-pin-probe").click();
        await expect(row(name)).toBeVisible();
      };
      const download = async (filename: string, button: Locator) => {
        const target = test.info().outputPath(filename);
        await app.evaluate(({ session }, file) => {
          session.defaultSession.once("will-download", (_event, item) => item.setSavePath(file));
        }, target);
        await button.click();
        const read = () => readFile(target, "utf8").catch(() => "");
        await expect.poll(read).not.toBe("");
        return read();
      };
      const raw = test.info().outputPath("signed-probe-gradient.raw");
      const sidecar = test.info().outputPath("signed-probe-gradient.json");
      const spatial = {
        dimensions: [5, 3, 3], origin: [10, 20, 30], spacing: [-2, 1, 1], direction: [0,-1,0,1,0,0,0,0,1],
        positionUnits: "mm", valueUnits: "K", coordinateSystem: "lab", centering: "point",
      };
      const payload = Buffer.alloc(45 * 8);
      for (let offset = 0; offset < 45; offset++) {
        const i = offset % 5, j = Math.floor(offset / 5) % 3, k = Math.floor(offset / 15);
        const scalar = offset === 23 ? NaN : 2 * (10 - j) + 3 * (20 - 2 * i) + 4 * (30 + k);
        payload.writeDoubleLE(scalar, offset * 8);
      }
      await writeFile(raw, payload);
      await writeFile(sidecar, JSON.stringify({
        ...spatial, missingValuePolicy: "nan", scalarType: "float64", components: 1, byteOrder: "little-endian",
      }));
      await app.evaluate(({ dialog }, files) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: files });
      }, [raw, sidecar]);
      await page.getByTestId("shared-inspector-tab-provenance").click();
      await inspector.getByTestId("volume-import-scientific").click();
      await expect(heading).toContainText("signed-probe-gradient.raw");
      await selectSlice();
      await slice.getByTestId("volume-navigation-linked").check();
      await slice.getByTestId("volume-navigation-snap").check();
      await heading.getByRole("button", { name: "Quad", exact: true }).click();
      await slice.getByTestId("volume-reset-probe").click();
      await expect(detail(slice, "World")).toHaveText("(9, 16, 31)");
      await expect(detail(slice, "Components")).toHaveText("(190)");
      await expect(detail(slice, "Gradient")).toHaveText("Unavailable (missing neighbor)");
      await pin("Missing neighbor");

      const yz = page.getByTestId("volume-slice-viewer-yz");
      await yz.press("ArrowLeft");
      await yz.press("ArrowLeft");
      await expect(detail(slice, "Gradient").first()).toHaveText("(2, 3, 4) · central-difference");
      await pin("Finite stencil");

      const toggleProjects = () => page.getByTestId("projects-toggle").click();
      await toggleProjects();
      const project = page.getByTestId("project-explorer-panel");
      await project.getByTestId("project-title").fill("Volume probe gradient evidence");
      await project.getByTestId("project-save").click();
      await expect(project.getByTestId("project-message")).toContainText("Saved “Volume probe gradient evidence”");
      const savedVolume = await page.evaluate(() => {
        const saved = JSON.parse(localStorage.getItem("math3d.project.v1")!);
        const volume = saved.workspace.entries.find((entry: { module: string }) => entry.module === "volume");
        return { id: volume.expected.id as string, pins: volume.checkpoint.metadata.analysisSettings.probeSnapshot?.probes };
      });
      expect(savedVolume.pins).toMatchObject([
        { name: "Missing neighbor", world: [9, 16, 31], components: [190], gradient: null, gradientStatus: "missing-neighbor" },
        { name: "Finite stencil", components: [202], gradient: [2, 3, 4], gradientStatus: "available" },
      ]);
      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: /^math3d$/i, level: 1 })).toBeVisible();
      await openLastSavedProject(page);
      await expect(project.getByTestId("project-message")).toContainText("Opened");
      await project.getByTestId("project-viewer-document").selectOption(savedVolume.id);
      await expect(page.getByTestId("project-volume-editor")).toBeVisible();
      await selectSlice();
      await expect(row("Missing neighbor")).toContainText("F 190");
      await expect(row("Missing neighbor")).toContainText("Unavailable (missing neighbor)");
      await row("Missing neighbor").getByRole("button", { name: "Replay", exact: true }).click();
      await expect(detail(slice, "World")).toHaveText("(9, 16, 31)");
      await row("Missing neighbor").getByRole("checkbox", { name: "Compare" }).check();
      await row("Finite stencil").getByRole("checkbox", { name: "Compare" }).check();
      const comparison = slice.getByTestId("volume-probe-comparison");
      await expect(detail(comparison, "World distance")).toHaveText("4");
      await expect(detail(comparison, "Δ component")).toHaveText("12");
      await expect(detail(comparison, "Δ |∇F|")).toContainText("Unavailable");

      const csv = await download("probe-gradient.csv", slice.getByRole("button", { name: "Export CSV", exact: true }));
      expect(csv).toMatch(/"190","","","","","central-difference","true","[^"]+","missing-neighbor"/);
      await page.getByTestId("shared-inspector-tab-analysis").click();
      await inspector.getByLabel("Analysis view").selectOption("analysis");
      await inspector.getByTestId("volume-open-reports").click();
      const reports = page.getByTestId("volume-reports");
      await reports.getByTestId("volume-report-entry").filter({ hasText: "Pinned probes and comparison" }).click();
      const reportRow = reports.getByRole("row").filter({ has: page.getByRole("rowheader", { name: /^Missing neighbor \(/ }) });
      await reportRow.getByText("View details", { exact: true }).click();
      await expect(reportRow.locator("pre")).toContainText("Unavailable (missing neighbor)");
      const json = JSON.parse(await download("probe-gradient.report.json", reports.getByRole("button", { name: "Export report JSON" })));
      expect(json.measurements).toEqual(expect.arrayContaining([
        expect.objectContaining({ quantity: expect.stringMatching(/^Missing neighbor \(/), value: expect.objectContaining({
          components: [190], gradient: null, gradientMagnitude: null, gradientStatus: "Unavailable (missing neighbor)",
        }) }),
        { quantity: "Probe distance", value: 4, unit: "mm" },
        { quantity: "Probe value delta", value: 12, unit: "K" },
        { quantity: "Probe gradient magnitude delta", value: null, unit: "K/mm" },
      ]));

      const showGallery = async (target: Page) => {
        const panel = target.getByTestId("project-explorer-panel");
        if (!await panel.isVisible()) await target.getByTestId("projects-toggle").click();
        await expect(panel).toBeVisible();
        if (await panel.getAttribute("data-project-placement")) await panel.getByTestId("project-gallery-layout-toggle").click();
        if (await panel.locator(".project-gallery-layout-detail").count()) await panel.getByTestId("project-detail-toggle").click();
        await expect(panel.getByTestId("project-library")).toBeVisible();
        return panel;
      };
      const gallery = await showGallery(page);
      const archive = await download("signed-probe-gradient.resources.json", gallery.getByTestId("project-export-resources"));
      const exported: { project: Math3DProject; resources: ProjectResourceSidecar[] } = JSON.parse(archive);
      const checkpoint = exported.project.workspace.entries.find(entry => entry.expected.id === savedVolume.id)?.checkpoint;
      if (checkpoint?.format !== "math3d.volume-document" || !checkpoint.source.payload) throw new Error("Missing packaged Volume source.");
      expect(checkpoint.source.spatial).toEqual(spatial);
      expect(exported.resources.find(item => item.kind === "volume-payload" && item.id === checkpoint.source.payload?.handle)).toMatchObject({
        checksum: `sha256:${createHash("sha256").update(payload).digest("hex")}`,
        data: payload.toString("base64"),
      });

      await closeSurfaceApp(ctx);
      ctx = null;
      ctx = await launchSurfaceApp();
      const transferredPage = ctx.page;
      await resetSurfaceAppState(transferredPage);
      await resizeSurfaceAppWindow(ctx, 1680, 1050);
      const incoming = await showGallery(transferredPage);
      await incoming.getByTestId("project-import-file").setInputFiles({
        name: "signed-probe-gradient.resources.json", mimeType: "application/json", buffer: Buffer.from(archive),
      });
      await expect(incoming.getByTestId("project-import-open")).toBeEnabled();
      await incoming.getByTestId("project-import-open").click();
      await incoming.getByTestId("project-viewer-document").selectOption(savedVolume.id);
      const editor = transferredPage.getByTestId("project-volume-editor");
      await expect(editor).toBeVisible();
      await transferredPage.getByTestId("shared-inspector-tab-selection").click();
      const transferredSlice = transferredPage.getByTestId("volume-slice-card");
      await expect(transferredSlice.getByTestId("volume-pinned-probe").filter({ hasText: "Missing neighbor" }))
        .toContainText("Unavailable (missing neighbor)");
      const reset = transferredSlice.getByTestId("volume-reset-probe");
      await reset.click();
      await expect(detail(transferredSlice, "World")).toHaveText("(9, 16, 31)");
      await expect(detail(transferredSlice, "Components")).toHaveText("(190)");

      await editor.locator("summary").click();
      const placement = editor.getByTestId("project-volume-spatial");
      expect(JSON.parse(await placement.inputValue())).toEqual(spatial);
      const moved = { ...spatial, origin: [14, 20, 30] };
      await placement.fill(JSON.stringify(moved));
      await editor.getByTestId("project-volume-apply").click();
      await reset.click();
      await expect(detail(transferredSlice, "World")).toHaveText("(13, 16, 31)");
      await expect(detail(transferredSlice, "Components")).toHaveText("(190)");
      await editor.getByTestId("project-volume-undo").click();
      await reset.click();
      await expect(detail(transferredSlice, "World")).toHaveText("(9, 16, 31)");
      await expect(detail(transferredSlice, "Components")).toHaveText("(190)");
      await expect(detail(transferredSlice, "Gradient").first()).toHaveText("Unavailable (missing neighbor)");
    } finally { await closeSurfaceApp(ctx); }
  });

  test("Volume Compare and slice probes retain valid samples next to missing data", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      const { app, page } = ctx;
      await resizeSurfaceAppWindow(ctx, 1680, 1050);
      await resetSurfaceAppState(page);
      await page.getByTestId("workspace-nav-volume").click();
      const inspector = page.getByTestId("volume-inspector");
      const analysis = page.getByTestId("shared-inspector-tab-analysis");
      const heading = page.getByTestId("volume-view-switcher");
      const detail = (card: Locator, label: string) => card.locator(".volume-inspector-row")
        .filter({ has: page.getByText(label, { exact: true }) }).locator("strong");
      const importRaw = async (name: string, xSpacing: number, values: number[]) => {
        const raw = test.info().outputPath(`${name}.raw`);
        const sidecar = test.info().outputPath(`${name}.json`);
        const payload = Buffer.alloc(values.length * 8);
        values.forEach((value, index) => payload.writeDoubleLE(value, index * 8));
        await writeFile(raw, payload);
        await writeFile(sidecar, JSON.stringify({
          dimensions: [2, 2, 2], spacing: [xSpacing, 1, 1], scalarType: "float64", components: 1,
          centering: "point", byteOrder: "little-endian", missingValuePolicy: "sentinel", missingValueSentinel: -999,
        }));
        await app.evaluate(({ dialog }, files) => {
          dialog.showOpenDialog = async () => ({ canceled: false, filePaths: files });
        }, [raw, sidecar]);
        await page.getByTestId("shared-inspector-tab-provenance").click();
        await inspector.getByTestId("volume-import-scientific").click();
        await expect(heading).toContainText(name);
      };

      await importRaw("linear-reference-a", 0.5, [0, 0.5, 10, 10.5, 100, 100.5, 110, 110.5]);
      await analysis.click();
      await inspector.getByLabel("Analysis view").selectOption("compare");
      await inspector.getByTestId("volume-compare-capture-a").click();
      await importRaw("linear-missing-b", 1, [0, 1, 10, 11, 100, 101, 110, -999]);
      await analysis.click();
      await inspector.getByLabel("Analysis view").selectOption("compare");
      const compare = inspector.getByTestId("volume-comparison-card");
      await compare.getByLabel("Volume comparison alignment").selectOption("resample-b-to-a");
      await compare.getByTestId("volume-compare-run").click();
      await expect(detail(compare, "Finite / missing pairs")).toHaveText("7 / 1");
      await expect(detail(compare, "RMSE")).toHaveText("0");

      const report = test.info().outputPath("linear-volume-comparison.json");
      await app.evaluate(({ session }, target) => {
        session.defaultSession.once("will-download", (_event, item) => item.setSavePath(target));
      }, report);
      await compare.getByRole("button", { name: "Export JSON", exact: true }).click();
      await expect.poll(async () => {
        try { return JSON.parse(await readFile(report, "utf8")); } catch { return null; }
      }).toMatchObject({ comparison: {
        metrics: { finitePairCount: 7, missingPairCount: 1, norms: { rmse: 0 } },
        provenance: { alignmentPolicy: "resample-b-to-a", interpolation: "trilinear" },
      } });

      await page.getByTestId("shared-inspector-tab-selection").click();
      const probe = inspector.getByTestId("volume-slice-card");
      const snap = probe.getByTestId("volume-navigation-snap");
      await probe.getByTestId("volume-navigation-linked").check();
      await snap.check();
      await heading.getByRole("button", { name: "Quad", exact: true }).click();
      await probe.getByTestId("volume-reset-probe").click();
      await expect(detail(probe, "Voxel")).toHaveText("(1, 1, 1)");
      await page.getByTestId("volume-slice-viewer-yz").press("ArrowLeft");
      await expect(detail(probe, "Voxel")).toHaveText("(0, 1, 1)");
      await expect(detail(probe, "Components")).toHaveText("(110)");

      await snap.uncheck();
      await expect(detail(probe, "Components")).toHaveText("(110)");
      await page.getByRole("button", { name: "Focus XY pane" }).click();
      await page.getByTestId("volume-slice-viewer-xy").locator("canvas").first().click();
      // The center of the XY plane at Z = 1 gives the missing corner positive weight.
      await expect(detail(probe, "Components")).toHaveText("(n/a)");
      const [x, y, z] = (await detail(probe, "Continuous index").innerText())
        .slice(1, -1).split(", ").map(value => Number(value.replace(",", ".")));
      expect(x).toBeGreaterThan(0);
      expect(y).toBeGreaterThan(0);
      expect(z).toBe(1);
    } finally {
      await closeSurfaceApp(ctx);
    }
  });

  test("Volume Compare aligns metric units and refuses incompatible declarations", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      const { app, page } = ctx;
      await resizeSurfaceAppWindow(ctx, 1680, 1050);
      await resetSurfaceAppState(page);
      await page.getByTestId("workspace-nav-volume").click();
      const inspector = page.getByTestId("volume-inspector");
      const heading = page.getByTestId("volume-view-switcher");
      const compare = inspector.getByTestId("volume-comparison-card");
      const run = compare.getByTestId("volume-compare-run");
      const alignment = compare.getByLabel("Volume comparison alignment");
      const detail = (label: string) => compare.locator(".volume-inspector-row")
        .filter({ has: page.getByText(label, { exact: true }) }).locator("strong");
      const payload = Buffer.alloc(8 * 8);
      for (let i = 0; i < 8; i++) payload.writeDoubleLE(i % 2, i * 8);
      const sourceMm = { origin: [10, 0, 0], spacing: [1, 1, 1], positionUnits: "mm", valueUnits: "K", coordinateSystem: "lab" };
      const sourceM = { ...sourceMm, origin: [0.01, 0, 0], spacing: [0.001, 0.001, 0.001], positionUnits: "m" };
      const importRaw = async (name: string, spatial: typeof sourceMm) => {
        const raw = test.info().outputPath(`${name}.raw`);
        const sidecar = test.info().outputPath(`${name}.json`);
        await writeFile(raw, payload);
        await writeFile(sidecar, JSON.stringify({
          dimensions: [2, 2, 2], scalarType: "float64", components: 1, centering: "point", byteOrder: "little-endian", ...spatial,
        }));
        await app.evaluate(({ dialog }, files) => {
          dialog.showOpenDialog = async () => ({ canceled: false, filePaths: files });
        }, [raw, sidecar]);
        await page.getByTestId("shared-inspector-tab-provenance").click();
        await inspector.getByTestId("volume-import-scientific").click();
        await expect(heading).toContainText(name);
        await page.getByTestId("shared-inspector-tab-analysis").click();
        await inspector.getByLabel("Analysis view").selectOption("compare");
      };
      const exportResult = async (format: "CSV" | "JSON") => {
        const destination = test.info().outputPath(`metric-volume-comparison.${format.toLowerCase()}`);
        await app.evaluate(({ session }, target) => {
          session.defaultSession.once("will-download", (_event, item) => item.setSavePath(target));
        }, destination);
        await compare.getByRole("button", { name: `Export ${format}`, exact: true }).click();
        return destination;
      };
      const readExport = (file: string) => readFile(file, "utf8").catch(() => "");

      await importRaw("compare-mm", sourceMm);
      await compare.getByTestId("volume-compare-capture-a").click();
      await importRaw("compare-m-equivalent", sourceM);
      await alignment.selectOption("exact-grid");
      await run.click();
      await expect(detail("Finite / missing pairs")).toHaveText("8 / 0");
      await expect(detail("RMSE")).toHaveText("0");
      await expect(detail("Coordinates")).toHaveText("lab · mm");
      await expect(detail("Position scale to target")).toHaveText("A ×1 · B ×1000");
      const csv = await exportResult("CSV");
      await expect.poll(() => readExport(csv)).toContain('"volumeBPositionScale","1000"');
      expect(await readExport(csv)).toContain('"targetPositionUnits","mm"');

      await importRaw("compare-m-coarser", { ...sourceM, spacing: [1, 1, 1] });
      await run.click();
      await expect(compare.getByRole("alert")).toContainText("Volume grids are incompatible");
      await alignment.selectOption("resample-b-to-a");
      await run.click();
      await expect(detail("Finite / missing pairs")).toHaveText("8 / 0");
      await expect(detail("RMSE")).toHaveText(/^0[.,]706$/);
      const json = await exportResult("JSON");
      const readComparison = async () => {
        try { return JSON.parse(await readExport(json)).comparison; } catch { return null; }
      };
      await expect.poll(readComparison).toMatchObject({ metrics: { finitePairCount: 8, missingPairCount: 0 }, provenance: {
        alignmentPolicy: "resample-b-to-a", interpolation: "trilinear",
        coordinates: { targetPositionUnits: "mm", volumeB: { positionUnits: "m", scaleToTarget: 1000 }, valueUnits: "K" },
      } });
      expect((await readComparison()).metrics.norms.rmse).toBeCloseTo(0.999 / Math.SQRT2, 14);

      await importRaw("compare-celsius", { ...sourceMm, valueUnits: "°C" });
      await run.click();
      await expect(compare.getByRole("alert")).toContainText("matching scalar units");
      await expect(compare.getByRole("button", { name: "Export JSON", exact: true })).toBeDisabled();
      await importRaw("compare-scanner", { ...sourceMm, coordinateSystem: "scanner" });
      await run.click();
      await expect(compare.getByRole("alert")).toContainText("matching coordinate systems");
      await expect(compare.getByRole("button", { name: "Export CSV", exact: true })).toBeDisabled();
    } finally {
      await closeSurfaceApp(ctx);
    }
  });

  test("Volume Compare reports stable Pearson evidence in the inspector and exports", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      const { app, page } = ctx;
      await resizeSurfaceAppWindow(ctx, 1680, 1050);
      await resetSurfaceAppState(page);
      await page.getByTestId("workspace-nav-volume").click();
      const inspector = page.getByTestId("volume-inspector");
      const compare = inspector.getByTestId("volume-comparison-card");
      const analysis = page.getByTestId("shared-inspector-tab-analysis");
      const view = inspector.getByLabel("Analysis view");
      const details = (label: string) => compare.locator(".volume-inspector-row")
        .filter({ has: page.getByText(label, { exact: true }) }).locator("strong");
      const importRaw = async (label: string, values: number[]) => {
        const raw = test.info().outputPath(`${label}.raw`);
        const sidecar = test.info().outputPath(`${label}.json`);
        const payload = Buffer.alloc(values.length * 8);
        values.forEach((value, index) => payload.writeDoubleLE(value, index * 8));
        await writeFile(raw, payload);
        await writeFile(sidecar, JSON.stringify({
          dimensions: [2, 2, 2], scalarType: "float64", components: 1, centering: "point", byteOrder: "little-endian",
          positionUnits: "mm", valueUnits: "K", coordinateSystem: "lab",
        }));
        await app.evaluate(({ dialog }, files) => {
          dialog.showOpenDialog = async () => ({ canceled: false, filePaths: files });
        }, [raw, sidecar]);
        await page.getByTestId("shared-inspector-tab-provenance").click();
        await inspector.getByTestId("volume-import-scientific").click();
        await expect(page.getByTestId("volume-view-switcher")).toContainText(`${label}.raw`);
        await analysis.click();
        await view.selectOption("compare");
      };
      const download = async (filename: string, button: Locator) => {
        const target = test.info().outputPath(filename);
        await app.evaluate(({ session }, file) => {
          session.defaultSession.once("will-download", (_event, item) => item.setSavePath(file));
        }, target);
        await button.click();
        const read = () => readFile(target, "utf8").catch(() => "");
        await expect.poll(read).not.toBe("");
        return read();
      };
      const offset = 2 ** 40, ramp = [0, 1, 7, 3, 4, 5, 8, 2];
      await importRaw("pearson-a", ramp.map(value => offset + value));
      await compare.getByTestId("volume-compare-capture-a").click();
      await importRaw("pearson-b", ramp.map(value => offset + 20 - value));
      await compare.getByTestId("volume-compare-run").click();
      await expect(details("Finite / missing pairs")).toHaveText("8 / 0");
      await expect(details("Correlation")).toHaveText(/^[-−]1$/);
      await expect(details("Correlation method")).toContainText("centered, scaled finite pairs");
      const json = JSON.parse(await download("pearson-comparison.json", compare.getByRole("button", { name: "Export JSON", exact: true })));
      expect(json.comparison.metrics.correlation).toBeCloseTo(-1, 14);
      expect(json.comparison.provenance.correlation).toMatchObject({ method: "centered-scaled-pearson", unavailableReason: null });
      const csv = await download("pearson-comparison.csv", compare.getByRole("button", { name: "Export CSV", exact: true }));
      expect(csv).toContain('"correlationMethod","centered-scaled-pearson"');
      expect(Number(csv.match(/^"correlation","'?([^"]+)"/m)?.[1])).toBeCloseTo(-1, 14);

      await view.selectOption("reports");
      const reports = inspector.getByTestId("volume-reports");
      await reports.getByTestId("volume-report-entry").filter({ hasText: "Volume A/B comparison" }).click();
      const table = reports.getByTestId("volume-report-measurements");
      const reportValue = (label: string) => table.getByRole("row")
        .filter({ has: page.getByRole("rowheader", { name: label, exact: true }) }).getByRole("cell").first();
      await expect(reportValue("Correlation")).toHaveText(/^[-−]1$/);
      await expect(reportValue("Correlation method")).toContainText("centered, scaled finite pairs");
      const report = JSON.parse(await download("pearson-report.json", reports.getByRole("button", { name: "Export report JSON", exact: true })));
      expect(report.result.parameters.correlationMethod).toBe("centered-scaled-pearson");
      expect(report.measurements.find((row: { quantity: string }) => row.quantity === "Correlation").value).toBeCloseTo(-1, 14);

      await importRaw("pearson-constant", Array(8).fill(5));
      await compare.getByTestId("volume-compare-capture-a").click();
      await compare.getByTestId("volume-compare-run").click();
      await expect(details("RMSE")).toHaveText("0");
      await expect(details("Correlation")).toHaveText("n/a");
      await expect(details("Correlation unavailable")).toContainText("constant over the finite pairs");
    } finally { await closeSurfaceApp(ctx); }
  });

  test("Volume Compare qualifies zero and partial coverage in the inspector, maps and exports", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      const { app, page } = ctx;
      await resizeSurfaceAppWindow(ctx, 1680, 1050);
      await resetSurfaceAppState(page);
      await page.getByTestId("workspace-nav-volume").click();
      const inspector = page.getByTestId("volume-inspector");
      const compare = inspector.getByTestId("volume-comparison-card");
      const details = (label: string) => compare.locator(".volume-inspector-row")
        .filter({ has: page.getByText(label, { exact: true }) }).locator("strong");
      const reports = inspector.getByTestId("volume-reports");
      const mask = reports.getByTestId("volume-report-map-change-mask-xy");
      const exportJson = compare.getByRole("button", { name: "Export JSON", exact: true });
      const exportCsv = compare.getByRole("button", { name: "Export CSV", exact: true });
      const importRaw = async (label: string, originX: number, identical = false) => {
        const raw = test.info().outputPath(`${label}.raw`);
        const sidecar = test.info().outputPath(`${label}.json`);
        const payload = Buffer.alloc(8 * 8);
        for (let i = 0; i < 8; i++) {
          const value = identical ? 10 : 10 + 2 * (Math.floor(i / 2) % 2);
          payload.writeDoubleLE(value, i * 8);
        }
        await writeFile(raw, payload);
        await writeFile(sidecar, JSON.stringify({
          dimensions: [2, 2, 2], origin: [originX, 0, 0], spacing: [1, 1, 1], scalarType: "float64",
          components: 1, centering: "point", byteOrder: "little-endian", positionUnits: "mm", valueUnits: "K", coordinateSystem: "lab",
        }));
        await app.evaluate(({ dialog }, files) => {
          dialog.showOpenDialog = async () => ({ canceled: false, filePaths: files });
        }, [raw, sidecar]);
        await page.getByTestId("shared-inspector-tab-provenance").click();
        await inspector.getByTestId("volume-import-scientific").click();
        await expect(page.getByTestId("volume-view-switcher")).toContainText(`${label}.raw`);
        await page.getByTestId("shared-inspector-tab-analysis").click();
        await inspector.getByLabel("Analysis view").selectOption("compare");
      };
      const download = async (filename: string, button: Locator) => {
        const target = test.info().outputPath(filename);
        await app.evaluate(({ session }, file) => {
          session.defaultSession.once("will-download", (_event, item) => item.setSavePath(file));
        }, target);
        await button.click();
        const read = () => readFile(target, "utf8").catch(() => "");
        await expect.poll(read).not.toBe("");
        return read();
      };
      const openReport = async () => {
        await compare.getByRole("button", { name: "Open Reports", exact: true }).click();
        await reports.getByTestId("volume-report-entry").filter({ hasText: "Volume A/B comparison" }).click();
      };
      const run = () => compare.getByTestId("volume-compare-run").click();

      await importRaw("coverage-a", 0, true);
      await compare.getByTestId("volume-compare-capture-a").click();
      await importRaw("coverage-disjoint", 10);
      await compare.getByLabel("Volume comparison alignment").selectOption("resample-b-to-a");
      await compare.getByLabel("Change threshold").fill("1");
      await run();
      await expect(details("Finite / missing pairs")).toHaveText("0 / 8");
      await expect(details("Pair coverage")).toHaveText("0.00% of target voxels");
      await expect(details("L1 / L2 / L∞")).toHaveText("n/a / n/a / n/a");
      await expect(details("Changed voxels")).toHaveText("n/a");
      const disjoint = JSON.parse(await download("disjoint-compare.json", exportJson));
      expect(disjoint.comparison.metrics).toMatchObject({
        finitePairFraction: 0, norms: { l1: null, l2: null, linfinity: null, rmse: null }, changedFraction: null,
        unavailableReason: "No finite A/B pairs on the comparison grid.",
      });
      const csv = await download("disjoint-compare.csv", exportCsv);
      expect(csv).toContain('"finitePairFraction","0"');
      expect(csv).toContain('"l1",""');
      expect(csv).toContain('"changedFraction",""');
      await openReport();
      await expect(mask.locator("rect title")).toHaveText(Array(4).fill("Unpaired"));
      await expect(reports.getByTestId("volume-report-map-difference-xy")).toHaveCount(0);

      await importRaw("coverage-partial", 1);
      await expect(exportJson).toBeDisabled();
      await expect(exportCsv).toBeDisabled();
      await run();
      await expect(details("Finite / missing pairs")).toHaveText("4 / 4");
      await expect(details("Pair coverage")).toHaveText("50.00% of target voxels");
      await expect(details("Changed voxels")).toHaveText("2 · 50.00% of finite pairs");
      await expect(details("Unchanged / unpaired voxels")).toHaveText("2 / 4");
      await openReport();
      await expect(mask.locator("rect title")).toHaveText(["Unpaired", "Unchanged", "Unpaired", "Changed"]);
      const report = JSON.parse(await download("partial-compare-report.json", reports.getByRole("button", { name: "Export report JSON", exact: true })));
      expect(report.measurements).toEqual(expect.arrayContaining([
        { quantity: "Finite pair fraction", value: 0.5, unit: "dimensionless" },
        { quantity: "Changed fraction", value: 0.5, unit: "dimensionless" },
        { quantity: "Unchanged voxels", value: 2, unit: "count" },
      ]));
      expect(report.maps.find((map: { id: string }) => map.id === "change-mask-xy").values).toEqual([2, 0, 2, 1]);

      await importRaw("coverage-identical", 0, true);
      await run();
      await expect(details("Pair coverage")).toHaveText("100.00% of target voxels");
      await expect(details("L1 / L2 / L∞")).toHaveText("0 / 0 / 0");
      await expect(details("Changed voxels")).toHaveText("0 · 0.00% of finite pairs");
    } finally { await closeSurfaceApp(ctx); }
  });

  test("Volume Compare preserves Float64 difference norms and report maps across scales", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      const { app, page } = ctx;
      await resizeSurfaceAppWindow(ctx, 1680, 1050);
      await resetSurfaceAppState(page);
      await page.getByTestId("workspace-nav-volume").click();
      const inspector = page.getByTestId("volume-inspector");
      const compare = inspector.getByTestId("volume-comparison-card");
      const details = (label: string) => compare.locator(".volume-inspector-row")
        .filter({ has: page.getByText(label, { exact: true }) }).locator("strong");
      const exportJson = compare.getByRole("button", { name: "Export JSON", exact: true });
      const exportCsv = compare.getByRole("button", { name: "Export CSV", exact: true });
      const reports = inspector.getByTestId("volume-reports");
      const map = reports.getByTestId("volume-report-map-difference-xy");
      const run = () => compare.getByTestId("volume-compare-run").click();
      const importRaw = async (label: string, value: number) => {
        const raw = test.info().outputPath(`${label}.raw`);
        const sidecar = test.info().outputPath(`${label}.json`);
        const payload = Buffer.alloc(8 * 8);
        for (let index = 0; index < 8; index++) payload.writeDoubleLE(value, index * 8);
        await writeFile(raw, payload);
        await writeFile(sidecar, JSON.stringify({
          dimensions: [2, 2, 2], scalarType: "float64", components: 1, centering: "point", byteOrder: "little-endian",
          positionUnits: "mm", valueUnits: "K", coordinateSystem: "lab",
        }));
        await app.evaluate(({ dialog }, files) => {
          dialog.showOpenDialog = async () => ({ canceled: false, filePaths: files });
        }, [raw, sidecar]);
        await page.getByTestId("shared-inspector-tab-provenance").click();
        await inspector.getByTestId("volume-import-scientific").click();
        await expect(page.getByTestId("volume-view-switcher")).toContainText(`${label}.raw`);
        await page.getByTestId("shared-inspector-tab-analysis").click();
        await inspector.getByLabel("Analysis view").selectOption("compare");
      };
      const download = async (filename: string, button: Locator) => {
        const target = test.info().outputPath(filename);
        await app.evaluate(({ session }, file) => {
          session.defaultSession.once("will-download", (_event, item) => item.setSavePath(file));
        }, target);
        await button.click();
        const read = () => readFile(target, "utf8").catch(() => "");
        await expect.poll(read).not.toBe("");
        return read();
      };

      await importRaw("float64-baseline", 0);
      await compare.getByTestId("volume-compare-capture-a").click();
      for (const [label, offset] of [["tiny", 1e-170], ["large", 1e200], ["limited-l2", 1e308]] as const) {
        await importRaw(`float64-${label}`, offset);
        await expect(exportJson).toBeDisabled();
        await expect(exportCsv).toBeDisabled();
        await run();
        await expect(details("RMSE")).toHaveText(offset.toExponential(4));
        await expect(details("Finite / missing pairs")).toHaveText("8 / 0");
        const json = JSON.parse(await download(`${label}-compare.json`, exportJson));
        const csv = await download(`${label}-compare.csv`, exportCsv);
        expect(json.comparison.metrics.norms.rmse).toBe(offset);
        expect(csv).toContain(`"rmse","${offset}"`);
        if (label === "limited-l2") {
          await expect(details("Norms outside Float64 range")).toHaveText("L1, L2");
          expect(json.comparison.metrics.norms.l2).toBeNull();
          expect(csv).toContain('"l2",""');
        } else {
          expect(json.comparison.metrics.norms.l2 / offset).toBeCloseTo(Math.sqrt(8), 14);
        }

        await compare.getByRole("button", { name: "Open Reports", exact: true }).click();
        await reports.getByTestId("volume-report-entry").filter({ hasText: "Volume A/B comparison" }).click();
        await expect(map.locator("rect title")).toHaveText(Array(4).fill(`${offset.toExponential(4)} K`));
        const report = JSON.parse(await download(`${label}-report.json`, reports.getByRole("button", { name: "Export report JSON", exact: true })));
        expect(report.measurements).toContainEqual({ quantity: "rmse", value: offset, unit: "K" });
        expect(report.maps.find((candidate: { id: string }) => candidate.id === "difference-xy").values).toEqual(Array(4).fill(offset));
      }

      await importRaw("float64-identical", 0);
      await expect(exportJson).toBeDisabled();
      await run();
      await expect(details("RMSE")).toHaveText("0");
      await expect(details("L1 / L2 / L∞")).toHaveText("0 / 0 / 0");
    } finally { await closeSurfaceApp(ctx); }
  });

  test("Volume exports a current cell label boundary and reopens it as a closed Mesh", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp({ MATH3D_E2E: "1" });
      const { app, page } = ctx;
      await resizeSurfaceAppWindow(ctx, 1680, 1050);
      await resetSurfaceAppState(page);
      await page.getByTestId("workspace-nav-volume").click();
      const inspector = page.getByTestId("volume-inspector");
      const payload = Buffer.alloc(16);
      payload.writeDoubleLE(5, 0);
      payload.writeDoubleLE(5, 8);
      const importRaw = async (name: string, direction: number[]) => {
        const raw = test.info().outputPath(`${name}.raw`);
        const sidecar = test.info().outputPath(`${name}.json`);
        await writeFile(raw, payload);
        await writeFile(sidecar, JSON.stringify({
          dimensions: [2, 1, 1], scalarType: "float64", components: 1, byteOrder: "little-endian", centering: "cell",
          positionUnits: "mm", coordinateSystem: "lab", origin: [10, 20, 30], spacing: [-1, 2, 3], direction,
        }));
        await app.evaluate(({ dialog }, files) => {
          dialog.showOpenDialog = async () => ({ canceled: false, filePaths: files });
        }, [raw, sidecar]);
        await page.getByTestId("shared-inspector-tab-provenance").click();
        await inspector.getByTestId("volume-import-scientific").click();
        await expect(page.getByTestId("volume-view-switcher")).toContainText(name);
        await page.getByTestId("shared-inspector-tab-analysis").click();
        await inspector.getByLabel("Analysis view").selectOption("segmentation");
      };

      await importRaw("label-boundary-sheared", [2, 1, 0, 0, 1, 0, 0, 0, 1]);
      const labels = inspector.getByTestId("volume-segmentation-card");
      const threshold = labels.getByLabel("Volume segmentation threshold");
      const preview = labels.getByTestId("volume-segmentation-preview");
      const exportButton = labels.getByRole("button", { name: "Export boundary OBJ", exact: true });
      await threshold.fill("1");
      await preview.click();
      await expect(exportButton).toBeDisabled();
      await labels.getByTestId("volume-segmentation-apply").click();
      await expect(labels.getByTestId("volume-segmentation-label")).toContainText("2 voxels · 24 mm³");
      await expect(exportButton).toBeEnabled();

      const target = test.info().outputPath("label-boundary-sheared.obj");
      await app.evaluate(({ session }, file) => {
        session.defaultSession.once("will-download", (_event, item) => item.setSavePath(file));
      }, target);
      await exportButton.click();
      await expect(labels.getByTestId("volume-label-boundary-notice")).toHaveText("Exported 12 vertices and 20 triangles.");
      const readObj = () => readFile(target, "utf8").catch(() => "");
      await expect.poll(async () => (await readObj()).match(/^f /gm)?.length ?? 0).toBe(20);
      const obj = await readObj();
      expect(obj.match(/^v /gm)).toHaveLength(12);
      const provenance = JSON.parse(obj.split("\n")[1].slice("# provenance ".length));
      expect(provenance).toMatchObject({
        labelId: 1, threshold: 1, positionUnits: "mm", coordinateSystem: "lab",
        sourceVolumeRevision: expect.any(Number), sourceSampledGridRevision: expect.any(Number),
        grid: { dimensions: [2, 1, 1], origin: [10, 20, 30], spacing: [-1, 2, 3], direction: [2, 1, 0, 0, 1, 0, 0, 0, 1] },
      });

      await threshold.fill("2");
      await expect(labels.getByTestId("volume-segmentation-status")).toContainText("stale");
      await expect(exportButton).toBeDisabled();
      await importRaw("label-boundary-singular", [1, 1, 0, 0, 0, 0, 0, 0, 1]);
      await expect(exportButton).toHaveCount(0);
      await preview.click();
      await expect(labels.getByTestId("volume-label-boundary-notice")).toContainText("nondegenerate Volume grid transform");

      await page.getByTestId("workspace-nav-mesh").click();
      await page.getByRole("button", { name: "Mesh tools", exact: true }).first().click();
      await page.getByTestId("mesh-workspace-source-summary").getByRole("button", { name: "+ Add" }).click();
      const importer = page.getByTestId("mesh-workspace-open-mesh-file");
      await importer.getByRole("checkbox", { name: "Weld coincident vertices" }).uncheck();
      await importer.locator('input[type="file"]').setInputFiles(target);
      await page.getByTestId("shared-inspector-tab-diagnostics").click();
      const mesh = page.getByTestId("mesh-topology-indexed-source");
      await expect(mesh).toContainText("Vertices 12 · Faces 20");
      await expect(mesh).toContainText("Boundary edges 0 · Boundary loops 0 · Non-manifold edges 0");
      await expect(mesh).toContainText("Closed yes · Watertight yes");
    } finally {
      await closeSurfaceApp(ctx);
    }
  });

  test("segmentation withholds old measurements and exports source-qualified evidence", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      await resetSurfaceAppState(ctx.page);
      await ctx.page.getByTestId("workspace-nav-volume").click();
      await ctx.page.getByTestId("shared-inspector-tab-analysis").click();
      const inspector = ctx.page.getByTestId("volume-inspector");
      await inspector.getByLabel("Analysis view").selectOption("segmentation");
      const card = inspector.getByTestId("volume-segmentation-card");
      await card.getByTestId("volume-segmentation-preview").click();
      await expect(card.getByTestId("volume-segmentation-status")).toContainText("preview");
      await card.getByTestId("volume-segmentation-apply").click();
      await expect(card.getByTestId("volume-segmentation-status")).toContainText("current");
      await card.getByLabel("Volume segmentation threshold").fill("0.5");
      await expect(card.getByTestId("volume-segmentation-status")).toContainText("stale");
      await expect(card).toContainText(/Labels\s*withheld/);
      const target = test.info().outputPath("segmentation-evidence.json");
      await ctx.app.evaluate(({ session }, file) => session.defaultSession.once("will-download", (_event, item) => item.setSavePath(file)), target);
      await card.getByRole("button", { name: "Export JSON" }).click();
      await expect.poll(async () => { try { return JSON.parse(await readFile(target, "utf8")).publication.assessment.status; } catch { return null; } }).toBe("withheld");
      const report = JSON.parse(await readFile(target, "utf8"));
      expect(report.publication.assessment.status).toBe("withheld");
      expect(report.regions).toBeNull();
      expect(JSON.stringify(report)).not.toContain('"data"');
    } finally {
      if (ctx) await closeSurfaceApp(ctx);
    }
  });
  test("Volume persistence is reachable, compact and restores responsive workspace state", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      await resetSurfaceAppState(ctx.page);
      await ctx.page.getByTestId("workspace-nav-volume").click();
      const inspector = ctx.page.getByTestId("volume-inspector");
      await expect(inspector).toBeVisible();
      await expect(inspector.getByTestId("volume-kernel-document")).toContainText("revision 1");
      await ctx.page.getByTestId("shared-inspector-tab-history").click();
      const history = inspector.getByTestId("volume-history-card");
      await expect(history).toContainText("Workspace undo / redo");
      await history.getByTestId("volume-save-workspace").click();
      await expect(history).toContainText("dense payloads remain external or managed");
      const saved = await ctx.page.evaluate(() => localStorage.getItem("math3d.volume.workspace.v1"));
      expect(saved).toContain('"kind":"math3d-volume-workspace"');
      expect(saved).toContain('"format":"math3d.volume-document"');
      expect(saved).not.toContain('"scalars"');

      const controls = ctx.page.getByTestId("volume-detailed-controls");
      await controls.getByRole("button", { name: "3D", exact: true }).click();
      await history.getByTestId("volume-restore-workspace").click();
      await expect(ctx.page.getByTestId("volume-slice-grid")).toHaveAttribute("data-volume-layout", "quad");
      // Restore must regenerate the same sampled field, not only the pane layout.
      await history.getByTestId("volume-save-workspace").click();
      const restored = await ctx.page.evaluate(() => JSON.parse(localStorage.getItem("math3d.volume.workspace.v1")!));
      expect(restored.volume.spatial).toEqual(JSON.parse(saved!).volume.spatial);
      expect(restored.volume.provenance.sampledGridFingerprint).toBe(JSON.parse(saved!).volume.provenance.sampledGridFingerprint);
      await controls.getByLabel("Centering").selectOption("cell");
      await controls.getByTestId("volume-apply-sampling").click();
      await history.getByTestId("volume-save-workspace").click();
      const cell = await ctx.page.evaluate(() => JSON.parse(localStorage.getItem("math3d.volume.workspace.v1")!));
      await history.getByTestId("volume-restore-workspace").click();
      await history.getByTestId("volume-save-workspace").click();
      const restoredCell = await ctx.page.evaluate(() => JSON.parse(localStorage.getItem("math3d.volume.workspace.v1")!));
      expect(restoredCell.volume.spatial).toEqual(cell.volume.spatial);
      expect(restoredCell.volume.provenance.sampledGridFingerprint).toBe(cell.volume.provenance.sampledGridFingerprint);


      for (const viewport of [{ width: 900, height: 1180 }, { width: 390, height: 844 }]) {
        await ctx.page.setViewportSize(viewport);
        await ctx.page.waitForTimeout(500);
        const compactInspectorButton = ctx.page.getByRole("button", { name: "Inspector", exact: true }).last();
        await expect(compactInspectorButton).toBeVisible();
        if (!(await inspector.isVisible())) await compactInspectorButton.click();
        await expect(ctx.page.getByTestId("volume-inspector")).toBeVisible();
        await expect(history.getByRole("button", { name: "Save workspace" })).toBeEnabled();
      }
    } finally {
      if (ctx) await closeSurfaceApp(ctx);
    }
  });

  test("GK15 extraction exposes current and snapshot lineage without saving voxel buffers", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      await resetSurfaceAppState(ctx.page);
      await ctx.page.getByTestId("workspace-nav-volume").click();
      const inspector = ctx.page.getByTestId("volume-inspector");
      await ctx.page.getByTestId("volume-detailed-controls").getByTestId("volume-apply-isosurface").click();
      await ctx.page.getByTestId("shared-inspector-tab-geometry").click();
      await inspector.getByLabel("Geometry view").selectOption("derived");
      const current = inspector.getByTestId("volume-derived-result-current");
      await expect(current).toBeVisible();
      await expect(current.getByTestId("volume-derived-kernel-lineage")).toContainText("Kernel lineage: current");
      await current.getByRole("button", { name: "Bake snapshot" }).click();
      await expect(inspector.getByTestId("volume-derived-result-snapshot").getByTestId("volume-derived-kernel-lineage")).toContainText("Kernel lineage: snapshot");
      await current.getByTestId("volume-derived-open-analysis").click();
      await expect(ctx.page.getByTestId("volume-handoff-return")).toBeVisible();
      // Mesh analysis can outlast Playwright's normal click wait; assert the return action independently.
      await ctx.page.getByTestId("volume-handoff-return").evaluate((button: HTMLButtonElement) => button.click());
      await expect(ctx.page.getByTestId("workspace-nav-volume")).toHaveAttribute("aria-pressed", "true");
      const controls = ctx.page.getByTestId("volume-detailed-controls");
      await controls.getByLabel("Volume dim Ny").fill("63");
      await controls.getByTestId("volume-apply-sampling").click();
      await ctx.page.getByTestId("shared-inspector-tab-geometry").click();
      await inspector.getByLabel("Geometry view").selectOption("derived");
      const stale = inspector.getByTestId("volume-derived-result-stale");
      await expect(stale).toContainText("Metrics withheld");
      await expect(stale.getByText("Mesh", { exact: true })).toHaveCount(0);
      await expect(stale.getByTestId("volume-derived-send-mesh")).toBeDisabled();
      await expect(inspector.getByTestId("volume-derived-result-snapshot").getByTestId("volume-derived-send-mesh")).toBeEnabled();
      await ctx.page.getByTestId("shared-inspector-tab-history").click();
      await inspector.getByTestId("volume-save-workspace").click();
      const saved = await ctx.page.evaluate(() => JSON.parse(localStorage.getItem("math3d.volume.workspace.v1") ?? "{}"));
      expect(saved.extractions).toHaveLength(2);
      const relations = saved.extractions[0].relations;
      expect(relations).toEqual(expect.arrayContaining([
        expect.objectContaining({kind:"analysis-of",target:expect.objectContaining({type:"result"})}),
        expect.objectContaining({kind:"generated-by",target:expect.objectContaining({type:"artifact"})}),
        expect.objectContaining({kind:"derived-from",target:expect.objectContaining({type:"document"})}),
      ]));
      expect(new Set(relations.map((relation: {relationId:string}) => relation.relationId)).size).toBe(relations.length);
      for (const relation of relations) expect(relation.sources).toContainEqual(saved.extractions[0].source);
      expect(JSON.stringify(saved)).not.toContain('"scalars"');
    } finally {
      if (ctx) await closeSurfaceApp(ctx);
    }
  });
});
