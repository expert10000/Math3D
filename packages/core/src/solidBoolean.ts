import { checkSolid } from "./solidValidity";
import { meshInput, type MeshInput } from "./closedMesh";
import { cross3, dot3, integerGrid, minus, displayRatio, type Point3 } from "./solidArithmetic";
import type { SliceMesh } from "./planeSlice";

export const booleanMethod = "mesh-rational-bsp/1" as const;
export const solidOperations = ["union", "intersection", "difference"] as const;
export type SolidOperation = (typeof solidOperations)[number];
type Vertex = { p: Point3; w: bigint; key: string };
type Plane = { n: Point3; d: bigint };
type Polygon = { plane: Plane; vertices: Vertex[]; operand: "A" | "B"; face: number };
type Tree = { plane: Plane; front?: Tree; back?: Tree };
type Source = Pick<Polygon, "operand" | "face">;
const abs = (x: bigint) => (x < 0n ? -x : x);
function gcd(a: bigint, b: bigint) {
  a = abs(a);
  b = abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}
function vertex(p: Point3, w = 1n): Vertex {
  if (w === 0n) throw Error("Undefined homogeneous vertex");
  if (w !== 1n) {
    const g = p.reduce(gcd, w) * (w < 0n ? -1n : 1n);
    p = p.map((x) => x / g) as Point3;
    w /= g;
  }
  return { p, w, key: [...p, w].join("/") };
}
const distance = (f: Plane, v: Vertex) => dot3(f.n, v.p) + f.d * v.w;
const scaledDelta = (b: Vertex, a: Vertex) => b.p.map((x, k) => x * a.w - a.p[k] * b.w) as Point3;
function reverse(p: Polygon): Polygon {
  return {
    ...p,
    vertices: p.vertices.slice().reverse(),
    plane: { n: p.plane.n.map((x) => -x) as Point3, d: -p.plane.d },
  };
}
function polygons(mesh: MeshInput, points: Point3[], operand: "A" | "B") {
  const vertices = points.map((p) => vertex(p)),
    out: Polygon[] = [];
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const tri = mesh.indices.slice(i, i + 3).map((j) => vertices[j]),
      [a, b, c] = tri.map((v) => v.p);
    const n = cross3(minus(b, a), minus(c, a));
    out.push({ operand, face: i / 3, vertices: tri, plane: { n, d: -dot3(n, a) } });
  }
  return out;
}
type Work = { splits: number; classifications: number; edgeTests: number; signal?: AbortSignal };
class Limit extends Error {}
// Clip convex fragments in homogeneous integer coordinates. The original
// oriented supporting plane and source triangle survive every split.
function split(poly: Polygon, f: Plane, work: Work, front: Polygon[], back: Polygon[], building = false) {
  if (++work.classifications > 250000) throw new Limit("Partition work limit");
  if (work.classifications % 256 === 0) work.signal?.throwIfAborted();
  const v = poly.vertices,
    h = v.map((p) => distance(f, p)),
    pos = h.some((s) => s > 0n),
    neg = h.some((s) => s < 0n);
  if (!pos && !neg) {
    if (!building) (dot3(poly.plane.n, f.n) > 0n ? front : back).push(poly);
    return;
  }
  if (!pos || !neg) {
    (pos ? front : back).push(poly);
    return;
  }
  if (++work.splits > 12000) throw new Limit("Fragment limit");
  const plus: Vertex[] = [],
    minusSide: Vertex[] = [];
  for (let i = 0; i < v.length; i++) {
    const j = (i + 1) % v.length,
      a = v[i],
      b = v[j],
      s = h[i],
      t = h[j];
    if (s >= 0n) plus.push(a);
    if (s <= 0n) minusSide.push(a);
    if ((s > 0n && t < 0n) || (s < 0n && t > 0n)) {
      const cut = vertex(a.p.map((x, k) => s * b.p[k] - t * x) as Point3, s * b.w - t * a.w);
      plus.push(cut);
      minusSide.push(cut);
    }
  }
  front.push({ ...poly, vertices: plus });
  back.push({ ...poly, vertices: minusSide });
}
function partition(ps: Polygon[], work: Work, depth = 0): Tree | undefined {
  if (!ps.length) return;
  if (depth > 192) throw new Limit("Partition depth limit");
  const plane = ps[0].plane,
    front: Polygon[] = [],
    back: Polygon[] = [];
  for (const p of ps) split(p, plane, work, front, back, true);
  return { plane, front: partition(front, work, depth + 1), back: partition(back, work, depth + 1) };
}
// Outside leaves are front children. On a shared plane the outward
// fragment survives. Reversing and clipping B a second time gives A
// ownership of coincident boundary patches without duplicating them.
function outside(ps: Polygon[], tree: Tree, work: Work): Polygon[] {
  const front: Polygon[] = [],
    back: Polygon[] = [];
  for (const p of ps) split(p, tree.plane, work, front, back);
  const keep = front.length && tree.front ? outside(front, tree.front, work) : front;
  return back.length && tree.back ? keep.concat(outside(back, tree.back, work)) : keep;
}
function boundary(a: Polygon[], b: Polygon[], op: SolidOperation, work: Work) {
  // Intersection is the complement of the union of complements.
  // A minus B is the complement of (complement A union B).
  if (op !== "union") a = a.map(reverse);
  if (op === "intersection") b = b.map(reverse);
  const ta = partition(a, work)!,
    tb = partition(b, work)!;
  const left = outside(a, tb, work),
    right = outside(outside(b, ta, work).map(reverse), ta, work).map(reverse);
  const union = left.concat(right);
  return op === "union" ? union : union.map(reverse);
}
function triangulate(ps: Polygon[], exponent: number, work: Work) {
  const all = [...new Map(ps.flatMap((p) => p.vertices.map((v) => [v.key, v] as const))).values()];
  const ids = new Map<string, number>(),
    positions: number[] = [],
    indices: number[] = [],
    sources: Source[] = [];
  function id(v: Vertex) {
    const existing = ids.get(v.key);
    if (existing !== undefined) return existing;
    if (ids.size >= 10000) throw new Limit("Output vertex limit");
    const i = ids.size;
    ids.set(v.key, i);
    positions.push(...v.p.map((x) => displayRatio(x, v.w, exponent)));
    return i;
  }
  function triangle(a: Vertex, b: Vertex, c: Vertex, p: Polygon) {
    if (sources.length >= 10000) throw new Limit("Output face limit");
    indices.push(id(a), id(b), id(c));
    sources.push({ operand: p.operand, face: p.face });
  }
  for (const p of ps) {
    work.signal?.throwIfAborted();
    const loop: Vertex[] = [];
    // Insert every adjacent endpoint into both sides of a subdivided edge.
    // This prevents T-junctions at coplanar and partially split faces.
    for (let i = 0; i < p.vertices.length; i++) {
      const a = p.vertices[i],
        b = p.vertices[(i + 1) % p.vertices.length],
        d = scaledDelta(b, a);
      const k = d.findIndex((x) => x !== 0n),
        between: Vertex[] = [];
      if (k < 0) throw new Limit("Collapsed edge");
      for (const v of all) {
        if (++work.edgeTests > 2000000) throw new Limit("Edge reconciliation limit");
        const x = v.p[k] * a.w - a.p[k] * v.w,
          y = b.p[k] * v.w - v.p[k] * b.w;
        if ((d[k] > 0n ? x > 0n && y > 0n : x < 0n && y < 0n) && !cross3(d, scaledDelta(v, a)).some(Boolean))
          between.push(v);
      }
      between.sort((r, s) => {
        const h = r.p[k] * s.w - s.p[k] * r.w;
        return h === 0n ? 0 : h > 0n === d[k] > 0n ? 1 : -1;
      });
      loop.push(a, ...between);
    }
    if (loop.length === 3) {
      triangle(loop[0], loop[1], loop[2], p);
      continue;
    }
    // A point strictly inside a nondegenerate triangle of this convex
    // polygon gives a fan preserving every collinear boundary subdivision.
    const [a, b] = loop,
      c = loop.find((v) => cross3(scaledDelta(b, a), scaledDelta(v, a)).some(Boolean));
    if (!c) throw new Limit("Collapsed boundary polygon");
    const center = vertex(
      a.p.map((x, k) => x * b.w * c.w + b.p[k] * a.w * c.w + c.p[k] * a.w * b.w) as Point3,
      3n * a.w * b.w * c.w,
    );
    for (let i = 0; i < loop.length; i++) triangle(center, loop[i], loop[(i + 1) % loop.length], p);
  }
  return { mesh: { positions, indices }, sources };
}

