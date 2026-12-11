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
