import { meshInput, type MeshInput } from "./closedMesh";
import { levelDistribution } from "./meshAreaProfile";
import type { SliceMesh } from "./planeSlice";
export const splitMethod = "indexed-harmonic-split/1" as const;

export function faceArea(p: number[], i: number, j: number, k: number) {
  const u = [0, 1, 2].map((d) => p[j * 3 + d] - p[i * 3 + d]),
    v = [0, 1, 2].map((d) => p[k * 3 + d] - p[i * 3 + d]);
  return Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
}
type Point = { key: string; value: number; a: number; b: number; t: number };
type Field = Pick<ReturnType<typeof levelDistribution>["metadata"], "ids" | "potential">;

// Clip on the original mesh edges. Canonical endpoint order ensures that adjacent
// triangles interpolate a shared crossing identically, even after a second cut.
export function clipPatch(
  mesh: MeshInput,
  field: Field,
  name: string,
  low: number | null,
  high: number | null,
  signal?: AbortSignal,
) {
  const values = new Map(field.ids.map((id, i) => [id, field.potential[i]]));
  const positions: number[] = [],
    indices: number[] = [],
    sourceFaces: number[] = [],
    faceAreas: number[] = [];
  const ids = new Map<string, number>();
  const vertex = (i: number): Point => ({ key: "v" + i, value: values.get(i)!, a: i, b: i, t: 0 });
  function crossing(u: Point, v: Point, level: number): Point {
    if (u.value === level) return u;
    if (v.value === level) return v;
    const a = Math.min(u.a, u.b, v.a, v.b),
      b = Math.max(u.a, u.b, v.a, v.b);
    const t = (level - values.get(a)!) / (values.get(b)! - values.get(a)!);
    if (!(t > 0 && t < 1)) throw Error("Unresolved edge crossing");
    return { key: a + "/" + b + "/" + level, value: level, a, b, t };
  }
  function clip(poly: Point[], level: number, lower: boolean) {
    const keep = (p: Point) => (lower ? p.value <= level : p.value > level);
    const out: Point[] = [];
    poly.forEach((p, i) => {
      const q = poly[(i + 1) % poly.length];
      if (keep(p)) out.push(p);
      if (keep(p) !== keep(q)) out.push(crossing(p, q, level));
    });
    return [...new Map(out.map((p) => [p.key, p])).values()];
  }
  function index({ key, a, b, t }: Point) {
    const previous = ids.get(key);
    if (previous !== undefined) return previous;
    const id = positions.length / 3;
    ids.set(key, id);
    for (let i = 0; i < 3; i++) {
      const x = mesh.positions[3 * a + i];
      positions.push(x + t * (mesh.positions[3 * b + i] - x));
    }
    return id;
  }
  let area = 0;
  for (let j = 0; j < mesh.indices.length; j += 3) {
    if (j % 768 === 0) signal?.throwIfAborted();
    if (values.get(mesh.indices[j]) == null) continue;
    let poly = mesh.indices.slice(j, j + 3).map(vertex);
    if (high !== null) poly = clip(poly, high, true);
    if (low !== null) poly = clip(poly, low, false);
    if (poly.length < 3) continue;
    const face = poly.map(index);
    for (let k = 2; k < face.length; k++) {
      const a = face[0],
        b = face[k - 1],
        c = face[k],
        value = faceArea(positions, a, b, c);
      if (!(value > 0) || !Number.isFinite(value))
        throw Error("Clipped triangle below coordinate resolution");
      area += value;
      indices.push(a, b, c);
      sourceFaces.push(j / 3);
      faceAreas.push(value);
    }
    if (positions.length > 30000 || indices.length > 30000)
      throw Error("Output exceeds 10000 vertices or faces");
  }
  return { name, positions, indices, sourceFaces, area, faceAreas };
}
export function meshSplit(input: SliceMesh, settings: number[], signal?: AbortSignal) {
  if (!Array.isArray(settings) || settings.length !== 3 || !Number.isFinite(settings[2]))
    throw Error("Choose two pins and a finite split level");
  const mesh = meshInput(input),
    level = settings[2],
    { metadata, at } = levelDistribution(mesh, settings.slice(0, 2), signal),
    goal = at(level);
  if (!goal.area || !goal.above) throw Error("Split must leave positive area on both sides");
  const parts = [
    clipPatch(mesh, metadata, "Lower", null, level, signal),
    clipPatch(mesh, metadata, "Upper", level, null, signal),
  ];
  const error = Math.max(Math.abs(parts[0].area - goal.area), Math.abs(parts[1].area - goal.above));
  const { meshChecksum, source, target, total, excludedFaces } = metadata;
  if (parts.some((p) => !p.indices.length) || error > total * 1e-8) throw Error("Split failed area check");
  return { method: splitMethod, meshChecksum, source, target, level, total, excludedFaces, parts, error };
}
