import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

type ContactStudy = {
    id: string;
    method: string;
    rows: unknown[][];
    settings: Record<string, unknown>;
    sources: { name: string; revision: number }[];
};

test("Recorded Curve self-intersections locate a narrow crossing and reopen the same evidence", async ({}, info) => {
    test.setTimeout(300_000);
    const { adaptCurveDefinition } = require(resolve("renderer/src/curveAnalysis/infrastructure.ts"));
    const { exportCurveSource } = require(resolve("renderer/src/curveAnalysis/curveFitExchange.ts"));
    const points = [
        ...Array.from({ length: 1025 }, (_, i) => [i, i === 511 ? 2 : 0, 0]),
        [1024, 3, 0], [510.25, 3, 0], [510.25, .25, 0],
    ];
    let app: LaunchedSurfaceApp | null = null;
    try {
        app = await launchSurfaceApp();
        let { page } = app;
        const openScene = async () => {
            await page.getByRole("button", { name: "Curves", exact: true }).first().click();
            await page.getByTestId("curve-panel-scene").click();
        };
        const journal = (): Promise<ContactStudy[]> => page.evaluate(() =>
            JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1")!).sceneEvidence
                .filter((entry: { kind: string }) => entry.kind === "contacts"));
        await resetSurfaceAppState(page);
        await resizeSurfaceAppWindow(app, 1440, 1000);
        await openScene();
        const scene = page.getByTestId("curve-scene-panel");
        await scene.getByText("Curve laboratory · contacts, distance, spline, exchange", { exact: true }).click();
        const lab = scene.getByTestId("curve-scene-laboratory");
        await lab.getByRole("button", { name: "Fit & exchange", exact: true }).click();
        const importSource = async (label: string, vertices: number[][], closed: boolean) => {
            const source = exportCurveSource(adaptCurveDefinition({
                id: label.toLowerCase().replaceAll(" ", "-"), label, revision: 1, representation: "polyline", dimension: 3, points: vertices,
                domain: { parameter: "u", min: 0, max: 1, closed, periodic: false },
                units: { position: "m", parameter: "unitless", angle: "rad" },
            }));
            await lab.getByLabel("Imported curve name", { exact: true }).fill(label);
            await lab.getByLabel("Curve point input", { exact: true }).fill(source);
            await lab.getByRole("button", { name: "Import complete curve source", exact: true }).click();
            await expect(scene.getByLabel(`Select ${label}`, { exact: true })).toBeVisible();
        };
        await importSource("Narrow return", points, false);
        await importSource("Square", [[0, 0, 0], [2, 0, 0], [2, 2, 0], [0, 2, 0]], true);
        await importSource("Backtrack", [[0, 0, 0], [3, 0, 0], [3, 0, 0], [1, 0, 0]], false);
        await lab.getByRole("button", { name: "Contacts", exact: true }).click();
        const contacts = lab.getByTestId("curve-scene-contacts");
        await scene.getByRole("button", { name: "Clear curve selection", exact: true }).click();
        await contacts.getByLabel("contacts sample budget", { exact: true }).fill("65");
        await contacts.getByLabel("contacts tolerance", { exact: true }).fill("0.00001");
        await contacts.getByLabel("Contact analysis mode", { exact: true }).selectOption("self");
        const analyze = contacts.getByRole("button", { name: "Analyze and retain contacts", exact: true });

        await scene.getByRole("button", { name: "Square", exact: true }).click();
        await analyze.click();
        await expect(contacts).toContainText("recorded edges 4");
        await expect(contacts).toContainText("No candidates");
        await scene.getByRole("button", { name: "Backtrack", exact: true }).click();
        await analyze.click();
        const retrace = contacts.getByRole("row").filter({ hasText: "overlap" });
        await expect(retrace).toContainText("A 0.111111 → 0.333333 · B 1.00000 → 0.666667");
        await retrace.getByRole("button", { name: "Inspect candidate 1" }).click();
        const overlay = page.getByTestId("curve-viewer-contact");
        await expect(overlay).toHaveAttribute("data-point-a", "2,0,0");
        await expect(overlay).toHaveAttribute("data-point-b", "2,0,0");
        await scene.getByRole("button", { name: "Narrow return", exact: true }).click();
        await expect(contacts.getByLabel("contacts sample budget", { exact: true })).toHaveCount(0);
        await analyze.click();
        await expect(contacts).toContainText("recorded edges 1027");
        const inspect = contacts.getByRole("button", { name: /^Inspect candidate/ });
        await expect(inspect).toHaveCount(1);
        await inspect.first().click();
        await expect(overlay).toBeVisible();
        for (const point of ["a", "b"]) {
            const xyz = (await overlay.getAttribute(`data-point-${point}`))!.split(",").map(Number);
            expect(xyz).toEqual([expect.closeTo(510.25, 9), expect.closeTo(.5, 9), 0]);
        }
        const saved = await journal();
        expect(saved).toHaveLength(3);
        const crossing = saved.find(study => study.sources[0].name === "Narrow return")!;
        expect(crossing.method).toContain("only when their edges overlap over an interval");
        expect(crossing.settings).toMatchObject({ geometry: "recorded-edges", mode: "self" });
        expect(crossing.sources).toEqual([expect.objectContaining({ name: "Narrow return", revision: 1 })]);
        expect(crossing.rows[0].slice(0, 4)).toEqual([
            "requested", "crossing", expect.closeTo(510.25 / 1027, 12), expect.closeTo((1026 + 10 / 11) / 1027, 12),
        ]);

        await page.getByTestId("projects-toggle").click();
        const project = page.getByTestId("project-explorer-panel");
        await project.getByTestId("project-title").fill("Recorded self-crossing");
        await project.getByTestId("project-save").click();
        await expect(project.getByTestId("project-message")).toContainText("Saved “Recorded self-crossing”");
        const path = info.outputPath("recorded-self-contact.math3d.project-package.json");
        await app.app.evaluate(({ session }, target) => session.defaultSession.once("will-download", (_event, item) => item.setSavePath(target)), path);
        await project.getByTestId("project-export-resources").click();
        await expect.poll(() => readFile(path, "utf8").catch(() => "")).toContain(crossing.id);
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
        await expect(reopened.getByTestId("curve-scene-entry")).toHaveCount(3);
        await expect.poll(journal).toEqual(saved);
        await reopened.getByText("Curve laboratory · contacts, distance, spline, exchange", { exact: true }).click();
        await reopened.getByRole("button", { name: "Evidence", exact: true }).click();
        await reopened.getByLabel("Retained Curve workflow", { exact: true }).selectOption(crossing.id);
        const evidence = reopened.getByTestId("curve-scene-workflow-evidence");
        await expect(evidence.getByRole("cell", { name: "crossing", exact: true })).toHaveCount(2);
        await expect(evidence).toContainText("only when their edges overlap over an interval");
    } finally { await closeSurfaceApp(app); }
});
