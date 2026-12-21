import { expect, test, type Page } from "@playwright/test";
import { editGraph, graphEditor, openGraphType, saveGraphEditor, savedGraphDocument, savedMixedGraphEntries } from "../e2e/helpers/graphAuthoring";
import { resolve } from "node:path";
const { getGraph2DPresetCatalog, getGraph2DInteractivePreset, getGraph2DInteractivePresetGuidance } = require(resolve("packages/core/src/index.ts"));

const start = async (page: Page) => {
  await page.route("**/api/worker/**", r => r.fulfill({ status: 503, body: '{"error":"Optional backend unavailable"}', contentType: "application/json" }));
  await page.goto("/"); await page.evaluate(() => { localStorage.clear(); localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"); }); await page.reload();
  await page.getByTestId("workspace-nav-graphs").click();
};
const savedDocument = async (page: Page) => savedGraphDocument((await savedMixedGraphEntries(page))[0]);
const savedExplicitExpression = async (page: Page) => {
  const [object] = (await savedDocument(page)).source.objects;
  return object?.kind === "explicit-cartesian" ? object.expression.source : undefined;
};
const openMore = async (page: Page) => { const menu = page.locator("details.graph2d-toolbar-menu");
  if (await menu.getAttribute("open") === null) await menu.locator("summary").click(); };
const save = async (page: Page) => { await page.getByTestId("kernel-workspace-toggle").click(); await page.getByTestId("kernel-workspace-save").click();
  await expect(page.getByTestId("kernel-workspace-message")).toContainText("Saved"); await page.getByTestId("kernel-workspace-toggle").click(); };

test("GGL10 interactive gallery previews no source; sliders reset/apply once, recommended playback is opt-in and portable", async ({ page }, info) => {
  await start(page); await page.getByTestId("graph-gallery-open").click(); const gallery = page.getByTestId("graph-gallery");
  await gallery.getByLabel("Search graphs").fill("Two slopes"); await gallery.getByRole("button", { name: "Preview Two slopes", exact: true }).click();
  await expect(gallery.getByLabel("Two slopes interactive controls")).toContainText("graph2d.parameters.v1");
  expect(await page.evaluate(() => localStorage.getItem("math3d.graph2d.gallery-origin"))).toBeNull();
  await page.setViewportSize({ width: 390, height: 740 }); await expect.poll(() => gallery.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await gallery.getByRole("button", { name: "Open interactive Two slopes", exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("interactive-gallery-narrow.png") });
  await page.setViewportSize({ width: 1440, height: 850 });
  await gallery.getByRole("button", { name: "Open interactive Two slopes", exact: true }).click();
  const source = await savedDocument(page); expect(source.requiredCapabilities).toContain("graph2d.parameters.v1");
  await openMore(page);
  await page.getByTestId("graph2d-parameters-open").click(); const panel = page.getByTestId("graph2d-parameters"), value = panel.getByLabel("a preview value", { exact: true });
  await expect(panel.getByLabel("Interactive recipe guidance")).toContainText("Matches Two slopes (interactive)");
  await expect(panel).toContainText("No active frame"); await expect(panel.getByLabel("Animation frames", { exact: true })).toHaveValue("15");
  const bytes = await page.evaluate(() => localStorage.getItem("math3d.mixed-workspace.v1"));
  await value.fill("-1"); expect(await page.evaluate(() => localStorage.getItem("math3d.mixed-workspace.v1"))).toBe(bytes);
  await panel.getByRole("button", { name: "Preview default a", exact: true }).click(); await expect(value).toHaveValue("2");
  await panel.getByRole("button", { name: "Cancel preview", exact: true }).click();
  await panel.getByLabel("a slider", { exact: true }).focus(); await page.keyboard.press("ArrowLeft"); await expect(value).toHaveValue("1.9");
  await panel.getByRole("button", { name: "Apply preview value", exact: true }).click(); await save(page);
  expect((await savedDocument(page)).source.variables[0].value).toBe(1.9);
  await page.getByTestId("main-viewer").focus(); await page.keyboard.press("Control+z"); await expect(value).toHaveValue("2");
  await page.keyboard.press("Control+y"); await expect(value).toHaveValue("1.9");
  await panel.getByLabel("Animation frames", { exact: true }).fill("3"); await panel.getByRole("button", { name: "Reset recommended animation", exact: true }).click();
  await expect(panel.getByLabel("Animation frames", { exact: true })).toHaveValue("15"); await expect(panel).toContainText("No active frame");
  await panel.getByRole("button", { name: "Play animation", exact: true }).click();
  // Sampling waits for each frame. Use the same completion window as the parameter cards.
  await expect(panel).toContainText("Frame 15 / 15", { timeout: 20_000 });
  await expect(panel.getByRole("button", { name: "Play animation", exact: true })).toBeEnabled();
  await expect(value).toHaveValue("3"); expect((await savedDocument(page)).source.variables[0].value).toBe(1.9);
  await panel.getByRole("button", { name: "Reset recommended animation", exact: true }).click(); await expect(value).toHaveValue("1.9");
  await panel.getByRole("button", { name: "Play animation", exact: true }).click(); await expect(panel).toContainText("Frame 1 / 15");
  await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, value: true }); document.dispatchEvent(new Event("visibilitychange")); });
  await expect(panel.getByRole("button", { name: "Play animation", exact: true })).toBeEnabled(); await expect(value).toHaveValue("1.9"); await expect(panel).toContainText("No active frame");
  await page.evaluate(() => { delete (document as unknown as { hidden?: boolean }).hidden; });
  await panel.evaluate(el => { el.scrollTop = 0; }); await page.screenshot({ path: info.outputPath("interactive-parameters.png") });
  await panel.getByRole("button", { name: "Close parameters", exact: true }).click();
  await page.getByTestId("kernel-workspace-toggle").click(); await page.getByTestId("kernel-workspace-reopen").click(); await page.getByTestId("kernel-workspace-toggle").click();
  await openMore(page);
  await page.getByTestId("graph2d-parameters-open").click(); await expect(value).toHaveValue("1.9");
});

