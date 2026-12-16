import { expect, test, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ComplexReplayBundle, MeshDocumentSource, MixedWorkspaceDocument, MixedWorkspaceEntry, SurfaceDocumentSource } from "@math3d/core";
import type { CurveReplayBundle, Graph2DReplayBundle, SurfaceReplayBundle } from "@math3d/kernel";
import type { GeometryReplayBundle } from "../../renderer/src/geometry/geometryDocumentAdapter";
import type { MeshReplayBundle } from "../../renderer/src/mesh/meshReplay";
import { clickGeometryControl } from "../helpers/geometryControl";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";
import { editGraph, graphEditor, openGraphType, savedGraphDocument, savedMixedGraphEntries, saveGraphEditor } from "./helpers/graphAuthoring";
import { exerciseMultipleGraphs } from "./helpers/projectContinuation";
import { meshResourceFixture, rotatedScalarVolumeResourceFixture } from "./helpers/meshProjectResources";

const graphExpression = (page: Page) => page.getByLabel("Graph functions").locator(".graph2d-function-summary code").first();

async function graphHistoryKey(page: Page, key: "Control+z" | "Control+y") {
  await page.getByTestId("graphs-workspace").getByTestId("main-viewer").focus();
  await page.keyboard.press(key);
}

async function saveMixedWorkspace(page: Page) {
  await page.getByTestId("kernel-workspace-toggle").click();
  await page.getByTestId("kernel-workspace-save").click();
  await expect(page.getByTestId("kernel-workspace-message")).toContainText("Saved");
  await page.getByTestId("kernel-workspace-toggle").click();
}

async function reopenMixedWorkspace(page: Page) {
  await page.getByTestId("kernel-workspace-toggle").click();
  await page.getByTestId("kernel-workspace-reopen").click();
  await expect(page.getByTestId("kernel-workspace-message")).toContainText("Reopened and replay-verified");
  await page.getByTestId("kernel-workspace-toggle").click();
}

async function openMixedDocumentRow(page: Page, entry: MixedWorkspaceEntry, revision = entry.expected.revision) {
  await page.getByTestId("kernel-workspace-toggle").click();
  const row = page.getByTestId(`kernel-workspace-entry-${entry.module}`).filter({ hasText: entry.expected.id });
  await row.getByRole("button").click();
  const evidence = page.getByTestId("kernel-active-evidence");
  await expect(evidence).toContainText(entry.expected.id);
  await expect(evidence).toContainText(new RegExp(`${entry.module} · current · revision ${revision}(?!\\d)`));
  await page.getByTestId("kernel-workspace-toggle").click();
}

test("mixed workspace reopens a Project-backed Mesh with its redo buffer", async () => {
  test.setTimeout(180_000);
  const fixture = meshResourceFixture();
  const documentId: string = fixture.docs[0]!.identity.id;
  const projectId: string = fixture.project.identity.id;
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    let page = ctx.page;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx, 1680, 1050);
    const projects = page.getByTestId("project-explorer-panel");
    const showProjects = async () => {
      if (!await projects.isVisible()) await page.getByTestId("projects-toggle").click();
      if (await projects.getAttribute("data-project-placement")) await projects.getByTestId("project-gallery-layout-toggle").click();
    };
    const closeProjects = async () => {
      if (await projects.isVisible()) await projects.getByRole("button", { name: "Close project explorer" }).click();
    };
    await showProjects();
    await projects.getByTestId("project-import-file").setInputFiles({
      name: "mesh.resources.json", mimeType: "application/json", buffer: Buffer.from(fixture.raw),
    });
    await expect(projects.getByTestId("project-import-open")).toBeEnabled();
    await projects.getByTestId("project-import-open").click();
    await expect(page.getByTestId("project-mesh-study-view")).toBeVisible();
    await closeProjects();
    const study = async () => {
      await page.getByTestId("project-mesh-study-view").click();
      await page.getByRole("tab", { name: "Source/Object" }).click();
      await expect(page.getByTestId("project-mesh-editor")).toContainText("First saved triangle");
    };
    await study();
    await page.getByTestId("project-mesh-translate-0").fill("5");
    await page.getByTestId("project-mesh-apply").click();
    await study();
    await page.getByTestId("project-mesh-undo").click();
    await showProjects();
    await projects.getByTestId("project-save").click();
    await expect(projects.getByTestId("project-message")).toContainText("Saved");
    await closeProjects();

    await page.getByTestId("workspace-nav-graphs").click();
    await openGraphType(page, "Function");
    await graphEditor(page).getByLabel("Function name").fill("f");
    await graphEditor(page).getByLabel("Function expression").fill("x^2");
    await saveGraphEditor(page);
    await saveMixedWorkspace(page);
    const saved: MixedWorkspaceDocument = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.mixed-workspace.v1")!));
    const mesh = saved.entries.find(entry => entry.expected.id === documentId);
    const graph = saved.entries.find(entry => entry.module === "graph2d");
    if (!mesh?.replay || !graph) throw new Error("The authored Graph or Mesh replay is missing from the snapshot.");
    const replay = mesh.replay.payload as unknown as MeshReplayBundle;
    const redo = replay.transactions[replay.cursor]?.commands.find(command => command.command.type === "mesh.resource.commit");
    if (!redo) throw new Error("Missing transform in the saved Mesh redo history.");
    const redoBuffer = (redo.command.payload as unknown as { source: MeshDocumentSource }).source.resource.id;

    const profile = ctx.profileDir;
    await ctx.app.close();
    ctx = await launchSurfaceApp({}, profile);
    page = ctx.page;
    await resizeSurfaceAppWindow(ctx, 1680, 1050);
    await reopenMixedWorkspace(page);
    await openMixedDocumentRow(page, mesh);
    const editor = page.getByTestId("project-mesh-editor");
    await expect(editor).toContainText(`First saved triangle · revision ${mesh.expected.revision}`);
    await expect(editor).toContainText("Save the Project before saving the mixed workspace");
    const redoButton = editor.getByTestId("project-mesh-redo");
    await expect(redoButton).toBeEnabled();
    const expectFirstVertex = async (label: string, expectedPosition: number[]) => {
      const path = test.info().outputPath(`kernel-mesh-${label}.obj`);
      await ctx!.app.evaluate(({ Menu, BrowserWindow, session }, filename) => {
        const command = Menu.getApplicationMenu()?.items.find(item => item.label === "File")
          ?.submenu?.items.find(item => item.label === "Export mesh");
        const window = BrowserWindow.getAllWindows()[0];
        if (!command || !window) throw new Error("File → Export mesh is unavailable.");
        session.defaultSession.once("will-download", (_event, item) => item.setSavePath(filename));
        command.click({}, window, window.webContents);
      }, path);
      await expect.poll(() => {
        try { return readFileSync(path, "utf8").match(/^v\s+([^\r\n]+)/m)?.[1]?.trim().split(/\s+/).map(Number); }
        catch { return undefined; }
      }).toEqual(expectedPosition);
    };
    await expectFirstVertex("reopened", [2, 0, 0]);
    await redoButton.click();
    await expect(editor).toContainText(`revision ${mesh.expected.revision + 1}`);
    await expectFirstVertex("redone", [7, 0, 0]);

    // Drop the buffer used only by the future transaction, while preserving the current source.
    await page.evaluate(({ projectId, redoBuffer }) => new Promise<void>((resolve, reject) => {
      const open = indexedDB.open("math3d.project-resources.v1", 1);
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction("projects", "readwrite");
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onabort = () => { db.close(); reject(tx.error ?? new Error("Could not remove the redo buffer.")); };
        const store = tx.objectStore("projects"), read = store.get(projectId);
        read.onsuccess = () => {
          const record = read.result;
          if (!record?.resources.some((item: { id: string }) => item.id === redoBuffer)) { tx.abort(); return; }
          record.resources = record.resources.filter((item: { id: string }) => item.id !== redoBuffer);
          store.put(record);
        };
      };
    }), { projectId, redoBuffer });
    await reopenMixedWorkspace(page);
    await page.getByTestId("kernel-workspace-toggle").click();
    const row = page.getByTestId("kernel-workspace-entry-mesh").filter({ hasText: documentId });
    await expect(row.getByRole("button")).toBeDisabled();
    await expect(row).toContainText(`Missing Mesh source resource '${redoBuffer}'.`);
    await page.getByTestId("kernel-workspace-toggle").click();
    await openMixedDocumentRow(page, graph);
    await expect(graphExpression(page)).toContainText("x^2");
  } finally { if (ctx) await closeSurfaceApp(ctx); }
});

