import { computeMeshDifferentialGeometry, MESH_CURVATURE_WARNING } from "./meshDifferentialGeometry";
import type { SurfaceMeshData } from "./surfaceMesh";
export type MeshReferenceSpec = { kind: "sphere" | "torus" | "plane"; center: [number, number, number];
  radius: number; majorRadius: number; minorRadius: number; fitTolerance: number;
  absoluteTolerance: number; relativeTolerance: number; refinements: number };
export const DEFAULT_MESH_REFERENCE: MeshReferenceSpec = { kind: "sphere", center: [0, 0, 0], radius: 1,
  majorRadius: 2, minorRadius: .5, fitTolerance: .001, absoluteTolerance: .02, relativeTolerance: .1, refinements: 2 };
export type MeshVerificationLevel = { faces: number; vertices: number; h: number; valid: number; excluded: number;
  K: { meanAbsoluteError: number; maxAbsoluteError: number; rmse: number; withinTolerance: boolean } | null;
  H: { meanAbsoluteError: number; maxAbsoluteError: number; rmse: number; withinTolerance: boolean } | null };
export type MeshNumericalVerification = { sourceKey: string; createdAt: number; reference: MeshReferenceSpec;
  status: "within tolerance" | "within tolerance (partial coverage)" | "outside tolerance" | "reference mismatch" | "unavailable";
  fitMaximumError: number | null; levels: MeshVerificationLevel[];
  observedOrderK: number | null; observedOrderH: number | null; note: string };

