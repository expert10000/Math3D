import type { ConstructionGraphResult } from "./problemGraph";
import { constructionLineDisplaySegment } from "./constructionDiagramScene";
import { buildCircleSegments } from "./construct";
export function constructionSelection(graph: ConstructionGraphResult | null, ids: readonly string[]) {
  if (!graph) return { points: [], lines: [] };
  const points = ids.flatMap(id => graph.points[id] ? [{ ...graph.points[id], id }] : []);
  const lines = ids.flatMap(id => {
    const line = graph.lines[id], circle = graph.circles[id], path = graph.paths?.[id];
    if (line) { const segment = constructionLineDisplaySegment(line, Object.values(graph.points)); return segment ? [[segment.a, segment.b]] : []; }
    if (path) return path.flatMap((b, index) => {
      const a = path[index - 1];
      return a && b ? [[a, b]] : [];
    });
    return circle ? buildCircleSegments(circle.center, circle.normal, circle.radius).map(segment => [segment.a, segment.b]) : [];
  });
  return { points, lines };
}
