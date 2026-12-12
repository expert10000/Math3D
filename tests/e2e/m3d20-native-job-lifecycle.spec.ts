import { expect, test, type Page } from "@playwright/test";
import { resolve } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";
import { freezeControls } from "./helpers/projectFreeze";
const core = require(resolve("packages/core/src/index.ts"));

type HeldResponse = { armed: boolean; requestId: string | null; bytes: number; released: number; release: (() => void) | null };
declare global { interface Window { __m3d20VolumeResponse: HeldResponse } }

// Hold one genuine result, not its computation or any application state. The
// original listener receives the original MessageEvent after the source edit.
const installResponseHold = () => {
  const state: HeldResponse = { armed: false, requestId: null, bytes: 0, released: 0, release: null };
  window.__m3d20VolumeResponse = state;
  const add = Worker.prototype.addEventListener;
  const remove = Worker.prototype.removeEventListener;
  const wrappers = new WeakMap<Worker, Map<EventListenerOrEventListenerObject, EventListener>>();
  Worker.prototype.addEventListener = function(this: Worker, type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | AddEventListenerOptions) {
    if (!listener) return;
    if (type !== "message") return add.call(this, type, listener, options);
    const invoke = (event: Event) => typeof listener === "function" ? listener.call(this, event) : listener.handleEvent(event);
    const wrapped: EventListener = event => {
      const message = (event as MessageEvent).data;
      if (state.armed && message?.type === "result" && String(message.requestId).startsWith("volume-isosurface:")) {
        state.armed = false; state.requestId = message.requestId;
        state.bytes = (message.output?.positions?.byteLength ?? 0) + (message.output?.indices?.byteLength ?? 0);
        state.release = () => { state.release = null; state.released++; invoke(event); };
      } else invoke(event);
    };
    let map = wrappers.get(this); if (!map) { map = new Map(); wrappers.set(this, map); }
    map.set(listener, wrapped); return add.call(this, type, wrapped, options);
  } as typeof Worker.prototype.addEventListener;
  Worker.prototype.removeEventListener = function(this: Worker, type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | EventListenerOptions) {
    if (!listener) return;
    const wrapped = wrappers.get(this)?.get(listener);
    wrappers.get(this)?.delete(listener);
    return remove.call(this, type, wrapped ?? listener, options);
  } as typeof Worker.prototype.removeEventListener;
};

const fullProjectPanel = async (page: Page) => {
  const controls = freezeControls(page); await controls.show();
  if (await controls.panel.getAttribute("data-project-placement")) await controls.panel.getByTestId("project-gallery-layout-toggle").click();
  if (await controls.panel.locator(".project-gallery-layout-detail").count()) await controls.panel.getByTestId("project-detail-toggle").click();
  return controls;
};
const readProject = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("math3d.project.v1")!));
const geometry = async (page: Page) => {
  await page.getByTestId("shared-inspector-tab-geometry").click();
  const inspector = page.getByTestId("volume-inspector");
  await inspector.getByLabel("Geometry view").selectOption("derived");
  return inspector;
};
const openComputeCenter = async (page: Page) => {
  await page.keyboard.press(process.platform === "darwin" ? "Meta+k" : "Control+k");
  const palette = page.getByTestId("global-command-palette");
  await expect(palette).toBeVisible();
  await palette.locator("input").fill("Open Compute Center");
  await palette.getByTestId("command-palette-view:compute-center").click();
  await expect(page.getByTestId("compute-center")).toBeVisible();
};

