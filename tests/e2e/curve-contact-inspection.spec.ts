import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

type ContactWorkspaceSnapshot = {
    scene: { entries: {
        id: string;
        definition: { identity: { curveRevision: number }; domain: { min: number; max: number } };
    }[] };
    sceneEvidence: {
        id: string;
        kind: string;
        label: string;
        settings: unknown;
        summary: Record<string, number>;
    }[];
};

test("Curve contacts inspect both runs and clear the viewport after source changes", async ({}, info) => {
    let app: LaunchedSurfaceApp | null = null;
    try {
        app = await launchSurfaceApp();
        const { page } = app;
        await resetSurfaceAppState(page);
        await page.getByRole("button", { name: "Curves", exact: true }).first().click();
        await page.getByTestId("curve-panel-scene").click();
        const scene = page.getByTestId("curve-scene-panel");
        const setCurve = async (x: string, y: string, z: string) => {
            await scene.getByLabel("Scene curve x expression", { exact: true }).fill(x);
            await scene.getByLabel("Scene curve y expression", { exact: true }).fill(y);
            await scene.getByLabel("Scene curve z expression", { exact: true }).fill(z);
            await scene.getByRole("button", { name: "Apply scene definition", exact: true }).click();
        };
        const create = scene.getByRole("button", { name: "New 3D Curve", exact: true });
        await create.click();
        await setCurve("t", "0", "0");
        await create.click();
        await setCurve("t", "0.00005", "0");
        await scene.getByRole("button", { name: "Select all curves", exact: true }).click();
        const labToggle = scene.getByText("Curve laboratory · contacts, distance, spline, exchange", { exact: true });
        await labToggle.click();
        const contacts = scene.getByTestId("curve-scene-contacts");
        const analyze = contacts.getByRole("button", { name: "Analyze and retain contacts", exact: true });
        const run = contacts.getByRole("combobox", { name: "Contact run", exact: true });
        const inspect = contacts.getByRole("button", { name: "Inspect candidate 1", exact: true });
        const detail = contacts.getByTestId("curve-contact-inspection-detail");
        const overlay = page.getByTestId("curve-viewer-contact");
        await contacts.getByLabel("contacts sample budget", { exact: true }).fill("128");
        await analyze.click();
        await expect(run).toHaveValue("refined");
        await expect(contacts.getByText("No candidates at the refined tolerance.", { exact: true })).toBeVisible();
        await run.selectOption("requested");
        await expect(contacts.getByRole("cell", { name: "near-contact", exact: true }).first()).toBeVisible();
        await inspect.click();
        await expect(detail).toContainText("Gap 0.00005 scene-unit");
        await expect(overlay).toHaveAttribute("data-has-gap", "true");
        await expect(contacts.getByRole("button", { name: "Split both at crossing", exact: true })).toHaveCount(0);
        await run.selectOption("refined");
        await expect(overlay).toHaveCount(0);
        await expect(inspect).toHaveCount(0);
        await run.selectOption("requested");
        await inspect.click();
        await expect(overlay).toBeVisible();
        const visibleA = scene.getByLabel("Visible Curve 1", { exact: true });
        await visibleA.uncheck();
        await expect(overlay).toHaveCount(0);
        await expect(inspect).toBeDisabled();
        await visibleA.check();
        await expect(inspect).toBeEnabled();
        await expect(overlay).toHaveCount(0);
        await inspect.click();
        await expect(overlay).toBeVisible();

        const journal = () => page.evaluate(() => JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1")!).sceneEvidence
            .filter((entry: { kind: string }) => entry.kind === "contacts"));
        const [nearMiss] = await journal();
        await setCurve("0.4", "t-0.7", "2");
        await expect(overlay).toHaveCount(0);
        await expect(inspect).toBeDisabled();
        expect(await journal()).toEqual([nearMiss]);

        await contacts.getByLabel("Contact analysis mode", { exact: true }).selectOption("closest");
        await analyze.click();
        await expect(run).toHaveValue("refined");
        await inspect.click();
        await expect(overlay).toHaveAttribute("data-has-gap", "true");
        const a = (await overlay.getAttribute("data-point-a"))!.split(",").map(Number);
        const b = (await overlay.getAttribute("data-point-b"))!.split(",").map(Number);
        expect(a).toEqual([expect.closeTo(.4, 8), 0, 0]);
        expect(b).toEqual([.4, expect.closeTo(0, 8), 2]);
        await expect(detail).toContainText("Gap 2 scene-unit");
        const viewer = page.getByTestId("curve-scene-viewer");
        await expect(viewer.getByTestId("curve-viewer-canvas").locator("canvas")).toBeVisible();
        await viewer.getByRole("button", { name: "View controls", exact: true }).click();
        await viewer.getByRole("button", { name: "Hide view controls", exact: true }).click();
        await viewer.screenshot({ path: info.outputPath("curve-contact-gap.png") });

        await labToggle.click();
        await expect(overlay).toHaveCount(0);
        await labToggle.click();
        await expect(overlay).toHaveCount(0);
        await scene.getByRole("button", { name: "Evidence", exact: true }).click();
        await scene.getByLabel("Retained Curve workflow", { exact: true }).selectOption(nearMiss.id);
        await expect(scene.getByText(/^Contains archived or missing source generations/)).toBeVisible();
        await expect(scene.getByTestId("curve-scene-workflow-evidence").getByRole("cell", { name: "near-contact", exact: true }).first()).toBeVisible();
    } finally {
        await closeSurfaceApp(app);
    }
});

