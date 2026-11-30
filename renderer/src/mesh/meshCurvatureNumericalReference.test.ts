import { describe, expect, it } from "vitest";
import {
  cylinderReference, measureCurvatureReference, torusReference,
  type ErrorLimits,
} from "./meshCurvatureNumericalReference";

const cylinderLimits: ErrorLimits = {
  K: { rmse: 1e-9, max: 1e-9 }, H: { rmse: 1e-5, max: 1e-5 },
};
const torusCoarseLimits: ErrorLimits = {
  K: { rmse: 0.02, max: 0.04 }, H: { rmse: 0.025, max: 0.04 },
};
const torusFineLimits: ErrorLimits = {
  K: { rmse: 0.006, max: 0.012 }, H: { rmse: 0.008, max: 0.012 },
};

describe("Independent Mesh cylinder and torus curvature references", () => {
  it("matches K=0 and outward H=1/(2r) at every interior radius-2 cylinder vertex", () => {
    const coarse = measureCurvatureReference(cylinderReference(16, 8), cylinderLimits);
    const fine = measureCurvatureReference(cylinderReference(32, 16), cylinderLimits);
    expect(coarse).toMatchObject({ status: "passed", compared: 112, expected: 112 });
    expect(fine).toMatchObject({ status: "passed", compared: 480, expected: 480 });
    // The developable cylinder has zero angle defect up to roundoff; a finer
    // grid need not improve on an exactly zero coarse-grid result.
    expect(coarse.K!.max).toBeLessThan(1e-9);
    expect(fine.K!.max).toBeLessThan(1e-9);
    expect(coarse.H!.max).toBeLessThan(1e-5);
    expect(fine.H!.max).toBeLessThan(1e-5);
  });

  it("matches signed K and outward H around the full closed torus", () => {
    const coarse = measureCurvatureReference(torusReference(16, 12), torusCoarseLimits);
    const fine = measureCurvatureReference(torusReference(32, 24), torusFineLimits);
    expect(coarse).toMatchObject({ status: "passed", compared: 192, expected: 192 });
    expect(fine).toMatchObject({ status: "passed", compared: 768, expected: 768 });
    expect(fine.K!.rmse).toBeLessThan(coarse.K!.rmse);
    expect(fine.H!.rmse).toBeLessThan(coarse.H!.rmse);
    expect(fine.K!.max).toBeLessThan(coarse.K!.max);
    expect(fine.H!.max).toBeLessThan(coarse.H!.max);
  });

  it("rejects reversed winding, a wrong torus oracle, and a boundary sample", () => {
    const reversed = cylinderReference(16, 8);
    const indices = reversed.mesh.indices!;
    for (let offset = 0; offset < indices.length; offset += 3) {
      [indices[offset + 1], indices[offset + 2]] = [indices[offset + 2], indices[offset + 1]];
    }
    expect(measureCurvatureReference(reversed, cylinderLimits)).toMatchObject({
      status: "failed", reason: "error exceeds declared tolerance",
    });

    const torus = torusReference(16, 12);
    const oracle = torus.oracle;
    torus.oracle = (index) => ({ ...oracle(index), K: oracle(index).K + 0.25 });
    expect(measureCurvatureReference(torus, torusCoarseLimits)).toMatchObject({
      status: "failed", reason: "error exceeds declared tolerance",
    });

    const boundary = cylinderReference(16, 8);
    boundary.sampleIndices = [0];
    expect(measureCurvatureReference(boundary, cylinderLimits)).toMatchObject({
      status: "failed", reason: "invalid or boundary sample at vertex 0",
    });
  });

  it("records an unavailable computation explicitly", () => {
    const missing = cylinderReference(16, 8);
    missing.mesh.positions = new Float32Array();
    missing.mesh.indices = new Uint32Array();
    expect(measureCurvatureReference(missing, cylinderLimits)).toMatchObject({
      status: "unavailable", reason: "curvature computation returned null",
    });
  });
});
