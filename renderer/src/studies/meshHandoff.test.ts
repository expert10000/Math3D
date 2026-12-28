import { test, expect } from "vitest";
import { BoxGeometry, Matrix4, Vector3 } from "three";
import { handoff, meshFingerprint, compatibleCamera } from "./meshHandoff";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
function example(withUVs = false) {
  const box = new BoxGeometry(2, 3, 4);
  box.applyMatrix4(new Matrix4().makeScale(1.5, 0.5, 2));
  box.rotateZ(Math.PI / 2);
  box.translate(8, 3, 0);
  const mesh: SurfaceMeshData = {
    positions: Float32Array.from(box.attributes.position.array),
    indices: Uint32Array.from(box.index!.array),
    ...(withUVs && { uvs: Float32Array.from(box.attributes.uv.array) }),
    source: { kind: "geometryObject" },
    label: "Box",
  };
  return { id: "box", name: "Box", revision: 4, dataset: false, mesh };
}
test("B44 preserves transformed world coordinates once, identity, winding and independent buffers", () => {
  const src = example(),
    s = handoff(src);
  expect(s.metrics.bounds).toEqual({ min: [7.25, 1.5, -4], max: [8.75, 4.5, 4] });
  expect(s.metrics.signed).toBeCloseTo(36);
  expect(s.metrics.area).toBeCloseTo(81);
  expect(s.mesh.positions).toEqual(src.mesh.positions);
  expect(s.mesh.positions).not.toBe(src.mesh.positions);
  expect(s.mesh.indices).not.toBe(src.mesh.indices);
  expect(s.fingerprint).toBe(meshFingerprint(src.mesh));
  const c = { position: new Vector3(8, 3, 20), target: new Vector3(8, 3, 0), up: new Vector3(0, 1, 0) };
  expect(compatibleCamera(s, c)).toBe(c);
  expect(compatibleCamera(s, { ...c, target: new Vector3(8, 3, 25) })).toBeNull();
  src.mesh.indices!.reverse();
  expect(handoff(src).metrics.signed).toBeCloseTo(-36);
  expect(s.fingerprint).not.toBe(meshFingerprint(src.mesh));
});
test("B44 rejects damaged buffers before invoking the viewer", () => {
  const bad = example();
  bad.mesh.indices![0] = 100;
  expect(() => handoff(bad)).toThrow(/indices/);
});
import { inspectPatch, refine, sampleRefinementDrift } from "./meshRefinement";
test("B45 conforming red and green splits retain shape and complete parent IDs across exact display seams", () => {
  const source = handoff(example()),
    base = inspectPatch(source.mesh);
  expect(base.boundary).toBe(0);
  for (const ring of [false, true]) {
    const r = refine(base, 0, ring);
    expect(r.parents.length).toBe(r.metrics.faces);
    expect(new Set(r.parents).size).toBe(12);
    expect(r.parents.filter((i) => i === 0)).toHaveLength(4);
    expect(r.inspection).toMatchObject({ boundary: 0, nonmanifold: 0, winding: 0, components: 1 });
    expect(r.metrics.area).toBeCloseTo(source.metrics.area);
    expect(r.metrics.signed).toBeCloseTo(source.metrics.signed!);
    expect(r.metrics.bounds).toEqual(source.metrics.bounds);
  }
  expect(source.metrics.faces).toBe(12);
  expect(() => refine(base, 12, false)).toThrow(/existing/);
});
test("B45 splits Geometry Box display seams conformingly and keeps each UV chart", () => {
  const source = handoff(example(true));
  const base = inspectPatch(source.mesh);
  const refined = refine(base, 5, false);
  expect(refined.metrics).toMatchObject({ faces: 18, vertices: 29 });
  expect(base).toMatchObject({ boundary: 0, components: 1 });
  expect(refined.inspection).toMatchObject({ boundary: 0, nonmanifold: 0, winding: 0, components: 1 });
  expect(refined.parents.filter(parent => parent === 5)).toHaveLength(4);
  expect([...base.neighbors[5]].map(neighbor => refined.parents.filter(parent => parent === neighbor).length)).toEqual([2, 2, 2]);
  expect(refined.metrics.area).toBeCloseTo(source.metrics.area);
  expect(refined.metrics.signed).toBeCloseTo(source.metrics.signed!);
  const drift = sampleRefinementDrift(base, refined);
  expect(drift.sourceToPreview).toBeLessThan(32 * Number.EPSILON);
  expect(drift.previewToSource).toBeLessThan(32 * Number.EPSILON);
  expect(drift.nonAlignedChildren).toBe(0);

  const { positions, indices, uvs } = refined.mesh;
  expect(uvs!.slice(0, source.mesh.uvs!.length)).toEqual(source.mesh.uvs);
  const chartsAtMidpoint = new Map<string, Set<string>>();
  refined.parents.forEach((parent, child) => {
    const corners = base.faces[parent];
    for (const vertex of indices!.slice(3 * child, 3 * child + 3)) {
      if (vertex < 24) continue;
      const point = positions.slice(3 * vertex, 3 * vertex + 3);
      const edge = corners.findIndex((a, i) => point.every((x, d) =>
        x === (positions[3 * a + d] + positions[3 * corners[(i + 1) % 3] + d]) / 2));
      expect(edge).toBeGreaterThanOrEqual(0);
      const a = corners[edge], b = corners[(edge + 1) % 3];
      const uv = uvs!.slice(2 * vertex, 2 * vertex + 2);
      expect([...uv]).toEqual([0, 1].map(d => (uvs![2 * a + d] + uvs![2 * b + d]) / 2));
      const charts = chartsAtMidpoint.get(point.join(",")) ?? new Set<string>();
      charts.add(uv.join(","));
      chartsAtMidpoint.set(point.join(","), charts);
    }
  });
  expect(chartsAtMidpoint.size).toBe(3);
  expect([...chartsAtMidpoint.values()].some(charts => charts.size > 1)).toBe(true);
});
test("B45 an open patch has no volume, bad boundaries and degenerate inputs cannot be refined", () => {
  const src = example();
  src.mesh.positions = Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0, 0, 0, 1]);
  const probe = (ix: number[]) => handoff({ ...src, mesh: { ...src.mesh, indices: Uint32Array.from(ix) } });
  const open = probe([0, 1, 2, 1, 3, 2]);
  expect(open.metrics.signed).toBeNull();
  const data = inspectPatch(open.mesh);
  expect(data.boundary).toBe(4);
  expect(refine(data, 1, false).metrics.signed).toBeNull();
  for (const ix of [
    [0, 0, 1],
    [0, 1, 2, 1, 2, 3],
    [0, 1, 2, 2, 1, 3, 2, 1, 4],
  ]) {
    const bad = probe(ix);
    expect(bad.metrics.signed).toBeNull();
    expect(() => refine(inspectPatch(bad.mesh), 0, false)).toThrow(/Repair/);
  }
});
import { readFlow, checkSource, linkedCopy, type FlowRecord } from "./meshFlowProject";
import { GeometryMeshTraceMap } from "../geometry/geometryMeshTraceMap";
test("B46 checkpoints hold a recipe and cameras, reject damaged picks and stale coordinates", () => {
  const src = example(),
    s = handoff(src);
  const record: FlowRecord = {
    version: 1,
    id: s.id,
    fingerprint: s.fingerprint,
    revision: s.revision,
    face: 2,
    ring: true,
    preview: true,
    step: "mesh",
    camera: null,
    meshCamera: { position: { x: 2, y: 4, z: 6 }, target: { x: 0, y: 0, z: 0 }, up: { x: 0, y: 1, z: 0 }, fov: 36 },
  };
  const restored = readFlow(JSON.parse(JSON.stringify({ meshFlow: record })))!;
  expect(restored).toEqual(record);
  expect(JSON.stringify(restored)).not.toContain("indices");
  checkSource(restored, s);
  expect(() => readFlow({ meshFlow: { ...record, meshCamera: {} } })).toThrow();
  expect(() => readFlow({ meshFlow: { ...record, meshCamera: { ...record.meshCamera, fov: 180 } } })).toThrow(/camera/);
  expect(() => readFlow({ meshFlow: { ...record, face: -2 } })).toThrow();
  expect(() => checkSource({ ...record, face: 12 }, s)).toThrow();
  src.mesh.positions[0] += 0.01;
  expect(() => checkSource(restored, handoff(src))).toThrow(/Source changed/);
});
test("B46 all child face mappings survive serialization and stale branches detach", () => {
  const s = handoff(example()),
    patch = refine(inspectPatch(s.mesh), 2, true);
  const copy = linkedCopy(s, patch, "result", false);
  const map = GeometryMeshTraceMap.fromSnapshot(JSON.parse(JSON.stringify(copy.promotion.traceMap)));
  patch.parents.forEach((parent, index) => {
    expect(map.getGeometryFromMesh({ meshId: "result", kind: "face", index })).toEqual([
      { kind: "face", geometryId: s.id, index: parent },
    ]);
  });
  expect(copy.promotion.sourceRevision).toBe(4);
  expect(copy.transform.position).toEqual({ x: 0, y: 0, z: 0 });
  const branch = linkedCopy(s, patch, "branch", true);
  expect(branch.promotion.sourceGeometryId).toBeNull();
  expect(branch.promotion.traceMap).toBeNull();
});

