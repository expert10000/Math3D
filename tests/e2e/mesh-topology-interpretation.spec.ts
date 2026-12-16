import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { PNG } from "pngjs";
import type { MeshComponentCrossingsReply, MeshComponentCrossingsRequest } from "../../renderer/src/mesh/meshComponentCrossingsWorkerClient";
import type { MeshTopologyComparisonReply, MeshTopologyComparisonRequest } from "../../renderer/src/mesh/meshTopologyComparison";
import { closeSurfaceApp, launchSurfaceApp, openLastSavedProject, resetSurfaceAppState, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";
import { freezeControls } from "./helpers/projectFreeze";

async function openBasicMeshOps(page: Page) {
  const tools = page.getByTestId("surface-inspector-tools");
  if ((await tools.getAttribute("open")) === null) await tools.locator(":scope > summary").click();
  await tools.getByRole("button", { name: "Object", exact: true }).click();
  return tools.getByTestId("surface-mesh-basic-ops");
}

test("full mesh copy protects the fast preview and supports edits on exact 52,000-face buffers", async () => {
  test.setTimeout(360_000);
  const env = { MATH3D_E2E: "1", MATH3D_GPU_MODE: "software", MATH3D_SKIP_AUTOSAVE_RECOVERY: "1" };
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp(env);
    const { page, profileDir } = app;
    await openTopologyDiagnostics(page, nonManifoldPly(13_000, "localized"), true);
    const indexed = page.getByTestId("mesh-topology-indexed-source");
    await expect(indexed).toContainText("Vertices 3000 · Faces 1000");
    const preview = await sourceSnapshot(page);
    const previewComponents = indexed.getByTestId("mesh-topology-components");
    await expect(previewComponents.getByRole("button", { name: "Inspect components" })).toBeDisabled();
    await expect(previewComponents).toContainText("Save and open the full mesh copy");
    await expect(previewComponents.getByRole("button", { name: "Reverse winding" })).toHaveCount(0);
    await page.getByTestId("mesh-workspace-left-tab-operations").click();
    const previewWeld = page.getByTestId("mesh-workspace-weld");
    const faceCounts = await page.evaluate(() => [1_000, 52_000].map(count => count.toLocaleString()));
    await expect(previewWeld.getByRole("button", { name: "Weld and replace active mesh" })).toBeDisabled();
    await expect(previewWeld).toContainText(`${faceCounts[0]}-face fast preview`);
    await expect(previewWeld).toContainText("Save full mesh copy in Mesh Diagnostics");
    await expect(previewWeld).toContainText(`${faceCounts[1]}-face copy from Projects`);
    const previewOps = await openBasicMeshOps(page);
    await expect(previewOps).toBeVisible();
    for (const name of ["Triangulate", "Recompute normals", "Subdivide", "Center", "Normalize scale"]) {
      await expect(previewOps.getByRole("button", { name, exact: true })).toBeDisabled();
    }
    await page.getByTestId("mesh-topology-request-full-comparison").click();
    await expect(page.getByTestId("mesh-topology-full-indexed-source")).toContainText("Vertices 52004 · Faces 52000", { timeout: 45_000 });
    expect(await sourceSnapshot(page)).toEqual(preview);

    const saveCopy = page.getByTestId("mesh-topology-save-full-copy");
    const saveStatus = page.getByTestId("mesh-topology-full-copy-status");
    await saveCopy.click();
    await expect(saveStatus).toContainText(/Saved .*\(full source\).* Mesh Project/);
    expect(await sourceSnapshot(page)).toEqual(preview);
    await saveCopy.click();
    await expect(saveStatus).toContainText("Full mesh copy is already saved");
    expect(await sourceSnapshot(page)).toEqual(preview);

    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.project.v1")!));
    const meshEntries = saved.workspace.entries.filter((entry: any) => entry.module === "mesh");
    expect(meshEntries).toHaveLength(2);
    const previewEntry = meshEntries.find((entry: any) => entry.expected.id === preview.id);
    expect(previewEntry?.checkpoint.source.resource.checksum).toBe(preview.checksum);
    const full = meshEntries.find((entry: any) => entry.expected.id !== preview.id);
    const reference = full.checkpoint.source.resource;
    expect(reference).toMatchObject({ vertexCount: 52_004, indexCount: 156_000 });
    expect(reference.checksum).not.toBe(preview.checksum);
    expect(full.checkpoint.metadata.label).toMatch(/\(full source\)$/);

    const controls = freezeControls(page);
    await controls.open(full.expected.id);
    await expect(page.getByTestId("app-shell")).toHaveAttribute("data-project-document-id", full.expected.id);
    const beforeTransfer = await sourceSnapshot(page);
    expect(beforeTransfer.checksum).toBe(reference.checksum);
    expect(beforeTransfer.positions.length).toBe(52_004 * 3);
    expect(beforeTransfer.indices.length).toBe(52_000 * 3);

    const archivePath = test.info().outputPath("full-mesh-copy.resources.json");
    await app.app.evaluate(({ session }, target) => {
      session.defaultSession.once("will-download", (_event, item) => item.setSavePath(target));
    }, archivePath);
    await controls.show();
    await controls.panel.getByRole("button", { name: "Import / export" }).click();
    await controls.panel.getByTestId("project-export-resources").click();
    await expect.poll(async () => {
      try { return JSON.parse(await readFile(archivePath, "utf8")).format; } catch { return null; }
    }).toBe("math3d.project-package");
    const raw = await readFile(archivePath, "utf8");
    const archive = JSON.parse(raw);
    const sidecar = archive.resources.find((resource: any) => resource.id === reference.id);
    expect(sidecar?.checksum).toBe(reference.checksum);
    expect(`sha256:${createHash("sha256").update(Buffer.from(sidecar.data, "base64")).digest("hex")}`).toBe(reference.checksum);

    await closeSurfaceApp(app);
    app = null;
    app = await launchSurfaceApp(env);
    expect(app.profileDir).not.toBe(profileDir);
    const fresh = app.page;
    await fresh.setViewportSize({ width: 1920, height: 1080 });
    await resetSurfaceAppState(fresh);
    const opened = freezeControls(fresh);
    await opened.show();
    const archiveInput = opened.panel.getByTestId("project-import-file");
    const openArchive = opened.panel.getByTestId("project-import-open");
    const missing = { ...archive, resources: archive.resources.filter((item: any) => item.id !== reference.id) };
    await archiveInput.setInputFiles({ name: "missing.resources.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(missing)) });
    await expect(openArchive).toBeDisabled();
    await expect(opened.panel.getByTestId("project-import-preview")).toContainText("Required source sidecars are missing or unverified");
    await opened.panel.getByTestId("project-import-cancel").click();

    const changed = { ...archive, resources: archive.resources.map((item: any) => item.id !== reference.id ? item :
      { ...item, data: `${item.data[0] === "A" ? "B" : "A"}${item.data.slice(1)}` }) };
    await archiveInput.setInputFiles({ name: "changed.resources.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(changed)) });
    await expect(opened.panel.getByTestId("project-message")).toContainText(/checksum|hash|resource|package/i);
    await expect(openArchive).toHaveCount(0);

    await opened.importOpen(raw);
    await opened.open(full.expected.id);
    await expect(fresh.getByTestId("app-shell")).toHaveAttribute("data-project-document-id", full.expected.id);
    expect(await sourceSnapshot(fresh)).toEqual(beforeTransfer);
    await fresh.getByTestId("shared-inspector-tab-diagnostics").click();
    await fresh.getByTestId("mesh-topology-request-comparison").click();
    const fullIndexed = fresh.getByTestId("mesh-topology-indexed-source");
    await expect(fullIndexed).toContainText("Vertices 52004 · Faces 52000", { timeout: 45_000 });
    await expect(fullIndexed).toContainText("Non-manifold edges 1 ·");
    const fullComponents = fullIndexed.getByTestId("mesh-topology-components");
    await fullComponents.getByRole("button", { name: "Inspect components" }).click();
    const componentCount = await fresh.evaluate(() => (13_001).toLocaleString());
    await expect(fullComponents).toContainText(`${componentCount} edge-connected face components`);
    const activeDefects = fullIndexed.getByTestId("mesh-topology-active-defects");
    await expect(activeDefects).toContainText("Showing 1 of 1 indexed source edges.");
    await activeDefects.locator("summary").click();
    await highlightLocalizedNonManifoldEdge(fresh, activeDefects);
    expect(await sourceSnapshot(fresh)).toEqual(beforeTransfer);

    await fresh.getByTestId("mesh-panel-tools").click();
    const fullWeld = fresh.getByTestId("mesh-workspace-weld");
    const weldButton = fullWeld.getByRole("button", { name: "Weld and replace active mesh" });
    await expect(weldButton).toBeEnabled();
    await weldButton.click();
    const undoWeld = fullWeld.getByTestId("mesh-undo-weld");
    await expect(undoWeld).toBeEnabled();
    await expect.poll(() => inspectionSnapshot(fresh)).toBeNull();
    await fresh.getByTestId("shared-inspector-tab-diagnostics").click();
    await expect(fullIndexed).toBeVisible();
    await expect(activeDefects).toHaveCount(0);
    const welded = await sourceSnapshot(fresh);
    expect(welded.id).toBe(beforeTransfer.id);
    expect(welded.revision).toBeGreaterThan(beforeTransfer.revision);
    expect(welded.history.undoDepth).toBe(beforeTransfer.history.undoDepth + 1);
    expect(welded.indices).toHaveLength(52_000 * 3);

    const savedWeld = await opened.save();
    const weldedEntry = savedWeld.workspace.entries.find((entry: any) => entry.expected.id === full.expected.id);
    const weldCommand = weldedEntry?.replay?.payload?.transactions?.flatMap((transaction: any) => transaction.commands)
      .find((command: any) => command.command.type === "mesh.resource.commit" && command.command.payload.parameters.traceOperation === "mesh-op:weld");
    expect(weldCommand?.command.payload.parameters.source).toMatchObject({
      documentId: beforeTransfer.id, revision: beforeTransfer.revision, resourceChecksum: reference.checksum,
    });
    await opened.hide();
    await undoWeld.click();
    await expect(undoWeld).toBeDisabled();
    const undone = await sourceSnapshot(fresh);
    expect(undone).toMatchObject({
      id: beforeTransfer.id, checksum: reference.checksum,
      positions: beforeTransfer.positions, indices: beforeTransfer.indices, selection: beforeTransfer.selection,
    });
    expect(undone.revision).toBeGreaterThan(welded.revision);
    expect(undone.history.redoDepth).toBe(1);
    await expect.poll(() => inspectionSnapshot(fresh)).toBeNull();
    await fresh.getByTestId("shared-inspector-tab-diagnostics").click();
    await expect(fullIndexed).toBeVisible();
    await expect(activeDefects).toHaveCount(0);

    const fullOps = await openBasicMeshOps(fresh);
    const center = fullOps.getByRole("button", { name: "Center", exact: true });
    await expect(center).toBeEnabled();
    await center.click();
    const centered = await sourceSnapshot(fresh);
    expect(centered.id).toBe(undone.id);
    expect(centered.revision).toBeGreaterThan(undone.revision);
    expect(centered.checksum).not.toBe(reference.checksum);
    expect(centered.positions).toHaveLength(52_004 * 3);
    expect(centered.indices).toEqual(beforeTransfer.indices);
    let minX = Infinity;
    let maxX = -Infinity;
    for (let index = 0; index < centered.positions.length; index += 3) {
      minX = Math.min(minX, centered.positions[index]);
      maxX = Math.max(maxX, centered.positions[index]);
    }
    expect(minX + maxX).toBeCloseTo(0);
  } finally {
    await closeSurfaceApp(app);
  }
});

test("remove one inspected face from the 52,000-face source and undo exactly", async () => {
  test.setTimeout(360_000);
  const app = await launchSurfaceApp({ MATH3D_E2E: "1", MATH3D_GPU_MODE: "software", MATH3D_SKIP_AUTOSAVE_RECOVERY: "1" });
  try {
    const { page } = app;
    await openTopologyDiagnostics(page, nonManifoldPly(13_000, "localized"), true);
    const indexed = page.getByTestId("mesh-topology-indexed-source");
    await expect(indexed).toContainText("Vertices 3000 · Faces 1000");
    const preview = await sourceSnapshot(page);
    await page.getByTestId("mesh-topology-request-full-comparison").click();
    const fullDefects = page.getByTestId("mesh-topology-full-defects");
    await fullDefects.locator("summary").click({ timeout: 45_000 });
    await highlightLocalizedNonManifoldEdge(page, fullDefects);
    const remove = page.getByRole("button", { name: "Remove selected face" });
    await expect(remove).toHaveCount(0);
    await page.getByTestId("mesh-topology-save-full-copy").click();
    await expect(page.getByTestId("mesh-topology-full-copy-status")).toContainText("Saved");
    const fullId = await page.evaluate(previewId => {
      const saved = JSON.parse(localStorage.getItem("math3d.project.v1")!);
      return saved.workspace.entries.find((entry: { module: string; expected: { id: string } }) =>
        entry.module === "mesh" && entry.expected.id !== previewId)?.expected.id as string;
    }, preview.id);

    const projects = freezeControls(page);
    const compare = page.getByTestId("mesh-topology-request-comparison");
    const defects = indexed.getByTestId("mesh-topology-active-defects");
    const openSource = async (id: string) => {
      await projects.open(id);
      await expect(page.getByTestId("app-shell")).toHaveAttribute("data-project-document-id", id);
      await page.getByTestId("shared-inspector-tab-diagnostics").click();
    };
    const selectFace = async () => {
      await compare.click();
      await expect(indexed).toContainText("Faces 52000", { timeout: 45_000 });
      await expect(indexed).toContainText(/Boundary edges 9 .* Non-manifold edges 1/);
      await defects.locator("summary").click();
      await defects.getByRole("button", { name: /v51996–v51997/ }).click();
      const choices = defects.getByRole("group", { name: "Incident faces" });
      await expect(choices.getByRole("button")).toHaveText(["f51996", "f51997", "f51998", "Remove selected face"]);
      await expect(remove).toBeDisabled();
      const face = choices.getByRole("button", { name: "f51998", exact: true });
      await face.click();
      await expect(face).toHaveAttribute("aria-pressed", "true");
      await expect(choices).toContainText("Edge incidence after removal: 3 → 2 faces.");
      await expect.poll(() => inspectionSnapshot(page)).toMatchObject({
        patchPositions: [156, 432, 0, 157, 432, 0, 156, 432, 1],
        cameraTarget: { x: expect.closeTo(156.5, 6), y: expect.closeTo(432, 6), z: expect.closeTo(0, 6) },
      });
    };

    await openSource(fullId);
    const original = await sourceSnapshot(page);
    expect(original.indices).toHaveLength(52_000 * 3);
    await selectFace();
    expect(await sourceSnapshot(page)).toEqual(original);

    await openSource(preview.id);
    await expect(remove).toHaveCount(0);
    await expect.poll(() => inspectionSnapshot(page)).toBeNull();
    expect((await sourceSnapshot(page)).checksum).toBe(preview.checksum);
    await openSource(fullId);
    await expect(remove).toHaveCount(0);
    expect(await sourceSnapshot(page)).toEqual(original);
    await selectFace();
    await expect.poll(async () => {
      const pixels = await inspectionPixels(page);
      return pixels.edge > 20 && pixels.patch > 100;
    }).toBe(true);

    await remove.click();
    const undo = page.getByRole("button", { name: "Undo face removal" });
    await expect(undo).toBeEnabled();
    await expect(defects).toHaveCount(0);
    await expect.poll(() => inspectionSnapshot(page)).toBeNull();
    const repaired = await sourceSnapshot(page);
    expect(repaired.id).toBe(original.id);
    expect(repaired.revision).toBe(original.revision + 1);
    expect(repaired.history.undoDepth).toBe(original.history.undoDepth + 1);
    expect(repaired.checksum).not.toBe(original.checksum);
    expect(repaired.selection).toEqual(original.selection);
    expect(repaired.positions).toEqual(original.positions);
    const offset = 51_998 * 3;
    expect(original.indices.slice(offset, offset + 3)).toEqual([51_996, 51_997, 52_000]);
    expect(repaired.indices).toEqual([...original.indices.slice(0, offset), ...original.indices.slice(offset + 3)]);
    await compare.click();
    await expect(indexed).toContainText("Faces 51999", { timeout: 45_000 });
    await expect(indexed).toContainText(/Boundary edges 7 .* Non-manifold edges 0/);

    await undo.click();
    await expect(undo).toHaveCount(0);
    const restored = await sourceSnapshot(page);
    expect(restored).toMatchObject({
      id: original.id, checksum: original.checksum, positions: original.positions, indices: original.indices,
      selection: original.selection, history: { undoDepth: original.history.undoDepth, redoDepth: 1 },
    });
    expect(restored.revision).toBeGreaterThan(repaired.revision);
    await expect.poll(() => inspectionSnapshot(page)).toBeNull();
  } finally {
    await closeSurfaceApp(app);
  }
});

test("preview and cap the open cube in Mesh Diagnostics and undo exactly", async () => {
  test.setTimeout(240_000);
  const app = await launchSurfaceApp({ MATH3D_E2E: "1", MATH3D_GPU_MODE: "software", MATH3D_SKIP_AUTOSAVE_RECOVERY: "1" });
  try {
    const { page } = app;
    const cube = (height: number, copies = 1) => {
      const points = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, height], [0, 1, 1]];
      const faces = [[0, 2, 1], [0, 3, 2], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
      const vertices = Array.from({ length: copies }, (_, i) => points.map(([x, y, z]) => `${x + 2 * i} ${y} ${z}`)).flat();
      const triangles = Array.from({ length: copies }, (_, i) =>
        faces.map(indices => `3 ${indices.map(index => index + i * points.length).join(" ")}`)).flat();
      return {
        name: `open-cube-${height}-${copies}.ply`, mimeType: "application/octet-stream",
        buffer: Buffer.from([
          "ply", "format ascii 1.0", `element vertex ${vertices.length}`, "property float x", "property float y", "property float z",
          `element face ${triangles.length}`, "property list uchar int vertex_indices", "end_header", ...vertices, ...triangles, "",
        ].join("\n")),
      };
    };
    await openTopologyDiagnostics(page, cube(1));
    const indexed = page.getByTestId("mesh-topology-indexed-source");
    const section = page.getByTestId("mesh-topology-boundary-cap");
    const choose = section.getByRole("button", { name: "Preview loop 1 · 4 edges", exact: true });
    const apply = section.getByRole("button", { name: "Apply cap" });
    const undo = page.getByRole("button", { name: "Undo boundary cap" });
    const capSnapshot = () => page.evaluate(() => (window as Window & { __MATH3D_E2E_MESH_BOUNDARY_CAP__?: () => {
      indices: number[];
      patchPositions: number[];
      lines: number;
      cameraTarget: { x: number; y: number; z: number };
    } | null }).__MATH3D_E2E_MESH_BOUNDARY_CAP__?.() ?? null);

    await expect(indexed).toContainText("Vertices 8 · Faces 10");
    await expect(indexed).toContainText("Boundary edges 4 · Boundary loops 1");
    await expect(indexed).toContainText("Euler characteristic 1");
    const before = await sourceSnapshot(page);
    await section.locator("summary").click();
    await choose.click();
    await expect(section.getByRole("status")).toHaveText("Previewing loop 1 with 2 cap triangles.");
    await expect.poll(() => capSnapshot()).toMatchObject({
      lines: 1, cameraTarget: { x: expect.closeTo(0.5, 6), y: expect.closeTo(0.5, 6), z: expect.closeTo(1, 6) },
    });
    const cap = (await capSnapshot())!;
    expect(cap.indices).toHaveLength(6);
    expect(new Set(cap.indices)).toEqual(new Set([4, 5, 6, 7]));
    expect(cap.patchPositions).toHaveLength(18);
    const canvas = page.getByTestId("surface-viewer-canvas-host").locator("canvas");
    await expect.poll(async () => {
      const { data } = PNG.sync.read(await canvas.screenshot());
      let cyan = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 1] > data[i] + 30 && data[i + 2] > data[i] + 55 && data[i + 2] > 140) cyan++;
      }
      return cyan;
    }).toBeGreaterThan(100);
    expect(await sourceSnapshot(page)).toEqual(before);

    await apply.click();
    await expect(indexed).toContainText("Vertices 8 · Faces 12");
    await expect(indexed).toContainText("Boundary edges 0 · Boundary loops 0");
    await expect(indexed).toContainText("Watertight yes");
    await expect(indexed).toContainText("Euler characteristic 2");
    await expect.poll(() => capSnapshot()).toBeNull();
    const capped = await sourceSnapshot(page);
    expect(capped).toMatchObject({
      id: before.id, revision: before.revision + 1, positions: before.positions,
      indices: [...before.indices, ...cap.indices], history: { undoDepth: before.history.undoDepth + 1 },
    });
    expect(capped.checksum).not.toBe(before.checksum);
    await undo.click();
    await expect(indexed).toContainText("Euler characteristic 1");
    const undone = await sourceSnapshot(page);
    expect(undone).toMatchObject({
      id: before.id, checksum: before.checksum, positions: before.positions, indices: before.indices,
      selection: before.selection, history: { undoDepth: before.history.undoDepth, redoDepth: 1 },
    });
    expect(undone.revision).toBeGreaterThan(capped.revision);

    await section.locator("summary").click();
    await choose.click();
    await expect(apply).toBeEnabled();
    const fileInput = page.getByTestId("mesh-workspace-open-mesh-file").locator('input[type="file"]');
    await fileInput.setInputFiles(cube(1.5));
    await expect.poll(async () => (await sourceSnapshot(page)).id).not.toBe(before.id);
    await expect(apply).toHaveCount(0);
    await expect.poll(() => capSnapshot()).toBeNull();
    if (await section.getAttribute("open") === null) await section.locator("summary").click();
    const warped = await sourceSnapshot(page);
    await choose.click();
    await expect(page.getByTestId("mesh-topology-interpretations").getByRole("alert")).toHaveText("The boundary loop is not planar.");
    await expect(apply).toHaveCount(0);
    expect(await sourceSnapshot(page)).toEqual(warped);

    await fileInput.setInputFiles(cube(1, 33));
    await expect(indexed).toContainText("Boundary edges 132 · Boundary loops 33");
    if (await section.getAttribute("open") === null) await section.locator("summary").click();
    const choices = section.getByRole("button", { name: /^Preview loop/ });
    await expect(choices).toHaveCount(32);
    await section.getByRole("button", { name: "Next loops" }).click();
    await expect(choices).toHaveText(["Preview loop 33 · 4 edges"]);
    await choices.click();
    await apply.click();
    await expect(indexed).toContainText("Boundary edges 128 · Boundary loops 32");
  } finally {
    await closeSurfaceApp(app);
  }
});

