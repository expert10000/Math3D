import { tubePath, sweepPath } from "./tubePath.js";
import { ShapeUtils, Vector2 } from "three";
import { section } from "./studyProfile.js";
export const seq = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
export const { PI, cos, sin, sqrt, hypot } = Math,
  T = 2 * PI;
export const add = (p, v, t = 1) => p.map((x, i) => x + t * v[i]);
export const sub = (p, q) => add(p, q, -1);
export const cross = ([x, y, z], [a, b, c]) => [y * c - z * b, z * a - x * c, x * b - y * a];
export const unit = (p) => p.map((x) => x / Math.max(1e-12, hypot(...p)));
export const circle = (r, z, n = 36, x = 0) =>
  seq(n, (i) => [x + r * cos((T * i) / n), r * sin((T * i) / n), z]);
export const rect = (w, z, x = 0, h = w) => [
  [-w + x, -h, z],
  [w + x, -h, z],
  [w + x, h, z],
  [-w + x, h, z],
];
export function geometry(points, index, label) {
  const positions = Float32Array.from(points.flat()),
    indices = Uint32Array.from(index);
  if (!positions.every(Number.isFinite) || indices.some((i) => i >= points.length))
    throw Error("Invalid mesh.");
  return { positions, indices, label, source: { kind: "detachedMesh", fromLabel: label } };
}
export function bridge(I, a, b, n, closed = true) {
  for (let j = 0; j < (closed ? n : n - 1); j++) {
    let k = (j + 1) % n;
    I.push(a + j, a + k, b + k, a + j, b + k, b + j);
  }
}
export function loft(rows, label, ends = true, cycle = false, closed = true) {
  const n = rows[0].length,
    I = [],
    last = (rows.length - 1) * n;
  for (let k = 0; k < last; k += n) bridge(I, k, k + n, n, closed);
  if (cycle) bridge(I, last, 0, n, closed);
  if (ends) for (let k = 1; k < n - 1; k++) I.push(0, k + 1, k, last, last + k, last + k + 1);
  return geometry(rows.flat(), I, label);
}
export function sphere(r, bands = 14, angle = PI, x = 0) {
  const n = Math.min(64, bands * 2),
    all = angle === PI;
  const points = [[x, 0, r]],
    I = [];
  const count = all ? bands - 1 : bands;
  for (let k = 1; k <= count; k++) {
    let a = (k * angle) / bands;
    points.push(...circle(r * sin(a), r * cos(a), n, x));
    if (k > 1) bridge(I, 1 + (k - 1) * n, 1 + (k - 2) * n, n);
  }
  const end = points.length;
  points.push([x, 0, r * cos(angle)]);
  for (let k = 0; k < n; k++) {
    let j = (k + 1) % n;
    I.push(0, 1 + k, 1 + j, end, end - n + j, end - n + k);
  }
  if (!all) for (const p of points) p[2] -= r * cos(angle);
  return geometry(points, I, all ? "Sphere" : "Spherical cap");
}
export function trace(points, r = 0.018, label = "Trace") {
  let axis;
  const rows = points.map((p, i) => {
    let tangent = unit(sub(points[Math.min(i + 1, points.length - 1)], points[Math.max(0, i - 1)]));
    if (!axis || hypot(...cross(tangent, axis)) < 0.01)
      axis = Math.abs(tangent[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0];
    const b = unit(cross(tangent, axis));
    axis = cross(b, tangent);
    return seq(8, (j) => add(add(p, axis, r * cos((T * j) / 8)), b, r * sin((T * j) / 8)));
  });
  return loft(rows, label);
}
export function bend(input) {
  let [r, w, L, a, n] = input.values;
  if (!input.closed) throw Error("Close the profile to continue.");
  if (input.path) {
    const path = tubePath(
      input.stage === 0 ? { ...input.path, second: undefined, lock: undefined } : input.path,
      input.stage === 0 ? 0 : a,
    );
    const profile = section(input.sketch, r, w);
    const { rows, reference, expected } = sweepPath(path, profile, n);
    return {
      mesh: loft([...rows[0], ...rows[1].reverse()], "Bent tube", false, true),
      area: profile.area,
      reference,
      expected,
      path,
      profile,
    };
  }
  if (input.stage < 2) a = 0;
  const { rings, area } = section(input.sketch, r, w),
    theta = (a * PI) / 180,
    R = theta ? L / theta : Infinity;
  if (rings[0].some(([x]) => R + x < 0.001))
    throw Error("The bend reverses the inner wall. Increase length or reduce angle.");
  const rows = rings.map((ring) =>
    seq(n + 1, (i) =>
      ring.map(([x, y]) => {
        const t = (i * theta) / n;
        return theta ? [(R + x) * cos(t) - R, y, (R + x) * sin(t)] : [x, y, (L * i) / n];
      }),
    ),
  );
  const mesh = loft([...rows[0], ...rows[1].reverse()], "Bent tube", false, true);
  return {
    mesh,
    area,
    reference: L * area,
    expected: a ? (L * area * sin(theta / n)) / (theta / n) : L * area,
  };
}
// Cap triangulation shares the same vertices as both counterbore walls.
export function plate(h, r, R, d, centers, n = 28, w = 2.5, height = 1) {
  const points = [...rect(w, 0, 0, height), ...rect(w, h, 0, height)],
    I = [],
    top = [4, 5, 6, 7],
    bottom = [0, 1, 2, 3],
    holes = [];
  bridge(I, 0, 4, 4);
  for (const x of centers) {
    if (Math.abs(x) + R >= w || R >= height || d >= h || R < r)
      throw Error("Keep all bores within the stock and make the recess wider than the bore.");
    holes.push(bottom.length);
    const start = points.length;
    points.push(...circle(r, 0, n, x));
    if (d > 0 && R > r) points.push(...circle(r, h - d, n, x), ...circle(R, h - d, n, x));
    const end = points.length;
    points.push(...circle(R, h, n, x));
    for (let i = start; i < end; i += n) bridge(I, i + n, i, n);
    bottom.push(...seq(n, (i) => i + start));
    top.push(...seq(n, (i) => i + end));
  }
  for (const ids of [bottom, top]) {
    const starts = [0, ...holes, ids.length];
    const [rim, ...bores] = starts
      .slice(0, -1)
      .map((lo, i) => ids.slice(lo, starts[i + 1]).map((j) => new Vector2(points[j][0], points[j][1])));
    const triangles = ShapeUtils.triangulateShape(rim, bores)
      .flat()
      .map((i) => ids[i]);
    I.push(...(ids === top ? triangles : triangles.reverse()));
  }
  return geometry(points, I, "Drilled plate");
}
export function volume(m) {
  let sum = 0;
  const p = m.positions,
    I = m.indices;
  for (let i = 0; i < I.length; i += 3) {
    let a = 3 * I[i],
      b = 3 * I[i + 1],
      c = 3 * I[i + 2];
    sum +=
      p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) +
      p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2]) +
      p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
  }
  return Math.abs(sum / 6);
}
