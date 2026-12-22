import { sliceContours } from "./planeSlice";
import { type SliceMesh } from "./planeSlice";
export type SectionVector = [number, number, number];
const dot = (a: SectionVector, b: SectionVector) =>
  a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: SectionVector, b: SectionVector): SectionVector => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
function unit(a: SectionVector) {
  if (a.length !== 3 || !a.every(Number.isFinite))
    throw Error("Use three finite normal coordinates");
  const scale = Math.max(...a.map(Math.abs));
  if (!scale) throw Error("The plane needs a nonzero normal");
  const q = a.map((x) => x / scale) as SectionVector;
  const size = Math.hypot(...q);
  return q.map((x) => x / size) as SectionVector;
}
/** n · p = distance. Choose a reference axis away from the pole. */
export function sectionFrame(normal: SectionVector, distance: number) {
  if (!Number.isFinite(distance)) throw Error("Non-finite plane offset");
  const n = unit(normal),
    u = unit(cross(Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1], n)),
    v = cross(n, u);
  return { n, u, v, distance };
}
export type SectionFrame = ReturnType<typeof sectionFrame>;
export function sectionWorld(
  f: SectionFrame,
  [x, y]: [number, number],
): SectionVector {
  return f.n.map(
    (a, i) => f.distance * a + x * f.u[i] + y * f.v[i],
  ) as SectionVector;
}
export function projectSectionMesh(
  mesh: SliceMesh,
  f: SectionFrame,
  signal?: AbortSignal,
) {
  const p = mesh.positions;
  if (
    !Number.isSafeInteger(p.length) ||
    p.length % 3 ||
    p.length < 3 ||
    p.length > 3000000
  )
    throw Error("Invalid vertex count");
  const positions = new Float64Array(p.length);
  for (let i = 0; i < p.length; i += 3) {
    if (i % 768 === 0) signal?.throwIfAborted();
    const a: SectionVector = [p[i], p[i + 1], p[i + 2]];
    if (!a.every(Number.isFinite)) throw Error("Non-finite position");
    positions[i] = dot(a, f.u);
    positions[i + 1] = dot(a, f.v);
    const z = dot(a, f.n) - f.distance;
    const eps =
      16 * Number.EPSILON * Math.max(...a.map(Math.abs), Math.abs(f.distance));
    positions[i + 2] = Math.abs(z) <= eps ? 0 : z;
  }
  return { positions, indices: mesh.indices };
}
type XY = [number, number];
function inside([x, y]: XY, polygon: XY[]) {
  let odd = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [a, b] = polygon[i],
      [c, d] = polygon[j];
    if (b > y !== d > y && x < a + ((y - b) * (c - a)) / (d - b)) odd = !odd;
  }
  return odd;
}
export function obliqueSection(
  mesh: SliceMesh,
  normal: SectionVector,
  distance: number,
  signal?: AbortSignal,
) {
  const frame = sectionFrame(normal, distance);
  const projected = projectSectionMesh(mesh, frame, signal);
  const { paths, branched, coplanar, isolated } = sliceContours(
    projected,
    0,
    "z",
    signal,
  );
  const closed = paths.filter((p) => p.closed);
  if (
    paths.length > 512 ||
    paths.reduce((n, p) => n + p.vertices.length, 0) > 50000
  )
    throw Error("Section exceeds contour budget");
  // A supporting plane can touch a closed mesh along a ring of edges.
  // There is no material inside that ring. Boundary edges of an open
  // cylinder have only one incident face and retain their enclosed areas.
  const contact =
    closed.length > 0 &&
    closed.length === paths.length &&
    !coplanar &&
    !branched &&
    !isolated &&
    supportingEdges(projected);
  const contours = paths.map((p, i) => {
    signal?.throwIfAborted();
    const depth = p.closed
      ? closed.filter((q) => q !== p && inside(p.vertices[0], q.vertices))
          .length
      : null;
    return {
      ...p,
      area: contact ? 0 : p.area,
      id: i,
      depth,
      world: p.vertices.map((v) => sectionWorld(frame, v)),
    };
  });
  const status =
    branched || coplanar || isolated || closed.some((p) => !p.area)
      ? "ambiguous"
      : paths.length === 0
        ? "empty"
        : paths.length !== closed.length
          ? "open"
          : contact
            ? "contact"
            : "closed";
  const area =
    status === "empty" || status === "contact"
      ? 0
      : status === "closed"
        ? contours.reduce((a, p) => a + (p.depth! % 2 ? -1 : 1) * p.area!, 0)
        : null;
  const length =
    branched || coplanar ? null : paths.reduce((a, p) => a + p.length, 0);
  return {
    frame,
    contours,
    status,
    area,
    length,
    branched,
    coplanar,
    isolated,
  };
}
export type ObliqueSection = ReturnType<typeof obliqueSection>;

function supportingEdges({ positions, indices }: SliceMesh) {
  let sign = 0;
  for (let i = 0; i < indices.length; i++) {
    const z = positions[3 * indices[i] + 2];
    if (!z) continue;
    if (sign !== 0 && Math.sign(z) !== sign) return false;
    sign = Math.sign(z);
  }
  const uses = new Map<number, number>();
  const stride = positions.length / 3;
  for (let i = 0; i < indices.length; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = indices[i + j],
        b = indices[i + ((j + 1) % 3)];
      if (positions[3 * a + 2] || positions[3 * b + 2]) continue;
      const k = Math.min(a, b) * stride + Math.max(a, b);
      uses.set(k, (uses.get(k) ?? 0) + 1);
    }
  }
  return uses.size > 0 && [...uses.values()].every((n) => n === 2);
}
