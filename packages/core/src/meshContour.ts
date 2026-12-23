import { meshInput } from "./closedMesh";
import { meshHarmonic } from "./meshHarmonic";
import type { SliceMesh } from "./planeSlice";

export const contourMethod = "harmonic-isoline/1" as const;

// Keep original vertex and face IDs. No interpolation across unpinned components.
export function harmonicFaces(input: SliceMesh, pins: number[], signal?: AbortSignal) {
  signal?.throwIfAborted();
  const mesh = meshInput(input),
    field = meshHarmonic(mesh, pins, signal);
  const { ids, potential, source, target, meshChecksum, relative } = field;
  const values = new Map(ids.map((id, i) => [id, potential[i]]));
  const faces: { id: number; vertices: number[]; v: number[] }[] = [];
  for (let j = 0; j < mesh.indices.length; j += 3) {
    const vertices = mesh.indices.slice(j, j + 3);
    if (values.get(vertices[0]) === null) continue;
    faces.push({ id: j / 3, vertices, v: vertices.map((i) => values.get(i)!) });
  }
  return {
    mesh,
    faces,
    metadata: {
      meshChecksum,
      source,
      target,
      ids,
      potential,
      relative,
      fieldMethod: field.method,
      excludedFaces: mesh.indices.length / 3 - faces.length,
    },
  };
}

export function meshContour(input: SliceMesh, settings: number[], signal?: AbortSignal) {
  if (!Array.isArray(settings) || settings.length !== 3 || !Number.isFinite(settings[2]))
    throw Error("Choose two pins and a finite contour level");
  const level = settings[2];
  const { mesh, faces, metadata } = harmonicFaces(input, settings.slice(0, 2), signal);
  // A node is a mesh vertex or an interpolation on an undirected mesh edge.
  // Index by topology so spatially coincident sheets stay separate.
  const nodes: { a: number; b: number; t: number }[] = [],
    keys = new Map<string, number>();
  const segments: { from: number; to: number; faces: number[]; length: number }[] = [],
    seen = new Map<string, number>();
  const plateau: number[] = [];
  function node(a: number, b: number, t: number) {
    const key = a + "/" + b;
    const existing = keys.get(key);
    if (existing !== undefined) return existing;
    keys.set(key, nodes.length);
    return nodes.push({ a, b, t }) - 1;
  }
  function coordinate(i: number, k: number) {
    const { a, b, t } = nodes[i],
      p = mesh.positions;
    return p[3 * a + k] + t * (p[3 * b + k] - p[3 * a + k]);
  }
  for (const { id, vertices, v } of faces) {
    if (id % 256 === 0) signal?.throwIfAborted();
    if (v.every((x) => x === level)) {
      plateau.push(id);
      continue;
    }
    const hits: number[] = [];
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3;
      if (v[i] === level) hits.push(node(vertices[i], vertices[i], 0));
      if ((v[i] < level && v[j] > level) || (v[j] < level && v[i] > level)) {
        const [l, h] = vertices[i] < vertices[j] ? [i, j] : [j, i];
        hits.push(node(vertices[l], vertices[h], (level - v[l]) / (v[h] - v[l])));
      }
    }
    if (hits.length !== 2) continue;
    const [from, to] = hits.sort((a, b) => a - b),
      key = from + "/" + to;
    const duplicate = seen.get(key);
    if (duplicate !== undefined) {
      segments[duplicate].faces.push(id);
      continue;
    }
    const length = Math.hypot(...[0, 1, 2].map((k) => coordinate(to, k) - coordinate(from, k)));
    if (!(length > 0)) throw Error("Contour segment below coordinate resolution");
    seen.set(key, segments.length);
    segments.push({ from, to, length, faces: [id] });
  }
  const graph = nodes.map(() => [] as number[]);
  for (const { from, to } of segments) {
    graph[from].push(to);
    graph[to].push(from);
  }
  const visited = new Set<number>();
  const components: { type: "loop" | "open" | "branch" | "point"; nodes: number[] }[] = [];
  for (let i = 0; i < nodes.length; i++) {
    if (visited.has(i)) continue;
    const group = [i];
    visited.add(i);
    for (const a of group)
      for (const b of graph[a])
        if (!visited.has(b)) {
          visited.add(b);
          group.push(b);
        }
    const degrees = group.map((k) => graph[k].length);
    components.push({
      type:
        group.length === 1
          ? "point"
          : degrees.some((d) => d > 2)
            ? "branch"
            : degrees.every((d) => d === 2)
              ? "loop"
              : "open",
      nodes: group,
    });
  }
  return {
    method: contourMethod,
    ...metadata,
    level,
    nodes,
    segments,
    plateau,
    components,
    length: plateau.length ? null : segments.reduce((s, e) => s + e.length, 0),
  };
}
