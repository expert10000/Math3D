import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

type PlaneEvidence = {
    id: string;
    kind: string;
    settings: unknown;
    sources: { id: string; revision: number; name: string }[];
    rows: unknown[][];
};

test("Closed recorded Curves count seam hits once and reopen wrapped intervals and source revisions", async ({}, info) => {
    test.setTimeout(300_000);
    const { adaptCurveDefinition } = require(resolve("renderer/src/curveAnalysis/infrastructure.ts"));
    const { exportCurveSource } = require(resolve("renderer/src/curveAnalysis/curveFitExchange.ts"));
    let app: LaunchedSurfaceApp | null = null;
    try {
        app = await launchSurfaceApp();
        let { page } = app;
        const openScene = async () => {
            await page.getByRole("button", { name: "Curves", exact: true }).first().click();
            await page.getByTestId("curve-panel-scene").click();
        };
        await resetSurfaceAppState(page);
        await resizeSurfaceAppWindow(app, 1440, 1000);
        await openScene();
        const scene = page.getByTestId("curve-scene-panel");
        const entries = scene.getByTestId("curve-scene-entry");
        await scene.getByText("Curve laboratory · contacts, distance, spline, exchange", { exact: true }).click();
        const lab = scene.getByTestId("curve-scene-laboratory");
        const importLoop = async (id: string, label: string, points: number[][], count: number) => {
            const source = exportCurveSource(adaptCurveDefinition({
                id, label, revision: 1, representation: "polyline", dimension: 3, points,
                domain: { parameter: "u", min: 0, max: 1, closed: true, periodic: false },
                units: { position: "m", parameter: "unitless", angle: "rad" },
            }));
            await lab.getByRole("button", { name: "Fit & exchange", exact: true }).click();
            await lab.getByLabel("Imported curve name", { exact: true }).fill(label);
            await lab.getByLabel("Curve point input", { exact: true }).fill(source);
            await lab.getByRole("button", { name: "Import complete curve source", exact: true }).click();
            await expect(entries).toHaveCount(count);
        };
        const plane = lab.getByTestId("curve-scene-plane-crossings");
        const rows = plane.getByRole("table", { name: "Plane crossing results", exact: true }).locator("tbody tr");
        const run = async () => {
            await lab.getByRole("button", { name: "Plane crossings", exact: true }).click();
            await plane.getByRole("button", { name: "Find plane crossings", exact: true }).click();
        };
        const save = async () => {
            await plane.getByRole("button", { name: "Save plane crossings", exact: true }).click();
            await expect(plane.getByRole("status")).toContainText("Saved plane crossings in Curve evidence.");
        };
        const read = (): Promise<PlaneEvidence[]> => page.evaluate(() =>
            JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1")!).sceneEvidence
                .filter((e: { kind: string }) => e.kind === "plane-crossings"));

        await importLoop("triangle", "Seam crossing loop", [[0, 0, 0], [1, 0, 1], [0, 1, -1]], 1);
        await run();
        await expect(plane.getByLabel("Plane sample budget", { exact: true })).toHaveCount(0);
        await expect(plane.getByRole("button", { name: "Create clipped curves", exact: true })).toHaveCount(0);
        await expect(plane).toContainText("2 crossings · 3 recorded edges");
        await expect(rows).toHaveCount(2);
        await expect(rows.nth(0)).toContainText("Seam crossing");
        await expect(rows.nth(0)).toContainText("Negative to positive");
        await expect(rows.nth(1)).toContainText("Positive to negative");
        await rows.nth(0).getByRole("button", { name: "Probe crossing 1", exact: true }).click();
        await expect(page.getByText(/^u = 0\.0+$/)).toBeVisible();
        await rows.nth(1).getByRole("button", { name: "Probe crossing 2", exact: true }).click();
        await expect(page.getByText(/^u = 0\.50*$/)).toBeVisible();
        await save();

        await importLoop("span", "Seam span loop", [[0, 0, 0], [1, 0, 0], [2, 1, 1], [0, 2, 0]], 2);
        await run();
        await expect(plane).toContainText("0 crossings · 4 recorded edges");
        await expect(rows).toHaveCount(1);
        await expect(rows.first()).toContainText("wraps at seam");
        await save();
        const saved = await read();
        expect(saved).toHaveLength(2);
        const [crossings, spans] = saved;
        expect(crossings.settings).toEqual({ geometry: "recorded-edges", normal: [0, 0, 1], offset: 0, tolerance: 1e-8 });
        expect(crossings.rows.map(row => row.slice(0, 7))).toEqual([
            ["Seam crossing", 0, null, 0, 0, 0, "Negative to positive"],
            ["Crossing", .5, null, .5, .5, 0, "Positive to negative"],
        ]);
        expect(spans.rows).toEqual([["Coplanar or near-plane interval (wraps at seam)", .75, .25, null, null, null, null, null]]);
        expect(saved.map(study => [study.sources[0].name, study.sources[0].revision])).toEqual([
            ["Seam crossing loop", 1], ["Seam span loop", 1],
        ]);

        await page.getByTestId("projects-toggle").click();
        const project = page.getByTestId("project-explorer-panel");
        await project.getByTestId("project-title").fill("Closed loop plane crossings");
        await project.getByTestId("project-save").click();
        await expect(project.getByTestId("project-message")).toContainText("Saved “Closed loop plane crossings”");
        const path = info.outputPath("closed-loop-plane.math3d.project-package.json");
        await app.app.evaluate(({ session }, target) => session.defaultSession.once("will-download", (_event, item) => item.setSavePath(target)), path);
        await project.getByTestId("project-export-resources").click();
        await expect.poll(() => readFile(path, "utf8").catch(() => "")).toContain(spans.id);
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
        expect(await read()).toEqual(saved);
        await reopened.getByText("Curve laboratory · contacts, distance, spline, exchange", { exact: true }).click();
        await reopened.getByRole("button", { name: "Evidence", exact: true }).click();
        await reopened.getByLabel("Retained Curve workflow", { exact: true }).selectOption(crossings.id);
        const evidence = reopened.getByTestId("curve-scene-workflow-evidence");
        await expect(evidence.getByRole("cell", { name: "Seam crossing", exact: true })).toHaveCount(1);
        await reopened.getByLabel("Retained Curve workflow", { exact: true }).selectOption(spans.id);
        await expect(evidence.getByRole("cell", { name: /wraps at seam/ })).toHaveCount(1);
    } finally { await closeSurfaceApp(app); }
});
