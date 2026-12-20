/** A surface vertex link is one cycle (interior) or one path (boundary). */
export function isManifoldVertexLink(oppositeEdges: Iterable<readonly [number, number]>): boolean {
  const link = new Map<number, Set<number>>();
  for (const [u, v] of oppositeEdges) {
    if (!link.has(u)) link.set(u, new Set());
    if (!link.has(v)) link.set(v, new Set());
    link.get(u)!.add(v);
    link.get(v)!.add(u);
  }
  if (!link.size) return false;
  const unseen = new Set(link.keys());
  const stack = [unseen.values().next().value!];
  while (stack.length) {
    const vertex = stack.pop()!;
    if (!unseen.delete(vertex)) continue;
    for (const neighbor of link.get(vertex)!) if (unseen.has(neighbor)) stack.push(neighbor);
  }
  const degrees = [...link.values()].map(neighbors => neighbors.size);
  const ends = degrees.filter(degree => degree === 1).length;
  return unseen.size === 0 && degrees.every(degree => degree === 1 || degree === 2) && (ends === 0 || ends === 2);
}
