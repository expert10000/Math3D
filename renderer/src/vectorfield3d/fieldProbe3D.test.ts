import { expect, it } from "vitest";
import { createLorenzDynamicsLab, vectorField3DSliceCoordinates } from "@math3d/core";
import { portableScientificProjectFixture } from "../../../tests/fixtures/graph-field/portableScientificProject";
import { fieldProbe3D, fieldProbeDistance } from "./fieldProbe3D";

it("keeps the continuous ray coordinate and measures physical displacements", () => {
  const document = createLorenzDynamicsLab();
  const hit = [1 / 3, 0, 3] as const;
  expect(fieldProbe3D(document, hit, document.workspace.clipBounds)).toBe(hit);
  expect(fieldProbeDistance([0, 0, 1], [3, 4, 1], document.source.axes))
    .toMatchObject({ delta: [3, 4, 0], distance: 5 });
  const [x, y, z] = document.source.axes;
  expect(fieldProbeDistance([0, 0, 1], [3, 4, 1], [x, y, { ...z, unit: "m" }]).distance).toBeNull();
  expect(() => fieldProbe3D(document, [1e6, 0, 3], document.workspace.clipBounds)).toThrow(/clip/);
});

it("chooses verified lattice nodes inside the clip and rejects a clip with no sample", () => {
  const { document } = portableScientificProjectFixture();
  const axes = ([0, 1, 2] as const).map(axis => vectorField3DSliceCoordinates(document, axis));
  const [x, y, z] = axes.map(axis => axis[1]!);
  const [nextX, nextY, nextZ] = axes.map(axis => axis[2]!);
  const midX = (x! + nextX!) / 2;
  expect(fieldProbe3D(document, [midX, y!, z!], [[midX, nextX!], [y!, nextY!], [z!, nextZ!]]))
    .toEqual([nextX, y, z]);
  expect(() => fieldProbe3D(document, [midX, y!, z!],
    [[midX, midX], [y!, nextY!], [z!, nextZ!]])).toThrow(/No verified lattice point/);
});