const validateReference = (spec: MeshReferenceSpec) => {
  if (!["sphere", "torus", "plane"].includes(spec.kind) || spec.center.length !== 3 || !spec.center.every(Number.isFinite) ||
    ![spec.radius, spec.majorRadius, spec.minorRadius, spec.fitTolerance, spec.absoluteTolerance, spec.relativeTolerance, spec.refinements].every(Number.isFinite) ||
    spec.radius <= 0 || spec.minorRadius <= 0 || spec.majorRadius <= spec.minorRadius ||
    spec.fitTolerance < 0 || spec.absoluteTolerance < 0 || spec.relativeTolerance < 0 || !Number.isInteger(spec.refinements) || spec.refinements < 0 || spec.refinements > 2)
    throw new TypeError("Use finite reference dimensions and nonnegative tolerances; refinement levels range from zero to two.");
};
const referenceAt = (point: number[], spec: MeshReferenceSpec) => {
  const [x, y, z] = point.map((v, j) => v - spec.center[j]);
  if (spec.kind === "sphere") return { fit: Math.abs(Math.hypot(x, y, z) - spec.radius), K: 1 / spec.radius ** 2, H: 1 / spec.radius };
  if (spec.kind === "plane") return { fit: Math.abs(z), K: 0, H: 0 };
  const rho = Math.hypot(x, y), cos = (rho - spec.majorRadius) / Math.hypot(rho - spec.majorRadius, z);
  return { fit: Math.abs(Math.hypot(rho - spec.majorRadius, z) - spec.minorRadius),
    K: cos / (spec.minorRadius * (spec.majorRadius + spec.minorRadius * cos)),
    H: (spec.majorRadius + 2 * spec.minorRadius * cos) / (2 * spec.minorRadius * (spec.majorRadius + spec.minorRadius * cos)) };
};
const projectReference = (p: number[], spec: MeshReferenceSpec) => {
  const [x, y, z] = p.map((v, j) => v - spec.center[j]);
  if (spec.kind === "plane") return [p[0], p[1], spec.center[2]];
  if (spec.kind === "sphere") { const norm = Math.hypot(x, y, z); return [x, y, z].map((v, j) => spec.center[j] + v * spec.radius / norm); }
  const rho = Math.hypot(x, y), length = Math.hypot(rho - spec.majorRadius, z);
  const radius = spec.majorRadius + spec.minorRadius * (rho - spec.majorRadius) / length;
  return [spec.center[0] + x * radius / rho, spec.center[1] + y * radius / rho, spec.center[2] + z * spec.minorRadius / length];
};
function refine(mesh: SurfaceMeshData, spec: MeshReferenceSpec): SurfaceMeshData {
  const positions = Array.from(mesh.positions), indices: number[] = [], cache = new Map<string, number>();
  const midpoint = (a: number, b: number) => {
    const key = a < b ? `${a}:${b}` : `${b}:${a}`; const cached = cache.get(key); if (cached !== undefined) return cached;
    const point = projectReference([0, 1, 2].map(j => (positions[3 * a + j] + positions[3 * b + j]) / 2), spec);
    const index = positions.length / 3; positions.push(...point); cache.set(key, index); return index;
  };
  const source = mesh.indices ?? Uint32Array.from({ length: positions.length / 3 }, (_, i) => i);
  for (let i = 0; i < source.length; i += 3) { const a = source[i], b = source[i + 1], c = source[i + 2];
    const ab = midpoint(a, b), bc = midpoint(b, c), ca = midpoint(c, a); indices.push(a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca); }
  return { ...mesh, positions: Float32Array.from(positions), indices: Uint32Array.from(indices), normals: null };
}
export function verifyMeshNumerically(mesh: SurfaceMeshData, sourceKey: string, spec: MeshReferenceSpec, now = Date.now()): MeshNumericalVerification {
  validateReference(spec);
  const result: MeshNumericalVerification = { sourceKey, createdAt: now, reference: { ...spec, center: [...spec.center] },
    status: "unavailable", fitMaximumError: null, levels: [], observedOrderK: null, observedOrderH: null,
    note: "Analytic reference comparison of the Math3D discrete algorithm, not an independent implementation. Refinements are projected onto the selected analytic reference; the source mesh is unchanged. K uses mesh units^-2; H uses mesh units^-1. The assessment applies to source level zero; subsequent levels describe the projected refinement sequence. Tolerance applies per sample: absolute + relative * |reference|." };
  if (!mesh.positions.length || mesh.positions.length % 3 || (mesh.indices?.length ?? mesh.positions.length / 3) % 3)
    return { ...result, note: "No complete triangle mesh is available for verification." };
  let maxFit = 0;
  for (let i = 0; i < mesh.positions.length; i += 3) {
    const p = [mesh.positions[i], mesh.positions[i + 1], mesh.positions[i + 2]];
    if (!p.every(Number.isFinite)) return { ...result, note: "Nonfinite source vertices prevent analytic reference verification." };
    maxFit = Math.max(maxFit, referenceAt(p, spec).fit);
  }
  result.fitMaximumError = maxFit;
  if (!Number.isFinite(maxFit) || maxFit > spec.fitTolerance) return { ...result, status: "reference mismatch",
    note: `The represented vertices do not fit the selected reference within ${spec.fitTolerance} mesh units. No analytic accuracy claim is made.` };
  let current = mesh;
  for (let level = 0; level <= spec.refinements; level++) {
    const faces = Math.floor((current.indices?.length ?? current.positions.length / 3) / 3);
    if (faces > 80000) { result.note += " Refinement stopped at the 80,000-face verification budget."; break; }
    const differential = computeMeshDifferentialGeometry(current);
    if (!differential) { result.note += " Differential geometry is unavailable on this triangulation."; break; }
    const errors = { K: { sum: 0, squares: 0, max: 0, within: true }, H: { sum: 0, squares: 0, max: 0, within: true } };
    let valid = 0;
    const unsupported = MESH_CURVATURE_WARNING.BOUNDARY | MESH_CURVATURE_WARNING.NON_MANIFOLD | MESH_CURVATURE_WARNING.DEGENERATE |
      MESH_CURVATURE_WARNING.INCONSISTENT_ORIENTATION;
    for (let i = 0; i < current.positions.length / 3; i++) {
      if (!differential.validMask[i] || differential.warningMask[i] & unsupported || !Number.isFinite(differential.K[i]) || !Number.isFinite(differential.H[i])) continue;
      const expected = referenceAt([current.positions[3 * i], current.positions[3 * i + 1], current.positions[3 * i + 2]], spec);
      if (![expected.K, expected.H].every(Number.isFinite)) continue;
      valid++;
      for (const field of ["K", "H"] as const) { const error = Math.abs(differential[field][i] - expected[field]), e = errors[field];
        e.sum += error; e.squares += error ** 2; e.max = Math.max(e.max, error);
        e.within &&= error <= spec.absoluteTolerance + spec.relativeTolerance * Math.abs(expected[field]); }
    }
    const stats = (field: "K" | "H") => valid ? { meanAbsoluteError: errors[field].sum / valid,
      maxAbsoluteError: errors[field].max, rmse: Math.sqrt(errors[field].squares / valid), withinTolerance: errors[field].within } : null;
    result.levels.push({ vertices: current.positions.length / 3, faces, h: 1 / Math.sqrt(faces), valid,
      excluded: current.positions.length / 3 - valid, K: stats("K"), H: stats("H") });
    if (level < spec.refinements && faces * 4 <= 80000) current = refine(current, spec);
    else { if (level < spec.refinements) result.note += " Further projected refinement exceeds the 80,000-face budget."; break; }
  }
  const first = result.levels[0];
  result.status = !first?.valid ? "unavailable" : first.K?.withinTolerance && first.H?.withinTolerance
    ? first.excluded ? "within tolerance (partial coverage)" : "within tolerance" : "outside tolerance";
  const a = result.levels.at(-2), b = result.levels.at(-1);
  const order = (field: "K" | "H") => a?.[field] && b?.[field] && a[field]!.meanAbsoluteError > 0 && b[field]!.meanAbsoluteError > 0
    ? Math.log(a[field]!.meanAbsoluteError / b[field]!.meanAbsoluteError) / Math.log(a.h / b.h) : null;
  result.observedOrderK = order("K"); result.observedOrderH = order("H");
  result.note += " Boundary and invalid scalar neighborhoods are excluded and counted. Principal-direction fit warnings do not exclude finite K/H values. h is the dimensionless face-count proxy 1/sqrt(F); observed orders describe this refinement sequence only.";
  return result;
}