test("mixed workspace Graph reopens the saved redo cursor after Electron restart and rejects tampering", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    let page = ctx.page;
    await resetSurfaceAppState(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByTestId("workspace-nav-graphs").click();
    await openGraphType(page, "Function");
    await graphEditor(page).getByLabel("Function name").fill("f");
    await graphEditor(page).getByLabel("Function expression").fill("x^2");
    await saveGraphEditor(page);

    await editGraph(page, "f");
    await graphEditor(page).getByLabel("Function expression").fill("3*x");
    await saveGraphEditor(page);
    await expect(graphExpression(page)).toContainText("3*x");
    await graphHistoryKey(page, "Control+z");
    await expect(graphExpression(page)).toContainText("x^2");

    await saveMixedWorkspace(page);
    const [saved] = await savedMixedGraphEntries(page);
    expect(saved.replay?.format).toBe("math3d.graph2d-replay.v1");
    const replay = saved.replay!.payload as unknown as Graph2DReplayBundle;
    expect(replay.cursor).toBeGreaterThan(0);
    expect(replay.transactions).toHaveLength(replay.cursor + 1);
    const legacyEntry = { ...saved, checkpoint: savedGraphDocument(saved), replay: null };
    expect(legacyEntry.checkpoint.identity).toEqual(saved.expected);

    const profile = ctx.profileDir;
    await ctx.app.close();
    ctx = await launchSurfaceApp({}, profile);
    page = ctx.page;
    await page.setViewportSize({ width: 1440, height: 900 });
    await reopenMixedWorkspace(page);
    await openMixedDocumentRow(page, saved);
    await expect(graphExpression(page)).toContainText("x^2");
    await saveMixedWorkspace(page);
    expect((await savedMixedGraphEntries(page))[0].expected).toEqual(saved.expected);

    await graphHistoryKey(page, "Control+y");
    await expect(graphExpression(page)).toContainText("3*x");
    const validWorkspace = await page.evaluate(() => {
      const key = "math3d.mixed-workspace.v1";
      const text = localStorage.getItem(key)!;
      const workspace = JSON.parse(text);
      const entry = workspace.entries.find((item: MixedWorkspaceEntry) => item.module === "graph2d");
      entry.replay.payload.transactions.at(-1).stateHash = "sha256:" + "0".repeat(64);
      localStorage.setItem(key, JSON.stringify(workspace));
      return text;
    });
    await page.getByTestId("kernel-workspace-toggle").click();
    await page.getByTestId("kernel-workspace-reopen").click();
    await expect(page.getByTestId("kernel-workspace-message")).toContainText("Reopen failed: Graph replay transaction failed verification.");
    await page.getByTestId("kernel-workspace-toggle").click();
    await expect(graphExpression(page)).toContainText("3*x");
    await graphHistoryKey(page, "Control+z");
    await expect(graphExpression(page)).toContainText("x^2");
    await graphHistoryKey(page, "Control+y");
    await expect(graphExpression(page)).toContainText("3*x");

    await page.evaluate(({ validWorkspace, legacyEntry }) => {
      const workspace = JSON.parse(validWorkspace);
      workspace.entries = workspace.entries.map((entry: MixedWorkspaceEntry) => entry.expected.id === legacyEntry.expected.id ? legacyEntry : entry);
      localStorage.setItem("math3d.mixed-workspace.v1", JSON.stringify(workspace));
    }, { validWorkspace, legacyEntry });
    await reopenMixedWorkspace(page);
    await openMixedDocumentRow(page, legacyEntry);
    await expect(graphExpression(page)).toContainText("x^2");
    await graphHistoryKey(page, "Control+y");
    await expect(graphExpression(page)).toContainText("x^2");
  } finally { await closeSurfaceApp(ctx); }
});

test("mixed workspace Graph rows retain independent histories across Electron restart", async () => {
  test.setTimeout(240_000);
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await resetSurfaceAppState(ctx.page);
    await ctx.page.setViewportSize({ width: 1440, height: 900 });
    await exerciseMultipleGraphs(ctx.page);
    await ctx.page.getByTestId("project-explorer-panel").getByRole("button", { name: "Close project explorer" }).click();
    await saveMixedWorkspace(ctx.page);
    const entries = await savedMixedGraphEntries(ctx.page);
    expect(entries).toHaveLength(2);
    const [a, b] = entries;
    expect(entries.map(entry => entry.replay?.format)).toEqual(Array(2).fill("math3d.graph2d-replay.v1"));

    const profile = ctx.profileDir;
    await ctx.app.close();
    ctx = await launchSurfaceApp({}, profile);
    const page = ctx.page;
    await page.setViewportSize({ width: 1440, height: 900 });
    await reopenMixedWorkspace(page);
    await openMixedDocumentRow(page, b);
    await expect(graphExpression(page)).toContainText("x^2");
    await graphHistoryKey(page, "Control+y");
    await expect(graphExpression(page)).toContainText("3*x");
    await openMixedDocumentRow(page, a);
    await expect(graphExpression(page)).toContainText("x*x+2");
    await graphHistoryKey(page, "Control+z");
    await expect(graphExpression(page)).toContainText("x^2");
    await openMixedDocumentRow(page, b, b.expected.revision + 1);
    await expect(graphExpression(page)).toContainText("3*x");

    await saveMixedWorkspace(page);
    const resaved = new Map((await savedMixedGraphEntries(page)).map(entry => [entry.expected.id, entry]));
    expect(resaved.size).toBe(2);
    const currentA = savedGraphDocument(resaved.get(a.expected.id)!);
    const currentB = savedGraphDocument(resaved.get(b.expected.id)!);
    expect(currentA.identity.revision).toBe(a.expected.revision + 1);
    expect(currentA.source.objects[0]).toMatchObject({ expression: { source: "x^2" } });
    expect(currentB.identity.revision).toBe(b.expected.revision + 1);
    expect(currentB.source.objects[0]).toMatchObject({ expression: { source: "3*x" } });
  } finally { await closeSurfaceApp(ctx); }
});

