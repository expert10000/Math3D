import { it, expect } from "vitest";
import {
  ringTriangleMesh,
  torusMeshStudy,
  torusMeshOBJ,
  runLanguageCommand,
  torusMeshCommand,
} from "@math3d/core";
it("N99 welds both seams and uses every directed edge once", () => {
  const { positions, indices } = ringTriangleMesh(3, 1, 8);
  expect(positions.length).toBe(192);
  const edges = new Set<number>();
  for (let i = 0; i < indices.length; i++) {
    const a = indices[i],
      b = indices[i - (i % 3) + ((i + 1) % 3)];
    expect(a).toBeLessThan(64);
    edges.add(a * 64 + b);
  }
  expect(edges.size).toBe(384);
  for (const e of edges) expect(edges.has((e % 64) * 64 + Math.floor(e / 64))).toBe(true);
});
it("N100 measures refinements and reproduces the independent polygonal volume formula", () => {
  const { levels, reference } = torusMeshStudy(3, 1, 64);
  expect(levels.map((v) => v.n)).toEqual([8, 16, 32, 64]);
  for (const [i, l] of levels.entries()) {
    const step = (2 * Math.PI) / l.n;
    expect(l.volume / reference.volume).toBeCloseTo((Math.sin(step) / step) ** 2, 6);
    if (i) {
      expect(l.relativeAreaError).toBeLessThan(levels[i - 1].relativeAreaError);
      expect(l.relativeVolumeError).toBeLessThan(levels[i - 1].relativeVolumeError);
    }
    expect(l.chi).toBe(0);
    expect(l.validVertices).toBe(l.vertices);
    expect(l.gaussBonnetError).not.toBeNull();
    expect(l.gaussBonnetError!).toBeLessThan(1e-5);
    expect(l.outerK).toBeGreaterThan(0);
    expect(l.innerK).toBeLessThan(0);
  }
});
it("N101 keeps topology and signed Gaussian curvature under rescaling", () => {
  const a = torusMeshStudy(4, 1, 16).levels[1],
    b = torusMeshStudy(8, 2, 16).levels[1];
  expect(b.area / a.area).toBeCloseTo(4, 8);
  expect(b.volume / a.volume).toBeCloseTo(8, 8);
  expect(b.innerK! / a.innerK!).toBeCloseTo(0.25, 5);
  expect(b.chi).toBe(a.chi);
});
it("N102 resolves the scientific command, rejects invalid studies and exports the measured triangles", () => {
  const cmd = torusMeshCommand(3, 1, 8);
  expect(runLanguageCommand(cmd)).toMatchObject({
    kind: "Scientific",
    data: torusMeshStudy(3, 1, 8),
    evidence: { source: cmd, coordinates: "binary32" },
  });
  for (const bad of ["1,1,8", "200,1,8", "3,1,12", "3,1,128", "3,1", "3,0,16"])
    expect(() => runLanguageCommand("M3DTorusMeshStudy[" + bad + "]")).toThrow();
  expect(() => torusMeshStudy(3, 1, 16, AbortSignal.abort())).toThrow(/Cancelled/);
  const obj = torusMeshOBJ(3, 1, 8).trim().split("\n");
  expect(obj.filter((s) => s.startsWith("v "))).toHaveLength(64);
  expect(obj.filter((s) => s.startsWith("f "))).toHaveLength(128);
  expect(obj.at(-1)).toBe("f 64 1 57");
});