test("Mesh blocks piercing and coplanar caps and requires a complete check for the current loop", async () => {
  test.setTimeout(300_000);
  const app = await launchSurfaceApp({ MATH3D_E2E: "1", MATH3D_GPU_MODE: "software", MATH3D_SKIP_AUTOSAVE_RECOVERY: "1" });
  try {
    const { page } = app;
    const points = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
    const faces = [[0, 2, 1], [0, 3, 2], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
    const cubeFixture = (label: string, extraPoints: number[][], extraFaces: number[][]) => ({
      name: `cap-crossing-${label}.obj`, mimeType: "text/plain",
      buffer: Buffer.from([
        ...[...points, ...extraPoints].map(point => `v ${point.join(" ")}`),
        ...faces.map(face => `f ${face.map(vertex => vertex + 1).join(" ")}`),
        ...extraFaces.map(face => `f ${face.map(vertex => vertex + points.length + 1).join(" ")}`), "",
      ].join("\n")),
    });
    const tetrahedron = (offset: number) => cubeFixture(String(offset), [
      [0.125, 0.375, 0.75 + offset], [0.25, 0.375, 0.75 + offset], [0.125, 0.5, 0.75 + offset],
      [0.15625, 0.40625, 1.25 + offset],
    ], [[0, 2, 1], [0, 1, 3], [1, 2, 3], [2, 0, 3]]);
    const indexed = page.getByTestId("mesh-topology-indexed-source");
    const section = page.getByTestId("mesh-topology-boundary-cap");
    const first = section.getByRole("button", { name: "Preview loop 1 · 4 edges", exact: true });
    const second = section.getByRole("button", { name: "Preview loop 2 · 4 edges", exact: true });
    const apply = section.getByRole("button", { name: "Apply cap" });
    const feedback = section.getByTestId("mesh-boundary-cap-crossing-check");
    const open = async (data: ReturnType<typeof cubeFixture>, faceCount: number) => {
      await openTopologyDiagnostics(page, data);
      await expect(indexed).toContainText(`Faces ${faceCount} ·`);
      if (await section.getAttribute("open") === null) await section.locator("summary").click();
    };

    await open(cubeFixture("diagonal-piercing", [[.5, .5, .5], [0, 0, 1.5], [1, 1, 1.5]], [[0, 1, 2]]), 11);
    const diagonalPiercing = await sourceSnapshot(page, true);
    await first.click();
    await expect(feedback).toHaveText("1 proper crossing with the source mesh. First blocking source face f10.");
    await expect(apply).toBeDisabled();
    expect(await sourceSnapshot(page, true)).toEqual(diagonalPiercing);

    await open(cubeFixture("diagonal-contact", [[.25, .25, 1], [.75, .75, 1], [.5, .5, 1.5]], [[0, 1, 2]]), 11);
    const diagonalContact = await sourceSnapshot(page, true);
    await first.click();
    await expect(feedback).toHaveText("No proper crossings or coplanar overlaps (22 of 22 face pairs checked).");
    await expect(apply).toBeEnabled();
    expect(await sourceSnapshot(page, true)).toEqual(diagonalContact);

    await open(tetrahedron(0), 14);
    const piercing = await sourceSnapshot(page, true);
    await first.click();
    await expect(feedback).toHaveText("3 proper crossings with the source mesh. First blocking source face f11.");
    await expect(apply).toBeDisabled();
    expect(await sourceSnapshot(page, true)).toEqual(piercing);

    await open(tetrahedron(0.25), 14);
    await expect.poll(async () => (await sourceSnapshot(page)).id).not.toBe(piercing.id);
    const resting = await sourceSnapshot(page, true);
    await first.click();
    await expect(feedback).toHaveText("1 coplanar overlap with the source mesh. First overlapping source face f10.");
    await expect(apply).toBeDisabled();
    expect(await sourceSnapshot(page, true)).toEqual(resting);

    await open(tetrahedron(0.75), 14);
    await expect.poll(async () => (await sourceSnapshot(page)).id).not.toBe(resting.id);
    const clear = await sourceSnapshot(page, true);
    await first.click();
    await expect(feedback).toHaveText("No proper crossings or coplanar overlaps (28 of 28 face pairs checked).");
    await apply.click();
    await expect(indexed).toContainText("Vertices 12 · Faces 16");
    await expect(indexed).toContainText("Boundary edges 0 · Boundary loops 0");
    expect((await sourceSnapshot(page)).history.undoDepth).toBe(clear.history.undoDepth + 1);
    await page.getByRole("button", { name: "Undo boundary cap" }).click();
    expect(await sourceSnapshot(page, true)).toMatchObject({
      checksum: clear.checksum, positions: clear.positions, indices: clear.indices,
      normals: clear.normals, uvs: clear.uvs, history: { undoDepth: clear.history.undoDepth },
    });

    await open(cubeFixture("two-loops", points.map(([x, y, z]) => [x + 2, y, z]), faces), 20);
    const twoLoops = await sourceSnapshot(page);
    type CapJob = { terminated: boolean; reply: (complete: boolean) => void };
    type CapTestWindow = Window & { capJobs?: CapJob[] };
    // Hold replies to verify that switching loops cancels the old request and cannot unlock Apply.
    await page.evaluate(() => {
      const jobs: CapJob[] = [];
      (window as CapTestWindow).capJobs = jobs;
      const RealWorker = window.Worker;
      window.Worker = class extends RealWorker {
        constructor(url: string | URL, options?: WorkerOptions) {
          super(url, options);
          if (!String(url).includes("meshComponentCrossingsWorker")) return;
          const terminate = this.terminate.bind(this);
          this.postMessage = (data: MeshComponentCrossingsRequest) => {
            const callback = this.onmessage;
            const totalPairs = data.first.length * data.second.length;
            const job: CapJob = { terminated: false, reply: complete => {
              const reply: MeshComponentCrossingsReply = { ok: true, result: {
                count: 0, examples: [], complete, checkedPairs: complete ? totalPairs : 1, totalPairs,
                coplanarOverlap: { count: 0, firstSourceFace: null },
              } };
              callback?.call(this, new MessageEvent("message", { data: reply }));
            } };
            this.terminate = () => { job.terminated = true; terminate(); };
            jobs.push(job);
          };
        }
      };
    });
    await first.click();
    await expect(feedback).toHaveText("Checking cap triangles against the indexed source…");
    await expect(apply).toBeDisabled();
    await expect.poll(() => page.evaluate(() => (window as CapTestWindow).capJobs?.length)).toBe(1);
    await second.click();
    await expect.poll(() => page.evaluate(() => (window as CapTestWindow).capJobs?.map(job => job.terminated))).toEqual([true, false]);
    await page.evaluate(() => (window as CapTestWindow).capJobs![0].reply(true));
    await expect(feedback).toHaveText("Checking cap triangles against the indexed source…");
    await expect(apply).toBeDisabled();
    await page.evaluate(() => (window as CapTestWindow).capJobs![1].reply(false));
    await expect(feedback).toHaveText("Cap crossing check incomplete (1 of 40 face pairs checked).");
    await expect(apply).toBeDisabled();
    expect(await sourceSnapshot(page)).toEqual(twoLoops);
  } finally {
    await closeSurfaceApp(app);
  }
});

test("Mesh checks proper self-crossings within one indexed shell", async () => {
  test.setTimeout(300_000);
  const app = await launchSurfaceApp({ MATH3D_E2E: "1", MATH3D_GPU_MODE: "software", MATH3D_SKIP_AUTOSAVE_RECOVERY: "1" });
  try {
    const { page } = app;
    const components = page.getByTestId("mesh-topology-indexed-source").getByTestId("mesh-topology-components");
    const crossings = components.getByTestId("mesh-component-crossings");
    const select = components.getByRole("button", { name: "Component 1 · 6 faces", exact: true });
    const run = crossings.getByRole("button", { name: "Check self-crossings" });
    const crossingView = () => page.evaluate(() => (window as Window & {
      __MATH3D_E2E_MESH_CROSSING__?: () => unknown;
    }).__MATH3D_E2E_MESH_CROSSING__?.() ?? null);
    const open = async (folded: boolean) => {
      await openTopologyDiagnostics(page, {
        name: `${folded ? "folded" : "corrected"}-bipyramid.obj`, mimeType: "text/plain",
        buffer: Buffer.from(["v 0 0 0", "v 2 0 0", "v 0 2 0", "v 0.25 0.25 2",
          folded ? "v 1.5 0.25 1" : "v 0.5 0.5 -1",
          "f 1 2 4", "f 2 3 4", "f 3 1 4", "f 2 1 5", "f 3 2 5", "f 1 3 5", ""].join("\n")),
      });
      await expect(page.getByTestId("mesh-topology-indexed-source")).toContainText("Vertices 5 · Faces 6");
      await components.getByRole("button", { name: "Inspect components" }).click();
      await expect(components).toContainText("1 edge-connected face component");
      await expect(run).toBeDisabled();
      await select.click();
    };

    await open(true);
    const before = await sourceSnapshot(page, true);
    await run.click();
    const status = crossings.getByRole("status");
    await expect(status).toHaveText("2 proper crossings · Coverage complete · 15 of 15 face pairs resolved");
    for (const [secondFace, x, y] of [[3, 1.6, .1], [5, .6, 1.1]]) {
      const row = crossings.getByRole("button", { name: `f1 × f${secondFace}` });
      await row.click();
      await expect(row).toHaveAttribute("aria-pressed", "true");
      await expect.poll(crossingView).toMatchObject({
        firstFace: 1, secondFace, cameraTarget: { x: expect.closeTo(x, 6), y: expect.closeTo(y, 6), z: expect.closeTo(.4, 6) },
      });
    }
    expect(await sourceSnapshot(page, true)).toEqual(before);
    await components.getByRole("button", { name: "Clear component highlight" }).click();
    await expect(status).toHaveCount(0);
    await expect.poll(crossingView).toBeNull();
    await select.click();
    await expect(status).toHaveCount(0);
    await run.click();
    await expect(status).toContainText("2 proper crossings");
    await crossings.getByRole("button", { name: "f1 × f3" }).click();
    await (await openBasicMeshOps(page)).getByRole("button", { name: "Normalize scale", exact: true }).click();
    await expect.poll(async () => (await sourceSnapshot(page)).revision).toBeGreaterThan(before.revision);
    await page.getByTestId("shared-inspector-tab-diagnostics").click();
    await expect(crossings).toHaveCount(0);
    await expect.poll(crossingView).toBeNull();

    await open(false);
    const corrected = await sourceSnapshot(page, true);
    await run.click();
    await expect(status).toHaveText("0 proper crossings · Coverage complete · 15 of 15 face pairs resolved");
    expect(await sourceSnapshot(page, true)).toEqual(corrected);

    const quads = 1_000;
    const vertices = Array.from({ length: quads + 1 }, (_, x) => [`v ${x} 0 0`, `v ${x} 1 0`]).flat();
    const faces = Array.from({ length: quads }, (_, x) => {
      const a = 2 * x + 1;
      return [`f ${a} ${a + 2} ${a + 1}`, `f ${a + 1} ${a + 2} ${a + 3}`];
    }).flat();
    await openTopologyDiagnostics(page, {
      name: "self-crossing-planar-strip.obj", mimeType: "text/plain", buffer: Buffer.from([...vertices, ...faces, ""].join("\n")),
    });
    await expect(page.getByTestId("mesh-topology-indexed-source")).toContainText("Vertices 2002 · Faces 2000");
    const strip = await sourceSnapshot(page);
    await components.getByRole("button", { name: "Inspect components" }).click();
    const [formatFaces, formatPairs] = await page.evaluate(() => [2_000, 1_999_000].map(count => count.toLocaleString()));
    await components.getByRole("button", { name: `Component 1 · ${formatFaces} faces`, exact: true }).click();
    await run.click();
    await expect(status).toHaveText(`0 proper crossings · Coverage complete · ${formatPairs} of ${formatPairs} face pairs resolved`);
    expect(await sourceSnapshot(page)).toEqual(strip);
  } finally {
    await closeSurfaceApp(app);
  }
});

test("Mesh locates coplanar overlaps within one indexed component", async () => {
  test.setTimeout(240_000);
  const app = await launchSurfaceApp({ MATH3D_E2E: "1", MATH3D_GPU_MODE: "software", MATH3D_SKIP_AUTOSAVE_RECOVERY: "1" });
  try {
    const { page } = app;
    const components = page.getByTestId("mesh-topology-indexed-source").getByTestId("mesh-topology-components");
    const check = components.getByTestId("mesh-component-crossings");
    const run = check.getByRole("button", { name: "Check coplanar overlaps", exact: true });
    const status = check.getByRole("status");
    const crossingView = () => page.evaluate(() => (window as Window & {
      __MATH3D_E2E_MESH_CROSSING__?: () => unknown;
    }).__MATH3D_E2E_MESH_CROSSING__?.() ?? null);
    const open = async (lastY: number) => {
      await openTopologyDiagnostics(page, {
        name: `coplanar-${lastY}.obj`, mimeType: "text/plain",
        buffer: Buffer.from(["v 0 0 0", "v 2 0 0", "v 0 2 0", `v 0 ${lastY} 0`, "f 1 2 3", "f 2 1 4", ""].join("\n")),
      });
      await components.getByRole("button", { name: "Inspect components", exact: true }).click();
      await expect(components).toContainText("1 edge-connected face component");
      await expect(run).toBeDisabled();
      await components.getByRole("button", { name: "Component 1 · 2 faces", exact: true }).click();
    };

    await open(1);
    const before = await sourceSnapshot(page, true);
    await run.click();
    await expect(status).toHaveText("1 coplanar overlap · Coverage complete · 1 of 1 face pairs resolved");
    const pair = check.getByRole("button", { name: "f0 × f1", exact: true });
    await pair.click();
    await expect(pair).toHaveAttribute("aria-pressed", "true");
    await expect.poll(crossingView).toMatchObject({
      firstFace: 0, secondFace: 1,
      patches: [[0, 0, 0, 2, 0, 0, 0, 2, 0], [2, 0, 0, 0, 0, 0, 0, 1, 0]],
      cameraTarget: { x: expect.closeTo(1, 6), y: expect.closeTo(1, 6), z: expect.closeTo(0, 6) },
    });
    expect(await crossingView()).not.toHaveProperty("segment");
    expect(await sourceSnapshot(page, true)).toEqual(before);
    await expect(check.getByRole("button", { name: "Include in Mesh report", exact: true })).toHaveCount(0);

    await (await openBasicMeshOps(page)).getByRole("button", { name: "Center", exact: true }).click();
    await expect.poll(async () => (await sourceSnapshot(page)).revision).toBeGreaterThan(before.revision);
    await page.getByTestId("shared-inspector-tab-diagnostics").click();
    await expect(status).toHaveCount(0);
    await expect.poll(crossingView).toBeNull();

    await open(-1);
    await run.click();
    await expect(status).toHaveText("0 coplanar overlaps · Coverage complete · 1 of 1 face pairs resolved");

    // A reduced-budget reply exercises incomplete coverage in the real coplanar controls.
    await page.evaluate(() => {
      const RealWorker = window.Worker;
      window.Worker = class extends RealWorker {
        constructor(url: string | URL, options?: WorkerOptions) {
          super(url, options);
          if (!String(url).includes("meshComponentCrossingsWorker")) return;
          this.postMessage = () => queueMicrotask(() => {
            const reply: MeshComponentCrossingsReply = { ok: true, result: {
              kind: "coplanar-overlap", count: 0, examples: [], complete: false, checkedPairs: 0, resolvedPairs: 0, totalPairs: 1,
            } };
            this.onmessage?.(new MessageEvent("message", { data: reply }));
          });
        }
      };
    });
    await run.click();
    await expect(status).toHaveText("0 coplanar overlaps · Coverage incomplete (check limit reached) · 0 of 1 face pairs resolved");
    await expect.poll(crossingView).toBeNull();
  } finally {
    await closeSurfaceApp(app);
  }
});

test("Mesh carries self-crossing evidence through report export, edits and Project reopen", async () => {
  test.setTimeout(420_000);
  const app = await launchSurfaceApp({ MATH3D_E2E: "1", MATH3D_GPU_MODE: "software", MATH3D_SKIP_AUTOSAVE_RECOVERY: "1" });
  try {
    const { page } = app;
    await openTopologyDiagnostics(page, {
      name: "folded-bipyramid-report.obj", mimeType: "text/plain",
      buffer: Buffer.from(["v 0 0 0", "v 2 0 0", "v 0 2 0", "v 0.25 0.25 2", "v 1.5 0.25 1",
        "f 1 2 4", "f 2 3 4", "f 3 1 4", "f 2 1 5", "f 3 2 5", "f 1 3 5", ""].join("\n")),
    });
    const indexed = page.getByTestId("mesh-topology-indexed-source");
    const components = indexed.getByTestId("mesh-topology-components");
    const crossings = components.getByTestId("mesh-component-crossings");
    const check = async () => {
      await components.getByRole("button", { name: "Inspect components" }).click();
      await components.getByRole("button", { name: "Component 1 · 6 faces", exact: true }).click();
      await crossings.getByRole("button", { name: "Check self-crossings" }).click();
    };
    const include = crossings.getByRole("button", { name: "Include in Mesh report", exact: true });
    const report = page.getByTestId("mesh-report-workspace");
    const card = report.getByTestId("mesh-report-self-crossings");
    const showCrossing = card.getByRole("button", { name: "Show f1 × f3 in Mesh", exact: true });
    const showRecorded = card.getByRole("button", { name: "Show recorded revision for f1 × f3", exact: true });
    const crossingView = () => page.evaluate(() => (window as Window & {
      __MATH3D_E2E_MESH_CROSSING__?: () => unknown;
    }).__MATH3D_E2E_MESH_CROSSING__?.() ?? null);
    const section = (name: string) => report.getByRole("navigation", { name: "Report sections" })
      .getByRole("button", { name, exact: true }).click();
    const openReport = () => page.getByTestId("mesh-panel-reports").click();
    const openSavedReport = () => page.getByTestId("project-mesh-reports").click();
    const closeReport = () => report.getByRole("button", { name: "Close reports", exact: true }).click();
    const checkFullEvidence = async (checksum: string) => {
      await expect(card).toContainText("2 proper crossings · Coverage complete · 15 of 15 face pairs resolved");
      await expect(card).toContainText(checksum);
      await expect(card.getByRole("rowheader")).toHaveText(["f1 × f3", "f1 × f5"]);
    };
    const stubCrossings = (reply: MeshComponentCrossingsReply) => page.evaluate(reply => {
      const RealWorker = window.Worker;
      window.Worker = class extends RealWorker {
        constructor(url: string | URL, options?: WorkerOptions) {
          super(url, options);
          if (!String(url).includes("meshComponentCrossingsWorker")) return;
          this.postMessage = () => queueMicrotask(() => this.onmessage?.(new MessageEvent("message", { data: reply })));
        }
      };
    }, reply);

    await expect(indexed).toContainText("Vertices 5 · Faces 6");
    const before = await sourceSnapshot(page, true);
    await check();
    await include.click();
    await expect(crossings.getByRole("button", { name: "Included in Mesh report", exact: true })).toBeDisabled();
    await components.getByRole("button", { name: "Clear component highlight" }).click();
    expect(await sourceSnapshot(page, true)).toEqual(before);
    await openReport();
    await checkFullEvidence(before.checksum);
    const jsonFile = test.info().outputPath("self-crossing-report.json");
    await app.app.evaluate(({ session }, path) => session.defaultSession.once("will-download", (_event, item) => item.setSavePath(path)), jsonFile);
    await section("Publication");
    await report.getByRole("button", { name: "Export combined JSON", exact: true }).click();
    await expect.poll(async () => {
      try { return JSON.parse(await readFile(jsonFile, "utf8")).selfCrossingEvidence?.count; } catch { return undefined; }
    }).toBe(2);
    const exported = JSON.parse(await readFile(jsonFile, "utf8"));
    expect(exported.selfCrossingEvidence).toMatchObject({
      count: 2, complete: true, checkedPairs: 15, resolvedPairs: 15, totalPairs: 15,
      source: { id: before.id, revision: before.revision, structuralHash: before.structuralHash, resourceChecksum: before.checksum },
      component: { firstFace: 0, faceCount: 6 },
      examples: [{ firstFace: 1, secondFace: 3, segment: expect.any(Array) }, { firstFace: 1, secondFace: 5, segment: expect.any(Array) }],
    });
    expect(exported.selfCrossingEvidence.examples[0].segment).toContainEqual(
      { x: expect.closeTo(1.2, 6), y: expect.closeTo(.2, 6), z: expect.closeTo(.8, 6) });
    await section("Saved snapshots");
    await report.getByLabel("Mesh snapshot name").fill("Folded shell evidence");
    await report.getByRole("button", { name: "Save current report in Project", exact: true }).click();
    await expect(report).toContainText("Snapshot saved inside the Project");
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.project.v1")!).meshReports[0]);
    expect(saved.evidence.selfCrossingEvidence).toEqual(exported.selfCrossingEvidence);

    await report.getByLabel("Mesh report evidence source").selectOption(saved.id);
    await section("Overview");
    const patches = [1, 3].map(face => before.indices.slice(face * 3, face * 3 + 3)
      .flatMap(vertex => before.positions.slice(vertex * 3, vertex * 3 + 3)));
    const originalCrossing = {
      firstFace: 1, secondFace: 3, patches,
      cameraTarget: { x: expect.closeTo(1.6, 6), y: expect.closeTo(.1, 6), z: expect.closeTo(.4, 6) },
    };
    const clear = indexed.getByRole("button", { name: "Clear reported crossing", exact: true });
    await showCrossing.click();
    await expect(report).toBeHidden();
    await expect.poll(crossingView).toMatchObject({ ...originalCrossing, recordedRevision: null });
    await clear.click();
    await expect.poll(crossingView).toBeNull();
    expect(await sourceSnapshot(page, true)).toEqual(before);

    await (await openBasicMeshOps(page)).getByRole("button", { name: "Center", exact: true }).click();
    await expect.poll(async () => (await sourceSnapshot(page)).revision).toBeGreaterThan(before.revision);
    await openReport();
    await report.getByLabel("Mesh report evidence source").selectOption("");
    await section("Overview");
    const edited = await sourceSnapshot(page, true);
    await expect(report.getByTestId("mesh-report-overview")).toContainText(`revision ${edited.revision}`);
    await expect(card).toHaveCount(0);
    await closeReport();
    await page.getByTestId("shared-inspector-tab-diagnostics").click();

    // A reduced-budget reply exercises the distinction between zero findings and complete coverage.
    await stubCrossings({ ok: true, result: {
      count: 0, examples: [], complete: false, checkedPairs: 1, resolvedPairs: 1, totalPairs: 15,
    } });
    await check();
    await include.click();
    await openReport();
    await expect(card).toContainText("0 proper crossings among resolved pairs · Coverage incomplete (check limit reached) · 1 of 15 face pairs resolved");
    await report.getByLabel("Mesh report evidence source").selectOption(saved.id);
    await expect(report.getByTestId("mesh-report-snapshot-status")).toContainText("Historical source generation");
    await checkFullEvidence(before.checksum);
    await expect(showRecorded).toBeEnabled();
    await expect(showCrossing).toHaveCount(0);
    await expect.poll(crossingView).toBeNull();

    await closeReport();
    const project = freezeControls(page);
    const savedEdited = await project.save();
    const entry = savedEdited.workspace.entries.find((item: any) => item.expected.id === edited.id);
    expect(entry?.expected).toMatchObject({ revision: edited.revision, structuralHash: edited.structuralHash });
    expect(entry?.checkpoint.source.resource.checksum).toEqual(before.checksum);
    expect(savedEdited.meshReports.find((snapshot: any) => snapshot.id === saved.id).evidence.selfCrossingEvidence)
      .toEqual(exported.selfCrossingEvidence);
    await project.hide();
    await page.reload();
    await openLastSavedProject(page);
    const document = page.getByTestId(`project-open-${before.id}`).or(page.getByTestId(`project-dashboard-document-${before.id}`))
      .or(page.getByTestId(`project-tree-document-${before.id}`));
    await document.filter({ visible: true }).first().click();
    await openSavedReport();
    await report.getByLabel("Mesh report evidence source").selectOption(saved.id);
    await checkFullEvidence(before.checksum);
    const reopened = await sourceSnapshot(page, true);
    expect(reopened).toMatchObject({
      id: edited.id, revision: edited.revision, structuralHash: edited.structuralHash, checksum: edited.checksum,
      positions: edited.positions, indices: edited.indices, history: edited.history,
    });
    expect(reopened.checksum).not.toBe(before.checksum);
    await showRecorded.click();
    await expect(report).toBeHidden();
    await expect.poll(crossingView).toMatchObject({ ...originalCrossing, recordedRevision: before.revision });
    await expect(indexed).toContainText(`from recorded revision ${before.revision}. Active Mesh revision ${reopened.revision}.`);
    expect(await sourceSnapshot(page, true)).toEqual(reopened);
    await clear.click();
    await expect.poll(crossingView).toBeNull();

    await openSavedReport();
    await report.getByLabel("Mesh report evidence source").selectOption(saved.id);
    await checkFullEvidence(before.checksum);
    await closeReport();

    // Even evidence with a matching source must be verified before it can draw a crossing.
    await stubCrossings({ ok: true, result: {
      count: 1, examples: [{ firstFace: 0, secondFace: 2, segment: exported.selfCrossingEvidence.examples[0].segment }],
      complete: true, checkedPairs: 15, resolvedPairs: 15, totalPairs: 15,
    } });
    await check();
    await include.click();
    await openSavedReport();
    await report.getByLabel("Mesh report evidence source").selectOption("");
    await card.getByRole("button", { name: "Show f0 × f2 in Mesh", exact: true }).click();
    await expect(report).toContainText("The reported face pair has no verified proper crossing on this Mesh.");
    await expect.poll(crossingView).toBeNull();
    expect(await sourceSnapshot(page, true)).toEqual(reopened);
  } finally {
    await closeSurfaceApp(app);
  }
});

test("Mesh checks crossings between components and clears stale face highlights", async () => {
  test.setTimeout(360_000);
  const app = await launchSurfaceApp({ MATH3D_E2E: "1", MATH3D_GPU_MODE: "software", MATH3D_SKIP_AUTOSAVE_RECOVERY: "1" });
  try {
    const { page } = app;
    const formatCount = (count: number) => page.evaluate(count => count.toLocaleString(), count);
    const check = async (faceCount = 1) => {
      const components = page.getByTestId("mesh-topology-indexed-source").getByTestId("mesh-topology-components");
      await components.getByRole("button", { name: "Inspect components" }).click();
      await expect(components).toContainText("2 edge-connected face components");
      const crossings = components.getByTestId("mesh-component-crossings");
      const run = crossings.getByRole("button", { name: "Check crossings" });
      const componentSize = `${await formatCount(faceCount)} ${faceCount === 1 ? "face" : "faces"}`;
      await expect(run).toBeDisabled();
      await components.getByRole("button", { name: `Component 1 · ${componentSize}` }).click();
      await crossings.getByRole("button", { name: "Use selected as first" }).click();
      await expect(run).toBeDisabled();
      await components.getByRole("button", { name: `Component 2 · ${componentSize}` }).click();
      await crossings.getByRole("button", { name: "Use selected as second" }).click();
      await run.click();
      return crossings;
    };
    const crossingView = () => page.evaluate(() => (window as Window & {
      __MATH3D_E2E_MESH_CROSSING__?: () => unknown;
    }).__MATH3D_E2E_MESH_CROSSING__?.() ?? null);

    await openTopologyDiagnostics(page, resolve("tests/assets/meshes/problematic/20_self_intersection.obj"));
    await expect(page.getByTestId("mesh-topology-indexed-source")).toContainText("Vertices 6 · Faces 2");
    const before = await sourceSnapshot(page, true);
    const crossings = await check();
    await expect(crossings.getByRole("status")).toHaveText("1 proper crossing · Coverage complete · 1 of 1 face pairs checked");
    const facePair = crossings.getByRole("button", { name: "f0 × f1" });
    await facePair.click();
    await expect(facePair).toHaveAttribute("aria-pressed", "true");
    const patch = (face: number) => before.indices.slice(face * 3, face * 3 + 3)
      .flatMap(vertex => before.positions.slice(vertex * 3, vertex * 3 + 3));
    await expect.poll(crossingView).toMatchObject({
      firstFace: 0, secondFace: 1, patches: [patch(0), patch(1)],
      cameraTarget: { x: expect.closeTo(0, 6), y: expect.closeTo(.15, 6), z: expect.closeTo(0, 6) },
    });
    expect(await sourceSnapshot(page, true)).toEqual(before);
    await crossings.getByRole("button", { name: "Clear crossing highlight" }).click();
    await expect.poll(crossingView).toBeNull();
    await facePair.click();
    await expect.poll(crossingView).not.toBeNull();
    await (await openBasicMeshOps(page)).getByRole("button", { name: "Normalize scale", exact: true }).click();
    await expect.poll(async () => (await sourceSnapshot(page)).revision).toBeGreaterThan(before.revision);
    await page.getByTestId("shared-inspector-tab-diagnostics").click();
    await expect(crossings).toHaveCount(0);
    await expect.poll(crossingView).toBeNull();
    const edited = await sourceSnapshot(page);
    expect(edited).toMatchObject({ id: before.id, indices: before.indices });
    expect(edited.checksum).not.toBe(before.checksum);

    await openTopologyDiagnostics(page, {
      name: "disjoint-with-overlapping-bounds.obj",
      mimeType: "text/plain",
      buffer: Buffer.from(["v 0 0 0", "v 2 0 0", "v 0 2 0", "v 1 1.4 -1", "v 1 1.4 1", "v 1 1.9 0",
        "f 1 2 3", "f 4 5 6", ""].join("\n")),
    });
    await expect(page.getByTestId("mesh-topology-indexed-source")).toContainText("Vertices 6 · Faces 2");
    const disjointBefore = await sourceSnapshot(page, true);
    const disjoint = await check();
    await expect(disjoint.getByRole("status")).toHaveText("0 proper crossings · Coverage complete · 1 of 1 face pairs checked");
    await expect(disjoint.getByRole("button", { name: /^f\d+ × f\d+$/ })).toHaveCount(0);
    expect(await sourceSnapshot(page, true)).toEqual(disjointBefore);

    // Two disjoint fans, each of 1,001 edge-connected faces.
    const fanFaces = 1_001;
    const fan = (center: number, base: number) => {
      const vertices = Array.from({ length: fanFaces + 1 }, (_, step) => {
        const angle = 2 * Math.PI * step / (fanFaces + 1);
        return `v ${center + Math.cos(angle)} ${Math.sin(angle)} 0`;
      });
      const faces = Array.from({ length: fanFaces }, (_, step) => `f ${base} ${base + step + 1} ${base + step + 2}`);
      return [`v ${center} 0 0`, ...vertices, ...faces];
    };
    await openTopologyDiagnostics(page, {
      name: "crossings-budget.obj", mimeType: "text/plain",
      buffer: Buffer.from([...fan(0, 1), ...fan(4, fanFaces + 3), ""].join("\n")),
    });
    await expect(page.getByTestId("mesh-topology-indexed-source")).toContainText("Vertices 2006 · Faces 2002");
    const limited = await check(fanFaces);
    const checkedPairs = await formatCount(1_000_000);
    const totalPairs = await formatCount(1_002_001);
    await expect(limited.getByRole("status")).toHaveText(
      `0 proper crossings · Coverage incomplete (check limit reached) · ${checkedPairs} of ${totalPairs} face pairs checked`,
      { timeout: 30_000 },
    );
  } finally {
    await closeSurfaceApp(app);
  }
});

test("Mesh removes one selected component and restores it with Undo", async () => {
  test.setTimeout(240_000);
  const app = await launchSurfaceApp({ MATH3D_E2E: "1", MATH3D_GPU_MODE: "software", MATH3D_SKIP_AUTOSAVE_RECOVERY: "1" });
  try {
    const { page } = app;
    await openTopologyDiagnostics(page, resolve("tests/assets/meshes/problematic/17_disconnected_components.obj"));
    const indexed = page.getByTestId("mesh-topology-indexed-source");
    const components = indexed.getByTestId("mesh-topology-components");
    const inspect = components.getByRole("button", { name: "Inspect components", exact: true });
    const tetrahedron = components.getByRole("button", { name: "Component 3 · 4 faces", exact: true });
    const remove = components.getByRole("button", { name: "Remove selected component", exact: true });
    const confirmation = components.getByRole("group", { name: "Confirm component removal" });

    await expect(indexed).toContainText("Vertices 20 · Faces 28");
    const before = await sourceSnapshot(page, true);
    await inspect.click();
    await tetrahedron.click();
    await remove.click();
    await expect(confirmation).toContainText("Remove the selected component with 4 faces?");
    expect(await sourceSnapshot(page, true)).toEqual(before);
    await confirmation.getByRole("button", { name: "Cancel removal", exact: true }).click();
    await expect(confirmation).toHaveCount(0);
    expect(await sourceSnapshot(page, true)).toEqual(before);

    await remove.click();
    await confirmation.getByRole("button", { name: "Confirm removal", exact: true }).click();
    await expect(indexed).toContainText("Vertices 16 · Faces 24");
    await expect(confirmation).toHaveCount(0);
    const remaining = await sourceSnapshot(page, true);
    expect(remaining.id).toBe(before.id);
    expect(remaining.revision).toBeGreaterThan(before.revision);
    expect(remaining.history.undoDepth).toBe(before.history.undoDepth + 1);
    const retainedIndices = before.indices.slice(0, 24 * 3);
    const attributeInFaceOrder = (values: number[] | undefined, indices: number[], stride: number) =>
      indices.flatMap(vertex => values?.slice(vertex * stride, (vertex + 1) * stride) ?? []);
    expect(attributeInFaceOrder(remaining.positions, remaining.indices, 3)).toEqual(attributeInFaceOrder(before.positions, retainedIndices, 3));
    expect(attributeInFaceOrder(remaining.normals, remaining.indices, 3)).toEqual(attributeInFaceOrder(before.normals, retainedIndices, 3));
    expect(attributeInFaceOrder(remaining.uvs, remaining.indices, 2)).toEqual(attributeInFaceOrder(before.uvs, retainedIndices, 2));
    await inspect.click();
    await expect(components).toContainText("2 edge-connected face components");
    await expect(components.getByRole("button", { name: /^Component / })).toHaveText(["Component 1 · 12 faces", "Component 2 · 12 faces"]);

    await page.getByRole("button", { name: "Undo component removal", exact: true }).click();
    await expect(indexed).toContainText("Vertices 20 · Faces 28");
    const restored = await sourceSnapshot(page, true);
    expect(restored).toMatchObject({
      id: before.id, checksum: before.checksum, positions: before.positions, indices: before.indices,
      normals: before.normals, uvs: before.uvs, history: { undoDepth: before.history.undoDepth },
    });

    await inspect.click();
    await tetrahedron.click();
    await remove.click();
    await expect(confirmation).toBeVisible();
    await (await openBasicMeshOps(page)).getByRole("button", { name: "Center", exact: true }).click();
    await expect.poll(async () => (await sourceSnapshot(page)).revision).toBeGreaterThan(restored.revision);
    await page.getByTestId("shared-inspector-tab-diagnostics").click();
    await expect(indexed).toContainText("Vertices 20 · Faces 28");
    await expect(confirmation).toHaveCount(0);
    await expect(remove).toHaveCount(0);

    await openTopologyDiagnostics(page, {
      name: "only-component.obj", mimeType: "text/plain", buffer: Buffer.from("v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n"),
    });
    await expect(indexed).toContainText("Vertices 3 · Faces 1");
    await inspect.click();
    await components.getByRole("button", { name: "Component 1 · 1 face", exact: true }).click();
    await expect(remove).toBeDisabled();
  } finally {
    await closeSurfaceApp(app);
  }
});

test("inspect and save one component from the native Mesh Diagnostics viewer", async () => {
  test.setTimeout(240_000);
  const app = await launchSurfaceApp({ MATH3D_E2E: "1", MATH3D_GPU_MODE: "software", MATH3D_SKIP_AUTOSAVE_RECOVERY: "1" });
  try {
    const { page } = app;
    await openTopologyDiagnostics(page, resolve("tests/assets/meshes/problematic/17_disconnected_components.obj"));
    const indexed = page.getByTestId("mesh-topology-indexed-source");
    const components = indexed.getByTestId("mesh-topology-components");
    await expect(indexed).toContainText("Vertices 20 · Faces 28");
    const before = await sourceSnapshot(page);
    await components.getByRole("button", { name: "Inspect components" }).click();
    await expect(components).toContainText("3 edge-connected face components");
    const rows = components.getByRole("button", { name: /^Component / });
    await expect(rows).toHaveText(["Component 1 · 12 faces", "Component 2 · 12 faces", "Component 3 · 4 faces"]);
    await rows.nth(2).click();
    await expect(rows.nth(2)).toHaveAttribute("aria-pressed", "true");

    type ComponentView = { firstFace: number; indices: number[]; positions: number[]; cameraTarget: { x: number; y: number; z: number } };
    const componentView = () => page.evaluate(() => (window as Window & {
      __MATH3D_E2E_MESH_COMPONENT__?: () => ComponentView | null;
    }).__MATH3D_E2E_MESH_COMPONENT__?.() ?? null);
    await expect.poll(componentView).toMatchObject({
      firstFace: 24,
      cameraTarget: { x: expect.closeTo(0, 6), y: expect.closeTo(3, 6), z: expect.closeTo(0, 6) },
    });
    const view = (await componentView())!;
    expect(view.positions).toHaveLength(12);
    expect(view.indices).toHaveLength(12);
    const triangles = (positions: number[], indices: number[]) =>
      indices.map(vertex => positions.slice(vertex * 3, vertex * 3 + 3));
    expect(triangles(view.positions, view.indices)).toEqual(triangles(before.positions, before.indices.slice(24 * 3)));
    const canvas = page.getByTestId("surface-viewer-canvas-host").locator("canvas");
    await expect.poll(async () => {
      const { data } = PNG.sync.read(await canvas.screenshot());
      let violet = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] > 110 && data[i] > data[i + 1] + 30 && data[i + 2] > data[i] + 30) violet++;
      }
      return violet;
    }).toBeGreaterThan(100);
    expect(await sourceSnapshot(page)).toEqual(before);

    const save = components.getByRole("button", { name: "Save component to Projects" });
    await save.click();
    await expect(components.getByRole("status")).toContainText(/Saved “.* · Component f24”/);
    expect(await sourceSnapshot(page)).toEqual(before);
    await save.click();
    await expect(components.getByRole("status")).toContainText("Component copy is already saved");
    const { target, relation } = await page.evaluate(sourceId => {
      const saved = JSON.parse(localStorage.getItem("math3d.project.v1")!);
      return {
        target: saved.workspace.entries.find((entry: any) => entry.module === "mesh" && entry.expected.id !== sourceId),
        relation: saved.workspace.relations.find((item: any) => item.operation === "mesh.extract-component"),
      };
    }, before.id);
    expect(relation).toMatchObject({
      sources: [{ documentId: before.id, revision: before.revision, structuralHash: before.structuralHash }],
      target: { generation: { documentId: target.expected.id } },
      parameters: { firstFace: 24, faceCount: 4, sourceChecksum: before.checksum },
    });
    const projects = freezeControls(page);
    await projects.open(target.expected.id);
    await expect(page.getByTestId("app-shell")).toHaveAttribute("data-project-document-id", target.expected.id);
    await page.getByTestId("shared-inspector-tab-diagnostics").click();
    await expect(indexed).toContainText("Vertices 4 · Faces 4");
    await expect(indexed).toContainText("Boundary edges 0 · Boundary loops 0");
    await expect(indexed).toContainText("Euler characteristic 2");
    await expect(save).toHaveCount(0);
    await expect.poll(componentView).toBeNull();
    const reopened = await sourceSnapshot(page);
    expect(reopened).toMatchObject({ checksum: target.checkpoint.source.resource.checksum, positions: view.positions, indices: view.indices });
    const center = (await openBasicMeshOps(page)).getByRole("button", { name: "Center", exact: true });
    await center.click();
    const edited = await sourceSnapshot(page);
    expect(edited.id).toBe(reopened.id);
    expect(edited.revision).toBeGreaterThan(reopened.revision);
    expect(edited.checksum).not.toBe(reopened.checksum);
    await projects.open(before.id);
    expect(await sourceSnapshot(page)).toEqual(before);
  } finally {
    await closeSurfaceApp(app);
  }
});

