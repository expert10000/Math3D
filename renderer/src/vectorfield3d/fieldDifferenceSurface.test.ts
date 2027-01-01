import { expect, it } from "vitest";
import { createVectorField3DDocument, vectorField3DExpression } from "@math3d/core";
import { extractDifferenceSurface } from "./fieldDifferenceSurface";
import { exportVectorField3DIsosurfaceGltf } from "./exportVectorField3DIsosurface";
import { fieldStudies } from "./fieldStudies";

it("extracts two physical planes at |x|=0.5 and exports both exact generations", () => {
  const component = (value: string) => vectorField3DExpression(value, "m/s");
  const make = (key: string, expression: string) => createVectorField3DDocument({ ...fieldStudies[0].document.source,
    field: { kind: "expressions", components: [component(expression), component("0"), component("0")] } }, { stableKey: key });
  const a = make("surface-a", "x"), b = make("surface-b", "0");
  const input = { a, b, clip: [[-1, 1], [-1, 1], [-1, 1]], level: .5, budget: 20000, transfers: {} } as const;
  const { geometry, provenance } = extractDifferenceSurface(input);
  expect(geometry.triangleCount).toBeGreaterThan(0);
  expect(geometry.topology.connectedComponents).toBe(2);
  for (let i = 0; i < geometry.positions.length; i += 3) expect(Math.abs(geometry.positions[i]!)).toBeCloseTo(.5, 6);
  const gltf = JSON.parse(exportVectorField3DIsosurfaceGltf(geometry, provenance));
  expect(gltf.extras.math3dScientificSource.comparison.sources.map((s: {identity: unknown}) => s.identity)).toEqual([a.identity, b.identity]);
  const identical = extractDifferenceSurface({ ...input, b: make("copy-a", "x") });
  expect(identical.geometry.triangleCount).toBe(0);
  expect(identical.provenance.range).toEqual([0, 0]);
});
