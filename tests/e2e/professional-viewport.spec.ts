import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

type FrameWindow = Window & { stopProfessionalFrameCapture?: () => {
  frameIntervals: number[]; elapsedMs: number; heapBeforeBytes: number | null; heapAfterBytes: number | null;
  firstFrameDelayMs: number | null; trailingWindowMs: number | null;
} };

async function attachProcessPeaks(ctx: Awaited<ReturnType<typeof launchSurfaceApp>>, info: TestInfo) {
  const processes = await ctx.app.evaluate(({ app }) => app.getAppMetrics().map(({ type, memory }) => ({
    type, workingSetKiB: memory.workingSetSize, lifetimePeakWorkingSetKiB: memory.peakWorkingSetSize,
  })));
  await info.attach("professional-process-memory.json", { contentType: "application/json", body: Buffer.from(JSON.stringify(processes)) });
}

const sheetCounts = (side: number) => ({ vertices: (side + 1) ** 2, faces: side * side * 2 });

async function openSheet(page: Page, side: number) {
  await page.getByRole("button", { name: "Mesh", exact: true }).first().click();
  await page.getByRole("button", { name: "Mesh tools", exact: true }).first().click();
  await page.getByTestId("mesh-workspace-source-summary").getByRole("button", { name: "+ Add" }).click();
  const panel = page.getByTestId("mesh-workspace-open-mesh-file");
  await panel.getByRole("checkbox", { name: "Weld coincident vertices" }).check();
  const width = side + 1;
  const source = ["o viewport_sheet"];
  for (let y = 0; y <= side; y++) for (let x = 0; x <= side; x++) source.push(`v ${x} ${y} 0`);
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const a = y * width + x + 1, b = a + 1, c = a + width, d = c + 1;
    source.push(`f ${a} ${b} ${d}`, `f ${a} ${d} ${c}`);
  }
  await panel.locator('input[type="file"]').setInputFiles({ name: "viewport_sheet.obj", mimeType: "text/plain",
    buffer: Buffer.from(source.join("\n")) });
  await expect(page.getByTestId("mesh-context-selection-label")).toHaveText("Selected object: viewport_sheet.obj");
  await panel.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByTestId("mesh-workspace-source-summary")).toContainText(/viewport.sheet/i);
}

async function recordFrames(page: Page, info: TestInfo, fixture: object, sampleWindow: string, operation: () => Promise<void>) {
  await page.evaluate(() => {
    const frames: number[] = [];
    const heapBytes = () => (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? null;
    const heapBeforeBytes = heapBytes();
    const start = performance.now();
    let frame = requestAnimationFrame(function tick(time) {
      frames.push(time);
      frame = requestAnimationFrame(tick);
    });
    (window as FrameWindow).stopProfessionalFrameCapture = () => {
      cancelAnimationFrame(frame);
      const end = performance.now();
      return { frameIntervals: frames.slice(1).map((current, i) => current - frames[i]),
        elapsedMs: end - start, heapBeforeBytes, heapAfterBytes: heapBytes(),
        firstFrameDelayMs: frames.length ? Math.max(0, frames[0] - start) : null,
        trailingWindowMs: frames.length ? Math.max(0, end - frames.at(-1)!) : null };
    };
  });
  await operation();
  const capture = await page.evaluate(() => (window as FrameWindow).stopProfessionalFrameCapture!());
  expect(capture.frameIntervals.length).toBeGreaterThan(0);
  const sorted = [...capture.frameIntervals].sort((a, b) => a - b);
  const quantile = (fraction: number) => sorted[Math.ceil(sorted.length * fraction) - 1];
  await info.attach("professional-frame-delivery.json", { contentType: "application/json", body: Buffer.from(JSON.stringify({
    fixture, sampleWindow, repetition: info.repeatEachIndex + 1,
    ...capture, p50Ms: quantile(.5), p95Ms: quantile(.95), maximumMs: sorted.at(-1),
  }, null, 2)) });
}

async function profileGuided(page: Page, info: TestInfo, module: "mesh" | "curves", operation: () => Promise<void>) {
  if (process.env.MATH3D_PROFILE_GUIDED !== module) return operation();
  const session = await page.context().newCDPSession(page);
  try {
    await session.send("Profiler.enable");
    const before = await session.send("Runtime.getHeapUsage");
    await session.send("Profiler.start");
    try { await operation(); }
    finally {
      const { profile } = await session.send("Profiler.stop");
      const after = await session.send("Runtime.getHeapUsage");
      await info.attach(`guided-${module}-workload.json`, { contentType: "application/json",
        body: Buffer.from(JSON.stringify({ before, after, profile })) });
    }
  } finally { await session.detach(); }
}

test("records frame delivery while Guided Mesh opens and analyzes 49,928 triangles", async ({}, info) => {
  test.setTimeout(150000);
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await openSheet(page, 158);
    await profileGuided(page, info, "mesh", () => recordFrames(page, info, sheetCounts(158), "open Guided Mesh through current quality result", async () => {
      await page.getByTestId("open-module-study").click();
      const study = page.getByTestId("module-study");
      await expect(study.getByRole("button", { name: "Export report" })).toBeVisible({ timeout: 90000 });
      await expect(study.getByText("Vertices / faces", { exact: true }).locator("..").locator("dd")).toHaveText("25281 / 49928");
    }));
    await attachProcessPeaks(ctx, info);
    const study = page.getByTestId("module-study");
    const canvas = study.getByTestId("surface-viewer-canvas-host").locator("canvas");
    await canvas.evaluate(element => { element.setAttribute("data-mesh-capture", "initial"); });
    await study.getByRole("slider", { name: "Source face", exact: true }).press("End");
    await expect(canvas).toHaveAttribute("data-mesh-capture", "initial");
  } finally { await closeSurfaceApp(ctx); }
});

