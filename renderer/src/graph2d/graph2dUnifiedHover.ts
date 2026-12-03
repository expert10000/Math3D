import { graph2DWorldToScreen, type Graph2DDocument, type Graph2DSampledSeries,
  type Graph2DViewport, type Graph2DScreenSize, type Graph2DScreenPoint, type Graph2DObjectKind,
  type Graph2DPhasePortraitArtifact } from "@math3d/core";

export type Graph2DHoverValue = Readonly<{ objectId: string; label: string; color: string; y: number; complete: boolean }>;
type ProjectedPoint = Readonly<{ x: number; y: number; screenX: number; screenY: number;
  parameter?: number; rowId?: string }>;
type IndexedEdge = Readonly<{ objectId: string; kind: Graph2DObjectKind; label: string; color: string;
  complete: boolean; segmentIndex: number; edgeIndex: number; parameterSpan: number;
  a: ProjectedPoint; b: ProjectedPoint }>;
export type Graph2DSpatialHoverIndex = Readonly<{ edges: readonly IndexedEdge[];
  cells: ReadonlyMap<string, readonly number[]>; longEdges: readonly number[]; cellSize: number }>;
export type Graph2DSpatialHoverValue = Readonly<{ objectId: string; kind: Graph2DObjectKind; label: string;
  color: string; x: number; y: number; parameter?: number; rowId?: string; seedIndex?: number;
  screenX: number; screenY: number; distancePx: number; complete: boolean }>;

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

/** Index plotted geometry once per sampled view; gaps and unrelated phase field arrows stay separate. */
export function graph2DSpatialHoverIndex(document: Graph2DDocument, series: readonly Graph2DSampledSeries[],
  viewport: Graph2DViewport, size: Graph2DScreenSize): Graph2DSpatialHoverIndex {
  const cellSize = 32, edges: IndexedEdge[] = [], cells = new Map<string, number[]>(), longEdges: number[] = [];
  const sampled = new Map(series.map(item => [item.objectId, item]));
  const add = (edge: IndexedEdge) => {
    const minX = Math.max(0, Math.min(edge.a.screenX, edge.b.screenX) - 16),
      maxX = Math.min(size.width, Math.max(edge.a.screenX, edge.b.screenX) + 16),
      minY = Math.max(0, Math.min(edge.a.screenY, edge.b.screenY) - 16),
      maxY = Math.min(size.height, Math.max(edge.a.screenY, edge.b.screenY) + 16);
    if (minX > maxX || minY > maxY) return;
    const firstX = Math.floor(minX / cellSize), lastX = Math.floor(maxX / cellSize),
      firstY = Math.floor(minY / cellSize), lastY = Math.floor(maxY / cellSize);
    const index = edges.push(edge) - 1;
    if ((lastX - firstX + 1) * (lastY - firstY + 1) > 64) { longEdges.push(index); return; }
    for (let x = firstX; x <= lastX; x += 1) for (let y = firstY; y <= lastY; y += 1) {
      const key = `${x}:${y}`, bucket = cells.get(key);
      if (bucket) bucket.push(index); else cells.set(key, [index]);
    }
  };
  document.source.objects.forEach((object, index) => {
    if (!document.display.objects[index]?.visible ||
      ["explicit-cartesian", "derivative-curve", "piecewise"].includes(object.kind)) return;
    const item = sampled.get(object.id);
    if (!item?.style.visible) return;
    for (const [segmentIndex, segment] of item.artifact.segments.entries()) {
      const orbit = object.kind === "phase-portrait" && "orbits" in item.artifact ?
        (item.artifact as Graph2DPhasePortraitArtifact).orbits.filter(candidate => candidate.acceptedSteps > 0)[segmentIndex] : null;
      const points = segment.points.map(point => {
        const screen = graph2DWorldToScreen(viewport, size, point);
        return { x: point.x, y: point.y, screenX: screen.x, screenY: screen.y,
          ...(["trajectory", "time-ode"].includes(object.kind) ? { parameter: point.x } : point.parameter === undefined ? {} : { parameter: point.parameter }),
          ...(point.rowId === undefined ? {} : { rowId: point.rowId }) };
      });
      if (!points.every(point => Number.isFinite(point.screenX) && Number.isFinite(point.screenY))) continue;
      const metadata = { objectId: object.id, kind: object.kind, label: object.label,
        color: item.style.color, complete: item.artifact.converged,
        parameterSpan: Math.abs((points.at(-1)?.parameter ?? 0) - (points[0]?.parameter ?? 0)) };
      const anchorIndex = orbit?.seedIndex ?? segmentIndex;
      if (points.length === 1) add({ ...metadata, segmentIndex: anchorIndex, edgeIndex: 0, a: points[0]!, b: points[0]! });
      for (let i = 1; i < points.length; i += 1) add({ ...metadata, segmentIndex: anchorIndex, edgeIndex: i - 1, a: points[i - 1]!, b: points[i]! });
    }
  });
  return { edges, cells, longEdges, cellSize };
}

