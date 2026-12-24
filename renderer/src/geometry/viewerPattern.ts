import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { computeVertexNormals } from "../mesh/meshOps";
import { reflectGeometryMeshShape } from "./mirrorMesh";
import type { Vec3 } from "./types";
export type Pattern = {
  layout: "duplicate" | "line" | "grid" | "ring" | "reflection";
  count: number;
  rows: number;
  pitch: number;
  radius: number;
  rotate: boolean;
};
export const defaultPattern: Pattern = {
  layout: "line",
  count: 3,
  rows: 2,
  pitch: 2,
  radius: 3,
  rotate: false,
};
export type Body = {
  mesh: SurfaceMeshData;
  position: Vec3;
  rotation: number;
  color?: number;
  opacity?: number;
};
export type ViewerPlan = { title: string; description: string; bodies: Body[]; center: Vec3; radius: number };
export type ViewerResult = ViewerPlan | { error: string };
export function ringPositions(count: number, radius: number, rotate: boolean) {
  return Array.from({ length: count }, (_, i) => {
    const a = (2 * Math.PI * i) / count;
    return {
      x: radius * (1 - Math.cos(a)),
      z: radius * Math.sin(a),
      rotation: rotate ? (360 * i) / count : 0,
    };
  });
}
export function patternPlan(source: SurfaceMeshData, p: Pattern): ViewerResult {
  const { layout, pitch, rotate, radius } = p,
    rows = layout === "grid" ? p.rows : 1;
  const count = layout === "duplicate" || layout === "reflection" ? 2 : p.count;
  if (!Number.isInteger(count) || !Number.isInteger(rows) || count < 2 || rows < 1 || count * rows > 36)
    return { error: "Use 2–36 bodies including the original." };
  const gap = layout === "ring" ? radius : pitch;
  if (!Number.isFinite(gap) || gap < 0.01 || gap > 500)
    return { error: "Choose spacing between 0.01 and 500." };
  if ((source.positions.length + (source.indices?.length ?? 0)) * count * rows > 6000000)
    return { error: "Reduce the number of copies or simplify the source." };
  const min = [Infinity, Infinity, Infinity],
    max = min.map(() => -Infinity);
  source.positions.forEach((v, i) => {
    min[i % 3] = Math.min(min[i % 3], v);
    max[i % 3] = Math.max(max[i % 3], v);
  });
  const mid = min.map((x, i) => (x + max[i]) / 2),
    center = { x: mid[0], y: mid[1], z: mid[2] };
  const local =
    layout === "reflection"
      ? reflectGeometryMeshShape(source, center, { x: 1, y: 0, z: 0 })
      : { ...source, positions: source.positions.map((x, i) => x - mid[i % 3]) };
  const mesh = computeVertexNormals({ ...local, adjacency: null });
  const locations =
    layout === "ring"
      ? ringPositions(count, radius, rotate)
      : Array.from({ length: count * rows }, (_, i) => ({
          x: (i % count) * pitch,
          z: Math.floor(i / count) * pitch,
          rotation: 0,
        }));
  const bodies = locations
    .slice(1)
    .map(({ x, z, rotation }) => ({
      mesh,
      rotation,
      position: { x: center.x + x, y: center.y, z: center.z + z },
    }));
  const width = layout === "ring" ? radius * 2 : (count - 1) * pitch,
    depth = layout === "ring" ? radius * 2 : (rows - 1) * pitch;
  return {
    bodies,
    center: { x: center.x + width / 2, y: center.y, z: center.z + (layout === "ring" ? 0 : depth / 2) },
    radius: Math.hypot(width, depth) / 2 + Math.hypot(...max.map((x, i) => x - min[i])) / 2,
    title: "Pattern · " + layout,
    description:
      locations.length +
      " bodies including original · " +
      (layout === "ring" ? "radius " : "spacing ") +
      gap +
      " u",
  };
}
