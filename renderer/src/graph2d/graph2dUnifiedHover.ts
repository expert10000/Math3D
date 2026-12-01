import type { Graph2DDocument, Graph2DSampledSeries } from "@math3d/core";

export type Graph2DHoverValue = Readonly<{ objectId: string; label: string; color: string; y: number; complete: boolean }>;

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
