import { it, expect } from "vitest";
import { meshHomology as analyze, exampleBox, combineIndexedMeshes } from "@math3d/core";
import { periodicTorus } from "../graph2d/meshFixtures";
const box = exampleBox();
it("MK-N171–174 distinguishes closed, disconnected and punctured surfaces", () => {
  expect(analyze(box)).toMatchObject({ betti: [1, 0, 1], chi: 2, loops: [], cycles: [] });
  expect(analyze(combineIndexedMeshes(box, box, [5, 0, 0])).betti).toEqual([2, 0, 2]);
  const disk = analyze({ ...box, indices: box.indices.slice(3) });
  expect(disk.betti).toEqual([1, 0, 0]);
  expect(disk.loops).toHaveLength(1);
  const annulus = analyze({ ...box, indices: box.indices.slice(12) });
  expect(annulus.betti).toEqual([1, 1, 0]);
  expect(annulus.components[0]).toMatchObject({ genus: 0, boundaries: 2 });
});
it("reports torus generators as closed source edge paths", () => {
  const t = periodicTorus(),
    r = analyze(t);
  expect(r.betti).toEqual([1, 2, 1]);
  expect(r.components[0].genus).toBe(1);
  expect(r.cycles).toHaveLength(2);
  const edges = new Set(
    t.indices.map((v, i) => [v, t.indices[i - (i % 3) + ((i + 1) % 3)]].sort().join("/")),
  );
  for (const c of r.cycles) {
    expect(c[0]).toBe(c.at(-1));
    expect(new Set(c).size).toBe(c.length - 1);
    c.slice(1).forEach((v, i) => expect(edges.has([v, c[i]].sort().join("/"))).toBe(true));
  }
});
it("separates winding, non-manifold and invalid simplex cases", () => {
  const reversed = analyze({ ...box, indices: [0, 1, 2, ...box.indices.slice(3)] });
  expect(reversed.components[0]).toMatchObject({ orientable: true, coherent: false, genus: 0 });
  const pinch = analyze({ ...box, indices: [0, 1, 2, 0, 3, 4] });
  expect(pinch.badVertices).toEqual([0]);
  expect(pinch.components[0].genus).toBeNull();
  expect(analyze({ ...box, indices: [0, 1, 2, 1, 0, 3, 0, 1, 4] }).badEdges).toEqual([[0, 1]]);
  expect(() => analyze({ ...box, indices: [0, 1, 2, 1, 0, 2] })).toThrow(/duplicate/);
  expect(() => analyze(box, AbortSignal.abort())).toThrow();
});
it("detects a Möbius strip without assigning orientable genus", () => {
  const r = analyze({ ...box, indices: [0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5, 4, 5, 1, 1, 5, 0] });
  expect(r.components[0]).toMatchObject({ orientable: false, boundaries: 1, genus: null, betti: [1, 1, 0] });
});
