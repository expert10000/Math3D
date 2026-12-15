import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

type SavedContactStudy = {
    id: string;
    method: string;
    settings: Record<string, unknown>;
    sources: { name: string; revision: number }[];
    rows: unknown[][];
};

test("Curve pair contacts use recorded edges and preserve their evidence in a portable Project", async ({}, info) => {
    test.setTimeout(300_000);
    const { adaptCurveDefinition } = require(resolve("renderer/src/curveAnalysis/infrastructure.ts"));
    const { exportCurveSource } = require(resolve("renderer/src/curveAnalysis/curveFitExchange.ts"));
    const source = (name: string, points: number[][], closed = false) => exportCurveSource(adaptCurveDefinition({
        id: name.toLowerCase().replaceAll(" ", "-"), label: name, revision: 1, representation: "polyline", dimension: 2, points,
        domain: { parameter: "u", min: 0, max: 1, closed, periodic: false },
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
        await resetSurfaceAppState(page);
        await resizeSurfaceAppWindow(app, 1440, 1000);
        await openScene();
        const scene = page.getByTestId("curve-scene-panel");
        await scene.getByText("Curve laboratory · contacts, distance, spline, exchange", { exact: true }).click();
        const lab = scene.getByTestId("curve-scene-laboratory");
        const contacts = lab.getByTestId("curve-scene-contacts");
        await lab.getByRole("button", { name: "Fit & exchange", exact: true }).click();
        const importSource = async (name: string, points: number[][], closed = false) => {
            await lab.getByLabel("Imported curve name", { exact: true }).fill(name);
            await lab.getByLabel("Curve point input", { exact: true }).fill(source(name, points, closed));
            await lab.getByRole("button", { name: "Import complete curve source", exact: true }).click();
            await expect(scene.getByLabel(`Select ${name}`, { exact: true })).toBeVisible();
        };
        await importSource("Spike", Array.from({ length: 1025 }, (_, i) => [i, i === 1 ? 2 : 0]));
        await importSource("Spike gauge", [[0, 1], [2, 1]]);
        await importSource("Triangle", [[0, 0], [3, 0], [3, 4]], true);
        await importSource("Seam gauge", [[1, 2], [2, 2]]);
        await importSource("Long baseline", Array.from({ length: 1001 }, (_, i) => [i, -1]));

        await lab.getByRole("button", { name: "Contacts", exact: true }).click();
        await scene.getByRole("button", { name: "Clear curve selection", exact: true }).click();
        await contacts.getByLabel("contacts sample budget", { exact: true }).fill("65");
        await contacts.getByLabel("contacts tolerance", { exact: true }).fill("0.00001");
        const selectPair = async (first: string, second: string) => {
            await scene.getByRole("button", { name: "Clear curve selection", exact: true }).click();
            for (const name of [first, second]) await scene.getByLabel(`Select ${name}`, { exact: true }).check();
        };
        const inspect = contacts.getByRole("button", { name: /^Inspect candidate/ });
        const analyze = contacts.getByRole("button", { name: "Analyze and retain contacts", exact: true });
        const overlay = page.getByTestId("curve-viewer-contact");
        const inspectAt = async (index: number, x: number, y: number) => {
            await inspect.nth(index).click();
            await expect(overlay).toBeVisible();
            for (const point of ["a", "b"]) {
                const xyz = (await overlay.getAttribute(`data-point-${point}`))!.split(",").map(Number);
                expect(xyz).toEqual([expect.closeTo(x, 9), expect.closeTo(y, 9), 0]);
            }
        };
        const journal = (): Promise<SavedContactStudy[]> => page.evaluate(() =>
            JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1")!).sceneEvidence
                .filter((entry: { kind: string }) => entry.kind === "contacts"));

        await selectPair("Spike", "Spike gauge");
        await expect(contacts.getByLabel("contacts sample budget", { exact: true })).toHaveCount(0);
        await analyze.click();
        await expect(contacts).toContainText("recorded edges 1024 / 1");
        await expect(inspect).toHaveCount(2);
        await inspectAt(0, .5, 1);
        await inspectAt(1, 1.5, 1);

        await selectPair("Triangle", "Seam gauge");
        await expect(overlay).toHaveCount(0);
        await analyze.click();
        await expect(contacts).toContainText("recorded edges 3 / 1");
        await expect(inspect).toHaveCount(1);
        await inspectAt(0, 1.5, 2);
        const saved = await journal();
        expect(saved).toHaveLength(2);
        const seam = saved.find(entry => entry.sources[0].name === "Triangle")!;
        expect(seam.method).toContain("recorded polyline edges");
        expect(seam.settings).toMatchObject({ geometry: "recorded-edges" });
        expect(seam.sources.map(({ name, revision }) => [name, revision])).toEqual([["Triangle", 1], ["Seam gauge", 1]]);
        expect(seam.rows[0].slice(0, 7)).toEqual(["requested", "crossing",
            expect.closeTo(5 / 6, 12), expect.closeTo(.5, 12), expect.closeTo(1.5, 12), expect.closeTo(2, 12), 0]);

        await selectPair("Spike", "Long baseline");
        await analyze.click();
        await expect(contacts.getByRole("status")).toContainText("1,000,000 edge-pair limit");
        expect(await journal()).toEqual(saved);

        await page.getByTestId("projects-toggle").click();
        const project = page.getByTestId("project-explorer-panel");
        await project.getByTestId("project-title").fill("Recorded edge contacts");
        await project.getByTestId("project-save").click();
        await expect(project.getByTestId("project-message")).toContainText("Saved “Recorded edge contacts”");
        const path = info.outputPath("recorded-edge-contacts.math3d.project-package.json");
        await app.app.evaluate(({ session }, target) => session.defaultSession.once("will-download", (_event, item) => item.setSavePath(target)), path);
        await project.getByTestId("project-export-resources").click();
        await expect.poll(() => readFile(path, "utf8").catch(() => "")).toContain(seam.id);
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
        await expect(reopened.getByTestId("curve-scene-entry")).toHaveCount(5);
        await expect.poll(journal).toEqual(saved);
        await reopened.getByText("Curve laboratory · contacts, distance, spline, exchange", { exact: true }).click();
        await reopened.getByRole("button", { name: "Evidence", exact: true }).click();
        await reopened.getByLabel("Retained Curve workflow", { exact: true }).selectOption(seam.id);
        await expect(reopened.getByTestId("curve-scene-workflow-evidence").getByRole("cell", { name: "crossing", exact: true })).toHaveCount(2);
    } finally { await closeSurfaceApp(app); }
});
