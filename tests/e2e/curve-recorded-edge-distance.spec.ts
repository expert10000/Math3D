import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test("Curve laboratory measures and trims a recorded zigzag and reopens its distance evidence", async ({}, info) => {
    test.setTimeout(300_000);
    const points = Array.from({ length: 1025 }, (_, i) => [i, 0, i % 2]);
    const total = 1024 * Math.SQRT2;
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
        await lab.getByLabel("Imported curve name", { exact: true }).fill("Recorded zigzag");
        await lab.getByLabel("Curve point input", { exact: true }).fill(JSON.stringify(points));
        await lab.getByRole("button", { name: "Import ordered point curve", exact: true }).click();
        const entries = scene.getByTestId("curve-scene-entry");
        await expect(entries).toHaveCount(1);
        const read = () => page.evaluate(() => JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1")!));
        const original = (await read()).scene.entries[0];
        expect(original.definition.source.points).toEqual(points);

        await lab.getByRole("button", { name: "Distance", exact: true }).click();
        const pane = lab.getByTestId("curve-scene-distance");
        await expect(pane.getByLabel("distance sample budget", { exact: true })).toHaveCount(0);
        await pane.getByLabel("Equal-distance count", { exact: true }).fill("5");
        await pane.getByRole("button", { name: "Analyze and retain arc length", exact: true }).click();
        const status = pane.getByRole("status");
        await expect(status).toContainText("Retained 5 equal-distance samples from recorded edges.");
        await expect(pane.getByText(/^Recorded-edge length/)).toContainText("1024 segments");
        await pane.getByLabel("Distance probe", { exact: true }).fill(String(total / 2));
        await pane.getByRole("button", { name: "Probe retained distance", exact: true }).click();
        await expect(status).toContainText("t=0.500000000");
        const position = JSON.parse((await status.textContent())!.split(", position ").at(-1)!);
        expect(position.x).toBeCloseTo(512, 8);

        await pane.getByLabel(/^Start distance/).fill(String(total / 4));
        await pane.getByLabel(/^End distance/).fill(String(total * 3 / 4));
        const create = pane.getByRole("button", { name: "Create trimmed curve", exact: true });
        await expect(create).toBeEnabled();
        await create.click();
        await expect(entries).toHaveCount(2);
        const saved = await read();
        expect(saved.scene.entries[0]).toEqual(original);
        const { min, max } = saved.scene.entries[1].definition.domain;
        expect(min).toBeCloseTo(.25, 12);
        expect(max).toBeCloseTo(.75, 12);
        const measurement = saved.sceneEvidence.find((item: { settings: { operation?: string } }) =>
            item.settings.operation === "recorded-edge-distance");
        expect(measurement.summary["Recorded-edge length"]).toBeCloseTo(total, 8);
        expect(measurement.sources[0]).toMatchObject({
            id: original.id, revision: original.definition.identity.curveRevision,
        });

        await page.getByTestId("projects-toggle").click();
        const project = page.getByTestId("project-explorer-panel");
        await project.getByTestId("project-title").fill("Recorded-edge distance");
        await project.getByTestId("project-save").click();
        await expect(project.getByTestId("project-message")).toContainText("Saved “Recorded-edge distance”");
        const path = info.outputPath("recorded-edge-distance.math3d.project-package.json");
        await app.app.evaluate(({ session }, target) => session.defaultSession.once("will-download", (_event, item) => item.setSavePath(target)), path);
        await project.getByTestId("project-export-resources").click();
        await expect.poll(() => readFile(path, "utf8").catch(() => "")).toContain(measurement.id);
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
        await reopened.getByText("Curve laboratory · contacts, distance, spline, exchange", { exact: true }).click();
        await reopened.getByRole("button", { name: "Evidence", exact: true }).click();
        const report = reopened.getByTestId("curve-scene-workflow-evidence");
        await report.getByLabel("Retained Curve workflow", { exact: true }).selectOption(measurement.id);
        await expect(report).toContainText("Summed the stored polyline edges");
        await expect(report.getByTestId("curve-arc-length-budget-comparison")).toHaveCount(0);
        const restored = await read();
        expect(restored.scene.entries).toEqual(saved.scene.entries);
        expect(restored.sceneEvidence.find((item: { id: string }) => item.id === measurement.id)).toEqual(measurement);
    } finally { await closeSurfaceApp(app); }
});
