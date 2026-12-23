import { surfaceOperators } from "./discreteSurface";
import {
  symmetricNumericEigenpairs,
  MATHEMATICAL_NUMERIC_LINEAR_LIMITS as limits,
} from "./mathematicalNumericLinearAlgebra";
import type { SliceMesh } from "./planeSlice";

export const heatMethod = "cotangent-heat-neumann/1" as const;
// Solve M du/dt = -K u for an impulse of unit integrated mass. The
// natural boundary condition on open surfaces is zero normal flux.
export function meshHeat(input: SliceMesh, settings: number[], signal?: AbortSignal) {
  signal?.throwIfAborted();
  if (!Array.isArray(settings) || settings.length !== 2) throw Error("Use {source vertex, time}");
  const [source, time] = settings;
  if (!Number.isSafeInteger(source) || source < 0 || !Number.isFinite(time) || time < 0)
    throw Error("Expected an indexed source and nonnegative finite time");
  const { topology, ids, mass, edges } = surfaceOperators(input, signal);
  const n = ids.length,
    s = ids.indexOf(source);
  if (s < 0) throw Error("Source vertex is absent from the triangles");
  if (n > limits.maxDimension)
    throw Error("Dense mesh heat supports at most " + limits.maxDimension + " used vertices");
  const index = new Map(ids.map((id, i) => [id, i]));
  const root = ids.map((i) => Math.sqrt(mass[i]));
  const operator = ids.map(() => Array<number>(n).fill(0));
  for (const { a, b, weight } of edges) {
    const i = index.get(a)!,
      j = index.get(b)!;
    operator[i][i] += weight / mass[a];
    operator[j][j] += weight / mass[b];
    operator[i][j] = operator[j][i] = -weight / (root[i] * root[j]);
  }
  const result = symmetricNumericEigenpairs(operator, { signal, tolerance: 1e-12 });
  signal?.throwIfAborted();
  if (result.status !== "value" || !result.eigenpairs) throw Error("Mesh eigensolver: " + result.reason);
  const pairs = result.eigenpairs,
    scale = pairs[n - 1].eigenvalue;
  const zeroCount = topology.betti[0];
  if (
    !(scale > 0) ||
    pairs.some((p, i) =>
      i < zeroCount ? Math.abs(p.eigenvalue) > 1e-10 * scale : p.eigenvalue <= 1e-10 * scale,
    )
  )
    throw Error("Spectrum cannot resolve the connected-component nullspace");
  const modes = pairs.map((p, i) => ({
    lambda: i < zeroCount ? 0 : p.eigenvalue,
    residual: p.relativeResidual,
    values: p.eigenvector.map((v, j) => v / root[j]),
  }));
  // The full basis is retained. In a repeated eigenspace the mode shapes
  // depend on the chosen basis but the sum for the heat field is invariant.
  const sourceComponent = topology.component[source];
  function sample(t: number) {
    const coeff = modes.map((m) => m.values[s] * Math.exp(-t * m.lambda));
    const values = ids.map((id, i) => {
      if (topology.component[id] !== sourceComponent) return 0;
      if (!t) return id === source ? 1 / mass[id] : 0;
      return modes.reduce((sum, m, j) => sum + m.values[i] * coeff[j], 0);
    });
    const total = values.reduce((sum, v, i) => sum + mass[ids[i]] * v, 0);
    const energy = values.reduce((sum, v, i) => sum + mass[ids[i]] * v * v, 0);
    if (!Number.isFinite(total) || Math.abs(total - 1) > 1e-8 || !Number.isFinite(energy))
      throw Error("Heat mass or energy check failed");
    return { time: t, total, energy, values };
  }
  const history: { time: number; total: number; energy: number }[] = [];
  const steps = time > 0 ? 16 : 0;
  let final = sample(0);
  for (let i = 0; i <= steps; i++) {
    signal?.throwIfAborted();
    const next = i ? sample(time * (i / steps)) : final;
    if (next.energy > final.energy * (1 + 1e-8)) throw Error("Heat energy increased");
    const { time: t, total, energy } = next;
    history.push({ time: t, total, energy });
    final = next;
  }
  const gap = modes[zeroCount].lambda;
  return {
    method: heatMethod,
    meshChecksum: topology.meshChecksum,
    source,
    time,
    ids,
    zeroCount,
    gap,
    orthogonality: result.orthogonalityResidual,
    maxResidual: Math.max(...modes.map((p) => p.residual)),
    modes,
    history,
    values: final.values,
    minimum: Math.min(...final.values),
    total: final.total,
    energy: final.energy,
    negativeWeights: edges.filter((e) => e.weight < 0).length,
  };
}
