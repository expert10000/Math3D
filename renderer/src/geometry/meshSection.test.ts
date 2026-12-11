import { describe, expect, it } from "vitest";
import { computeMeshSection, sectionPlaneNormalFromPreset } from "./meshSection";
import { triangulateSectionCap } from "./meshSectionRegions";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";

const mkMesh = (positions: number[], indices: number[]): Pick<SurfaceMeshData, "positions" | "indices"> => ({
  positions: new Float32Array(positions),
  indices: new Uint32Array(indices),
});

const centerCut = { origin: { x: 0, y: 0, z: 0 }, normal: { x: 0, y: 0, z: 1 } };

function rectangularSolids(rectangles: [number, number, number][], holeRadius?: number) {
  const positions: number[] = [], indices: number[] = [];
  const quad = (a: number, b: number, c: number, d: number) => indices.push(a,b,c,a,c,d);
  for (const [x, y, radius] of rectangles) {
    const base = positions.length / 3;
    for (const z of [-1, 1]) {
      for (const r of holeRadius === undefined ? [radius] : [radius, holeRadius]) {
        for (const [sx, sy] of [[-1,-1],[1,-1],[1,1],[-1,1]]) positions.push(x + sx*r, y + sy*r, z);
      }
    }
    const step = holeRadius === undefined ? 4 : 8;
    for (let i = 0; i < 4; i++) {
      const a = i + base, b = (i + 1) % 4 + base;
      quad(a, b, b + step, a + step);
      if (holeRadius !== undefined) {
        quad(a + 4, a + 12, b + 12, b + 4);
        quad(a, a + 4, b + 4, b);
        quad(a + 8, b + 8, b + 12, a + 12);
      }
    }
    if (holeRadius === undefined) {
      quad(base, base + 3, base + 2, base + 1);
      quad(base + 4, base + 5, base + 6, base + 7);
    }
  }
  return mkMesh(positions, indices);
}