test("mixed workspace Curve restores the native editor and redo cursor across Electron restarts", async () => {
  test.setTimeout(300_000);
  const core: typeof import("@math3d/core") = require(resolve("packages/core/src/index.ts"));
  const curve = core.createCurveDocument({
    stableKey: "kernel-parametric-curve",
    source: {
      representation: "parametric", dimension: 3,
      domain: { parameter: "s", min: -2, max: 2, closed: false, periodic: false },
      units: { position: "m", parameter: "s", angle: "rad" }, orientation: {}, derivatives: null,
      definition: { familyId: "custom", expressions: { x: "s", y: "s*s", z: "sin(s)" } },
      dependencies: [],
    },
    metadata: { title: "Native Curve" },
  });
  const workspace = core.createMixedWorkspaceDocument({
    entries: [{ module: "curve", checkpoint: curve, expected: curve.identity, replay: null }],
    activeDocumentIds: [curve.identity.id], results: [], artifacts: [], relations: [], constructions: [], committedSelection: null,
  });
  const project = core.createMath3DProject(workspace, { stableKey: "kernel-native-curve", title: "Native Curve fixture" });
  const yExpression = (page: Page) => page.getByLabel("Curve y expression", { exact: true });
  const readSavedCurve = async (page: Page) => {
    const saved: MixedWorkspaceDocument = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.mixed-workspace.v1")!));
    return saved.entries.find(entry => entry.expected.id === curve.identity.id)!;
  };

  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    let page = ctx.page;
    await resetSurfaceAppState(page);
    await page.getByTestId("projects-toggle").click();
    const projects = page.getByTestId("project-explorer-panel");
    await projects.getByTestId("project-import-file").setInputFiles({
      name: "native-curve.math3d.project.json", mimeType: "application/json",
      buffer: Buffer.from(core.serializeMath3DProject(project)),
    });
    await expect(projects.getByTestId("project-import-open")).toBeEnabled();
    await projects.getByTestId("project-import-open").click();
    await expect(page.getByTestId("app-shell")).toHaveAttribute("data-project-document-id", curve.identity.id);
    await projects.getByRole("button", { name: "Close project explorer" }).click();

    await expect(yExpression(page)).toHaveValue("t*t");
    await yExpression(page).fill("t*t*t");
    await page.getByTestId("project-editor-undo").click();
    await expect(yExpression(page)).toHaveValue("t*t");
    await saveMixedWorkspace(page);
    const undone = await readSavedCurve(page);
    expect(undone.expected.id).toBe(curve.identity.id);
    expect(undone.expected.revision).toBe(curve.identity.revision + 2);
    expect(undone.expected.structuralHash).toBe(curve.identity.structuralHash);
    expect(undone.replay?.format).toBe("math3d.curve-replay.v1");
    const undoReplay = undone.replay!.payload as CurveReplayBundle;
    expect(undoReplay.transactions).toHaveLength(undoReplay.cursor + 1);

    const profile = ctx.profileDir;
    await ctx.app.close();
    ctx = await launchSurfaceApp({}, profile);
    page = ctx.page;
    await reopenMixedWorkspace(page);
    await openMixedDocumentRow(page, undone);
    await expect(page.getByTestId("project-editor-history")).toContainText("Kernel workspace → Save mixed workspace");
    await expect(yExpression(page)).toHaveValue("t*t");
    await expect(page.getByLabel("Curve z expression", { exact: true })).toHaveValue("sin(t)");
    await page.getByTestId("project-editor-redo").click();
    await expect(yExpression(page)).toHaveValue("t*t*t");
    await saveMixedWorkspace(page);
    const redone = await readSavedCurve(page);
    expect(redone.expected.id).toBe(curve.identity.id);
    expect(redone.expected.revision).toBe(undone.expected.revision + 1);
    expect(redone.expected.structuralHash).not.toBe(undone.expected.structuralHash);
    const redoReplay = redone.replay!.payload as CurveReplayBundle;
    expect(redoReplay.checkpoint.source.domain).toEqual(curve.source.domain);
    expect(redoReplay.cursor).toBe(redoReplay.transactions.length);

    await ctx.app.close();
    ctx = await launchSurfaceApp({}, profile);
    page = ctx.page;
    await reopenMixedWorkspace(page);
    await openMixedDocumentRow(page, redone);
    await expect(yExpression(page)).toHaveValue("t*t*t");

    await page.getByTestId("project-editor-undo").click();
    await expect(yExpression(page)).toHaveValue("t*t");
    await page.evaluate(id => {
      const storageKey = "math3d.mixed-workspace.v1";
      const stored = JSON.parse(localStorage.getItem(storageKey)!);
      const entry = stored.entries.find((item: MixedWorkspaceEntry) => item.expected.id === id);
      const transaction = entry.replay.payload.transactions.at(-1);
      transaction.inverse.command.payload = transaction.forward.command.payload;
      localStorage.setItem(storageKey, JSON.stringify(stored));
    }, curve.identity.id);
    await page.getByTestId("kernel-workspace-toggle").click();
    await page.getByTestId("kernel-workspace-reopen").click();
    await expect(page.getByTestId("kernel-workspace-message")).toContainText("Reopen failed: Curve replay inverse does not restore");
    await page.getByTestId("kernel-workspace-toggle").click();
    await expect(yExpression(page)).toHaveValue("t*t");
    await page.getByTestId("project-editor-redo").click();
    await expect(yExpression(page)).toHaveValue("t*t*t");
  } finally { await closeSurfaceApp(ctx); }
});

