import { describe, expect, it } from "vitest";
import { evaluateSpline, fitSplineToPoints } from "@math3d/core";
import { packSplineFitResult, splineFitExportJson, unpackSplineFitArtifact } from "./splineFitArtifact";
import { executeCurveWorkerRequest, type CurveWorkerRequest } from "./curveComputation";

const request = (positions: number[], parameters: CurveWorkerRequest["parameters"] = {}): CurveWorkerRequest => ({
  requestId: "fit", operation: "spline-fit", curveId: "source", curveRevision: 2, curveFingerprint: "source-2", dependencies: [], backendVersion: "curve-worker-v3",
  tolerance: 1e-10, targetCount: positions.length / 3, workload: "10k", positions: Float64Array.from(positions), parameters, consumers: ["derived"] });

describe("portable measured spline artifacts", () => {
  it("round-trips the fitted definition, observations, parameter grid, and measured residuals", () => {
    const parameters = Array.from({ length: 31 }, (_, i) => i / 30), points = parameters.map(t => ({ x: t, y: t * t }));
    const fit = fitSplineToPoints(points, { id: "fit", name: "Fit", dimension: 2, degree: 2, controlPoints: 3, parameters, tolerance: 1e-12 });
    const packed = packSplineFitResult(fit), artifact = { ...packed, curveId: "source", cacheKey: "cache" };
    const restored = unpackSplineFitArtifact(artifact);
    expect(restored.definition.controlPoints).toEqual(fit.definition.controlPoints);
    expect(restored.observations).toEqual(fit.observations); expect(restored.residuals).toEqual(fit.residuals);
    const portable = JSON.parse(splineFitExportJson(restored, { curveId: "source", curveRevision: 2, units: { position: "m" } }));
    expect(portable.schema).toBe("math3d.spline-fit/v1"); expect(portable.source.units.position).toBe("m");
    portable.samples.forEach((s: { parameter: number; position: number[]; residual: number }) => {
      const p = evaluateSpline(portable.definition, s.parameter);
      expect(Math.hypot(p.x - s.position[0], p.y - s.position[1])).toBe(s.residual);
    });
    expect(portable.accepted).toBe(true); expect(portable.samples).toHaveLength(31);
    expect(() => unpackSplineFitArtifact({ ...artifact, statistics: { ...packed.statistics, accepted: false } })).toThrow(/summary/);
    expect(() => unpackSplineFitArtifact({ ...artifact, output: packed.output.slice(1) })).toThrow(/artifact/);
    const invalid = packed.output.slice(); invalid[packed.statistics.residualOffset] = -1;
    expect(() => unpackSplineFitArtifact({ ...artifact, output: invalid })).toThrow(/residual/);
  });

  it("retains an omitted closed-source seam as an explicit added observation", async () => {
    const input = { ...request([1,0,0, 0,1,0, -1,0,0, 0,-1,0], { dimension: 2, degree: 3, controlPoints: 5, closed: true, domainMax: 1 }), parameterValues: Float64Array.from([0, 0.25, 0.5, 0.75]) };
    const output = await executeCurveWorkerRequest(input, () => {}, () => false);
    expect(output.statistics).toMatchObject({ originalSampleCount: 4, sampleCount: 5, closureSampleAdded: true, accepted: true });
    const fit = unpackSplineFitArtifact({ ...output, curveId: input.curveId, cacheKey: "closed" });
    expect(fit.definition.closed).toBe(true); expect(fit.definition.periodic).toBe(false);
    expect(evaluateSpline(fit.definition, 0)).toEqual(evaluateSpline(fit.definition, 1));
    expect(fit.parameters.at(-1)).toBe(1);
  });

  it("can cancel during least-squares solving instead of completing an unwanted fit", async () => {
    const positions = Array.from({ length: 10_000 }, (_, i) => [i / 9999, Math.sin(i / 100), 0]).flat();
    let cancelled = false;
    await expect(executeCurveWorkerRequest(request(positions, { degree: 3, controlPoints: 32 }), progress => {
      if (progress.phase === "solving banded spline least squares") cancelled = true;
    }, () => cancelled)).rejects.toMatchObject({ name: "AbortError" });
    expect(cancelled).toBe(true);
  });
});
