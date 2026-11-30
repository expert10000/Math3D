import { describe, expect, it } from "vitest";
import { TRIANGLE_MESH_CURVATURE_PARAMETERS } from "./meshDifferentialGeometry";
import {
  catenoidReference, cylinderReference, measureCurvatureReference, torusReference,
  type CurvatureReference, type ErrorLimits, type ReferenceMeasurement,
} from "./meshCurvatureNumericalReference";

type ReportRow = {
  surface: string;
  resolution: string;
  method: string;
  methodVersion: number;
  measurement: ReferenceMeasurement;
};

const catenoidLimits: ErrorLimits[] = [
  { K: { rmse: 0.02, max: 0.03 }, H: { rmse: 0.02, max: 0.025 } },
  { K: { rmse: 0.005, max: 0.008 }, H: { rmse: 0.005, max: 0.007 } },
  { K: { rmse: 0.002, max: 0.003 }, H: { rmse: 0.002, max: 0.003 } },
];
const cylinderLimits: ErrorLimits = {
  K: { rmse: 1e-9, max: 1e-9 }, H: { rmse: 1e-5, max: 1e-5 },
};
const torusLimits: ErrorLimits[] = [
  { K: { rmse: 0.02, max: 0.04 }, H: { rmse: 0.025, max: 0.04 } },
  { K: { rmse: 0.006, max: 0.012 }, H: { rmse: 0.008, max: 0.012 } },
  { K: { rmse: 0.002, max: 0.004 }, H: { rmse: 0.002, max: 0.004 } },
];

const row = (reference: CurvatureReference, resolution: string, limits: ErrorLimits): ReportRow => ({
  surface: reference.name,
  resolution,
  method: TRIANGLE_MESH_CURVATURE_PARAMETERS.method,
  methodVersion: TRIANGLE_MESH_CURVATURE_PARAMETERS.version,
  measurement: measureCurvatureReference(reference, limits),
});

describe("Mesh curvature multi-resolution error report", () => {
  it("records K and H RMSE, maximum error, count, and status for all three physical surfaces", () => {
    const report = [
      row(catenoidReference(16, 8), "16 azimuth x 8 axial", catenoidLimits[0]),
      row(catenoidReference(32, 16), "32 azimuth x 16 axial", catenoidLimits[1]),
      row(catenoidReference(64, 32), "64 azimuth x 32 axial", catenoidLimits[2]),
      row(cylinderReference(16, 8), "16 azimuth x 8 axial", cylinderLimits),
      row(cylinderReference(32, 16), "32 azimuth x 16 axial", cylinderLimits),
      row(cylinderReference(64, 32), "64 azimuth x 32 axial", cylinderLimits),
      row(torusReference(16, 12), "16 major x 12 minor", torusLimits[0]),
      row(torusReference(32, 24), "32 major x 24 minor", torusLimits[1]),
      row(torusReference(64, 48), "64 major x 48 minor", torusLimits[2]),
    ];
    // The JSON line is a machine-readable test receipt for refreshing the
    // checked-in human report; even a failed row retains its explicit status.
    console.log(`MESH_CURVATURE_REPORT_JSON=${JSON.stringify(report)}`);
    expect(report.map((entry) => entry.measurement.status)).toEqual(Array(9).fill("passed"));
    for (const offset of [0, 6]) { // Catenoid and torus should converge.
      const series = report.slice(offset, offset + 3).map((entry) => entry.measurement);
      for (const field of ["K", "H"] as const) {
        expect(series[1][field]!.rmse).toBeLessThan(series[0][field]!.rmse);
        expect(series[2][field]!.rmse).toBeLessThan(series[1][field]!.rmse);
        expect(series[1][field]!.max).toBeLessThan(series[0][field]!.max);
        expect(series[2][field]!.max).toBeLessThan(series[1][field]!.max);
      }
    }
  });
});
