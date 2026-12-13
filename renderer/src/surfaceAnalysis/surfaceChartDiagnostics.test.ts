import { describe, expect, it } from "vitest";
import { adaptSurfaceDefinition } from "./infrastructure";
import { createSurfaceChartDiagnostics, createSurfaceChartPayload } from "./surfaceChartDiagnostics";
import { surfaceChartLandmarks } from "./surfaceChartLandmarks";

const definition = adaptSurfaceDefinition({
  id: "plane", revision: 3, label: "Plane", representation: "parametric", familyId: "plane",
  expressions: { x: "u", y: "2v", z: "0" },
  domain: { kind: "parameter", u: { min: 0, max: 1, periodic: true }, v: { min: 0, max: 1 } },
});
const grid = (position: (u: number, v: number) => readonly [number, number, number]) => [0, 0.5, 1].flatMap((u) => [0, 0.5, 1].map((v) => ({ parameter: [u, v] as const, position: position(u, v), normal: [0, 0, 1] as const })));

describe("Surface chart diagnostics", () => {
  it("computes rank, metric determinant, area scale and documented distortions", () => {
    const result = createSurfaceChartDiagnostics({ definition, samples: grid((u, v) => [u, 2 * v, 0]) });
    expect(result.sampleCount).toBe(9);
    expect(Array.from(result.jacobianRank)).toEqual(new Array(9).fill(2));
    expect(Array.from(result.metricDeterminant)).toEqual(new Array(9).fill(4));
    expect(Array.from(result.areaScale)).toEqual(new Array(9).fill(2));
    expect(Array.from(result.areaDistortion)).toEqual(new Array(9).fill(1));
    expect(result.references.angle).toContain("π/2");
  });

  it("publishes periodic seams, domain boundaries and a future atlas contract", () => {
    const result = createSurfaceChartDiagnostics({ definition, samples: grid((u, v) => [u, v, 0]) });
    expect(result.domain.periodicSeams).toEqual(["u"]);
    expect(result.overlays.find((entry) => entry.kind === "boundary")?.surfacePolylines).toHaveLength(4);
    const seam = result.overlays.find((entry) => entry.kind === "seam");
    expect(seam?.parameterPolylines).toEqual([[[0, 0], [0, 1]], [[1, 0], [1, 1]]]);
    expect(seam?.surfacePolylines).toEqual([
      [[0, 0, 0], [0, 0.5, 0], [0, 1, 0]], [[1, 0, 0], [1, 0.5, 0], [1, 1, 0]],
    ]);
    expect(result.atlas).toMatchObject({ version: 1, overlaps: [] });
  });

  it("detects scale-aware degeneracy and orientation reversal", () => {
    const collapsed = createSurfaceChartDiagnostics({ definition, samples: grid((u) => [u, 0, 0]) });
    expect(collapsed.regions.degenerate.length).toBe(9);
    const reversed = createSurfaceChartDiagnostics({ definition, samples: grid((u, v) => [u, -v, 0]) });
    expect(reversed.regions.orientationFlip.length).toBe(9);
  });

  it("wraps the chart in the canonical Surface result envelope", () => {
    const chart = createSurfaceChartDiagnostics({ definition, samples: grid((u, v) => [u, v, 0]) });
    const payload = createSurfaceChartPayload({ definition, method: "analytic", chart });
    expect(payload).toMatchObject({ surfaceRevision: 3, method: "analytic", data: { kind: "chart", sampleCount: 9 } });
  });

  it("finds tied extrema, sampled zeros and indexed sign crossings without crossing invalid samples", () => {
    const chart = createSurfaceChartDiagnostics({ definition, samples: grid((u, v) => [u, 2 * v, 0]) });
    const field = new Float64Array([-2, NaN, 0, 2, NaN, 2, 2, 2, 2]);
    const result = surfaceChartLandmarks({ ...chart, areaDistortion: field }, "areaDistortion");
    expect(result.range).toEqual({ min: -2, max: 2 });
    expect(result.minimum).toEqual([0]);
    expect(result.maximum).toEqual([3, 5, 6, 7, 8]);
    expect(result.zero).toEqual([2]);
    expect(result.crossings).toEqual([{ u: .25, v: 0, samples: [0, 3] }]);
  });

  it("retains a finite zero determinant at rank loss and withholds an unavailable curvature field", () => {
    const chart = createSurfaceChartDiagnostics({ definition, samples: grid((u) => [u, 0, 0]) });
    const determinant = surfaceChartLandmarks(chart, "metricDeterminant");
    expect(determinant.range).toEqual({ min: 0, max: 0 });
    expect(determinant.minimum).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(determinant.maximum).toEqual(determinant.minimum);
    expect(determinant.zero).toEqual(determinant.minimum);
    expect(surfaceChartLandmarks(chart, "K").range).toBeNull();
  });
});
