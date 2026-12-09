import { describe, expect, it } from "vitest";
import { createSurfacePipelineProfileSource } from "./surfacePipelineProfile";
import { createSurfaceCurvatureField } from "./surfaceCurvature";

describe("Surface pipeline numerical fixture", () => {
  it("uses the actual numerical engine and retains cylinder truth at boundaries and seams", () => {
    const source = createSurfacePipelineProfileSource(100), field = createSurfaceCurvatureField(source);
    expect(field.validDomainCount).toBe(100);
    expect(field.meanCurvature.every(value => Math.abs(value - .5) < 2e-4)).toBe(true);
    expect(field.gaussianCurvature.every(value => Math.abs(value) < 2e-4)).toBe(true);
    expect(field.directionValidityMask.every(value => value === 1)).toBe(true);
    expect(field.parameters[0]).toBe(0);
    expect(field.parameters[18]).toBe(2 * Math.PI);
  });
  it.each([NaN, 0, 3, 100001, 4.5])("refuses invalid profile size %s", count => {
    expect(() => createSurfacePipelineProfileSource(count)).toThrow(RangeError);
  });
});
