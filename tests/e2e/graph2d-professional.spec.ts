import { expect, test } from "@playwright/test";
import { launchSurfaceApp, closeSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";
import { graphEditor, openGraphType, saveGraphEditor } from "./helpers/graphAuthoring";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { checkPersonalGraphFlow } from "../graph2d-web/personalGraphFlow";

type LinkedSamplingControl = { hold: boolean; pending: (() => void)[]; release: () => void };
type LinkedSamplingWindow = typeof window & { linkedSampling: LinkedSamplingControl };

test("Linked views zoom live before wheel sampling finishes", async () => {
  const app = await launchSurfaceApp();
  try {
    const { page } = app;
    await page.addInitScript(() => {
      const NativeWorker = window.Worker;
      const control: LinkedSamplingControl = {
        hold: false, pending: [],
        release: () => { control.hold = false; control.pending.splice(0).forEach(deliver => deliver()); },
      };
      (window as LinkedSamplingWindow).linkedSampling = control;
      window.Worker = class extends NativeWorker {
        constructor(url: string | URL, options?: WorkerOptions) {
          super(url, options);
          if (!String(url).includes("graph2dSamplingWorker")) return;
          this.addEventListener("message", event => {
            if (!control.hold) return;
            event.stopImmediatePropagation();
            control.pending.push(() => this.dispatchEvent(new MessageEvent("message", { data: event.data })));
          });
        }
      };
    });
    await resetSurfaceAppState(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByTestId("workspace-nav-graphs").click();
    await page.getByTestId("graph-gallery-open").click();
    await page.getByLabel("Search graphs").fill("Sine and cosine");
    await page.getByRole("button", { name: "Open Sine and cosine", exact: true }).click();
    await page.getByLabel("Graph functions", { exact: true }).getByRole("button", { name: "Select Cosine", exact: true }).click();
    await page.getByTestId("graph2d-linked-views-toggle").click();

    const linked = page.getByRole("region", { name: "Linked views", exact: true });
    const functionPlot = linked.getByRole("img", { name: "Function by x", exact: true });
    const upperBound = async () => Number(await functionPlot.locator("text").last().textContent());
    const status = page.getByTestId("graph2d-update-status");
    const probe = linked.getByLabel("Probe coordinate x");
    await expect(functionPlot).toBeVisible();
    await probe.fill("1");
    await probe.press("Enter");
    await linked.getByLabel("Curvature profile").selectOption("radius");
    await expect(status).toHaveCount(0);

    const holdSampling = () => page.evaluate(() => { (window as LinkedSamplingWindow).linkedSampling.hold = true; });
    const releaseSampling = () => page.evaluate(() => (window as LinkedSamplingWindow).linkedSampling.release());
    const pendingSamples = () => page.evaluate(() => (window as LinkedSamplingWindow).linkedSampling.pending.length);
    const expectLiveProfiles = async () => {
      await expect(status).toContainText("Updating graph");
      await expect(functionPlot).toBeVisible({ timeout: 1500 });
      await expect(linked.getByRole("img", { name: "Curvature radius by x", exact: true })).toBeVisible();
      await expect(linked.getByTestId("graph2d-linked-marker")).toHaveCount(3);
      await expect(linked.getByRole("table", { name: "Linked numerical table" })).toBeVisible();
      await expect(probe).toHaveValue("1");
    };

    const mainPlot = page.getByTestId("graph2d-plot");
    const mainCurve = mainPlot.locator('[data-graph2d-path="function_2"]');
    const profileCurve = functionPlot.locator(".graph2d-linked-series").first();
    const initialUpper = await upperBound();
    const initialMainPath = await mainCurve.getAttribute("d");
    const initialProfilePath = await profileCurve.getAttribute("d");
    const now = new Date();
    await page.clock.install({ time: now });
    await page.clock.pauseAt(new Date(now.getTime() + 1000));
    const wheel = async (deltaY: number) => {
      await mainPlot.evaluate((element, delta) => {
        const bounds = element.getBoundingClientRect();
        element.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY: delta,
          clientX: bounds.x + bounds.width * .55, clientY: bounds.y + bounds.height * .8 }));
      }, deltaY);
      await page.clock.runFor(40);
    };

    await holdSampling();
    await wheel(-100);
    await expectLiveProfiles();
    expect(await pendingSamples()).toBe(0);
    expect(await upperBound()).toBeLessThan(initialUpper);
    await expect(mainCurve).not.toHaveAttribute("d", initialMainPath!);
    await expect(profileCurve).not.toHaveAttribute("d", initialProfilePath!);
    const zoomedUpper = await upperBound();
    await wheel(160);
    await expectLiveProfiles();
    expect(await pendingSamples()).toBe(0);
    expect(await upperBound()).toBeGreaterThan(zoomedUpper);
    const firstZoomedOut = await upperBound();
    await wheel(160);
    await expectLiveProfiles();
    expect(await pendingSamples()).toBe(0);
    const liveUpper = await upperBound();
    expect(liveUpper).toBeGreaterThan(firstZoomedOut);
    await page.clock.runFor(160);
    await expect.poll(pendingSamples).toBeGreaterThan(0);
    await expectLiveProfiles();
    expect(await upperBound()).toBe(liveUpper);
    await releaseSampling();
    await expect(status).toHaveCount(0);
    expect(await upperBound()).toBe(liveUpper);

    await holdSampling();
    await page.getByRole("button", { name: "Zoom in", exact: true }).click();
    await expect.poll(pendingSamples).toBeGreaterThan(0);
    await expectLiveProfiles();
    const buttonUpper = await upperBound();
    expect(buttonUpper).toBeLessThan(liveUpper);
    await releaseSampling();
    await expect(status).toHaveCount(0);
    expect(await upperBound()).toBe(buttonUpper);
  } finally { await closeSurfaceApp(app); }
});