export function booleanSolid(
  inputA: SliceMesh,
  inputB: SliceMesh,
  operation: SolidOperation,
  budget = 100000,
  signal?: AbortSignal,
) {
  if (!solidOperations.includes(operation)) throw Error("Unknown solid operation");
  const a = meshInput(inputA),
    b = meshInput(inputB);
  const inputs = [a, b].map((m) => {
    const r = checkSolid(m, budget, signal);
    return {
      checksum: r.meshChecksum,
      status: r.status,
      volume: r.volume,
      faces: m.indices.length / 3,
      reason: r.findings[0]?.reason ?? "",
    };
  });
  const work: Work = { splits: 0, classifications: 0, edgeTests: 0, signal };
  function finish(
    status: "valid" | "empty" | "withheld",
    reason: string,
    volume: number | null,
    mesh: MeshInput | null = null,
    sources: Source[] = [],
  ) {
    return {
      method: booleanMethod,
      operation,
      budget,
      status,
      reason,
      inputs,
      volume,
      mesh,
      sources,
      work: { splits: work.splits, classifications: work.classifications, edgeTests: work.edgeTests },
    };
  }
  const bad = inputs.findIndex((i) => i.status !== "valid");
  if (bad !== -1) return finish("withheld", "Operand " + (bad ? "B" : "A") + ": " + inputs[bad].reason, null);
  if (inputs.some((i) => i.faces > 512))
    return finish("withheld", "Limit of 512 triangles per operand", null);
  try {
    const { points, exponent } = integerGrid([...a.positions, ...b.positions]);
    const cut = a.positions.length / 3;
    const ps = boundary(
      polygons(a, points.slice(0, cut), "A"),
      polygons(b, points.slice(cut), "B"),
      operation,
      work,
    );
    if (!ps.length)
      return operation === "union"
        ? finish("withheld", "Unexpected empty union", null)
        : finish("empty", "No material interior", 0);
    const { mesh, sources } = triangulate(ps, exponent, work);
    const checked = checkSolid(mesh, budget, signal);
    if (checked.status !== "valid") return finish("withheld", "Output: " + checked.findings[0].reason, null);
    const [x, y] = inputs.map((i) => i.volume!),
      v = checked.volume!;
    const [lo, hi] =
      operation === "union"
        ? [Math.max(x, y), x + y]
        : operation === "intersection"
          ? [0, Math.min(x, y)]
          : [Math.max(0, x - y), x];
    const eps = 128 * Number.EPSILON * (x + y);
    if (v < lo - eps || v > hi + eps)
      return finish("withheld", "Material volume outside operation bounds", null);
    return finish("valid", "Rechecked rounded boundary", v, mesh, sources);
  } catch (e) {
    if (e instanceof Limit) return finish("withheld", e.message, null);
    throw e;
  }
}
export type SolidBooleanReport = ReturnType<typeof booleanSolid>;
