import { it, expect } from "vitest";
import {
  ATLAS_SURFACES,
  atlasCommand,
  createAtlasReference,
  createAtlasSurfaceDocument,
  prepareNativeSurface,
  previewRingEdit,
  runLanguageCommand,
  surfaceProjection,
  surfaceReceipt,
  verifySurfaceReceipt,
  updateAtlasSurfaceDocument,
  surfaceSnapshot,
  galleryStudies,
  prepareNativeCurve,
  compareSurfaceLandmarks,
  type SurfaceDocument,
} from "@math3d/core";
import { runNativeGeometryStudy } from "@math3d/core/nativeGeometryStudy";
import { SurfaceDocumentAdapter } from "../surfaceAnalysis/surfaceDocumentAdapter";
import { commitRing, exportSurface, resolveSurfaceExport } from "../kernel/surfaceWorkflow";
import { studySnapshot, clearStudies } from "../kernel/studyHistory";

const ring = (R = 3, r = 1) => createAtlasReference("torus", { R, r });
const original = () => createAtlasSurfaceDocument(ring(), "A");
function evaluate(source: string) {
  const result = runLanguageCommand(source);
  if (!result || typeof result !== "object" || !("document" in result))
    throw Error("Expected an analytic chart");
  return result.document as SurfaceDocument;
}
for (const { id } of ATLAS_SURFACES)
  it("L49/50 projects the open " + id + " chart into a fresh session", () => {
    const ref = createAtlasReference(id);
    const doc = createAtlasSurfaceDocument(ref);
    const projection = surfaceProjection(doc);
    expect(compareSurfaceLandmarks(doc)).toMatchObject({ status: "matched", reversed: id === "cone" });
    expect(projection.snapshot).toBe(atlasCommand(ref));
    const native = prepareNativeSurface(doc),
      copy = prepareNativeSurface(evaluate(projection.snapshot!));
    expect(copy.axes).toEqual(native.axes);
    for (const t of [0.125, 0.51, 0.875]) {
      const [u, v] = native.axes.map((a) => a.min + t * (a.max - a.min));
      const a = native.probe([u, v]),
        b = copy.probe([u, v]);
      expect(b.K).toBeCloseTo(a.K!, 10);
      expect(b.area).toBeCloseTo(a.area!, 10);
      expect(b.H).toBeCloseTo((id === "cone" ? -1 : 1) * a.H!, 10);
      a.position!.forEach((x, i) => expect(b.position![i]).toBeCloseTo(x, 10));
    }
    if (id === "cone") expect(projection.loss).toMatch(/reversed/);
  });