test("Gallery Open returns to current/preserved edited copies; fresh copies stay explicit", async ({ page }) => {
  await start(page); const gallery = page.getByTestId("graph-gallery");
  await page.getByTestId("graph-gallery-open").click(); await gallery.getByLabel("Search graphs").fill("Two slopes");
  await gallery.getByRole("button", { name: "Open Two slopes", exact: true }).click();
  const id = (await savedDocument(page)).identity.id, functions = page.getByLabel("Graph functions");
  await editGraph(page, "Unit slope");
  await graphEditor(page).getByLabel("Function expression").fill("3*x"); await saveGraphEditor(page);
  for (let i = 0; i < 3; i++) {
    await page.getByTestId("graph-gallery-open").click(); await gallery.getByLabel("Search graphs").fill("Two slopes");
    await gallery.getByRole("button", { name: "Open Two slopes", exact: true }).click();
    await editGraph(page, "Unit slope"); await expect(graphEditor(page).getByLabel("Function expression")).toHaveValue("3*x");
    await graphEditor(page).getByRole("button", { name: "Cancel", exact: true }).click();
  }
  await page.getByTestId("graph-gallery-open").click(); await gallery.getByRole("button", { name: "Open Lissajous loops", exact: true }).click();
  await page.getByTestId("graph-gallery-open").click(); await gallery.getByLabel("Search graphs").fill("Two slopes");
  await gallery.getByRole("button", { name: "Open Two slopes", exact: true }).click();
  expect((await savedDocument(page)).identity.id).toBe(id); expect(await savedExplicitExpression(page)).toBe("3*x");
  await page.reload(); await page.getByTestId("workspace-nav-graphs").click();
  await page.getByTestId("graph-gallery-open").click(); await gallery.getByLabel("Search graphs").fill("Two slopes");
  await gallery.getByRole("button", { name: "Open Two slopes", exact: true }).click();
  expect((await savedDocument(page)).identity.id).toBe(id); expect(await savedExplicitExpression(page)).toBe("3*x");
  await page.getByTestId("graph-gallery-open").click(); await gallery.getByLabel("Search graphs").fill("Two slopes");
  await gallery.getByRole("button", { name: "Preview Two slopes", exact: true }).click();
  await gallery.getByRole("button", { name: "Open fresh copy of Two slopes", exact: true }).click();
  expect((await savedDocument(page)).identity.id).not.toBe(id); expect(await savedExplicitExpression(page)).toBe("x");
});