test("records frame delivery while Full Mesh analyzes 100,352 triangles", async ({}, info) => {
  test.setTimeout(150000);
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await openSheet(page, 224);
    await page.getByTestId("open-module-study").click();
    const study = page.getByTestId("module-study");
    await expect(study.getByRole("alert")).toContainText(/100[\s,]?352 source faces/);
    await expect(study.getByRole("button", { name: "Export report" })).toHaveCount(0);
    await recordFrames(page, info, sheetCounts(224), "open Full Mesh Analysis through the full indexed topology result", async () => {
      await study.getByRole("button", { name: "Full analysis" }).click();
      await page.getByTestId("shared-inspector-tab-diagnostics").click();
      await page.getByTestId("mesh-topology-request-full-comparison").click();
      const report = page.getByTestId("mesh-topology-full-indexed-source");
      await expect(report).toContainText("Vertices 50625 · Faces 100352", { timeout: 90000 });
      await expect(report).toContainText(/Boundary edges 896/);
    });
    await attachProcessPeaks(ctx, info);
  } finally { await closeSurfaceApp(ctx); }
});

test("records Graph frame delivery from an authored oscillating function through probe changes", async ({}, info) => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-graphs").click();
    await page.getByTestId("open-module-study").click();
    const study = page.getByTestId("module-study");
    await study.getByLabel("Function model").selectOption("custom");
    const expression = "sin(75*x)";
    await recordFrames(page, info, { expression, samplingBudget: 4096 }, "Graph expression edit through six probe moves", async () => {
      await study.getByLabel("Expression in x").fill(expression);
      await expect(study.getByRole("heading", { name: `f(x) = ${expression}`, exact: true })).toBeVisible();
      await expect(study.getByRole("button", { name: "Export report" })).toBeVisible();
      const probe = study.getByRole("slider", { name: "Probe x", exact: true });
      for (let i = 0; i < 6; i++) await probe.press("ArrowRight");
      await expect(probe).toHaveValue("0.06");
    });
  } finally { await closeSurfaceApp(ctx); }
});

test("records Curves frame delivery while sampling and probing a helix", async ({}, info) => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByRole("button", { name: "Curves", exact: true }).first().click();
    await page.getByTestId("open-module-study").click();
    const study = page.getByTestId("module-study");
    const profiler = process.env.MATH3D_PROFILE_CURVES === "1" ? await page.context().newCDPSession(page) : null;
    if (profiler) await profiler.send("Profiler.enable");
    try {
      await profileGuided(page, info, "curves", () => recordFrames(page, info, { source: "Circular helix", intervals: 256 }, "Curves source and grid change through six station moves", async () => {
        const canvas = study.getByTestId("curve-viewer-canvas").locator("canvas");
        await canvas.evaluate(element => { element.setAttribute("data-station-capture", "initial"); });
        await study.getByLabel("Curve source").selectOption("helix3d");
        await study.getByRole("slider", { name: "Intervals", exact: true }).fill("256");
        await expect(study.getByText(/257 stations/)).toBeVisible();
        const station = study.getByRole("slider", { name: "Curve station", exact: true });
        const workspaceCanvas = page.getByTestId("curve-viewer-shell").getByTestId("curve-viewer-canvas").locator("canvas");
        await workspaceCanvas.evaluate(element => { element.setAttribute("data-station-capture", "initial"); });
        if (profiler) await profiler.send("Profiler.start");
        try {
          await station.press("Home");
          for (let i = 0; i < 6; i++) await station.press("ArrowRight");
          await expect(station).toHaveValue("6");
          expect(await canvas.getAttribute("data-station-capture")).toBe("initial");
          expect(await workspaceCanvas.getAttribute("data-station-capture")).toBe("initial");
        } finally {
          if (profiler) {
            const { profile } = await profiler.send("Profiler.stop");
            await info.attach("guided-curves-station.cpuprofile", { body: Buffer.from(JSON.stringify(profile)), contentType: "application/json" });
          }
        }
      }));
      await attachProcessPeaks(ctx, info);
    } finally { await profiler?.detach(); }
  } finally { await closeSurfaceApp(ctx); }
});