export function meshReferenceFixture(kind: "sphere" | "torus", level = 1): SurfaceMeshData {
  if (kind === "sphere") {
    const t = (1 + Math.sqrt(5)) / 2;
    const points = [[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]];
    let mesh: SurfaceMeshData = { label: "Analytic unit-sphere benchmark", source: { kind: "proceduralObjects" }, normals: null,
      positions: Float32Array.from(points.flatMap(p => p.map(v => v / Math.hypot(...p)))),
      indices: Uint32Array.from([0,11,5,0,5,1,0,1,7,0,7,10,0,10,11,1,5,9,5,11,4,11,10,2,10,7,6,7,1,8,3,9,4,3,4,2,3,2,6,3,6,8,3,8,9,4,9,5,2,4,11,6,2,10,8,6,7,9,8,1]) };
    for (let i = 0; i < level; i++) mesh = refine(mesh, DEFAULT_MESH_REFERENCE);
    return mesh;
  }
  const n = 16 * 2 ** level, m = 8 * 2 ** level, positions: number[] = [], indices: number[] = [];
  for (let v = 0; v < m; v++) for (let u = 0; u < n; u++) {
    const theta = 2 * Math.PI * u / n, phi = 2 * Math.PI * v / m, rho = 2 + .5 * Math.cos(phi);
    positions.push(rho * Math.cos(theta), rho * Math.sin(theta), .5 * Math.sin(phi));
  }
  const at = (u: number, v: number) => (v % m) * n + u % n;
  for (let v = 0; v < m; v++) for (let u = 0; u < n; u++) indices.push(at(u,v),at(u+1,v),at(u+1,v+1),at(u,v),at(u+1,v+1),at(u,v+1));
  return { label: "Analytic torus benchmark R=2 r=0.5", source: { kind: "proceduralObjects" }, normals: null,
    positions: Float32Array.from(positions), indices: Uint32Array.from(indices) };
}
