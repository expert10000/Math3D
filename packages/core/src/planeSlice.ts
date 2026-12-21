/** Index-based plane intersections. For y-normal cuts the second coordinate
 * is -z, so (x,-z,y) is a right-handed frame. */
export type SliceMesh = {
  positions: ArrayLike<number>;
  indices: ArrayLike<number>;
};
type XY = [number, number];
export function intersectPlane(
  mesh: SliceMesh,
  h: number,
  axis: "z" | "y" = "z",
  signal?: AbortSignal,
) {
  const { positions: p, indices: f } = mesh;
  if (
    !Number.isFinite(h) ||
    !p.length ||
    p.length % 3 ||
    !f.length ||
    f.length % 3 ||
    f.length > 3000000 ||
    p.length > 3000000
  )
    throw Error("Invalid or oversized triangle mesh");
  const points = new Map<string, XY>(),
    adj = new Map<string, Set<string>>();
  let coplanar = 0,
    contacts = 0;
  const point = (i: number): XY => [
    p[3 * i],
    axis === "z" ? p[3 * i + 1] : -p[3 * i + 2],
  ];
  const dist = (i: number) => p[3 * i + (axis === "z" ? 2 : 1)] - h;
  for (let k = 0; k < f.length; k += 3) {
    if (k % 768 === 0) signal?.throwIfAborted();
    const ids = [f[k], f[k + 1], f[k + 2]];
    if (
      new Set(ids).size !== 3 ||
      ids.some(
        (i) =>
          !Number.isInteger(i) ||
          i < 0 ||
          3 * i >= p.length ||
          ![...point(i), dist(i)].every(Number.isFinite),
      )
    )
      throw Error("Invalid triangle");
    const hits: string[] = [];
    for (let j = 0; j < 3; j++) {
      const a = ids[j],
        b = ids[(j + 1) % 3],
        u = dist(a),
        v = dist(b);
      if (!u) {
        const key = String(a);
        points.set(key, point(a));
        hits.push(key);
      } else if (v !== 0 && u < 0 !== v < 0) {
        const key = Math.min(a, b) + "/" + Math.max(a, b);
        if (!points.has(key)) {
          const A = point(a),
            B = point(b),
            t = u / (u - v);
          if (!Number.isFinite(u - v))
            throw Error("Plane intersection outside numeric range");
          const xy: XY = [(1 - t) * A[0] + t * B[0], (1 - t) * A[1] + t * B[1]];
          if (!xy.every(Number.isFinite))
            throw Error("Plane intersection outside numeric range");
          points.set(key, xy);
        }
        hits.push(key);
      }
    }
    if (hits.length === 3) coplanar++;
    if (hits.length === 1) contacts++;
    if (hits.length !== 2) continue;
    for (let j = 0; j < 2; j++) {
      const key = hits[j],
        row = adj.get(key) ?? new Set<string>();
      row.add(hits[1 - j]);
      adj.set(key, row);
    }
  }
  return { points, adj, coplanar, contacts };
}
