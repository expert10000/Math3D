import { describe, expect, it } from "vitest";
import { computeMeshDifferentialGeometry, MESH_CURVATURE_WARNING } from "./meshDifferentialGeometry";
import type { SurfaceMeshData } from "./surfaceMesh";

/** A unit-neck catenoid with periodic azimuth and open axial ends. */
const catenoid = (azimuthSegments: number, axialSegments: number): SurfaceMeshData => {
  const positions = new Float32Array((axialSegments + 1) * azimuthSegments * 3);
  const indices = new Uint32Array(axialSegments * azimuthSegments * 6);
  const vertex = (ring: number, azimuth: number): number =>
    ring * azimuthSegments + azimuth % azimuthSegments;

  for (let ring = 0; ring <= axialSegments; ring += 1) {
    const z = -1 + 2 * ring / axialSegments;
    const radius = Math.cosh(z);
    for (let azimuth = 0; azimuth < azimuthSegments; azimuth += 1) {
      const theta = 2 * Math.PI * azimuth / azimuthSegments;
      const base = 3 * vertex(ring, azimuth);
      positions[base] = radius * Math.cos(theta);
      positions[base + 1] = radius * Math.sin(theta);
      positions[base + 2] = z;
    }
  }

  let offset = 0;
  for (let ring = 0; ring < axialSegments; ring += 1) {
    for (let azimuth = 0; azimuth < azimuthSegments; azimuth += 1) {
      const a = vertex(ring, azimuth);
      const b = vertex(ring, azimuth + 1);
      const c = vertex(ring + 1, azimuth);
      const d = vertex(ring + 1, azimuth + 1);
      indices.set([a, b, d, a, d, c], offset);
      offset += 6;
    }
  }
  return { label: "Unit catenoid reference", positions, indices,
    normals: null, source: { kind: "proceduralObjects" } };
};

const compareWithAnalytic = (azimuthSegments: number, axialSegments: number) => {
  const mesh = catenoid(azimuthSegments, axialSegments);
  const result = computeMeshDifferentialGeometry(mesh);
  expect(result).not.toBeNull();
  if (!result) throw new Error("Catenoid curvature was unavailable.");

  let squaredError = 0;
  let maximumAbsoluteError = 0;
  let squaredMeanError = 0;
  let maximumAbsoluteMeanError = 0;
  let compared = 0;
  // Boundary vertices use a pi angle target. Compare only interior rings at
  // the same physical vertices; there is no interpolation or index shift.
  for (let ring = 1; ring < axialSegments; ring += 1) {
    for (let azimuth = 0; azimuth < azimuthSegments; azimuth += 1) {
      const index = ring * azimuthSegments + azimuth;
      expect(result.validMask[index]).toBe(1);
      expect(result.warningMask[index] & MESH_CURVATURE_WARNING.BOUNDARY).toBe(0);
      const z = mesh.positions[3 * index + 2];
      const analyticGaussian = -1 / Math.cosh(z) ** 4;
      const error = result.K[index] - analyticGaussian;
      expect(Number.isFinite(error)).toBe(true);
      const meanError = result.H[index]; // A catenoid has analytic H = 0.
      expect(Number.isFinite(meanError)).toBe(true);
      squaredError += error * error;
      maximumAbsoluteError = Math.max(maximumAbsoluteError, Math.abs(error));
      squaredMeanError += meanError * meanError;
      maximumAbsoluteMeanError = Math.max(maximumAbsoluteMeanError, Math.abs(meanError));
      compared += 1;
    }
  }
  return { rmse: Math.sqrt(squaredError / compared), maximumAbsoluteError,
    meanRmse: Math.sqrt(squaredMeanError / compared), maximumAbsoluteMeanError,
    compared, result };
};

describe("Catenoid curvature reference", () => {
  it("compares the discrete field with K=-sech(z)^4 at matching interior vertices", () => {
    const coarse = compareWithAnalytic(16, 8);
    expect(coarse.compared).toBe(16 * 7);
    expect(coarse.result.summary.boundaryVertexCount).toBe(32);
    expect(coarse.rmse).toBeLessThanOrEqual(0.02);
    expect(coarse.maximumAbsoluteError).toBeLessThanOrEqual(0.03);
  });

  it("reduces analytic error at a second resolution", () => {
    const coarse = compareWithAnalytic(16, 8);
    const fine = compareWithAnalytic(32, 16);
    expect(fine.compared).toBe(32 * 15);
    expect(fine.rmse).toBeLessThanOrEqual(0.005);
    expect(fine.maximumAbsoluteError).toBeLessThanOrEqual(0.008);
    expect(fine.rmse).toBeLessThan(coarse.rmse * 0.5);
    expect(fine.maximumAbsoluteError).toBeLessThan(coarse.maximumAbsoluteError * 0.5);
  });

  it("converges toward zero mean curvature at the same interior vertices", () => {
    const coarse = compareWithAnalytic(16, 8);
    const fine = compareWithAnalytic(32, 16);
    expect(coarse.meanRmse).toBeLessThanOrEqual(0.02);
    expect(coarse.maximumAbsoluteMeanError).toBeLessThanOrEqual(0.025);
    expect(fine.meanRmse).toBeLessThanOrEqual(0.005);
    expect(fine.maximumAbsoluteMeanError).toBeLessThanOrEqual(0.007);
    expect(fine.meanRmse).toBeLessThan(coarse.meanRmse * 0.5);
    expect(fine.maximumAbsoluteMeanError).toBeLessThan(coarse.maximumAbsoluteMeanError * 0.5);
  });
});
