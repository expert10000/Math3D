type Point = { x: number; y: number; value: number };
// The projection is affine, so interpolating projected edge crossings
// gives the same point as projecting a clipped 3D edge.
function clip(points: Point[], level: number, below: boolean) {
  const result: Point[] = [];
  const inside = (v: number) => (below ? v <= level : v > level);
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length];
    if (inside(a.value)) result.push(a);
    if (inside(a.value) === inside(b.value)) continue;
    const t = (level - a.value) / (b.value - a.value);
    result.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), value: level });
  }
  return result;
}
export function fieldPolygons(
  indices: number[],
  projected: number[][],
  field: { ids: number[]; potential: (number | null)[] },
  upper: number,
  lower?: number,
) {
  const values = new Map(field.ids.map((id, i) => [id, field.potential[i]]));
  const polygons: { face: number; points: string }[] = [];
  for (let j = 0; j < indices.length; j += 3) {
    if (values.get(indices[j]) == null) continue;
    const triangle = indices
      .slice(j, j + 3)
      .map((id) => ({ x: projected[id][0], y: projected[id][1], value: values.get(id)! }));
    let points = clip(triangle, upper, true);
    if (lower !== undefined) points = clip(points, lower, false);
    const xy = [...new Set(points.map((p) => p.x + "," + p.y))];
    if (xy.length >= 3) polygons.push({ face: j / 3, points: xy.join(" ") });
  }
  return polygons;
}
