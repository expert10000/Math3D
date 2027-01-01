import { expect, it } from "vitest";
import { parseVectorField3DDocument, reviseVectorField3DWorkspace, serializeVectorField3DDocument } from "@math3d/core";
import { fieldStudies } from "./fieldStudies";
import { clipSeedGrid, fieldPlanePolygon } from "./fieldObliqueSlice";

const box = [[-1, 1], [-1, 1], [-1, 1]] as const;
it("clips the physical (111) plane to six edges and handles faces and tangent corners", () => {
  const section = fieldPlanePolygon({ origin: [0, 0, 0], normal: [2, 2, 2] }, box);
  expect(section).toHaveLength(6);
  for (const [x, y, z] of section) {
    expect(x + y + z).toBeCloseTo(0, 14);
    expect([x, y, z].sort()).toEqual([-1, 0, 1]);
  }
  expect(fieldPlanePolygon({ origin: [1, 0, 0], normal: [1, 0, 0] }, box)).toHaveLength(4);
  expect(fieldPlanePolygon({ origin: [1, 1, 1], normal: [1, 1, 1] }, box)).toEqual([]);
});
it("round-trips an exact section independently of the linked probe and source generation", () => {
  const source = fieldStudies[0].document, view = source.workspace!;
  const plane = { origin: [.125, 0, -.2], normal: [1, -3, 5], hit: [.125, 0, -.2] } as const;
  const edited = reviseVectorField3DWorkspace(source, { ...view, obliquePlane: plane });
  const restored = parseVectorField3DDocument(serializeVectorField3DDocument(edited));
  expect(restored.identity).toEqual(source.identity);
  expect(restored.workspace?.obliquePlane).toEqual(plane);
  expect(restored.workspace?.probe).toEqual(view.probe);
  expect(() => reviseVectorField3DWorkspace(source, { ...view,
    obliquePlane: { ...plane, normal: [0, 0, 0] } })).toThrow();
});
it("places rakes, planes and bounded 3D seed grids at exact physical endpoints", () => {
  expect(clipSeedGrid(box, [1, 2, 1])).toEqual([[0, -1, 0], [0, 1, 0]]);
  expect(clipSeedGrid(box, [2, 3, 1])).toHaveLength(6);
  const grid = clipSeedGrid(box, [4, 4, 2]);
  expect(grid).toHaveLength(32);
  expect(grid.at(-1)).toEqual([1, 1, 1]);
  expect(() => clipSeedGrid(box, [4, 4, 3])).toThrow();
  expect(() => clipSeedGrid(box, [1, 0, 3])).toThrow();
});