test("Mesh Analysis largest-component layer preset frames the current indexed mesh", async () => {
  const app = await launchSurfaceApp({ MATH3D_E2E: "1", MATH3D_GPU_MODE: "software", MATH3D_SKIP_AUTOSAVE_RECOVERY: "1" });
  try {
    const { page } = app;
    await openTopologyDiagnostics(page, resolve("tests/assets/meshes/problematic/17_disconnected_components.obj"));
    await expect(page.getByTestId("mesh-topology-indexed-source")).toContainText("Vertices 20 · Faces 28");
    const before = await sourceSnapshot(page);
    await page.getByTestId("surfaces-left-tab-analysis").click();
    const presets = page.getByTestId("mesh-analysis-layer-presets");
    const largest = presets.getByRole("button", { name: /Largest component/ });
    await expect(largest).toHaveAttribute("aria-pressed", "false");
    await largest.click();
    await expect(largest).toHaveAttribute("aria-pressed", "true");
    const components = page.getByTestId("mesh-topology-components");
    await expect(components.getByRole("button", { name: "Component 1 · 12 faces" })).toHaveAttribute("aria-pressed", "true");
    expect(await sourceSnapshot(page)).toEqual(before);
    await components.getByRole("button", { name: "Component 3 · 4 faces" }).click();
    await expect(largest).toHaveAttribute("aria-pressed", "false");
  } finally {
    await closeSurfaceApp(app);
  }
});

