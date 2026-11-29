import { describe, expect, it } from "vitest";
import { benchmarkScientificOperation, MATH3D_PLATFORM_DISCOVERY,
  MODULE_SCIENTIFIC_OPERATIONS, type ScientificOperationDescriptor } from "@math3d/core";
import { SCIENTIFIC_OPERATION_BINDINGS } from "./scientificOperationBindings";

const descriptorFor = (id: string): ScientificOperationDescriptor => {
  const descriptor = MATH3D_PLATFORM_DISCOVERY.get("scientific-operations", id);
  if (descriptor?.kind !== "scientific-operations") throw new Error(id);
  return descriptor;
};

describe("bounded scientific operation benchmark evidence", () => {
  it.each(MODULE_SCIENTIFIC_OPERATIONS)("benchmarks the verified $id fixture", async operation => {
    const descriptor = descriptorFor(operation.id);
    const binding = SCIENTIFIC_OPERATION_BINDINGS[operation.id];
    const report = await benchmarkScientificOperation({ id: operation.id,
      host: { environment: "server", implementations: [descriptor.implementationId] },
      input: descriptor.inputSchema.example, parameters: {}, iterations: 3,
      execute: binding.execute });
    expect(report.samples).toHaveLength(3);
    expect(report.samples.every(sample => Number.isFinite(sample.durationMs) &&
      sample.durationMs >= 0)).toBe(true);
    expect(report.meanMs).toBeGreaterThanOrEqual(0);
    expect(report.maxMs).toBeGreaterThanOrEqual(report.meanMs);
  });

  const special = [
    { id: "surface.curvature.compute", input: { surfaceSamples: {
      sampleCount: 2, K: [1, -1], H: [1, 0], k1: [1, 1], k2: [1, -1] } },
    parameters: { histogramBins: 2 } },
    { id: "surface.curvature.analytic-reference", input: { presetId: "plane" },
      parameters: { resolutionU: 3, resolutionV: 3 } },
    { id: "mesh.normals.compute", input: { mesh: {
      positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2] } }, parameters: {} },
  ];
  it.each(special)("checks and benchmarks $id on an independent reference", async fixture => {
    const descriptor = descriptorFor(fixture.id);
    const binding = SCIENTIFIC_OPERATION_BINDINGS[fixture.id];
    const output = await binding.execute(fixture.input, fixture.parameters) as Record<string, unknown>;
    if (fixture.id === "surface.curvature.compute") {
      const statistics = output.statistics as { K: { min: number; max: number } };
      expect(statistics.K.min).toBe(-1);
      expect(statistics.K.max).toBe(1);
    } else if (fixture.id === "surface.curvature.analytic-reference") {
      expect(output.sampleCount).toBe(9);
      expect(Array.from(output.gaussianCurvature as ArrayLike<number>)).toEqual(Array(9).fill(0));
    } else {
      expect(Array.from(output.normals as ArrayLike<number>))
        .toEqual([0, 0, 1, 0, 0, 1, 0, 0, 1]);
      const reversed = await binding.execute({ mesh: { positions: (fixture.input as {
        mesh: { positions: number[] } }).mesh.positions, indices: [0, 2, 1] } }, {});
      expect(Array.from((reversed as { normals: ArrayLike<number> }).normals))
        .toEqual([0, 0, -1, 0, 0, -1, 0, 0, -1]);
    }
    const report = await benchmarkScientificOperation({ id: fixture.id,
      host: { environment: "server", implementations: [descriptor.implementationId] },
      input: fixture.input, parameters: fixture.parameters, iterations: 3,
      execute: binding.execute });
    expect(report.samples).toHaveLength(3);
    expect(report.meanMs).toBeGreaterThanOrEqual(0);
  });
});
