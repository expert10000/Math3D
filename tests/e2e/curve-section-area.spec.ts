import { clickGeometryControl } from "../helpers/geometryControl";
import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { PNG } from "pngjs";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

type SceneGeneration = { id: string; definition: { identity: { curveRevision: number }; fingerprint: string } };
type AreaEvidence = {
    id: string;
    kind: string;
    summary: Record<string, number | string | null>;
    settings: { origin: unknown; normal: unknown; geometryRevision: string };
    sources: { id: string; revision: number; fingerprint: string }[];
};

test("Curves measures area, centroid and principal moments of edited sections and reopens the evidence", async ({}, info) => {
    test.setTimeout(300_000);
    let app: LaunchedSurfaceApp | null = null;
    try {
        app = await launchSurfaceApp();
        let { page } = app;
        await resetSurfaceAppState(page);
        await resizeSurfaceAppWindow(app, 1680, 1100);
        await page.getByTestId("workspace-nav-geometry").click();
        if (await page.getByTestId("geometry-mode-workflow-expand").isVisible())
            await page.getByTestId("geometry-mode-workflow-expand").click();
        await clickGeometryControl(page, "geometry-mode-procedural");
        await clickGeometryControl(page, "geometry-open-script-workspace");
        await page.getByTestId("geometry-procedural-script-editor").fill(
            "clear\nadd torus as ring radius=2 tube=0.5 radialSegments=12 tubularSegments=48 name=Ring\nselect ring");
        await page.getByRole("button", { name: "Run script → scene", exact: true }).click();
        await clickGeometryControl(page, "geometry-professional-panel-analysis");
        await page.getByRole("button", { name: "Send section boundaries to Curves", exact: true }).click();

        const scene = page.getByTestId("curve-scene-panel");
        await expect(scene.getByTestId("curve-scene-entry")).toHaveCount(2);
        const outerName = "Ring section · Outer boundary 1", holeName = "Ring section · Hole boundary 1";
        const setPoints = async (label: string, points: number[][]) => {
            await scene.getByRole("button", { name: label, exact: true }).click();
            await scene.getByLabel("Scene curve points", { exact: true }).fill(JSON.stringify(points));
            await scene.getByRole("button", { name: "Apply scene vertices", exact: true }).click();
        };
        const outer = [[-2,-2,0],[2,-2,0],[2,2,0],[-2,2,0]];
        const hole = [[-1,-1,0],[1,-1,0],[1,1,0],[-1,1,0]];
        const smallHole = [[-.5,.5,0],[.5,.5,0],[.5,-.5,0],[-.5,-.5,0]];
        const shiftedHole = smallHole.map(([x, y, z]) => [x - 1, y, z]);
        const panel = scene.getByTestId("curve-scene-section-area");
        const measure = panel.getByRole("button", { name: "Measure selected section area", exact: true });
        const result = panel.getByTestId("curve-section-area-result");
        const properties = panel.getByTestId("curve-section-area-properties");
        const save = panel.getByRole("button", { name: "Save section area", exact: true });
        const viewer = page.getByTestId("curve-scene-viewer");
        await setPoints(outerName, outer);
        await setPoints(holeName, hole);
        await measure.click();
        await expect(result).toHaveText("Net area 12 scene-unit² · Selected boundaries 2 · Regions 1 · Holes 1");
        await expect(properties).toContainText("Centroid (x, y, z) (0, 0, 0) scene-unit");
        await expect(properties).toContainText("(20, 20) scene-unit⁴");
        await expect(viewer).toHaveAttribute("data-section-fill-triangles", "8");

        await setPoints(holeName, smallHole);
        const undo = scene.getByRole("button", { name: "Undo source edit", exact: true });
        const redo = scene.getByRole("button", { name: "Redo source edit", exact: true });
        const recordedPoints = scene.getByLabel("Scene curve points", { exact: true });
        await undo.click();
        await expect.poll(async () => JSON.parse(await recordedPoints.inputValue())).toEqual(hole);
        await redo.click();
        await expect.poll(async () => JSON.parse(await recordedPoints.inputValue())).toEqual(smallHole);
        await expect(result).toHaveCount(0);
        await expect(properties).toHaveCount(0);
        await expect(viewer).not.toHaveAttribute("data-section-fill-triangles", /.+/);
        const canvas = viewer.getByTestId("curve-viewer-canvas").locator("canvas");
        const before = PNG.sync.read(await canvas.screenshot());
        await measure.click();
        await expect(result).toContainText("Net area 15 scene-unit²");
        await expect(viewer).toHaveAttribute("data-section-fill-triangles", "8");
        await expect.poll(async () => {
            const after = PNG.sync.read(await canvas.screenshot());
            if (after.width !== before.width || after.height !== before.height) return { filled: false, centerChanged: -1 };
            const cx = before.width / 2, cy = before.height / 2;
            const centerRadius = Math.min(before.width, before.height) * .022;
            let changed = 0, centerChanged = 0;
            for (let y = 0; y < before.height; y += 3) {
                for (let x = 0; x < before.width; x += 3) {
                    const i = (y * before.width + x) * 4;
                    const difference = [0, 1, 2].reduce((sum, channel) =>
                        sum + Math.abs(after.data[i + channel] - before.data[i + channel]), 0);
                    if (difference < 24) continue;
                    changed++;
                    if (Math.abs(x - cx) < centerRadius && Math.abs(y - cy) < centerRadius) centerChanged++;
                }
            }
            return { filled: changed > 100, centerChanged };
        }).toEqual({ filled: true, centerChanged: 0 });

        const visible = scene.getByLabel("Visible " + holeName, { exact: true });
        await visible.uncheck();
        await expect(measure).toBeDisabled();
        await expect(properties).toHaveCount(0);
        await expect(save).toHaveCount(0);
        await expect(viewer).not.toHaveAttribute("data-section-fill-triangles", /.+/);
        await visible.check();
        await expect(viewer).not.toHaveAttribute("data-section-fill-triangles", /.+/);
        await setPoints(holeName, [[-.5,.5,.1], ...smallHole.slice(1)]);
        await measure.click();
        await expect(panel.getByRole("status")).toContainText("off the recorded section plane");
        await expect(result).toHaveCount(0);
        await expect(properties).toHaveCount(0);
        await expect(save).toHaveCount(0);
        await expect(viewer).not.toHaveAttribute("data-section-fill-triangles", /.+/);
        await setPoints(holeName, shiftedHole);
        await measure.click();
        await expect(result).toContainText("Net area 15 scene-unit²");
        await expect(properties).toContainText("Centroid (x, y, z) (0.066666667, 0, 0) scene-unit");
        await expect(properties).toContainText("(20.183333, 21.25) scene-unit⁴");
        await save.click();
        await expect(panel.getByRole("status")).toContainText("Saved section area");

        const read = (): Promise<{ scene: { entries: SceneGeneration[] }; sceneEvidence: AreaEvidence[] }> =>
            page.evaluate(() => JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1")!));
        const state = await read();
        const saved = state.sceneEvidence.find(evidence => evidence.kind === "section-area")!;
        expect(saved.summary).toMatchObject({
            "Net area": 15, "Area unit": "scene-unit²", "Centroid x": expect.closeTo(1 / 15, 11),
            "Centroid y": expect.closeTo(0, 11), "Centroid z": expect.closeTo(0, 11), "Centroid unit": "scene-unit",
            "Minimum principal second moment": expect.closeTo(1211 / 60, 11),
            "Maximum principal second moment": expect.closeTo(21.25, 11), "Second moment unit": "scene-unit⁴",
        });
        expect(saved.settings).toMatchObject({
            origin: { x: 0, y: 0, z: 0 }, normal: { x: 0, y: 0, z: 1 }, geometryRevision: expect.stringMatching(/^\d+$/),
        });
        expect(saved.sources.map(({ id, revision, fingerprint }) => [id, revision, fingerprint]))
            .toEqual(state.scene.entries.map(({ id, definition }) => [id, definition.identity.curveRevision, definition.fingerprint]));

        await page.getByTestId("projects-toggle").click();
        const project = page.getByTestId("project-explorer-panel");
        await project.getByTestId("project-title").fill("Edited section area");
        await project.getByTestId("project-save").click();
        await expect(project.getByTestId("project-message")).toContainText("Saved “Edited section area”");
        const path = info.outputPath("section-area.math3d.project-package.json");
        await app.app.evaluate(({ session }, target) => session.defaultSession.once("will-download", (_event, item) => item.setSavePath(target)), path);
        await project.getByTestId("project-export-resources").click();
        await expect.poll(() => readFile(path, "utf8").catch(() => "")).toContain(saved.id);
        await closeSurfaceApp(app);
        app = null;

        app = await launchSurfaceApp();
        page = app.page;
        await resetSurfaceAppState(page);
        await resizeSurfaceAppWindow(app, 1680, 1100);
        await page.getByRole("button", { name: "Curves", exact: true }).first().click();
        await page.getByTestId("projects-toggle").click();
        const incoming = page.getByTestId("project-explorer-panel");
        await incoming.getByTestId("project-import-file").setInputFiles(path);
        await expect(incoming.getByTestId("project-import-open")).toBeEnabled();
        await incoming.getByTestId("project-import-open").click();
        await page.getByTestId("projects-toggle").click();
        await page.getByRole("button", { name: "Curves", exact: true }).first().click();
        await page.getByTestId("curve-panel-scene").click();
        await expect(page.getByTestId("curve-scene-entry")).toHaveCount(2);
        expect((await read()).sceneEvidence.find(evidence => evidence.id === saved.id)).toEqual(saved);
        await page.getByText("Curve laboratory · contacts, distance, spline, exchange", { exact: true }).click();
        await page.getByRole("button", { name: "Evidence", exact: true }).click();
        const evidence = page.getByTestId("curve-scene-workflow-evidence");
        await evidence.getByLabel("Retained Curve workflow", { exact: true }).selectOption(saved.id);
        await expect(evidence.getByText("Recorded source generations match the scene.", { exact: true })).toBeVisible();
        await expect(evidence).toContainText("Net area");
        await expect(evidence).toContainText("Centroid x");
        await expect(evidence).toContainText("Minimum principal second moment");
        await expect(evidence).toContainText("scene-unit⁴");
    } finally {
        await closeSurfaceApp(app);
    }
});
