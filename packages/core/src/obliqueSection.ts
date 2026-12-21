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