test("restored Surface analysis keeps document units, edit revisions, and Undo after restart", async () => {
  test.setTimeout(300_000);
  const core: typeof import("@math3d/core") = require(resolve("packages/core/src/index.ts"));
  const plane = (length: string): MixedWorkspaceEntry => {
    const checkpoint = core.createSurfaceDocument({
      stableKey: ["kernel-analysis-plane", length], metadata: { title: "Calibrated plane" },
      source: {
        representation: "parametric", definition: { familyId: "custom", expressions: { x: "u", y: "v", z: "0" } },
        domain: { kind: "parameter", u: { min: -1, max: 1, periodic: false }, v: { min: -1, max: 1, periodic: false } },
        parameters: {}, units: { length }, orientation: { sign: 1 }, branchPolicy: null,
      },
    });
    return { module: "surface", checkpoint, expected: checkpoint.identity, replay: null };
  };
  const metres = plane("m"), millimetres = plane("mm");
  const workspace = core.createMixedWorkspaceDocument({
    entries: [metres, millimetres], activeDocumentIds: [metres.expected.id],
    results: [], artifacts: [], relations: [], constructions: [], committedSelection: null,
  });
  const showIntegrals = async (page: Page, entry: MixedWorkspaceEntry, revision = entry.expected.revision) => {
    await page.getByTestId("surfaces-left-tab-analysis").click();
    await page.getByTestId("surface-computation-surface-integrals").click();
    const identity = page.getByTestId("surface-analysis-contract-identity");
    await expect(identity).toHaveText(["parametric", "revision " + revision, entry.expected.id].join(" · "));
    return page.getByTestId("surface-integrals-compute").getByTestId("surface-convergence");
  };
  const area = (page: Page) => page.getByTestId("surface-convergence-area");
  const checkArea = async (page: Page, value: string, units: string) => {
    await expect(area(page).locator("td strong").last()).toHaveText(value);
    await expect(area(page).locator("th small")).toHaveText(units);
  };
  const objectTab = (page: Page) => page.getByTestId("surfaces-left-tab-object");
  const x = (page: Page) => page.getByTestId("project-surface-x");

  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    let page = ctx.page;
    await resizeSurfaceAppWindow(ctx, 1440, 900);
    await resetSurfaceAppState(page);
    await page.evaluate(serialized => localStorage.setItem("math3d.mixed-workspace.v1", serialized),
      core.serializeMixedWorkspaceDocument(workspace));
    await reopenMixedWorkspace(page);
    await openMixedDocumentRow(page, metres);

    let convergence = await showIntegrals(page, metres);
    await convergence.getByRole("button", { name: "Compare resolutions" }).click();
    await checkArea(page, "4.00000", "m²");

    await openMixedDocumentRow(page, millimetres);
    convergence = await showIntegrals(page, millimetres);
    await expect(area(page)).toHaveCount(0);
    await convergence.getByRole("button", { name: "Compare resolutions" }).click();
    await checkArea(page, "4.00000", "mm²");

    await openMixedDocumentRow(page, metres);
    await showIntegrals(page, metres);
    await checkArea(page, "4.00000", "m²");
    await objectTab(page).click();
    await x(page).fill("2*u");
    await page.getByTestId("surfaces-left-tab-analysis").click();
    await page.getByTestId("surface-computation-chart-diagnostics").click();
    await page.getByTestId("surface-chart-compute-button").click();
    await expect(page.getByTestId("surface-chart-result")).toBeVisible();
    convergence = await showIntegrals(page, metres, metres.expected.revision + 1);
    await expect(convergence.getByRole("status")).toContainText("previous source revision");
    await expect(area(page)).toHaveCount(0);
    await convergence.getByRole("button", { name: "Compare resolutions" }).click();
    await checkArea(page, "8.00000", "m²");

    await objectTab(page).click();
    await page.getByTestId("project-editor-undo").click();
    await expect(x(page)).toHaveValue("u");
    const undoRevision = metres.expected.revision + 2;
    convergence = await showIntegrals(page, metres, undoRevision);
    await expect(convergence.getByRole("status")).toContainText("previous source revision");
    await convergence.getByRole("button", { name: "Compare resolutions" }).click();
    await checkArea(page, "4.00000", "m²");
    await page.getByRole("button", { name: "Surface editor", exact: true }).first().click();
    const editor = page.getByTestId("surface-formula-editor-sheet");
    const advanced = editor.getByRole("button", { name: /^Advanced settings/ });
    if ((await advanced.getAttribute("aria-expanded")) !== "true") await advanced.click();
    const density = editor.getByRole("spinbutton", { name: "Mesh density", exact: true });
    const newDensity = await density.inputValue() === "24" ? "32" : "24";
    await density.fill(newDensity);
    await expect(density).toHaveValue(newDensity);
    await editor.getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.getByTestId("surface-analysis-contract-identity")).toContainText("revision " + undoRevision);
    await expect(convergence.getByRole("status")).toContainText("sampling setup");
    await expect(area(page)).toHaveCount(0);
    await convergence.getByRole("button", { name: "Compare resolutions" }).click();
    await checkArea(page, "4.00000", "m²");
    await saveMixedWorkspace(page);

    const profile = ctx.profileDir;
    await ctx.app.close();
    ctx = await launchSurfaceApp({}, profile);
    page = ctx.page;
    await reopenMixedWorkspace(page);
    await openMixedDocumentRow(page, metres, undoRevision);
    await expect(x(page)).toHaveValue("u");
    convergence = await showIntegrals(page, metres, undoRevision);
    await convergence.getByRole("button", { name: "Compare resolutions" }).click();
    await checkArea(page, "4.00000", "m²");
  } finally { await closeSurfaceApp(ctx); }
});

test("mixed workspace Surface restores the native helicoid editor and its redo history after restart", async () => {
  test.setTimeout(300_000);
  const core: typeof import("@math3d/core") = require(resolve("packages/core/src/index.ts"));
  const surface = core.createSurfaceDocument({
    stableKey: "kernel-parametric-helicoid", metadata: { title: "Native helicoid" },
    source: {
      representation: "parametric", definition: { familyId: "custom", expressions: { x: "v*cos(u)", y: "v*sin(u)", z: "u" } },
      domain: { kind: "parameter", u: { min: -2, max: 2, periodic: false }, v: { min: -1, max: 1, periodic: false } },
      parameters: {}, units: { length: "m" }, orientation: { sign: 1 }, branchPolicy: null,
    },
  });
  const workspace = core.createMixedWorkspaceDocument({
    entries: [{ module: "surface", checkpoint: surface, expected: surface.identity, replay: null }],
    activeDocumentIds: [surface.identity.id], results: [], artifacts: [], relations: [], constructions: [], committedSelection: null,
  });
  const project = core.createMath3DProject(workspace, { stableKey: "kernel-native-helicoid", title: "Native helicoid fixture" });
  const z = (page: Page) => page.getByTestId("project-surface-z");
  const readSavedSurface = async (page: Page) => {
    const saved: MixedWorkspaceDocument = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.mixed-workspace.v1")!));
    return saved.entries.find(entry => entry.expected.id === surface.identity.id)!;
  };

  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    let page = ctx.page;
    await resetSurfaceAppState(page);
    await page.getByTestId("projects-toggle").click();
    const projects = page.getByTestId("project-explorer-panel");
    await projects.getByTestId("project-import-file").setInputFiles({
      name: "helicoid.math3d.project.json", mimeType: "application/json",
      buffer: Buffer.from(core.serializeMath3DProject(project)),
    });
    await expect(projects.getByTestId("project-import-open")).toBeEnabled();
    await projects.getByTestId("project-import-open").click();
    await expect(page.getByTestId("app-shell")).toHaveAttribute("data-project-document-id", surface.identity.id);
    await projects.getByRole("button", { name: "Close project explorer" }).click();
    await expect(z(page)).toHaveValue("u");
    await z(page).fill("0.5*u");
    await page.getByTestId("project-editor-undo").click();
    await expect(z(page)).toHaveValue("u");
    await saveMixedWorkspace(page);
    const undone = await readSavedSurface(page);
    expect(undone.expected).toMatchObject({ id: surface.identity.id, revision: surface.identity.revision + 2,
      structuralHash: surface.identity.structuralHash });
    expect(undone.replay?.format).toBe("math3d.surface-replay.v1");
    const undoReplay = undone.replay!.payload as SurfaceReplayBundle;
    expect(undoReplay.transactions).toHaveLength(undoReplay.cursor + 1);
    expect(undoReplay.checkpoint.source.domain).toEqual(surface.source.domain);

    const profile = ctx.profileDir;
    await ctx.app.close();
    ctx = await launchSurfaceApp({}, profile);
    page = ctx.page;
    await reopenMixedWorkspace(page);
    await openMixedDocumentRow(page, undone);
    await expect(page.getByTestId("project-editor-history")).toContainText("Kernel workspace → Save mixed workspace");
    await expect(page.getByTestId("project-surface-x")).toHaveValue("v*cos(u)");
    await expect(page.getByTestId("project-surface-y")).toHaveValue("v*sin(u)");
    await expect(z(page)).toHaveValue("u");
    await saveMixedWorkspace(page);
    expect(await readSavedSurface(page)).toEqual(undone);

    await page.getByTestId("project-editor-redo").click();
    await expect(z(page)).toHaveValue("0.5*u");
    await saveMixedWorkspace(page);
    const redone = await readSavedSurface(page);
    expect(redone.expected).toMatchObject({ id: surface.identity.id, revision: undone.expected.revision + 1 });
    expect(redone.expected.structuralHash).not.toBe(undone.expected.structuralHash);
    const redoReplay = redone.replay!.payload as SurfaceReplayBundle;
    expect(redoReplay.cursor).toBe(redoReplay.transactions.length);
    const tailSource = redoReplay.transactions.at(-1)!.forward.command.payload as SurfaceDocumentSource;
    expect(tailSource.domain).toEqual(surface.source.domain);
    expect(tailSource.definition.expressions?.z).toBe("0.5*u");

    await ctx.app.close();
    ctx = await launchSurfaceApp({}, profile);
    page = ctx.page;
    await reopenMixedWorkspace(page);
    await openMixedDocumentRow(page, redone);
    await expect(z(page)).toHaveValue("0.5*u");
    await page.getByTestId("project-editor-undo").click();
    await expect(z(page)).toHaveValue("u");
    await page.evaluate(id => {
      const storageKey = "math3d.mixed-workspace.v1";
      const stored = JSON.parse(localStorage.getItem(storageKey)!);
      const entry = stored.entries.find((item: MixedWorkspaceEntry) => item.expected.id === id);
      const transaction = entry.replay.payload.transactions.at(-1);
      transaction.inverse.command.payload = transaction.forward.command.payload;
      localStorage.setItem(storageKey, JSON.stringify(stored));
    }, surface.identity.id);
    await page.getByTestId("kernel-workspace-toggle").click();
    await page.getByTestId("kernel-workspace-reopen").click();
    await expect(page.getByTestId("kernel-workspace-message")).toContainText("Reopen failed: Surface replay inverse does not restore");
    await page.getByTestId("kernel-workspace-toggle").click();
    await expect(z(page)).toHaveValue("u");
    await page.getByTestId("project-editor-redo").click();
    await expect(z(page)).toHaveValue("0.5*u");
  } finally { await closeSurfaceApp(ctx); }
});