function oppositeShellsPly(variant: "closed" | "open" | "shared vertex" | "shared vertex with boundary" | "inconsistent" = "closed") {
  const first = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const sharesVertex = variant === "shared vertex" || variant === "shared vertex with boundary";
  const second = sharesVertex
    ? [[-1, 0, 0], [0, -1, 0], [0, 0, -1]]
    : [[3, 0, 0], [4, 0, 0], [3, 1, 0], [3, 0, 1]];
  const points = [...first, ...second].map((point, i) =>
    [...point, ...(i < 4 ? [0.25, 0.5, 0.75] : [-0.5, 0.25, 0.75]), i / 8, (7 - i) / 8].join(" "));
  const faces = [
    [0, 2, 1], [0, 1, 3], [1, 2, 3], [2, 0, 3],
    [4, 5, 6], [4, 7, 5], [5, 7, 6], [6, 7, 4],
  ];
  if (variant === "open" || variant === "shared vertex with boundary") faces.pop();
  if (variant === "inconsistent") faces[0] = [0, 1, 2];
  const records = faces.map(face => {
    const indices = sharesVertex ? face.map(i => i === 4 ? 0 : i > 4 ? i - 1 : i) : face;
    return `3 ${indices.join(" ")}`;
  });
  return {
    name: `shells-${variant.replace(" ", "-")}.ply`,
    mimeType: "application/octet-stream",
    buffer: Buffer.from([
      "ply", "format ascii 1.0", `element vertex ${points.length}`, "property float x", "property float y", "property float z",
      "property float nx", "property float ny", "property float nz", "property float s", "property float t",
      `element face ${faces.length}`, "property list uchar int vertex_indices", "end_header", ...points, ...records, "",
    ].join("\n")),
  };
}