test("wheel zoom keeps its plot focal point fixed and suppresses native scrolling/browser zoom", async ({ page }) => {
  await start(page); const gallery = page.getByTestId("graph-gallery");
  await page.getByTestId("graph-gallery-open").click(); await gallery.getByRole("button", { name: "Open Lissajous loops", exact: true }).click();
  await expect(page.getByTestId("graph2d-update-status")).not.toBeVisible();
  const plot = page.getByTestId("graph2d-plot");
  // Force a scrollable, bordered host to expose the passive-wheel failure.
  await page.getByTestId("main-viewer").evaluate(el => { (el as HTMLElement).style.borderWidth = "12px";
    const spacer = document.createElement("div"); spacer.style.cssText = "position:absolute;top:120%;height:100px;width:1px"; el.appendChild(spacer); });
  const box = (await plot.boundingBox())!, x = box.x + box.width * .3, y = box.y + box.height * .7;
  const world = (viewport: { xMin: number; xMax: number; yMin: number; yMax: number; aspect: string }, width: number, height: number, fx: number, fy: number) => {
    const unit = Math.max((viewport.xMax - viewport.xMin) / width, (viewport.yMax - viewport.yMin) / height);
    const sx = viewport.aspect === "equal" ? unit * width : viewport.xMax - viewport.xMin, sy = viewport.aspect === "equal" ? unit * height : viewport.yMax - viewport.yMin;
    return { x: (viewport.xMin + viewport.xMax) / 2 + sx * (fx - .5), y: (viewport.yMin + viewport.yMax) / 2 + sy * (.5 - fy) };
  };
  // Chromium dispatches integer mouse pixels; the SVG can scale its integer
  // viewBox into fractional CSS pixels or a scrollbar-reduced host. Check the
  // actual dispatched anchor in the actual rendered coordinate system.
  await page.getByTestId("main-viewer").evaluate(el => el.addEventListener("mousemove", e => {
    el.setAttribute("data-test-cursor-x", String((e as MouseEvent).clientX)); el.setAttribute("data-test-cursor-y", String((e as MouseEvent).clientY));
  }, { once: true }));
  const scroll = await page.evaluate(() => ({ x: scrollX, y: scrollY, top: document.querySelector('[data-testid="main-viewer"]')!.scrollTop, scale: visualViewport!.scale }));
  await page.mouse.move(x, y);
  const cursor = await page.getByTestId("main-viewer").evaluate(el => ({ x: Number(el.getAttribute("data-test-cursor-x")), y: Number(el.getAttribute("data-test-cursor-y")) }));
  const dimensions = await plot.evaluate(el => ({ width: (el as SVGSVGElement).viewBox.baseVal.width, height: (el as SVGSVGElement).viewBox.baseVal.height }));
  const original = world((await savedDocument(page)).display.viewport, dimensions.width, dimensions.height, (cursor.x - box.x) / box.width, (cursor.y - box.y) / box.height);
  for (let i = 0; i < 3; i++) { await page.mouse.wheel(0, -75); await expect(plot).toBeVisible(); }
  await expect(page.getByTestId("graph2d-update-status")).not.toBeVisible(); await save(page);
  const afterBox = (await plot.boundingBox())!, afterDimensions = await plot.evaluate(el => ({ width: (el as SVGSVGElement).viewBox.baseVal.width, height: (el as SVGSVGElement).viewBox.baseVal.height }));
  const after = world((await savedDocument(page)).display.viewport, afterDimensions.width, afterDimensions.height, (cursor.x - afterBox.x) / afterBox.width, (cursor.y - afterBox.y) / afterBox.height);
  expect(after.x).toBeCloseTo(original.x, 7); expect(after.y).toBeCloseTo(original.y, 7);
  expect(await page.evaluate(() => ({ x: scrollX, y: scrollY, top: document.querySelector('[data-testid="main-viewer"]')!.scrollTop, scale: visualViewport!.scale }))).toEqual(scroll);
  expect(await page.getByTestId("main-viewer").evaluate(el => {
    const rect = el.querySelector("svg")!.getBoundingClientRect();
    const event = new WheelEvent("wheel", { bubbles: true, cancelable: true, ctrlKey: true, clientX: rect.x + rect.width * .3, clientY: rect.y + rect.height * .7, deltaY: -1 });
    el.dispatchEvent(event); return event.defaultPrevented;
  })).toBe(true);
});

