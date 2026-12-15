import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test("Recorded plane crossings match the clipped excursion endpoints and reopen with the editable portion", async ({}, info) => {
    test.setTimeout(300_000);
    const points = Array.from({ length: 1025 }, (_, i) => [i, 0, i === 511 ? 1 : -1]);
    const clippedPoints = [[510.5, 0, 0], [511, 0, 1], [511.5, 0, 0]];
    const sourceName = "Narrow excursion", clippedName = `${sourceName} · positive clip 1`;
    let app: LaunchedSurfaceApp | null = null;
    try {
        app = await launchSurfaceApp();
        let { page } = app;
        await resetSurfaceAppState(page);
        await resizeSurfaceAppWindow(app, 1440, 1000);
        await page.getByRole("button", { name: "Curves", exact: true }).first().click();
        await page.getByTestId("curve-panel-scene").click();
        const scene = page.getByTestId("curve-scene-panel");
        await scene.getByText("Curve laboratory · contacts, distance, spline, exchange", { exact: true }).click();
        const lab = scene.getByTestId("curve-scene-laboratory");
        await lab.getByRole("button", { name: "Fit & exchange", exact: true }).click();
        await lab.getByLabel("Point curve dimension", { exact: true }).selectOption("3");
        await lab.getByLabel("Point curve units", { exact: true }).fill("m");
        await lab.getByLabel("Imported curve name", { exact: true }).fill(sourceName);
        await lab.getByLabel("Curve point input", { exact: true }).fill(JSON.stringify(points));
        await lab.getByRole("button", { name: "Import ordered point curve", exact: true }).click();
        const entries = scene.getByTestId("curve-scene-entry");
        await expect(entries).toHaveCount(1);
        const read = () => page.evaluate(() => JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1")!));
        const original = (await read()).scene.entries[0];
        expect(original.definition.source.points).toEqual(points);

        await lab.getByRole("button", { name: "Plane crossings", exact: true }).click();
        const plane = lab.getByTestId("curve-scene-plane-crossings");
        await expect(plane.getByLabel("Plane sample budget", { exact: true })).toHaveCount(0);
        await plane.getByRole("button", { name: "Find plane crossings", exact: true }).click();
        await expect(plane).toContainText("2 interior crossings · 1024 recorded edges");
        const rows = plane.getByRole("table", { name: "Plane crossing results", exact: true }).locator("tbody tr");
        await expect(rows).toHaveCount(2);
        await expect(rows.nth(0)).toContainText("Negative to positive");
        await expect(rows.nth(1)).toContainText("Positive to negative");
        await rows.nth(0).getByRole("button", { name: "Probe crossing 1", exact: true }).click();
        await expect(page.getByText(/^u = 0\.4985\d*$/)).toBeVisible();
        await rows.nth(1).getByRole("button", { name: "Probe crossing 2", exact: true }).click();
        await expect(page.getByText(/^u = 0\.4995\d*$/)).toBeVisible();
        await plane.getByRole("button", { name: "Save plane crossings", exact: true }).click();
        await expect(plane.getByRole("status")).toContainText("Saved plane crossings in Curve evidence.");

        await plane.getByRole("combobox", { name: /^Keep side/ }).selectOption("positive");
        await plane.getByRole("button", { name: "Create clipped curves", exact: true }).click();
        await expect(plane.getByRole("status")).toContainText(`Created 1 clipped curve from ${sourceName}.`);
        await expect(entries).toHaveCount(2);
        await expect(page.getByTestId("curve-scene-active-caption")).toContainText(clippedName);
        await expect(scene.getByRole("button", { name: "Apply scene vertices", exact: true })).toBeEnabled();
        const saved = await read();
        const clipped = saved.scene.entries[1];
        expect(saved.scene.entries[0]).toEqual(original);
        expect(clipped.definition.source.points).toEqual(clippedPoints);
        expect(clipped.definition.source.settings).toMatchObject({
            inputCurveId: original.id, inputCurveRevision: original.definition.identity.curveRevision, side: "positive",
        });
        const evidence = saved.sceneEvidence.find((entry: { label: string }) => entry.label === `Datum clip: ${sourceName}`);
        const crossings = saved.sceneEvidence.find((entry: { kind: string }) => entry.kind === "plane-crossings");
        expect(crossings.settings).toEqual({ geometry: "recorded-edges", normal: [0, 0, 1], offset: 0, tolerance: 1e-8 });
        expect(crossings.sources[0]).toMatchObject({
            id: original.id, revision: original.definition.identity.curveRevision, fingerprint: original.definition.fingerprint,
        });
        expect(crossings.rows.map((row: unknown[]) => row.slice(3, 6))).toEqual([
            clipped.definition.source.points[0], clipped.definition.source.points.at(-1),
        ]);
        expect(crossings.rows.map((row: unknown[]) => row.slice(0, 3))).toEqual([
            ["Crossing", 510.5 / 1024, null], ["Crossing", 511.5 / 1024, null],
        ]);
        expect(evidence.settings).toEqual({ operation: "clip-recorded-polyline", side: "positive", plane: { normal: [0, 0, 1], offset: 0 } });
        expect(evidence.rows).toEqual([[clippedName, clipped.id, 1, 3]]);

        await page.getByTestId("projects-toggle").click();
        const project = page.getByTestId("project-explorer-panel");
        await project.getByTestId("project-title").fill("Clipped recorded excursion");
        await project.getByTestId("project-save").click();
        await expect(project.getByTestId("project-message")).toContainText("Saved “Clipped recorded excursion”");
        const path = info.outputPath("datum-clip.math3d.project-package.json");
        await app.app.evaluate(({ session }, target) => session.defaultSession.once("will-download", (_event, item) => item.setSavePath(target)), path);
        await project.getByTestId("project-export-resources").click();
        await expect.poll(() => readFile(path, "utf8").catch(() => "")).toContain(evidence.id);
        await closeSurfaceApp(app);
        app = null;

        app = await launchSurfaceApp();
        page = app.page;
        await resetSurfaceAppState(page);
        await resizeSurfaceAppWindow(app, 1440, 1000);
        await page.getByTestId("projects-toggle").click();
        const incoming = page.getByTestId("project-explorer-panel");
        await incoming.getByTestId("project-import-file").setInputFiles(path);
        await expect(incoming.getByTestId("project-import-open")).toBeEnabled();
        await incoming.getByTestId("project-import-open").click();
        await page.getByTestId("projects-toggle").click();
        await page.getByRole("button", { name: "Curves", exact: true }).first().click();
        await page.getByTestId("curve-panel-scene").click();
        const reopened = page.getByTestId("curve-scene-panel");
        await expect(reopened.getByTestId("curve-scene-entry")).toHaveCount(2);
        await reopened.getByRole("button", { name: clippedName, exact: true }).click();
        const vertices = reopened.getByLabel("Scene curve points", { exact: true });
        await expect.poll(async () => JSON.parse(await vertices.inputValue())).toEqual(clippedPoints);
        const restored = await read();
        expect(restored.scene.entries).toEqual(saved.scene.entries);
        expect(restored.sceneEvidence.find((entry: { id: string }) => entry.id === evidence.id)).toEqual(evidence);
        expect(restored.sceneEvidence.find((entry: { id: string }) => entry.id === crossings.id)).toEqual(crossings);
        await reopened.getByText("Curve laboratory · contacts, distance, spline, exchange", { exact: true }).click();
        await reopened.getByRole("button", { name: "Evidence", exact: true }).click();
        await reopened.getByLabel("Retained Curve workflow", { exact: true }).selectOption(crossings.id);
        const reopenedEvidence = reopened.getByTestId("curve-scene-workflow-evidence");
        await expect(reopenedEvidence.getByRole("cell", { name: "Crossing", exact: true })).toHaveCount(2);
        await expect(reopenedEvidence).toContainText("Scanned recorded polyline edges");
    } finally { await closeSurfaceApp(app); }
});