describe("meshSection", () => {
  it("subtracts the hole in a square tube and triangulates only material with either plane normal", () => {
    const mesh = rectangularSolids([[0, 0, 2]], 1);
    for (const z of [-1, 1]) {
      const cut = computeMeshSection(mesh, { ...centerCut, normal: { x: 0, y: 0, z } });
      expect(cut).toMatchObject({ area: 12, areaUnavailableReason: null, curveLength: 24, closed: true });
      expect(cut.equivalentRadius).toBeCloseTo(Math.sqrt(12 / Math.PI), 12);
      expect(cut.regions.map(region => region.holes.length)).toEqual([1]);
      const cap = triangulateSectionCap(cut.regions)!;
      const samples = [-.75, 0, .75].flatMap(x => [-.75, 0, .75].map(y => [x, y]));
      let area = 0, fillsMaterial = false;
      for (let i = 0; i < cap.indices.length; i += 3) {
        const [a, b, c] = cap.indices.slice(i, i + 3).map(index => cap.positions.slice(index * 3, index * 3 + 3));
        const side = (p: number[], q: number[], x: number, y: number) =>
          (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
        const inside = (x: number, y: number) => {
          const signs = [side(a,b,x,y), side(b,c,x,y), side(c,a,x,y)];
          return signs.every(v => v >= 0) || signs.every(v => v <= 0);
        };
        area += Math.abs(side(a, b, c[0], c[1])) / 2;
        fillsMaterial ||= inside(1.5, 0);
        for (const [x, y] of samples) expect(inside(x, y)).toBe(false);
      }
      expect(area).toBeCloseTo(12, 12);
      expect(fillsMaterial).toBe(true);
    }
  });

  it("adds disconnected material and islands inside a hole", () => {
    const disjoint = computeMeshSection(rectangularSolids([[0, 0, 1], [4, 0, .5]]), centerCut);
    expect(disjoint.area).toBe(5);
    expect(disjoint.regions.map(region => region.holes.length)).toEqual([0, 0]);
    const tube = rectangularSolids([[0, 0, 2]], 1);
    const island = rectangularSolids([[0, 0, .5]]);
    const nested = computeMeshSection(mkMesh([...tube.positions, ...island.positions],
      [...tube.indices!, ...Array.from(island.indices!, i => i + tube.positions.length / 3)]), centerCut);
    expect(nested.area).toBe(13);
    expect(nested.regions.map(region => region.holes.length)).toEqual([1, 0]);
  });

  it("keeps section curves but withholds area and fill for open, touching and crossing boundaries", () => {
    const open = mkMesh([-1,-1,-1, 1,-1,1, 0,1,1], [0,1,2]);
    for (const [mesh, reason] of [
      [open, /open/],
      [rectangularSolids([[0, 0, 1], [2, 2, 1]]), /touch/],
      [rectangularSolids([[0, 0, 1], [.75, .3, 1]]), /cross/],
    ] as const) {
      const cut = computeMeshSection(mesh, centerCut);
      expect(cut.curveLength).toBeGreaterThan(0);
      expect(cut.area).toBeNull();
      expect(cut.areaUnavailableReason).toMatch(reason);
      expect(cut.equivalentRadius).toBeNull();
      expect(triangulateSectionCap(cut.regions)).toBeNull();
    }
  });

  it("withholds coplanar area and retains the available perimeter", () => {
    const cut = computeMeshSection(rectangularSolids([[0, 0, 1]]), { ...centerCut, origin: { x: 0, y: 0, z: 1 } });
    expect(cut.curveLength).toBe(8);
    expect(cut.area).toBeNull();
    expect(cut.areaUnavailableReason).toContain("overlaps a mesh face");
    expect(cut.regions).toEqual([]);
  });

  it("builds a circular section for an octahedron sphere proxy", () => {
    const mesh = mkMesh(
      [
        1, 0, 0, // 0
        -1, 0, 0, // 1
        0, 1, 0, // 2
        0, -1, 0, // 3
        0, 0, 1, // 4
        0, 0, -1, // 5
      ],
      [
        0, 2, 4,
        2, 1, 4,
        1, 3, 4,
        3, 0, 4,
        2, 0, 5,
        1, 2, 5,
        3, 1, 5,
        0, 3, 5,
      ]
    );
    const section = computeMeshSection(
      mesh,
      {
        origin: { x: 0, y: 0, z: 0.2 },
        normal: { x: 0, y: 0, z: 1 },
      },
      1e-6
    );
    expect(section.segmentCount).toBeGreaterThan(0);
    expect(section.curveLength).toBeGreaterThan(0);
    expect(section.area).toBeGreaterThan(0);
    expect(section.closedPolygons.length).toBeGreaterThan(0);
  });

  it("returns zero result when plane misses mesh", () => {
    const mesh = mkMesh(
      [
        0, 0, 0,
        1, 0, 0,
        0, 1, 0,
      ],
      [0, 1, 2]
    );
    const section = computeMeshSection(
      mesh,
      {
        origin: { x: 0, y: 0, z: 3 },
        normal: { x: 0, y: 0, z: 1 },
      },
      1e-6
    );
    expect(section.segmentCount).toBe(0);
    expect(section.polylines.length).toBe(0);
    expect(section.area).toBe(0);
  });

  it("maps plane presets and normalizes custom", () => {
    expect(sectionPlaneNormalFromPreset("xy", { x: 9, y: 9, z: 9 })).toEqual({ x: 0, y: 0, z: 1 });
    expect(sectionPlaneNormalFromPreset("yz", { x: 9, y: 9, z: 9 })).toEqual({ x: 1, y: 0, z: 0 });
    expect(sectionPlaneNormalFromPreset("xz", { x: 9, y: 9, z: 9 })).toEqual({ x: 0, y: 1, z: 0 });
    const custom = sectionPlaneNormalFromPreset("custom", { x: 0, y: 4, z: 0 });
    expect(custom.x).toBe(0);
    expect(custom.y).toBe(1);
    expect(custom.z).toBe(0);
  });
});