test("wheel zoom reveals buffered sine and cosine curves before a single settled resample", async ({ page }) => {
  await page.addInitScript(() => {
    const NativeWorker = window.Worker;
    window.Worker = class extends NativeWorker {
      samplesGraph: boolean;
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        this.samplesGraph = String(url).includes("graph2dSamplingWorker");
        if (this.samplesGraph) {
          const data = document.documentElement.dataset;
          data.graphSamplingJobs = String(Number(data.graphSamplingJobs ?? 0) + 1);
        }
      }
      postMessage(message: unknown) {
        if (this.samplesGraph && document.documentElement.dataset.delayGraphSampling) {
          setTimeout(() => super.postMessage(message), 300);
        } else super.postMessage(message);
      }
    };
  });
  await start(page);
  await page.getByLabel("Quick graph examples").getByRole("button", { name: /Sine and cosine/ }).click();
  const viewer = page.getByTestId("main-viewer");
  const plot = page.getByTestId("graph2d-plot");
  const update = page.getByTestId("graph2d-update-status");
  const axis = plot.locator(".graph2d-axis").nth(1);
  const cosine = plot.locator('[data-graph2d-path="function_2"]');
  const savedPoint = plot.locator("[data-graph2d-construction]");
  const jobs = () => page.locator("html").getAttribute("data-graph-sampling-jobs").then(Number);
  const axisX = () => axis.getAttribute("x1").then(Number);
  const fillsPlotWidth = (curve: typeof cosine) => curve.evaluate(element => {
    const path = element as SVGPathElement;
    return path.getPointAtLength(0).x <= 0 &&
      path.getPointAtLength(path.getTotalLength()).x >= path.ownerSVGElement!.viewBox.baseVal.width;
  });
  await expect(cosine).toHaveAttribute("stroke-dasharray", "8 5");
  await expect(update).toBeHidden();
  await page.getByLabel("Graph functions", { exact: true }).getByRole("button", { name: "Select Cosine" }).click();
  await page.getByLabel("Graph inspector", { exact: true }).getByRole("button", { name: "Save probe as point" }).click();
  await expect(savedPoint).toBeVisible();
  const initialJobs = await jobs();
  const initialX = await axisX();
  await viewer.focus();
  const now = new Date();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(new Date(now.getTime() + 1000));
  await page.evaluate(() => { document.documentElement.dataset.delayGraphSampling = "true"; });

  const wheel = async (deltaY: number) => {
    await plot.evaluate((element, delta) => {
      const rect = element.getBoundingClientRect();
      element.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true,
        clientX: rect.x + rect.width * .28, clientY: rect.y + rect.height * .6, deltaY: delta }));
    }, deltaY);
    await page.clock.runFor(40);
  };
  await wheel(-60);
  await expect.poll(axisX).toBeGreaterThan(initialX);
  const zoomedX = await axisX();
  await wheel(30);
  await expect.poll(axisX).toBeLessThan(zoomedX);
  expect(await axisX()).toBeGreaterThan(initialX);
  await wheel(150);
  await expect.poll(axisX).toBeLessThan(initialX);
  await expect.poll(() => fillsPlotWidth(cosine)).toBe(true);
  await expect.poll(() => fillsPlotWidth(plot.locator('[data-graph2d-path="function_1"]'))).toBe(true);
  await expect(update).toContainText("same-source samples remain visible");
  expect(await jobs()).toBe(initialJobs);

  await page.clock.runFor(180);
  await expect.poll(jobs).toBe(initialJobs + 1);
  await expect(update).toBeVisible();
  await expect(savedPoint).toBeVisible();
  await expect.poll(() => fillsPlotWidth(cosine)).toBe(true);
  await page.clock.runFor(300);
  await expect(update).toBeHidden();
  expect(await axisX()).toBeLessThan(initialX);
  await page.keyboard.press("Control+z");
  await expect.poll(axisX).toBeCloseTo(initialX, 6);
});

type Workers = { scene: number; edge: number; batches: number; heldEdges: (() => void)[]; heldScene: (() => void)[];
  holdEdges: boolean; holdScene: boolean };
