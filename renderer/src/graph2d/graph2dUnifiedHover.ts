import { graph2DWorldToScreen, type Graph2DDocument, type Graph2DSampledSeries,
  type Graph2DViewport, type Graph2DScreenSize, type Graph2DScreenPoint } from "@math3d/core";

export type Graph2DHoverValue = Readonly<{ objectId: string; label: string; color: string; y: number; complete: boolean }>;
type PhasePoint = Readonly<{ x: number; y: number; screenX: number; screenY: number }>;
export type Graph2DPhaseHoverPath = Readonly<{ objectId: string; label: string; color: string;
  complete: boolean; points: readonly PhasePoint[] }>;
export type Graph2DPhaseHoverValue = Readonly<{ objectId: string; label: string; color: string;
  x: number; y: number; screenX: number; screenY: number; distancePx: number; complete: boolean }>;

/** Read only checked, x-valued sample segments. Gaps and open endpoints never become interpolated values. */
export function graph2DUnifiedHoverValues(document: Graph2DDocument,
  series: readonly Graph2DSampledSeries[], x: number): Graph2DHoverValue[] {
  if (!Number.isFinite(x)) return [];
  const sampled = new Map(series.map(item => [item.objectId, item]));
  return document.source.objects.flatMap((object, index) => {
    if (!document.display.objects[index]?.visible || !["explicit-cartesian", "derivative-curve", "piecewise"].includes(object.kind)) return [];
    const item = sampled.get(object.id);
    if (!item) return [];
    for (const segment of item.artifact.segments) {
      const points = segment.points, first = points[0], last = points.at(-1);
      if (!first || !last || points.length < 2 || x < first.x || x > last.x ||
          x === first.x && segment.openStart || x === last.x && segment.openEnd) continue;
      let low = 0, high = points.length - 1;
      while (high - low > 1) {
        const mid = (low + high) >>> 1;
        if (points[mid]!.x <= x) low = mid; else high = mid;
      }
      const a = points[low]!, b = points[high]!;
      if (!(a.x <= x && x <= b.x) || b.x <= a.x) continue;
      const y = a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x);
      if (Number.isFinite(y)) return [{ objectId: object.id, label: object.label, color: item.style.color,
        y, complete: item.artifact.converged }];
    }
    return [];
  });
}

/** Project actual orbit paths once per sample/view generation; direction-field arrows are not trajectories. */
export function graph2DPhaseHoverPaths(document: Graph2DDocument, series: readonly Graph2DSampledSeries[],
  viewport: Graph2DViewport, size: Graph2DScreenSize): Graph2DPhaseHoverPath[] {
  const sampled = new Map(series.map(item => [item.objectId, item]));
  return document.source.objects.flatMap((object, index) => {
    if (object.kind !== "phase-portrait" || !document.display.objects[index]?.visible) return [];
    const item = sampled.get(object.id);
    if (!item?.style.visible || !("kind" in item.artifact) || item.artifact.kind !== "phase-portrait") return [];
    return item.artifact.segments.flatMap(segment => {
      if (segment.points.length < 2) return [];
      const points = segment.points.map(point => {
        const screen = graph2DWorldToScreen(viewport, size, point);
        return { x: point.x, y: point.y, screenX: screen.x, screenY: screen.y };
      });
      return points.every(point => Number.isFinite(point.screenX) && Number.isFinite(point.screenY)) ?
        [{ objectId: object.id, label: object.label, color: item.style.color,
          complete: item.artifact.converged, points }] : [];
    });
  });
}

/** Nearest point on each visible sampled orbit, only when the pointer is close to its drawn path. */
export function graph2DNearbyPhaseOrbits(paths: readonly Graph2DPhaseHoverPath[],
  screen: Graph2DScreenPoint, radiusPx = 14): Graph2DPhaseHoverValue[] {
  if (!Number.isFinite(screen.x) || !Number.isFinite(screen.y)) return [];
  const matches = new Map<string, Graph2DPhaseHoverValue>(), radius2 = radiusPx * radiusPx;
  for (const path of paths) for (let index = 1; index < path.points.length; index += 1) {
    const a = path.points[index - 1]!, b = path.points[index]!;
    if (Math.max(a.screenX, b.screenX) < screen.x - radiusPx || Math.min(a.screenX, b.screenX) > screen.x + radiusPx ||
        Math.max(a.screenY, b.screenY) < screen.y - radiusPx || Math.min(a.screenY, b.screenY) > screen.y + radiusPx) continue;
    const dx = b.screenX - a.screenX, dy = b.screenY - a.screenY, length2 = dx * dx + dy * dy;
    const fraction = length2 ? Math.max(0, Math.min(1,
      ((screen.x - a.screenX) * dx + (screen.y - a.screenY) * dy) / length2)) : 0;
    const screenX = a.screenX + fraction * dx, screenY = a.screenY + fraction * dy;
    const distance2 = (screenX - screen.x) ** 2 + (screenY - screen.y) ** 2;
    if (distance2 > radius2 || distance2 >= (matches.get(path.objectId)?.distancePx ?? Infinity) ** 2) continue;
    matches.set(path.objectId, { objectId: path.objectId, label: path.label, color: path.color,
      x: a.x + fraction * (b.x - a.x), y: a.y + fraction * (b.y - a.y),
      screenX, screenY, distancePx: Math.sqrt(distance2), complete: path.complete });
  }
  return [...matches.values()].sort((a, b) => a.distancePx - b.distancePx);
}
