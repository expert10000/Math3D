import { computeMeshDifferentialGeometry, MESH_CURVATURE_WARNING } from "./meshDifferentialGeometry";
import type { SurfaceMeshData } from "./surfaceMesh";

export type CurvatureOracle = { K: number; H: number };
export type CurvatureReference = {
  name: string;
  mesh: SurfaceMeshData;
  sampleIndices: readonly number[];
  boundaryVertexCount: number;
  oracle: (vertexIndex: number) => CurvatureOracle;
};
export type ErrorLimits = { K: { rmse: number; max: number }; H: { rmse: number; max: number } };
export type ErrorMetrics = { rmse: number; max: number };
export type ReferenceMeasurement = {
  status: "passed" | "failed" | "unavailable";
  reason: string | null;
  compared: number;
  expected: number;
  K: ErrorMetrics | null;
  H: ErrorMetrics | null;
};

const meshData = (label: string, positions: Float32Array, indices: Uint32Array): SurfaceMeshData => ({
  label, positions, indices, normals: null, source: { kind: "proceduralObjects" },
});

/** Defaults reproduce the original unit-neck fixture byte for byte. */
export const catenoidReference = (azimuthSegments: number, axialSegments: number,
  {radius:a,lower,upper}={radius:1,lower:-1,upper:1}): CurvatureReference => {
  const positions = new Float32Array((axialSegments + 1) * azimuthSegments * 3);
  const indices = new Uint32Array(axialSegments * azimuthSegments * 6);
  const vertex = (ring: number, azimuth: number): number =>
    ring * azimuthSegments + azimuth % azimuthSegments;

  for (let ring = 0; ring <= axialSegments; ring += 1) {
    const z = ring===axialSegments?upper:lower+(upper-lower)*ring/axialSegments;
    const radius = a*Math.cosh(z/a);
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
  const mesh = meshData(a===1?"Unit catenoid reference":"Catenoid reference", positions, indices);
  return {
    name: "catenoid", mesh,
    sampleIndices: Array.from({ length: (axialSegments - 1) * azimuthSegments }, (_, index) =>
      azimuthSegments + index),
    boundaryVertexCount: 2 * azimuthSegments,
    // Use stored z, preserving the established Float32 quantization policy.
    oracle: (index) => ({ K: -1 / (a*a*Math.cosh(mesh.positions[3 * index + 2]/a) ** 4), H: 0 }),
  };
};

/** Open, outward-wound cylinder. Axial end rings are excluded from the oracle. */
export const cylinderReference = (azimuthSegments: number, axialSegments: number): CurvatureReference => {
  const radius = 2;
  const positions = new Float32Array((axialSegments + 1) * azimuthSegments * 3);
  const indices = new Uint32Array(axialSegments * azimuthSegments * 6);
  const vertex = (ring: number, azimuth: number) => ring * azimuthSegments + azimuth % azimuthSegments;
  for (let ring = 0; ring <= axialSegments; ring += 1) {
    const z = -1 + 2 * ring / axialSegments;
    for (let azimuth = 0; azimuth < azimuthSegments; azimuth += 1) {
      const theta = 2 * Math.PI * azimuth / azimuthSegments;
      const base = 3 * vertex(ring, azimuth);
      positions.set([radius * Math.cos(theta), radius * Math.sin(theta), z], base);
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
  const sampleIndices = Array.from({ length: (axialSegments - 1) * azimuthSegments }, (_, index) =>
    azimuthSegments + index);
  return {
    name: "cylinder", mesh: meshData("Radius-2 cylinder reference", positions, indices),
    sampleIndices, boundaryVertexCount: 2 * azimuthSegments,
    // Both values are constant, so correspondence is the identical interior physical vertex.
    oracle: () => ({ K: 0, H: 1 / (2 * radius) }),
  };
};

/** Closed, outward-wound ring torus, with both parameter directions periodic. */
export const torusReference = (majorSegments: number, minorSegments: number): CurvatureReference => {
  const majorRadius = 2;
  const minorRadius = 0.75;
  const positions = new Float32Array(majorSegments * minorSegments * 3);
  const indices = new Uint32Array(majorSegments * minorSegments * 6);
  const vertex = (major: number, minor: number) =>
    (major % majorSegments) * minorSegments + minor % minorSegments;
  for (let major = 0; major < majorSegments; major += 1) {
    const theta = 2 * Math.PI * major / majorSegments;
    for (let minor = 0; minor < minorSegments; minor += 1) {
      const phi = 2 * Math.PI * minor / minorSegments;
      const radial = majorRadius + minorRadius * Math.cos(phi);
      positions.set([
        radial * Math.cos(theta), radial * Math.sin(theta), minorRadius * Math.sin(phi),
      ], 3 * vertex(major, minor));
    }
  }
  let offset = 0;
  for (let major = 0; major < majorSegments; major += 1) {
    for (let minor = 0; minor < minorSegments; minor += 1) {
      const a = vertex(major, minor);
      const b = vertex(major + 1, minor);
      const c = vertex(major, minor + 1);
      const d = vertex(major + 1, minor + 1);
      indices.set([a, b, d, a, d, c], offset);
      offset += 6;
    }
  }
  return {
    name: "torus", mesh: meshData("R=2, r=0.75 torus reference", positions, indices),
    sampleIndices: Array.from({ length: majorSegments * minorSegments }, (_, index) => index),
    boundaryVertexCount: 0,
    oracle: (index) => {
      // The vertex index identifies the same physical parameter point as the discrete sample.
      const phi = 2 * Math.PI * (index % minorSegments) / minorSegments;
      const cosine = Math.cos(phi);
      const radial = majorRadius + minorRadius * cosine;
      return {
        K: cosine / (minorRadius * radial),
        H: (majorRadius + 2 * minorRadius * cosine) / (2 * minorRadius * radial),
      };
    },
  };
};

export const measureCurvatureReference = (
  reference: CurvatureReference,
  limits: ErrorLimits,
): ReferenceMeasurement => {
  const expected = reference.sampleIndices.length;
  const result = computeMeshDifferentialGeometry(reference.mesh);
  if (!result) return { status: "unavailable", reason: "curvature computation returned null", compared: 0, expected, K: null, H: null };
  if (result.summary.boundaryVertexCount !== reference.boundaryVertexCount) {
    return { status: "failed", reason: `boundary count ${result.summary.boundaryVertexCount} != ${reference.boundaryVertexCount}`,
      compared: 0, expected, K: null, H: null };
  }
  let squaredK = 0;
  let squaredH = 0;
  let maxK = 0;
  let maxH = 0;
  let compared = 0;
  for (const index of reference.sampleIndices) {
    if (index < 0 || index >= result.K.length || result.validMask[index] !== 1 ||
      (result.warningMask[index] & MESH_CURVATURE_WARNING.BOUNDARY) !== 0) {
      return { status: "failed", reason: `invalid or boundary sample at vertex ${index}`,
        compared, expected, K: null, H: null };
    }
    const expectedValue = reference.oracle(index);
    const errorK = result.K[index] - expectedValue.K;
    const errorH = result.H[index] - expectedValue.H;
    if (!Number.isFinite(errorK) || !Number.isFinite(errorH)) {
      return { status: "failed", reason: `non-finite error at vertex ${index}`,
        compared, expected, K: null, H: null };
    }
    squaredK += errorK * errorK;
    squaredH += errorH * errorH;
    maxK = Math.max(maxK, Math.abs(errorK));
    maxH = Math.max(maxH, Math.abs(errorH));
    compared += 1;
  }
  if (!compared) return { status: "unavailable", reason: "no comparison vertices", compared, expected, K: null, H: null };
  const K = { rmse: Math.sqrt(squaredK / compared), max: maxK };
  const H = { rmse: Math.sqrt(squaredH / compared), max: maxH };
  const passed = K.rmse <= limits.K.rmse && K.max <= limits.K.max &&
    H.rmse <= limits.H.rmse && H.max <= limits.H.max;
  return { status: passed ? "passed" : "failed", reason: passed ? null : "error exceeds declared tolerance",
    compared, expected, K, H };
};