const watchCurveWorkers = async (page: Page) => {
  await page.addInitScript(() => {
    const Native = window.Worker;
    const state: Workers = { scene: 0, edge: 0, batches: 0, heldEdges: [], heldScene: [], holdEdges: true, holdScene: false };
    Object.assign(window, { curveWorkers: state });
    window.Worker = class extends Native {
      kind: "scene" | "edge" | null;
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        const path = String(url);
        this.kind = path.includes("graph2dSamplingWorker") ? "scene" : path.includes("graph2dCurveExtensionWorker") ? "edge" : null;
        if (this.kind) state[this.kind]++;
      }
      postMessage(message: unknown) {
        if (this.kind === "edge") {
          state.batches++;
          if (state.holdEdges) { state.heldEdges.push(() => super.postMessage(message)); return; }
        }
        if (this.kind === "scene" && state.holdScene) { state.heldScene.push(() => super.postMessage(message)); return; }
        super.postMessage(message);
      }
    };
  });
  return () => page.evaluate(() => {
    const { scene, edge, batches } = (window as unknown as { curveWorkers: Workers }).curveWorkers;
    return { scene, edge, batches };
  });
};

test("a long wheel zoom-out extends both edges without swapping the visible curves", async ({ page }) => {
  const counts = await watchCurveWorkers(page);
  await start(page);
  await page.getByLabel("Quick graph examples").getByRole("button", { name: /Sine and cosine/ }).click();
  const plot = page.getByTestId("graph2d-plot"), status = page.getByTestId("graph2d-update-status");
  const cosine = plot.locator('[data-graph2d-path="function_2"]');
  const extensions = plot.locator('[data-graph2d-curve-extension="function_2"]');
  await expect(cosine).toHaveAttribute("d", /^M/);
  await expect(status).toBeHidden();
  const now = new Date();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(new Date(now.getTime() + 1000));
  const wheel = async (deltaY: number) => {
    await plot.evaluate((element, delta) => {
      const rect = element.getBoundingClientRect();
      element.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY: delta,
        clientX: rect.x + rect.width * .5, clientY: rect.y + rect.height * .5 }));
    }, deltaY);
    await page.clock.runFor(40);
  };
  const initial = await counts();
  await wheel(-900);
  await wheel(-900);
  await page.clock.runFor(180);
  await expect.poll(async () => (await counts()).scene).toBe(initial.scene + 1);
  await expect(status).toBeHidden();

  await wheel(1000);
  await expect.poll(async () => (await counts()).batches).toBe(1);
  const midZoom = await cosine.getAttribute("d");
  await wheel(1000);
  await expect(cosine).not.toHaveAttribute("d", midZoom!);
  const unextended = await cosine.getAttribute("d");
  await expect(extensions).toHaveCount(0);
  await page.evaluate(() => {
    const state = (window as unknown as { curveWorkers: Workers }).curveWorkers;
    state.holdEdges = false; state.holdScene = true;
    state.heldEdges.splice(0).forEach(send => send());
  });
  await expect.poll(async () => extensions.evaluateAll(elements => {
    const paths = elements as SVGPathElement[];
    return paths.some(path => path.getPointAtLength(0).x < 0) &&
      paths.some(path => path.getPointAtLength(path.getTotalLength()).x > path.ownerSVGElement!.viewBox.baseVal.width);
  })).toBe(true);
  await expect(cosine).toHaveAttribute("d", unextended!);
  expect(await counts()).toEqual({ scene: initial.scene + 1, edge: 1, batches: 2 });
  const visibleExtensions = await extensions.count();
  await page.clock.runFor(180);
  await expect.poll(async () => (await counts()).scene).toBe(initial.scene + 2);
  await expect(extensions).toHaveCount(visibleExtensions);
  await page.evaluate(() => {
    const state = (window as unknown as { curveWorkers: Workers }).curveWorkers;
    state.heldScene.splice(0).forEach(send => send());
  });
  await expect(status).toBeHidden();
  await expect(extensions).toHaveCount(0);
});

