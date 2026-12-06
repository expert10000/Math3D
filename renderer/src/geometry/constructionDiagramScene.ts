import type { GeometryScene, Line3, Point3, Segment3 } from "./types";

const finite = (point: Point3) => [point.x, point.y, point.z].every(Number.isFinite);

/** A finite illustration of an infinite line must reach its visible incidences. */
export function constructionLineDisplaySegment(line: Line3, points: readonly Point3[]): Segment3 | null {
  if (!finite(line.origin) || !finite(line.direction)) return null;
  const magnitude = Math.hypot(line.direction.x, line.direction.y, line.direction.z);
  if (magnitude < 1e-12) return null;
  const direction = { x: line.direction.x / magnitude, y: line.direction.y / magnitude, z: line.direction.z / magnitude };
  const visible = points.filter(finite);
  let sceneSpan = 0, coordinateScale = 1;
  for (const point of visible) {
    sceneSpan = Math.max(sceneSpan, Math.hypot(point.x - line.origin.x, point.y - line.origin.y, point.z - line.origin.z));
    coordinateScale = Math.max(coordinateScale, Math.abs(point.x), Math.abs(point.y), Math.abs(point.z));
  }
  const tolerance = Math.max(1e-10, sceneSpan * 1e-8, coordinateScale * Number.EPSILON * 128);
  const length = Number.isFinite(line.length) && line.length! > 0 ? line.length! : 6;
  let start = -length / 2, end = length / 2;
  for (const point of visible) {
    const dx = point.x - line.origin.x, dy = point.y - line.origin.y, dz = point.z - line.origin.z;
    const along = dx * direction.x + dy * direction.y + dz * direction.z;
    const distance = Math.hypot(dx - along * direction.x, dy - along * direction.y, dz - along * direction.z);
    if (distance > tolerance) continue;
    start = Math.min(start, along); end = Math.max(end, along);
  }
  const padding = Math.max((end - start) * 0.06, 1e-6);
  const at = (distance: number): Point3 => ({ x: line.origin.x + distance * direction.x,
    y: line.origin.y + distance * direction.y, z: line.origin.z + distance * direction.z });
  return { a: at(start - padding), b: at(end + padding), color: line.color, opacity: line.opacity, radiusScale: line.radiusScale };
}

/** Presentation only: retain analytic lines in the solved graph and authored script. */
export function constructionDiagramScene(scene: GeometryScene): GeometryScene {
  const segments = (scene.lines ?? []).flatMap(line => {
    const segment = constructionLineDisplaySegment(line, scene.points ?? []);
    return segment ? [segment] : [];
  });
  return { ...scene, lines: [], segments: [...(scene.segments ?? []), ...segments] };
}
