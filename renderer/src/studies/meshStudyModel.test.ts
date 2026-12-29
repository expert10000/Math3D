import { describe, expect, it } from "vitest";
import { exampleBox } from "@math3d/core";
import { meshReferenceFixture } from "../mesh/meshReportVerification";
import { runMeshStudy, sectionPath } from "./meshStudyModel";

function box() {
  const data = exampleBox();
  return { label: "2 × 3 × 4", positions: Float32Array.from(data.positions), indices: Uint32Array.from(data.indices) };
}

function openBox() {
  const source = box();
  return { ...source, indices: Uint32Array.of(...source.indices.slice(0, 6), ...source.indices.slice(12)) };
}

describe("Indexed mesh study", () => {
  const planarFan = () => ({
    label: "Planar fan and outer crease",
    positions: Float32Array.of(0,0,0, 4,0,0, 0,4,0, 1,1,0, 4,4,2, 9,9,9),
    indices: Uint32Array.of(3,0,1, 3,1,2, 3,2,0, 1,4,2),
    uvs: Float32Array.of(0,0, 1,0, 0,1, .25,.25, 1,1, 0,0),
    normals: Float32Array.of(0,0,1, 0,0,1, 0,0,1, 0,0,1, 1,0,0, 0,0,1),
  });
  const planarEdit = { stage: "edit", operation: "planar-simplify", ring: false, face: 0, vertex: 3 } as const;
  it("retriangulates both sides of a straight crease without moving its rim or UV field", () => {
    const source = {
      label: "Folded fan", positions: Float32Array.of(0, 0, 0, 2, -2, 0, 4, 0, 0, 2, 2, 2, 2, 0, 0),
      indices: Uint32Array.of(4, 0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0),
      uvs: Float32Array.of(0, .5, .5, 0, 1, .5, .5, 1, .5, .5),
    };
    const original = structuredClone(source);
    const request = { ...planarEdit, operation: "crease-simplify", vertex: 4 } as const;
    const result = runMeshStudy({ ...request, source });
    if (result.stage !== "edit") throw Error();
    expect(result).toMatchObject({ risky: false, uvStatus: "preserved", parents: [null, null],
      before: { faces: 4, boundaryEdgeCount: 4, euler: 1 }, after: { faces: 2, boundaryEdgeCount: 4, euler: 1 },
      simplified: { sourceFaces: [0, 1, 2, 3], replacementFaces: [0, 1], crease: { sourceVertices: [0, 2], dihedralDegrees: expect.closeTo(45, 10) } },
    });
    expect(result.after.area).toBeCloseTo(result.before.area, 12);
    expect(result.simplified!.sourceToPreview).toBeLessThan(1e-12);
    expect(result.simplified!.previewToSource).toBeLessThan(1e-12);
    expect(result.output.indices).toEqual(Uint32Array.of(0, 1, 2, 2, 3, 0));
    expect(result.output.uvs).toEqual(original.uvs.slice(0, 8));
    expect(source).toEqual(original);
    source.uvs[8] = .25;
    expect(() => runMeshStudy({ ...request, source })).toThrow(/texture mapping/);
    source.positions[13] = .2;
    expect(() => runMeshStudy({ ...request, source })).toThrow(/single straight crease|crease line/);
  });
  it("simplifies a flat fan while preserving its rim, adjacent crease, UVs and authored normals", () => {
    const source = planarFan();
    const result = runMeshStudy({ ...planarEdit, source });
    if (result.stage !== "edit") throw Error();
    expect(result).toMatchObject({ risky: false, affected: 1, parents: [null, 3], uvStatus: "preserved",
      simplified: { removedVertex: 3, sourceFaces: [0,1,2], replacementFace: 0, rim: [0,1,2] },
      before: { vertices: 6, faces: 4, boundaryEdgeCount: 4, euler: 1 },
      after: { vertices: 5, faces: 2, boundaryEdgeCount: 4, euler: 1 },
      output: { indices: Uint32Array.of(0,1,2, 1,3,2), positions: Float32Array.of(0,0,0, 4,0,0, 0,4,0, 4,4,2, 9,9,9),
        uvs: Float32Array.of(0,0, 1,0, 0,1, 1,1, 0,0), normals: Float32Array.of(0,0,1, 0,0,1, 0,0,1, 1,0,0, 0,0,1) } });
    expect(result.after.area).toBeCloseTo(result.before.area, 12);
    expect(source).toEqual(planarFan());
  });

  it("refuses an open link, a folded fan and non-affine vertex attributes", () => {
    const source = planarFan();
    expect(() => runMeshStudy({ ...planarEdit, source, vertex: 0 })).toThrow(/interior vertex/);
    source.positions[11] = .125;
    expect(() => runMeshStudy({ ...planarEdit, source })).toThrow(/not coplanar/);
    source.positions[11] = 0;
    source.positions[9] = -1;
    expect(() => runMeshStudy({ ...planarEdit, source })).toThrow(/outside/);
    source.positions[9] = 1;
    source.uvs[6] = .5;
    expect(() => runMeshStudy({ ...planarEdit, source })).toThrow(/texture mapping/);
    source.uvs[6] = .25;
    source.normals[9] = 1;
    expect(() => runMeshStudy({ ...planarEdit, source })).toThrow(/normal field/);
  });

  it("retriangulates a convex four-face fan with its sharp neighbor and affine UVs intact", () => {
    const source = { label: "Quad and crease", positions: Float32Array.of(0,0,0, 4,0,0, 4,2,0, 0,2,0, 1,1,0, 4,2,2),
      indices: Uint32Array.of(4,0,1, 4,1,2, 4,2,3, 4,3,0, 2,1,5),
      uvs: Float32Array.of(0,0, 1,0, 1,1, 0,1, .25,.5, 1,1) };
    const original = structuredClone(source);
    const result = runMeshStudy({ ...planarEdit, source, vertex: 4 });
    if (result.stage !== "edit" || !result.simplified) throw Error();
    expect(result).toMatchObject({ risky: false, parents: [null, null, 4], uvStatus: "preserved",
      simplified: { removedVertex: 4, sourceFaces: [0,1,2,3], replacementFaces: [0,1], rim: [0,1,2,3] },
      after: { faces: 3, euler: result.before.euler, boundaryEdgeCount: result.before.boundaryEdgeCount },
      output: { indices: Uint32Array.of(0,1,2, 0,2,3, 2,1,4), uvs: Float32Array.of(0,0, 1,0, 1,1, 0,1, 1,1) } });
    expect(result.after.area).toBeCloseTo(result.before.area, 12);
    expect(result.after.metrics.minimumAngleDeg.min!).toBeGreaterThan(result.before.metrics.minimumAngleDeg.min!);
    expect(result.simplified.sourceToPreview).toBeLessThan(1e-12);
    expect(result.simplified.previewToSource).toBeLessThan(1e-12);
    expect(source).toEqual(original);
    source.uvs[6] = .25;
    expect(() => runMeshStudy({ ...planarEdit, source, vertex: 4 })).toThrow(/texture mapping/);
  });

  it("reuses indexed nonmanifold repair and blocks removal that leaves equal edge directions", () => {
    const source = { label: "Three-face edge", positions: Float32Array.of(-1,0,0, 1,0,0, 0,1,0, 0,-1,0, 0,0,1),
      indices: Uint32Array.of(0,1,2, 1,0,3, 0,1,4), uvs: Float32Array.from({ length: 10 }, (_, i) => i / 10) };
    const original = structuredClone(source);
    const preview = (face: number) => runMeshStudy({ stage: "edit", operation: "nonmanifold", ring: false, source, face });
    expect(preview(1)).toMatchObject({ risky: true, windingRisk: true,
      after: { faces: 2, nonManifoldEdgeCount: 0, windingConflictEdgeCount: 1 } });
    expect(preview(2)).toMatchObject({ risky: false, affected: 1, parents: [0, 1], uvStatus: "preserved",
      before: { faces: 3, nonManifoldEdgeCount: 1 }, after: { faces: 2, nonManifoldEdgeCount: 0, windingConflictEdgeCount: 0 },
      output: { indices: Uint32Array.of(0,1,2, 1,0,3), uvs: original.uvs } });
    expect(source).toEqual(original);
    expect(() => runMeshStudy({ stage: "edit", operation: "nonmanifold", ring: false, source: box(), face: 0 })).toThrow(/shared by three/);
  });

  it("removes only relatively degenerate faces and preserves the retained face map and UVs", () => {
    const source = { label: "Mixed faces", positions: Float32Array.of(0,0,0, 1e-12,0,0, 0,1e-12,0, 2e-12,0,0),
      indices: Uint32Array.of(0,1,3, 0,1,2, 0,0,2), uvs: Float32Array.of(0,0, 1,0, 0,1, .5,.5) };
    const original = structuredClone(source);
    const request = { stage: "edit", operation: "degenerate", ring: false, face: 0 } as const;
    const result = runMeshStudy({ source, ...request });
    expect(result).toMatchObject({ risky: false, affected: 2, parents: [1], uvStatus: "preserved",
      before: { degenerateFaceCount: 2 }, after: { faces: 1, degenerateFaceCount: 0 },
      output: { indices: Uint32Array.of(0,1,2), uvs: source.uvs.slice(0, 6) } });
    expect(source).toEqual(original);
    expect(() => runMeshStudy({ ...request, source: { ...source, indices: source.indices.slice(0, 3) } })).toThrow(/no surface/);
  });

  it("lists original issue ordinals and previews a same-winding duplicate cleanup", () => {
    const source = openBox();
    const original = source.indices.slice();
    source.indices = Uint32Array.of(...original, original[1], original[2], original[0]);
    const result = runMeshStudy({ stage: "issues", source });
    if (result.stage !== "issues") throw Error();
    expect(result.groups.find(group => group.label === "Duplicate faces")).toMatchObject({
      total: 1, items: [{ faces: [10], repair: "duplicate" }],
    });
    expect(result.groups.find(group => group.label === "Boundary loops and chains")).toMatchObject({
      total: 1, items: [{ repair: "cap" }],
    });
    const edit = { stage: "edit", operation: "duplicate", face: 10, ring: false } as const;
    expect(runMeshStudy({ ...edit, source })).toMatchObject({
      affected: 1, risky: false, parents: [0,1,2,3,4,5,6,7,8,9],
      before: { duplicateFaceCount: 1 }, after: { duplicateFaceCount: 0, boundaryEdgeCount: 4 },
    });
    expect(source.indices).toHaveLength(33);
    const reversed = Uint32Array.of(...original, original[2], original[1], original[0]);
    expect(() => runMeshStudy({ ...edit, source: { ...source, indices: reversed } })).toThrow(/opposite winding/);
  });

  it("uses source ordinals after degenerate faces and validates an explicit repair edge", () => {
    const source = { label: "Incidence", positions: Float32Array.of(-1,0,0, 1,0,0, 0,1,0, 0,-1,0, 0,0,1),
      indices: Uint32Array.of(0,0,1, 0,1,2, 1,0,3, 0,1,4) };
    const result = runMeshStudy({ stage: "issues", source });
    if (result.stage !== "issues") throw Error();
    expect(result.groups[0].items).toMatchObject([{ edge: "0-1", faces: [1,2,3], repair: "nonmanifold" }]);
    expect(() => runMeshStudy({ stage: "edit", operation: "nonmanifold", source, ring: false, face: 3,
      issueEdge: "1-2" })).toThrow(/shared by three/);
  });

  it.each([1, 1 / 64, 64])("caps one selected indexed boundary at scale %s as a detached candidate", scale => {
    const source = openBox();
    source.positions = source.positions.map((value, i) => (value + (i % 3 + 1) * 7) * scale);
    const withUV = { ...source, uvs: Float32Array.from({ length: 16 }, (_, i) => i / 16) };
    const original = structuredClone(withUV);
    const result = runMeshStudy({ source: withUV, stage: "edit", operation: "cap", ring: false, face: 3 });
    if (result.stage !== "edit") throw Error();
    expect(result).toMatchObject({
      risky: false, affected: 2, uvStatus: "preserved",
      before: { faces: 10, boundaryEdgeCount: 4, euler: 1, orientedVolume: null },
      after: { faces: 12, boundaryEdgeCount: 0, euler: 2 },
      cap: { loop: { closed: true }, coverage: { complete: true, checkedPairs: 20, count: 0 } },
    });
    expect(result.after.area - result.before.area).toBeCloseTo(6 * scale ** 2, 8);
    expect(result.after.orientedVolume).toBeCloseTo(24 * scale ** 3, 8);
    expect(result.parents).toEqual([0,1,2,3,4,5,6,7,8,9,null,null]);
    expect(result.output.uvs).toEqual(original.uvs);
    expect(withUV).toEqual(original);
    expect(runMeshStudy({ stage: "solid", source: result.output, budget: 1000 }))
      .toMatchObject({ report: { status: "valid", volume: expect.closeTo(24 * scale ** 3, 8) } });
  });

  it("previews an opted-in shallow warped cap with complete crossing coverage", () => {
    const source = { ...openBox(), uvs: Float32Array.from({ length: 16 }, (_, i) => i / 16) };
    source.positions[3 * 7 + 2] += .2;
    const original = structuredClone(source);
    const request = { source, stage: "edit", operation: "cap", ring: false, face: 3 } as const;
    expect(() => runMeshStudy(request)).toThrow(/not planar/);
    const result = runMeshStudy({ ...request, allowShallowCap: true });
    if (result.stage !== "edit") throw Error();
    expect(result).toMatchObject({ risky: false, uvStatus: "preserved", affected: 2,
      after: { faces: 12, boundaryEdgeCount: 0, euler: 2 }, cap: { coverage: { complete: true, count: 0 } },
      parents: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, null, null],
    });
    expect(result.cap?.relativeWarp).toBeGreaterThan(1e-6);
    expect(result.output.positions).toEqual(original.positions);
    expect(result.output.uvs).toEqual(original.uvs);
    expect(source).toEqual(original);
    expect(runMeshStudy({ ...request, allowShallowCap: true, capBudget: 1 })).toMatchObject({ risky: true });
    const crossing = {
      label: source.label,
      positions: Float32Array.of(...source.positions, .25, .375, 3.75, .5, .375, 3.75, .25, .75, 3.75, .3125, .5, 4.35),
      indices: Uint32Array.of(...source.indices, 8, 10, 9, 8, 9, 11, 9, 10, 11, 10, 8, 11),
    };
    const rejected = runMeshStudy({ ...request, source: crossing, allowShallowCap: true });
    expect(rejected).toMatchObject({ risky: true, cap: { coverage: { complete: true, count: expect.any(Number) } } });
    if (rejected.stage !== "edit") throw Error();
    expect(rejected.cap!.coverage.count).toBeGreaterThan(0);
    source.positions[3 * 7 + 2] += 2;
    expect(() => runMeshStudy({ ...request, allowShallowCap: true })).toThrow(/warp exceeds/);
  });

  it("routes a pinched vertex finding to the native two-fan split and keeps face ordinals", () => {
    const source = {
      label: "Pinched tetrahedra",
      positions: Float32Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, -1, 0, 0, 0, -1, 0, 0, 0, -1),
      indices: Uint32Array.of(0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3, 0, 4, 5, 0, 6, 4, 0, 5, 6, 4, 6, 5),
      uvs: Float32Array.from({ length: 14 }, (_, i) => i / 16),
      normals: Float32Array.from({ length: 21 }, (_, i) => i / 32),
    };
    expect(runMeshStudy({ source, stage: "issues" })).toMatchObject({ groups: expect.arrayContaining([
      { label: "Nonmanifold vertices", total: 1, items: [expect.objectContaining({ vertices: [0], repair: "split-vertex" })] },
    ]) });
    const request = { stage: "edit", operation: "split-vertex", face: 0, ring: false, vertex: 0 } as const;
    const split = runMeshStudy({ ...request, source });
    expect(split).toMatchObject({ risky: false, parents: [0, 1, 2, 3, 4, 5, 6, 7],
      before: { nonManifoldVertexCount: 1 }, after: { nonManifoldVertexCount: 0, boundaryEdgeCount: 0 },
      vertexSplit: { vertex: 0, duplicate: 7, movedFaces: [4, 5, 6] },
    });
    if (split.stage !== "edit") throw Error();
    expect(split.output.uvs?.slice(-2)).toEqual(source.uvs.slice(0, 2));
    expect(split.output.normals?.slice(-3)).toEqual(source.normals.slice(0, 3));
    expect(() => runMeshStudy({ ...request, source: { ...source, indices: source.indices.slice(3) } })).toThrow(/two closed triangle fans/);
  });

  it("removes a selected crossing shell only after complete source and retained Solid checks", () => {
    const retained = box();
    const obstacle = [.25, .375, 3.75, .5, .375, 3.75, .25, .75, 3.75, .3125, .5, 4.35];
    const tetrahedron = [0, 2, 1, 0, 1, 3, 1, 2, 3, 2, 0, 3];
    const source = {
      label: "Box with a crossing shell and a separate shell",
      positions: Float32Array.of(...retained.positions, ...obstacle,
        ...obstacle.map((value, i) => i % 3 === 0 ? value + 10 : value)),
      indices: Uint32Array.of(...retained.indices, ...tetrahedron.map(i => i + 8), ...tetrahedron.map(i => i + 12)),
      uvs: Float32Array.from({ length: 32 }, (_, i) => i / 32),
      normals: Float32Array.from({ length: 48 }, (_, i) => i / 48),
    };
    const original = structuredClone(source);
    const request = { source, stage: "edit", operation: "remove-crossing-shell", face: 12, ring: false } as const;
    const result = runMeshStudy(request);
    if (result.stage !== "edit") throw Error();
    expect(result).toMatchObject({ risky: false, affected: 4, uvStatus: "preserved",
      parents: Array.from({ length: 12 }, (_, i) => i).concat([16, 17, 18, 19]),
      shellRemoval: { firstFace: 12, retainedShells: 2, retainedVolume: expect.closeTo(24.009375, 5) },
    });
    expect(result.shellRemoval!.sourcePairs).toBeGreaterThan(0);
    expect(result.output.positions).toHaveLength(36);
    result.output.indices!.forEach((vertex, offset) => {
      const parent = result.parents![Math.floor(offset / 3)]!;
      const originalVertex = source.indices[3 * parent + offset % 3];
      expect(result.output.positions.slice(3 * vertex, 3 * vertex + 3))
        .toEqual(source.positions.slice(3 * originalVertex, 3 * originalVertex + 3));
      expect(result.output.uvs?.slice(2 * vertex, 2 * vertex + 2))
        .toEqual(source.uvs.slice(2 * originalVertex, 2 * originalVertex + 2));
      expect(result.output.normals?.slice(3 * vertex, 3 * vertex + 3))
        .toEqual(source.normals.slice(3 * originalVertex, 3 * originalVertex + 3));
    });
    expect(source).toEqual(original);
    expect(() => runMeshStudy({ ...request, face: 16 })).toThrow(/selected shell and a retained shell/);
    expect(() => runMeshStudy({ ...request, capBudget: 1 })).toThrow(/Solid check is incomplete/);
    expect(runMeshStudy({ ...request, retainCrossingSelection: true })).toMatchObject({ risky: false, affected: 12,
      parents: [12, 13, 14, 15, 16, 17, 18, 19],
      shellRemoval: { retainedSelection: true, removedShellFirstFaces: [0], retainedShells: 2 },
    });
    const secondCrossing = {
      ...source,
      positions: Float32Array.of(...source.positions, ...obstacle.map((value, i) => i % 3 === 0 ? value + 1 : value)),
      indices: Uint32Array.of(...source.indices, ...tetrahedron.map(i => i + 16)),
      uvs: Float32Array.from({ length: 40 }, (_, i) => i / 40),
      normals: Float32Array.from({ length: 60 }, (_, i) => i / 60),
    };
    const kept = runMeshStudy({ ...request, source: secondCrossing, face: 0, retainCrossingSelection: true });
    expect(kept).toMatchObject({ risky: false, affected: 8, uvStatus: "preserved",
      parents: result.parents,
      shellRemoval: { retainedSelection: true, removedShellFirstFaces: [12, 20], retainedShells: 2 },
    });
    if (kept.stage !== "edit") throw Error();
    expect(kept.output.positions).toEqual(result.output.positions);
    expect(kept.output.indices).toEqual(result.output.indices);
    kept.output.indices!.forEach((vertex, offset) => {
      const sourceVertex = secondCrossing.indices[3 * kept.parents![Math.floor(offset / 3)]! + offset % 3];
      expect(kept.output.uvs?.slice(2 * vertex, 2 * vertex + 2))
        .toEqual(secondCrossing.uvs.slice(2 * sourceVertex, 2 * sourceVertex + 2));
      expect(kept.output.normals?.slice(3 * vertex, 3 * vertex + 3))
        .toEqual(secondCrossing.normals.slice(3 * sourceVertex, 3 * sourceVertex + 3));
    });
  });

  it("separates two open fans at a pinched boundary with retained source face ordinals", () => {
    const source = {
      label: "Pinched open sheets",
      positions: Float32Array.of(0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, -1, 0, 0, -1, -1, 0, 0, -1, 0),
      indices: Uint32Array.of(0, 1, 2, 0, 2, 3, 0, 4, 5, 0, 5, 6),
      uvs: Float32Array.from({ length: 14 }, (_, i) => i / 16),
    };
    const request = { stage: "edit", operation: "split-vertex", face: 0, vertex: 0, ring: false } as const;
    const result = runMeshStudy({ ...request, source });
    expect(result).toMatchObject({ risky: false, parents: [0, 1, 2, 3], uvStatus: "preserved",
      before: { nonManifoldVertexCount: 1, boundaryEdgeCount: 8 },
      after: { nonManifoldVertexCount: 0, boundaryEdgeCount: 8 },
      vertexSplit: { fanKind: "boundary", duplicate: 7, movedFaces: [2, 3] },
      output: { indices: Uint32Array.of(0, 1, 2, 0, 2, 3, 7, 4, 5, 7, 5, 6) },
    });
    if (result.stage !== "edit") throw Error();
    expect(result.output.uvs?.slice(-2)).toEqual(source.uvs.slice(0, 2));
    expect(() => runMeshStudy({ ...request, source: { ...source,
      indices: Uint32Array.of(...source.indices, 0, 2, 6),
    } })).toThrow(/branched link/);

    const threeFans = { ...source, positions: Float32Array.of(...source.positions, 0, 0, 1, 1, 0, 1),
      indices: Uint32Array.of(...source.indices, 0, 7, 8), uvs: Float32Array.of(...source.uvs, .75, .5, .5, .75),
      normals: Float32Array.from({ length: 27 }, (_, i) => (i + 1) / 32),
    };
    const original = structuredClone(threeFans);
    const bulk = runMeshStudy({ ...request, source: threeFans });
    if (bulk.stage !== "edit") throw Error();
    expect(bulk).toMatchObject({ risky: false, parents: [0, 1, 2, 3, 4], uvStatus: "preserved",
      before: { nonManifoldVertexCount: 1, boundaryEdgeCount: 11 },
      after: { nonManifoldVertexCount: 0, boundaryEdgeCount: 11 },
      vertexSplit: { fanKind: "boundary", duplicates: [{ vertex: 9, faces: [2, 3] }, { vertex: 10, faces: [4] }] },
      output: { indices: Uint32Array.of(0, 1, 2, 0, 2, 3, 9, 4, 5, 9, 5, 6, 10, 7, 8) },
    });
    expect(bulk.output.uvs?.slice(-4)).toEqual(Float32Array.of(...threeFans.uvs.slice(0, 2), ...threeFans.uvs.slice(0, 2)));
    expect(bulk.output.normals?.slice(-6)).toEqual(Float32Array.of(...threeFans.normals.slice(0, 3), ...threeFans.normals.slice(0, 3)));
    expect(threeFans).toEqual(original);
  });

  it("bisects a long shared crease while preserving the original field and geometry", () => {
    const source = {
      label: "Folded surface",
      positions: Float32Array.of(0, 0, 0, 4, 0, 0, 2, 1, 0, 2, -1, 1),
      indices: Uint32Array.of(0, 1, 2, 1, 0, 3),
      uvs: Float32Array.of(0, .5, 1, .5, .5, 1, .5, 0),
      normals: Float32Array.of(0, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0),
    };
    const request = { stage: "edit", operation: "adaptive-refine", face: 0, ring: false } as const;
    const result = runMeshStudy({ ...request, source, splitAbove: 3 });
    if (result.stage !== "edit") throw Error();
    expect(result).toMatchObject({ risky: false, parents: [0, 0, 1, 1], uvStatus: "interpolated",
      before: { euler: 1, boundaryEdgeCount: 4, faces: 2 }, after: { euler: 1, boundaryEdgeCount: 4, faces: 4 },
      refinementDrift: { sourceToPreview: expect.closeTo(0, 12), previewToSource: expect.closeTo(0, 12), nonAlignedChildren: 0 },
    });
    expect(result.after.area).toBeCloseTo(result.before.area, 12);
    expect(result.after.metrics.minimumAngleDeg.min).toBeCloseTo(result.before.metrics.minimumAngleDeg.min!, 12);
    expect(result.output.positions.slice(0, 12)).toEqual(source.positions);
    expect(result.output.positions.slice(-3)).toEqual(Float32Array.of(2, 0, 0));
    expect(result.output.uvs).toEqual(Float32Array.of(...source.uvs, .5, .5));
    expect(result.output.normals).toEqual(Float32Array.of(...source.normals, 0, .5, .5));
    expect(() => runMeshStudy({ ...request, source, splitAbove: 4 })).toThrow(/No edge/);
    expect(() => runMeshStudy({ ...request, source, splitAbove: 0 })).toThrow(/positive edge length/);
  });

  it("uses the better interior diagonal when exactly two edges are split", () => {
    const source = { label: "Skew triangle", positions: Float32Array.of(0,0,0, 1,3,0, 1,0,0),
      indices: Uint32Array.of(0,1,2), uvs: Float32Array.of(0,0, 1,1, 1,0) };
    const result = runMeshStudy({ stage: "edit", operation: "adaptive-refine", source, face: 0, ring: false, splitAbove: 2 });
    if (result.stage !== "edit") throw Error();
    expect(result).toMatchObject({ risky: false, parents: [0,0,0],
      output: { indices: Uint32Array.of(3,1,4, 0,3,2, 3,4,2) },
      refinementDrift: { sourceToPreview: expect.closeTo(0, 12), previewToSource: expect.closeTo(0, 12), nonAlignedChildren: 0 },
    });
    expect(result.after.metrics.minimumAngleDeg.min).toBeGreaterThan(18.4);
    expect(result.after.area).toBeCloseTo(result.before.area, 12);
  });

  it("limits adaptive splitting to the selected neighborhood of an indexed cylinder", () => {
    const columns = 8;
    const source = { label: "Coarse cylinder", positions: Float32Array.from(Array.from({ length: 16 }, (_, index) => {
      const azimuth = (index % columns) / columns * 2 * Math.PI;
      return [Math.cos(azimuth), Math.sin(azimuth), index < columns ? 0 : 3];
    }).flat()), indices: Uint32Array.from(Array.from({ length: columns }, (_, a) => {
      const b = (a + 1) % columns;
      return [a, b, b + columns, a, b + columns, a + columns];
    }).flat()) };
    const result = runMeshStudy({ stage: "edit", operation: "adaptive-refine", source, ring: false, face: 0, splitAbove: 2 });
    if (result.stage !== "edit") throw Error();
    expect(result).toMatchObject({ risky: false, before: { euler: 0, boundaryEdgeCount: 16, faces: 16 },
      after: { euler: 0, boundaryEdgeCount: 16, faces: 20 },
      refinementDrift: { sourceToPreview: expect.closeTo(0, 6), previewToSource: expect.closeTo(0, 6), nonAlignedChildren: 0 },
    });
    expect(result.after.area).toBeCloseTo(result.before.area, 6);
    expect(result.parents?.slice(-4)).toEqual([12, 13, 14, 15]);
  });

  it("blocks incomplete cap coverage and reports a verified crossing separately", () => {
    const source = openBox();
    const request = { stage: "edit", operation: "cap", ring: false, face: 3 } as const;
    expect(runMeshStudy({ source, ...request, capBudget: 1 })).toMatchObject({
      risky: true, topologyRisk: false, cap: { coverage: { checkedPairs: 1, totalPairs: 20, complete: false } },
    });
    const crossing = {
      ...source,
      positions: Float32Array.of(...source.positions, .25,.375,3.75, .5,.375,3.75, .25,.75,3.75, .3125,.5,4.25),
      indices: Uint32Array.of(...source.indices, 8,10,9, 8,9,11, 9,10,11, 10,8,11),
    };
    const result = runMeshStudy({ ...request, source: crossing });
    expect(result).toMatchObject({
      risky: true, topologyRisk: false, cap: { coverage: { count: 5, complete: true } },
    });
    if (result.stage !== "edit") throw Error();
    expect(new Set(result.cap?.coverage.examples.map(pair => pair.secondFace))).toEqual(new Set([11,12,13]));
    expect(() => runMeshStudy({ ...request, source, face: 0 })).toThrow(/touching exactly one/);
  });

  it("compares shell and slice volumes at world coordinates and withholds incomplete results", () => {
    const source = box();
    for (let i = 1; i < source.positions.length; i += 3) source.positions[i] += 10;
    const result = runMeshStudy({ source, stage: "volume", axis: "y", slabs: 16 });
    if (result.stage !== "volume") throw Error();
    expect(result.profile.x[0]).toBeCloseTo(10 + 3 / 32);
    expect(result.profile.series[0].values[0]).toBeCloseTo(8);
    expect(result.volume.volume).toBeCloseTo(24);
    expect(result.volume.difference).toBeCloseTo(0);
    source.indices = source.indices.slice(3);
    expect(runMeshStudy({ source, stage: "volume", axis: "y", slabs: 16 })).toMatchObject({
      volume: { volume: null }, profile: { x: [] } });
  });
  it("counts original triangles and edges, bins each valid angle exactly once", () => {
    const r = runMeshStudy({ source: box(), stage: "quality" });
    if (r.stage !== "quality") throw Error();
    expect(r.summary).toMatchObject({ area: 52, vertices: 8, edges: 18, faces: 12, euler: 2, boundaryEdgeCount: 0 });
    expect(r.counts.reduce((a, b) => a + b)).toBe(12);
    expect(r.angles[r.worst]).toBeCloseTo(180 / Math.PI * Math.atan(.5));
    expect(r.integratedK).toBeCloseTo(4 * Math.PI, 5);
    expect(r.peak).toBe(-1); // Sharp corners fail smooth principal-curvature consistency.
  });
  it("binds quality evidence to coordinates and connectivity even when counts are unchanged", () => {
    const source = box();
    const inspect = () => runMeshStudy({ source, stage: "quality" });
    const baseline = inspect();
    source.positions[0] += .125;
    expect(inspect().fingerprint).not.toBe(baseline.fingerprint);
    source.positions[0] -= .125;
    expect(inspect().fingerprint).toBe(baseline.fingerprint);
    [source.indices[0], source.indices[1]] = [source.indices[1], source.indices[0]];
    expect(inspect().fingerprint).not.toBe(baseline.fingerprint);
  });
  it("checks torus curvature against Euler characteristic with finite interior face probes", () => {
    const r = runMeshStudy({ source: meshReferenceFixture("torus"), stage: "quality" });
    if (r.stage !== "quality") throw Error();
    expect(r.summary.euler).toBe(0);
    expect(r.integratedK).toBeCloseTo(0, 5);
    expect(r.H[r.peak]).toBeGreaterThan(1);
    expect(Math.min(...r.K)).toBeLessThan(0);
    expect(Math.max(...r.K)).toBeGreaterThan(0);
  });
  it("masks boundary curvature and excludes degenerate faces from statistics", () => {
    const source = { ...box(), indices: Uint32Array.of(0, 1, 2, 3, 3, 3) };
    const r = runMeshStudy({ source, stage: "quality" });
    if (r.stage !== "quality") throw Error();
    expect(r.summary).toMatchObject({ area: 3, degenerateFaceCount: 1, euler: null });
    expect(r.counts.reduce((a, b) => a + b)).toBe(1);
    expect(r.peak).toBe(-1);
    expect(r.integratedK).toBeNull();
    expect(r.H[0]).toBeNaN();
  });
  it.each([["z", 6, 10], ["y", 8, 12]] as const)("preserves %s plane coordinates and closes the recorded section once", (axis, area, length) => {
    const r = runMeshStudy({ source: box(), stage: "slice", axis, fraction: .25 });
    if (r.stage !== "slice") throw Error();
    const path = sectionPath(r, 0)!;
    expect(path).toMatchObject({ area, length, closed: true });
    expect(path.points[0]).toEqual(path.points.at(-1));
    expect(path.points).toHaveLength(r.paths[0].vertices.length + 1);
    expect(path.points.every(p => p[axis] === (axis === "y" ? .75 : 1) && p.z >= 0)).toBe(true);
  });
  it("preserves the source and face ancestry during conforming refinement", () => {
    const source = box();
    const r = runMeshStudy({ source, stage: "edit", operation: "refine", face: 1, ring: true });
    if (r.stage !== "edit") throw Error();
    expect(r.after.area).toBeCloseTo(r.before.area);
    expect(r.before.orientedVolume).toBeCloseTo(24);
    expect(r.after.orientedVolume).toBeCloseTo(24);
    expect(r.refinementDrift?.sourceToPreview).toBeLessThan(1e-12);
    expect(r.refinementDrift?.previewToSource).toBeLessThan(1e-12);
    expect(r.after.boundaryEdgeCount).toBe(0);
    expect(r.parents?.filter(p => p === 1)).toHaveLength(4);
    expect(source).toEqual(box());
  });
  it("reports child-to-parent displacement from rounded midpoints on an oblique face", () => {
    const source = { label: "Oblique triangle", positions: Float32Array.of(1,1,1, 1.1,2,1.3, 2,1.2,1.2),
      indices: Uint32Array.of(0,1,2) };
    const result = runMeshStudy({ source, stage: "edit", operation: "refine", face: 0, ring: false });
    if (result.stage !== "edit") throw Error();
    expect(result.before.orientedVolume).toBeNull();
    expect(result.after.orientedVolume).toBeNull();
    expect(result.refinementDrift?.previewToSource).toBeGreaterThan(1e-9);
    expect(result.refinementDrift?.previewToSource).toBeLessThan(2e-7);
    expect(result.refinementDrift?.sourceToPreview).toBeLessThan(2e-7);
  });
  it("blocks a rounded child whose normal reverses relative to its parent", () => {
    const source = { label: "Thin oblique triangle",
      positions: Float32Array.from([5,5,6, 8,1,7, 2,11,6], offset => 1 + offset * 2 ** -23),
      indices: Uint32Array.of(0,1,2) };
    expect(runMeshStudy({ source, stage: "edit", operation: "refine", face: 0, ring: false })).toMatchObject({
      risky: true, topologyRisk: false, windingRisk: false, refinementDrift: { nonAlignedChildren: 1 },
    });
  });
  it("repairs a reversed face with the existing shell solver and requalifies the copy", () => {
    const source = { ...box(), uvs: Float32Array.from({ length: 16 }, (_, i) => i / 8) };
    source.indices.set([0, 1, 2]);
    const r = runMeshStudy({ source, stage: "edit", operation: "winding", face: 0, ring: false });
    if (r.stage !== "edit") throw Error();
    expect(r.affected).toBe(1);
    expect(r.output.uvs).toEqual(source.uvs);
    expect(r.output.uvs).not.toBe(source.uvs);
    expect(r.uvStatus).toBe("preserved");
    expect(source.indices[1]).toBe(1);
    const checked = runMeshStudy({ source: r.output, stage: "solid", budget: 1000 });
    expect(checked).toMatchObject({ report: { volume: 24, status: "valid" } });
  });
  it("interpolates one UV pair per edge, including shared edges, without modifying the two source triangles", () => {
    const source = { label: "quad", positions: new Float32Array([0,0,0, 1,0,0, 1,1,0, 0,1,0]),
      indices: new Uint32Array([0,1,2, 0,2,3]), uvs: new Float32Array([-1,0, 1,0, 1,2, -1,2]) };
    const original = structuredClone(source);
    const edit = runMeshStudy({ source, stage: "edit", operation: "refine", face: 0, ring: true });
    if (edit.stage !== "edit") throw Error();
    expect(edit.uvStatus).toBe("interpolated");
    expect(edit.after).toMatchObject({ vertices: 9, faces: 8, area: 1, boundaryEdgeCount: 8 });
    const { positions, uvs, normals, indices } = edit.output;
    expect(uvs).toHaveLength(18);
    expect(new Set(indices)).toHaveLength(9);
    for (let i = 0; i < 9; i++) {
      expect(uvs![2*i]).toBe(2 * positions[3*i] - 1);
      expect(uvs![2*i+1]).toBe(2 * positions[3*i+1]);
      expect(normals![3*i+2]).toBeCloseTo(1);
    }
    uvs![0] = 100;
    expect(source).toEqual(original);
  });
  it("keeps split UV charts during refinement and only welds compatible texture coordinates", () => {
    const source = { label: "split", positions: new Float32Array([0,0,0, 1,0,0, 1,1,0, 0,0,0, 1,1,0, 0,1,0]),
      indices: null, uvs: new Float32Array([0,0, 1,0, 1,1, 0,0, 1,1, 0,1]) };
    const edit = (operation: "seams" | "refine") => {
      const r = runMeshStudy({ source, stage: "edit", operation, face: 0, ring: false });
      if (r.stage !== "edit") throw Error();
      return r;
    };
    const joined = edit("seams");
    expect(joined.output.uvs).toEqual(new Float32Array([0,0, 1,0, 1,1, 0,1]));
    expect(joined.output.indices).toEqual(new Uint32Array([0,1,2, 0,2,3]));
    source.uvs[6] = .75;
    const split = edit("refine");
    expect(split.output.uvs?.slice(0, 12)).toEqual(source.uvs);
    expect(split.after).toMatchObject({ vertices: 9, faces: 5, area: 1 });
    const welded = edit("seams");
    expect(welded.output.uvs).toBeNull();
    expect(welded.uvStatus).toBe("seam conflict");
    source.uvs[2] = NaN;
    expect(edit("refine")).toMatchObject({ uvStatus: "invalid", output: { uvs: null } });
  });
  it("blocks an exact-position join that pinches two sheets at a vertex", () => {
    const source = { label: "Touching triangles", indices: null,
      positions: new Float32Array([0,0,0, 1,0,0, 0,1,0, 0,0,0, -1,0,0, 0,-1,0]) };
    const result = runMeshStudy({ source, stage: "edit", operation: "seams", face: 0, ring: false });
    expect(result).toMatchObject({
      risky: true,
      before: { nonManifoldEdgeCount: 0, nonManifoldVertexCount: 0 },
      after: { nonManifoldEdgeCount: 0, nonManifoldVertexCount: 1 },
    });
  });
  it("blocks an exact-position join of triangles occupying the same face", () => {
    const source = { label: "Overlapping triangles", indices: null,
      positions: new Float32Array([0,0,0, 1,0,0, 0,1,0, 0,0,0, 0,1,0, 1,0,0]) };
    const result = runMeshStudy({ source, stage: "edit", operation: "seams", face: 0, ring: false });
    expect(result).toMatchObject({
      risky: true,
      before: { duplicateFaceCount: 0 },
      after: { nonManifoldEdgeCount: 0, duplicateFaceCount: 1 },
    });
  });
  it("does not infer a closed solid from seams or incomplete pair tests", () => {
    const data = box();
    const source = { ...data, indices: null, positions: Float32Array.from(Array.from(data.indices).flatMap(i =>
      Array.from(data.positions.slice(3 * i, 3 * i + 3)))) };
    expect(runMeshStudy({ source, stage: "solid", budget: 1000 })).toMatchObject({ report: { status: "invalid", volume: null } });
    const r = runMeshStudy({ source, stage: "edit", operation: "seams", face: 0, ring: false });
    if (r.stage !== "edit") throw Error();
    expect(r.before.boundaryEdgeCount).toBe(36);
    expect(r.after.boundaryEdgeCount).toBe(0);
    expect(runMeshStudy({ source: r.output, stage: "solid", budget: 1 })).toMatchObject({ report: { status: "unresolved", volume: null } });
  });
});