test("repair comparison restores only for the matching native source and refined preview", () => {
  const source = handoff(example());
  const output = refine(inspectPatch(source.mesh), 2, false);
  const previewFingerprint = meshFingerprint(output.mesh);
  const reading = { id: source.id, revision: source.revision, fingerprint: source.fingerprint, previewFingerprint,
    face: 3, parent: output.parents[3], station: 1, wall: "inner" as const, region: "bend" as const,
    distance: 1.25, length: 4, curvature: .5, mean: null };
  const repairComparison = { previous: { ...reading, id: "old tube", distance: 1, length: 3 }, repaired: reading };
  const analysis = { previewId: previewFingerprint, probe: 3, parent: reading.parent, station: reading.station, tube: true, camera: null };
  const record: FlowRecord = { version: 2, id: source.id, revision: source.revision, fingerprint: source.fingerprint,
    face: 2, ring: false, preview: true, step: "analysis", camera: null, meshCamera: null, analysis, repairComparison };
  expect(readFlow(JSON.parse(JSON.stringify({ meshFlow: record })))?.repairComparison).toEqual(repairComparison);
  expect(readFlow({ meshFlow: { ...record, revision: record.revision + 1 } })?.repairComparison).toBeUndefined();
  expect(readFlow({ meshFlow: { ...record, analysis: { ...analysis, previewId: source.fingerprint } } })?.repairComparison).toBeUndefined();
  expect(readFlow({ meshFlow: { ...record, repairComparison: { ...repairComparison,
    repaired: { ...reading, wall: "outer" } } } })?.repairComparison).toBeUndefined();
});
