import { describe, expect, it } from "vitest";
import { checkMeshCapIntersections, checkMeshComponentCoplanarOverlaps, checkMeshComponentCrossings, checkMeshComponentSelfCrossings, MAX_CROSSING_PAIR_CHECKS, meshCrossingFacePatch, verifyRecordedMeshCrossing } from "./meshComponentCrossings";
import { computeMeshFaceComponents } from "./meshFaceComponents";

const crossing = [-1, -1, 0, 1, -1, 0, 0, 1, 0, 0, -.5, -1, 0, -.5, 1, 0, .8, 0];
const horizontal = [0, 0, 0, 2, 0, 0, 0, 2, 0];
const indices = Uint32Array.of(0, 1, 2, 3, 4, 5);
const first = Uint32Array.of(0);
const second = Uint32Array.of(1);

describe("coplanar overlaps within an indexed component", () => {
  it.each([
    ["folds back into the first face", [0, 1, 0], true],
    ["meets the first face along the shared edge", [0, -1, 0], false],
    ["leaves the first face's plane", [0, 1, 1], false],
  ] as const)("classifies a second triangle that %s", (_label, freeVertex, overlaps) => {
    const positions = Float32Array.of(...horizontal, ...freeVertex);
    const indices = Uint32Array.of(0, 1, 2, 1, 0, 3);
    const groups = computeMeshFaceComponents(indices, 4);
    expect(groups.components).toHaveLength(1);
    expect(checkMeshComponentSelfCrossings(positions, indices, groups.faces).count).toBe(0);
    expect(checkMeshComponentCoplanarOverlaps(positions, indices, groups.faces)).toEqual({
      kind: "coplanar-overlap", complete: true, checkedPairs: 1, totalPairs: 1, resolvedPairs: 1,
      count: overlaps ? 1 : 0, examples: overlaps ? [{ firstFace: 0, secondFace: 1 }] : [],
    });
  });

  it("counts unique pairs, limits examples to 32, and reports incomplete coverage at the budget", () => {
    const positions = Float32Array.from(horizontal);
    const indices = Uint32Array.from({ length: 30 }, (_, corner) => corner % 3);
    const faces = Uint32Array.from({ length: 10 }, (_, face) => face);
    const complete = checkMeshComponentCoplanarOverlaps(positions, indices, faces);
    expect(complete).toMatchObject({ complete: true, count: 45, checkedPairs: 45, totalPairs: 45, resolvedPairs: 45 });
    expect(complete.examples).toHaveLength(32);
    expect(new Set(complete.examples.map(pair => `${pair.firstFace}:${pair.secondFace}`)).size).toBe(32);
    expect(checkMeshComponentCoplanarOverlaps(positions, indices, faces, 1)).toMatchObject({
      complete: false, count: 1, checkedPairs: 1, totalPairs: 45, resolvedPairs: 1,
      examples: [{ firstFace: 0, secondFace: 1 }],
    });
  });
});

describe("coplanar area overlap in the cap check", () => {
  it.each([
    ["coincident triangles with opposite winding", [0, 2, 0, 2, 0, 0, 0, 0, 0], true],
    ["a partial overlap between crossing edges", [1, -1, 0, 3, -1, 0, 1, 1, 0], true],
    ["disjoint coplanar triangles with overlapping bounds", [2, 2, 0, 2, 1.1, 0, 1.1, 2, 0], false],
    ["parallel triangles at separate heights", [0, 0, 1, 2, 0, 1, 0, 2, 1], false],
  ])("classifies %s", (_label, triangle, overlaps) => {
    const positions = Float32Array.from([...horizontal, ...triangle]);
    const result = checkMeshCapIntersections(positions, indices, first, second);
    expect(result).toMatchObject({ complete: true, count: 0, checkedPairs: 1,
      coplanarOverlap: { count: overlaps ? 1 : 0, firstSourceFace: overlaps ? 1 : null } });
  });
});

