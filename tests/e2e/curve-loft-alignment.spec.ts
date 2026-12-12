import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

type Construction = { operationId: string; request: { kind: string; parameters: Record<string, number | boolean> } };

test("Curves aligns two-profile surfaces and reopens their alignment from a portable Project", async ({}, info) => {
    test.setTimeout(300_000);
    let app: LaunchedSurfaceApp | null = null;
    try {
        app = await launchSurfaceApp();
        let { page } = app;
        await resetSurfaceAppState(page);
        await resizeSurfaceAppWindow(app, 1440, 1000);
        const openScene = async () => {
            await page.getByRole("button", { name: "Curves", exact: true }).first().click();
            await page.getByTestId("curve-panel-scene").click();
        };
        await openScene();
        const scene = page.getByTestId("curve-scene-panel");
        const createProfile = async (x: string, y: string, z: string, max: number) => {
            await scene.getByRole("button", { name: "New 3D Curve", exact: true }).click();
            await scene.getByLabel("Scene curve x expression", { exact: true }).fill(x);
            await scene.getByLabel("Scene curve y expression", { exact: true }).fill(y);
            await scene.getByLabel("Scene curve z expression", { exact: true }).fill(z);
            await scene.getByLabel("Scene curve domain maximum", { exact: true }).fill(String(max));
            await scene.getByRole("button", { name: "Apply scene definition", exact: true }).click();
        };
        await createProfile("cos(t)", "sin(t)", "0", 2 * Math.PI);
        await createProfile("-cos(t)", "-sin(t)", "2", 2 * Math.PI);
        await createProfile("t", "0", "0", 1);
        await createProfile("1-t", "0", "2", 1);
        const selectFirst = (name: string) => scene.getByRole("button", { name, exact: true }).click();
        const interop = page.getByTestId("curve-interoperability");
        const construction = page.getByTestId("curve-scene-construction");
        const second = construction.getByLabel("Second scene curve", { exact: true });
        const operation = construction.getByLabel("Scene surface operation", { exact: true });
        const shift = construction.getByLabel("Second seam offset", { exact: true });
        const reverse = construction.getByLabel("Reverse second curve", { exact: true });
        const commit = construction.getByRole("button", { name: "Commit scene surface construction", exact: true });
        const read = (): Promise<{ constructions: Construction[]; scene: unknown }> => page.evaluate(() =>
            JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1")!));

        await selectFirst("Curve 1");
        await operation.selectOption("loft");
        await second.selectOption({ label: "Curve 2" });
        await expect(shift).toBeEnabled();
        await shift.fill("1");
        await commit.click();
        await expect(interop.getByTestId("curve-interop-status")).toContainText("excluding, 1");
        await expect(interop.getByTestId("curve-construction-count")).toHaveText("Saved constructions: 0");
        await shift.fill("0.5");
        const profileState = (await read()).scene;
        await commit.click();
        await expect(interop.getByTestId("curve-construction-count")).toHaveText("Saved constructions: 1");
        expect((await read()).scene).toEqual(profileState);

        await selectFirst("Curve 3");
        await second.selectOption({ label: "Curve 4" });
        await operation.selectOption("ruled-surface");
        await expect(shift).toBeDisabled();
        await expect(shift).toHaveValue("0");
        await reverse.check();
        await commit.click();
        await expect(interop.getByTestId("curve-construction-count")).toHaveText("Saved constructions: 2");
        const before = await read();
        expect(before.constructions.map(({ request }) => request)).toEqual([
            expect.objectContaining({ kind: "loft", parameters: { tolerance: .001, secondSeamOffset: .5 } }),
            expect.objectContaining({ kind: "ruled-surface", parameters: { tolerance: .001, reverseSecondCurve: true } }),
        ]);

        await page.getByTestId("projects-toggle").click();
        const projects = page.getByTestId("project-explorer-panel");
        await projects.getByTestId("project-title").fill("Aligned profiles");
        await projects.getByTestId("project-save").click();
        await expect(projects.getByTestId("project-message")).toContainText("Saved “Aligned profiles”");
        const path = info.outputPath("aligned-profiles.math3d.project-package.json");
        await app.app.evaluate(({ session }, target) => session.defaultSession.once("will-download", (_event, item) => item.setSavePath(target)), path);
        await projects.getByTestId("project-export-resources").click();
        await expect.poll(() => readFile(path, "utf8").catch(() => "")).toContain(before.constructions[0].operationId);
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
        await expect(page.getByTestId("curve-construction-count")).toHaveText("Saved constructions: 2");
        expect((await read()).constructions).toEqual(before.constructions);
        for (const [label, kind] of [["Second curve forward · Seam offset 0.5", "loft"], ["Second curve reversed", "ruled-surface"]]) {
            const card = page.getByText(label, { exact: true }).locator("..");
            await card.getByRole("button", { name: "Open Surface", exact: true }).click();
            await expect(page.getByTestId("curve-construction-surface-lineage")).toContainText(kind + " · 2 Curve sources");
            await expect(page.getByTestId("surface-primary-viewer").locator("canvas").first()).toBeVisible();
            await page.getByTestId("curve-construction-return-source").click();
            await expect(page.getByTestId("curve-scene-panel")).toBeVisible();
        }
    } finally {
        await closeSurfaceApp(app);
    }
});
