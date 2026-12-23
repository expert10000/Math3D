import { surfaceOperators } from "./discreteSurface";
import { vertexPair } from "./meshPath";
import { solveSurface } from "./surfaceSolve";
import type { SliceMesh } from "./planeSlice";

export const harmonicMethod = "cotangent-dirichlet-pcg/1" as const;

export function meshHarmonic(input: SliceMesh, settings: number[], signal?: AbortSignal) {
  const surface = surfaceOperators(input, signal);
  const { source, target } = vertexPair(surface, settings);
  const { topology, ids, edges, mass } = surface,
    component = topology.component[source];
  if (source === target || topology.component[target] !== component)
    throw Error("Choose distinct pins in the same connected component");
  const solve = solveSurface(
    surface,
    component,
    mass.map(() => 0),
    new Map([
      [source, 0],
      [target, 1],
    ]),
    0,
    signal,
  );
  const { x, ax, relative, iterations, history } = solve;
  const active = (id: number) => topology.component[id] === component;
  const field = (a: number[]) => ids.map((i) => (active(i) ? a[i] : null));
  let energy = 0,
    negativeWeights = 0;
  for (const { a, b, weight } of edges)
    if (active(a)) {
      energy += weight * (x[a] - x[b]) ** 2;
      if (weight < 0) negativeWeights++;
    }
  const balance = Math.abs(ax[source] + ax[target]);
  if (
    !(energy > 0) ||
    !Number.isFinite(energy) ||
    !(ax[target] > 0) ||
    Math.max(balance, Math.abs(energy - ax[target])) > 1e-7 * energy
  )
    throw Error("Harmonic flux or energy check failed");
  return {
    method: harmonicMethod,
    meshChecksum: topology.meshChecksum,
    ids,
    source,
    target,
    potential: field(x),
    flux: field(ax),
    energy,
    conductance: ax[target],
    balance,
    relative,
    iterations,
    history,
    negativeWeights,
    overshoot: ids.filter((i) => active(i) && (x[i] < -1e-9 || x[i] > 1 + 1e-9)).length,
    unpinned: ids.filter((i) => !active(i)).length,
  };
}
