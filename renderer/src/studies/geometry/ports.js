import { Vector3 } from "three";
import { sha256Checksum, structuralHash } from "@math3d/core";

const cache = new WeakMap();
const edge = (a, b) => (a < b ? a + ":" + b : b + ":" + a);
const point = (mesh, i) => new Vector3().fromArray(mesh.positions, 3 * i);
const areaVector = ([a, b, c]) => b.clone().sub(a).cross(c.clone().sub(a));
const indices = (m, i) => [0, 1, 2].map((k) => m.indices?.[3 * i + k] ?? 3 * i + k);
function topology(source) {
  if (cache.has(source)) return cache.get(source);
  const mesh = source.local(),
    world = source.world(),
    { positions, indices: ix } = mesh;
  const n = (ix?.length ?? positions.length / 3) / 3;
  if (
    !Number.isInteger(n) ||
    n < 1 ||
    n > 50000 ||
    positions.length % 3 ||
    !positions.every(Number.isFinite) ||
    ix?.some((i) => !Number.isInteger(i) || i < 0 || 3 * i >= positions.length)
  )
    throw Error("Pick a valid part with up to 50,000 triangles.");
  const revision = structuralHash([
    sha256Checksum(new Uint8Array(Float64Array.from(positions).buffer)),
    ix ? sha256Checksum(new Uint8Array(Uint32Array.from(ix).buffer)) : null,
  ]);
  // Weld coincident seam vertices for adjacency only. Keep the renderer triangle ID.
  const vertices = new Map(),
    edges = new Map(),
    faces = [];
  for (let i = 0; i < n; i++) {
    const ids = indices(mesh, i).map((j) => {
      const key = point(mesh, j)
        .toArray()
        .map((x) => Math.round(x * 1e7))
        .join(",");
      if (!vertices.has(key)) vertices.set(key, j);
      return vertices.get(key);
    });
    const normal = areaVector(ids.map((j) => point(mesh, j))).normalize();
    const sides = ids.map((a, k) => {
      const b = ids[(k + 1) % 3],
        key = edge(a, b);
      if (!edges.has(key)) edges.set(key, []);
      const side = { a, b, i, key };
      edges.get(key).push(side);
      return side;
    });
    faces.push({ ids, normal, sides });
  }
  const data = { mesh, world, revision, faces, edges };
  cache.set(source, data);
  return data;
}
function patch({ faces, edges }, index) {
  const normal = faces[index].normal;
  const seen = new Set([index]),
    boundary = [];
  for (const i of seen)
    for (const side of faces[i].sides) {
      const list = edges.get(side.key);
      if (list.length > 2) throw Error("Ambiguous non-manifold edge.");
      const other = list.find((s) => s.i !== i);
      if (other && Math.abs(faces[other.i].normal.dot(normal)) > 1 - 1e-10) {
        if (side.a === other.a || faces[other.i].normal.dot(normal) < 0)
          throw Error("Ambiguous face winding.");
        seen.add(other.i);
      } else boundary.push(side);
    }
  if (!boundary.length) throw Error("No distinct face boundary.");
  return { seen, boundary };
}
// A circular cap or a single open rim adjoining the picked triangle.
// A circle in part space can become an ellipse under nonuniform scaling.
function rim(data, index, boundary) {
  const { edges, faces, mesh, world } = data;
  const open = faces[index].sides.filter((s) => edges.get(s.key).length === 1);
  const sides = open.length ? [...edges.values()].filter((e) => e.length === 1).map((e) => e[0]) : boundary;
  const outgoing = new Map();
  for (const side of sides) {
    if (outgoing.has(side.a)) throw Error("Ambiguous rim junction.");
    outgoing.set(side.a, side);
  }
  const first = open[0] ?? boundary[0];
  let side = first;
  const loop = [];
  do {
    if (!side || loop.length >= sides.length) throw Error("Broken rim.");
    loop.push(side.a);
    side = outgoing.get(side.b);
  } while (side !== first);
  if (loop.length < 6 || (!open.length && loop.length !== sides.length))
    throw Error("Pick a single circular rim.");
  const [a, b, c] = [0, 1, 2].map((k) => point(mesh, loop[Math.floor((k * loop.length) / 3)]));
  const u = b.sub(a),
    v = c.sub(a),
    w = u.clone().cross(v);
  if (w.lengthSq() < 1e-20) throw Error("Degenerate rim.");
  const p = v
    .clone()
    .cross(w)
    .multiplyScalar(u.lengthSq())
    .addScaledVector(w.clone().cross(u), v.lengthSq())
    .divideScalar(2 * w.lengthSq());
  const radius = p.length(),
    center = a.clone().add(p);
  w.normalize();
  const radial = loop.map((i) => point(mesh, i).sub(center));
  let sweep = 0;
  radial.forEach((r, i) => {
    const next = radial[(i + 1) % loop.length];
    if (Math.abs(r.length() - radius) > 1e-5 * radius || Math.abs(w.dot(r)) > 1e-5 * radius)
      throw Error("The selected rim is not circular.");
    sweep += Math.atan2(w.dot(r.clone().cross(next)), r.dot(next));
  });
  if (Math.abs(sweep - 2 * Math.PI) > 1e-4) throw Error("Ambiguous circular rim.");
  const [A, B, C] = [0, 1, 2].map((k) => point(world, loop[Math.floor((k * loop.length) / 3)]));
  const U = B.sub(A),
    V = C.sub(A),
    axis = u.clone().cross(v);
  const normal = U.clone()
    .cross(V)
    .normalize()
    .multiplyScalar(open.length ? -1 : 1);
  return {
    center: A.addScaledVector(U, p.clone().cross(v).dot(axis) / axis.lengthSq()).addScaledVector(
      V,
      u.clone().cross(p).dot(axis) / axis.lengthSq(),
    ),
    normal,
  };
}
export function port(source, face, kind = "face", offset = 0.1, flip = false) {
  if (!source) throw Error("Show the referenced part or pick a new port.");
  const data = topology(source);
  if (!Number.isInteger(face) || !data.faces[face]?.normal.lengthSq())
    throw Error("Pick a non-degenerate triangle.");
  const { seen, boundary } = patch(data, face);
  let center = new Vector3(),
    normal = new Vector3();
  if (kind === "rim") ({ center, normal } = rim(data, face, boundary));
  else {
    let total = 0;
    for (const i of seen) {
      const corners = data.faces[i].ids.map((j) => point(data.world, j)),
        area = areaVector(corners);
      normal.add(area);
      total += area.length();
      for (const q of corners) center.addScaledVector(q, area.length() / 3);
    }
    center.divideScalar(total);
    normal.normalize();
  }
  if (!normal.lengthSq() || !center.toArray().every(Number.isFinite)) throw Error("Collapsed port.");
  return {
    id: source.id,
    face,
    kind,
    revision: data.revision,
    offset,
    flip,
    center: center.toArray(),
    normal: normal.toArray(),
  };
}
export const direction = (p) => new Vector3(...p.normal).multiplyScalar(p.flip ? -1 : 1);
export const anchor = (p) => new Vector3(...p.center).addScaledVector(direction(p), p.offset);
export function refresh(p, sources) {
  const source = sources.find((s) => s.id === p.id);
  if (!source) throw Error("Missing or hidden port object. Show it or pick again.");
  if (topology(source).revision !== p.revision)
    throw Error("Port geometry or topology changed. Pick the feature again.");
  return port(source, p.face, p.kind, p.offset, p.flip);
}
export function readPort(p) {
  const { id, face, kind, revision, offset, flip, center, normal } = p;
  if (
    typeof id !== "string" ||
    !id ||
    id.length > 200 ||
    !Number.isInteger(face) ||
    face < 0 ||
    face >= 50000 ||
    !["face", "rim"].includes(kind) ||
    typeof revision !== "string" ||
    !revision ||
    revision.length > 128 ||
    !Number.isFinite(offset) ||
    offset < 0 ||
    offset > 100 ||
    typeof flip !== "boolean" ||
    ![center, normal].every((a) => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite)) ||
    Math.abs(Math.hypot(...normal) - 1) > 1e-6
  )
    throw Error("Check port references and stand-off (0–100 u).");
  return { id, face, kind, revision, offset, flip, center: [...center], normal: [...normal] };
}
