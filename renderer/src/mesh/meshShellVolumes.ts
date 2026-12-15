import type { MeshFaceComponents } from "./meshFaceComponents";

type WithheldReason = "open" | "non-manifold" | "inconsistent-winding" | "invalid-triangle";

export type MeshShellVolume =
  | { signedVolume: number; reason: null }
  | { signedVolume: null; reason: "open"; inconsistentInteriorEdges: number }
  | { signedVolume: null; reason: Exclude<WithheldReason, "open"> };

export const SHELL_VOLUME_REASON: Record<WithheldReason, string> = {
  open: "Open boundary",
  "non-manifold": "Nonmanifold edge",
  "inconsistent-winding": "Inconsistent winding",
  "invalid-triangle": "Degenerate or invalid triangle",
};

/** Integrate oriented indexed triangles about a point local to each edge-connected shell. */
export function measureMeshShellVolumes(
  positions: Float32Array,
  indices: Uint32Array,
  groups: MeshFaceComponents,
): MeshShellVolume[] {
  return groups.components.map(({ offset, faceCount, firstFace }) => {
    const origin = indices[firstFace * 3] * 3;
    const x0 = positions[origin], y0 = positions[origin + 1], z0 = positions[origin + 2];
    const edges = new Map<string, { count: number; direction: number }>();
    let sum = 0, correction = 0;
    const addEdge = (a: number, b: number) => {
      const direction = a < b ? 1 : -1;
      const key = direction === 1 ? `${a}/${b}` : `${b}/${a}`;
      const record = edges.get(key);
      if (record) {
        record.count++;
        record.direction += direction;
      } else {
        edges.set(key, { count: 1, direction });
      }
    };
    for (let i = offset; i < offset + faceCount; i++) {
      const face = groups.faces[i] * 3;
      const a = indices[face], b = indices[face + 1], c = indices[face + 2];
      const ax = positions[a * 3] - x0, ay = positions[a * 3 + 1] - y0, az = positions[a * 3 + 2] - z0;
      const bx = positions[b * 3] - x0, by = positions[b * 3 + 1] - y0, bz = positions[b * 3 + 2] - z0;
      const cx = positions[c * 3] - x0, cy = positions[c * 3 + 1] - y0, cz = positions[c * 3 + 2] - z0;
      const ux = bx - ax, uy = by - ay, uz = bz - az;
      const vx = cx - ax, vy = cy - ay, vz = cz - az;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (!Number.isFinite(nx + ny + nz) || (nx === 0 && ny === 0 && nz === 0)) {
        return { signedVolume: null, reason: "invalid-triangle" };
      }
      addEdge(a, b);
      addEdge(b, c);
      addEdge(c, a);
      // The unnormalized face normal gives six times the tetrahedron volume.
      const term = ax * nx + ay * ny + az * nz;
      const next = sum + term;
      correction += Math.abs(sum) >= Math.abs(term) ? (sum - next) + term : (term - next) + sum;
      sum = next;
    }

    let open = false, inconsistentInteriorEdges = 0;
    for (const { count, direction } of edges.values()) {
      if (count > 2) return { signedVolume: null, reason: "non-manifold" };
      if (count === 1) open = true;
      if (count === 2 && direction !== 0) inconsistentInteriorEdges++;
    }
    if (open) return { signedVolume: null, reason: "open", inconsistentInteriorEdges };
    if (inconsistentInteriorEdges > 0) return { signedVolume: null, reason: "inconsistent-winding" };
    return { signedVolume: (sum + correction) / 6, reason: null };
  });
}