test("Linked views synchronize the source, profiles, table and parameter preview", async ({}, info) => {
  const app = await launchSurfaceApp();
  try {
    const { page } = app;
    await resetSurfaceAppState(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByTestId("workspace-nav-graphs").click();
    await page.getByTestId("graph-gallery-open").click();
    await page.getByLabel("Search graphs").fill("Two slopes");
    await page.getByRole("button", { name: "Open Two slopes", exact: true }).click();
    await page.getByLabel("Graph functions", { exact: true }).getByRole("button", { name: "Select Steeper line", exact: true }).click();
    await page.getByTestId("graph2d-linked-views-toggle").click();

    const linked = page.getByRole("region", { name: "Linked views", exact: true });
    const functionPlot = linked.getByRole("img", { name: "Function by x", exact: true });
    const probe = linked.getByLabel("Probe coordinate x");
    const table = linked.getByRole("table", { name: "Linked numerical table" });
    const row = table.locator('tr[data-selected="true"]');
    const marker = page.locator(".graph2d-probe-selected");
    await expect(functionPlot).toBeVisible();
    await probe.fill("1");
    await probe.press("Enter");
    await expect(row.getByRole("cell")).toHaveText(["3", "2", "0"]);
    await expect(linked.getByTestId("graph2d-linked-marker")).toHaveCount(3);
    await expect(marker).toBeVisible();
    const grid = linked.locator(".graph2d-linked-grid");
    const columnCount = () => grid.evaluate(element => getComputedStyle(element).gridTemplateColumns.split(" ").length);
    await expect.poll(columnCount).toBe(2);

    await functionPlot.press("ArrowRight");
    await expect.poll(async () => Number(await probe.inputValue())).toBeGreaterThan(1);
    const right = Number(await probe.inputValue());
    await functionPlot.press("ArrowLeft");
    await expect.poll(async () => Number(await probe.inputValue())).toBeLessThan(right);
    await expect(marker).toBeVisible();
    const chartBounds = (await functionPlot.boundingBox())!;
    await functionPlot.click({ position: { x: chartBounds.width * .52, y: chartBounds.height * .42 } });
    await expect.poll(async () => Number(await probe.inputValue())).toBeLessThan(1);

    const tableCoordinate = await table.locator('tbody tr[data-selected="false"]').first().getByRole("button").textContent();
    await table.locator('tbody tr[data-selected="false"]').first().getByRole("button").click();
    await expect(row.getByRole("button", { pressed: true })).toHaveText(tableCoordinate!);
    await probe.fill("1");
    await probe.press("Enter");
    await probe.fill("1000");
    await probe.press("Enter");
    await expect(linked.getByRole("alert")).toContainText("sampled branch in view");
    await expect(row.getByRole("cell")).toHaveText(["3", "2", "0"]);
    await probe.fill("1");
    await probe.press("Enter");

    const differential = linked.getByLabel("Differential profile");
    await differential.selectOption("second");
    await expect(linked.getByRole("img", { name: "Second derivative by x" })).toBeVisible();
    const more = page.locator("details.graph2d-toolbar-menu");
    await more.locator("summary").click();
    await page.getByTestId("graph2d-parameters-open").click();
    const parameters = page.getByTestId("graph2d-parameters");
    await parameters.getByRole("button", { name: "Configure a", exact: true }).click();
    await parameters.getByRole("button", { name: "Save parameter", exact: true }).click();
    await parameters.getByLabel("a preview value", { exact: true }).fill("3");
    await expect(row.getByRole("cell")).toHaveText(["4", "3", "0"]);
    await expect(differential).toHaveValue("second");
    await parameters.getByRole("button", { name: "Apply preview value", exact: true }).click();
    await expect(probe).toHaveValue("1");
    await expect(row.getByRole("cell")).toHaveText(["4", "3", "0"]);
    await parameters.getByRole("button", { name: "Close parameters", exact: true }).click();
    if (await more.getAttribute("open") !== null) await more.locator("summary").click();
    await differential.selectOption("first");

    const csvPath = resolve(info.outputPath("linked-views.csv"));
    await app.app.evaluate(({ session }, path) => session.defaultSession.once("will-download", (_event, item) => item.setSavePath(path)), csvPath);
    await linked.getByRole("button", { name: "Export CSV", exact: true }).click();
    await expect.poll(() => existsSync(csvPath) && readFileSync(csvPath).length > 0).toBe(true);
    const [header, sample] = readFileSync(csvPath, "utf8").split("\r\n");
    expect(header).toBe("branch,x,f_x,first_derivative,second_derivative,signed_curvature,curvature_radius");
    expect(sample.split(",")[3]).toBe('"3"');
    const linkedBounds = (await linked.boundingBox())!;
    await page.screenshot({ path: info.outputPath("linked-views.png"), clip: linkedBounds });
    await page.setViewportSize({ width: 400, height: 900 });
    await expect.poll(columnCount).toBe(1);
    await expect(table).toBeVisible();
  } finally { await closeSurfaceApp(app); }
});

test("G2D42 G2D43 GGL11 Electron tools and independent personal copies", async ({}) => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page; await resetSurfaceAppState(page); await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByTestId("workspace-nav-graphs").click(); await page.getByTestId("graph-gallery-open").click();
    await page.getByRole("button", { name: "Open A tangent at x = 1", exact: true }).click();
    const tools = page.getByRole("button", { name: "Tools", exact: true }); await tools.focus(); await page.keyboard.press("Enter");
    await expect(page.getByTestId("graph2d-tools").getByRole("button", { name: "Move/select", exact: true })).toBeFocused();
    await page.keyboard.press("Escape"); await expect(tools).toBeFocused();
    await checkPersonalGraphFlow(page);
  } finally { await closeSurfaceApp(app); }
});