test("M3D20 AC04 native Project rejects a late Volume Job and cold-reopens historical evidence", async () => {
  test.setTimeout(300_000);
  const volume = core.createVolumeDocument({ stableKey: "native-job-volume", metadata: { title: "Native Job sphere" }, source: {
    representation: "custom-scalar-field", recipe: { kind: "custom-field", expression: "x*x+y*y+z*z-1", parameters: {} },
    spatial: { dimensions: [24,24,24], origin: [-1.5,-1.5,-1.5], spacing: [3/23,3/23,3/23],
      direction: [1,0,0,0,1,0,0,0,1], centering: "point", coordinateSystem: "world", positionUnits: "m", valueUnits: "unitless" },
    dependencies: [], payload: null,
  } });
  // A legal v1 metadata-only reference deliberately has no bytes or source file.
  const missing = { handle: { artifactId: "native-ui-unavailable", kind: "binary", role: "external-evidence" }, contentHash: core.structuralHash("offline evidence"), byteLength: 17 };
  const fixture = core.createMath3DProject(core.createMixedWorkspaceDocument({
    entries: [{ module: "volume", checkpoint: volume, expected: volume.identity, replay: null }], activeDocumentIds: [volume.identity.id],
    results: [], artifacts: [missing], relations: [], constructions: [], committedSelection: null,
  }), { stableKey: "native-job-project", title: "Native Job lifecycle" });
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await ctx.page.addInitScript(installResponseHold); await resetSurfaceAppState(ctx.page);
    let page = ctx.page, controls = freezeControls(page);
    await controls.importOpen(core.serializeMath3DProject(fixture)); await controls.open(volume.identity.id);
    await expect(page.getByTestId("project-volume-editor")).toBeVisible();
    const toolbar = page.getByTestId("volume-detailed-controls");
    await toolbar.getByTestId("volume-apply-isosurface").click();
    let inspector = await geometry(page);
    const current = inspector.getByTestId("volume-derived-result-current");
    await expect(current).toHaveCount(1); await expect(current.getByTestId("volume-derived-kernel-lineage")).toContainText("current");
    await current.getByTestId("volume-derived-open-analysis").click();
    await expect(page.getByTestId("volume-handoff-return")).toBeVisible();
    await page.getByTestId("volume-handoff-return").click();
    await expect(page.getByTestId("workspace-nav-volume")).toHaveAttribute("aria-pressed", "true");
    await controls.save(); const baseline = await readProject(page); await controls.hide();
    const historical = baseline.workspace.results.filter((item: any) => item.provenance.operation.type === "volume.extract.isosurface");
    expect(historical).toHaveLength(1); expect(historical[0].artifacts.length).toBeGreaterThan(0);
    const originalSource = baseline.workspace.entries.find((item: any) => item.expected.id === volume.identity.id).expected;
    inspector = await geometry(page); await expect(inspector.getByTestId("volume-derived-result-current")).toHaveCount(1);
    await page.evaluate(() => { window.__m3d20VolumeResponse.armed = true; });
    const smooth = toolbar.getByLabel("Smooth isosurface"); await smooth.setChecked(!await smooth.isChecked());
    await toolbar.getByTestId("volume-apply-isosurface").click();
    await expect.poll(() => page.evaluate(() => window.__m3d20VolumeResponse.requestId)).not.toBeNull();
    const held = await page.evaluate(() => { const s = window.__m3d20VolumeResponse; return { requestId: s.requestId!, bytes: s.bytes }; });
    expect(held.bytes).toBeGreaterThan(0);
    await openComputeCenter(page);
    const center = page.getByTestId("compute-center"), job = center.getByTestId(`compute-job-${held.requestId}`);
    await expect(job).toContainText("Running"); await expect(job).not.toContainText("Completed");
    await center.getByRole("button", { name: "Close", exact: true }).click();
    await expect(inspector.getByTestId("volume-derived-result-current")).toHaveCount(1);
    await page.getByTestId("project-volume-expression").fill("x*x+y*y+z*z-0.64");
    await page.getByTestId("project-volume-apply").click();
    inspector = await geometry(page);
    const stale = inspector.getByTestId("volume-derived-result-stale");
    await expect(stale).toHaveCount(1); await expect(stale).toContainText("Metrics withheld");
    await expect(stale.getByTestId("volume-derived-send-mesh")).toBeDisabled();
    await page.evaluate(() => { const s = window.__m3d20VolumeResponse; if (!s.release) throw Error("Missing genuine held response"); s.release(); });
    await openComputeCenter(page);
    await expect(job).toContainText("Source changed"); await expect(job).not.toContainText("Completed");
    const rejectedJobText = await job.innerText();
    await center.getByRole("button", { name: "Close", exact: true }).click();
    expect(await page.evaluate(() => window.__m3d20VolumeResponse.released)).toBe(1);
    await expect(inspector.getByTestId("volume-derived-result-current")).toHaveCount(0);
    await controls.save(); const saved = await readProject(page);
    const edited = saved.workspace.entries.find((item: any) => item.expected.id === volume.identity.id).expected;
    expect(edited.revision).toBeGreaterThan(originalSource.revision); expect(edited.structuralHash).not.toBe(originalSource.structuralHash);
    expect(saved.identity.id).toBe(fixture.identity.id);
    expect(saved.workspace.results.filter((item: any) => item.provenance.operation.type === "volume.extract.isosurface")).toEqual(historical);
    expect(saved.workspace.artifacts).toEqual(expect.arrayContaining(baseline.workspace.artifacts));
    const exportResources = async (name: string) => {
      const full = await fullProjectPanel(page), path = test.info().outputPath(name);
      await ctx!.app.evaluate(({ session }, savePath) => session.defaultSession.once("will-download", (_event, item) => item.setSavePath(savePath)), path);
      await full.panel.getByTestId("project-export-resources").click();
      await expect(full.panel.getByTestId("project-message")).toContainText("Exported project with verified");
      await expect.poll(() => { try { return JSON.parse(readFileSync(path, "utf8")).format; } catch { return null; } }).toBe("math3d.project-package");
      const pack = JSON.parse(readFileSync(path, "utf8"));
      expect(pack.resources.length).toBeGreaterThan(0);
      for (const resource of pack.resources) expect(core.sha256Checksum(Buffer.from(resource.data, "base64"))).toBe(resource.checksum);
      return pack.resources;
    };
    const savedResources = await exportResources("native-job-outbound.json");
    const profile = ctx.profileDir; await ctx.app.close(); ctx = await launchSurfaceApp({}, profile); page = ctx.page;
    controls = await fullProjectPanel(page); await controls.panel.getByTestId(`project-open-saved-${saved.identity.id}`).click();
    await expect(controls.panel.getByTestId("project-message")).toContainText("Opened supported project workspace");
    await expect(page.getByTestId("project-import-preview")).toHaveCount(0);
    await expect.poll(async () => (await readProject(page))?.identity?.id).toBe(saved.identity.id);
    const reopened = await readProject(page);
    expect(reopened.identity).toEqual(saved.identity);
    expect(reopened.workspace.entries.map((item: any) => item.expected)).toEqual(saved.workspace.entries.map((item: any) => item.expected));
    expect(reopened.workspace.results).toEqual(saved.workspace.results); expect(reopened.workspace.artifacts).toEqual(saved.workspace.artifacts);
    expect(reopened.workspace.committedSelection).toEqual(saved.workspace.committedSelection);
    controls = await fullProjectPanel(page); await controls.panel.getByTestId("project-inspect-relations").click();
    await expect(controls.panel.getByTestId(`project-result-status-${historical[0].resultId}`)).toContainText("source stale");
    await expect(controls.panel.getByTestId(`project-artifact-${missing.handle.artifactId}`)).toContainText("missing or unverified");
    const reopenedResources = await exportResources("native-job-returned.json");
    expect(reopenedResources).toEqual(savedResources);
    writeFileSync(test.info().outputPath("native-job-receipt.json"), JSON.stringify({ sourceCommit: process.env.TEST_SOURCE_SHA,
      projectId: saved.identity.id, originalSource, editedSource: edited, historicalResults: historical,
      held, rejectedJobText, resources: savedResources.map(({data, ...reference}: any) => reference), savedIdentity: saved.identity, reopenedIdentity: reopened.identity, missingArtifact: missing,
      savedDocumentIdentities: saved.workspace.entries.map((item: any) => item.expected), reopenedDocumentIdentities: reopened.workspace.entries.map((item: any) => item.expected) }, null, 2));
    writeFileSync(test.info().outputPath("native-job-before.json"), JSON.stringify(baseline));
    writeFileSync(test.info().outputPath("native-job-saved.json"), JSON.stringify(saved));
    writeFileSync(test.info().outputPath("native-job-reopened.json"), JSON.stringify(reopened));
  } finally { await closeSurfaceApp(ctx); }
});

