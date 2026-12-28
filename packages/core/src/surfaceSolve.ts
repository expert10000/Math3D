import type { Surface } from "./meshPath";

export const SURFACE_SOLVE_RESIDUAL_LIMIT = 1e-9;
export const SURFACE_SOLVE_ITERATION_LIMIT = 4096;

// Apply K (or K + alpha M) without forming a dense matrix. Restrict all
// dot products to free entries. Dirichlet data enter through the initial residual.
export function solveSurface(
  surface: Surface,
  component: number,
  rhs: number[],
  pins: ReadonlyMap<number, number>,
  alpha: number,
  signal?: AbortSignal,
) {
  const { edges, ids, topology, mass } = surface;
  const active = ids.filter((i) => topology.component[i] === component);
  const free = active.filter((i) => !pins.has(i));
  const links = edges.filter((e) => topology.component[e.a] === component);
  if (!active.length || !(alpha >= 0) || !Number.isFinite(alpha) || (!alpha && free.length === active.length))
    throw Error("Unconstrained surface system");
  const diag = mass.map((m) => m * alpha);
  for (const { a, b, weight } of links) {
    diag[a] += weight;
    diag[b] += weight;
  }
  if (free.some((i) => !(diag[i] > 0) || !Number.isFinite(diag[i]))) throw Error("Invalid surface diagonal");
  function apply(x: number[], out: number[]) {
    for (const i of active) out[i] = alpha * mass[i] * x[i];
    for (const { a, b, weight } of links) {
      const flow = weight * (x[a] - x[b]);
      out[a] += flow;
      out[b] -= flow;
    }
  }
  const x = mass.map((_, i) => pins.get(i) ?? 0);
  const ax = mass.map(() => 0),
    r = ax.slice(),
    p = ax.slice(),
    z = ax.slice();
  const dot = (u: number[], v: number[]) => {
    let sum = 0;
    for (const i of free) sum += u[i] * v[i];
    return sum;
  };
  const refresh = () => {
    apply(x, ax);
    for (const i of free) r[i] = rhs[i] - ax[i];
    return Math.hypot(...free.map((i) => r[i]));
  };
  const scale = refresh();
  if (!Number.isFinite(scale)) throw Error("Invalid surface load");
  // Solve the free correction in units of the initial residual so its dot
  // products do not square the physical load scale. The pins stay fixed.
  if (scale) for (const i of free) r[i] /= scale;
  let norm = scale ? 1 : 0,
    rz = 0,
    iterations = 0;
  const history = [scale ? 1 : 0];
  const limit = Math.min(SURFACE_SOLVE_ITERATION_LIMIT, Math.max(32, 4 * free.length));
  while (norm > 1e-10 && iterations < limit) {
    signal?.throwIfAborted();
    for (const i of free) z[i] = r[i] / diag[i];
    const next = dot(r, z);
    if (!(next > 0) || !Number.isFinite(next)) throw Error("Surface residual outside numerical range");
    const beta = iterations ? next / rz : 0;
    rz = next;
    for (const i of free) p[i] = z[i] + beta * p[i];
    apply(p, ax);
    const curvature = dot(p, ax);
    if (!(curvature > 0) || !Number.isFinite(curvature))
      throw Error("Surface solve lost positive definiteness");
    const step = rz / curvature;
    for (const i of free) {
      x[i] += step * p[i];
      r[i] -= step * ax[i];
    }
    norm = Math.sqrt(dot(r, r));
    iterations++;
    history.push(norm);
  }
  for (const i of free) x[i] *= scale;
  // Recompute with the original operator. Recursion can understate the error.
  const relative = refresh() / (scale || 1);
  if (
    !Number.isFinite(relative) ||
    relative > SURFACE_SOLVE_RESIDUAL_LIMIT ||
    active.some((i) => !Number.isFinite(x[i]) || !Number.isFinite(ax[i]))
  )
    throw Error("Surface solve did not converge");
  history[iterations] = relative;
  return { x, ax, relative, iterations, history };
}
