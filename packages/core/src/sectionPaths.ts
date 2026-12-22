import type { SectionPoint } from "./sectionAnalysis";
/** Shared edge crossings are deterministic. Split at multiple incidences, never join by proximity. */
export function orderedSections(
  segments: [SectionPoint, SectionPoint][],
  bounds: number[],
  refine: (a: SectionPoint, b: SectionPoint) => SectionPoint | undefined,
  errors: (p: SectionPoint) => [number, number],
) {
  const adj = new Map<string, number[]>(),
    used = new Set<number>();
  const id = (p: SectionPoint) => p.join(",");
  segments.forEach((pair, i) =>
    pair.forEach((p) => {
      const k = id(p);
      if (!adj.has(k)) adj.set(k, []);
      adj.get(k)!.push(i);
    }),
  );
  const degree = (p: SectionPoint) => adj.get(id(p))!.length;
  const boundary = ([x, y]: SectionPoint) =>
    x === bounds[0] || x === bounds[1] || Math.abs(y) === bounds[2];
  function walk(start: SectionPoint, edge: number) {
    const points = [start];
    let p = start;
    while (!used.has(edge)) {
      used.add(edge);
      const [a, b] = segments[edge],
        next = id(a) === id(p) ? b : a;
      const mid = refine(p, next);
      if (mid) points.push(mid);
      points.push(next);
      p = next;
      if (degree(p) !== 2) break;
      const [u, v] = adj.get(id(p))!;
      edge = used.has(u) ? v : u;
    }
    const residuals = points.map(errors);
    const closed = id(start) === id(p) && degree(p) === 2;
    return {
      points,
      residuals,
      closed,
      clipped: boundary(start) || boundary(p),
      ambiguous: degree(start) > 2 || degree(p) > 2,
      maxResidual: Math.max(...residuals.flat()),
      length: points
        .slice(1)
        .reduce(
          (s, q, i) => s + Math.hypot(...q.map((v, k) => v - points[i][k])),
          0,
        ),
    };
  }
  const paths: ReturnType<typeof walk>[] = [];
  segments.forEach(([a, b], i) => {
    if (!used.has(i) && (degree(a) !== 2 || degree(b) !== 2))
      paths.push(walk(degree(a) !== 2 ? a : b, i));
  });
  segments.forEach(([a], i) => {
    if (!used.has(i)) paths.push(walk(a, i));
  });
  return paths;
}