/** Bounded local lookup; a loop can have several y values at one x, so use screen distance. */
export function graph2DNearbySpatialValues(index: Graph2DSpatialHoverIndex,
  screen: Graph2DScreenPoint, radiusPx = 14): Graph2DSpatialHoverValue[] {
  if (!Number.isFinite(screen.x) || !Number.isFinite(screen.y)) return [];
  const matches = new Map<string, (Graph2DSpatialHoverValue & { edgeIndex: number; parameterSpan: number })[]>(), radius2 = radiusPx * radiusPx;
  const candidates = new Set(index.longEdges);
  for (let x = Math.floor((screen.x - radiusPx) / index.cellSize); x <= Math.floor((screen.x + radiusPx) / index.cellSize); x += 1)
    for (let y = Math.floor((screen.y - radiusPx) / index.cellSize); y <= Math.floor((screen.y + radiusPx) / index.cellSize); y += 1)
      for (const edge of index.cells.get(`${x}:${y}`) ?? []) candidates.add(edge);
  for (const edgeIndex of candidates) {
    const edge = index.edges[edgeIndex]!, a = edge.a, b = edge.b;
    if (Math.max(a.screenX, b.screenX) < screen.x - radiusPx || Math.min(a.screenX, b.screenX) > screen.x + radiusPx ||
        Math.max(a.screenY, b.screenY) < screen.y - radiusPx || Math.min(a.screenY, b.screenY) > screen.y + radiusPx) continue;
    const dx = b.screenX - a.screenX, dy = b.screenY - a.screenY, length2 = dx * dx + dy * dy;
    const fraction = length2 ? Math.max(0, Math.min(1,
      ((screen.x - a.screenX) * dx + (screen.y - a.screenY) * dy) / length2)) : 0;
    const screenX = a.screenX + fraction * dx, screenY = a.screenY + fraction * dy;
    const chosen = edge.kind === "point-series" ? (fraction < .5 ? a : b) : null;
    const distance2 = ((chosen?.screenX ?? screenX) - screen.x) ** 2 +
      ((chosen?.screenY ?? screenY) - screen.y) ** 2;
    if (distance2 > radius2) continue;
    const value = { objectId: edge.objectId, kind: edge.kind, label: edge.label, color: edge.color,
      x: chosen?.x ?? a.x + fraction * (b.x - a.x), y: chosen?.y ?? a.y + fraction * (b.y - a.y),
      ...(a.parameter === undefined || b.parameter === undefined ? {} :
        { parameter: a.parameter + fraction * (b.parameter - a.parameter) }),
      ...(chosen?.rowId ? { rowId: chosen.rowId } : {}),
      ...(edge.kind === "phase-portrait" ? { seedIndex: edge.segmentIndex } : {}),
      screenX: chosen?.screenX ?? screenX, screenY: chosen?.screenY ?? screenY,
      distancePx: Math.sqrt(distance2), complete: edge.complete, edgeIndex: edge.edgeIndex,
      parameterSpan: edge.parameterSpan };
    const group = matches.get(edge.objectId) ?? [];
    const duplicate = group.findIndex(other => other.seedIndex === value.seedIndex &&
      (other.rowId && other.rowId === value.rowId ||
        other.parameter !== undefined && value.parameter !== undefined &&
        Math.abs(other.parameter - value.parameter) <= Math.max(1e-8, value.parameterSpan * .01) ||
        other.parameter === undefined && value.parameter === undefined &&
        Math.abs(other.edgeIndex - value.edgeIndex) <= 3) &&
      Math.hypot(other.screenX - value.screenX, other.screenY - value.screenY) < 5);
    if (duplicate >= 0) { if (value.distancePx < group[duplicate]!.distancePx) group[duplicate] = value; }
    else if (group.length < 6) group.push(value);
    else { const farthest = group.reduce((best, item, i) => item.distancePx > group[best]!.distancePx ? i : best, 0);
      if (value.distancePx < group[farthest]!.distancePx) group[farthest] = value; }
    matches.set(edge.objectId, group);
  }
  return [...matches.values()].flat().sort((a, b) => a.distancePx - b.distancePx).slice(0, 12)
    .map(({ edgeIndex: _edgeIndex, parameterSpan: _parameterSpan, ...value }) => value);
}
