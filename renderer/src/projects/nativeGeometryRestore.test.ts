import { describe, expect, it } from "vitest";
import { createGeometryDocument, geometryDocumentFromSceneDocument, createMath3DProject, createMixedWorkspaceDocument, SAGE_LOCUS_GEOMETRY_EXTENSION } from "@math3d/core";
import { geometryEditorSeed, geometrySourceFromEditor, geometryDisplayFromEditor, kernelGeometrySceneEditable, projectConstructionsEditable, retainConstructionSource, LIVE_GEOMETRY_CONSTRUCTIONS, GEOMETRY_DATASET_MESH_OBJECTS } from "./nativeGeometryRestore";
import { inspectProjectCompatibility } from "./projectTransfer";
import { GeometryDocumentAdapter } from "../geometry/geometryDocumentAdapter";
import { decodeGeometryMeshTrace, encodeGeometryMeshTrace } from "../geometry/geometryMeshTraceCodec";
import { GeometryMeshTraceMap } from "../geometry/geometryMeshTraceMap";
import { parseMath3DProject, serializeMath3DProject, type GeometryDocument } from "@math3d/core";
import { restoreViewer, viewerEdit } from "../geometry/viewportEdit";
import { restoreGeometryStudy } from "../geometry/geometryStudy";
import { SAVE_STUDY_COPY, restoreCopyHistory, saveCopyHistory, type DetachedMeshSnapshot } from "../studies/detachedCopyHistory";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
const fixture = (id = "project-geometry") => geometryDocumentFromSceneDocument({ id, title: "Saved construction", createdAt: 0, updatedAt: 0, objects: [{ id: "box", type: "box", name: "Research box", params: { width: 2, height: 3, depth: 4 }, visible: true, material: { color: 0x3366ff, opacity: 1 }, transform: { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } } }], extensions: { [LIVE_GEOMETRY_CONSTRUCTIONS]: [{ id: "center", type: "object-centroid", sourceKind: "object", sourceObjectId: "box", dependent: true }], "research.extra": { retained: 7 } } });
const workspace = (document = fixture()) => createMixedWorkspaceDocument({ entries: [{ module: "geometry", checkpoint: document, expected: document.identity, replay: null }], activeDocumentIds: [document.identity.id], constructions: [{ kind: "scene-script", source: "box = box(2, 3, 4)", normalizedSceneScript: "box = box(2, 3, 4)" }], results: [], relations: [], artifacts: [], committedSelection: null });
describe("native Geometry project restore", () => {
  it("recovers a detached insertion and a pending redo through two project saves", () => {
    const base = fixture(), objects = geometryEditorSeed(base).objects;
    const item = (id: string) => ({ id, name: id, mesh: {
      label: id, positions: new Float32Array([0,0,0, 1,0,0, 0,1,0]), indices: new Uint32Array([0,1,2]),
      uvs: new Float32Array([0,0, 1,0, 0,1]), source: { kind: "detachedMesh" as const },
    } });
    const encode = (mesh: SurfaceMeshData) => ({ label: mesh.label, source: mesh.source,
      positions: Array.from(mesh.positions), indices: Array.from(mesh.indices!), uvs: Array.from(mesh.uvs!) });
    const source = item("input"), copy = item("branch");
    copy.mesh.positions[3] = 2;
    const step = viewerEdit({ objects, datasets: [source], selectedObjectId: source.id, camera: null },
      { objects, datasets: [copy, source], selectedObjectId: copy.id }, SAVE_STUDY_COPY, copy.name);
    function reopen(command: typeof step, undone: boolean, current: typeof source[]) {
      const detachedCopy = saveCopyHistory(command, undone, objects, current, encode)!;
      expect(!!detachedCopy.redo).toBe(undone);
      const doc = createGeometryDocument({ source: { ...base.source, extensions: { ...base.source.extensions,
        [GEOMETRY_DATASET_MESH_OBJECTS]: current.map(d => ({ ...d, mesh: encode(d.mesh) })) } },
        display: { ...base.display, study: JSON.parse(JSON.stringify({
          schema: "math3d.geometry-study/v1", viewerStudies: { detachedCopy },
        })) } });
      const project = createMath3DProject(workspace(doc), { stableKey: "copy-reopen" });
      const saved = parseMath3DProject(serializeMath3DProject(project)).workspace.entries[0].checkpoint as GeometryDocument;
      const seed = geometryEditorSeed(saved), studies = restoreGeometryStudy(saved.display.study)!.viewerStudies;
      const decode = (id: string, mesh: DetachedMeshSnapshot) => ({
        ...item(id), mesh: { ...item(id).mesh, positions: Float32Array.from(mesh.positions),
          indices: Uint32Array.from(mesh.indices!), uvs: Float32Array.from(mesh.uvs!) },
      });
      const datasets = seed.datasetMeshObjects.map(d => decode(d.id, d.mesh));
      const result = restoreCopyHistory(studies, seed.objects, datasets, encode, decode)!;
      expect(result.undone).toBe(undone);
      expect(restoreCopyHistory(studies, seed.objects, [...datasets, item("extra")], encode, decode)).toBeNull();
      if (detachedCopy.redo) {
        detachedCopy.redo.indices![0] = 100;
        expect(restoreCopyHistory({ detachedCopy }, objects, datasets, encode, decode)).toBeNull();
      }
      return { ...result, datasets };
    }
    const first = reopen(step, false, [copy, source]);
    expect(() => restoreViewer(first.step, "before", objects, first.datasets, new Set(["branch"]), [])).toThrow();
    const undo = restoreViewer(first.step, "before", objects, first.datasets, new Set(), []);
    expect(undo.datasets).toEqual([source]);
    expect(undo.selectedObjectId).toBe("input");
    const second = reopen(first.step, true, undo.datasets);
    const redo = restoreViewer(second.step, "after", objects, second.datasets, new Set(), []);
    expect(redo.selectedObjectId).toBe("branch");
    expect(redo.datasets).toEqual([copy, source]);
    expect(redo.datasets[1]).toBe(second.datasets[0]);
    expect(redo.objects).toEqual(objects);
    expect(restoreViewer(second.step, "before", objects, redo.datasets, new Set(), []).datasets).toEqual([source]);
  });
  it("limits standalone Kernel restore to self-contained primitive scenes", () => {
    const projectScene = fixture();
    const primitiveScene = createGeometryDocument({
      source: { ...projectScene.source, extensions: { [LIVE_GEOMETRY_CONSTRUCTIONS]: [] } },
    });
    expect(kernelGeometrySceneEditable(primitiveScene)).toBe(true);
    expect(kernelGeometrySceneEditable(projectScene)).toBe(false);
    const meshScene = createGeometryDocument({ source: { ...primitiveScene.source, extensions: {
      [GEOMETRY_DATASET_MESH_OBJECTS]: [{ id: "mesh", mesh: { positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2] } }],
    } } });
    expect(geometryEditorSeed(meshScene).datasetMeshObjects).toHaveLength(1);
    expect(kernelGeometrySceneEditable(meshScene)).toBe(false);
  });
  it("supports procedural Geometry and recorded construction state without a Graph", () => {
    const doc = fixture(), seed = geometryEditorSeed(doc);
    expect(seed.objects[0].params.width).toBe(2); expect(seed.constructions[0].sourceObjectId).toBe("box");
    expect(inspectProjectCompatibility(createMath3DProject(workspace(), { stableKey: "geometry-only" })).canOpenWorkspace).toBe(true);
    expect(projectConstructionsEditable(workspace())).toBe(true);
    const source = { nodes: [{ id: "a", x: 1 }], checkDefs: [], custom: "retained" }, normalized = { nodes: source.nodes, checkDefs: [], selectedNodeId: "a" };
    expect(retainConstructionSource(source, normalized, normalized)).toEqual(source);
    expect(retainConstructionSource(source, normalized, { ...normalized, nodes: [{ id: "a", x: 2 }] })).toMatchObject({ custom: "retained", nodes: [{ id: "a", x: 2 }] });
    expect(geometrySourceFromEditor(doc, doc)).toEqual(doc.source);
    const enriched = createGeometryDocument({ source: { ...doc.source, extensions: { ...doc.source.extensions, [LIVE_GEOMETRY_CONSTRUCTIONS]: [{ ...(doc.source.extensions[LIVE_GEOMETRY_CONSTRUCTIONS] as any[])[0], sourceRevision: 0, sourceTopologySignature: "viewer-cache" }] } } });
    expect(geometrySourceFromEditor(doc, enriched)).toEqual(doc.source);
    expect(geometryDisplayFromEditor(doc, doc)).toEqual(doc.display);
  });
  it("preserves identities and opaque mathematical inputs through edits and replay", () => {
    const doc = fixture(), adapter = new GeometryDocumentAdapter(doc);
    const source = { ...doc.source, objects: [{ ...doc.source.objects[0], params: { ...doc.source.objects[0].params, width: 5 } }] };
    const live = createGeometryDocument({ source }); adapter.commitSource(geometrySourceFromEditor(doc, live));
    expect(adapter.document().identity.id).toBe(doc.identity.id); expect(adapter.document().source.extensions["research.extra"]).toEqual({ retained: 7 });
    expect(adapter.document().source.extensions[LIVE_GEOMETRY_CONSTRUCTIONS]).toEqual(doc.source.extensions[LIVE_GEOMETRY_CONSTRUCTIONS]);
    expect(GeometryDocumentAdapter.restore(adapter.exportReplay()).document()).toEqual(adapter.document());
  });
  it("restores linked Mesh representations and updates their bytes on Project save", () => {
    const mesh = { label: "Face", positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2], source: { kind: "detachedMesh" } };
    const source = { id: "source", name: "Source", mesh, material: { color: 0x8aa4ff, opacity: 1 } };
    const result = { id: "result", name: "Face region", mesh, material: { color: 0x8aa4ff, opacity: 1 },
      derivedRegion: { sourceObjectId: "source", faceIndices: [0], sourceRevision: 2, status: "linked" } };
    const base = fixture();
    const saved = createGeometryDocument({ source: { ...base.source,
      extensions: { ...base.source.extensions, [GEOMETRY_DATASET_MESH_OBJECTS]: [source, result] } } });
    expect(geometryEditorSeed(saved).datasetMeshObjects).toEqual([source, result]);
    expect(geometryEditorSeed(saved).datasetRevisions.source).toBe(2);
    const normalized = createGeometryDocument({ source: { ...saved.source, extensions: { ...saved.source.extensions,
      [GEOMETRY_DATASET_MESH_OBJECTS]: [source, result].map((item) => ({ ...item,
        material: { color: 0x8aa4ff, opacity: 1, roughness: 0.3, metalness: 0.1 },
        showLabel: false,
        promotion: null, restoredGeometryPreset: null, sourceSelectionOverlay: null,
        derivedRegion: "derivedRegion" in item ? item.derivedRegion : null })) } } });
    expect(geometrySourceFromEditor(saved, normalized).extensions[GEOMETRY_DATASET_MESH_OBJECTS])
      .toEqual([source, result]);
    const changed = { ...source, mesh: { ...mesh, positions: [0, 0, 0, 2, 0, 0, 0, 1, 0] } };
    const live = createGeometryDocument({ source: { ...saved.source,
      extensions: { ...saved.source.extensions, [GEOMETRY_DATASET_MESH_OBJECTS]: [changed, result] } } });
    const adapter = new GeometryDocumentAdapter(saved);
    adapter.commitSource(geometrySourceFromEditor(saved, live));
    expect(GeometryDocumentAdapter.restore(adapter.exportReplay()).document().source.extensions[GEOMETRY_DATASET_MESH_OBJECTS])
      .toEqual([changed, result]);
  });
  it("preserves a legacy mesh trace when an unchanged editor snapshot uses compact storage", () => {
    const trace = new GeometryMeshTraceMap();
    for (let index = 0; index < 64; index++) {
      trace.link({
        geometry: { geometryId: "sphere", kind: "vertex", index },
        mesh: { meshId: "editable-sphere", kind: "vertex", index },
        provenance: { operation: "Split edge", timestamp: 1, id: `split:${index}`, params: { ratio: 0.5 } },
      });
    }
    const snapshot = trace.toSnapshot();
    const encoded = encodeGeometryMeshTrace(snapshot);
    expect(encoded.length).toBeLessThan(JSON.stringify(snapshot).length);
    expect(decodeGeometryMeshTrace(encoded)).toEqual(snapshot);
    const source = fixture().source;
    const mesh = { positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2] };
    const extensions = (traceMap: typeof snapshot | string) => ({
      ...source.extensions,
      [GEOMETRY_DATASET_MESH_OBJECTS]: [{ id: "editable-sphere", mesh, promotion: { traceMap } }],
    });
    const saved = createGeometryDocument({ source: { ...source, extensions: extensions(snapshot) } });
    const editor = createGeometryDocument({ source: { ...source, extensions: extensions(encoded) } });
    expect(geometrySourceFromEditor(saved, editor)).toEqual(saved.source);
  });
  it("refuses malformed Mesh extension data without changing saved Project evidence", () => {
    const base = fixture();
    const malformed = createGeometryDocument({ source: { ...base.source,
      extensions: { ...base.source.extensions, [GEOMETRY_DATASET_MESH_OBJECTS]: [
        { id: "broken", mesh: { positions: [0, 0, 0], indices: [0, 1, 2] } },
      ] } } });
    expect(() => geometryEditorSeed(malformed)).toThrow("Unsupported Geometry mesh representation state");
    expect(inspectProjectCompatibility(createMath3DProject(workspace(malformed), { stableKey: "bad-geometry-mesh" })).canOpenWorkspace).toBe(false);
    expect(malformed.source.extensions[GEOMETRY_DATASET_MESH_OBJECTS]).toHaveLength(1);
  });
  it("keeps explicit mesh generations and refuses invalid saved frames or lineage", () => {
    const base = fixture(), mesh = { positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2] };
    const source = { id: "source", mesh, sourceRevision: 4 };
    const result = { id: "result", mesh, derivedRegion: { sourceObjectId: "source", faceIndices: [0], sourceRevision: 3, status: "linked" } };
    const withObjects = (objects: unknown[]) => createGeometryDocument({ source: { ...base.source,
      extensions: { ...base.source.extensions, [GEOMETRY_DATASET_MESH_OBJECTS]: objects } } });
    expect(geometryEditorSeed(withObjects([source, result])).datasetRevisions.source).toBe(4);
    expect(() => geometryEditorSeed(withObjects([{ ...source, transform: { position: { x: 0, y: 0, z: 0 } } }]))).toThrow("Unsupported Geometry mesh representation state");
    expect(() => geometryEditorSeed(withObjects([{ ...result, derivedRegion: { ...result.derivedRegion, faceIndices: [-1] } }]))).toThrow("Unsupported Geometry mesh representation state");
  });
  it("does not advertise unrelated Geometry payloads or lossy construction normalization", () => {
    const doc = fixture();
    const primitiveCopy = createGeometryDocument({ source: { ...doc.source,
      geometry: { points: [{ id: "a", x: 0, y: 0, z: 0 }] } } });
    expect(() => geometryEditorSeed(primitiveCopy)).toThrow();
    expect(inspectProjectCompatibility(createMath3DProject(workspace(primitiveCopy),
      { stableKey: "primitive-copy" })).reasons).toContain(
      "geometry: this document has verified preview support; its editor state cannot be fully restored by this host adapter.");
    expect(() => geometryEditorSeed(createGeometryDocument({ source: { ...doc.source, extensions: { [LIVE_GEOMETRY_CONSTRUCTIONS]: [{ id: "future", type: "future-construction", sourceKind: "object", sourceObjectId: "box", dependent: true }] } } }))).toThrow();
    expect(projectConstructionsEditable({ ...workspace(), entries: [] })).toBe(false);
  });
  it("classifies a second Geometry document with legacy construction state as preview-only", () => {
    const original = fixture(), promoted = fixture("promoted-qwz");
    const base = workspace(original);
    const withPromotion = createMixedWorkspaceDocument({ ...base,
      entries: [...base.entries, { module: "geometry", checkpoint: promoted,
        expected: promoted.identity, replay: null }],
      activeDocumentIds: [original.identity.id, promoted.identity.id] });
    const compatibility = inspectProjectCompatibility(createMath3DProject(withPromotion,
      { stableKey: "legacy-promotion" }));
    expect(compatibility.canOpenWorkspace).toBe(false);
    expect(compatibility.reasons).toContain("Saved construction/script state has preview support; the active editor adapters do not restore it.");
    expect(projectConstructionsEditable({ ...withPromotion, constructions: [] })).toBe(true);
  });
  it("does not assign a procedural scene script to an independent Sage locus Geometry", () => {
    const original = fixture(), base = workspace(original);
    const locus = createGeometryDocument({ source: { ...original.source, geometry: null,
      objects: [], surfaces: [], constructions: [], relationships: [],
      extensions: { [SAGE_LOCUS_GEOMETRY_EXTENSION]: { sceneHash: "pinned" } } } });
    const withLocus = createMixedWorkspaceDocument({ ...base,
      entries: [...base.entries, { module: "geometry", checkpoint: locus,
        expected: locus.identity, replay: null }] });
    expect(projectConstructionsEditable(withLocus)).toBe(true);
    const withProceduralTarget = createGeometryDocument({ source: { ...locus.source,
      objects: original.source.objects } });
    expect(projectConstructionsEditable(createMixedWorkspaceDocument({ ...base,
      entries: [...base.entries, { module: "geometry", checkpoint: withProceduralTarget,
        expected: withProceduralTarget.identity, replay: null }] }))).toBe(false);
  });
  it("restores a bounded independent quantum primitive copy beside procedural constructions", () => {
    const original = fixture(), points = Array.from({ length: 600 }, (_, index) =>
      ({ id: `p${index}`, x: index / 100, y: 0, z: 0 }));
    const source = { ...original.source, objects: [], geometry: { points },
      extensions: { "quantum.promotion/v1": { conversion: "geometry",
        sceneFingerprint: "a".repeat(64), runId: "run", resultSha256: "b".repeat(64) } } };
    const promoted = createGeometryDocument({ source });
    const base = workspace(original);
    const withPromotion = createMixedWorkspaceDocument({ ...base,
      entries: [...base.entries, { module: "geometry", checkpoint: promoted,
        expected: promoted.identity, replay: null }] });
    expect(projectConstructionsEditable(withPromotion)).toBe(true);
    expect(inspectProjectCompatibility(createMath3DProject(withPromotion,
      { stableKey: "quantum-primitive-copy" })).canOpenWorkspace).toBe(true);
    const unqualified = createGeometryDocument({ source: { ...source, extensions: {} } });
    const withoutProvenance = createMixedWorkspaceDocument({ ...base,
      entries: [...base.entries, { module: "geometry", checkpoint: unqualified,
        expected: unqualified.identity, replay: null }] });
    expect(inspectProjectCompatibility(createMath3DProject(withoutProvenance,
      { stableKey: "unqualified-primitive-copy" })).canOpenWorkspace).toBe(false);
  });
});
