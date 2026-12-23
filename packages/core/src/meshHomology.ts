import { meshInput } from "./closedMesh";
import { closedMeshBytes } from "./closedMeshReference";
import { sha256Checksum } from "./documentIdentity";
import type { SliceMesh } from "./planeSlice";
import { isManifoldVertexLink } from "./vertexLink";

type Edge = { id: number; a: number; b: number; uses: { face: number; direction: number }[] };
const key = (a: number, b: number) => Math.min(a, b) + "/" + Math.max(a, b);
export const homologyMethod = "indexed-homology-z2/1" as const;

// The graph cycle space has one coordinate per non-tree edge. Reducing
// triangle boundaries in these coordinates computes H1 without a dense
// edge-by-face matrix. Free columns give actual fundamental cycles.
export function meshHomology(input: SliceMesh, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const mesh = meshInput(input),
    f = mesh.indices;
  if (f.length > 3 * 4096) throw Error("Use at most 4096 indexed triangles");
  const n = mesh.positions.length / 3,
    edges: Edge[] = [],
    map = new Map<string, Edge>();
  const links = Array.from({ length: n }, () => [] as [number, number][]);
  const graph = Array.from({ length: n }, () => [] as number[]);
  const faces: number[][] = [],
    seen = new Set<string>();
  for (let k = 0; k < f.length; k += 3) {
    const tri = f.slice(k, k + 3),
      id = [...tri].sort((a, b) => a - b).join("/");
    if (new Set(tri).size !== 3 || seen.has(id))
      throw Error("Repeated index or duplicate triangle at face " + k / 3);
    seen.add(id);
    faces.push(
      tri.map((a, j) => {
        const b = tri[(j + 1) % 3],
          e = key(a, b);
        links[a].push([b, tri[(j + 2) % 3]]);
        let edge = map.get(e);
        if (!edge) {
          edge = { id: edges.length, a: Math.min(a, b), b: Math.max(a, b), uses: [] };
          edges.push(edge);
          map.set(e, edge);
          graph[a].push(b);
          graph[b].push(a);
        }
        edge.uses.push({ face: k / 3, direction: a < b ? 1 : -1 });
        return edge.id;
      }),
    );
  }
  const parent = Array<number>(n).fill(-1),
    component = Array<number>(n).fill(-1);
  const tree = new Set<number>(),
    groups: number[][] = [];
  for (let i = 0; i < n; i++) {
    if (!graph[i].length || component[i] >= 0) continue;
    const queue = [i],
      id = groups.length;
    groups.push(queue);
    component[i] = id;
    for (const v of queue)
      for (const w of graph[v])
        if (component[w] < 0) {
          component[w] = id;
          parent[w] = v;
          queue.push(w);
          tree.add(map.get(key(v, w))!.id);
        }
  }
  const neighbours = faces.map(() => [] as [number, number][]);
  const rim = graph.map(() => [] as number[]);
  const byGroup = groups.map(() => [] as number[]),
    groupEdges = groups.map(() => [] as Edge[]);
  faces.forEach((_, i) => byGroup[component[f[3 * i]]].push(i));
  for (const e of edges) {
    groupEdges[component[e.a]].push(e);
    const [a, b] = e.uses;
    if (!b) {
      rim[e.a].push(e.b);
      rim[e.b].push(e.a);
    } else if (e.uses.length === 2) {
      const flip = -a.direction * b.direction;
      neighbours[a.face].push([b.face, flip]);
      neighbours[b.face].push([a.face, flip]);
    }
  }
  const signs = faces.map(() => 0),
    visited = new Set<number>();
  const badVertices: number[] = [],
    badEdges: number[][] = [];
  const loops: number[][] = [],
    cycles: number[][] = [];
  let reductions = 0;
  const components = groups.map((vertices, id) => {
    signal?.throwIfAborted();
    const es = groupEdges[id],
      fs = byGroup[id];
    const bad = vertices.filter((v) => !isManifoldVertexLink(links[v]));
    const branch = es.filter((e) => e.uses.length > 2);
    badVertices.push(...bad);
    badEdges.push(...branch.map((e) => [e.a, e.b]));
    const manifold = !bad.length && !branch.length;
    let orientable = true;
    const boundaryStart = loops.length;
    if (manifold) {
      const q = [fs[0]];
      signs[q[0]] = 1;
      for (const i of q)
        for (const [j, flip] of neighbours[i]) {
          if (!signs[j]) {
            signs[j] = signs[i] * flip;
            q.push(j);
          } else if (signs[j] !== signs[i] * flip) orientable = false;
        }
      for (const v of vertices)
        if (rim[v].length && !visited.has(v)) {
          const loop = [v];
          let prev = -1,
            current = v;
          do {
            visited.add(current);
            const next = rim[current].find((x) => x !== prev)!;
            prev = current;
            current = next;
            loop.push(current);
          } while (current !== v);
          loops.push(loop);
        }
    }
    const chords = es.filter((e) => !tree.has(e.id));
    const col = new Map(chords.map((e, i) => [e.id, 1n << BigInt(i)]));
    const pivots = new Map<bigint, bigint>();
    for (const face of fs) {
      let row = 0n;
      for (const edge of faces[face]) row ^= col.get(edge) ?? 0n;
      while (row) {
        if (++reductions % 256 === 0) signal?.throwIfAborted();
        if (reductions > 2000000) throw Error("Homology reduction budget exhausted");
        const pivot = row & -row,
          prior = pivots.get(pivot);
        if (!prior) {
          pivots.set(pivot, row);
          break;
        }
        row ^= prior;
      }
    }
    const b1 = chords.length - pivots.size,
      b2 = fs.length - pivots.size;
    const chi = vertices.length - es.length + fs.length;
    if (chi !== 1 - b1 + b2) throw Error("Euler cross-check failed");
    function path(i: number) {
      const p: number[] = [];
      for (; i >= 0; i = parent[i]) p.push(i);
      return p;
    }
    for (const e of chords) {
      if (cycles.length >= 64) break;
      if (pivots.has(col.get(e.id)!)) continue;
      const a = path(e.a),
        b = path(e.b);
      while (a.length > 1 && b.length > 1 && a.at(-2) === b.at(-2)) {
        a.pop();
        b.pop();
      }
      b.pop();
      cycles.push([...a, ...b.reverse(), e.a]);
    }
    const boundaries = loops.length - boundaryStart;
    return {
      id,
      firstVertex: vertices[0],
      vertices: vertices.length,
      edges: es.length,
      faces: fs.length,
      chi,
      betti: [1, b1, b2],
      manifold,
      orientable: manifold ? orientable : null,
      coherent: manifold && orientable && fs.every((i) => signs[i] === 1),
      boundaries: manifold ? boundaries : null,
      genus: manifold && orientable ? (2 - boundaries - chi) / 2 : null,
    };
  });
  const betti = [0, 1, 2].map((k) => components.reduce((s, c) => s + c.betti[k], 0));
  return {
    method: homologyMethod,
    meshChecksum: sha256Checksum(closedMeshBytes(mesh)),
    components,
    betti,
    chi: betti[0] - betti[1] + betti[2],
    unusedVertices: component.filter((x) => x < 0).length,
    component,
    badVertices,
    badEdges,
    loops,
    cycles,
    cyclesCapped: cycles.length < betti[1],
    reductions,
  };
}
export type MeshHomologyReport = ReturnType<typeof meshHomology>;
