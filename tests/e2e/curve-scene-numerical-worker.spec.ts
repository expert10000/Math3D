import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test("Curve laboratory cancels pending studies and only retains results for current inputs", async () => {
    let app: LaunchedSurfaceApp | null = null;
    try {
        app = await launchSurfaceApp();
        const { page } = app;
        await resetSurfaceAppState(page);
        await page.getByRole("button", { name: "Curves", exact: true }).first().click();
        await page.getByTestId("curve-panel-scene").click();
        const scene = page.getByTestId("curve-scene-panel");
        await scene.getByRole("button", { name: "New 2D Curve", exact: true }).click();
        await scene.getByRole("button", { name: "New 2D Curve", exact: true }).click();
        await scene.getByRole("button", { name: "Select all curves", exact: true }).click();
        await scene.getByText("Curve laboratory · contacts, distance, spline, exchange", { exact: true }).click();
        const lab = scene.getByTestId("curve-scene-laboratory");
        await page.evaluate(() => {
            const post = Worker.prototype.postMessage;
            const terminate = Worker.prototype.terminate;
            const state = { hold: true, terminated: 0 };
            const pending = new Map<Worker, unknown>();
            Object.assign(window, { curveLabTest: state, releaseCurveLabTest: () => {
                state.hold = false;
                for (const [worker, message] of pending) Reflect.apply(post, worker, [message]);
                pending.clear();
            } });
            Worker.prototype.postMessage = function (message: unknown, options?: StructuredSerializeOptions | Transferable[]) {
                const request = message as { kind?: string; sources?: unknown; source?: unknown };
                const isStudy = request?.kind === "contacts" && request.sources
                    || (request?.kind === "distance" || request?.kind === "distance-budget-comparison") && request.source;
                if (state.hold && isStudy) pending.set(this, message);
                else Reflect.apply(post, this, [message, options ?? []]);
            };
            Worker.prototype.terminate = function () {
                if (pending.delete(this)) state.terminated++;
                Reflect.apply(terminate, this, []);
            };
        });
        const studies = () => page.evaluate(() => JSON.parse(localStorage.getItem("math3d.curveAnalysis.workspace.v1")!)
            .sceneEvidence.filter((entry: { kind: string }) => entry.kind === "contacts" || entry.kind === "arc-length"));
        const contacts = lab.getByRole("button", { name: "Analyze and retain contacts", exact: true });
        await contacts.click();
        await lab.getByRole("button", { name: "Cancel study", exact: true }).click();
        await expect(lab.getByRole("status")).toContainText("study cancelled");
        expect(await studies()).toHaveLength(0);

        await contacts.click();
        await lab.getByLabel("contacts sample budget").fill("256");
        await expect(lab.getByRole("status")).toContainText("inputs changed");
        expect(await studies()).toHaveLength(0);

        await contacts.click();
        await scene.getByLabel("Select Curve 1", { exact: true }).uncheck();
        await expect(lab.getByRole("status")).toContainText("inputs changed");
        expect(await studies()).toHaveLength(0);
        await scene.getByRole("button", { name: "Select all curves", exact: true }).click();

        await contacts.click();
        await lab.getByRole("button", { name: "Distance", exact: true }).click();
        await expect.poll(() => page.evaluate(() =>
            (window as unknown as { curveLabTest: { terminated: number } }).curveLabTest.terminated)).toBe(4);
        const distance = lab.getByRole("button", { name: "Analyze and retain arc length", exact: true });
        await distance.click();
        await lab.getByRole("button", { name: "Cancel study", exact: true }).click();
        await expect(lab.getByRole("status")).toContainText("study cancelled");
        await distance.click();
        await lab.getByLabel("distance sample budget").fill("128");
        await expect(lab.getByRole("status")).toContainText("inputs changed");
        expect(await studies()).toHaveLength(0);
        await page.evaluate(() => (window as unknown as { releaseCurveLabTest: () => void }).releaseCurveLabTest());
        await lab.getByLabel("distance tolerance").fill("0.000000001");
        await lab.getByLabel("Equal-distance count").fill("17");
        await distance.click();
        await expect(lab.getByRole("status")).toContainText("Retained 17 equal-distance samples");
        await expect(lab.getByText(/^Requested length/)).toBeVisible();
        await expect(lab.getByText(/^Refined length/)).toBeVisible();
        await expect(lab.getByText(/^The sample budget limited arc-length refinement/)).toBeVisible();
        await expect(lab.getByText(/^Additional length seen in refined probes/)).toBeVisible();
        await expect.poll(studies).toMatchObject([{
            kind: "arc-length", settings: { count: 17, budget: 128 },
            summary: { "Sample budget limited refinement": true, "Refined samples": 128 },
        }]);
        await lab.getByLabel("Distance probe").fill("0.5");
        await lab.getByRole("button", { name: "Probe retained distance", exact: true }).click();
        await expect(lab.getByRole("status")).toContainText("Distance 0.5: t=");

        await lab.getByRole("button", { name: "Contacts", exact: true }).click();
        await contacts.click();
        await expect(lab.getByText(/^Requested tolerance [0-9]/)).toBeVisible();
        await expect(lab.getByText(/^Refined tolerance [0-9]/)).toBeVisible();
        await expect.poll(studies).toContainEqual(expect.objectContaining({
            kind: "contacts",
            summary: expect.objectContaining({ "Requested samples A": expect.any(Number), "Refined samples A": expect.any(Number) }),
        }));

        const journal = await studies();
        const [original, contact] = journal;
        await scene.getByLabel("Scene curve y expression").fill("10*t");
        await scene.getByRole("button", { name: "Apply scene definition", exact: true }).click();
        await lab.getByRole("button", { name: "Evidence", exact: true }).click();
        const stored = lab.getByLabel("Retained Curve workflow");
        await stored.selectOption(original.id);
        await expect(lab.getByText(/^Contains archived or missing source generations/)).toBeVisible();

        const comparison = lab.getByTestId("curve-arc-length-budget-comparison");
        const compare = comparison.getByRole("button", { name: "Compare sample budgets", exact: true });
        await page.evaluate(() => {
            (window as unknown as { curveLabTest: { hold: boolean } }).curveLabTest.hold = true;
        });
        await compare.click();
        await comparison.getByRole("button", { name: "Cancel comparison", exact: true }).click();
        await expect(comparison.getByRole("status")).toContainText("comparison cancelled");
        expect(await studies()).toEqual(journal);

        await compare.click();
        await stored.selectOption(contact.id);
        await expect(comparison).toHaveCount(0);
        await expect.poll(() => page.evaluate(() =>
            (window as unknown as { curveLabTest: { terminated: number } }).curveLabTest.terminated)).toBe(8);
        await page.evaluate(() => (window as unknown as { releaseCurveLabTest: () => void }).releaseCurveLabTest());
        expect(await studies()).toEqual(journal);

        await stored.selectOption(original.id);
        await comparison.getByLabel("Higher sample budget").fill("1024");
        await compare.click();
        await expect(comparison.getByRole("row", { name: /^Original budget/ })).toBeVisible();
        await expect(comparison.getByRole("row", { name: /^Higher budget/ })).toBeVisible();
        expect(await studies()).toEqual(journal);
        await comparison.getByRole("button", { name: "Save budget comparison", exact: true }).click();
        await expect(lab.getByRole("status")).toContainText("Saved sample budget comparison");
        await expect.poll(studies).toHaveLength(3);
        const [originalAfter, contactAfter, saved] = await studies();
        expect([originalAfter, contactAfter]).toEqual(journal);
        expect(saved.sources).toEqual(original.sources);
        expect(saved.settings).toMatchObject({ sourceEvidenceId: original.id, budget: 128, higherBudget: 1024, count: 17 });
        expect(saved.rows[0][3]).toBe(original.summary["Fine length estimate"]);
        expect(saved.rows[1][3]).toBeCloseTo((Math.sqrt(5) + Math.asinh(2) / 2) / 2, 5);
    } finally {
        await closeSurfaceApp(app);
    }
});
