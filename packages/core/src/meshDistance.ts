import { meshInput } from "./closedMesh";
import { surfaceOperators } from "./discreteSurface";
import { edgeDistances } from "./meshPath";
import { solveSurface, SURFACE_SOLVE_ITERATION_LIMIT, SURFACE_SOLVE_RESIDUAL_LIMIT } from "./surfaceSolve";
import type { SliceMesh } from "./planeSlice";
export const distanceMethod = "heat-distance-neumann-pcg/1" as const;
const HEAT_MASS_LIMIT = 1e-7;
const RELATIVE_GRADIENT_FLOOR = 1e-12;

// One implicit diffusion step followed by a least-squares gradient fit.
// The heat field is solved on the source component only. Neither the
// time scale nor the Poisson gauge depends on disconnected triangles.
export function meshDistance(input: SliceMesh, settings: number[], signal?: AbortSignal) {
  signal?.throwIfAborted();
  if (!Array.isArray(settings) || settings.length !== 3 || !Number.isFinite(settings[2]) || settings[2] <= 0)
    throw Error("Use a source, a target and a positive heat time factor");
  const mesh = meshInput(input),
    surface = surfaceOperators(mesh, signal);
  const { topology, edges, delta, mass, ids } = surface;
  const route = edgeDistances(surface, settings.slice(0, 2), signal);
  const { source, target } = route,
    factor = settings[2],
    component = topology.component[source];
  const active = (i: number) => topology.component[i] === component;
  const lengths = edges.filter((e) => active(e.a)).map((e) => Math.hypot(...delta(e.a, e.b)));
  const h = lengths.reduce((a, b) => a + b, 0) / lengths.length;
  const time = factor * h * h,
    alpha = 1 / time;
  if (!Number.isFinite(time) || !Number.isFinite(alpha) || !(alpha > 0))
    throw Error("Heat time outside numerical range");
  const rhs = mass.map((_, i) => (i === source ? alpha : 0));
  const heat = solveSurface(surface, component, rhs, new Map(), alpha, signal);
  const total = ids.reduce((sum, i) => sum + mass[i] * heat.x[i], 0);
  if (!Number.isFinite(total) || Math.abs(total - 1) > HEAT_MASS_LIMIT)
    throw Error("Heat step failed mass conservation");
  const load = mass.map(() => 0);
  const peak = Math.max(...heat.x.map(Math.abs));
  let flatFaces = 0,
    usedFaces = 0;
  const f = mesh.indices;
  for (let j = 0; j < f.length; j += 3) {
    if (j % 768 === 0) signal?.throwIfAborted();
    const a = f[j],
      b = f[j + 1],
      c = f[j + 2];
    if (!active(a)) continue;
    // Local orthonormal chart: a=(0,0), b=(L,0), c=(u,v).
    const e = delta(b, a),
      d = delta(c, a),
      L = Math.hypot(...e);
    const u = (e[0] * d[0] + e[1] * d[1] + e[2] * d[2]) / L;
    const v = Math.hypot(e[1] * d[2] - e[2] * d[1], e[2] * d[0] - e[0] * d[2], e[0] * d[1] - e[1] * d[0]) / L;
    const gx = (heat.x[b] - heat.x[a]) / L,
      gy = (heat.x[c] - heat.x[a] - gx * u) / v;
    const norm = Math.hypot(gx, gy);
    if (!Number.isFinite(norm)) throw Error("Invalid heat gradient");
    if (norm * h <= peak * RELATIVE_GRADIENT_FLOOR) {
      flatFaces++;
      continue;
    }
    usedFaces++;
    // Integrate grad(phi_i) dot (-grad heat / |grad heat|) over this face.
    const x = -gx / norm,
      y = -gy / norm;
    const wb = (v * x - u * y) / 2,
      wc = (L * y) / 2;
    load[a] -= wb + wc;
    load[b] += wb;
    load[c] += wc;
  }
  if (!usedFaces) throw Error("No resolved heat gradients");
  const poisson = solveSurface(surface, component, load, new Map([[source, 0]]), 0, signal);
  const estimate = ids.map((i) => (active(i) ? poisson.x[i] : null));
  const outside = estimate.filter(
    (value, i) =>
      value !== null && (value < route.chord[i] - 1e-8 * h || value > route.distance[i]! + 1e-8 * h),
  ).length;
  return {
    method: distanceMethod,
    qualification: {
      operation: "M3DMeshDistance",
      boundaryCondition: "zero normal flux",
      gauge: "source vertex distance fixed to zero",
      distanceUnits: "input coordinate units",
      precisionBits: 53,
      residualLimit: SURFACE_SOLVE_RESIDUAL_LIMIT,
      heatMassErrorLimit: HEAT_MASS_LIMIT,
      relativeGradientFloor: RELATIVE_GRADIENT_FLOOR,
      maximumIterationsPerSolve: SURFACE_SOLVE_ITERATION_LIMIT,
    },
    meshChecksum: topology.meshChecksum,
    ids,
    source,
    target,
    factor,
    time,
    meanEdge: h,
    estimate,
    targetEstimate: estimate[ids.indexOf(target)],
    outside,
    edge: route.distance,
    chord: route.chord,
    path: route.path,
    targetEdge: route.length,
    targetChord: route.targetChord,
    total,
    flatFaces,
    usedFaces,
    heatResidual: heat.relative,
    poissonResidual: poisson.relative,
    heatIterations: heat.iterations,
    poissonIterations: poisson.iterations,
  };
}