it("L51 commits one reviewed action and rejects a conflicting editor, forged preview, changed domain and invalid ring", () => {
  clearStudies();
  const doc = original(),
    adapter = new SurfaceDocumentAdapter(doc);
  const source = atlasCommand(ring(4));
  const a = previewRingEdit(doc, source),
    b = previewRingEdit(doc, atlasCommand(ring(5)));
  expect(() => commitRing(adapter, { ...a, reference: ring(5) })).toThrow();
  for (const bad of [
    source.replace("4+", "3+"),
    source.replace("2 Pi", "1 Pi"),
    source + ";1",
    source.replaceAll("4+", "1+"),
    source.replaceAll("1 Cos", "0 Cos"),
  ])
    expect(() => previewRingEdit(doc, bad)).toThrow();
  expect(studySnapshot()).toHaveLength(0);
  expect(adapter.document()).toEqual(doc);
  const next = commitRing(adapter, a);
  expect(next.identity.id).toBe(doc.identity.id);
  expect(() => commitRing(adapter, b)).toThrow(/changed/);
  expect(() => commitRing(adapter, previewRingEdit(next, source))).toThrow(/No parameter/);
  expect(adapter.replayBundle().cursor).toBe(1);
  expect(studySnapshot()).toHaveLength(1);
  expect(surfaceProjection(next).snapshot).toBe(source);
  expect(surfaceProjection(doc).snapshot).toBe(atlasCommand(ring()));
});
it("L52/54/55 compares the gallery, updated inspector and generic command without guessing a preset", () => {
  const gallery = createAtlasSurfaceDocument(ring(4), "B"),
    edited = updateAtlasSurfaceDocument(original(), ring(4)),
    copy = evaluate(atlasCommand(ring(4)));
  expect(surfaceProjection(copy).reference).toBeUndefined();
  expect(() => previewRingEdit(copy, atlasCommand(ring()))).toThrow();
  const baseline = surfaceReceipt(gallery, "gallery");
  expect(surfaceReceipt(edited, "inspector").fingerprint).toBe(baseline.fingerprint);
  expect(surfaceReceipt(copy, "command").fingerprint).toBe(baseline.fingerprint);
  expect(baseline.ring).toEqual({
    outerK: 1 / 5,
    innerK: -1 / 3,
    area: 16 * Math.PI ** 2,
    volume: 8 * Math.PI ** 2,
  });
  for (const doc of [gallery, edited, copy]) {
    const chart = prepareNativeSurface(doc);
    expect(chart.probe([0, 0]).K).toBeCloseTo(0.2, 12);
    expect(chart.probe([0, Math.PI]).K).toBeCloseTo(-1 / 3, 12);
    expect(chart.probe([0, 0]).area).toBeCloseTo(5, 12);
  }
  expect(verifySurfaceReceipt(gallery, { ...baseline, version: 2 })).toBe(false);
  expect(verifySurfaceReceipt(edited, baseline)).toBe(false);
});
it("L53/56 guards references and replays a cold history including redo, independently of snapshots", () => {
  const doc = original(),
    adapter = new SurfaceDocumentAdapter(doc);
  const before = exportSurface(adapter, "reference"),
    snapshot = exportSurface(adapter, "snapshot");
  expect(resolveSurfaceExport(before, doc).kind).toBe("reference");
  const next = commitRing(adapter, previewRingEdit(doc, atlasCommand(ring(4))));
  expect(() => resolveSurfaceExport(before, next)).toThrow(/stale/);
  expect(resolveSurfaceExport(snapshot)).toEqual({ kind: "snapshot", source: atlasCommand(ring()) });
  adapter.undo();
  const history = exportSurface(adapter, "history");
  const cold = resolveSurfaceExport(history);
  if (cold.kind !== "history") throw Error("Missing history");
  expect(cold.adapter.document()).toEqual(adapter.document());
  expect(cold.adapter.redo().identity.structuralHash).toBe(next.identity.structuralHash);
  expect(adapter.replayBundle().cursor).toBe(0);
  expect(() => resolveSurfaceExport(history.replace('"cursor":0', '"cursor":1'))).toThrow();
});
it("N93 invalidates mesh evidence when the source changes", () => {
  const doc = original(),
    study = runNativeGeometryStudy(doc, { levels: [17] });
  const mesh = surfaceSnapshot(doc, 17, study),
    receipt = surfaceReceipt(doc, "mesh", mesh.source.studyMeshChecksum);
  expect(verifySurfaceReceipt(doc, receipt)).toBe(true);
  const edited = updateAtlasSurfaceDocument(doc, ring(4));
  expect(() => surfaceSnapshot(edited, 17, study)).toThrow(/stale/);
  expect(verifySurfaceReceipt(edited, receipt)).toBe(false);
  expect(
    surfaceProjection({ ...doc, source: { ...doc.source, representation: "mesh-backed" } }).loss,
  ).toMatch(/mesh/);
});
it("N94 checks gallery primitives, gaps, matrix values and topology in clean sessions", () => {
  const values = galleryStudies.map(([, source]) => runLanguageCommand(source));
  expect(values[0]).toMatchObject({
    objects: [
      { shape: "Sphere", size: [2, 2, 2], center: [0, 0, 0] },
      { shape: "Cuboid", size: [1, 1, 2], center: [2.5, 0.5, 1] },
    ],
  });
  const graph = values[1];
  if (!graph || typeof graph !== "object" || !("layers" in graph) || !("expressions" in graph.layers[0]))
    throw Error("Expected curve");
  expect(prepareNativeCurve(graph.layers[0]).probe(0).point).toBeNull();
  expect(values[4]).toMatchObject({
    data: [
      [
        [1, 0],
        [0, 0],
      ],
      [
        [0, 0],
        [0, 0],
      ],
    ],
  });
  expect(values[5]).toMatchObject({ data: [1, 0, 1] });
});
