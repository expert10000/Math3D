import { readObstacle } from "./tubeClearance.js";
// The arc starts at the origin and turns from +Z towards -X. Distances are
// measured from the inlet. Each frame carries the same untwisted XY section.
export const defaultPath = { inlet: 1, radius: 1.3, outlet: 1 };
export function readPath(path) {
  const { inlet, radius, outlet } = path;
  for (const [label, x, min] of [
    ["Inlet", inlet, 0.1],
    ["Bend radius", radius, 0.05],
    ["Outlet", outlet, 0.1],
  ])
    if (!Number.isFinite(x) || x < min || x > 10)
      throw Error(label + " must be between " + min + " and 10 u.");
  const { station, limit } = path;
  if (station !== undefined && (!Number.isFinite(station) || station < 0 || station > 1))
    throw Error("Choose a station on the path.");
  if (limit !== undefined && (!Number.isFinite(limit) || limit < 0 || limit > 50))
    throw Error("Set a stop distance from 0 to 50 u.");
  const { second, lock } = path;
  if (
    second !== undefined &&
    (!second ||
      !Number.isFinite(second.radius) ||
      second.radius < 0.05 ||
      second.radius > 10 ||
      !Number.isFinite(second.join) ||
      second.join < 0.1 ||
      second.join > 10 ||
      !Number.isFinite(second.turn) ||
      Math.abs(second.turn) < 1 ||
      Math.abs(second.turn) > 180)
  )
    throw Error("Set a connector of 0.1–10 u, a second radius of 0.05–10 u and a turn of 1–180°.");
  if (
    lock !== undefined &&
    (!second ||
      !Array.isArray(lock) ||
      lock.length !== 3 ||
      !lock.every((v) => Number.isFinite(v) && Math.abs(v) < 1e6))
  )
    throw Error("Invalid outlet lock.");
  return {
    ...(path.obstacle !== undefined ? { obstacle: readObstacle(path.obstacle) } : {}),
    ...(second ? { second: { join: second.join, radius: second.radius, turn: second.turn } } : {}),
    ...(lock ? { lock: [...lock] } : {}),
    inlet,
    radius,
    outlet,
    ...(station !== undefined ? { station } : {}),
    ...(limit !== undefined ? { limit } : {}),
  };
}
// Planar, rotation-minimizing frame. Positive turns move the initial tangent
// toward -X. The signed radius reverses curvature without flipping the section.
function pose(x, z, t) {
  const u = Math.cos(t),
    v = Math.sin(t);
  return { origin: [x, 0, z], tangent: [-v, 0, u], point: ([a, b]) => [x + a * u, b, z + a * v] };
}
function advance(p, t, delta, r, d = 0) {
  const [x, , z] = p.origin;
  const chord = 2 * r * Math.sin(delta / 2);
  return pose(
    x - chord * Math.sin(t + delta / 2) - d * Math.sin(t + delta),
    z + chord * Math.cos(t + delta / 2) + d * Math.cos(t + delta),
    t + delta,
  );
}
export function tubePath(path, angle) {
  const { inlet, radius, second, lock } = readPath(path);
  let { outlet } = path,
    join = second?.join ?? 0;
  if (!Number.isFinite(angle) || angle < 0 || angle > 180)
    throw Error("Choose a bend between 0 and 180 degrees.");
  const theta = (angle * Math.PI) / 180,
    delta = ((second?.turn ?? 0) * Math.PI) / 180,
    r2 = Math.sign(delta) * (second?.radius ?? 0);
  const start = pose(0, 0, 0),
    a = advance(start, 0, theta, radius);
  if (lock) {
    // Solve the two remaining tangent lengths in XZ, holding both radii fixed.
    const b = advance(a, theta, delta, r2),
      x = lock[0] - b.origin[0],
      z = lock[1] - b.origin[2],
      det = Math.sin(delta);
    join = (x * b.tangent[2] - z * b.tangent[0]) / det;
    outlet = (a.tangent[0] * z - a.tangent[2] * x) / det;
    if (Math.abs(det) < 1e-8 || ![join, outlet].every((v) => v >= 0.1 - 1e-9 && v <= 10 + 1e-9))
      throw Error("Outlet lock cannot be met. Unlock it or change the turn or radius.");
    join = Math.min(10, Math.max(0.1, join));
    outlet = Math.min(10, Math.max(0.1, outlet));
  }
  const arc1 = radius * theta,
    arc2 = r2 * delta,
    arc = arc1 + arc2,
    end1 = inlet + arc1,
    start2 = end1 + join,
    end2 = start2 + arc2,
    length = end2 + outlet;
  const b = advance(a, theta, 0, 0, join),
    c = advance(b, theta, delta, r2);
  function frame(s) {
    if (s < inlet) return pose(0, s - inlet, 0);
    if (s < end1) return advance(start, 0, (s - inlet) / radius, radius);
    if (s < start2) return advance(a, theta, 0, 0, s - end1);
    if (s < end2) return advance(b, theta, (s - start2) / r2, r2);
    return advance(c, theta + delta, 0, 0, s - end2);
  }
  const stations = (n) => {
    const list = [0];
    if (theta) for (let i = 0; i <= n; i++) list.push(inlet + (arc1 * i) / n);
    if (delta) for (let i = 0; i <= n; i++) list.push(start2 + (arc2 * i) / n);
    return [...list, length];
  };
  // All X extrema occur when the heading crosses a multiple of pi or at a join.
  const breaks = [0, inlet, end1, start2, end2, length];
  for (const turn of [0, Math.PI]) {
    const s = start2 + (turn - theta) * r2;
    if (s > start2 && s < end2) breaks.push(s);
  }
  return {
    inlet,
    radius,
    outlet,
    join,
    theta,
    delta,
    r2,
    arc,
    length,
    frame,
    stations,
    end1,
    start2,
    breaks: [...new Set(breaks)].sort((a, b) => a - b),
  };
}
export function sweepPath(path, section, n) {
  const { theta, delta, r2, arc, length, radius } = path;
  if (
    section.rings[0].some(
      ([x]) => (theta && radius + x < 0.001) || (delta && Math.sign(r2) * (r2 + x) < 0.001),
    )
  )
    throw Error("The bend reverses the inner wall. Increase the bend radius.");
  const frames = path.stations(n).map(path.frame);
  const rows = section.rings.map((ring) => frames.map((f) => ring.map(f.point)));
  return {
    rows,
    reference: section.area * length,
    expected: section.area * (length - arc + n * (radius * Math.sin(theta / n) + r2 * Math.sin(delta / n))),
  };
}