test("Mesh splits one closed fan from a pinched vertex and undoes exactly", async () => {
  test.setTimeout(360_000);
  const app = await launchSurfaceApp({ MATH3D_E2E: "1", MATH3D_GPU_MODE: "software", MATH3D_SKIP_AUTOSAVE_RECOVERY: "1" });
  try {
    const { page } = app;
    const indexed = page.getByTestId("mesh-topology-indexed-source");
    const splitPanel = indexed.getByTestId("mesh-topology-vertex-split");
    const apply = splitPanel.getByRole("button", { name: "Split shared vertex" });
    const inspect = indexed.getByRole("button", { name: "Inspect components" });
    const volumes = indexed.getByTestId("mesh-component-volume");
    const signedVolumes = Array.from({ length: 2 }, () => "Signed +0.1666667 · Magnitude 0.1666667 mesh units³");
    const view = () => page.evaluate(() => (window as Window & {
      __MATH3D_E2E_MESH_VERTEX_SPLIT__?: () => unknown;
    }).__MATH3D_E2E_MESH_VERTEX_SPLIT__?.() ?? null);
    const chooseVertex = async () => {
      if (await splitPanel.getAttribute("open") === null) await splitPanel.locator("summary").click();
      await splitPanel.getByRole("button", { name: "v0", exact: true }).click();
    };

    await openTopologyDiagnostics(page, oppositeShellsPly("shared vertex"));
    await expect(indexed).toContainText("Vertices 7 · Faces 8 · Edges 12");
    await expect(indexed).toContainText("Non-manifold vertices 1");
    const original = await sourceSnapshot(page, true);
    expect(original.normals).toHaveLength(21);
    expect(original.uvs).toHaveLength(14);
    await inspect.click();
    await expect(volumes).toHaveText(signedVolumes);
    await chooseVertex();
    const fan1 = splitPanel.getByRole("button", { name: "Fan 1 · 3 faces" });
    const fan2 = splitPanel.getByRole("button", { name: "Fan 2 · 3 faces" });
    await expect(fan2).toHaveAttribute("aria-pressed", "true");
    await fan1.click();
    await expect(fan1).toHaveAttribute("aria-pressed", "true");
    await expect.poll(view).toMatchObject({
      vertex: 0, movedFan: 0, patchColors: [0xa855f7, 0x0891b2],
      cameraTarget: { x: expect.closeTo(0, 6), y: expect.closeTo(0, 6), z: expect.closeTo(0, 6) },
    });
    expect(await sourceSnapshot(page, true)).toEqual(original);

    await apply.click();
    await expect(indexed).toContainText("Vertices 8 · Faces 8 · Edges 12");
    await expect(indexed).toContainText("Non-manifold vertices 0 · Closed yes · Watertight yes");
    await expect(indexed).toContainText("Euler characteristic 4");
    await expect.poll(view).toBeNull();
    const split = await sourceSnapshot(page, true);
    expect(split).toMatchObject({
      id: original.id, revision: original.revision + 1,
      indices: original.indices.map((vertex, slot) => vertex === 0 && slot < 12 ? 7 : vertex),
      positions: [...original.positions, ...original.positions.slice(0, 3)],
      normals: [...original.normals!, ...original.normals!.slice(0, 3)],
      uvs: [...original.uvs!, ...original.uvs!.slice(0, 2)],
      history: { undoDepth: original.history.undoDepth + 1 },
    });
    expect(split.checksum).not.toBe(original.checksum);
    await inspect.click();
    await expect(volumes).toHaveText(signedVolumes);
    await indexed.getByRole("button", { name: "Component 1 · 4 faces", exact: true }).click();
    await indexed.getByRole("button", { name: "Reverse winding" }).click();
    await expect(indexed.getByTestId("mesh-component-winding-preview")).toContainText("Signed volume +0.1666667 → -0.1666667");
    await indexed.getByRole("button", { name: "Cancel winding preview" }).click();
    expect(await sourceSnapshot(page, true)).toEqual(split);
    await page.getByRole("button", { name: "Undo vertex split" }).click();
    await expect(indexed).toContainText("Vertices 7 · Faces 8 · Edges 12");
    const restored = await sourceSnapshot(page, true);
    expect(restored).toMatchObject({
      id: original.id, checksum: original.checksum, indices: original.indices, positions: original.positions,
      normals: original.normals, uvs: original.uvs, history: { undoDepth: original.history.undoDepth, redoDepth: 1 },
    });
    await chooseVertex();
    await expect(apply).toBeEnabled();
    await (await openBasicMeshOps(page)).getByRole("button", { name: "Normalize scale", exact: true }).click();
    await expect.poll(async () => (await sourceSnapshot(page)).revision).toBeGreaterThan(restored.revision);
    await page.getByTestId("shared-inspector-tab-diagnostics").click();
    await expect(apply).toHaveCount(0);
    await expect.poll(view).toBeNull();

    await openTopologyDiagnostics(page, oppositeShellsPly("shared vertex with boundary"));
    await expect(indexed).toContainText("Vertices 7 · Faces 7");
    const open = await sourceSnapshot(page, true);
    await chooseVertex();
    await expect(splitPanel.getByRole("alert")).toHaveText("Splitting requires exactly two closed triangle fans at this vertex.");
    await expect(apply).toHaveCount(0);
    expect(await sourceSnapshot(page, true)).toEqual(open);
  } finally {
    await closeSurfaceApp(app);
  }
});