const bipyramidIndices = Uint32Array.of(0, 1, 3, 1, 2, 3, 2, 0, 3, 1, 0, 4, 2, 1, 4, 0, 2, 4);
const bipyramid = (apex: readonly number[]) => Float32Array.of(0, 0, 0, 2, 0, 0, 0, 2, 0, .25, .25, 2, ...apex);

describe("recorded crossing verification", () => {
  const positions = bipyramid([1.5, .25, 1]);

  it("recomputes the selected segment and its translated midpoint", () => {
    const recorded = { firstFace: 1, secondFace: 3, segment: [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }] };
    const verified = verifyRecordedMeshCrossing(positions, bipyramidIndices, recorded);
    expect(verified?.segment).toContainEqual({ x: 2, y: 0, z: 0 });
    expect(verified?.segment).toContainEqual({
      x: expect.closeTo(1.2, 6), y: expect.closeTo(.2, 6), z: expect.closeTo(.8, 6),
    });

    const centered = positions.map(coordinate => coordinate - 1);
    const segment = verifyRecordedMeshCrossing(centered, bipyramidIndices, recorded)?.segment;
    expect(segment).toBeDefined();
    const [start, end] = segment!;
    expect([(start.x + end.x) / 2, (start.y + end.y) / 2, (start.z + end.z) / 2])
      .toEqual([expect.closeTo(.6, 6), expect.closeTo(-.9, 6), expect.closeTo(-.6, 6)]);
  });

  it.each([[0, 2], [1, 1], [3, 1], [-1, 3], [1, 6], [1, 2 ** 32 + 3], [1, 2.5]])(
    "rejects a pair of faces %i and %i without a valid proper crossing",
    (firstFace, secondFace) => {
      expect(verifyRecordedMeshCrossing(positions, bipyramidIndices, { firstFace, secondFace })).toBeNull();
    },
  );
});

describe("proper crossings within one indexed component", () => {
  const { components, faces } = computeMeshFaceComponents(bipyramidIndices, 5);

  it("finds both unique crossing pairs of the folded bipyramid, including pairs that share a vertex", () => {
    expect(components).toHaveLength(1);
    const positions = bipyramid([1.5, .25, 1]);
    const result = checkMeshComponentSelfCrossings(positions, bipyramidIndices, faces);
    expect(result).toMatchObject({ complete: true, count: 2, resolvedPairs: 15, totalPairs: 15 });
    expect(result.examples.map(pair => [pair.firstFace, pair.secondFace]).sort()).toEqual([[1, 3], [1, 5]]);
    for (const pair of result.examples) {
      expect(pair.segment).toContainEqual({ x: expect.closeTo(1.2, 6), y: expect.closeTo(.2, 6), z: expect.closeTo(.8, 6) });
    }
    expect(positions).toEqual(bipyramid([1.5, .25, 1]));
    expect(bipyramidIndices).toEqual(Uint32Array.of(0, 1, 3, 1, 2, 3, 2, 0, 3, 1, 0, 4, 2, 1, 4, 0, 2, 4));
  });

  it("excludes ordinary shared edges and vertices on the corrected bipyramid", () => {
    expect(checkMeshComponentSelfCrossings(bipyramid([.5, .5, -1]), bipyramidIndices, faces))
      .toMatchObject({ complete: true, count: 0, resolvedPairs: 15, totalPairs: 15, examples: [] });
  });

  it("reports incomplete coverage when the candidate budget runs out", () => {
    const result = checkMeshComponentSelfCrossings(bipyramid([1.5, .25, 1]), bipyramidIndices, faces, 1);
    expect(result).toMatchObject({ complete: false, checkedPairs: 1, totalPairs: 15 });
    expect(result.resolvedPairs).toBeLessThan(15);
  });

  it("resolves all 1,999,000 pairs on an edge-connected strip with 4,996 candidate checks", () => {
    const quads = 1_000;
    const positions = Float32Array.from(Array.from({ length: quads + 1 }, (_, x) => [x, 0, 0, x, 1, 0]).flat());
    const indices = Uint32Array.from(Array.from({ length: quads }, (_, x) => {
      const a = 2 * x;
      return [a, a + 2, a + 1, a + 1, a + 2, a + 3];
    }).flat());
    const strip = computeMeshFaceComponents(indices, positions.length / 3);
    expect(strip.components).toHaveLength(1);
    expect(checkMeshComponentSelfCrossings(positions, indices, strip.faces)).toEqual({
      count: 0, examples: [], complete: true, checkedPairs: 4_996, resolvedPairs: 1_999_000, totalPairs: 1_999_000,
    });
  });
});

