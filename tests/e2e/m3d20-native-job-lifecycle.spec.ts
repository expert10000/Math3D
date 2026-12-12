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

type VolumeCancelTransport = { requestId: string | null; cancelSent: boolean; resultBytes: number; terminated: boolean };
type VolumeWorkerDebugger = { pausedSession: string | null; error: string | null };

const observeVolumeCancelTransport = () => {
  const state: VolumeCancelTransport = { requestId: null, cancelSent: false, resultBytes: 0, terminated: false };
  (window as Window & { volumeCancelTransport?: VolumeCancelTransport }).volumeCancelTransport = state;
  const post = Worker.prototype.postMessage;
  const terminate = Worker.prototype.terminate;
  let volumeWorker: Worker | null = null;
  Worker.prototype.postMessage = function(this: Worker, message, transfer) {
    if (message?.type === "run" && message.request?.operation === "marchingCubes") {
      volumeWorker = this;
      state.requestId = message.request.requestId;
      this.addEventListener("message", ({ data }) => {
        if (data?.type === "result" && data.requestId === state.requestId) {
          state.resultBytes = data.output.positions.byteLength + data.output.indices.byteLength;
        }
      });
    } else if (this === volumeWorker && message?.type === "cancel" && message.requestId === state.requestId) {
      state.cancelSent = true;
    }
    Reflect.apply(post, this, transfer === undefined ? [message] : [message, transfer]);
  } as typeof post;
  Worker.prototype.terminate = function(this: Worker) {
    if (this === volumeWorker) state.terminated = true;
    terminate.call(this);
  };
};

// Break at a finite-sample check inside marching cubes. The original loop,
// worker messages and application's Cancel path all run without test substitutes.
const armVolumeWorkerBreakpoint = async (ctx: LaunchedSurfaceApp) => {
  await ctx.app.evaluate(async ({ BrowserWindow }) => {
    const protocol = BrowserWindow.getAllWindows()[0]!.webContents.debugger;
    const state: VolumeWorkerDebugger = { pausedSession: null, error: null };
    (globalThis as typeof globalThis & { volumeWorkerDebugger?: VolumeWorkerDebugger }).volumeWorkerDebugger = state;
    protocol.attach("1.3");
    protocol.on("message", (_event, method, params, sessionId) => {
      if (method === "Debugger.paused" && sessionId) {
        state.pausedSession = sessionId;
      }
      if (method !== "Target.attachedToTarget") return;
      const child: string = params.sessionId;
      void (async () => {
        if (params.targetInfo.type === "worker" && params.targetInfo.url.includes("volumeComputationWorker")) {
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

test("diagnoses broker settlement and worker disposal after Cancel on a running Volume job", async ({}, testInfo) => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    const page = ctx.page;
    await page.addInitScript(observeVolumeCancelTransport);
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-volume").click();
    await armVolumeWorkerBreakpoint(ctx);
    const controls = page.getByTestId("volume-detailed-controls");
    await controls.getByTestId("volume-apply-isosurface").click();
    const readDebugState = () => ctx!.app.evaluate(() =>
      (globalThis as typeof globalThis & { volumeWorkerDebugger?: VolumeWorkerDebugger }).volumeWorkerDebugger!);
    const readTransport = () => page.evaluate(() =>
      (window as Window & { volumeCancelTransport?: VolumeCancelTransport }).volumeCancelTransport!);
    await expect.poll(async () => {
      const state = await readDebugState();
      if (state.error) throw new Error(state.error);
      return state.pausedSession;
    }).not.toBeNull();

    const inFlight = await readTransport();
    expect(inFlight.requestId).toBeTruthy();
    await controls.getByTestId("volume-cancel-isosurface").click();
    await expect(controls.getByTestId("volume-isosurface-lifecycle")).toContainText("cancelled");
    await openComputeCenter(page);
    const center = page.getByTestId("compute-center");
    const job = center.getByTestId(`compute-job-${inFlight.requestId}`);
    await expect(job).toContainText("Cancelled");
    const settled = await readTransport();
    expect(settled.resultBytes).toBe(0);

    if (!settled.terminated) {
      await ctx.app.evaluate(async ({ BrowserWindow }) => {
        const state = (globalThis as typeof globalThis & { volumeWorkerDebugger?: VolumeWorkerDebugger }).volumeWorkerDebugger!;
        await BrowserWindow.getAllWindows()[0]!.webContents.debugger.sendCommand("Debugger.resume", {}, state.pausedSession!);
      });
    }
    await expect.poll(async () => (await readTransport()).terminated, { timeout: 20_000 }).toBe(true);
    await testInfo.attach("volume-cancel-transport", {
      body: JSON.stringify({ settled, disposed: await readTransport() }, null, 2), contentType: "application/json",
    });
    await expect(job).toContainText("Cancelled");
    await center.getByRole("button", { name: "Close", exact: true }).click();
    const inspector = await geometry(page);
    await expect(inspector.getByTestId("volume-derived-result-current")).toHaveCount(0);
    await page.getByTestId("shared-inspector-tab-diagnostics").click();
    await expect(inspector).toContainText("0 entries");
  } finally { if (ctx) await closeSurfaceApp(ctx); }
});
