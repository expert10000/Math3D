import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test("Curve Distance extracts an editable arc through the stored start of a loop and reopens its evidence", async ({}, info) => {
    test.setTimeout(300_000);
    const { adaptCurveDefinition } = require(resolve("renderer/src/curveAnalysis/infrastructure.ts"));
    const { exportCurveSource } = require(resolve("renderer/src/curveAnalysis/curveFitExchange.ts"));
    const loop = exportCurveSource(adaptCurveDefinition({
        id: "triangle", label: "Triangle loop", revision: 1, representation: "polyline", dimension: 2,
        points: [[0, 0], [3, 0], [3, 4]],
        domain: { parameter: "u", min: 0, max: 1, closed: true, periodic: false },
        units: { position: "m", parameter: "unitless", angle: "rad" },
    }));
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
        await lab.getByLabel("Imported curve name", { exact: true }).fill("Triangle loop");
        await lab.getByLabel("Curve point input", { exact: true }).fill(loop);
        await lab.getByRole("button", { name: "Import complete curve source", exact: true }).click();
        const entries = scene.getByTestId("curve-scene-entry");
        await expect(entries).toHaveCount(1);
        const read = () => page.evaluate(() => JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1")!));
        const original = (await read()).scene.entries[0];

        await lab.getByRole("button", { name: "Distance", exact: true }).click();
        const distance = lab.getByTestId("curve-scene-distance");
        const analyze = distance.getByRole("button", { name: "Analyze and retain arc length", exact: true });
        await analyze.click();
        await expect(distance).toContainText("Recorded-edge length 12 m");
        await distance.getByLabel(/^Start distance/).fill("10");
        const forward = distance.getByLabel(/^Forward length/);
        const create = distance.getByRole("button", { name: "Create open arc", exact: true });
        await forward.fill("12");
        await expect(create).toBeDisabled();
        await forward.fill("4");
        await create.click();
        await expect(entries).toHaveCount(2);
        await expect(page.getByTestId("curve-scene-active-caption")).toContainText("Triangle loop · open arc");
        await expect(scene.getByRole("button", { name: "Apply scene vertices", exact: true })).toBeEnabled();
        await analyze.click();
        await expect(distance).toContainText("Recorded-edge length 4 m");
        const saved = await read();
        expect(saved.scene.entries[0]).toEqual(original);
        const arc = saved.scene.entries[1];
        expect(arc.definition.source.points).toEqual([[expect.closeTo(1.2, 12), 1.6], [0, 0], [2, 0]]);
        const evidence = saved.sceneEvidence.find((item: { label: string }) => item.label === "Open arc by distance");
        expect(evidence.settings).toMatchObject({ startDistance: 10, forwardLength: 4, endDistance: 2, wrapped: true, outputId: arc.id });
        expect(evidence.sources[0]).toMatchObject({ id: original.id, revision: original.definition.identity.curveRevision });

        await page.getByTestId("projects-toggle").click();
        const project = page.getByTestId("project-explorer-panel");
        await project.getByTestId("project-title").fill("Triangle arc by distance");
        await project.getByTestId("project-save").click();
        await expect(project.getByTestId("project-message")).toContainText("Saved “Triangle arc by distance”");
        const path = info.outputPath("triangle-arc.math3d.project-package.json");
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
        await reopened.getByRole("button", { name: arc.name, exact: true }).click();
        await expect.poll(async () => JSON.parse(await reopened.getByLabel("Scene curve points").inputValue())).toEqual(arc.definition.source.points);
        const restored = await read();
        expect(restored.scene.entries).toEqual(saved.scene.entries);
        expect(restored.sceneEvidence.find((item: { id: string }) => item.id === evidence.id)).toEqual(evidence);
        expect(restored.sceneEvidence.some((item: { id: string }) => item.id === evidence.settings.sourceEvidenceId)).toBe(true);
    } finally { await closeSurfaceApp(app); }
});
