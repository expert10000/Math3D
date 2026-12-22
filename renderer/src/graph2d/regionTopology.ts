import type { Region } from "./regionStudy";

// Exterior = empty cells reachable from any window edge by a face walk.
// Corner contacts are reported as ambiguous instead of assigning a genus.
export function labelCells({ mask, grid, measures, world }: Region) {
  const labels = new Int32Array(mask.length);
  const origin = world([0, 0]),
    next = world([1, 1]),
    dA = (next[0] - origin[0]) * (next[1] - origin[1]);
  const parts: { id: number; area: number; centroid: number[]; clipped: boolean }[] = [];
  let holes = 0,
    components = 0,
    empty = 0;
  for (let k = 0; k < mask.length; k++) {
    if (labels[k]) continue;
    const id = mask[k] ? ++components : --empty;
    const queue = [k];
    labels[k] = id;
    let clipped = false,
      sx = 0,
      sy = 0;
    function visit(n: number) {
      if (!labels[n] && mask[n] === mask[k]) {
        queue.push(n);
        labels[n] = id;
      }
    }
    for (const at of queue) {
      const x = at % grid,
        y = Math.floor(at / grid);
      sx += x + 0.5;
      sy += y + 0.5;
      if (x * y === 0 || x === grid - 1 || y === grid - 1) clipped = true;
      if (x > 0) visit(at - 1);
      if (x < grid - 1) visit(at + 1);
      if (y > 0) visit(at - grid);
      if (y < grid - 1) visit(at + grid);
    }
    if (id < 0 && !clipped) holes++;
    if (id > 0)
      parts.push({
        id,
        area: queue.length * dA,
        centroid: world([sx / queue.length, sy / queue.length]),
        clipped,
      });
  }
  return {
    labels,
    parts,
    components,
    holes: measures.pinch ? null : holes,
    chi: measures.pinch ? null : components - holes,
  };
}

// For each directed boundary edge, the incident occupied cell is on the left.
export function componentEdges({ edges, grid }: Region, labels: Int32Array) {
  return edges.map(({ a: [x, y], b: [u, v] }) => {
    const i = Math.floor((x + u - v + y) / 2),
      j = Math.floor((y + v + u - x) / 2);
    return labels[j * grid + i];
  });
}
export function traceLoops(r: Region, cells = labelCells(r)) {
  if (r.measures.pinch) return [];
  const owners = componentEdges(r, cells.labels);
  const key = ([x, y]: number[]) => x + (r.grid + 1) * y;
  const next = new Map(r.edges.map((e, i) => [key(e.a), i]));
  const seen = new Set<number>();
  const loops = [];
  for (let start = 0; start < r.edges.length; start++) {
    if (seen.has(start)) continue;
    let i = start,
      twiceArea = 0,
      length = 0,
      clipped = false;
    const path: number[] = [];
    do {
      if (seen.has(i) || !r.edges[i]) throw Error("Invalid directed boundary");
      seen.add(i);
      path.push(i);
      const edge = r.edges[i],
        a = r.world(edge.a),
        b = r.world(edge.b);
      twiceArea += a[0] * b[1] - a[1] * b[0];
      length += Math.hypot(a[0] - b[0], a[1] - b[1]);
      clipped ||= edge.clipped;
      i = next.get(key(edge.b))!;
    } while (i !== start);
    loops.push({ path, component: owners[start], length, signedArea: twiceArea / 2, clipped });
  }
  return loops;
}