type VolumeTransportRun = {
  requestId: string;
  startedAt: number;
  stoppedAt: number | null;
  positions: number;
  indices: number;
};
type VolumeWorkerDebugger = { pauseNext: boolean; pausedSession: string | null; detached: string[]; error: string | null };

const observeVolumeTransport = () => {
  const runs: VolumeTransportRun[] = [];
  (window as Window & { volumeTransport?: VolumeTransportRun[] }).volumeTransport = runs;
  const post = Worker.prototype.postMessage;
  const terminate = Worker.prototype.terminate;
  const workers = new WeakMap<Worker, VolumeTransportRun>();
  Worker.prototype.postMessage = function(this: Worker, message, transfer) {
    if (message?.type === "run" && message.request?.operation === "marchingCubes") {
      const run = { requestId: String(message.request.requestId), startedAt: performance.now(), stoppedAt: null, positions: 0, indices: 0 };
      runs.push(run);
      workers.set(this, run);
      this.addEventListener("message", ({ data }) => {
        if (data?.type === "result" && data.requestId === run.requestId) {
          run.positions = data.output.positions.length;
          run.indices = data.output.indices.length;
        }
      });
    }
    Reflect.apply(post, this, transfer === undefined ? [message] : [message, transfer]);
  } as typeof post;
  Worker.prototype.terminate = function(this: Worker) {
    terminate.call(this);
    const run = workers.get(this);
    if (run) run.stoppedAt = performance.now();
  };
};