test("Guided Mesh reuses completed quality when returning to the same source", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await openSheet(page, 16);
    await page.evaluate(() => {
      const post = Worker.prototype.postMessage;
      document.documentElement.dataset.qualityRequests = "0";
      Worker.prototype.postMessage = function(this: Worker, message: unknown, options?: Transferable[] | StructuredSerializeOptions) {
        if ((message as { stage?: string } | null)?.stage === "quality")
          document.documentElement.dataset.qualityRequests = String(Number(document.documentElement.dataset.qualityRequests) + 1);
        Reflect.apply(post, this, options === undefined ? [message] : [message, options]);
      };
    });
    await page.getByTestId("open-module-study").click();
    const study = page.getByTestId("module-study");
    const nav = study.getByRole("navigation", { name: "Mesh study steps" });
    await expect(study.getByRole("button", { name: "Export report" })).toBeVisible();
    await nav.getByRole("button", { name: /Topology issues/ }).click();
    await expect(study.getByLabel("Issue type")).toHaveValue("Boundary loops and chains");
    await nav.getByRole("button", { name: /Quality & curvature/ }).click();
    await expect(study.getByText("Vertices / faces", { exact: true })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-quality-requests", "1");
  } finally { await closeSurfaceApp(ctx); }
});

test("Curves draws a changed station and stops submitting idle WebGL draws", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByRole("button", { name: "Curves", exact: true }).first().click();
    await page.getByTestId("open-module-study").click();
    const study = page.getByTestId("module-study");
    const count = () => page.evaluate(() => Number(document.documentElement.dataset.guidedDraws));
    const workspaceCount = () => page.evaluate(() => Number(document.documentElement.dataset.workspaceDraws));
    await page.evaluate(() => {
      document.documentElement.dataset.guidedDraws = "0";
      document.documentElement.dataset.workspaceDraws = "0";
      for (const prototype of [WebGLRenderingContext.prototype, WebGL2RenderingContext.prototype]) {
        for (const method of ["drawArrays", "drawElements"] as const) {
          const draw = prototype[method];
          Object.defineProperty(prototype, method, { configurable: true, writable: true,
            value: function(this: WebGLRenderingContext | WebGL2RenderingContext, ...args: number[]) {
              if (this.canvas instanceof HTMLCanvasElement) {
                const dataset = document.documentElement.dataset;
                if (this.canvas.closest('[data-testid="module-study"]')) dataset.guidedDraws = String(Number(dataset.guidedDraws) + 1);
                if (this.canvas.closest('[data-testid="curve-viewer-shell"]')) dataset.workspaceDraws = String(Number(dataset.workspaceDraws) + 1);
              }
              Reflect.apply(draw, this, args);
            },
          });
        }
      }
    });
    await study.getByRole("slider", { name: "Curve station", exact: true }).press("Home");
    await expect.poll(count).toBeGreaterThan(0);
    const idle = await page.evaluate(async () => {
      const settle = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      for (let i = 0; i < 6; i++) await settle();
      const before = document.documentElement.dataset.guidedDraws;
      for (let i = 0; i < 6; i++) await settle();
      return before === document.documentElement.dataset.guidedDraws;
    });
    expect(idle).toBe(true);
    const before = await count();
    await study.getByRole("slider", { name: "Curve station", exact: true }).press("ArrowRight");
    await expect.poll(count).toBeGreaterThan(before);
    expect(await count() - before).toBeLessThan(16);
    expect(await workspaceCount()).toBe(0);
    await study.getByRole("button", { name: "Full workspace" }).first().click();
    await expect.poll(workspaceCount).toBeGreaterThan(0);
  } finally { await closeSurfaceApp(ctx); }
});