test("Curve contacts split both evaluators at a full-precision crossing and reopen the branches", async ({}, info) => {
    test.setTimeout(240_000);
    let app: LaunchedSurfaceApp | null = null;
    try {
        app = await launchSurfaceApp();
        let { page } = app;
        const openScene = async (ctx: LaunchedSurfaceApp) => {
            await resetSurfaceAppState(ctx.page);
            await resizeSurfaceAppWindow(ctx, 1440, 1000);
            await ctx.page.getByRole("button", { name: "Curves", exact: true }).first().click();
            await ctx.page.getByTestId("curve-panel-scene").click();
        };
        await openScene(app);
        const readWorkspace = (): Promise<ContactWorkspaceSnapshot> => page.evaluate(() =>
            JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1")!));
        let scene = page.getByTestId("curve-scene-panel");
        const setCurve = async (x: string, y: string) => {
            await scene.getByLabel("Scene curve x expression", { exact: true }).fill(x);
            await scene.getByLabel("Scene curve y expression", { exact: true }).fill(y);
            await scene.getByRole("button", { name: "Apply scene definition", exact: true }).click();
        };
        const x = "0.3141592653589793";
        const u = "0.2718281828459045";
        const create = scene.getByRole("button", { name: "New 2D Curve", exact: true });
        await create.click();
        await setCurve("t", "0");
        await create.click();
        await setCurve(x, "t-" + u);
        await scene.getByRole("button", { name: "Select all curves", exact: true }).click();
        await scene.getByText("Curve laboratory · contacts, distance, spline, exchange", { exact: true }).click();
        const contacts = scene.getByTestId("curve-scene-contacts");
        await contacts.getByLabel("contacts sample budget", { exact: true }).fill("128");
        await contacts.getByLabel("contacts tolerance", { exact: true }).fill("0.00000001");
        const analyze = contacts.getByRole("button", { name: "Analyze and retain contacts", exact: true });
        const run = contacts.getByRole("combobox", { name: "Contact run", exact: true });
        const inspect = contacts.getByRole("row", { name: /^crossing/ }).getByRole("button", { name: /^Inspect candidate/ });
        const split = contacts.getByRole("button", { name: "Split both at crossing", exact: true });
        const overlay = page.getByTestId("curve-viewer-contact");
        await analyze.click();
        await expect(run).toHaveValue("refined");
        await expect(split).toHaveCount(0);
        await inspect.click();
        await expect(split).toBeVisible();
        await expect(overlay).toBeVisible();
        await run.selectOption("requested");
        await expect(split).toHaveCount(0);
        await inspect.click();
        await expect(split).toBeVisible();
        const visibleA = scene.getByLabel("Visible Curve 1", { exact: true });
        await visibleA.uncheck();
        await expect(overlay).toHaveCount(0);
        await expect(split).toHaveCount(0);
        await visibleA.check();
        await inspect.click();
        await expect(split).toBeVisible();
        await setCurve(x, "(t-" + u + ")");
        await expect(split).toHaveCount(0);
        await expect(inspect).toBeDisabled();
        await expect(scene.getByTestId("curve-scene-entry")).toHaveCount(2);

        await analyze.click();
        await expect(run).toHaveValue("refined");
        await inspect.click();
        await expect(contacts.getByRole("row", { name: /^crossing/ })).toContainText("0.314159 / 0.271828");
        const before = await readWorkspace();
        const contactStudy = before.sceneEvidence.filter(entry => entry.kind === "contacts").at(-1)!;
        const originals = before.scene.entries;
        await split.click();
        await expect(contacts.getByRole("status")).toContainText("Created four split branches");
        await expect(scene.getByTestId("curve-scene-entry")).toHaveCount(6);
        await expect(overlay).toHaveCount(0);
        const branchNames = ["Curve 1 · before crossing", "Curve 1 · after crossing", "Curve 2 · before crossing", "Curve 2 · after crossing"];
        for (const name of branchNames) {
            await scene.getByRole("button", { name, exact: true }).click();
            await expect(page.getByTestId("curve-scene-active-caption")).toContainText(name);
        }
        const after = await readWorkspace();
        expect(after.scene.entries.slice(0, 2)).toEqual(originals);
        const branches = after.scene.entries.slice(2);
        expect(branches.map(({ definition }) => [definition.domain.min, definition.domain.max]))
            .toEqual([[0, Number(x)], [Number(x), 1], [0, Number(u)], [Number(u), 1]]);
        const savedSplit = after.sceneEvidence.find(entry => entry.label === "Split both at crossing")!;
        expect(savedSplit.settings).toMatchObject({
            operation: "split-at-crossing", run: "refined", sourceEvidenceId: contactStudy.id,
            inputs: originals.map(({ id, definition }, index) => ({
                id, revision: definition.identity.curveRevision, parameter: Number(index === 0 ? x : u),
            })),
        });
        expect(savedSplit.summary["Endpoint gap"]).toBeLessThan(1e-10);

        await page.getByTestId("projects-toggle").click();
        const project = page.getByTestId("project-explorer-panel");
        await project.getByTestId("project-title").fill("Crossing split");
        await project.getByTestId("project-save").click();
        await expect(project.getByTestId("project-message")).toContainText("Saved “Crossing split”");
        const path = info.outputPath("crossing-split.math3d.project-package.json");
        await app.app.evaluate(({ session }, target) => session.defaultSession.once("will-download", (_event, item) => item.setSavePath(target)), path);
        await project.getByTestId("project-export-resources").click();
        await expect.poll(() => readFile(path, "utf8").catch(() => "")).toContain(savedSplit.id);
        await closeSurfaceApp(app);
        app = null;

        app = await launchSurfaceApp();
        page = app.page;
        await openScene(app);
        await page.getByTestId("projects-toggle").click();
        const incoming = page.getByTestId("project-explorer-panel");
        await incoming.getByTestId("project-import-file").setInputFiles(path);
        await expect(incoming.getByTestId("project-import-open")).toBeEnabled();
        await incoming.getByTestId("project-import-open").click();
        await page.getByTestId("projects-toggle").click();
        await page.getByRole("button", { name: "Curves", exact: true }).first().click();
        await page.getByTestId("curve-panel-scene").click();
        scene = page.getByTestId("curve-scene-panel");
        await expect(scene.getByTestId("curve-scene-entry")).toHaveCount(6);
        const restored = await readWorkspace();
        expect(restored.scene.entries).toEqual(after.scene.entries);
        expect(restored.sceneEvidence).toEqual(after.sceneEvidence);
        await scene.getByRole("button", { name: branchNames[0], exact: true }).click();
        await expect(page.getByTestId("curve-scene-active-caption")).toContainText(branchNames[0]);
    } finally {
        await closeSurfaceApp(app);
    }
});

test("Curve contacts retain and inspect separate visits to the same point", async () => {
    let app: LaunchedSurfaceApp | null = null;
    try {
        app = await launchSurfaceApp();
        const { page } = app;
        await resetSurfaceAppState(page);
        await page.getByRole("button", { name: "Curves", exact: true }).first().click();
        await page.getByTestId("curve-panel-scene").click();
        const scene = page.getByTestId("curve-scene-panel");
        await scene.getByText("Curve laboratory · contacts, distance, spline, exchange", { exact: true }).click();
        const lab = scene.getByTestId("curve-scene-laboratory");
        await lab.getByRole("button", { name: "Fit & exchange", exact: true }).click();
        const exchange = lab.getByTestId("curve-scene-exchange");
        const importPoints = async (name: string, points: number[][], expectedCount: number) => {
            await exchange.getByLabel("Imported curve name", { exact: true }).fill(name);
            await exchange.getByLabel("Curve point input", { exact: true }).fill(JSON.stringify(points));
            await exchange.getByRole("button", { name: "Import ordered point curve", exact: true }).click();
            await expect(scene.getByTestId("curve-scene-entry")).toHaveCount(expectedCount);
        };
        await importPoints("Line", [[0, 0], [1, 0]], 1);
        await importPoints("Two passes", [[.5, -.5], [.5, .5], [.75, .5], [.5, .5], [.5, -.5]], 2);
        await scene.getByRole("button", { name: "Select all curves", exact: true }).click();
        await lab.getByRole("button", { name: "Contacts", exact: true }).click();
        const contacts = lab.getByTestId("curve-scene-contacts");
        await expect(contacts.getByLabel("contacts sample budget", { exact: true })).toHaveCount(0);
        await contacts.getByRole("button", { name: "Analyze and retain contacts", exact: true }).click();
        await expect(contacts.getByRole("combobox", { name: "Contact run", exact: true })).toHaveValue("refined");
        const crossingRows = contacts.getByRole("row", { name: /^crossing/ });
        await expect(crossingRows).toHaveCount(2);
        const first = crossingRows.filter({ hasText: "0.500000 / 0.125000" }).getByRole("button", { name: /^Inspect candidate/ });
        const second = crossingRows.filter({ hasText: "0.500000 / 0.875000" }).getByRole("button", { name: /^Inspect candidate/ });
        const overlay = page.getByTestId("curve-viewer-contact");
        await first.click();
        await expect(first).toHaveAttribute("aria-pressed", "true");
        await expect(second).toHaveAttribute("aria-pressed", "false");
        await expect(overlay).toHaveAttribute("data-point-a", "0.5,0,0");
        await second.click();
        await expect(second).toHaveAttribute("aria-pressed", "true");
        await expect(first).toHaveAttribute("aria-pressed", "false");
        await expect(overlay).toHaveAttribute("data-point-b", "0.5,0,0");

        const refinedPairs = () => page.evaluate(() => JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1")!).sceneEvidence
            .find((entry: { kind: string }) => entry.kind === "contacts")?.rows
            .filter((row: unknown[]) => row[0] === "refined" && row[1] === "crossing")
            .map((row: unknown[]) => row.slice(2, 4)));
        await expect.poll(refinedPairs).toEqual([[.5, .125], [.5, .875]]);
        await lab.getByRole("button", { name: "Evidence", exact: true }).click();
        await expect(overlay).toHaveCount(0);
        const savedRows = lab.getByTestId("curve-scene-workflow-evidence").getByRole("row", { name: /^refined crossing/ });
        await expect(savedRows).toHaveCount(2);
        await expect(savedRows.nth(0)).toContainText("0.125");
        await expect(savedRows.nth(1)).toContainText("0.875");
    } finally {
        await closeSurfaceApp(app);
    }
});
