import { canonicalJsonStringify, createAnalysisResultEnvelope, createMath3DProject, createMixedWorkspaceDocument, createGraph2DWorkspaceProject, createVolumeDocument, getGraph2DPresetCatalog, Graph2DPointTableStore, instantiateGraph2DPreset, viewerSourceFromDocument } from "../../../packages/core/src/index";
import { MeshDocumentAdapter } from "../../../renderer/src/mesh/meshDocumentAdapter";
import { captureProjectResources, exportProjectPackage, parseProjectPackage, projectResourceInventory } from "../../../renderer/src/projects/projectResources";
import { meshReplayState } from "../../../renderer/src/mesh/meshReplay";
import { VolumeDocumentAdapter } from "../../../renderer/src/volume/volumeDocumentAdapter";
import { buildNativeVolumeDataset } from "../../../renderer/src/projects/nativeVolumeRestore";

export const meshResourceFixture = () => {
  const mesh = (x: number) => ({ label: x === 0 ? "First saved triangle" : "Second saved triangle", source: { kind: "geometryObject" as const, objectId: `fixture-${x}`, transform: { position: { x, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } }, annotation: "retain origin" }, positions: new Float32Array([x,0,0, x+1,0,0, x,1,0]), indices: new Uint32Array([0,1,2]), normals: new Float32Array([0,0,1,0,0,1,0,0,1]), uvs: new Float32Array([0,0,1,0,0,1]) });
  const first = MeshDocumentAdapter.fromMesh(mesh(0)), second = MeshDocumentAdapter.fromMesh(mesh(10));
  first.replaceMesh({ ...first.mesh(), positions: new Float32Array([2,0,0, 3,0,0, 2,1,0]) }, "object-edit", { translation: [2,0,0] });
  first.commitSelection(["mesh-face:0"]);
  const adapters = [first, second], docs = adapters.map((adapter) => adapter.document());
  const result = createAnalysisResultEnvelope({ resultId: "prj15-historical", status: "numerical", provenance: { source: viewerSourceFromDocument(docs[0]!), operation: { type: "mesh.area", algorithm: "fixture", algorithmVersion: "1", parameters: {} }, numericContext: { tolerance: { absolute: 0.001 } }, engine: { name: "historical-offline-engine", version: "1" }, elapsedMs: 1 }, summary: { area: 0.5 }, warnings: [], diagnostics: [], artifacts: [] });
  const project = createMath3DProject(createMixedWorkspaceDocument({ entries: adapters.map((adapter) => { const replay = adapter.replayBundle(); return { module: "mesh", checkpoint: replay.checkpoint.document, expected: adapter.document().identity, replay: { format: "math3d.mesh-replay.v1", payload: replay as never } }; }), activeDocumentIds: docs.map((document) => document.identity.id), constructions: [], results: [result], relations: [], artifacts: [], committedSelection: null }), { title: "Verified Mesh transfer", stableKey: "prj15-transfer" });
  const resources = captureProjectResources(project, (item) => { for (const adapter of adapters) { const bytes = adapter.resources.bytes(item.reference as never); if (bytes) return bytes; } return null; });
  return { project, docs, result, raw: exportProjectPackage(project, resources) };
};
export const disconnectedPatchResourceFixture = () => {
  const quad = [0,0,0, 1,0,0, 1,1,0, 0,1,0];
  const adapter = MeshDocumentAdapter.fromMesh({
    label: "Coincident disconnected patches",
    source: { kind: "geometryObject" as const, objectId: "disconnected-patches", transform: { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } } },
    positions: Float32Array.from([...quad, ...quad]),
    indices: Uint32Array.from([0,1,2, 0,2,3, 4,5,6, 4,6,7]),
  });
  const document = adapter.document(), replay = adapter.replayBundle();
  const project = createMath3DProject(createMixedWorkspaceDocument({
    entries: [{ module: "mesh", checkpoint: replay.checkpoint.document, expected: document.identity, replay: { format: "math3d.mesh-replay.v1", payload: replay as never } }],
    activeDocumentIds: [document.identity.id], constructions: [], results: [], relations: [], artifacts: [], committedSelection: null,
  }), { title: "Disconnected Mesh patches", stableKey: "geometry-mesh-disconnected-patches" });
  const resources = captureProjectResources(project, (item) => adapter.resources.bytes(item.reference as never));
  return { project, document, raw: exportProjectPackage(project, resources) };
};
export const inspectMeshPackage = (raw: string) => {
  const { project, resources } = parseProjectPackage(raw), store = resources.meshStore(project);
  return project.workspace.entries.map((entry) => {
    const state = entry.replay ? meshReplayState(entry.replay.payload as never) : null;
    const document = state?.document ?? entry.checkpoint;
    if (document.format !== "math3d.mesh-document") throw new Error("Expected Mesh fixture.");
    const buffers = store.resolve(document.source.resource)!;
    if (!buffers.indices) throw new Error("Expected indexed Mesh fixture.");
    return { document, selection: state?.committedSelection.entityIds ?? [], positions: [...buffers.positions], indices: [...buffers.indices], normals: [...buffers.normals ?? []], uvs: [...buffers.uvs ?? []], resourceCount: projectResourceInventory(project).length };
  });
};

export const pointResourceFixture = () => {
  const preset = instantiateGraph2DPreset(getGraph2DPresetCatalog().get("piecewise-data-gaps")!, "prj15-browser-data"), store = new Graph2DPointTableStore();
  for (const sidecar of preset.sidecars) store.publish(sidecar.rows);
  const project = createMath3DProject(createGraph2DWorkspaceProject(preset.document), { stableKey: "prj15-browser-data" });
  const resources = captureProjectResources(project, (item) => new TextEncoder().encode(canonicalJsonStringify(store.resolve(item.reference as never)!)));
  return { project, raw: exportProjectPackage(project, resources) };
};

