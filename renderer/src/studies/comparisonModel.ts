import type { PatchInspection, refine } from "./meshRefinement";
import { structuralHash } from "@math3d/core";

export function faceShape(patch: PatchInspection, index: number) {
  const face = patch.faces[index];
  if (!face) throw Error("Unknown triangle.");
  const p = patch.mesh.positions;
  const edge = (a: number, b: number) => [0,1,2].map(axis => p[3*b+axis] - p[3*a+axis]);
  const u = edge(face[0],face[1]), v = edge(face[0],face[2]), w = edge(face[1],face[2]);
  const cross = Math.hypot(u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]);
  const denominator = [...u,...v,...w].reduce((sum, component) => sum + component**2, 0);
  return denominator ? 2*Math.sqrt(3)*cross/denominator : 0;
}
export function comparisonModel(source: PatchInspection, after: ReturnType<typeof refine>, revision: string) {
  const before = source.faces.map((_, i) => faceShape(source, i));
  const result = after.inspection.faces.map((_, i) => faceShape(after.inspection, i));
  const firstChild = new Map<number, number>();
  after.parents.forEach((parent, child) => { if (!firstChild.has(parent)) firstChild.set(parent, child); });
  function row(child: number) {
    if (!Number.isSafeInteger(child) || child < 0 || child >= result.length) throw Error("Unknown child triangle.");
    const parent = after.parents[child];
    return { child, parent, before: before[parent], after: result[child], delta: result[child] - before[parent] };
  }
  function checkpoint(child: number) {
    const data = { version: 1, revision, ...row(child) };
    return { ...data, checksum: structuralHash(data) };
  }
  function replay(value: unknown) {
    if (!value || typeof value !== "object" || !("child" in value) || typeof value.child !== "number" ||
        structuralHash(checkpoint(value.child)) !== structuralHash(value)) throw Error("Comparison source or readings changed.");
    return value.child;
  }
  return { before, result, firstChild, row, checkpoint, replay };
}
