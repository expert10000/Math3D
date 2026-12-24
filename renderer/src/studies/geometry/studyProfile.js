export const regular = (n = 8) =>
  Array.from({ length: n }, (_, i) => [Math.cos((2 * Math.PI * i) / n), Math.sin((2 * Math.PI * i) / n)]);
export function section(sketch, r, w) {
  if (
    !Array.isArray(sketch) ||
    sketch.length < 3 ||
    sketch.length > 24 ||
    !sketch.every(
      (p) => Array.isArray(p) && p.length === 2 && p.every((x) => Number.isFinite(x) && Math.abs(x) <= 1.5),
    )
  )
    throw Error("Close a section with 3–24 vertices inside the sketch.");
  const out = sketch.map(([x, y]) => [x * r, y * r]),
    n = out.length;
  const edges = out.map(([x, y], i) => {
    const j = (i + 1) % n,
      [u, v] = out[j],
      len = Math.hypot(u - x, v - y),
      a = (y - v) / len,
      b = (u - x) / len;
    if (len < 0.0001 || out.some(([X, Y], k) => k !== i && k !== j && a * (X - x) + b * (Y - y) < 0.00001))
      throw Error("Keep the section strictly convex and counterclockwise.");
    return [a, b, a * x + b * y + w];
  });
  const inside = edges.map(([a, b, c], i) => {
    const [d, e, f] = edges[(i + n - 1) % n],
      det = a * e - b * d,
      x = (c * e - b * f) / det,
      y = (a * f - c * d) / det;
    if (
      !Number.isFinite(x + y) ||
      edges.some(([u, v, z], k) => k !== i && (k + 1) % n !== i && u * x + v * y - z < 0.00001)
    )
      throw Error("The wall collapses the cavity. Reduce its thickness.");
    return [x, y];
  });
  let area = 0,
    moment = 0;
  for (const ring of [out, inside])
    ring.forEach(([x, y], i) => {
      const [u, v] = ring[(i + 1) % n],
        cross = (x * v - y * u) * (ring === out ? 1 : -1);
      area += cross / 2;
      moment += (cross * (x + u)) / 6;
    });
  const center = moment / area;
  return { area, inside, out, rings: [out, inside].map((loop) => loop.map(([x, y]) => [x - center, y])) };
}
