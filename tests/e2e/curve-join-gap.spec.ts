import { expect, test } from "@playwright/test";
import { resolve } from "node:path";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

function legacyJoinProject() {
    const core: typeof import("../../packages/core/src/index") = require(resolve("packages/core/src/index.ts"));
    const sceneModel = require(resolve("renderer/src/curveAnalysis/curveScene.ts"));
    const { adaptCurveDefinition } = require(resolve("renderer/src/curveAnalysis/infrastructure.ts"));
    const { createCurveAnalysisWorkspaceDocument } = require(resolve("renderer/src/curveAnalysis/persistence.ts"));
    const line = (id: string, x: string) => adaptCurveDefinition({
        id, label: id, revision: 1, representation: "parametric", dimension: 2, expressions: { x, y: "0" },
        domain: { parameter: "t", min: 0, max: 1, closed: false, periodic: false },
        units: { position: "m", parameter: "unitless", angle: "rad" },
    });
    const first = sceneModel.addSceneCurve(sceneModel.emptyCurveScene(), line("A", "t"), null, { id: "A" });
    const pair = { ...sceneModel.addSceneCurve(first, line("B", "3+t"), null, { id: "B" }), selectedIds: ["A", "B"] };
    const joined = sceneModel.commitScenePreview(pair, sceneModel.scenePreview(pair, "join", { tolerance: 2 }));
    const entry = joined.entries[2];
    // Keep the historically recorded jump and archive it at the old default tolerance.
    const recipe = { version: 1, operation: "join", branch: 0, parameters: { tolerance: 1e-5 }, inputs: pair.entries.map(row => row.definition) };
    const definition = { ...entry.definition, source: { ...entry.definition.source, settings: { recipe: JSON.stringify(recipe) } } };
    const edited = sceneModel.editSceneCurve(joined, entry.id, { definition });
    edited.entries[2].origin!.parameters = recipe.parameters;
    const withReverse = sceneModel.commitScenePreview(edited, sceneModel.scenePreview(edited, "reverse"));
    const reversed = withReverse.entries[3];
    const blank = core.createMixedWorkspaceDocument({
        entries: [], activeDocumentIds: [], artifacts: [], results: [], relations: [], committedSelection: null, constructions: [],
    });
    const workspace = sceneModel.attachCurveWorkspace(blank, createCurveAnalysisWorkspaceDocument({ scene: withReverse }));
    const project = core.createMath3DProject(workspace, { stableKey: "legacy-curve-join-gap", title: "Legacy disconnected join" });
    return {
        contents: core.serializeMath3DProject(project),
        joined: { id: entry.id, name: entry.name, points: entry.previewPoints, revision: edited.entries[2].definition.identity.curveRevision },
        reversed: { id: reversed.id, name: reversed.name, points: reversed.previewPoints },
    };
}

test("Curve Scene and Recipes check join endpoints before creating or regenerating a path", async () => {
    test.setTimeout(180_000);
    let app: LaunchedSurfaceApp | null = null;
    try {
        app = await launchSurfaceApp();
        const { page } = app;
        await resetSurfaceAppState(page);
        await resizeSurfaceAppWindow(app, 1440, 1000);
        await page.getByRole("button", { name: "Curves", exact: true }).first().click();
        await page.getByTestId("curve-panel-scene").click();
        const scene = page.getByTestId("curve-scene-panel");
        const newLine = scene.getByRole("button", { name: "New 2D Curve", exact: true });
        const x = scene.getByLabel("Scene curve x expression", { exact: true });
        const y = scene.getByLabel("Scene curve y expression", { exact: true });
        const apply = scene.getByRole("button", { name: "Apply scene definition", exact: true });
        const preview = scene.getByRole("button", { name: "Preview selected join", exact: true });
        const commit = scene.getByRole("button", { name: "Commit scene derivative", exact: true });
        const entries = scene.getByTestId("curve-scene-entry");
        await newLine.click();
        await y.fill("0");
        await apply.click();
        await newLine.click();
        await x.fill("3+t");
        await y.fill("0");
        await apply.click();
        await scene.getByRole("button", { name: "Select all curves", exact: true }).click();
        await preview.click();
        await expect(scene).toContainText("Curve 1 end (1, 0) → Curve 2 start (3, 0). Endpoint gap 2 scene-unit · Tolerance 0.00001 scene-unit.");
        await expect(commit).toBeDisabled();

        const recipes = scene.getByTestId("curve-scene-recipes");
        await recipes.getByLabel("Scene recipe operation").selectOption("join");
        await recipes.getByRole("button", { name: "Preview recipe", exact: true }).click();
        await expect(recipes.getByRole("status")).toContainText("Endpoint gap 2 scene-unit");
        await recipes.getByRole("button", { name: "Commit evaluator recipe", exact: true }).click();
        await expect(recipes.getByRole("status")).toContainText("Endpoint gap 2 scene-unit");
        await expect(entries).toHaveCount(2);

        await x.fill("2-t");
        await apply.click();
        await preview.click();
        await expect(scene).toContainText("Curve 1 end (1, 0) → Curve 2 end (1, 0). Endpoint gap 0 scene-unit");
        await commit.click();
        await expect(entries).toHaveCount(3);

        await scene.getByText("Curve laboratory · contacts, distance, spline, exchange", { exact: true }).click();
        const lab = scene.getByTestId("curve-scene-laboratory");
        await lab.getByRole("button", { name: "Distance", exact: true }).click();
        const distance = lab.getByTestId("curve-scene-distance");
        await distance.getByRole("button", { name: "Analyze and retain arc length", exact: true }).click();
        await expect(distance).toContainText("Refined length 2.0000000 scene-unit");

        await entries.nth(1).getByRole("button", { name: "Curve 2", exact: true }).click();
        await x.fill("3+t");
        await apply.click();
        await recipes.getByRole("button", { name: "Regenerate stale recipes", exact: true }).click();
        await expect(recipes.getByRole("status")).toContainText("Endpoint gap 2 scene-unit");
        await expect(entries.last()).toContainText("r1 · stale");
    } finally { await closeSurfaceApp(app); }
});

