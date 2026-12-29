import { Triangle, Vector3 } from "three";
import { joinCoincidentGeometryMeshVertices, vertexUVs } from "../geometry/meshPositionIdentity";
import { computeVertexNormals } from "../mesh/meshOps";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { metrics } from "./meshHandoff";

const key = (a: number, b: number) => (a < b ? a + ":" + b : b + ":" + a);
const edges = ([a, b, c]: number[]) => [key(a, b), key(b, c), key(c, a)];
export type PatchInspection = ReturnType<typeof inspectPatch>;

// Join exact display seams for incidence tests and edge splits. Source triangle order stays unchanged.
export function inspectPatch(input: SurfaceMeshData, joinSeams = true) {
  const joined = joinSeams ? joinCoincidentGeometryMeshVertices(input) : input;
  // Keep distinct chart vertices when an implicit weld would erase a UV seam.
  const mesh = !joined.uvs && vertexUVs(input) ? input : joined;
  const p = mesh.positions,
    ix = mesh.indices ?? Uint32Array.from({ length: p.length / 3 }, (_, i) => i);
  const faces = Array.from({ length: ix.length / 3 }, (_, i) => [ix[3 * i], ix[3 * i + 1], ix[3 * i + 2]]);
  // Geometry display seams carry separate UVs but share physical incidence.
  // An ordinary Mesh with conflicting charts keeps its supplied index topology.
  const physicalIndex = input.source.kind === "geometryObject" && mesh !== joined ? joined.indices : null;
  const physicalEdges: string[][] = [];
  const incidence = new Map<string, { faces: number[]; balance: number }>();
  let degenerate = 0,
    worst = 1;
  const vertex = (i: number) => new Vector3().fromArray(p, i * 3);
  for (const [i, t] of faces.entries()) {
    const [a, b, c] = t.map(vertex),
      sum = a.distanceToSquared(b) + b.distanceToSquared(c) + c.distanceToSquared(a);
    const quality = sum ? (2 * Math.sqrt(3) * b.sub(a).cross(c.sub(a)).length()) / sum : 0;
    if (quality === 0) degenerate++;
    worst = Math.min(quality, worst);
    const topology = physicalIndex ? Array.from(physicalIndex.subarray(3 * i, 3 * i + 3)) : t;
    const faceEdges = edges(topology);
    physicalEdges.push(faceEdges);
    faceEdges.forEach((k, j) => {
      const row = incidence.get(k) ?? { faces: [], balance: 0 };
      row.faces.push(i);
      row.balance += topology[j] < topology[(j + 1) % 3] ? 1 : -1;
      incidence.set(k, row);
    });
  }
  const neighbors = faces.map(() => new Set<number>());
  let boundary = 0,
    nonmanifold = 0,
    winding = 0;
  for (const { faces: group, balance } of incidence.values()) {
    if (group.length === 1) boundary++;
    else if (group.length > 2) nonmanifold++;
    else if (balance) winding++;
    for (const j of group.slice(1)) {
      neighbors[group[0]].add(j);
      neighbors[j].add(group[0]);
    }
  }
  const visited = new Set<number>();
  let components = 0;
  for (let i = 0; i < faces.length; i++) {
    if (visited.has(i)) continue;
    components++;
    const pending = [i];
    visited.add(i);
    while (pending.length)
      for (const j of neighbors[pending.pop()!])
        if (!visited.has(j)) {
          pending.push(j);
          visited.add(j);
        }
  }
  return { mesh, faces, physicalEdges, neighbors, components, boundary, nonmanifold, winding, worst, degenerate, joinSeams };
}

export function selection(data: PatchInspection, face: number, ring: boolean) {
  if (!Number.isInteger(face) || !data.faces[face]) throw Error("Select an existing triangle.");
  return [face, ...(ring ? [...data.neighbors[face]] : [])];
}

