import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test("Curve laboratory locates plane crossings and reopens their evidence in a portable Project", async ({}, info) => {
    test.setTimeout(240_000);
    let app: LaunchedSurfaceApp | null = null;
    try {
        app = await launchSurfaceApp();
        let { page } = app;
        await resetSurfaceAppState(page);
        await resizeSurfaceAppWindow(app, 1440, 1000);
        await page.getByRole("button", { name: "Curves", exact: true }).first().click();
        await page.getByTestId("curve-panel-scene").click();
        const scene = page.getByTestId("curve-scene-panel");
        await scene.getByRole("button", { name: "New 3D Curve", exact: true }).click();
        await scene.getByLabel("Scene curve x expression", { exact: true }).fill("t");
        await scene.getByLabel("Scene curve y expression", { exact: true }).fill("t*t");
        await scene.getByLabel("Scene curve z expression", { exact: true }).fill("t+t*t");
        await scene.getByLabel("Scene curve domain minimum", { exact: true }).fill("-2");
        await scene.getByLabel("Scene curve domain maximum", { exact: true }).fill("2");
        await scene.getByRole("button", { name: "Apply scene definition", exact: true }).click();
        await scene.getByText("Curve laboratory · contacts, distance, spline, exchange", { exact: true }).click();
        const lab = scene.getByTestId("curve-scene-laboratory");
        await lab.getByRole("button", { name: "Plane crossings", exact: true }).click();
        const plane = lab.getByTestId("curve-scene-plane-crossings");
        await plane.getByLabel("Plane normal x", { exact: true }).fill("-1");
        await plane.getByLabel("Plane offset d", { exact: true }).fill("1");
        const run = plane.getByRole("button", { name: "Find plane crossings", exact: true });

        await page.evaluate(() => {
            const post = Worker.prototype.postMessage;
            const terminate = Worker.prototype.terminate;
            let holdFirst = true;
            let heldWorker: Worker | null = null;
            const state = { terminated: 0 };
            Object.assign(window, { planeCrossingTest: state });
            Worker.prototype.postMessage = function (message: unknown, options?: StructuredSerializeOptions | Transferable[]) {
                if (holdFirst && (message as { kind?: string })?.kind === "plane-crossings") {
                    heldWorker = this;
                    holdFirst = false;
                } else Reflect.apply(post, this, [message, options ?? []]);
            };
            Worker.prototype.terminate = function () {
                if (this === heldWorker) state.terminated++;
                Reflect.apply(terminate, this, []);
            };
        });
        await run.click();
        await plane.getByRole("button", { name: "Cancel study", exact: true }).click();
        await expect(plane.getByRole("status")).toContainText("Plane crossing study cancelled.");
        await expect.poll(() => page.evaluate(() =>
            (window as unknown as { planeCrossingTest: { terminated: number } }).planeCrossingTest.terminated)).toBe(1);
        await expect(plane.getByRole("button", { name: "Save plane crossings", exact: true })).toHaveCount(0);

        await run.click();
        const rows = plane.getByRole("table", { name: "Plane crossing results", exact: true }).locator("tbody tr");
        await expect(rows).toHaveCount(2);
        await expect(rows.nth(0)).toContainText("Positive to negative");
        await expect(rows.nth(1)).toContainText("Negative to positive");
        await rows.nth(0).getByRole("button", { name: "Probe crossing 1", exact: true }).click();
        await expect(page.getByText(/^u = 0\.250*$/)).toBeVisible();
        await rows.nth(1).getByRole("button", { name: "Probe crossing 2", exact: true }).click();
        await expect(page.getByText(/^u = 0\.750*$/)).toBeVisible();
        await plane.getByRole("button", { name: "Save plane crossings", exact: true }).click();
        await expect(plane.getByRole("status")).toContainText("Saved plane crossings in Curve evidence.");
        const read = () => page.evaluate(() => JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1")!));
        const original = await read();
        const saved = original.sceneEvidence.find((entry: { kind: string }) => entry.kind === "plane-crossings");
        expect(saved.sources[0]).toMatchObject({
            id: original.scene.activeId, revision: original.scene.entries[0].definition.identity.curveRevision,
        });
        expect(saved.rows.map((row: unknown[]) => row.slice(0, 6))).toEqual([
            ["Crossing", -1, null, -1, 1, 0],
            ["Crossing", 1, null, 1, 1, 2],
        ]);
        await plane.getByLabel("Plane offset d", { exact: true }).fill("2");
        await expect(rows).toHaveCount(0);

        await page.getByTestId("projects-toggle").click();
        const project = page.getByTestId("project-explorer-panel");
        await project.getByTestId("project-title").fill("Datum plane crossings");
        await project.getByTestId("project-save").click();
        await expect(project.getByTestId("project-message")).toContainText("Saved “Datum plane crossings”");
        const path = info.outputPath("plane-crossings.math3d.project-package.json");
        await app.app.evaluate(({ session }, target) => session.defaultSession.once("will-download", (_event, item) => item.setSavePath(target)), path);
        await project.getByTestId("project-export-resources").click();
        await expect.poll(() => readFile(path, "utf8").catch(() => "")).toContain(saved.id);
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
        await page.getByTestId("curve-scene-panel").getByText("Curve laboratory · contacts, distance, spline, exchange", { exact: true }).click();
        await page.getByTestId("curve-scene-laboratory").getByRole("button", { name: "Evidence", exact: true }).click();
        const evidence = page.getByTestId("curve-scene-workflow-evidence");
        await evidence.getByLabel("Retained Curve workflow", { exact: true }).selectOption(saved.id);
        await expect(evidence.getByRole("row").filter({ hasText: "Positive to negative" })).toHaveCount(1);
        await expect(evidence.getByRole("row").filter({ hasText: "Negative to positive" })).toHaveCount(1);
        expect((await read()).sceneEvidence.find((entry: { id: string }) => entry.id === saved.id)).toEqual(saved);
    } finally { await closeSurfaceApp(app); }
});
