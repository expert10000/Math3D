import type { CameraSyncState, CameraFitCommand } from "../components/SurfaceViewer";
import type { Point3 } from "./types";
import { diagramDragCamera, diagramPointPixel } from "./diagramVertexDrag";
export const constructionOutsideView = (points: readonly Point3[], view: CameraSyncState, width: number, height: number) => {
  const camera = diagramDragCamera(view, width, height), margin = 24;
  return points.some(point => { const p = diagramPointPixel(point, camera, width, height);
    return !p.visible || p.x < margin || p.y < margin || p.x > width - margin || p.y > height - margin; });
};
export function fitConstructionPoints(points: readonly Point3[], token: number, avoidOverlays: boolean): CameraFitCommand | null {
  const valid = points.filter(point => [point.x, point.y, point.z].every(Number.isFinite)); if (!valid.length) return null;
  const min = { x: Math.min(...valid.map(p => p.x)), y: Math.min(...valid.map(p => p.y)), z: Math.min(...valid.map(p => p.z)) };
  const max = { x: Math.max(...valid.map(p => p.x)), y: Math.max(...valid.map(p => p.y)), z: Math.max(...valid.map(p => p.z)) };
  return { token, bounds: { min, max }, center: { x: (min.x + max.x) / 2, y: (min.y + max.y) / 2, z: (min.z + max.z) / 2 },
    radius: Math.max(.01, Math.hypot(max.x - min.x, max.y - min.y, max.z - min.z) / 2), avoidOverlays };
}