test("G2D41 Electron grid settings apply as reversible display-only intent", async ({}, info) => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page; await resetSurfaceAppState(page); await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByTestId("workspace-nav-graphs").click(); await page.getByTestId("graph-gallery-open").click();
    await page.getByRole("button", { name: "Open A tangent at x = 1", exact: true }).click();
    await page.getByLabel("Graph functions", { exact: true }).getByRole("button", { name: "Select Parabola", exact: true }).click();
    const inspector = page.getByLabel("Graph inspector", { exact: true });
    await expect(inspector.getByTestId("graph2d-sampling-status")).toContainText("converged");
    const gridCount = await page.locator(".graph2d-grid-major").count();
    await page.locator(".graph2d-toolbar-menu summary").click();
    const opener = page.getByRole("button", { name: "Grid", exact: true }); await opener.focus(); await page.keyboard.press("Enter");
    const panel = page.getByTestId("graph2d-grid-settings"); await expect(panel.getByRole("checkbox", { name: "Show grid", exact: true })).toBeFocused();
    await panel.getByLabel("Grid density", { exact: true }).selectOption("dense");
    await expect.poll(() => page.locator(".graph2d-grid-major").count()).toBeGreaterThan(gridCount);
    await panel.getByLabel("X grid spacing", { exact: true }).fill("1"); await panel.getByLabel("Grid contrast", { exact: true }).selectOption("strong");
    await panel.getByLabel("Show minor subdivisions", { exact: true }).uncheck(); await panel.getByRole("button", { name: "Apply grid settings", exact: true }).click();
    await expect(panel.getByRole("alert")).toHaveCount(0); await expect(page.locator(".graph2d-grid-minor")).toHaveCount(0);
    await page.keyboard.press("Escape"); await expect(opener).toBeFocused(); await page.getByTestId("main-viewer").focus(); await page.keyboard.press("Control+z");
    await expect(inspector.getByRole("region", { name: "Source and sampling details" })).toContainText("Parabola");
    await opener.click(); await expect(panel.getByLabel("X grid spacing", { exact: true })).toHaveValue("");
    await page.screenshot({ path: info.outputPath("grid-electron.png") });
  } finally { await closeSurfaceApp(app); }
});

