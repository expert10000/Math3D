import { describe, expect, it } from "vitest";
import { benchmarkScientificOperation, MATH3D_PLATFORM_DISCOVERY,
  type ScientificOperationDescriptor } from "@math3d/core";
import { parametricSurfaceCurvatureOperation,
  type ParametricSurfaceSource } from "./parametricCurvatureOperation";

const descriptor = MATH3D_PLATFORM_DISCOVERY.get("scientific-operations",
  "surface.curvature.parametric") as ScientificOperationDescriptor;
const host = { environment: "browser" as const,
  implementations: [descriptor.implementationId] };
const cases: readonly { name: string; surface: ParametricSurfaceSource;
  resolution: number; maximumRmse: number }[] = [
  { name: "plane", surface: { kind: "parametric", expressions: { x: "u", y: "v", z: "0" },
    domain: { u: { min: -2, max: 2 }, v: { min: -2, max: 2 } },
    lengthUnit: "scene-unit", referencePresetId: "plane" }, resolution: 5, maximumRmse: 1e-10 },
  { name: "saddle", surface: { kind: "parametric", expressions: { x: "u", y: "v", z: "uv" },
    domain: { u: { min: -1.5, max: 1.5 }, v: { min: -1.5, max: 1.5 } },
    lengthUnit: "scene-unit", orientationSign: 1, referencePresetId: "saddle" },
    resolution: 7, maximumRmse: 0.01 },
];

describe("parametric curvature reference, tolerance, and benchmark evidence", () => {
  it.each(cases)("compares $name with independent exact derivatives", ({ surface, resolution,
    maximumRmse }) => {
    const result = parametricSurfaceCurvatureOperation.execute({ surface,
      parameters: { resolutionU: resolution, resolutionV: resolution,
        absoluteTolerance: 0.001, relativeTolerance: 0.01 } });
    const report = result.validation;
    expect(report.finiteValues).toBe(true);
    expect(report.domainCoverage).toBe(1);
    expect(report.referenceStatus).toBe("passed");
    expect(report.referenceComparedCount).toBe(resolution * resolution);
    expect(report.referenceRmse).not.toBeNull();
    expect(report.referenceRmse!).toBeLessThanOrEqual(maximumRmse);
    expect(report.referenceMaximumAbsoluteError).not.toBeNull();
  });

  it("records a descriptor-driven benchmark for the plane reference case", async () => {
    const report = await benchmarkScientificOperation({ id: descriptor.id, host,
      input: { surface: cases[0].surface }, parameters: { resolutionU: 5, resolutionV: 5 },
      iterations: 3, execute: (input, parameters) => parametricSurfaceCurvatureOperation.execute({
        surface: (input as { surface: ParametricSurfaceSource }).surface,
        parameters: parameters as { resolutionU: number; resolutionV: number },
      }) });
    expect(report.operationId).toBe(descriptor.id);
    expect(report.samples).toHaveLength(3);
    expect(report.meanMs).toBeGreaterThanOrEqual(0);
    expect(report.maxMs).toBeGreaterThanOrEqual(report.meanMs);
  });
});