test("mixed workspace Geometry restores a committed box and refuses altered replay", async () => {
  test.setTimeout(300_000);
  const core: typeof import("@math3d/core") = require(resolve("packages/core/src/index.ts"));
  const enterGeometry = async (app: LaunchedSurfaceApp) => {
    await resizeSurfaceAppWindow(app, 1680, 1050);
    const page = app.page;
    await page.getByTestId("workspace-nav-geometry").click();
    await expect(page.getByTestId("geometry-primary-navigation")).toBeVisible();
    const procedural = page.getByTestId("geometry-mode-procedural");
    if (await procedural.getAttribute("aria-pressed") !== "true")
      await clickGeometryControl(page, "geometry-mode-procedural");
    return page;
  };
  const measure = async (page: Page, expected: number) => {
    const volume = page.getByTestId("geometry-object-volume");
    if (!await volume.isVisible()) await clickGeometryControl(page, "geometry-professional-panel-object");
    await expect(volume).toContainText(`${expected}.0 scene-unit³`);
  };
  const readBox = async (page: Page) => {
    const workspace: MixedWorkspaceDocument = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.mixed-workspace.v1")!));
    const entry = workspace.entries.find(item => item.module === "geometry")!;
    expect(entry.replay?.format).toBe("math3d.geometry-replay.v1");
    const replay = entry.replay!.payload as GeometryReplayBundle;
    let state = replay.checkpoint;
    for (const transaction of replay.transactions.slice(0, replay.cursor)) {
      const step = core.projectCommandTransaction(state, transaction.commands, core.geometryCommandDefinitions, "replay");
      if (!step.ok) throw new Error("The saved Geometry transaction could not be projected.");
      state = step.state;
    }
    expect(state.document.identity).toEqual(entry.expected);
    expect(state.document.source.objects).toHaveLength(1);
    return { entry, box: state.document.source.objects[0]! };
  };

  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await resetSurfaceAppState(ctx.page);
    let page = await enterGeometry(ctx);
    await clickGeometryControl(page, "geometry-professional-action-new");
    await expect(page.getByTestId("geometry-empty-scene")).toBeVisible();
    await page.getByTestId("geometry-professional-expanded-new-object").click();
    await page.getByTestId("geometry-gallery-card-box").click();
    const placement = page.getByTestId("geometry-placement-toolbar");
    for (const [label, value] of [["width", "2"], ["height", "3"], ["depth", "4"]] as const)
      await placement.getByLabel(label, { exact: true }).fill(value);
    await placement.getByRole("button", { name: "Create at origin", exact: true }).click();
    await expect(placement).toHaveCount(0);
    await measure(page, 24);
    await saveMixedWorkspace(page);
    const initial = await readBox(page);
    expect(initial.box).toMatchObject({ type: "box", params: { width: 2, height: 3, depth: 4 } });
    expect(initial.box.transform).toEqual({
      position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 },
    });

    await page.getByTestId("geometry-primary-create").click();
    await page.getByTestId("geometry-gallery-card-sphere").dblclick();
    await expect(page.getByTestId("geometry-scene-stats")).toContainText("2 objects");
    const profile = ctx.profileDir;
    await ctx.app.close();
    ctx = await launchSurfaceApp({}, profile);
    page = await enterGeometry(ctx);
    await reopenMixedWorkspace(page);
    await openMixedDocumentRow(page, initial.entry);
    const editor = page.getByTestId("project-geometry-editor");
    await expect(editor).toContainText("Kernel workspace → Save mixed workspace");
    await expect(page.getByTestId("project-geometry-object")).toHaveValue(initial.box.id);
    await expect(page.getByTestId("geometry-scene-stats")).toContainText("1 object");
    await measure(page, 24);
    await saveMixedWorkspace(page);
    const unchanged = await readBox(page);
    expect(unchanged.entry.expected).toEqual(initial.entry.expected);
    expect(unchanged.box).toEqual(initial.box);

    await page.getByTestId("project-geometry-param-width").fill("5");
    await measure(page, 60);
    await saveMixedWorkspace(page);
    const widened = await readBox(page);
    expect(widened.entry.expected.id).toBe(initial.entry.expected.id);
    expect(widened.entry.expected.revision).toBeGreaterThan(initial.entry.expected.revision);
    expect(widened.box).toEqual({ ...initial.box, params: { ...initial.box.params, width: 5 } });

    await ctx.app.close();
    ctx = await launchSurfaceApp({}, profile);
    page = await enterGeometry(ctx);
    await reopenMixedWorkspace(page);
    await openMixedDocumentRow(page, widened.entry);
    await expect(page.getByTestId("project-geometry-param-width")).toHaveValue("5");
    await measure(page, 60);
    await page.evaluate(id => {
      const key = "math3d.mixed-workspace.v1";
      const workspace = JSON.parse(localStorage.getItem(key)!);
      const entry = workspace.entries.find((item: MixedWorkspaceEntry) => item.expected.id === id);
      entry.replay.payload.transactions.at(-1).stateHash = `sha256:${"0".repeat(64)}`;
      localStorage.setItem(key, JSON.stringify(workspace));
    }, widened.entry.expected.id);
    await page.getByTestId("kernel-workspace-toggle").click();
    await page.getByTestId("kernel-workspace-reopen").click();
    await expect(page.getByTestId("kernel-workspace-message")).toContainText("Reopen failed: Could not restore Geometry transaction");
    await page.getByTestId("kernel-workspace-toggle").click();
    await expect(page.getByTestId("project-geometry-object")).toHaveValue(initial.box.id);
    await expect(page.getByTestId("project-geometry-param-width")).toHaveValue("5");
    await measure(page, 60);
  } finally { await closeSurfaceApp(ctx); }
});

