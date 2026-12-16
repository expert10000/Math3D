import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test("Extract a loop from an inspected recorded self-crossing and reopen the editable triangle", async ({}, info) => {
    test.setTimeout(300_000);
    const name = "Recorded trace", loopName = `${name} · extracted loop`;
    const corner = [expect.closeTo(0, 12), expect.closeTo(0, 12)];
    const triangle = [corner, [1, 1], [-1, 1], corner];
    let app: LaunchedSurfaceApp | null = null;
    try {
        app = await launchSurfaceApp();
        let { page } = app;
        const openScene = async () => {
            await page.getByRole("button", { name: "Curves", exact: true }).first().click();
            await page.getByTestId("curve-panel-scene").click();
        };
        const read = () => page.evaluate(() => JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1")!));
        await resetSurfaceAppState(page);
        await resizeSurfaceAppWindow(app, 1440, 1000);
        await openScene();
        const scene = page.getByTestId("curve-scene-panel");
        const entries = scene.getByTestId("curve-scene-entry");
        await scene.getByText("Curve laboratory · contacts, distance, spline, exchange", { exact: true }).click();
        const lab = scene.getByTestId("curve-scene-laboratory");
        await lab.getByRole("button", { name: "Fit & exchange", exact: true }).click();
        await lab.getByLabel("Point curve dimension", { exact: true }).selectOption("2");
        await lab.getByLabel("Point curve units", { exact: true }).fill("m");
        await lab.getByLabel("Imported curve name", { exact: true }).fill(name);
        await lab.getByLabel("Curve point input", { exact: true }).fill(JSON.stringify([[-1,-1], [1,1], [-1,1], [1,-1]]));
        await lab.getByRole("button", { name: "Import ordered point curve", exact: true }).click();
        await expect(entries).toHaveCount(1);
        const original = (await read()).scene.entries[0];

        await lab.getByRole("button", { name: "Contacts", exact: true }).click();
        const contacts = lab.getByTestId("curve-scene-contacts");
        await contacts.getByLabel("Contact analysis mode", { exact: true }).selectOption("self");
        await contacts.getByRole("button", { name: "Analyze and retain contacts", exact: true }).click();
        const inspect = contacts.getByRole("button", { name: "Inspect candidate 1", exact: true });
        const extract = contacts.getByRole("button", { name: "Extract loop", exact: true });
        await expect(extract).toHaveCount(0);
        await inspect.click();
        await expect(page.getByTestId("curve-viewer-contact")).toBeVisible();
        await expect(extract).toBeVisible();

        const showSource = scene.getByLabel(`Visible ${name}`, { exact: true });
        await showSource.uncheck();
        await expect(extract).toHaveCount(0);
        await showSource.check();
        await expect(inspect).toBeEnabled();
        await inspect.click();
        await extract.click();
        await expect(entries).toHaveCount(2);
        await expect(contacts.getByRole("status")).toContainText("Created an editable closed loop");
        await expect(scene.getByRole("button", { name: "Apply scene vertices", exact: true })).toBeEnabled();
        await expect.poll(async () => JSON.parse(await scene.getByLabel("Scene curve points").inputValue())).toEqual(triangle);

        await lab.getByRole("button", { name: "Distance", exact: true }).click();
        const distance = lab.getByTestId("curve-scene-distance");
        await distance.getByRole("button", { name: "Analyze and retain arc length", exact: true }).click();
        await expect(distance).toContainText(/Recorded-edge length 4\.828427\d* m · 3 segments/);

        const saved = await read(), loop = saved.scene.entries[1];
        expect(saved.scene.entries[0]).toEqual(original);
        expect(loop.definition.domain.closed).toBe(true);
        const evidence = saved.sceneEvidence.find((entry: { label: string }) => entry.label === "Extract loop at self-crossing");
        expect(evidence.settings).toMatchObject({
            startParameter: expect.closeTo(1 / 6, 12), endParameter: expect.closeTo(5 / 6, 12), outputId: loop.id,
        });
        expect(evidence.sources[0]).toMatchObject({
            id: original.id, revision: original.definition.identity.curveRevision, fingerprint: original.definition.fingerprint,
        });

        await page.getByTestId("projects-toggle").click();
        const project = page.getByTestId("project-explorer-panel");
        await project.getByTestId("project-title").fill("Recorded triangle loop");
        await project.getByTestId("project-save").click();
        await expect(project.getByTestId("project-message")).toContainText("Saved “Recorded triangle loop”");
        const path = info.outputPath("recorded-loop.math3d.project-package.json");
        await app.app.evaluate(({ session }, target) => session.defaultSession.once("will-download", (_event, item) => item.setSavePath(target)), path);
        await project.getByTestId("project-export-resources").click();
        await expect.poll(() => readFile(path, "utf8").catch(() => "")).toContain(evidence.id);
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
        await expect(reopened.getByTestId("curve-scene-entry")).toHaveCount(2);
        await reopened.getByRole("button", { name: loopName, exact: true }).click();
        await expect(reopened.getByRole("button", { name: "Apply scene vertices", exact: true })).toBeEnabled();
        await expect.poll(async () => JSON.parse(await reopened.getByLabel("Scene curve points").inputValue())).toEqual(loop.definition.source.points);
        const restored = await read();
        expect(restored.scene.entries).toEqual(saved.scene.entries);
        expect(restored.sceneEvidence.find((entry: { id: string }) => entry.id === evidence.id)).toEqual(evidence);
    } finally { await closeSurfaceApp(app); }
});
