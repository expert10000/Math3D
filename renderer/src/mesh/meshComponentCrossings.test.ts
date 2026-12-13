import { describe, expect, it } from "vitest";
import { checkMeshComponentCrossings, MAX_CROSSING_PAIR_CHECKS, meshCrossingFacePatch } from "./meshComponentCrossings";

const crossing = [-1, -1, 0, 1, -1, 0, 0, 1, 0, 0, -.5, -1, 0, -.5, 1, 0, .8, 0];
const horizontal = [0, 0, 0, 2, 0, 0, 0, 2, 0];
const indices = Uint32Array.of(0, 1, 2, 3, 4, 5);
const first = Uint32Array.of(0);
const second = Uint32Array.of(1);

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