// Split selected triangles into four, and split every adjacent triangle on
// precisely the shared marked edges. No hanging nodes at the patch boundary.
export function refine(data: PatchInspection, face: number | "all", ring: boolean, splitAbove?: number) {
  if (data.degenerate || data.nonmanifold || data.winding)
    throw Error("Repair degenerate faces, winding or non-manifold edges before refining.");
  const patch = face === "all" ? data.faces.map((_, i) => i) : selection(data, face, ring);
  if (splitAbove !== undefined && (!Number.isFinite(splitAbove) || splitAbove <= 0))
    throw Error("Enter a positive edge length in scene units.");
  const inputUVs = vertexUVs(data.mesh);
  const uvs = inputUVs && Array.from(inputUVs);
  const sourceNormals = splitAbove === undefined ? null : data.mesh.normals;
  if (sourceNormals && (sourceNormals.length !== data.mesh.positions.length || !sourceNormals.every(Number.isFinite)))
    throw Error("The mesh needs one finite normal tuple per vertex.");
  const normals = sourceNormals && Array.from(sourceNormals);
  const points = Array.from(data.mesh.positions),
    mid = new Map<string, number>(),
    triangles: number[] = [],
    parents: number[] = [];
  const marked = new Set<string>();
  for (const i of patch) {
    data.physicalEdges[i].forEach((edge, corner) => {
      const a = 3 * data.faces[i][corner], b = 3 * data.faces[i][(corner + 1) % 3];
      if (splitAbove === undefined || Math.hypot(points[a] - points[b], points[a + 1] - points[b + 1], points[a + 2] - points[b + 2]) > splitAbove)
        marked.add(edge);
    });
  }
  if (!marked.size) throw Error("No edge in the selected patch exceeds the split length.");
  const narrowestAngleCosine = (a: number, b: number, c: number) => {
    const distance = (i: number, j: number) => Math.hypot(
      points[3 * i] - points[3 * j], points[3 * i + 1] - points[3 * j + 1], points[3 * i + 2] - points[3 * j + 2],
    );
    const lengths = [distance(a, b), distance(b, c), distance(c, a)].sort((left, right) => left - right);
    const [short, middle, long] = lengths.map(length => length / lengths[2]);
    return short > 0 ? (middle ** 2 + long ** 2 - short ** 2) / (2 * middle * long) : Infinity;
  };
  function midpoint(a: number, b: number) {
    const edge = key(a, b);
    const existing = mid.get(edge);
    if (existing !== undefined) return existing;
    const index = points.length / 3;
    for (let d = 0; d < 3; d++) {
      points.push(Math.fround((points[3 * a + d] + points[3 * b + d]) / 2));
      if (normals) normals.push((normals[3 * a + d] + normals[3 * b + d]) / 2);
    }
    if (uvs) uvs.push((uvs[2 * a] + uvs[2 * b]) / 2, (uvs[2 * a + 1] + uvs[2 * b + 1]) / 2);
    mid.set(edge, index);
    return index;
  }
  // Keep the existing midpoint order for saved previews and add chart copies as needed.
  for (const i of patch) {
    const t = data.faces[i];
    t.forEach((a, j) => { if (marked.has(data.physicalEdges[i][j])) midpoint(a, t[(j + 1) % 3]); });
  }
  data.faces.forEach((t, i) => {
    function add(a: number, b: number, c: number) {
      triangles.push(a, b, c);
      parents.push(i);
    }
    const m = data.physicalEdges[i].map((edge, j) => marked.has(edge) ? midpoint(t[j], t[(j + 1) % 3]) : undefined);
    const n = m.filter((x) => x !== undefined).length;
    if (n === 0) {
      add(t[0], t[1], t[2]);
      return;
    }
    if (n === 3) {
      const [a, b, c] = t,
        [u, v, w] = m as number[];
      add(a, u, w);
      add(u, b, v);
      add(w, v, c);
      add(u, v, w);
      return;
    }
    const j = n === 1 ? m.findIndex((x) => x !== undefined) : (m.findIndex((x) => x === undefined) + 1) % 3;
    const a = t[j],
      b = t[(j + 1) % 3],
      c = t[(j + 2) % 3],
      u = m[j]!;
    if (n === 1) {
      add(a, u, c);
      add(u, b, c);
      return;
    }
    const v = m[(j + 1) % 3]!;
    add(u, b, v);
    // Both diagonals preserve the parent surface, marked edges and chart. For
    // adaptive refinement favor the larger minimum angle on the rounded mesh.
    if (splitAbove !== undefined &&
      Math.max(narrowestAngleCosine(a, u, c), narrowestAngleCosine(u, v, c)) <
      Math.max(narrowestAngleCosine(a, u, v), narrowestAngleCosine(a, v, c))) {
      add(a, u, c);
      add(u, v, c);
    } else {
      add(a, u, v);
      add(a, v, c);
    }
  });
  const output = {
    positions: Float32Array.from(points),
    indices: Uint32Array.from(triangles),
    uvs: uvs && Float32Array.from(uvs),
    source: data.mesh.source,
    label: data.mesh.label + " · refined",
  };
  const mesh = normals ? { ...output, normals: Float32Array.from(normals) } : computeVertexNormals(output);
  const inspection = inspectPatch(mesh, data.joinSeams);
  if (inspection.degenerate || inspection.nonmanifold || inspection.winding)
    throw Error("Resolution is insufficient for this split.");
  return { mesh, inspection, parents, metrics: metrics(mesh), patch };
}

/** Sample vertices and centroids against their corresponding triangles. */
export function sampleRefinementDrift(source: PatchInspection, refined: ReturnType<typeof refine>) {
  const children: number[][] = source.faces.map(() => []);
  refined.parents.forEach((parent, child) => children[parent].push(child));
  const parentTriangle = new Triangle(), childTriangle = new Triangle();
  const closest = new Vector3(), center = new Vector3(), parentNormal = new Vector3(), childNormal = new Vector3();
  const read = (triangle: Triangle, patch: PatchInspection, index: number) => {
    const [a, b, c] = patch.faces[index];
    const points = patch.mesh.positions;
    triangle.a.fromArray(points, a * 3);
    triangle.b.fromArray(points, b * 3);
    triangle.c.fromArray(points, c * 3);
    return triangle;
  };
  const samples = (triangle: Triangle) => [triangle.a, triangle.b, triangle.c, triangle.getMidpoint(center)];
  const distanceSquared = (point: Vector3, triangle: Triangle) => triangle.closestPointToPoint(point, closest).distanceToSquared(point);
  let sourceToPreview = 0, previewToSource = 0, nonAlignedChildren = 0;
  for (const [parent, faces] of children.entries()) {
    if (faces.length === 1) continue; // An untouched face reuses all three original coordinates.
    read(parentTriangle, source, parent);
    parentTriangle.getNormal(parentNormal);
    for (const point of samples(parentTriangle)) {
      let nearest = Infinity;
      for (const face of faces) nearest = Math.min(nearest, distanceSquared(point, read(childTriangle, refined.inspection, face)));
      sourceToPreview = Math.max(sourceToPreview, nearest);
    }
    for (const face of faces) {
      read(childTriangle, refined.inspection, face);
      if (parentNormal.dot(childTriangle.getNormal(childNormal)) <= 0) nonAlignedChildren++;
      for (const point of samples(childTriangle)) previewToSource = Math.max(previewToSource, distanceSquared(point, parentTriangle));
    }
  }
  return { sourceToPreview: Math.sqrt(sourceToPreview), previewToSource: Math.sqrt(previewToSource), nonAlignedChildren };
}
