import { describe, expect, it } from "vitest";
import { checkMeshCapIntersections, checkMeshComponentCrossings } from "./meshComponentCrossings";
import { appendPlanarBoundaryCap, capCrossingsAllowApply, planarCapCrossingRequest, preparePlanarBoundaryCap, prepareShallowBoundaryCap } from "./planarBoundaryCap";
import type { SurfaceMeshData } from "./surfaceMesh";
import { computeMeshTopologyInspector } from "./topologyInspector";

const makeMesh = (positions: number[], indices: number[]): SurfaceMeshData => ({
  label: "Boundary fixture",
  positions: Float32Array.from(positions),
  indices: Uint32Array.from(indices),
  source: { kind: "proceduralObjects" },
});

const openCube = () => makeMesh([
  0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0,
  0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1,
], [
  0, 2, 1, 0, 3, 2,
  0, 1, 5, 0, 5, 4,
  1, 2, 6, 1, 6, 5,
  2, 3, 7, 2, 7, 6,
  3, 0, 4, 3, 4, 7,
]);

describe("planar boundary cap", () => {
  it("caps a shallow warped concave projection and detects a piercing source triangle", () => {
    const rim = [[0, 0], [2, 0], [2, 2], [.9, 1.1], [0, 2]];
    const source = makeMesh([
      ...rim.flatMap(([x, y]) => [x, y, 0]),
      ...rim.flatMap(([x, y], i) => [x, y, i === 3 ? 1.1 : 1]),
    ], [0, 3, 1, 1, 3, 2, 0, 4, 3, ...rim.flatMap((_, a) => {
      const b = (a + 1) % rim.length;
      return [a, b, b + 5, a, b + 5, a + 5];
    })]);
    const loop = computeMeshTopologyInspector(source)!.boundaryLoops[0];
    expect(() => preparePlanarBoundaryCap(source, loop)).toThrow(/not planar/);
    const cap = prepareShallowBoundaryCap(source, loop);
    expect(cap.indices).toHaveLength(9);
    const output = appendPlanarBoundaryCap(source, cap);
    expect(output.positions).toBe(source.positions);
    expect(output.indices?.slice(0, source.indices!.length)).toEqual(source.indices);
    expect(computeMeshTopologyInspector(output)).toMatchObject({ watertight: true, eulerCharacteristic: 2 });
    const crossing = makeMesh([...source.positions, .4, .3, .7, .6, .3, 1.4, .4, .5, 1.4], [...source.indices!, 10, 11, 12]);
    for (const [mesh, allowed] of [[source, true], [crossing, false]] as const) {
      const { positions, indices, first, second } = planarCapCrossingRequest(mesh, cap);
      const coverage = checkMeshCapIntersections(positions, indices, first, second);
      expect(coverage.complete).toBe(true);
      expect(capCrossingsAllowApply(coverage)).toBe(allowed);
    }
  });

  it("adds two consistently oriented faces to a cube while preserving all source vertex attributes", () => {
    const mesh = { ...openCube(), normals: new Float32Array(24), uvs: new Float32Array(16), meanEdgeLength: 1 };
    const before = computeMeshTopologyInspector(mesh)!;
    expect(before).toMatchObject({ faceCount: 10, boundaryEdgeCount: 4, eulerCharacteristic: 1 });
    const [loop] = before.boundaryLoops;
    expect(loop).toMatchObject({ closed: true, edgeCount: 4 });

    const cap = preparePlanarBoundaryCap(mesh, loop);
    expect(cap.indices).toHaveLength(6);
    expect(cap.outline).toHaveLength(5);
    expect(cap.viewDirection.z).toBeGreaterThan(0);
    const capped = appendPlanarBoundaryCap(mesh, cap);
    expect(capped.positions).toBe(mesh.positions);
    expect(capped.normals).toBe(mesh.normals);
    expect(capped.uvs).toBe(mesh.uvs);
    expect(capped.meanEdgeLength).toBeNull();
    expect(capped.indices?.subarray(0, 30)).toEqual(mesh.indices);
    expect(capped.indices?.subarray(30)).toEqual(cap.indices);
    expect(computeMeshTopologyInspector(capped)).toMatchObject({
      faceCount: 12, boundaryEdgeCount: 0, nonManifoldEdgeCount: 0,
      watertight: true, eulerCharacteristic: 2, orientationConsistent: true,
    });
    expect(() => preparePlanarBoundaryCap(capped, loop)).toThrow(/no longer belongs/);
  });

  it.each([
    { fixture: "piercing", zShift: 0, blockingFaces: [11, 12, 13], overlap: null },
    { fixture: "resting", zShift: 0.25, blockingFaces: [], overlap: 10 },
    { fixture: "lifted", zShift: 0.75, blockingFaces: [], overlap: null },
  ])("checks new triangles against the full source with a $fixture tetrahedron", ({ zShift, blockingFaces, overlap }) => {
    const cube = openCube();
    const mesh = makeMesh([
      ...cube.positions,
      0.125, 0.375, 0.75 + zShift, 0.25, 0.375, 0.75 + zShift, 0.125, 0.5, 0.75 + zShift,
      0.15625, 0.40625, 1.25 + zShift,
    ], [...cube.indices!, 8, 10, 9, 8, 9, 11, 9, 10, 11, 10, 8, 11]);
    const [rim] = computeMeshTopologyInspector(mesh)!.boundaryLoops;
    const cap = preparePlanarBoundaryCap(mesh, rim);
    const { positions, indices, first, second } = planarCapCrossingRequest(mesh, cap);
    expect(first).toEqual(Uint32Array.of(14, 15));
    expect(second).toEqual(Uint32Array.from({ length: 14 }, (_, face) => face));
    const result = checkMeshCapIntersections(positions, indices, first, second);
    expect(result).toMatchObject({
      complete: true, checkedPairs: 28, totalPairs: 28, count: blockingFaces.length,
      coplanarOverlap: { count: overlap === null ? 0 : 1, firstSourceFace: overlap },
    });
    expect(result.examples.map(pair => pair.secondFace)).toEqual(blockingFaces);
    expect(capCrossingsAllowApply(result)).toBe(blockingFaces.length === 0 && overlap === null);
    expect(mesh.indices).toHaveLength(42);

    const partial = checkMeshCapIntersections(positions, indices, first, second, 1);
    expect(partial).toMatchObject({ complete: false, checkedPairs: 1, totalPairs: 28, count: 0 });
    expect(capCrossingsAllowApply(partial)).toBe(false);
    expect(capCrossingsAllowApply(undefined)).toBe(false);
  });

  it.each([
    ["edge", [0, 0, 1, 1, 0, 1, .5, -.5, 1]],
    ["point", [0, 0, 1, -.5, -1, 1, 0, -.5, 1]],
  ])("qualifies a cap that only touches an existing face at an %s", (_contact, triangle) => {
    const cube = openCube();
    const mesh = makeMesh([...cube.positions, ...triangle], [...cube.indices!, 8, 9, 10]);
    const rim = computeMeshTopologyInspector(mesh)!.boundaryLoops.find(loop => loop.edgeCount === 4)!;
    const cap = preparePlanarBoundaryCap(mesh, rim);
    const { positions, indices, first, second } = planarCapCrossingRequest(mesh, cap);
    const result = checkMeshCapIntersections(positions, indices, first, second);
    expect(result).toMatchObject({ complete: true, checkedPairs: 22, totalPairs: 22, count: 0,
      coplanarOverlap: { count: 0, firstSourceFace: null } });
    expect(capCrossingsAllowApply(result)).toBe(true);
  });

  it.each([
    ["piercing", [.5, .5, .5, 0, 0, 1.5, 1, 1, 1.5], 1],
    ["one-sided contact", [.25, .25, 1, .75, .75, 1, .5, .5, 1.5], 0],
  ] as const)("checks the internal cap diagonal against %s", (_kind, triangle, count) => {
    const cube = openCube();
    const mesh = makeMesh([...cube.positions, ...triangle], [...cube.indices!, 8, 9, 10]);
    const rim = computeMeshTopologyInspector(mesh)!.boundaryLoops.find(loop => loop.edgeCount === 4)!;
    const cap = preparePlanarBoundaryCap(mesh, rim);
    const { positions, indices, first, second } = planarCapCrossingRequest(mesh, cap);
    expect(checkMeshComponentCrossings(positions, indices, first, second).count).toBe(0);
    const result = checkMeshCapIntersections(positions, indices, first, second);
    expect(result).toMatchObject({
      count, complete: true, checkedPairs: 22, totalPairs: 22,
      coplanarOverlap: { count: 0, firstSourceFace: null },
    });
    expect(result.examples.map(pair => pair.secondFace)).toEqual(count ? [10] : []);
    expect(capCrossingsAllowApply(result)).toBe(count === 0);
    if (count) {
      expect([...result.examples[0].segment].sort((a, b) => a.x - b.x)).toEqual([
        { x: expect.closeTo(.25, 9), y: expect.closeTo(.25, 9), z: 1 },
        { x: expect.closeTo(.75, 9), y: expect.closeTo(.75, 9), z: 1 },
      ]);
    }
  });

  it("allows contact when the source plane supports both sides of a cap diagonal within the planarity tolerance", () => {
    const cube = openCube();
    cube.positions[5 * 3 + 2] += 2 ** -21;
    cube.positions[7 * 3 + 2] += 2 ** -21;
    const mesh = makeMesh([
      ...cube.positions, .125, .375, 1, .625, .125, 1, .875, .875, 1,
    ], [...cube.indices!, 8, 9, 10]);
    const rim = computeMeshTopologyInspector(mesh)!.boundaryLoops.find(loop => loop.edgeCount === 4)!;
    const cap = preparePlanarBoundaryCap(mesh, rim);
    const { positions, indices, first, second } = planarCapCrossingRequest(mesh, cap);
    const result = checkMeshCapIntersections(positions, indices, first, second);
    expect(result).toMatchObject({ complete: true, checkedPairs: 22, count: 0 });
    expect(capCrossingsAllowApply(result)).toBe(true);
  });

  it("refuses warped, self-crossing and overlapping planar boundaries", () => {
    const mesh = openCube();
    const [loop] = computeMeshTopologyInspector(mesh)!.boundaryLoops;
    mesh.positions[6 * 3 + 2] = 1.5;
    expect(() => preparePlanarBoundaryCap(mesh, loop)).toThrow(/not planar/);
    mesh.positions.set([0, 1, 1, 1, 1, 1], 6 * 3);
    expect(() => preparePlanarBoundaryCap(mesh, loop)).toThrow(/crosses or overlaps itself/);

    const sheet = makeMesh([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], [0, 1, 2, 0, 2, 3]);
    expect(() => preparePlanarBoundaryCap(sheet, computeMeshTopologyInspector(sheet)!.boundaryLoops[0]))
      .toThrow(/overlap a coplanar face/);
  });

  it("caps a concave planar hole and leaves the other loop open", () => {
    const ring = [0, 0, 3, 0, 3, 3, 1.5, 1.5, 0, 3];
    const positions = [0, 1].flatMap(z => Array.from({ length: 5 }, (_, i) => [ring[i * 2], ring[i * 2 + 1], z]).flat());
    const indices = Array.from({ length: 5 }, (_, i) => {
      const next = (i + 1) % 5;
      return [i, next, next + 5, i, next + 5, i + 5];
    }).flat();
    const mesh = makeMesh(positions, indices);
    const before = computeMeshTopologyInspector(mesh)!;
    expect(before.boundaryLoops).toHaveLength(2);
    const cap = preparePlanarBoundaryCap(mesh, before.boundaryLoops[1]);
    const after = computeMeshTopologyInspector(appendPlanarBoundaryCap(mesh, cap))!;
    expect(cap.indices).toHaveLength(9);
    expect(after).toMatchObject({ faceCount: 13, boundaryEdgeCount: 5, eulerCharacteristic: 1, orientationConsistent: true });
    expect(after.boundaryLoops).toHaveLength(1);
  });
});