test("Mesh audits signed shell volumes and qualifies the Reports total", async () => {
  test.setTimeout(240_000);
  const app = await launchSurfaceApp({ MATH3D_E2E: "1", MATH3D_GPU_MODE: "software", MATH3D_SKIP_AUTOSAVE_RECOVERY: "1" });
  try {
    const { page } = app;
    const indexed = page.getByTestId("mesh-topology-indexed-source");
    const components = page.getByTestId("mesh-topology-components");
    const inspect = components.getByRole("button", { name: "Inspect components" });
    const volumes = components.getByTestId("mesh-component-volume");
    const report = page.getByTestId("mesh-report-workspace");
    const overview = report.getByTestId("mesh-report-overview");
    const net = overview.getByRole("row").filter({ has: page.getByRole("rowheader", { name: "Net signed shell contribution" }) });
    const componentView = () => page.evaluate(() => (window as Window & {
      __MATH3D_E2E_MESH_COMPONENT__?: () => unknown;
    }).__MATH3D_E2E_MESH_COMPONENT__?.() ?? null);

    await openTopologyDiagnostics(page, oppositeShellsPly());
    await expect(indexed).toContainText("Vertices 8 · Faces 8");
    const before = await sourceSnapshot(page);
    await inspect.click();
    await expect(volumes).toHaveText([
      "Signed +0.1666667 · Magnitude 0.1666667 mesh units³",
      "Signed -0.1666667 · Magnitude 0.1666667 mesh units³",
    ]);
    await components.getByRole("button", { name: "Component 2 · 4 faces" }).click();
    await expect.poll(componentView).toMatchObject({
      firstFace: 4, cameraTarget: { x: expect.closeTo(3.5, 6), y: expect.closeTo(0.5, 6), z: expect.closeTo(0.5, 6) },
    });
    expect(await sourceSnapshot(page)).toEqual(before);
    await page.getByTestId("mesh-panel-reports").click();
    await expect(net.getByRole("cell", { name: "0", exact: true })).toBeVisible();
    await expect(overview.getByRole("rowheader", { name: "Edge-connected shells", exact: true })).toBeVisible();
    await expect(overview).toContainText("Opposite signed shell contributions can cancel.");
    await report.getByRole("button", { name: "Close reports", exact: true }).click();

    const center = (await openBasicMeshOps(page)).getByRole("button", { name: "Center", exact: true });
    await center.click();
    const edited = await sourceSnapshot(page);
    expect(edited.id).toBe(before.id);
    expect(edited.revision).toBeGreaterThan(before.revision);
    await page.getByTestId("shared-inspector-tab-diagnostics").click();
    await expect(inspect).toBeEnabled();
    await expect(volumes).toHaveCount(0);
    await expect.poll(componentView).toBeNull();

    await openTopologyDiagnostics(page, oppositeShellsPly("open"));
    await expect(indexed).toContainText("Vertices 8 · Faces 7");
    await inspect.click();
    await expect(volumes).toHaveText([
      "Signed +0.1666667 · Magnitude 0.1666667 mesh units³",
      "Volume unavailable · Open boundary",
    ]);
    await page.getByTestId("mesh-panel-reports").click();
    await expect(net.getByRole("cell", { name: "Unavailable", exact: true })).toBeVisible();
    await expect(overview).toContainText("1 of 2");
  } finally {
    await closeSurfaceApp(app);
  }
});

test("reverse one closed shell in Mesh Diagnostics and undo its exact winding", async () => {
  test.setTimeout(360_000);
  const app = await launchSurfaceApp({ MATH3D_E2E: "1", MATH3D_GPU_MODE: "software", MATH3D_SKIP_AUTOSAVE_RECOVERY: "1" });
  try {
    const { page } = app;
    const indexed = page.getByTestId("mesh-topology-indexed-source");
    const components = page.getByTestId("mesh-topology-components");
    const inspect = components.getByRole("button", { name: "Inspect components" });
    const selectSecond = async (faces = 4) => {
      await inspect.click();
      await components.getByRole("button", { name: `Component 2 · ${faces} faces` }).click();
    };
    const reverse = components.getByRole("button", { name: "Reverse winding", exact: true });
    const preview = components.getByTestId("mesh-component-winding-preview");
    const apply = preview.getByRole("button", { name: "Apply winding reversal" });
    const undo = page.getByRole("button", { name: "Undo winding reversal" });
    const report = page.getByTestId("mesh-report-workspace");
    const overview = report.getByTestId("mesh-report-overview");

    await openTopologyDiagnostics(page, oppositeShellsPly());
    await expect(indexed).toContainText("Vertices 8 · Faces 8");
    const before = await sourceSnapshot(page, true);
    expect(before.normals).toHaveLength(24);
    expect(before.uvs).toHaveLength(16);
    await selectSecond();
    await reverse.click();
    await expect(preview.getByRole("status")).toHaveText("Signed volume -0.1666667 → +0.1666667 mesh units³");
    expect(await sourceSnapshot(page, true)).toEqual(before);
    await preview.getByRole("button", { name: "Cancel winding preview" }).click();
    await expect(apply).toHaveCount(0);
    await reverse.click();
    await apply.click();
    await expect(undo).toBeEnabled();
    const edited = await sourceSnapshot(page, true);
    const affectedVertices = new Set(before.indices.slice(12));
    const expectedIndices = [...before.indices];
    for (let i = 12; i < expectedIndices.length; i += 3) {
      [expectedIndices[i + 1], expectedIndices[i + 2]] = [expectedIndices[i + 2], expectedIndices[i + 1]];
    }
    expect(edited).toMatchObject({
      id: before.id, revision: before.revision + 1,
      positions: before.positions, indices: expectedIndices, uvs: before.uvs,
      normals: before.normals!.map((value, i) => affectedVertices.has(Math.floor(i / 3)) ? -value : value),
      history: { undoDepth: before.history.undoDepth + 1 },
    });
    expect(edited.checksum).not.toBe(before.checksum);
    await inspect.click();
    await expect(components.getByTestId("mesh-component-volume")).toHaveText([
      "Signed +0.1666667 · Magnitude 0.1666667 mesh units³",
      "Signed +0.1666667 · Magnitude 0.1666667 mesh units³",
    ]);
    await page.getByTestId("mesh-panel-reports").click();
    const net = overview.getByRole("row").filter({ has: page.getByRole("rowheader", { name: "Net signed shell contribution" }) });
    await expect(net.getByRole("cell", { name: "0.3333333", exact: true })).toBeVisible();
    await expect(overview).not.toContainText("Opposite signed shell contributions can cancel.");
    await report.getByRole("button", { name: "Close reports", exact: true }).click();
    await page.getByTestId("shared-inspector-tab-diagnostics").click();
    await undo.click();
    const restored = await sourceSnapshot(page, true);
    expect(restored).toMatchObject({
      id: before.id, checksum: before.checksum, selection: before.selection, positions: before.positions,
      indices: before.indices, uvs: before.uvs, normals: before.normals, history: { undoDepth: before.history.undoDepth, redoDepth: 1 },
    });
    expect(restored.revision).toBeGreaterThan(edited.revision);

    await selectSecond();
    await reverse.click();
    await expect(apply).toBeVisible();
    await (await openBasicMeshOps(page)).getByRole("button", { name: "Center", exact: true }).click();
    await page.getByTestId("shared-inspector-tab-diagnostics").click();
    await expect(apply).toHaveCount(0);
    expect(await sourceSnapshot(page)).toMatchObject({ id: before.id, indices: before.indices });
    expect((await sourceSnapshot(page)).revision).toBeGreaterThan(restored.revision);

    await openTopologyDiagnostics(page, oppositeShellsPly("open"));
    await expect(indexed).toContainText("Vertices 8 · Faces 7");
    await selectSecond(3);
    await expect(reverse).toBeDisabled();
    await expect(apply).toHaveCount(0);

    await openTopologyDiagnostics(page, oppositeShellsPly("shared vertex"));
    await expect(indexed).toContainText("Vertices 7 · Faces 8");
    const shared = await sourceSnapshot(page);
    await selectSecond();
    await reverse.click();
    await expect(components.getByRole("alert")).toHaveText("This shell shares indexed vertices with another component.");
    await expect(apply).toHaveCount(0);
    expect(await sourceSnapshot(page)).toEqual(shared);
  } finally {
    await closeSurfaceApp(app);
  }
});

test("repair one inconsistent shell in Mesh Diagnostics and undo the exact edit", async () => {
  test.setTimeout(360_000);
  const app = await launchSurfaceApp({ MATH3D_E2E: "1", MATH3D_GPU_MODE: "software", MATH3D_SKIP_AUTOSAVE_RECOVERY: "1" });
  try {
    const { page } = app;
    await openTopologyDiagnostics(page, oppositeShellsPly("inconsistent"));
    const indexed = page.getByTestId("mesh-topology-indexed-source");
    const components = page.getByTestId("mesh-topology-components");
    const inspect = components.getByRole("button", { name: "Inspect components" });
    const volumes = components.getByTestId("mesh-component-volume");
    const chooseFirst = async () => {
      await inspect.click();
      await components.getByRole("button", { name: "Component 1 · 4 faces" }).click();
    };
    const repair = components.getByRole("button", { name: "Repair winding", exact: true });
    const preview = components.getByTestId("mesh-component-winding-preview");
    const apply = preview.getByRole("button", { name: "Apply winding repair" });
    const undo = page.getByRole("button", { name: "Undo winding repair" });
    const report = page.getByTestId("mesh-report-workspace");
    const inconsistentEdges = report.getByRole("row").filter({
      has: page.getByRole("rowheader", { name: "Inconsistent interior edges", exact: true }),
    });
    const readRepair = () => page.evaluate(() => (window as Window & {
      __MATH3D_E2E_MESH_COMPONENT__?: () => unknown;
    }).__MATH3D_E2E_MESH_COMPONENT__?.() ?? null);

    await expect(indexed).toContainText("Vertices 8 · Faces 8");
    const before = await sourceSnapshot(page, true);
    await page.getByTestId("mesh-panel-reports").click();
    await expect(inconsistentEdges.getByRole("cell", { name: "3", exact: true })).toBeVisible();
    await report.getByRole("button", { name: "Close reports", exact: true }).click();
    await page.getByTestId("shared-inspector-tab-diagnostics").click();
    await chooseFirst();
    await expect(volumes.first()).toHaveText("Volume unavailable · Inconsistent winding");
    await expect(components.getByRole("button", { name: "Reverse winding", exact: true })).toBeDisabled();
    await repair.click();
    await expect(preview.getByRole("status")).toHaveText("1 triangle to flip · Predicted signed volume +0.1666667 mesh units³");
    await expect.poll(readRepair).toMatchObject({
      repairFaces: [0],
      repairPatch: before.indices.slice(0, 3).flatMap(vertex => before.positions.slice(vertex * 3, vertex * 3 + 3)),
    });
    expect(await sourceSnapshot(page, true)).toEqual(before);
    await apply.click();
    await expect(undo).toBeEnabled();
    const edited = await sourceSnapshot(page, true);
    const expectedIndices = [...before.indices];
    [expectedIndices[1], expectedIndices[2]] = [expectedIndices[2], expectedIndices[1]];
    const n = Math.fround(-1 / Math.sqrt(3));
    expect(edited).toMatchObject({
      id: before.id, revision: before.revision + 1, history: { undoDepth: before.history.undoDepth + 1 },
      indices: expectedIndices, positions: before.positions, uvs: before.uvs,
      normals: [n, n, n, 1, 0, 0, 0, 1, 0, 0, 0, 1, ...before.normals!.slice(12)],
    });
    await inspect.click();
    await expect(volumes).toHaveText([
      "Signed +0.1666667 · Magnitude 0.1666667 mesh units³",
      "Signed -0.1666667 · Magnitude 0.1666667 mesh units³",
    ]);
    await page.getByTestId("mesh-panel-reports").click();
    await expect(inconsistentEdges.getByRole("cell", { name: "0", exact: true })).toBeVisible();
    await report.getByRole("button", { name: "Close reports", exact: true }).click();
    await page.getByTestId("shared-inspector-tab-diagnostics").click();
    await undo.click();
    const restored = await sourceSnapshot(page, true);
    expect(restored).toMatchObject({
      id: before.id, checksum: before.checksum, positions: before.positions, indices: before.indices,
      normals: before.normals, uvs: before.uvs, history: { undoDepth: before.history.undoDepth, redoDepth: 1 },
    });

    await chooseFirst();
    await repair.click();
    await expect(apply).toBeEnabled();
    await (await openBasicMeshOps(page)).getByRole("button", { name: "Center", exact: true }).click();
    await page.getByTestId("shared-inspector-tab-diagnostics").click();
    await expect(apply).toHaveCount(0);
    const centered = await sourceSnapshot(page);
    expect(centered.indices).toEqual(before.indices);
    expect(centered.revision).toBeGreaterThan(restored.revision);
  } finally {
    await closeSurfaceApp(app);
  }
});

test("Mesh repairs an open cube rim before capping and invalidates a stale repair", async () => {
  test.setTimeout(300_000);
  const app = await launchSurfaceApp({ MATH3D_E2E: "1", MATH3D_GPU_MODE: "software", MATH3D_SKIP_AUTOSAVE_RECOVERY: "1" });
  try {
    const { page } = app;
    await openTopologyDiagnostics(page, {
      name: "open-cube-reversed-rim-face.obj", mimeType: "text/plain",
      buffer: Buffer.from(["v 0 0 0", "v 1 0 0", "v 1 1 0", "v 0 1 0", "v 0 0 1", "v 1 0 1", "v 1 1 1", "v 0 1 1",
        "f 1 3 2", "f 1 4 3", "f 1 2 6", "f 1 5 6", "f 2 3 7", "f 2 7 6",
        "f 3 4 8", "f 3 8 7", "f 4 1 5", "f 4 5 8", ""].join("\n")),
    });
    const indexed = page.getByTestId("mesh-topology-indexed-source");
    const components = indexed.getByTestId("mesh-topology-components");
    const inspect = components.getByRole("button", { name: "Inspect components" });
    const select = components.getByRole("button", { name: "Component 1 · 10 faces", exact: true });
    const repair = components.getByRole("button", { name: "Repair winding", exact: true });
    const preview = components.getByTestId("mesh-component-winding-preview");
    const applyRepair = preview.getByRole("button", { name: "Apply winding repair" });
    const cap = page.getByTestId("mesh-topology-boundary-cap");
    const previewCap = async () => {
      if (await cap.getAttribute("open") === null) await cap.locator("summary").click();
      await cap.getByRole("button", { name: "Preview loop 1 · 4 edges", exact: true }).click();
    };
    const volume = components.getByTestId("mesh-component-volume");
    const readRepair = () => page.evaluate(() => (window as Window & {
      __MATH3D_E2E_MESH_COMPONENT__?: () => unknown;
    }).__MATH3D_E2E_MESH_COMPONENT__?.() ?? null);
    await expect(indexed).toContainText("Vertices 8 · Faces 10");
    const before = await sourceSnapshot(page, true);
    await previewCap();
    await expect(page.getByTestId("mesh-topology-interpretations").getByRole("alert"))
      .toHaveText("The boundary needs one consistently oriented source face along each edge.");

    await inspect.click();
    await select.click();
    await expect(volume).toHaveText("Volume unavailable · Open boundary");
    await expect(components).toContainText("2 inconsistent interior edges");
    await repair.click();
    await expect(preview.getByRole("status")).toHaveText("1 triangle to flip · Volume unavailable · Open boundary");
    await expect.poll(readRepair).toMatchObject({ repairFaces: [3] });
    expect(await sourceSnapshot(page, true)).toEqual(before);
    await applyRepair.click();
    const undo = page.getByRole("button", { name: "Undo winding repair" });
    await expect(undo).toBeEnabled();
    const expectedIndices = [...before.indices];
    [expectedIndices[10], expectedIndices[11]] = [expectedIndices[11], expectedIndices[10]];
    expect(await sourceSnapshot(page, true)).toMatchObject({
      indices: expectedIndices, positions: before.positions, uvs: before.uvs,
      revision: before.revision + 1, history: { undoDepth: before.history.undoDepth + 1 },
    });
    await expect(indexed).toContainText("Boundary edges 4 · Boundary loops 1");
    await inspect.click();
    await select.click();
    await expect(volume).toHaveText("Volume unavailable · Open boundary");
    await expect(components).not.toContainText("inconsistent interior edges");
    await expect(repair).toHaveCount(0);
    await undo.click();
    const restored = await sourceSnapshot(page, true);
    expect(restored).toMatchObject({ checksum: before.checksum, indices: before.indices, positions: before.positions,
      normals: before.normals, uvs: before.uvs, history: { undoDepth: before.history.undoDepth, redoDepth: 1 } });

    await inspect.click();
    await select.click();
    await repair.click();
    await expect(applyRepair).toBeEnabled();
    await (await openBasicMeshOps(page)).getByRole("button", { name: "Center", exact: true }).click();
    await expect.poll(async () => (await sourceSnapshot(page)).revision).toBeGreaterThan(restored.revision);
    await page.getByTestId("shared-inspector-tab-diagnostics").click();
    await expect(applyRepair).toHaveCount(0);
    expect((await sourceSnapshot(page)).indices).toEqual(before.indices);

    await inspect.click();
    await select.click();
    await repair.click();
    await applyRepair.click();
    await previewCap();
    await cap.getByRole("button", { name: "Apply cap", exact: true }).click();
    await expect(indexed).toContainText("Vertices 8 · Faces 12");
    await expect(indexed).toContainText("Boundary edges 0 · Boundary loops 0");
    await expect(indexed).toContainText("Euler characteristic 2");
    await inspect.click();
    await expect(volume).toHaveText("Signed +1 · Magnitude 1 mesh units³");
  } finally {
    await closeSurfaceApp(app);
  }
});

