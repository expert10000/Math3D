import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test("Clip a closed recorded loop across its seam and reopen the editable result", async ({}, info) => {
    test.setTimeout(300_000);
    const { adaptCurveDefinition } = require(resolve("renderer/src/curveAnalysis/infrastructure.ts"));
    const { exportCurveSource } = require(resolve("renderer/src/curveAnalysis/curveFitExchange.ts"));
    const square = [[0, 0, 0], [2, 0, 0], [2, 2, 0], [0, 2, 0]];
    const expected = [[1, 2, 0], [0, 2, 0], [0, 0, 0], [1, 0, 0]];
    const name = "Square boundary", clippedName = `${name} · negative clip 1`;
    const source = exportCurveSource(adaptCurveDefinition({
        id: "square-boundary", label: name, revision: 1, representation: "polyline", dimension: 3, points: square,
        domain: { parameter: "u", min: 0, max: 1, closed: true, periodic: false },
        units: { position: "m", parameter: "unitless", angle: "rad" },
    }));
    let app: LaunchedSurfaceApp | null = null;
    try {
        app = await launchSurfaceApp();
        let { page } = app;
        const openScene = async () => {
            await page.getByRole("button", { name: "Curves", exact: true }).first().click();
            await page.getByTestId("curve-panel-scene").click();
        };
        const read = () => page.evaluate(() => JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1")!));
        await resetSurfaceAppState(page);
        await resizeSurfaceAppWindow(app, 1440, 1000);
        await openScene();
        const scene = page.getByTestId("curve-scene-panel");
        const entries = scene.getByTestId("curve-scene-entry");
        await scene.getByText("Curve laboratory · contacts, distance, spline, exchange", { exact: true }).click();
        const lab = scene.getByTestId("curve-scene-laboratory");
        await lab.getByRole("button", { name: "Fit & exchange", exact: true }).click();
        await lab.getByLabel("Imported curve name", { exact: true }).fill(name);
        await lab.getByLabel("Curve point input", { exact: true }).fill(source);
        await lab.getByRole("button", { name: "Import complete curve source", exact: true }).click();
        await expect(entries).toHaveCount(1);
        const before = await read();
        const original = before.scene.entries[0];
        expect(original.definition.domain.closed).toBe(true);

        await lab.getByRole("button", { name: "Plane crossings", exact: true }).click();
        const plane = lab.getByTestId("curve-scene-plane-crossings");
        const clip = plane.getByRole("button", { name: "Create clipped curves", exact: true });
        const y = plane.getByLabel("Plane normal y", { exact: true });
        const offset = plane.getByLabel("Plane offset d", { exact: true });
        await plane.getByLabel("Plane normal x", { exact: true }).fill("1");
        await plane.getByLabel("Plane normal z", { exact: true }).fill("0");
        await plane.getByRole("combobox", { name: /^Keep side/ }).selectOption("negative");

        await offset.fill("2");
        await clip.click();
        await expect(plane.getByRole("status")).toContainText("The whole loop lies on the selected side");
        await expect(entries).toHaveCount(1);
        await y.fill("1");
        await offset.fill("0");
        await clip.click();
        await expect(plane.getByRole("status")).toContainText("no nonzero-length portions");
        await expect(entries).toHaveCount(1);
        expect((await read()).sceneEvidence).toEqual(before.sceneEvidence);

        await y.fill("0");
        await offset.fill("1");
        await clip.click();
        await expect(plane.getByRole("status")).toContainText(`Created 1 clipped curve from ${name}.`);
        await expect(entries).toHaveCount(2);
        await expect(page.getByTestId("curve-scene-active-caption")).toContainText(clippedName);
        await expect(scene.getByRole("button", { name: "Apply scene vertices", exact: true })).toBeEnabled();
        await expect.poll(async () => JSON.parse(await scene.getByLabel("Scene curve points").inputValue())).toEqual(expected);

        await lab.getByRole("button", { name: "Distance", exact: true }).click();
        const distance = lab.getByTestId("curve-scene-distance");
        await distance.getByRole("button", { name: "Analyze and retain arc length", exact: true }).click();
        await expect(distance).toContainText("Recorded-edge length 4 m · 3 segments");

        const saved = await read();
        const clipped = saved.scene.entries[1];
        const evidence = saved.sceneEvidence.find((entry: { label: string }) => entry.label === `Datum clip: ${name}`);
        expect(saved.scene.entries[0]).toEqual(original);
        expect(clipped.definition.domain.closed).toBe(false);
        expect(evidence.settings).toEqual({ operation: "clip-recorded-polyline", side: "negative", plane: { normal: [1, 0, 0], offset: 1 } });
        expect(evidence.sources[0]).toMatchObject({
            id: original.id, revision: original.definition.identity.curveRevision, fingerprint: original.definition.fingerprint,
        });
        expect(evidence.rows).toEqual([[clippedName, clipped.id, 1, 4]]);

        await page.getByTestId("projects-toggle").click();
        const project = page.getByTestId("project-explorer-panel");
        await project.getByTestId("project-title").fill("Clipped square");
        await project.getByTestId("project-save").click();
        await expect(project.getByTestId("project-message")).toContainText("Saved “Clipped square”");
        const path = info.outputPath("closed-datum-clip.math3d.project-package.json");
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
        await openScene();
        const reopened = page.getByTestId("curve-scene-panel");
        await expect(reopened.getByTestId("curve-scene-entry")).toHaveCount(2);
        await reopened.getByRole("button", { name: clippedName, exact: true }).click();
        await expect(reopened.getByRole("button", { name: "Apply scene vertices", exact: true })).toBeEnabled();
        await expect.poll(async () => JSON.parse(await reopened.getByLabel("Scene curve points").inputValue())).toEqual(expected);
        const restored = await read();
        expect(restored.scene.entries).toEqual(saved.scene.entries);
        expect(restored.sceneEvidence.find((entry: { id: string }) => entry.id === evidence.id)).toEqual(evidence);
    } finally { await closeSurfaceApp(app); }
});
