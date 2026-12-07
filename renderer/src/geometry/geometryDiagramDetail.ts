import type { DiagramBounds } from "../components/diagramCamera";
import type { GeometryScene, Point3 } from "./types";
import { geometrySceneExtentPoints } from "./render";

export type GeometryDiagramDetail = { bounds: DiagramBounds; pointIds: string[] };
const finite = (point: Point3) => [point.x, point.y, point.z].every(Number.isFinite);

/** Keep the local triangle and goal readable when distant auxiliaries dominate the overview. */
export function geometryDiagramDetail(scene: GeometryScene, force = false): GeometryDiagramDetail | null {
  const points = (scene.points ?? []).filter(finite);
  const ids = ["A", "B", "C", "O", "M", "X"];
  if (!(force ? ["A", "B", "C"] : ["A", "B", "C", "X"]).every(id => points.some(point => point.id === id))) return null;
  const focus = points.filter(point => ids.includes(point.id ?? ""));
  const center = points.find(point => point.id === "O"), vertex = points.find(point => point.id === "A");
  if (center && vertex) {
    const radius = Math.hypot(vertex.x - center.x, vertex.y - center.y, vertex.z - center.z);
    focus.push({ x: center.x - radius, y: center.y - radius, z: center.z }, { x: center.x + radius, y: center.y + radius, z: center.z });
  }
  const boundsOf = (source: Point3[]): DiagramBounds => ({
    min: { x: Math.min(...source.map(p => p.x)), y: Math.min(...source.map(p => p.y)), z: Math.min(...source.map(p => p.z)) },
    max: { x: Math.max(...source.map(p => p.x)), y: Math.max(...source.map(p => p.y)), z: Math.max(...source.map(p => p.z)) },
  });
  const bounds = boundsOf(focus), overall = boundsOf(geometrySceneExtentPoints(scene).filter(finite));
  const span = (box: DiagramBounds) => Math.hypot(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z);
  if (!force && !(span(overall) > Math.max(1e-8, span(bounds)) * 2.5)) return null;
  return { bounds, pointIds: points.filter(point => ids.includes(point.id ?? "")).map(point => point.id!) };
}