export const scalarVolumeResourceFixture = () => {
  const spatial = { dimensions: [2,2,2] as const, origin: [4,-2,1] as const, spacing: [0.5,2,3] as const, direction: [1,0,0,0,1,0,0,0,1], centering: "cell" as const, coordinateSystem: "RAS", positionUnits: "mm", valueUnits: "density" };
  const docs = [0,1].map((index) => createVolumeDocument({ stableKey: `prj16-${index}`, metadata: { title: index ? "Second measured volume" : "First measured volume" }, source: { representation: "dense-scalar-grid", recipe: { kind: "dense-grid", sourceLabel: `experiment-${index}.raw`, importRef: null, annotation: "retained acquisition" }, spatial: { ...spatial, origin: index ? [10,0,0] : spatial.origin }, dependencies: [], payload: { handle: `prj16-samples-${index}`, byteLength: 32, scalarType: "float32", components: 1 } } }));
  const bytes = docs.map((_, index) => new Uint8Array(new Float32Array([1,2,3,4,5,6,7,8].map((value) => value + 10 * index)).buffer));
  const result = createAnalysisResultEnvelope({ resultId: "prj16-historical", status: "numerical", provenance: { source: viewerSourceFromDocument(docs[0]!), operation: { type: "volume.statistics", algorithm: "fixture", algorithmVersion: "1", parameters: {} }, numericContext: { tolerance: { absolute: 0.001 } }, engine: { name: "historical-offline-engine", version: "1" }, elapsedMs: 1 }, summary: { min: 1 }, warnings: [], diagnostics: [], artifacts: [] });
  const project = createMath3DProject(createMixedWorkspaceDocument({ entries: docs.map((document) => ({ module: "volume", checkpoint: document, expected: document.identity, replay: null })), activeDocumentIds: docs.map((document) => document.identity.id), constructions: [], results: [result], relations: [], artifacts: [], committedSelection: null }), { title: "Measured Volume transfer", stableKey: "prj16-scalar-volumes" });
  const resources = captureProjectResources(project, (item) => bytes[docs.findIndex((document) => document.source.payload!.handle === item.id)] ?? null);
  return { project, docs, result, raw: exportProjectPackage(project, resources) };
};
export const rotatedScalarVolumeResourceFixture = (direction: readonly number[] = [0,-1,0,1,0,0,0,0,1]) => {
  const values = Array.from({ length: 24 }, (_, index) => index < 2 ? 5 : 0);
  const bytes = new Uint8Array(values.length * 4);
  const sampleView = new DataView(bytes.buffer);
  values.forEach((value, index) => sampleView.setFloat32(index * 4, value, true));
  const document = createVolumeDocument({
    stableKey: ["prj16-rotated-volume", direction],
    metadata: { title: "Oriented scalar acquisition", analysisSettings: { analysisThreshold: 1 } },
    source: {
      representation: "dense-scalar-grid", recipe: { kind: "dense-grid", sourceLabel: "oriented-acquisition.raw" },
      spatial: { dimensions: [4,3,2], origin: [10,20,30], spacing: [1,2,3], direction, centering: "cell",
        coordinateSystem: "RAS", positionUnits: "mm", valueUnits: "density" },
      dependencies: [], payload: { handle: "prj16-oriented-samples", byteLength: bytes.length, scalarType: "float32", components: 1 },
    },
  });
  const project = createMath3DProject(createMixedWorkspaceDocument({
    entries: [{ module: "volume", checkpoint: document, expected: document.identity, replay: null }],
    activeDocumentIds: [document.identity.id], constructions: [], results: [], relations: [], artifacts: [], committedSelection: null,
  }), { stableKey: ["prj16-oriented-transfer", direction], title: "Oriented Volume transfer" });
  const resources = captureProjectResources(project, () => bytes);
  return { document, project, values, checksum: resources.sidecars()[0]!.checksum, raw: exportProjectPackage(project, resources) };
};

export const inspectScalarVolumePackage = (raw: string) => {
  const { project, resources } = parseProjectPackage(raw);
  return project.workspace.entries.map((entry) => {
    const adapter = entry.replay ? VolumeDocumentAdapter.fromReplayBundle(entry.replay.payload as never) : new VolumeDocumentAdapter(entry.checkpoint as never);
    const document = adapter.document(), dataset = buildNativeVolumeDataset(document, resources);
    return { document, values: [...dataset.grid.scalars], bytes: [...resources.bytes({ kind: "volume-payload", id: document.source.payload!.handle })!] };
  });
};

import { createGf01LegacyProject } from "../scientific-selection/gf01LegacyProject";
export const mixedLegacyResourceFixture = () => {
  const store = new Graph2DPointTableStore();
  const project = createGf01LegacyProject(store);
  const resources = captureProjectResources(project, item => {
    if (item.kind !== "graph-point-table") throw new Error("Unexpected fixture resource: " + item.kind);
    const rows = store.resolve(item.reference as never);
    if (!rows) throw new Error("Fixture source rows missing: " + item.id);
    return new TextEncoder().encode(canonicalJsonStringify(rows));
  });
  return { project, raw: exportProjectPackage(project, resources) };
};

import { verifyMixedWorkspaceReplay } from "../../../renderer/src/kernel/mixedWorkspaceReplay";
import { readScientificSelectionsFromProject, type Math3DProject } from "../../../packages/core/src/index";
export const readMixedProjectSelections = (project: Math3DProject) =>
  readScientificSelectionsFromProject(project, verifyMixedWorkspaceReplay(project.workspace));
