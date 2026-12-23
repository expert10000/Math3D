import { surfaceOperators } from "./discreteSurface";
import type { SliceMesh } from "./planeSlice";

export const pathMethod = "mesh-edge-dijkstra/1" as const;
export type Surface = ReturnType<typeof surfaceOperators>;

export function vertexPair({ ids }: Surface, settings: number[]) {
  if (
    !Array.isArray(settings) ||
    settings.length !== 2 ||
    !settings.every((id) => Number.isSafeInteger(id) && ids.includes(id))
  )
    throw Error("Choose two vertex IDs used by the triangles");
  return { source: settings[0], target: settings[1] };
}

type Entry = { id: number; distance: number };
const before = (a: Entry, b: Entry) => a.distance < b.distance || (a.distance === b.distance && a.id < b.id);

// Ties are settled by original vertex ID, independent of triangle order.
class Frontier {
  private entries: Entry[] = [];
  push(item: Entry) {
    const a = this.entries;
    let i = a.length;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!before(item, a[parent])) break;
      a[i] = a[parent];
      i = parent;
    }
    a[i] = item;
  }
  pop() {
    const a = this.entries,
      first = a[0],
      tail = a.pop();
    if (!tail || !a.length) return first;
    let i = 0;
    while (2 * i + 1 < a.length) {
      let child = 2 * i + 1;
      if (child + 1 < a.length && before(a[child + 1], a[child])) child++;
      if (!before(a[child], tail)) break;
      a[i] = a[child];
      i = child;
    }
    a[i] = tail;
    return first;
  }
}
export function edgeDistances(surface: Surface, settings: number[], signal?: AbortSignal) {
  signal?.throwIfAborted();
  const { source, target } = vertexPair(surface, settings);
  const { topology, ids, edges, delta } = surface;
  const neighbors = topology.component.map(() => [] as { id: number; length: number }[]);
  for (const { a, b } of edges) {
    const length = Math.hypot(...delta(a, b));
    neighbors[a].push({ id: b, length });
    neighbors[b].push({ id: a, length });
  }
  const distances = neighbors.map(() => Infinity),
    parent = neighbors.map(() => -1);
  const queue = new Frontier();
  distances[source] = 0;
  queue.push({ id: source, distance: 0 });
  for (let next = queue.pop(); next; next = queue.pop()) {
    signal?.throwIfAborted();
    const { id, distance } = next;
    if (distances[id] !== distance) continue;
    for (const edge of neighbors[id]) {
      const candidate = distance + edge.length;
      if (candidate >= distances[edge.id]) continue;
      distances[edge.id] = candidate;
      parent[edge.id] = id;
      queue.push({ id: edge.id, distance: candidate });
    }
  }
  const path: number[] = [];
  const length = Number.isFinite(distances[target]) ? distances[target] : null;
  if (length !== null) {
    for (let i = target; i !== -1; i = parent[i]) path.push(i);
    path.reverse();
  }
  const chord = ids.map((i) => Math.hypot(...delta(source, i)));
  return {
    method: pathMethod,
    meshChecksum: topology.meshChecksum,
    source,
    target,
    ids,
    path,
    length,
    chord,
    targetChord: chord[ids.indexOf(target)],
    distance: ids.map((i) => (Number.isFinite(distances[i]) ? distances[i] : null)),
    cumulative: path.map((i) => distances[i]),
    unreachable: ids.filter((i) => !Number.isFinite(distances[i])).length,
  };
}

export function meshPath(input: SliceMesh, settings: number[], signal?: AbortSignal) {
  return edgeDistances(surfaceOperators(input, signal), settings, signal);
}