test("mixed workspace Complex restores a saved circle and recomputes preimages after restart", async () => {
  test.setTimeout(300_000);
  const core: typeof import("@math3d/core") = require(resolve("packages/core/src/index.ts"));
  const panel = (page: Page) => page.getByTestId("complex-map-controls");
  const lab = (page: Page) => panel(page).getByTestId("complex-map-workbench");
  const circle = (page: Page) => lab(page).getByRole("combobox", { name: "Open saved contour", exact: true });
  const result = (page: Page) => lab(page).getByTestId("complex-map-preimage-result");
  const ready = (page: Page) => expect(panel(page).getByTestId("complex-map-build-status"))
    .toHaveText("Surface matches controls", { timeout: 30000 });
  const count = async (page: Page, expected: number) => {
    await ready(page);
    await expect(circle(page)).toHaveValue("map-contour-1");
    const study = lab(page).getByRole("region", { name: "Preimages inside saved contour" });
    await study.getByLabel("Target Re(w)", { exact: true }).fill("0.25");
    await study.getByLabel("Target Im(w)", { exact: true }).fill("0");
    await study.getByRole("button", { name: "Count preimages", exact: true }).click();
    await expect(result(page)).toContainText(`Estimated preimages: ${expected}`);
    await expect(result(page)).toContainText("Enclosed pole multiplicity: 0");
  };
  const readComplex = async (page: Page) => {
    const workspace: MixedWorkspaceDocument = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.mixed-workspace.v1")!));
    const entry = workspace.entries.find(item => item.module === "complex")!;
    expect(entry.replay?.format).toBe("math3d.complex-replay.v1");
    const replay = core.replayComplexCommandLog(entry.replay!.payload as ComplexReplayBundle);
    if (!replay.ok) throw new Error(replay.errors.join(" "));
    expect(replay.value.document.identity).toEqual(entry.expected);
    return { entry, document: replay.value.document };
  };

  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp({ MATH3D_E2E: "1" });
    let page = ctx.page;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    await page.getByTestId("workspace-nav-complex_analysis").click();
    await page.getByRole("banner").getByRole("button", { name: "Complex map", exact: true }).click();
    await panel(page).getByRole("button", { name: "1/z", exact: true }).click();
    await ready(page);
    await panel(page).getByRole("checkbox", { name: "Live update", exact: true }).uncheck();
    await panel(page).getByLabel("Complex map function", { exact: true }).fill("z^2");
    await panel(page).getByRole("button", { name: "Build surface", exact: true }).click();
    await ready(page);
    await lab(page).getByRole("button", { name: "Contours", exact: true }).click();
    await lab(page).getByRole("button", { name: "Save contour", exact: true }).click();
    await count(page, 2);
    await saveMixedWorkspace(page);
    const square = await readComplex(page);
    expect(square.document.function.sourceText).toBe("z^2");
    expect(square.document.contours).toEqual([{
      contourId: "map-contour-1", kind: "circle", center: { re: 0, im: 0 }, radius: 1,
      points: [], innerRadius: null, closed: true, winding: 1,
    }]);

    const profile = ctx.profileDir;
    await ctx.app.close();
    ctx = await launchSurfaceApp({ MATH3D_E2E: "1" }, profile);
    page = ctx.page;
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    await reopenMixedWorkspace(page);
    await saveMixedWorkspace(page);
    expect((await readComplex(page)).document).toEqual(square.document);
    await openMixedDocumentRow(page, square.entry);
    await expect(page.getByTestId("project-scientific-editor")).toContainText("Kernel workspace → Save mixed workspace");
    await expect(page.getByTestId("project-complex-function")).toHaveValue("z^2");
    await expect(result(page)).toHaveCount(0);
    await count(page, 2);

    await panel(page).getByRole("checkbox", { name: "Live update", exact: true }).uncheck();
    await page.getByTestId("project-complex-function").fill("z^3");
    await panel(page).getByRole("button", { name: "Build surface", exact: true }).click();
    await count(page, 3);
    await saveMixedWorkspace(page);
    const cube = await readComplex(page);
    expect(cube.document.function.sourceText).toBe("z^3");
    expect(cube.entry.expected.id).toBe(square.entry.expected.id);
    expect(cube.entry.expected.revision).toBeGreaterThan(square.entry.expected.revision);
    expect(cube.document.contours).toEqual(square.document.contours);

    await ctx.app.close();
    ctx = await launchSurfaceApp({ MATH3D_E2E: "1" }, profile);
    page = ctx.page;
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    await reopenMixedWorkspace(page);
    await openMixedDocumentRow(page, cube.entry);
    await expect(page.getByTestId("project-complex-function")).toHaveValue("z^3");
    await expect(result(page)).toHaveCount(0);
    await count(page, 3);
    await page.evaluate(id => {
      const key = "math3d.mixed-workspace.v1";
      const workspace = JSON.parse(localStorage.getItem(key)!);
      const entry = workspace.entries.find((item: MixedWorkspaceEntry) => item.expected.id === id);
      entry.replay.payload.transactions.at(-1).stateHash = `sha256:${"0".repeat(64)}`;
      localStorage.setItem(key, JSON.stringify(workspace));
    }, cube.entry.expected.id);
    await page.getByTestId("kernel-workspace-toggle").click();
    await page.getByTestId("kernel-workspace-reopen").click();
    await expect(page.getByTestId("kernel-workspace-message")).toContainText(/Reopen failed: Complex replay transaction \d+ diverged/);
    await page.getByTestId("kernel-workspace-toggle").click();
    await expect(page.getByTestId("project-complex-function")).toHaveValue("z^3");
    await count(page, 3);
  } finally { await closeSurfaceApp(ctx); }
});

test("GK16/GK17 shared provenance and mixed workspace replay are visible in the app", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await resetSurfaceAppState(ctx.page);
    await ctx.page.getByTestId("workspace-nav-volume").click();
    await ctx.page.getByTestId("kernel-workspace-toggle").click();
    const panel = ctx.page.getByTestId("kernel-workspace-panel");
    await expect(panel.getByTestId("kernel-platform-capabilities")).toContainText("Platform: desktop");
    await expect(panel.getByTestId("kernel-active-evidence")).toContainText("volume · current");
    await panel.getByTestId("kernel-workspace-save").click();
    await expect(panel.getByTestId("kernel-workspace-message")).toContainText("Saved");
    const saved = await ctx.page.evaluate(() => JSON.parse(localStorage.getItem("math3d.mixed-workspace.v1") ?? "{}"));
    expect(saved.format).toBe("math3d.mixed-workspace");
    expect(saved.entries.map((entry: { module: string }) => entry.module)).toEqual(expect.arrayContaining(["geometry", "surface", "curve", "volume", "complex"]));
    expect(JSON.stringify(saved)).not.toContain('"scalars"');
    await ctx.page.reload();
    await expect(ctx.page.getByRole("heading", { name: /^math3d$/i, level: 1 })).toBeVisible();
    await ctx.page.getByTestId("kernel-workspace-toggle").click();
    await panel.getByTestId("kernel-workspace-reopen").click();
    await expect(panel.getByTestId("kernel-workspace-message")).toContainText("Reopened and replay-verified");
    await expect(panel.getByTestId("kernel-workspace-entry-volume")).toBeVisible();
    await ctx.page.getByTestId("workspace-nav-topology").click();
    await expect(panel.getByTestId("kernel-active-evidence")).toContainText("topology · current");
    await panel.getByTestId("kernel-workspace-save").click();
    const withTopology = await ctx.page.evaluate(() => JSON.parse(localStorage.getItem("math3d.mixed-workspace.v1") ?? "{}"));
    expect(withTopology.entries.some((entry: { module: string }) => entry.module === "topology")).toBe(true);
    await ctx.page.reload();
    await expect(ctx.page.getByRole("heading", { name: /^math3d$/i, level: 1 })).toBeVisible();
    await ctx.page.getByTestId("kernel-workspace-toggle").click();
    await panel.getByTestId("kernel-workspace-reopen").click();
    await expect(panel.getByTestId("kernel-workspace-message")).toContainText("Reopened and replay-verified");
    await expect(ctx.page.getByTestId("project-volume-editor")).toHaveCount(0);
    await panel.getByTestId("kernel-workspace-entry-volume").getByRole("button").click();
    await expect(ctx.page.getByTestId("project-volume-editor")).toBeVisible();
  } finally { if (ctx) await closeSurfaceApp(ctx); }
});

