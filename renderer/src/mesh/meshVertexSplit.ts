import type { SurfaceMeshData } from "./surfaceMesh";

export type MeshVertexFanIndex = 0 | 1;
export type MeshVertexSplitPlan = Readonly<{
  source: SurfaceMeshData;
  vertex: number;
  fanKind: "closed" | "boundary";
  /** Source index-buffer offsets of the selected vertex, grouped by fan. */
  fans: readonly [readonly number[], readonly number[], ...(readonly number[])[]];
}>;

const FAN_REQUIREMENT = "Splitting requires exactly two closed triangle fans at this vertex.";
export const MAX_GUIDED_VERTEX_FANS = 8;
const GUIDED_FAN_REQUIREMENT = `A Guided split requires between two and ${MAX_GUIDED_VERTEX_FANS} separate fans, each of the same kind.`;

export function prepareMeshVertexSplit(mesh: SurfaceMeshData, vertex: number, allowBoundaryFans = false): MeshVertexSplitPlan {
  const { indices, positions, normals, uvs } = mesh;
  const vertexCount = positions.length / 3;
  if (!indices?.length || indices.length % 3 || !Number.isInteger(vertexCount) ||
      !Number.isInteger(vertex) || vertex < 0 || vertex >= vertexCount) {
    throw new Error("Select a vertex on the current indexed mesh.");
  }
  if ((normals && (normals.length !== positions.length || !normals.every(Number.isFinite))) ||
      (uvs && (uvs.length !== vertexCount * 2 || !uvs.every(Number.isFinite)))) {
    throw new Error("The source mesh has incomplete vertex attributes.");
  }

  const slotsByLinkVertex = new Map<number, number[]>();
  const linkEdges = new Set<string>();
  const incident = new Set<number>();
  for (let slot = 0; slot < indices.length; slot++) {
    if (indices[slot] !== vertex) continue;
    const base = slot - slot % 3;
    const a = indices[base + (slot + 1) % 3], b = indices[base + (slot + 2) % 3];
    if (a === vertex || b === vertex || a === b || a >= vertexCount || b >= vertexCount) {
      throw new Error("The vertex touches a triangle with invalid indices.");
    }
    const edge = a < b ? `${a}/${b}` : `${b}/${a}`;
    if (linkEdges.has(edge)) throw new Error("The vertex touches a duplicate triangle.");
    linkEdges.add(edge);
    incident.add(slot);
    for (const other of [a, b]) {
      const slots = slotsByLinkVertex.get(other);
      if (slots) slots.push(slot);
      else slotsByLinkVertex.set(other, [slot]);
    }
  }
  // A degree-one neighbor ends a boundary fan. A degree above two is ambiguous.
  if ([...slotsByLinkVertex.values()].some(slots => slots.length > 2 || (!allowBoundaryFans && slots.length !== 2)))
    throw new Error(allowBoundaryFans ? "A branched link cannot be split into disjoint fans." : FAN_REQUIREMENT);
  for (const id of [vertex, ...slotsByLinkVertex.keys()]) {
    if (!positions.subarray(id * 3, id * 3 + 3).every(Number.isFinite)) {
      throw new Error("The vertex or its neighbors have invalid coordinates.");
    }
  }

  const fans: number[][] = [], endpoints: number[] = [];
  const limit = allowBoundaryFans ? MAX_GUIDED_VERTEX_FANS : 2;
  while (incident.size && fans.length < limit) {
    const seed = incident.values().next().value!;
    const fan = [seed];
    let ends = 0;
    incident.delete(seed);
    for (let next = 0; next < fan.length; next++) {
      const slot = fan[next];
      const base = slot - slot % 3;
      const a = indices[base + (slot + 1) % 3], b = indices[base + (slot + 2) % 3];
      const nearA = slotsByLinkVertex.get(a)!, nearB = slotsByLinkVertex.get(b)!;
      ends += Number(nearA.length === 1) + Number(nearB.length === 1);
      for (const neighbor of [...nearA, ...nearB]) {
        if (incident.delete(neighbor)) fan.push(neighbor);
      }
    }
    fans.push(fan);
    endpoints.push(ends);
  }
  if (fans.length < 2 || incident.size) throw new Error(allowBoundaryFans ? GUIDED_FAN_REQUIREMENT : FAN_REQUIREMENT);
  const boundary = allowBoundaryFans && endpoints.every(count => count === 2);
  if (!boundary && endpoints.some(count => count !== 0))
    throw new Error(FAN_REQUIREMENT + " " + GUIDED_FAN_REQUIREMENT);
  return { source: mesh, vertex, fanKind: boundary ? "boundary" : "closed", fans: [fans[0], fans[1], ...fans.slice(2)] };
}

export function splitMeshVertex(mesh: SurfaceMeshData, plan: MeshVertexSplitPlan, fan: MeshVertexFanIndex): SurfaceMeshData {
  return applyVertexSplit(mesh, plan, [plan.fans[fan]]);
}

export function splitMeshVertexFans(mesh: SurfaceMeshData, plan: MeshVertexSplitPlan): SurfaceMeshData {
  return applyVertexSplit(mesh, plan, plan.fans.slice(1));
}

function applyVertexSplit(mesh: SurfaceMeshData, plan: MeshVertexSplitPlan, movedFans: readonly (readonly number[])[]): SurfaceMeshData {
  const sourceIndices = mesh.indices;
  if (mesh !== plan.source || !sourceIndices) throw new Error("The selected vertex has changed. Inspect the active mesh again.");
  if (movedFans.some(fan => fan.some(slot => sourceIndices[slot] !== plan.vertex))) throw new Error("The selected triangles have changed.");
  const appendVertex = (values: Float32Array, stride: number) => {
    const copied = new Float32Array(values.length + stride * movedFans.length);
    copied.set(values);
    const original = values.subarray(plan.vertex * stride, (plan.vertex + 1) * stride);
    for (let i = 0; i < movedFans.length; i++) copied.set(original, values.length + i * stride);
    return copied;
  };
  const indices = sourceIndices.slice();
  movedFans.forEach((fan, index) => {
    for (const slot of fan) indices[slot] = mesh.positions.length / 3 + index;
  });
  return {
    ...mesh, indices, positions: appendVertex(mesh.positions, 3),
    normals: mesh.normals ? appendVertex(mesh.normals, 3) : mesh.normals,
    uvs: mesh.uvs ? appendVertex(mesh.uvs, 2) : mesh.uvs,
    adjacency: null, meanEdgeLength: null, validation: null,
  };
}