test("horizontal drags extend either edge without resampling the curve under the pointer", async ({ page }) => {
  const counts = await watchCurveWorkers(page);
  await start(page);
  await page.getByLabel("Quick graph examples").getByRole("button", { name: /Sine and cosine/ }).click();
  const plot = page.getByTestId("graph2d-plot"), viewer = page.getByTestId("main-viewer");
  const status = page.getByTestId("graph2d-update-status");
  const cosine = plot.locator('[data-graph2d-path="function_2"]');
  const extensions = plot.locator('[data-graph2d-curve-extension="function_2"]');
  await expect(cosine).toHaveAttribute("d", /^M/);
  await expect(status).toBeHidden();
  const now = new Date();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(new Date(now.getTime() + 1000));
  const initial = await counts();
  await plot.evaluate(element => {
    const rect = element.getBoundingClientRect();
    for (let i = 0; i < 2; i++) element.dispatchEvent(new WheelEvent("wheel", { bubbles: true,
      cancelable: true, deltaY: -900, clientX: rect.x + rect.width * .5, clientY: rect.y + rect.height * .5 }));
  });
  await page.clock.runFor(180);
  await expect.poll(async () => (await counts()).scene).toBe(initial.scene + 1);
  await expect(status).toBeHidden();
  const atRest = await cosine.getAttribute("d");

  const box = (await plot.boundingBox())!;
  const origin = { x: Math.round(box.x + box.width * .5), y: Math.round(box.y + box.height * .75) };
  await viewer.evaluate(element => element.addEventListener("pointerdown", event => {
    element.setAttribute("data-test-pan-pointer", String((event as PointerEvent).pointerId));
  }, { once: true }));
  await page.mouse.move(origin.x, origin.y);
  await page.mouse.down();
  await page.mouse.move(origin.x - box.width * .25, origin.y, { steps: 4 });
  await page.clock.runFor(40);
  await expect(cosine).not.toHaveAttribute("d", atRest!);
  expect(await counts()).toEqual({ scene: initial.scene + 1, edge: 0, batches: 0 });

  const dragPastBuffer = async (direction: 1 | -1) => {
    await viewer.evaluate((element, point) => {
      // Extend the captured drag beyond the logged browser window to cross the prefetched range.
      element.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerType: "mouse",
        pointerId: Number(element.getAttribute("data-test-pan-pointer")), buttons: 1, clientX: point.x, clientY: point.y }));
    }, { x: origin.x + direction * box.width * 2.75, y: origin.y });
    await page.clock.runFor(40);
  };
  for (const [direction, batch] of [[-1, 1], [1, 2]] as const) {
    await dragPastBuffer(direction);
    await expect.poll(async () => (await counts()).batches).toBe(batch);
    const originalPath = await cosine.getAttribute("d");
    await expect(extensions).toHaveCount(0);
    await page.evaluate(() => {
      const state = (window as unknown as { curveWorkers: Workers }).curveWorkers;
      state.heldEdges.splice(0).forEach(send => send());
    });
    await expect.poll(() => extensions.evaluateAll((elements, side) => (elements as SVGPathElement[]).some(path =>
      side < 0 ? path.getPointAtLength(path.getTotalLength()).x > path.ownerSVGElement!.viewBox.baseVal.width :
        path.getPointAtLength(0).x < 0), direction)).toBe(true);
    await expect(cosine).toHaveAttribute("d", originalPath!);
  }
  expect(await counts()).toEqual({ scene: initial.scene + 1, edge: 1, batches: 2 });
  await page.evaluate(() => { (window as unknown as { curveWorkers: Workers }).curveWorkers.holdScene = true; });
  await page.mouse.up();
  await expect.poll(async () => (await counts()).scene).toBe(initial.scene + 2);
  await expect(extensions).toHaveCount(1);
  await page.evaluate(() => {
    const state = (window as unknown as { curveWorkers: Workers }).curveWorkers;
    state.holdScene = false;
    state.heldScene.splice(0).forEach(send => send());
  });
  await expect(status).toBeHidden();
  await expect(extensions).toHaveCount(0);
  await page.keyboard.press("Control+z");
  await expect(cosine).toHaveAttribute("d", atRest!);
});