test("A portable Project preserves a saved join gap through reversal and can measure a continuous trim", async () => {
    test.setTimeout(180_000);
    const fixture = legacyJoinProject();
    let app: LaunchedSurfaceApp | null = null;
    try {
        app = await launchSurfaceApp();
        const { page } = app;
        await resetSurfaceAppState(page);
        await resizeSurfaceAppWindow(app, 1440, 1000);
        await page.getByTestId("projects-toggle").click();
        const incoming = page.getByTestId("project-explorer-panel");
        await incoming.getByTestId("project-import-file").setInputFiles({
            name: "legacy-join.math3d.project.json", mimeType: "application/json", buffer: Buffer.from(fixture.contents),
        });
        await expect(incoming.getByTestId("project-import-open")).toBeEnabled();
        await incoming.getByTestId("project-import-open").click();
        await page.getByTestId("projects-toggle").click();
        await page.getByRole("button", { name: "Curves", exact: true }).first().click();
        await page.getByTestId("curve-panel-scene").click();
        const scene = page.getByTestId("curve-scene-panel");
        const entries = scene.getByTestId("curve-scene-entry");
        await expect(entries).toHaveCount(4);
        await scene.getByRole("button", { name: fixture.reversed.name, exact: true }).click();
        await expect(page.getByTestId("curve-scene-active-caption")).toContainText(fixture.reversed.name);
        await scene.getByText("Curve laboratory · contacts, distance, spline, exchange", { exact: true }).click();
        const lab = scene.getByTestId("curve-scene-laboratory");
        await lab.getByRole("button", { name: "Distance", exact: true }).click();
        const distance = lab.getByTestId("curve-scene-distance");
        const analyze = distance.getByRole("button", { name: "Analyze and retain arc length", exact: true });
        const create = distance.getByRole("button", { name: "Create trimmed curve", exact: true });
        await analyze.click();
        await expect(distance.getByRole("status")).toContainText("Global distance is unavailable across the stored join.");
        await expect(distance.getByRole("status")).toContainText(`Saved join ${fixture.joined.name} r${fixture.joined.revision}.`);
        await expect(distance.getByRole("status")).toContainText("Endpoint gap 2 m · Tolerance 0.00001 m");
        await expect(create).toBeDisabled();
        await expect(distance.getByText("Refined length", { exact: false })).toHaveCount(0);
        const state = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1")!));
        for (const entry of [fixture.joined, fixture.reversed])
            expect(state.scene.entries.find((row: { id: string }) => row.id === entry.id).previewPoints).toEqual(entry.points);
        const evidence = state.sceneEvidence.at(-1);
        expect(evidence.sources[0].id).toBe(fixture.reversed.id);
        expect(evidence.summary).toMatchObject({ "Global distance axis available": false, "Join endpoint gap": 2 });

        await scene.getByRole("button", { name: fixture.joined.name, exact: true }).click();
        const recipes = scene.getByTestId("curve-scene-recipes");
        await recipes.getByLabel("Scene recipe operation").selectOption("trim");
        await recipes.getByLabel("Recipe trim start").fill("1.25");
        await recipes.getByLabel("Recipe trim end").fill("2");
        await recipes.getByRole("button", { name: "Commit evaluator recipe", exact: true }).click();
        await expect(entries).toHaveCount(5);
        await analyze.click();
        await expect(distance).toContainText("Refined length 0.75000000 m");
        await distance.getByLabel(/^End distance/).fill("0.5");
        await expect(create).toBeEnabled();
    } finally { await closeSurfaceApp(app); }
});