// Break at a finite-sample check inside marching cubes. The original loop,
// worker messages and application's Cancel path all run without substitutes.
const armVolumeWorkerBreakpoint = async (ctx: LaunchedSurfaceApp) => {
  await ctx.app.evaluate(async ({ BrowserWindow }) => {
    const protocol = BrowserWindow.getAllWindows()[0]!.webContents.debugger;
    const state: VolumeWorkerDebugger = { pauseNext: false, pausedSession: null, detached: [], error: null };
    (globalThis as typeof globalThis & { volumeWorkerDebugger?: VolumeWorkerDebugger }).volumeWorkerDebugger = state;
    protocol.attach("1.3");
    protocol.on("message", (_event, method, params, sessionId) => {
      if (method === "Debugger.paused" && sessionId) state.pausedSession = sessionId;
      if (method === "Target.detachedFromTarget") state.detached.push(params.sessionId);
      if (method !== "Target.attachedToTarget") return;
      const child: string = params.sessionId;
      void (async () => {
        if (state.pauseNext && params.targetInfo.type === "worker" && params.targetInfo.url.includes("volumeComputationWorker")) {
          state.pauseNext = false;
          await protocol.sendCommand("Debugger.enable", {}, child);
          await protocol.sendCommand("Runtime.evaluate", { expression: `(() => {
            const post = self.postMessage.bind(self), isFinite = Number.isFinite;
            let validated = false;
            self.postMessage = (data, ...rest) => {
              if (data.type === "progress" && data.phase === "validated") validated = true;
              return post(data, ...rest);
            };
            Number.isFinite = value => {
              if (validated) {
                validated = false;
                Number.isFinite = isFinite;
                debugger;
              }
              return isFinite(value);
            };
          })()` }, child);
        }
        await protocol.sendCommand("Runtime.runIfWaitingForDebugger", {}, child);
      })().catch(error => { state.error = String(error); });
    });
    await protocol.sendCommand("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
  });
};

test("stops a running Volume worker on Cancel, source edit and deadline, then publishes a fresh retry", async ({}, testInfo) => {
  test.setTimeout(300_000);
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    const page = ctx.page;
    await page.addInitScript(observeVolumeTransport);
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-volume").click();
    await armVolumeWorkerBreakpoint(ctx);
    const controls = page.getByTestId("volume-detailed-controls");
    const apply = controls.getByTestId("volume-apply-isosurface");
    const readDebugState = () => ctx!.app.evaluate(() =>
      (globalThis as typeof globalThis & { volumeWorkerDebugger?: VolumeWorkerDebugger }).volumeWorkerDebugger!);
    const runs = () => page.evaluate(() => (window as Window & { volumeTransport?: VolumeTransportRun[] }).volumeTransport!);
    const startPaused = async () => {
      await ctx!.app.evaluate(() => {
        const state = (globalThis as typeof globalThis & { volumeWorkerDebugger?: VolumeWorkerDebugger }).volumeWorkerDebugger!;
        state.pauseNext = true;
        state.pausedSession = null;
      });
      await apply.click();
      await expect.poll(async () => {
        const state = await readDebugState();
        if (state.error) throw new Error(state.error);
        return state.pausedSession;
      }).not.toBeNull();
      const sessionId = (await readDebugState()).pausedSession!;
      const job = (await runs()).at(-1)!;
      expect(job.stoppedAt).toBeNull();
      return { sessionId, requestId: job.requestId };
    };
    const expectComputeStatus = async (requestId: string, label: string, workerLabel: string) => {
      await openComputeCenter(page);
      const center = page.getByTestId("compute-center");
      const job = center.getByTestId(`compute-job-${requestId}`);
      await expect(job.getByText(label, { exact: true })).toBeVisible();
      await expect(job.getByTestId("compute-job-worker-state")).toHaveText(workerLabel);
      await center.getByRole("button", { name: "Close", exact: true }).click();
    };
    const expectStopped = async (run: Awaited<ReturnType<typeof startPaused>>, label: string, timeout = 5_000) => {
      await expect.poll(async () => (await readDebugState()).detached.includes(run.sessionId), { timeout }).toBe(true);
      expect((await runs()).find(job => job.requestId === run.requestId)).toMatchObject({
        stoppedAt: expect.any(Number), positions: 0, indices: 0,
      });
      await expectComputeStatus(run.requestId, label, "Worker stopped");
    };

    const cancelled = await startPaused();
    await expectComputeStatus(cancelled.requestId, "Running", "Worker active");
    await controls.getByTestId("volume-cancel-isosurface").click();
    await expectStopped(cancelled, "Cancelled");
    await expect(controls.getByTestId("volume-isosurface-lifecycle")).toContainText("cancelled");

    const stale = await startPaused();
    await controls.getByLabel("Volume dim Ny").fill("61");
    await controls.getByTestId("volume-apply-sampling").click();
    await expectStopped(stale, "Source changed");

    const timedOut = await startPaused();
    // The production job deadline is 45 s. A worker left to the old 15 s idle
    // disposal would outlive this assertion even though its broker job settled.
    await expectStopped(timedOut, "Timed out", 50_000);
    const inspector = await geometry(page);
    await expect(inspector.getByTestId("volume-derived-result-current")).toHaveCount(0);
    await page.getByTestId("shared-inspector-tab-diagnostics").click();
    await expect(inspector).toContainText("0 entries");

    await apply.click();
    await geometry(page);
    await expect(inspector.getByTestId("volume-derived-result-current")).toHaveCount(1);
    await page.getByTestId("shared-inspector-tab-diagnostics").click();
    await expect(inspector).toContainText("1 entries");
    const transportRuns = await runs();
    const retry = transportRuns.at(-1)!;
    expect(transportRuns).toHaveLength(4);
    expect(retry.positions).toBeGreaterThan(0);
    expect(retry.indices).toBeGreaterThan(0);
    await expectComputeStatus(retry.requestId, "Completed", "Worker stopped");

    await page.getByTestId("kernel-workspace-toggle").click();
    await page.getByTestId("kernel-workspace-save").click();
    await expect(page.getByTestId("kernel-workspace-message")).toContainText("Saved");
    const workspace = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.mixed-workspace.v1")!));
    const { id, revision, structuralHash } = workspace.entries.find((entry: any) => entry.module === "volume").expected;
    expect(revision).toBeGreaterThan(1);
    const results = workspace.results.filter((result: any) => result.provenance.operation.type === "volume.extract.isosurface");
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      provenance: { source: { documentId: id, revision, structuralHash, generation: revision } },
      summary: { vertexCount: retry.positions / 3, faceCount: retry.indices / 3 },
    });
    const relations = workspace.relations.filter((relation: any) => relation.operation === "volume.extract.isosurface");
    expect(relations.map((relation: any) => relation.producer.jobId)).toEqual(Array(4).fill(retry.requestId));
    await testInfo.attach("volume-extraction-transport", {
      body: JSON.stringify({ runs: transportRuns, published: results[0] }, null, 2), contentType: "application/json",
    });
  } finally { if (ctx) await closeSurfaceApp(ctx); }
});