test("GK16 lineage navigates from an extracted result to its Volume source", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await resetSurfaceAppState(ctx.page);
    await ctx.page.getByTestId("workspace-nav-volume").click();
    await ctx.page.getByTestId("volume-detailed-controls").getByTestId("volume-apply-isosurface").click();
    await ctx.page.getByTestId("kernel-workspace-toggle").click();
    const panel = ctx.page.getByTestId("kernel-workspace-panel");
    await panel.getByTestId("kernel-workspace-save").click();
    await expect(panel.getByTestId("kernel-workspace-message")).toContainText("Saved");
    await expect(panel.getByTestId("kernel-workspace-lineage").first()).toContainText("volume.extract.isosurface");
    await panel.getByTestId("kernel-workspace-lineage").first().getByRole("button", { name: "Go to volume source" }).click();
    await expect(ctx.page.getByTestId("workspace-nav-volume")).toHaveAttribute("aria-pressed", "true");
    await ctx.page.reload();
    await expect(ctx.page.getByRole("heading", { name: /^math3d$/i, level: 1 })).toBeVisible();
    await ctx.page.getByTestId("kernel-workspace-toggle").click();
    await panel.getByTestId("kernel-workspace-reopen").click();
    await expect(panel.getByTestId("kernel-workspace-reopened")).toContainText(/[1-9]\d* missing artifacts/);
  } finally { if (ctx) await closeSurfaceApp(ctx); }
});

test("mixed workspace Volume reopen installs the saved editor, settings and undo cursor", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    const page = ctx.page;
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-volume").click();
    const controls = page.getByTestId("volume-detailed-controls");
    const panel = page.getByTestId("kernel-workspace-panel");
    const inspector = page.getByTestId("volume-inspector");
    const save = async () => {
      await page.getByTestId("kernel-workspace-toggle").click();
      await panel.getByTestId("kernel-workspace-save").click();
      await expect(panel.getByTestId("kernel-workspace-message")).toContainText("Saved");
      const entry = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.mixed-workspace.v1")!).entries
        .find((candidate: { module: string }) => candidate.module === "volume"));
      await page.getByTestId("kernel-workspace-toggle").click();
      return entry;
    };
    const reopen = async () => {
      await page.reload();
      await expect(page.getByRole("heading", { name: /^math3d$/i, level: 1 })).toBeVisible();
      await page.getByTestId("kernel-workspace-toggle").click();
      await panel.getByTestId("kernel-workspace-reopen").click();
      await expect(panel.getByTestId("kernel-workspace-message")).toContainText("Reopened and replay-verified");
      await expect(page.getByTestId("workspace-nav-volume")).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByTestId("project-volume-editor")).toBeVisible();
      await page.getByTestId("kernel-workspace-toggle").click();
    };

    await page.getByTestId("shared-inspector-tab-analysis").click();
    await inspector.getByTestId("volume-inspector-view").selectOption("analysis");
    await inspector.getByLabel("Volume analysis threshold").fill("0.125");
    await inspector.getByTestId("volume-inspector-view").selectOption("segmentation");
    await inspector.getByLabel("Volume segmentation threshold").fill("0.25");
    const initial = await save();
    await controls.getByLabel("Volume dim Ny").fill("61");
    await controls.getByTestId("volume-apply-sampling").click();
    const edited = await save();
    expect(edited.expected.id).toBe(initial.expected.id);
    expect(edited.expected.revision).toBeGreaterThan(initial.expected.revision);
    expect(edited.expected.structuralHash).not.toBe(initial.expected.structuralHash);
    expect(edited.replay.payload.cursor).toBeGreaterThan(initial.replay.payload.cursor);

    await reopen();
    const editor = page.getByTestId("project-volume-editor");
    await expect(editor).toContainText(`revision ${edited.expected.revision}`);
    await expect(editor).toContainText(/× 61 ×/);
    await expect(inspector.getByTestId("volume-kernel-document")).toContainText(edited.expected.id);
    await page.getByTestId("shared-inspector-tab-analysis").click();
    await inspector.getByTestId("volume-inspector-view").selectOption("analysis");
    await expect(inspector.getByLabel("Volume analysis threshold")).toHaveValue("0.125");
    await inspector.getByTestId("volume-inspector-view").selectOption("segmentation");
    await expect(inspector.getByLabel("Volume segmentation threshold")).toHaveValue("0.25");
    await expect(editor.getByTestId("project-volume-undo")).toBeEnabled();
    await expect(editor.getByTestId("project-volume-redo")).toBeDisabled();
    const reopened = await save();
    expect(reopened.expected).toEqual(edited.expected);
    expect(reopened.replay).toEqual(edited.replay);

    await editor.getByTestId("project-volume-undo").click();
    await expect(editor).not.toContainText(/× 61 ×/);
    await expect(editor.getByTestId("project-volume-redo")).toBeEnabled();
    const undone = await save();
    expect(undone.expected.structuralHash).toBe(initial.expected.structuralHash);
    expect(undone.expected.revision).toBeGreaterThan(edited.expected.revision);
    expect(undone.replay.payload.cursor).toBe(edited.replay.payload.cursor - 1);

    await reopen();
    await expect(editor).toContainText(`revision ${undone.expected.revision}`);
    await editor.getByTestId("project-volume-redo").click();
    await expect(editor).toContainText(/× 61 ×/);
    await expect(editor.getByTestId("project-volume-redo")).toBeDisabled();
    const redone = await save();
    expect(redone.expected.structuralHash).toBe(edited.expected.structuralHash);
    expect(redone.expected.revision).toBeGreaterThan(undone.expected.revision);

    // Keep the command valid as JSON while changing the generation it produces.
    await page.evaluate(() => {
      const key = "math3d.mixed-workspace.v1";
      const document = JSON.parse(localStorage.getItem(key)!);
      const volume = document.entries.find((entry: { module: string }) => entry.module === "volume");
      const sourceEdit = volume.replay.payload.transactions.find((entry: { forward: { command: { type: string } } }) =>
        entry.forward.command.type === "volume.source.replace");
      sourceEdit.forward.command.payload.spatial.origin[0] += 1;
      localStorage.setItem(key, JSON.stringify(document));
    });
    await page.getByTestId("kernel-workspace-toggle").click();
    await panel.getByTestId("kernel-workspace-reopen").click();
    await expect(panel.getByTestId("kernel-workspace-message")).toContainText("Replay diverged");
    await page.getByTestId("kernel-workspace-toggle").click();
    await expect(editor).toContainText(`revision ${redone.expected.revision}`);
    await expect(editor).toContainText(/× 61 ×/);
    await expect(editor.getByTestId("project-volume-undo")).toBeEnabled();
    await expect(editor.getByTestId("project-volume-redo")).toBeDisabled();
  } finally { if (ctx) await closeSurfaceApp(ctx); }
});