describe("proper crossings between indexed face components", () => {
  it("finds the crossing segment and patches of the two source faces", () => {
    const positions = Float32Array.from(crossing);
    const result = checkMeshComponentCrossings(positions, indices, first, second);
    expect(result).toMatchObject({ complete: true, count: 1, checkedPairs: 1, totalPairs: 1 });
    const [pair] = result.examples;
    expect(pair).toMatchObject({ firstFace: 0, secondFace: 1 });
    const [start, end] = [...pair.segment].sort((a, b) => a.y - b.y);
    expect(start).toEqual({ x: expect.closeTo(0), y: expect.closeTo(-.5), z: expect.closeTo(0) });
    expect(end).toEqual({ x: expect.closeTo(0), y: expect.closeTo(.8), z: expect.closeTo(0) });
    expect(meshCrossingFacePatch(positions, indices, pair.firstFace)).toEqual(positions.slice(0, 9));
    expect(meshCrossingFacePatch(positions, indices, pair.secondFace)).toEqual(positions.slice(9));
    expect(positions).toEqual(Float32Array.from(crossing));
    expect(indices).toEqual(Uint32Array.of(0, 1, 2, 3, 4, 5));
  });

  it.each([
    ["disjoint coplanar faces with overlapping bounds", [2, 2, 0, 2, 1.1, 0, 1.1, 2, 0]],
    ["disjoint transverse faces with overlapping bounds", [1, 1.4, -1, 1, 1.4, 1, 1, 1.9, 0]],
    ["coplanar overlap", [0.2, 0.2, 0, 1, 0.2, 0, 0.2, 1, 0]],
    ["a vertex touching the triangle interior", [0.5, 0.5, 0, 0.5, 0, 1, 0.5, 1, 1]],
    ["a crossing line meeting both triangles at a single point", [1, 1, -1, 1, 1, 1, 1, 1.9, 0]],
  ])("excludes %s", (_label, triangle) => {
    const result = checkMeshComponentCrossings(Float32Array.from([...horizontal, ...triangle]), indices, first, second);
    expect(result).toEqual({ complete: true, count: 0, examples: [], checkedPairs: 1, totalPairs: 1 });
  });

  it("flags an unfinished search at the production pair budget", () => {
    const facesPerComponent = 1_001;
    const repeatedFaces = Uint32Array.from({ length: 6 * facesPerComponent },
      (_, corner) => (corner % 3) + (corner >= 3 * facesPerComponent ? 3 : 0));
    const groupA = Uint32Array.from({ length: facesPerComponent }, (_, face) => face);
    const groupB = Uint32Array.from({ length: facesPerComponent }, (_, face) => face + facesPerComponent);
    const separated = Float32Array.from([...horizontal, 10, 0, 0, 12, 0, 0, 10, 2, 0]);
    expect(checkMeshComponentCrossings(separated, repeatedFaces, groupA, groupB)).toEqual({
      count: 0, examples: [], checkedPairs: MAX_CROSSING_PAIR_CHECKS, totalPairs: 1_002_001, complete: false,
    });
  });

  it("counts every detected crossing while retaining at most 32 examples", () => {
    const repeatedFaces = Uint32Array.from({ length: 3 * 36 }, (_, corner) => (corner % 3) + (corner >= 3 ? 3 : 0));
    const groupB = Uint32Array.from({ length: 35 }, (_, face) => face + 1);
    const result = checkMeshComponentCrossings(Float32Array.from(crossing), repeatedFaces, first, groupB);
    expect(result).toMatchObject({ count: 35, complete: true, checkedPairs: 35, totalPairs: 35 });
    expect(result.examples).toHaveLength(32);
  });
});
