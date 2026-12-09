import { describe, expect, it } from "vitest";
import { CURVE_WORKER_INTERSECTION_LIMIT, executeCurveWorkerRequest, type CurveWorkerRequest } from "./curveComputation";

const request = (operation: CurveWorkerRequest["operation"], points: number[], parameters?: CurveWorkerRequest["parameters"]): CurveWorkerRequest => ({
  requestId: "numerical-check", operation, curveId: "check", curveRevision: 1, curveFingerprint: "check", dependencies: [], backendVersion: "v2",
  tolerance: 1e-7, targetCount: points.length / 3, workload: "1k", positions: Float64Array.from(points), parameters, consumers: ["viewport"] });
const run = (input: CurveWorkerRequest) => executeCurveWorkerRequest(input, () => {}, () => false);

describe("Curve worker mathematical contracts", () => {
  it("rejects projected XY crossings and finds genuine crossings in a vertical plane", async () => {
    const separated = await run(request("intersections", [-1,-1,0, 1,1,0, -1,1,10, 1,-1,10]));
    expect(separated.statistics.intersections).toBe(0);
    const vertical = await run(request("intersections", [0,-1,-1, 0,1,1, 0,-1,1, 0,1,-1]));
    expect(vertical.statistics.intersections).toBe(1); expect(Array.from(vertical.output)).toEqual([0, 0, 0]);
    expect(vertical.warnings.join(" ")).toContain("proximity candidates");
  });
  it("computes first/second differences on nonuniform parameters, including endpoints", async () => {
    const ts = [0, 0.1, 0.4, 1];
    const input = { ...request("differential-field", ts.flatMap(t => [t, t*t, 0])), parameterValues: Float64Array.from(ts) };
    const result = await run(input);
    ts.forEach((t, i) => { expect(result.output[i * 6]).toBeCloseTo(1, 12); expect(result.output[i * 6 + 1]).toBeCloseTo(2 * t, 12); expect(result.output[i * 6 + 4]).toBeCloseTo(2, 12); });
    expect(result.statistics.parameterBasis).toBe("provided parameter");
    await expect(run({ ...input, parameterValues: Float64Array.from([0, 0, 1, 2]) })).rejects.toThrow(/strictly increasing/);
  });
  it("publishes measured spline fitting and qualifies translation without a normal-offset claim", async () => {
    const points = [0,0,0, 0,1,0, 0,2,0];
    const selection = await run(request("spline-fit", points, { controlPoints: 2 }));
    expect(selection.statistics).toMatchObject({ residualReported: true, toleranceValidated: true, accepted: true });
    expect(selection.warnings.join(" ")).toContain("no global error bound");
    const translated = await run(request("derived-operation", points, { operation: "translate-y", offset: 0.1 }));
    expect(translated.statistics.operation).toBe("translate-y");
    expect(translated.warnings.join(" ")).toContain("not a geometric normal offset");
    await expect(run(request("derived-operation", points, { operation: "unknown" }))).rejects.toThrow(/Only Y translation/);
  });
  it("rejects excessive intersection workloads before entering quadratic work", async () => {
    const input = request("intersections", Array.from({ length: (CURVE_WORKER_INTERSECTION_LIMIT + 2) * 3 }, (_, i) => i));
    await expect(run({ ...input, workload: "10k" })).rejects.toThrow(/segment budget/);
  });
});
