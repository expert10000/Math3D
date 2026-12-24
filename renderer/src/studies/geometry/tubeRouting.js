import { tubePath } from "./tubePath.js";
export const routeLimits = { min: 0.7, max: 2, turn: 150 };
export function ports(input) {
  const p = tubePath(input.path, input.values[3]),
    { x, y, z } = input.path.obstacle;
  const at = (s) => {
    const f = p.frame(s);
    return [...f.origin.map((v, i) => v + [x, y, z][i]), ...f.tangent];
  };
  return [...at(0), ...at(p.length)];
}
// The direction at the outlet fixes the sum of the signed turns. Moving the
// arc origin by the change in inlet length leaves the inlet port in place.
// The existing lock solver then determines connector and outlet lengths.
export function routeTrials(input, { min, max, turn }) {
  if (!input.path?.second || !input.path.obstacle) throw Error("Add a second bend and select an obstacle.");
  if (
    ![min, max, turn].every(Number.isFinite) ||
    min < 0.05 ||
    max > 10 ||
    max < min ||
    turn < 1 ||
    turn > 180
  )
    throw Error("Set radius limits within 0.05–10 u and a turn limit within 1–180°.");
  const target = ports(input),
    path = input.path,
    original = input.values[3],
    heading = original + path.second.turn;
  const { x, z } = path.obstacle;
  const mid = (min + max) / 2;
  const clamp = (r) => Math.max(min, Math.min(max, r));
  const trials = [],
    seen = new Set();
  const pairs = [
    [clamp(path.radius), clamp(path.second.radius)],
    [min, min],
    [min, mid],
    [mid, min],
    [mid, mid],
    [max, min],
    [min, max],
    [max, max],
  ];
  for (const shift of [0, -0.55, 0.8, -0.25, 1.5]) {
    for (const offset of [0, -15, 15, -30, 30, -45, 45, -60, 60, -75, 75]) {
      const a = original + offset,
        b = heading - a;
      if (a < 1 || a > turn || Math.abs(b) < 1 || Math.abs(b) > turn || Math.abs(b) === 180) continue;
      for (const [radius, r] of pairs) {
        const key = [a, radius, r, shift].join("/");
        if (seen.has(key) || (!offset && !shift && radius === path.radius && r === path.second.radius))
          continue;
        seen.add(key);
        const inlet = path.inlet + shift;
        const candidate = {
          ...input,
          values: input.values.map((v, i) => (i === 3 ? a : v)),
          path: {
            ...path,
            inlet,
            radius,
            second: { ...path.second, radius: r, turn: b },
            lock: [target[6] - x, target[8] - z - shift, x],
            obstacle: { ...path.obstacle, z: z + shift, focus: undefined },
          },
        };
        try {
          const actual = ports(candidate);
          if (actual.every((v, i) => Math.abs(v - target[i]) < 1e-7)) trials.push(candidate);
        } catch {
          /* no positive solution for the two straight legs */
        }
      }
    }
  }
  return trials;
}
// Interleave the full range of inlet positions before spending the budget
// on adjacent trials. A finite search makes no global optimality claim.
export async function searchRoutes(
  input,
  limits,
  build,
  { budget = 36, signal, progress = () => {}, pause = () => new Promise((done) => setTimeout(done, 0)) } = {},
) {
  const trials = routeTrials(input, limits);
  const count = Math.min(trials.length, budget);
  let tested = 0,
    unresolved = 0;
  const candidates = [];
  for (let i = 0; i < count; i++) {
    if (signal?.aborted) return null;
    const trial = trials[Math.floor((i * trials.length) / count)];
    const result = build({ ...trial, stage: 4 });
    tested++;
    if (result.inspection?.status === "unresolved") unresolved++;
    if (!result.error && result.inspection?.status === "clear") {
      const { length, reserve } = result.inspection;
      candidates.push({ input: trial, length, reserve });
    }
    progress(tested, count);
    await pause();
  }
  if (signal?.aborted) return null;
  const shortest = (a, b) => a.length - b.length || b.reserve - a.reserve;
  const safest = (a, b) => b.reserve - a.reserve || a.length - b.length;
  const first = candidates.sort(shortest)[0];
  const other = candidates.slice(1).sort(safest)[0];
  return { options: [first, other].filter(Boolean), tested, unresolved, exhausted: tested < trials.length };
}