test("Smooth requires the full mesh and preserves exact lineage and Undo for 52,000 faces", async () => {
  test.setTimeout(360_000);
  const app = await launchSurfaceApp({ MATH3D_E2E: "1", MATH3D_GPU_MODE: "software", MATH3D_SKIP_AUTOSAVE_RECOVERY: "1" });
  try {
    const { page } = app;
    await app.app.evaluate(({ ipcMain }) => {
      const observed: number[] = [];
      (globalThis as typeof globalThis & { meshSmoothFaceCounts?: number[] }).meshSmoothFaceCounts = observed;
      ipcMain.removeHandler("mesh:vtk:smooth");
      ipcMain.handle("mesh:vtk:smooth", (_event, request: { positions: ArrayBuffer; indices: ArrayBuffer }) => {
        const positions = new Float32Array(request.positions.slice(0));
        const triCount = request.indices.byteLength / 12;
        observed.push(triCount);
        positions[0] += 0.025;
        return { ok: true, positions: positions.buffer, indices: request.indices, vertexCount: positions.length / 3, triCount };
      });
    });
    const requests = () => app.app.evaluate(() =>
      (globalThis as typeof globalThis & { meshSmoothFaceCounts?: number[] }).meshSmoothFaceCounts);
    await openTopologyDiagnostics(page, nonManifoldPly(13_000, "localized"), true);
    await expect(page.getByTestId("mesh-topology-indexed-source")).toContainText("Vertices 3000 · Faces 1000");
    const preview = await sourceSnapshot(page);
    const registry = "mesh-workspace-operation-registry";
    const card = page.getByTestId(registry);
    const smoothRow = card.getByTestId(`${registry}-row-smooth`);
    const run = card.getByTestId(`${registry}-run-smooth`);
    const lastResult = card.getByTestId(`${registry}-last-result`);
    const output = card.getByRole("group", { name: "Output", exact: true });
    const openSmooth = async () => {
      await page.getByTestId("mesh-panel-tools").click();
      if (await smoothRow.getAttribute("aria-expanded") !== "true") await smoothRow.click();
    };

    await openSmooth();
    for (const mode of ["New object", "Replace"]) {
      await output.getByLabel(mode, { exact: true }).check();
      await expect(run).toBeDisabled();
      await expect(card.getByTestId(`${registry}-run-blocker`)).toContainText("Use Save full mesh copy in Mesh Diagnostics");
    }
    expect(await requests()).toEqual([]);
    expect(await sourceSnapshot(page)).toEqual(preview);

    await page.getByTestId("mesh-topology-save-full-copy").click();
    await expect(page.getByTestId("mesh-topology-full-copy-status")).toContainText("Saved");
    const savedCopy = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.project.v1")!));
    const fullEntry = savedCopy.workspace.entries.find((entry: any) => entry.module === "mesh" && entry.expected.id !== preview.id);
    const reference = fullEntry.checkpoint.source.resource;
    expect(reference.indexCount).toBe(52_000 * 3);
    const controls = freezeControls(page);
    await controls.open(fullEntry.expected.id);
    const full = await sourceSnapshot(page);
    expect(full.id).toBe(fullEntry.expected.id);
    expect(full.checksum).toBe(reference.checksum);
    expect(full.indices).toHaveLength(52_000 * 3);

    await openSmooth();
    await output.getByLabel("New object", { exact: true }).check();
    await expect(run).toBeEnabled({ timeout: 45_000 });
    await run.click();
    await expect(lastResult).toContainText("Output: new-object");
    const derived = await sourceSnapshot(page);
    expect(derived.id).not.toBe(full.id);
    expect(derived.checksum).not.toBe(full.checksum);
    const savedDerived = await controls.save();
    const relation = savedDerived.workspace.relations.find((item: any) =>
      item.kind === "derived-from" && item.target.type === "document" && item.target.generation.documentId === derived.id);
    expect(relation?.sources).toMatchObject([{ documentId: full.id, revision: full.revision, structuralHash: full.structuralHash }]);
    expect(savedDerived.workspace.entries.find((entry: any) => entry.expected.id === full.id)?.checkpoint.source.resource.checksum).toBe(full.checksum);

    await controls.open(full.id);
    expect(await sourceSnapshot(page)).toEqual(full);
    await openSmooth();
    await output.getByLabel("Replace", { exact: true }).check();
    await run.click();
    await expect(lastResult).toContainText("Output: replace");
    const replaced = await sourceSnapshot(page);
    expect(replaced.id).toBe(full.id);
    expect(replaced.checksum).not.toBe(full.checksum);
    expect(await requests()).toEqual([52_000, 52_000]);

    const undo = card.getByTestId(`${registry}-quick-undo`);
    await expect(undo).toBeEnabled();
    await undo.click();
    const undone = await sourceSnapshot(page);
    expect(undone).toMatchObject({ id: full.id, checksum: full.checksum, positions: full.positions, indices: full.indices });
    expect(undone.revision).toBeGreaterThan(replaced.revision);
  } finally { await closeSurfaceApp(app); }
});

type SourceSnapshot = {
  id: string;
  revision: number;
  structuralHash: string;
  checksum: string;
  selection: string[];
  history: { undoDepth: number; redoDepth: number };
  positions: number[];
  indices: number[];
  normals?: number[];
  uvs?: number[];
};

type InspectionSnapshot = {
  pointA: { x: number; y: number; z: number };
  pointB: { x: number; y: number; z: number };
  patchPositions: number[];
  cameraTarget: { x: number; y: number; z: number } | null;
};

async function inspectionSnapshot(page: Page): Promise<InspectionSnapshot | null> {
  return page.evaluate(() => {
    const hook = (window as Window & {
      __MATH3D_E2E_MESH_TOPOLOGY_INSPECTION__?: () => InspectionSnapshot | null;
    }).__MATH3D_E2E_MESH_TOPOLOGY_INSPECTION__;
    return hook?.() ?? null;
  });
}

async function inspectionPixels(page: Page) {
  const canvas = page.getByTestId("surface-viewer-canvas-host").locator("canvas");
  const { data } = PNG.sync.read(await canvas.screenshot());
  let edge = 0;
  let patch = 0;
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    if (r > 155 && g < 85 && b > 40 && b < 160) edge++;
    if (r > 200 && g > 100 && g < 220 && b < 170) patch++;
  }
  return { edge, patch };
}

async function highlightLocalizedNonManifoldEdge(page: Page, defectList: Locator) {
  const edge = defectList.getByRole("button", { name: "v51996–v51997 · 3 incident faces", exact: true });
  await edge.click();
  await expect(edge).toHaveAttribute("aria-pressed", "true");
  await expect(defectList.getByRole("status")).toHaveText("Highlighting v51996–v51997 and 3 of 3 source triangles.");
  await expect.poll(() => inspectionSnapshot(page)).toEqual({
    pointA: { x: 156, y: 432, z: 0 },
    pointB: { x: 157, y: 432, z: 0 },
    patchPositions: [
      156, 432, 0, 157, 432, 0, 156, 433, 0,
      157, 432, 0, 156, 432, 0, 156, 431, 0,
      156, 432, 0, 157, 432, 0, 156, 432, 1,
    ],
    cameraTarget: { x: expect.closeTo(156.5, 6), y: expect.closeTo(432, 6), z: expect.closeTo(0, 6) },
  });
  await expect.poll(async () => {
    const pixels = await inspectionPixels(page);
    return pixels.edge > 20 && pixels.patch > 100;
  }).toBe(true);
  return edge;
}

async function sourceSnapshot(page: Page, includeAttributes = false): Promise<SourceSnapshot> {
  return page.evaluate(include => {
    const hook = (window as Window & {
      __MATH3D_E2E_MESH_TOPOLOGY_SOURCE__?: (includeAttributes?: boolean) => SourceSnapshot | null;
    }).__MATH3D_E2E_MESH_TOPOLOGY_SOURCE__;
    const result = hook?.(include);
    if (!result) throw new Error("Mesh source snapshot unavailable");
    return result;
  }, includeAttributes);
}

async function openTopologyDiagnostics(page: Page, file: Parameters<Locator["setInputFiles"]>[0], useTriangleSample = false) {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await resetSurfaceAppState(page);
  await page.getByTestId("workspace-nav-mesh").click();
  await page.getByRole("button", { name: "Mesh tools", exact: true }).first().click();
  await page.getByTestId("mesh-workspace-source-summary").getByRole("button", { name: "+ Add" }).click();
  const importPanel = page.getByTestId("mesh-workspace-open-mesh-file");
  await importPanel.getByRole("checkbox", { name: "Weld coincident vertices" }).uncheck();
  if (useTriangleSample) {
    await importPanel.getByText("Fast-load proxy", { exact: true }).click();
    await importPanel.getByRole("radio", { name: "Triangle sample" }).check();
  }
  await page.getByTestId("shared-inspector-tab-diagnostics").click();
  await importPanel.locator('input[type="file"]').setInputFiles(file);
}

test("split-vertex STL comparison is explicit, read-only, and remains historical across weld and Undo", async () => {
  test.setTimeout(150_000);
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp({ MATH3D_E2E: "1" });
    const page = app.page;
    await openTopologyDiagnostics(page, resolve("tests/assets/meshes/basic/03_cube_ascii.stl"));
    const source = page.getByTestId("mesh-topology-indexed-source");
    const interpreted = page.getByTestId("mesh-topology-spatial-weld");
    await expect(source).toContainText(/Vertices 36 · Faces 12/);
    await expect(source).toContainText("Boundary edges 36");
    await expect(interpreted).toContainText("Not computed");
    const before = await sourceSnapshot(page);

    // Keep comparison requests in flight to exercise cancellation deterministically.
    // A real worker is still created, and every other worker runs unchanged.
    await page.evaluate(() => {
      const state = document.documentElement.dataset;
      const RealWorker = window.Worker;
      window.Worker = class extends RealWorker {
        constructor(url: string | URL, options?: WorkerOptions) {
          super(url, options);
          if (!String(url).includes("meshTopologyComparisonWorker")) return;
          if (!state.meshComparisonPaused) return;
          this.postMessage = () => {};
          const terminate = this.terminate.bind(this);
          this.terminate = () => {
            state.meshComparisonTerminations = String(Number(state.meshComparisonTerminations ?? 0) + 1);
            terminate();
          };
        }
      };
      state.meshComparisonPaused = "true";
    });
    const compare = page.getByTestId("mesh-topology-request-comparison");
    const tolerance = page.getByTestId("mesh-topology-comparison-tolerance");
    const panel = page.getByTestId("mesh-topology-interpretations");
    const terminations = () => page.locator("html").getAttribute("data-mesh-comparison-terminations");
    await compare.click();
    await expect(panel.getByRole("status")).toHaveText("Comparing topology…");
    await panel.getByRole("button", { name: "Cancel comparison" }).click();
    await expect(panel.getByRole("status")).toHaveText("Comparison cancelled.");
    await expect.poll(terminations).toBe("1");
    await expect(interpreted).toContainText("Not computed");

    await compare.click();
    await tolerance.fill("0");
    await expect(compare).toBeEnabled();
    await expect.poll(terminations).toBe("2");
    await expect(interpreted).toContainText("Not computed");
    expect(await sourceSnapshot(page)).toEqual(before);
    await page.evaluate(() => { delete document.documentElement.dataset.meshComparisonPaused; });
    await tolerance.fill("0.000001");
    await compare.click();
    await expect(interpreted).toContainText("Method position-distance · tolerance 0.000001");
    await expect(interpreted).toContainText(/Vertices 8 · Faces 12/);
    await expect(interpreted).toContainText("Boundary edges 0");
    expect(await sourceSnapshot(page)).toEqual(before);

    await page.getByRole("button", { name: "Weld and replace active mesh" }).click();
    await expect(source).toContainText(/Vertices 24 · Faces 12/);
    await expect(source).toContainText("Boundary edges 24");
    await expect(interpreted).toContainText("Historical interpretation");
    const welded = await sourceSnapshot(page);
    expect(welded.id).toBe(before.id);
    expect(welded.revision).toBeGreaterThan(before.revision);
    expect(welded.checksum).not.toBe(before.checksum);

    const controls = freezeControls(page);
    const savedWeld = await controls.save();
    const weldedEntry = savedWeld.workspace.entries.find((entry: any) => entry.module === "mesh" && entry.expected.id === before.id);
    expect(weldedEntry?.expected.revision).toBe(welded.revision);
    const weldCommand = weldedEntry?.replay?.payload?.transactions?.flatMap((transaction: any) => transaction.commands)
      .find((command: any) => command.command.type === "mesh.resource.commit" && command.command.payload.parameters.traceOperation === "mesh-op:weld");
    expect(weldCommand?.command.payload.parameters).toMatchObject({
      destination: "replace", method: "seam-preserving-vertex-weld", tolerance: 1e-4,
      source: { documentId: before.id, revision: before.revision, structuralHash: before.structuralHash, resourceChecksum: before.checksum },
      result: { documentId: welded.id, revision: welded.revision, structuralHash: welded.structuralHash, resourceChecksum: welded.checksum },
    });
    await controls.hide();

    await page.getByTestId("mesh-undo-weld").click();
    await expect(source).toContainText(/Vertices 36 · Faces 12/);
    await expect(source).toContainText("Boundary edges 36");
    const undone = await sourceSnapshot(page);
    expect(undone.id).toBe(before.id);
    expect(undone.revision).toBeGreaterThan(welded.revision);
    expect(undone.checksum).toBe(before.checksum);
    expect(undone.selection).toEqual(before.selection);
    expect(undone.positions).toEqual(before.positions);
    expect(undone.indices).toEqual(before.indices);
    await expect(interpreted).toContainText("Historical interpretation");

    const savedUndo = await controls.save();
    const undoneEntry = savedUndo.workspace.entries.find((entry: any) => entry.module === "mesh" && entry.expected.id === before.id);
    expect(undoneEntry?.replay?.payload?.cursor).toBe(0);
    const undoneWeldCommand = undoneEntry?.replay?.payload?.transactions?.flatMap((transaction: any) => transaction.commands)
      .find((command: any) => command.command.type === "mesh.resource.commit" && command.command.payload.parameters.traceOperation === "mesh-op:weld");
    expect(undoneWeldCommand?.command.payload.parameters).toEqual(weldCommand.command.payload.parameters);
  } finally {
    await closeSurfaceApp(app);
  }
});

