import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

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
        await contacts.getByLabel("contacts sample budget", { exact: true }).fill("128");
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
