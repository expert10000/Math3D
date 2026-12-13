import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test("Plane crossings clips a recorded excursion and reopens its editable portion and provenance", async ({}, info) => {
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
    } finally { await closeSurfaceApp(app); }
});