function nonManifoldPly(tileCount: number, layout: "repeated" | "localized" = "repeated") {
  // Each separated tile has three incident faces on one edge and a fourth
  // face whose edge joins the same edge only at a positive tolerance.
  const positions = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, 1 / 32], [1, 0, 1 / 32], [1, 0, 1]];
  const triangles = [[0, 1, 2], [1, 0, 3], [0, 1, 4], [6, 5, 7]];
  const tetraPositions = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const tetraTriangles = [[0, 2, 1], [0, 1, 3], [0, 3, 2], [1, 2, 3]];
  const vertexCount = layout === "repeated" ? tileCount * positions.length : (tileCount - 1) * tetraPositions.length + positions.length;
  const header = Buffer.from([
    "ply", "format binary_little_endian 1.0", `element vertex ${vertexCount}`,
    "property float x", "property float y", "property float z", `element face ${tileCount * triangles.length}`,
    "property list uchar int vertex_indices", "end_header", "",
  ].join("\n"));
  const vertices = Buffer.alloc(vertexCount * 12);
  const faces = Buffer.alloc(tileCount * triangles.length * 13);
  let vertexOffset = 0;
  let faceOffset = 0;
  for (let tile = 0; tile < tileCount; tile++) {
    const isTetrahedron = layout === "localized" && tile !== tileCount - 1;
    const vertexBase = vertexOffset / 12;
    for (const [x, y, z] of isTetrahedron ? tetraPositions : positions) {
      vertexOffset = vertices.writeFloatLE(x + (tile % 120) * 4, vertexOffset);
      vertexOffset = vertices.writeFloatLE(y + Math.floor(tile / 120) * 4, vertexOffset);
      vertexOffset = vertices.writeFloatLE(z, vertexOffset);
    }
    for (const triangle of isTetrahedron ? tetraTriangles : triangles) {
      faceOffset = faces.writeUInt8(3, faceOffset);
      for (const index of triangle) {
        faceOffset = faces.writeInt32LE(vertexBase + index, faceOffset);
      }
    }
  }
  return { name: "large-nonmanifold.ply", mimeType: "application/octet-stream", buffer: Buffer.concat([header, vertices, faces]) };
}

type ObservedComparison = {
  tolerance: number;
  vertices: number;
  faces: number;
  terminated: boolean;
  deliver?: () => void;
};
type TracedComparisonWindow = Window & { meshComparisonTrace?: ObservedComparison[] };

async function holdComparisonReplies(page: Page) {
  await page.evaluate(() => {
    const jobs: ObservedComparison[] = [];
    (window as TracedComparisonWindow).meshComparisonTrace = jobs;
    const RealWorker = window.Worker;
    window.Worker = class extends RealWorker {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        if (!String(url).includes("meshTopologyComparisonWorker")) return;
        const post = this.postMessage.bind(this);
        const terminate = this.terminate.bind(this);
        this.postMessage = (data: MeshTopologyComparisonRequest, options?: Transferable[] | StructuredSerializeOptions) => {
          const entry: ObservedComparison = {
            tolerance: data.tolerance,
            vertices: data.positions.length / 3,
            faces: (data.indices?.length ?? data.positions.length / 3) / 3,
            terminated: false,
          };
          jobs.push(entry);
          const deliverToApp = this.onmessage;
          this.onmessage = (event: MessageEvent<MeshTopologyComparisonReply>) => {
            entry.deliver = () => deliverToApp?.call(this, event);
          };
          this.terminate = () => { entry.terminated = true; terminate(); };
          if (Array.isArray(options)) post(data, options);
          else post(data, options);
        };
      }
    };
  });
}

test("rapid tolerance changes cancel full-size nonmanifold comparisons and publish only the latest result", async () => {
  test.setTimeout(240_000);
  const app = await launchSurfaceApp({ MATH3D_E2E: "1" });
  try {
    const { page } = app;
    await openTopologyDiagnostics(page, nonManifoldPly(12_000));
    const indexed = page.getByTestId("mesh-topology-indexed-source");
    const interpreted = page.getByTestId("mesh-topology-spatial-weld");
    const compare = page.getByTestId("mesh-topology-request-comparison");
    const tolerance = page.getByTestId("mesh-topology-comparison-tolerance");
    await expect(indexed).toContainText("Vertices 96000 · Faces 48000", { timeout: 60_000 });
    await expect(indexed).toContainText("Non-manifold edges 12000 · Components 24000");
    const before = await sourceSnapshot(page);
    expect(before.indices).toHaveLength(48_000 * 3);

    await holdComparisonReplies(page);
    const trace = () => page.evaluate(() => (window as TracedComparisonWindow).meshComparisonTrace!.map(
      ({ tolerance, vertices, faces, terminated, deliver }) => ({ tolerance, vertices, faces, terminated, ready: !!deliver }),
    ));
    const deliver = (index: number) => page.evaluate(index =>
      (window as TracedComparisonWindow).meshComparisonTrace![index].deliver!(), index);

    const tinyTolerance = Number.MIN_VALUE;
    await tolerance.fill(String(tinyTolerance));
    await compare.click();
    // Let a genuine old result finish computing but hold its renderer callback.
    await expect.poll(async () => (await trace())[0]?.ready, { timeout: 20_000 }).toBe(true);
    for (const value of ["0.001", "0.01", "0.0625"]) {
      await tolerance.fill(value);
      await compare.click();
    }
    await expect.poll(async () => (await trace()).map(job => [job.tolerance, job.terminated])).toEqual([
      [tinyTolerance, true], [0.001, true], [0.01, true], [0.0625, false],
    ]);
    expect((await trace()).every(job => job.vertices === 96_000 && job.faces === 48_000)).toBe(true);
    // A reply already buffered for the renderer must not surface after cancellation.
    await deliver(0);
    await expect(interpreted).toContainText("Not computed");
    await expect.poll(async () => (await trace())[3]?.ready, { timeout: 20_000 }).toBe(true);
    await deliver(3);
    await expect(interpreted).toContainText("Method position-distance · tolerance 0.0625");
    await expect(interpreted).toContainText("Vertices 72000 · Faces 48000");
    await expect(interpreted).toContainText("Non-manifold edges 12000 · Components 12000");
    await expect(interpreted).toContainText("Merged vertices 24000 · Collapsed faces 0");
    await expect.poll(async () => (await trace())[3]?.terminated).toBe(true);
    expect(await sourceSnapshot(page)).toEqual(before);
  } finally {
    await closeSurfaceApp(app);
  }
});

for (const fixture of [
  { layout: "repeated", indexed: { vertices: 104_000, boundaries: 117_000, defects: 13_000, components: 26_000 },
    welded: { vertices: 78_000, boundaries: 104_000, components: 13_000, merged: 26_000 },
    cluster: { faces: 396, boundaries: 742, defects: 54, components: 745 } },
  { layout: "localized", indexed: { vertices: 52_004, boundaries: 9, defects: 1, components: 13_001 },
    welded: { vertices: 52_002, boundaries: 8, components: 13_000, merged: 2 },
    cluster: { faces: 150, boundaries: 450, defects: 0, components: 950 } },
] as const) {
  test(`fast preview and full topology remain separate for 52,000 faces with ${fixture.layout} nonmanifold defects`, async () => {
    test.setTimeout(240_000);
    const app = await launchSurfaceApp({ MATH3D_E2E: "1" });
    try {
      const { page } = app;
      await openTopologyDiagnostics(page, nonManifoldPly(13_000, fixture.layout), true);
      const scope = page.getByTestId("mesh-topology-fast-preview-scope");
      const previewIndexed = page.getByTestId("mesh-topology-indexed-source");
      const previewWelded = page.getByTestId("mesh-topology-spatial-weld");
      const fullIndexed = page.getByTestId("mesh-topology-full-indexed-source");
      const fullWelded = page.getByTestId("mesh-topology-full-spatial-weld");
      const previewButton = page.getByTestId("mesh-topology-request-comparison");
      const fullButton = page.getByTestId("mesh-topology-request-full-comparison");
      await expect(scope).toContainText("Triangle sample");
      const coverage = async (previewFaceCount: number) => page.evaluate(count => {
        return `${count.toLocaleString()} preview faces · ${(52_000).toLocaleString()} full-mesh faces`;
      }, previewFaceCount);
      await expect(scope).toContainText(await coverage(1_000));
      await expect(scope).toContainText("Preview findings apply only to the preview");
      await expect(previewIndexed).toContainText("Indexed preview");
      await expect(previewIndexed).toContainText("Vertices 3000 · Faces 1000");
      await expect(previewIndexed).toContainText("Boundary edges 3000");
      await expect(previewIndexed).toContainText("Non-manifold edges 0 · Components 1000");
      await expect(fullIndexed).toContainText("Not computed");
      const before = await sourceSnapshot(page);

      await page.getByTestId("mesh-topology-comparison-tolerance").fill("0.0625");
      await previewButton.click();
      await expect(previewWelded).toContainText("Vertices 3000 · Faces 1000");
      await expect(previewWelded).toContainText("Merged vertices 0 · Collapsed faces 0");
      await expect(fullIndexed).toContainText("Not computed");

      await fullButton.click();
      await expect(fullIndexed).toContainText(`Vertices ${fixture.indexed.vertices} · Faces 52000`, { timeout: 90_000 });
      await expect(fullIndexed).toContainText(`Boundary edges ${fixture.indexed.boundaries}`);
      await expect(fullIndexed).toContainText(`Non-manifold edges ${fixture.indexed.defects} · Components ${fixture.indexed.components}`);
      await expect(fullWelded).toContainText(`Vertices ${fixture.welded.vertices} · Faces 52000`);
      await expect(fullWelded).toContainText(`Boundary edges ${fixture.welded.boundaries}`);
      await expect(fullWelded).toContainText(`Non-manifold edges ${fixture.indexed.defects} · Components ${fixture.welded.components}`);
      await expect(fullWelded).toContainText(`Merged vertices ${fixture.welded.merged} · Collapsed faces 0`);
      await expect(previewWelded).toContainText("Vertices 3000 · Faces 1000");
      await expect(scope).toContainText(await coverage(1_000));
      const defectList = page.getByTestId("mesh-topology-full-defects");
      await defectList.locator("summary").click();
      const edgeRows = defectList.getByRole("button", { name: /incident faces$/ });
      await expect(edgeRows).toHaveCount(fixture.layout === "repeated" ? 32 : 1);
      if (fixture.layout === "repeated") {
        const countLabel = await page.evaluate(() => `Showing 32 of ${(13_000).toLocaleString()} full-mesh edges.`);
        await expect(defectList).toContainText(countLabel);
        await expect(edgeRows.last()).toHaveText("v248–v249 · 3 incident faces");
      } else {
        const edge = await highlightLocalizedNonManifoldEdge(page, defectList);
        await defectList.getByRole("button", { name: "Clear highlight" }).click();
        await expect.poll(() => inspectionSnapshot(page)).toBeNull();
        await expect.poll(() => inspectionPixels(page)).toEqual({ edge: 0, patch: 0 });
        await edge.click();
      }
      expect(await sourceSnapshot(page)).toEqual(before);

      await page.getByTestId("mesh-workspace-open-mesh-file").getByRole("radio", { name: "Connected proxy" }).check();
      await expect(scope).toContainText("Connected cluster approximation");
      await expect(scope).toContainText(await coverage(fixture.cluster.faces));
      await expect(previewWelded).toContainText("Historical interpretation");
      await expect(fullWelded).not.toContainText("Historical interpretation");
      await previewButton.click();
      await expect(previewWelded).toContainText(`Vertices 1250 · Faces ${fixture.cluster.faces}`);
      await expect(previewWelded).toContainText(`Boundary edges ${fixture.cluster.boundaries}`);
      await expect(previewWelded).toContainText(`Non-manifold edges ${fixture.cluster.defects} · Components ${fixture.cluster.components}`);
      await expect(page.getByTestId("mesh-topology-active-defects")).toHaveCount(0);
      await expect(fullIndexed).toContainText(`Non-manifold edges ${fixture.indexed.defects} · Components ${fixture.indexed.components}`);
      expect(await sourceSnapshot(page)).toEqual(before);
      await page.getByTestId("mesh-topology-comparison-tolerance").fill("0");
      await expect(fullWelded).toContainText("Historical interpretation");
      await expect(fullIndexed).not.toContainText("Historical full-mesh counts");
      if (fixture.layout === "localized") {
        await expect(edgeRows.first()).toHaveAttribute("aria-pressed", "true");
        const fileInput = page.getByTestId("mesh-workspace-open-mesh-file").locator('input[type="file"]');
        await fileInput.setInputFiles(resolve("tests/assets/meshes/basic/03_cube_ascii.stl"));
        await expect(previewIndexed).toContainText("Vertices 36 · Faces 12");
        await expect(defectList).toHaveCount(0);
        await expect.poll(() => inspectionSnapshot(page)).toBeNull();
      }
    } finally {
      await closeSurfaceApp(app);
    }
  });
}