test("mixed workspace reopens a Project-backed dense Volume only with its pinned archive", async () => {
  test.setTimeout(180_000);
  const fixture = rotatedScalarVolumeResourceFixture();
  const documentId = fixture.document.identity.id;
  const projectId = fixture.project.identity.id;
  const spatial = fixture.document.source.spatial;
  const reflectedSpacing = { ...spatial, spacing: [-1, 2, 3] };
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    let page = ctx.page;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx, 1680, 1050);
    await page.getByTestId("projects-toggle").click();
    const projects = page.getByTestId("project-explorer-panel");
    if (await projects.getAttribute("data-project-placement")) await projects.getByTestId("project-gallery-layout-toggle").click();
    await projects.getByTestId("project-import-file").setInputFiles({
      name: "oriented-volume.resources.json", mimeType: "application/json", buffer: Buffer.from(fixture.raw),
    });
    await expect(projects.getByTestId("project-import-open")).toBeEnabled();
    await projects.getByTestId("project-import-open").click();
    await expect(page.getByTestId("project-volume-payload")).toContainText("float32");
    await projects.getByRole("button", { name: "Close project explorer" }).click();

    const editorFor = (page: Page) => page.getByTestId("project-volume-editor");
    let editor = editorFor(page);
    await editor.locator("summary").click();
    await editor.getByTestId("project-volume-spatial").fill(JSON.stringify(reflectedSpacing));
    await editor.getByTestId("project-volume-apply").click();
    await expect(editor).toContainText(`revision ${fixture.document.identity.revision + 1}`);
    await page.getByTestId("workspace-nav-graphs").click();
    await openGraphType(page, "Function");
    await graphEditor(page).getByLabel("Function name").fill("f");
    await graphEditor(page).getByLabel("Function expression").fill("x^2");
    await saveGraphEditor(page);
    await saveMixedWorkspace(page);
    const readSaved = (page: Page): Promise<MixedWorkspaceDocument> =>
      page.evaluate(() => JSON.parse(localStorage.getItem("math3d.mixed-workspace.v1")!));
    const saved = await readSaved(page);
    const volume = saved.entries.find(entry => entry.expected.id === documentId)!;
    const graph = saved.entries.find(entry => entry.module === "graph2d");
    if (!graph) throw new Error("The authored Graph is missing from the mixed workspace.");
    expect(volume.expected.revision).toBe(fixture.document.identity.revision + 1);

    const profile = ctx.profileDir;
    await ctx.app.close();
    ctx = await launchSurfaceApp({}, profile);
    page = ctx.page;
    await resizeSurfaceAppWindow(ctx, 1680, 1050);
    await reopenMixedWorkspace(page);
    // Select each row explicitly, including a return to the Volume after switching modules.
    await openMixedDocumentRow(page, graph);
    await openMixedDocumentRow(page, volume);
    editor = editorFor(page);
    await expect(editor).toContainText("4 × 3 × 2");
    await editor.locator("summary").click();
    const placement = editor.getByTestId("project-volume-spatial");
    expect(JSON.parse(await placement.inputValue())).toEqual(reflectedSpacing);
    await editor.getByTestId("project-volume-undo").click();
    expect(JSON.parse(await placement.inputValue())).toEqual(spatial);
    await expect(editor.getByTestId("project-volume-redo")).toBeEnabled();
    await editor.getByTestId("project-volume-redo").click();
    expect(JSON.parse(await placement.inputValue())).toEqual(reflectedSpacing);
    await expect(editor).toContainText(`revision ${volume.expected.revision + 2}`);
    await editor.locator("summary").click();

    await page.getByTestId("shared-inspector-tab-analysis").click();
    const inspector = page.getByTestId("volume-inspector");
    await inspector.getByLabel("Analysis view").selectOption("analysis");
    const analysis = inspector.getByTestId("volume-analysis-card");
    await analysis.getByTestId("volume-run-analysis").click();
    await expect(analysis.getByTestId("volume-analysis-status")).toHaveText("Volume analysis complete.");
    await expect(analysis).toContainText("2 voxels · 12 mm³");
    await expect(analysis).toContainText(/Boundary area\s*32 mm²/);
    const reportPath = test.info().outputPath("kernel-volume-analysis.json");
    await ctx.app.evaluate(({ session }, filename) => {
      session.defaultSession.once("will-download", (_event, item) => item.setSavePath(filename));
    }, reportPath);
    await analysis.getByRole("button", { name: "Export JSON", exact: true }).click();
    await expect.poll(() => {
      try { return JSON.parse(readFileSync(reportPath, "utf8")).analysis.region.centroid; } catch { return null; }
    }).toEqual([10, 19.5, 30]);
    await saveMixedWorkspace(page);
    const redone = (await readSaved(page)).entries.find(entry => entry.expected.id === documentId)!;
    expect(redone.expected.structuralHash).toBe(volume.expected.structuralHash);
    await reopenMixedWorkspace(page);
    await openMixedDocumentRow(page, redone);

    // Change a below-threshold voxel. The new archive passes its own checksum check.
    const altered = Buffer.alloc(fixture.values.length * 4);
    fixture.values.forEach((value, i) => altered.writeFloatLE(i === 2 ? 0.25 : value, i * 4));
    const checksum = `sha256:${createHash("sha256").update(altered).digest("hex")}`;
    const damageArchive = async (missing: boolean) => page.evaluate(({ projectId, missing, bytes, checksum }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("math3d.project-resources.v1", 1);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const transaction = db.transaction("projects", "readwrite");
          transaction.oncomplete = () => { db.close(); resolve(); };
          transaction.onabort = () => { db.close(); reject(transaction.error ?? new Error("Archive test setup failed.")); };
          const store = transaction.objectStore("projects");
          if (missing) { store.delete(projectId); return; }
          const read = store.get(projectId);
          read.onsuccess = () => {
            const record = read.result;
            if (record?.schemaVersion !== 2 || record.resources.length !== 1) { transaction.abort(); return; }
            record.resources[0].bytes = Uint8Array.from(bytes);
            record.resources[0].checksum = checksum;
            store.put(record);
          };
        };
      }), { projectId, missing, bytes: Array.from(altered), checksum });
    for (const [missing, message] of [[false, "checksum differs"], [true, "Missing or invalid Volume source resource"]] as const) {
      await damageArchive(missing);
      await reopenMixedWorkspace(page);
      await page.getByTestId("kernel-workspace-toggle").click();
      const row = page.getByTestId("kernel-workspace-entry-volume").filter({ hasText: documentId });
      await expect(row.getByRole("button")).toBeDisabled();
      await expect(row).toContainText(message);
      await page.getByTestId("kernel-workspace-toggle").click();
      await openMixedDocumentRow(page, graph);
    }
  } finally { if (ctx) await closeSurfaceApp(ctx); }
});