test("G2D40 Electron professional scales, checked regression and frozen local publication", async ({}, info) => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page; await resetSurfaceAppState(page); await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByTestId("workspace-nav-graphs").click(); await page.getByTestId("graph-gallery-open").click();
    await page.getByRole("button", { name: "Open A tangent at x = 1", exact: true }).click();
    const more = page.locator(".graph2d-toolbar-menu");
    const openMore = async () => { if (await more.getAttribute("open") === null) await more.locator("summary").click(); };
    await openMore();
    const scales = page.getByRole("button", { name: "Scales", exact: true }); await scales.focus(); await page.keyboard.press("Enter");
    await expect(page.getByTestId("graph2d-scales").getByLabel("X scale", { exact: true })).toBeFocused();
    await page.keyboard.press("Escape"); await expect(scales).toBeFocused();
    await page.getByTestId("main-viewer").focus(); for (let i = 0; i < 4; i++) await page.keyboard.press("-");
    await openMore();
    await page.getByRole("button", { name: "Show continuation", exact: true }).click();
    await expect.poll(() => page.locator("[data-graph2d-continuation]").first().getAttribute("d")).not.toBe("");
    const functions = page.getByLabel("Graph functions"); await openGraphType(page, "Data series");
    await graphEditor(page).getByLabel("Data series name").fill("Measurements");
    await graphEditor(page).getByLabel("Data series import").fill("x,y\n0,1\n1,3\n2,4\n3,7\n4,8\n5,12");
    await saveGraphEditor(page);
    await functions.getByRole("button", { name: "Select Measurements", exact: true }).click();
    const panel = page.getByRole("region", { name: "Regression fitting", exact: true });
    await panel.getByRole("button", { name: "Fit dataset", exact: true }).click();
    await expect(panel.getByRole("status")).toHaveText("Current numerical result · linear fit to checksum-verified rows");
    await expect(page.getByTestId("graph2d-regression-overlay")).toHaveCount(1);
    const before = await page.evaluate(() => localStorage.getItem("math3d.mixed-workspace.v1"));
    await openMore();
    await page.getByTestId("graph2d-export-open").click(); const dialog = page.getByTestId("graph2d-export");
    await dialog.getByLabel("Image size").selectOption("640x480");
    const outputs: Buffer[] = [];
    for (let i = 0; i < 2; i++) {
      const path = resolve(info.outputPath(`professional-${i}.html`));
      await app.app.evaluate(({ session }, path) => session.defaultSession.once("will-download", (_event, item) => item.setSavePath(path)), path);
      await dialog.getByRole("button", { name: "Export HTML report", exact: true }).click();
      await expect.poll(() => existsSync(path) && readFileSync(path).length > 0).toBe(true); outputs.push(readFileSync(path));
    }
    expect(outputs[0]).toEqual(outputs[1]); expect(outputs[0].toString()).toContain("95% prediction"); expect(outputs[0].toString()).toContain("row_1");
    expect(await page.evaluate(() => localStorage.getItem("math3d.mixed-workspace.v1"))).toBe(before);
    await page.keyboard.press("Escape"); await expect(page.getByTestId("graph2d-export-open")).toBeFocused();
    await page.screenshot({ path: info.outputPath("professional-electron.png") });
  } finally { await closeSurfaceApp(app); }
});