test("GGL10 all ten curated copies render in actual workers with ready-to-use native-neutral controls", async ({ page }, info) => {
  await page.addInitScript(() => {
    const Native = window.Worker, state = { count: 0, active: 0 };
    (window as unknown as { interactiveWorkers: typeof state }).interactiveWorkers = state;
    window.Worker = class extends Native {
      tracked = false; stopped = false;
      constructor(url: string | URL, options?: WorkerOptions) { super(url, options); this.tracked = String(url).includes("graph2dSamplingWorker"); if (this.tracked) { state.count++; state.active++; } }
      terminate() { if (this.tracked && !this.stopped) { this.stopped = true; state.active--; } super.terminate(); }
    };
  });
  await start(page);
  const workers = () => page.evaluate(() => (window as unknown as { interactiveWorkers: { count: number; active: number } }).interactiveWorkers);
  await expect.poll(async () => (await workers()).active).toBe(0); const initial = (await workers()).count;
  await page.getByTestId("graph-gallery-open").click(); const gallery = page.getByTestId("graph-gallery");
  await gallery.getByRole("button", { name: "All scenes", exact: true }).click();
  await expect(gallery.getByText("interactive copy in Preview", { exact: false })).toHaveCount(10);
  expect((await workers()).count).toBe(initial); await gallery.getByRole("button", { name: "Close Graph Gallery", exact: true }).click();
  for (const original of getGraph2DPresetCatalog().entries) {
    const variant = getGraph2DInteractivePreset(original); if (!variant) continue;
    await page.getByTestId("graph-gallery-open").click(); await gallery.getByLabel("Search graphs").fill(original.title);
    await gallery.getByRole("button", { name: `Preview ${original.title}`, exact: true }).click();
    const count = (await workers()).count; await expect(gallery).toContainText("nothing plays automatically"); expect((await workers()).count).toBe(count);
    await gallery.getByRole("button", { name: `Open interactive ${original.title}`, exact: true }).click();
    const saved = await savedDocument(page); expect(saved.source).toEqual(variant.template.source);
    await expect.poll(async () => (await workers()).active).toBe(0);
    for (const object of saved.source.objects) await expect(page.locator(`[data-graph2d-path="${object.id}"]`).first()).toHaveAttribute("d", /[ML]/);
    await openMore(page);
    await page.getByTestId("graph2d-parameters-open").click(); const panel = page.getByTestId("graph2d-parameters"), guidance = getGraph2DInteractivePresetGuidance(saved);
    await expect(panel).toContainText("No active frame");
    for (const parameter of saved.source.variables) {
      if (!parameter.control) throw new Error(`Expected range controls for ${parameter.name}.`);
      const slider = panel.getByLabel(`${parameter.name} slider`, { exact: true });
      await expect(slider).toHaveAttribute("min", String(parameter.control.min)); await expect(slider).toHaveAttribute("max", String(parameter.control.max));
    }
    const parameter = saved.source.variables.find(p => p.name === guidance.animation.parameter);
    if (!parameter?.control) throw new Error(`Expected a range for ${guidance.animation.parameter}.`);
    const index = ["line-comparison", "circle-ellipse", "translated-quadratic"].includes(original.id) ? 1 : 0;
    const curve = page.locator(`[data-graph2d-path="${saved.source.objects[index].id}"]`).first();
    const baseline = await curve.getAttribute("d");
    // The committed plot buffers extra samples outside the viewport for navigation.
    const visibleSamples = () => curve.evaluate(node => {
      const path = node as unknown as SVGPathElement;
      const width = path.ownerSVGElement!.viewBox.baseVal.width;
      return [...(path.getAttribute("d") ?? "").matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)]
        .map(([, x, y]) => [Number(x), Number(y)])
        .filter(([x]) => x >= 0 && x <= width);
    });
    const initialSamples = await visibleSamples();
    expect(initialSamples.length).toBeGreaterThan(1);
    await panel.getByLabel(`${parameter.name} preview value`, { exact: true }).fill(String(parameter.control.max));
    await expect.poll(visibleSamples).not.toEqual(initialSamples);
    await expect.poll(async () => (await workers()).active).toBe(0);
    await expect(curve).toHaveAttribute("d", /[ML]/); expect(await curve.getAttribute("d")).not.toMatch(/NaN|Infinity/);
    expect((await savedDocument(page)).source).toEqual(saved.source);
    await panel.getByRole("button", { name: "Preview default " + parameter.name, exact: true }).click();
    await expect.poll(async () => (await workers()).active).toBe(0);
    await expect.poll(visibleSamples).toEqual(initialSamples);
    await panel.getByRole("button", { name: "Cancel preview", exact: true }).click();
    await expect(curve).toHaveAttribute("d", baseline!);
    await panel.getByRole("button", { name: "Close parameters", exact: true }).click();
    await page.getByTestId("main-viewer").screenshot({ path: info.outputPath(`${original.id}.png`) });
  }
});
