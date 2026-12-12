import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

type TrimWorkspace = {
    scene: { entries: {
        id: string;
        definition: { identity: { curveRevision: number }; domain: { min: number; max: number } };
    }[] };
    sceneEvidence: { id: string; kind: string; label: string; settings: unknown }[];
};

test("Curve laboratory trims a nonuniform helix by distance and reopens its evidence", async ({}, info) => {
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
        await scene.getByLabel("Scene curve x expression", { exact: true }).fill("3*cos(t*t)");
        await scene.getByLabel("Scene curve y expression", { exact: true }).fill("3*sin(t*t)");
        await scene.getByLabel("Scene curve z expression", { exact: true }).fill("4*t*t");
        await scene.getByLabel("Scene curve domain maximum", { exact: true }).fill("2");
        const apply = scene.getByRole("button", { name: "Apply scene definition", exact: true });
        await apply.click();
        await scene.getByText("Curve laboratory · contacts, distance, spline, exchange", { exact: true }).click();
        const lab = scene.getByTestId("curve-scene-laboratory");
        await lab.getByRole("button", { name: "Distance", exact: true }).click();
        const distance = lab.getByTestId("curve-scene-distance");
        const budget = distance.getByLabel("distance sample budget", { exact: true });
        const analyze = distance.getByRole("button", { name: "Analyze and retain arc length", exact: true });
        const create = distance.getByRole("button", { name: "Create trimmed curve", exact: true });
        await budget.fill("128");
        await distance.getByLabel("Equal-distance count", { exact: true }).fill("17");
        await analyze.click();
        await expect(distance.getByRole("status")).toContainText("Retained 17 equal-distance samples");
        const start = distance.getByLabel(/^Start distance/), end = distance.getByLabel(/^End distance/);
        await start.fill("5");
        await end.fill("15");
        await expect(distance).toContainText("Increase the sample budget and rerun the study before trimming.");
        await expect(create).toBeDisabled();
        await expect(scene.getByTestId("curve-scene-entry")).toHaveCount(1);

        await budget.fill("4096");
        await analyze.click();
        await expect(create).toBeEnabled();
        await end.fill("4");
        await expect(create).toBeDisabled();
        await end.fill("15");
        await expect(create).toBeEnabled();
        await scene.getByLabel("Scene curve z expression", { exact: true }).fill("4*(t*t)");
        await apply.click();
        await expect(create).toBeDisabled();
        await expect(distance).toContainText("Rerun the distance study for the current inputs.");
        await expect(scene.getByTestId("curve-scene-entry")).toHaveCount(1);

        await analyze.click();
        await expect(create).toBeEnabled();
        const read = (): Promise<TrimWorkspace> => page.evaluate(() => JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1")!));
        const before = await read();
        const original = before.scene.entries[0];
        const study = before.sceneEvidence.filter(evidence => evidence.kind === "arc-length").at(-1)!;
        await create.click();
        await expect(distance.getByRole("status")).toContainText("Created a trimmed Curve");
        await expect(page.getByTestId("curve-scene-active-caption")).toContainText("Curve 1 · distance trim");
        await expect(scene.getByTestId("curve-scene-entry")).toHaveCount(2);
        const saved = await read();
        expect(saved.scene.entries[0]).toEqual(original);
        const { min, max } = saved.scene.entries[1].definition.domain;
        expect(Math.abs(min - 1)).toBeLessThan(2e-6);
        expect(Math.abs(max - Math.sqrt(3))).toBeLessThan(2e-6);
        expect(Math.abs(5 * (max ** 2 - min ** 2) - 10)).toBeLessThan(5e-5);
        const trim = saved.sceneEvidence.find(evidence => evidence.label === "Trim by distance")!;
        expect(trim.settings).toMatchObject({
            sourceEvidenceId: study.id, startDistance: 5, endDistance: 15,
            input: { id: original.id, revision: original.definition.identity.curveRevision }, interval: [min, max],
        });

        await page.getByTestId("projects-toggle").click();
        const project = page.getByTestId("project-explorer-panel");
        await project.getByTestId("project-title").fill("Distance trim");
        await project.getByTestId("project-save").click();
        await expect(project.getByTestId("project-message")).toContainText("Saved “Distance trim”");
        const path = info.outputPath("distance-trim.math3d.project-package.json");
        await app.app.evaluate(({ session }, target) => session.defaultSession.once("will-download", (_event, item) => item.setSavePath(target)), path);
        await project.getByTestId("project-export-resources").click();
        await expect.poll(() => readFile(path, "utf8").catch(() => "")).toContain(trim.id);
        await closeSurfaceApp(app);
        app = null;

        app = await launchSurfaceApp();
        page = app.page;
        await resetSurfaceAppState(page);
        await resizeSurfaceAppWindow(app, 1440, 1000);
        await page.getByRole("button", { name: "Curves", exact: true }).first().click();
        await page.getByTestId("projects-toggle").click();
        const incoming = page.getByTestId("project-explorer-panel");
        await incoming.getByTestId("project-import-file").setInputFiles(path);
        await expect(incoming.getByTestId("project-import-open")).toBeEnabled();
        await incoming.getByTestId("project-import-open").click();
        await page.getByTestId("projects-toggle").click();
        await page.getByRole("button", { name: "Curves", exact: true }).first().click();
        await page.getByTestId("curve-panel-scene").click();
        await expect(page.getByTestId("curve-scene-active-caption")).toContainText("Curve 1 · distance trim");
        const reopened = await read();
        expect(reopened.scene.entries).toEqual(saved.scene.entries);
        expect(reopened.sceneEvidence).toEqual(saved.sceneEvidence);
    } finally {
        await closeSurfaceApp(app);
    }
});
