import * as THREE from "three";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import {
  createSharedPickContract,
  sharedPickEntityId,
  type SharedPickContract,
} from "../selection/pickContract";

export type GeometryPickKind = "object" | "face" | "edge" | "vertex";
export type GeometryPickTangentKind = "face-frame" | "edge-direction";
export type GeometryPickPolicy = "never" | "object-only" | "topology" | "helper";

export interface GeometryRenderableMetadata {
  objectId: string;
  pickPolicy: GeometryPickPolicy;
}

export interface GeometryTopologyReference {
  objectId: string;
  topologyVersion: number;
  kind: Exclude<GeometryPickKind, "object">;
  faceIndex?: number;
  edgeVertices?: [number, number];
  vertexIndex?: number;
  fallbackWorldPoint?: [number, number, number];
}

export interface GeometryPickResult extends SharedPickContract<GeometryPickKind> {
  kind: GeometryPickKind;

  objectId: string;
  objectLabel: string;
  objectType: string;

  meshKey?: string;
  topologyVersion?: number;

  worldPoint: [number, number, number];
  localPoint?: [number, number, number];

  faceIndex?: number;
  vertexIndex?: number;
  edgeVertices?: [number, number];
  edgeKey?: string;

  normal?: [number, number, number];
  faceNormal?: [number, number, number];
  surfaceNormal?: [number, number, number];
  vertexNormal?: [number, number, number];
  tangent?: [number, number, number];
  bitangent?: [number, number, number];
  tangentKind?: GeometryPickTangentKind;

  barycentric?: [number, number, number];

  distanceFromRay?: number;
  sourceTriangle?: [number, number, number];

  topologyReference?: GeometryTopologyReference;
  stale?: boolean;
  label: string;

  vertexTopology?: GeometryVertexTopologySummary;
  edgeTopology?: GeometryEdgeTopologySummary;
  faceTopology?: GeometryFaceTopologySummary;
}

export interface GeometryRawHit {
  renderObjectId: string;
  point: [number, number, number];
  faceIndex?: number;
  vertexIndex?: number;
  distance: number;
  normal?: [number, number, number];
  screenPoint?: [number, number];
  sourceTriangleScreen?: [[number, number], [number, number], [number, number]];
}

export type GeometryPickObjectContext = {
  objectId: string;
  objectLabel: string;
  objectType: string;
  sceneEntityId?: string | null;
  sourceSceneEntityId?: string | null;
  sourceRevision?: number | null;
  meshKey?: string;
  topologyVersion?: number;
  pickPolicy?: GeometryPickPolicy;
  worldMesh?: SurfaceMeshData | null;
};

export type GeometryPickContext = {
  objects: GeometryPickObjectContext[];
  fallbackObjectId?: string | null;
  selectionRadiusPx?: {
    vertex: number;
    edge: number;
  };
  includeHelperPicks?: boolean;
  includeTopology?: boolean;
};

type Vec3Tuple = [number, number, number];

export type GeometryVertexTopologySummary = {
  incidentEdges: number;
  incidentFaces: number;
  valence: number;
  boundaryEdges: number;
  neighborVertices: number[];
  faceIndices: number[];
};

export type GeometryEdgeTopologySummary = {
  incidentFaces: number;
  adjacentFaces: number[];
  boundary: boolean;
  nonManifold: boolean;
};

export type GeometryFaceTopologySummary = {
  vertices: number;
  edges: number;
  adjacentFaces: number;
  adjacentFaceIndices: number[];
};

type TriangleRecord = {
  faceIndex: number;
  vertices: [number, number, number];
};

const fallbackNormal: Vec3Tuple = [0, 1, 0];

const isFiniteTuple = (value: Vec3Tuple) => value.every(Number.isFinite);

const tupleFromPoint = (point: { x: number; y: number; z: number }): Vec3Tuple => [point.x, point.y, point.z];

const vectorFromTuple = (value: Vec3Tuple) => new THREE.Vector3(value[0], value[1], value[2]);

const tupleFromVector = (value: THREE.Vector3): Vec3Tuple => [value.x, value.y, value.z];

const normalizeTuple = (value: Vec3Tuple | undefined, fallback: Vec3Tuple = fallbackNormal): Vec3Tuple => {
  if (!value || !isFiniteTuple(value)) return fallback;
  const vector = vectorFromTuple(value);
  if (vector.lengthSq() <= 1e-12) return fallback;
  vector.normalize();
  return tupleFromVector(vector);
};

const normalizeTupleOptional = (value: Vec3Tuple | undefined): Vec3Tuple | undefined => {
  if (!value || !isFiniteTuple(value)) return undefined;
  const vector = vectorFromTuple(value);
  if (vector.lengthSq() <= 1e-12) return undefined;
  vector.normalize();
  return tupleFromVector(vector);
};

export function makeGeometryEdgeKey(a: number, b: number): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

export function geometryPickPolicyAllowsMode(
  policy: GeometryPickPolicy | undefined,
  mode: GeometryPickKind,
  includeHelperPicks = false
): boolean {
  const resolved = policy ?? "topology";
  if (resolved === "never") return false;
  if (resolved === "object-only") return mode === "object";
  if (resolved === "helper") return includeHelperPicks;
  return true;
}

export function makeGeometryTopologyReference(
  pick: Pick<
    GeometryPickResult,
    "kind" | "objectId" | "topologyVersion" | "faceIndex" | "edgeVertices" | "vertexIndex" | "worldPoint"
  >
): GeometryTopologyReference | null {
  if (pick.kind === "object") return null;
  const topologyVersion = pick.topologyVersion ?? 0;
  return {
    objectId: pick.objectId,
    topologyVersion,
    kind: pick.kind,
    faceIndex: pick.faceIndex,
    edgeVertices: pick.edgeVertices,
    vertexIndex: pick.vertexIndex,
    fallbackWorldPoint: pick.worldPoint,
  };
}

export function isGeometryTopologyReferenceStale(
  reference: GeometryTopologyReference | null | undefined,
  topologyVersion: number | null | undefined
): boolean {
  if (!reference) return false;
  return reference.topologyVersion !== (topologyVersion ?? 0);
}

const orthonormalTangentFrame = (
  normalInput: THREE.Vector3,
  preferredInput: THREE.Vector3
): { normal: THREE.Vector3; tangent: THREE.Vector3; bitangent: THREE.Vector3 } => {
  const normal = normalInput.lengthSq() > 1e-12 ? normalInput.clone().normalize() : vectorFromTuple(fallbackNormal);
  let tangent = preferredInput.clone().sub(normal.clone().multiplyScalar(preferredInput.dot(normal)));
  if (tangent.lengthSq() <= 1e-12) {
    const ref =
      Math.abs(normal.x) <= Math.abs(normal.y) && Math.abs(normal.x) <= Math.abs(normal.z)
        ? new THREE.Vector3(1, 0, 0)
        : Math.abs(normal.y) <= Math.abs(normal.z)
          ? new THREE.Vector3(0, 1, 0)
          : new THREE.Vector3(0, 0, 1);
    tangent = ref.sub(normal.clone().multiplyScalar(ref.dot(normal)));
  }
  tangent.normalize();
  const bitangent = new THREE.Vector3().crossVectors(normal, tangent);
  if (bitangent.lengthSq() <= 1e-12) bitangent.set(0, 0, 1);
  else bitangent.normalize();
  return { normal, tangent, bitangent };
};

const readVertex = (mesh: SurfaceMeshData, index: number): THREE.Vector3 | null => {
  const positions = mesh.positions;
  const vertexCount = Math.floor((positions?.length ?? 0) / 3);
  if (!Number.isInteger(index) || index < 0 || index >= vertexCount) return null;
  const base = index * 3;
  return new THREE.Vector3(Number(positions[base]), Number(positions[base + 1]), Number(positions[base + 2]));
};

const readNormal = (mesh: SurfaceMeshData, index: number): Vec3Tuple | undefined => {
  const normals = mesh.normals;
  if (!normals || index < 0 || index * 3 + 2 >= normals.length) return undefined;
  return normalizeTuple([Number(normals[index * 3]), Number(normals[index * 3 + 1]), Number(normals[index * 3 + 2])]);
};

const readFace = (mesh: SurfaceMeshData, faceIndex: number) => {
  const positions = mesh.positions;
  const vertexCount = Math.floor((positions?.length ?? 0) / 3);
  const indices = mesh.indices ?? null;
  const faceCount = indices && indices.length >= 3 ? Math.floor(indices.length / 3) : Math.floor(vertexCount / 3);
  if (!Number.isInteger(faceIndex) || faceIndex < 0 || faceIndex >= faceCount) return null;
  const base = faceIndex * 3;
  const ia = indices ? Number(indices[base]) : base;
  const ib = indices ? Number(indices[base + 1]) : base + 1;
  const ic = indices ? Number(indices[base + 2]) : base + 2;
  if (ia < 0 || ib < 0 || ic < 0 || ia >= vertexCount || ib >= vertexCount || ic >= vertexCount) return null;
  if (ia === ib || ib === ic || ia === ic) return null;
  const a = readVertex(mesh, ia);
  const b = readVertex(mesh, ib);
  const c = readVertex(mesh, ic);
  if (!a || !b || !c) return null;
  const ab = new THREE.Vector3().subVectors(b, a);
  const ac = new THREE.Vector3().subVectors(c, a);
  const normalRaw = new THREE.Vector3().crossVectors(ab, ac);
  const area = normalRaw.length() * 0.5;
  const frame = orthonormalTangentFrame(normalRaw, ab);
  const normal = frame.normal;
  const tangent = frame.tangent;
  const bitangent = frame.bitangent;
  return { faceIndex, vertexIndices: [ia, ib, ic] as [number, number, number], vertices: [a, b, c] as const, normal, tangent, bitangent, area };
};

const enumerateValidTriangles = (mesh: SurfaceMeshData): TriangleRecord[] => {
  const positions = mesh.positions;
  const vertexCount = Math.floor((positions?.length ?? 0) / 3);
  if (!vertexCount) return [];
  const indices = mesh.indices ?? null;
  const faceCount = indices && indices.length >= 3 ? Math.floor(indices.length / 3) : Math.floor(vertexCount / 3);
  const triangles: TriangleRecord[] = [];
  for (let faceIndex = 0; faceIndex < faceCount; faceIndex += 1) {
    const base = faceIndex * 3;
    const a = indices ? Number(indices[base]) : base;
    const b = indices ? Number(indices[base + 1]) : base + 1;
    const c = indices ? Number(indices[base + 2]) : base + 2;
    if (
      !Number.isInteger(a) ||
      !Number.isInteger(b) ||
      !Number.isInteger(c) ||
      a < 0 ||
      b < 0 ||
      c < 0 ||
      a >= vertexCount ||
      b >= vertexCount ||
      c >= vertexCount ||
      a === b ||
      b === c ||
      c === a
    ) {
      continue;
    }
    triangles.push({ faceIndex, vertices: [a, b, c] });
  }
  return triangles;
};

const collectEdgeIncidence = (triangles: TriangleRecord[]) => {
  const edges = new Map<string, { vertices: [number, number]; faces: number[] }>();
  const addEdge = (a: number, b: number, faceIndex: number) => {
    const key = makeGeometryEdgeKey(a, b);
    const sorted = (a < b ? [a, b] : [b, a]) as [number, number];
    const existing = edges.get(key);
    if (existing) {
      existing.faces.push(faceIndex);
      return;
    }
    edges.set(key, { vertices: sorted, faces: [faceIndex] });
  };
  for (const triangle of triangles) {
    const [a, b, c] = triangle.vertices;
    addEdge(a, b, triangle.faceIndex);
    addEdge(b, c, triangle.faceIndex);
    addEdge(c, a, triangle.faceIndex);
  }
  return edges;
};

export const summarizeGeometryVertexTopology = (
  mesh: SurfaceMeshData,
  vertexIndex: number
): GeometryVertexTopologySummary | undefined => {
  const vertexCount = Math.floor((mesh.positions?.length ?? 0) / 3);
  if (!Number.isInteger(vertexIndex) || vertexIndex < 0 || vertexIndex >= vertexCount) return undefined;
  const triangles = enumerateValidTriangles(mesh);
  const faces = new Set<number>();
  const neighbors = new Set<number>();
  let boundaryEdges = 0;
  for (const edge of collectEdgeIncidence(triangles).values()) {
    const [a, b] = edge.vertices;
    if (a !== vertexIndex && b !== vertexIndex) continue;
    neighbors.add(a === vertexIndex ? b : a);
    if (edge.faces.length === 1) boundaryEdges += 1;
    for (const face of edge.faces) faces.add(face);
  }
  return {
    incidentEdges: neighbors.size,
    incidentFaces: faces.size,
    valence: neighbors.size,
    boundaryEdges,
    neighborVertices: Array.from(neighbors).sort((a, b) => a - b),
    faceIndices: Array.from(faces).sort((a, b) => a - b),
  };
};

export const summarizeGeometryEdgeTopology = (
  mesh: SurfaceMeshData,
  edgeVertices: [number, number]
): GeometryEdgeTopologySummary | undefined => {
  const [a, b] = edgeVertices;
  const vertexCount = Math.floor((mesh.positions?.length ?? 0) / 3);
  if (a < 0 || b < 0 || a >= vertexCount || b >= vertexCount || a === b) return undefined;
  const edge = collectEdgeIncidence(enumerateValidTriangles(mesh)).get(makeGeometryEdgeKey(a, b));
  if (!edge) return undefined;
  const adjacentFaces = edge.faces.slice().sort((x, y) => x - y);
  return {
    incidentFaces: adjacentFaces.length,
    adjacentFaces,
    boundary: adjacentFaces.length === 1,
    nonManifold: adjacentFaces.length > 2,
  };
};

export const summarizeGeometryFaceTopology = (
  mesh: SurfaceMeshData,
  faceIndex: number
): GeometryFaceTopologySummary | undefined => {
  const triangles = enumerateValidTriangles(mesh);
  const face = triangles.find((entry) => entry.faceIndex === faceIndex);
  if (!face) return undefined;
  const edgeIncidence = collectEdgeIncidence(triangles);
  const adjacent = new Set<number>();
  const [a, b, c] = face.vertices;
  for (const [u, v] of [[a, b], [b, c], [c, a]] as const) {
    for (const incidentFace of edgeIncidence.get(makeGeometryEdgeKey(u, v))?.faces ?? []) {
      if (incidentFace !== faceIndex) adjacent.add(incidentFace);
    }
  }
  return {
    vertices: new Set(face.vertices).size,
    edges: 3,
    adjacentFaces: adjacent.size,
    adjacentFaceIndices: Array.from(adjacent).sort((x, y) => x - y),
  };
};

const barycentricForFace = (
  point: THREE.Vector3,
  face: NonNullable<ReturnType<typeof readFace>>
): Vec3Tuple | undefined => {
  const out = new THREE.Vector3();
  THREE.Triangle.getBarycoord(point, face.vertices[0], face.vertices[1], face.vertices[2], out);
  if (!Number.isFinite(out.x) || !Number.isFinite(out.y) || !Number.isFinite(out.z)) return undefined;
  return [out.x, out.y, out.z];
};

const nearestVertexOnFace = (
  point: THREE.Vector3,
  face: NonNullable<ReturnType<typeof readFace>>
): { index: number; point: THREE.Vector3; distanceSq: number } => {
  let best = { index: face.vertexIndices[0], point: face.vertices[0], distanceSq: point.distanceToSquared(face.vertices[0]) };
  for (let i = 1; i < 3; i += 1) {
    const candidate = face.vertices[i];
    const distanceSq = point.distanceToSquared(candidate);
    if (distanceSq < best.distanceSq) {
      best = { index: face.vertexIndices[i], point: candidate, distanceSq };
    }
  }
  return best;
};

const distancePointToScreenSegment = (
  point: [number, number],
  a: [number, number],
  b: [number, number]
) => {
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const lenSq = abx * abx + aby * aby;
  if (lenSq <= 1e-12) return Math.hypot(point[0] - a[0], point[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((point[0] - a[0]) * abx + (point[1] - a[1]) * aby) / lenSq));
  const x = a[0] + abx * t;
  const y = a[1] + aby * t;
  return Math.hypot(point[0] - x, point[1] - y);
};

const nearestEdgeOnFace = (
  point: THREE.Vector3,
  face: NonNullable<ReturnType<typeof readFace>>,
  screenPoint?: [number, number],
  sourceTriangleScreen?: [[number, number], [number, number], [number, number]]
): { edgeVertices: [number, number]; point: THREE.Vector3; distanceSq: number; tangent: THREE.Vector3; rank: number } | null => {
  const edges = [
    [0, 1],
    [1, 2],
    [2, 0],
  ] as const;
  let best: { edgeVertices: [number, number]; point: THREE.Vector3; distanceSq: number; tangent: THREE.Vector3; rank: number } | null = null;
  for (const [ai, bi] of edges) {
    const a = face.vertices[ai];
    const b = face.vertices[bi];
    const ab = new THREE.Vector3().subVectors(b, a);
    const lenSq = ab.lengthSq();
    if (lenSq <= 1e-12) continue;
    const t = Math.max(0, Math.min(1, new THREE.Vector3().subVectors(point, a).dot(ab) / lenSq));
    const closest = a.clone().addScaledVector(ab, t);
    const distanceSq = point.distanceToSquared(closest);
    const screenDistance =
      screenPoint && sourceTriangleScreen
        ? distancePointToScreenSegment(screenPoint, sourceTriangleScreen[ai], sourceTriangleScreen[bi])
        : undefined;
    const edgeVertices = [face.vertexIndices[ai], face.vertexIndices[bi]].sort((l, r) => l - r) as [number, number];
    const tangent = ab.normalize();
    const rank = screenDistance ?? distanceSq;
    if (!best || rank < best.rank) {
      best = { edgeVertices, point: closest, distanceSq, tangent, rank };
    }
  }
  return best;
};

const findObjectContext = (rawHit: GeometryRawHit, context: GeometryPickContext): GeometryPickObjectContext | null => {
  const candidates = [rawHit.renderObjectId, context.fallbackObjectId].filter((value): value is string => !!value);
  for (const id of candidates) {
    const found = context.objects.find((entry) => entry.objectId === id || entry.meshKey === id);
    if (found) return found;
  }
  return context.objects[0] ?? null;
};

const makeBasePick = (
  kind: GeometryPickKind,
  rawHit: GeometryRawHit,
  object: GeometryPickObjectContext,
  label: string
): GeometryPickResult => ({
  ...createSharedPickContract({
    workspace: "geometry",
    kind,
    objectId: object.objectId,
    objectLabel: object.objectLabel,
    objectType: object.objectType,
    sceneEntityId: object.sceneEntityId,
    sourceSceneEntityId: object.sourceSceneEntityId,
    sourceRevision: object.sourceRevision ?? object.topologyVersion,
    worldPoint: rawHit.point,
    normal: normalizeTuple(rawHit.normal),
    label,
  }),
  objectType: object.objectType,
  worldPoint: rawHit.point,
  localPoint: undefined,
  normal: normalizeTuple(rawHit.normal),
  meshKey: object.meshKey,
  topologyVersion: object.topologyVersion,
  surfaceNormal: normalizeTupleOptional(rawHit.normal),
  distanceFromRay: Number.isFinite(rawHit.distance) ? rawHit.distance : undefined,
});

export function resolveGeometryPick(
  rawHit: GeometryRawHit,
  mode: GeometryPickKind,
  context: GeometryPickContext
): GeometryPickResult | null {
  const object = findObjectContext(rawHit, context);
  if (!object) return null;
  if (!geometryPickPolicyAllowsMode(object.pickPolicy, mode, context.includeHelperPicks)) return null;

  const objectLabel = object.objectLabel || object.objectId;
  const mesh = object.worldMesh ?? null;
  const hitPoint = vectorFromTuple(rawHit.point);

  if (mode === "object" || !mesh) {
    return makeBasePick("object", rawHit, object, `${objectLabel} object`);
  }

  const rawFace = Number.isInteger(rawHit.faceIndex) ? Number(rawHit.faceIndex) : null;
  const face = rawFace != null ? readFace(mesh, rawFace) : null;

  if (mode === "face") {
    if (!face) return makeBasePick("face", rawHit, object, `${objectLabel} face`);
    const faceNormal = tupleFromVector(face.normal);
    const pick = {
      ...makeBasePick("face", rawHit, object, `${objectLabel} face #${face.faceIndex}`),
      pickEntityId: sharedPickEntityId({ workspace: "geometry", objectId: object.objectId, kind: "face", localId: face.faceIndex }),
      faceIndex: face.faceIndex,
      sourceTriangle: face.vertexIndices,
      normal: faceNormal,
      faceNormal,
      tangent: tupleFromVector(face.tangent),
      bitangent: tupleFromVector(face.bitangent),
      tangentKind: "face-frame" as const,
      barycentric: barycentricForFace(hitPoint, face),
      faceTopology: context.includeTopology === false ? undefined : summarizeGeometryFaceTopology(mesh, face.faceIndex),
    };
    return { ...pick, topologyReference: makeGeometryTopologyReference(pick) ?? undefined };
  }

  if (mode === "vertex") {
    let nearest = face ? nearestVertexOnFace(hitPoint, face) : null;
    if (face && rawHit.screenPoint && rawHit.sourceTriangleScreen) {
      let bestScreenIndex = 0;
      let bestScreenDistance = Number.POSITIVE_INFINITY;
      for (let i = 0; i < 3; i += 1) {
        const screen = rawHit.sourceTriangleScreen[i];
        const distance = Math.hypot(rawHit.screenPoint[0] - screen[0], rawHit.screenPoint[1] - screen[1]);
        if (distance < bestScreenDistance) {
          bestScreenDistance = distance;
          bestScreenIndex = i;
        }
      }
      const radius = Math.max(0, context.selectionRadiusPx?.vertex ?? 10);
      if (bestScreenDistance > radius) return null;
      nearest = {
        index: face.vertexIndices[bestScreenIndex],
        point: face.vertices[bestScreenIndex],
        distanceSq: hitPoint.distanceToSquared(face.vertices[bestScreenIndex]),
      };
    }
    const explicit =
      !rawHit.sourceTriangleScreen && Number.isInteger(rawHit.vertexIndex)
        ? readVertex(mesh, Number(rawHit.vertexIndex))
        : null;
    const vertexIndex = explicit ? Number(rawHit.vertexIndex) : nearest?.index;
    const vertexPoint = explicit ?? nearest?.point ?? null;
    if (vertexIndex == null || !vertexPoint) return makeBasePick("vertex", rawHit, object, `${objectLabel} vertex`);
    const vertexNormal = readNormal(mesh, vertexIndex);
    const faceNormal = face ? tupleFromVector(face.normal) : undefined;
    const normal = vertexNormal ?? faceNormal ?? normalizeTuple(rawHit.normal);
    const pick = {
      ...makeBasePick("vertex", rawHit, object, `${objectLabel} vertex #${vertexIndex}`),
      pickEntityId: sharedPickEntityId({ workspace: "geometry", objectId: object.objectId, kind: "vertex", localId: vertexIndex }),
      worldPoint: tupleFromVector(vertexPoint),
      vertexIndex,
      faceIndex: face?.faceIndex,
      sourceTriangle: face?.vertexIndices,
      normal,
      faceNormal,
      vertexNormal,
      vertexTopology: context.includeTopology === false ? undefined : summarizeGeometryVertexTopology(mesh, vertexIndex),
    };
    return { ...pick, topologyReference: makeGeometryTopologyReference(pick) ?? undefined };
  }

  const edge = face ? nearestEdgeOnFace(hitPoint, face, rawHit.screenPoint, rawHit.sourceTriangleScreen) : null;
  if (!edge) return makeBasePick("edge", rawHit, object, `${objectLabel} edge`);
  if (rawHit.screenPoint && rawHit.sourceTriangleScreen) {
    const edgeIndices = edge.edgeVertices.map((vertex) => face?.vertexIndices.indexOf(vertex) ?? -1);
    if (edgeIndices.some((index) => index < 0)) return null;
    const distance = distancePointToScreenSegment(
      rawHit.screenPoint,
      rawHit.sourceTriangleScreen[edgeIndices[0]],
      rawHit.sourceTriangleScreen[edgeIndices[1]]
    );
    const radius = Math.max(0, context.selectionRadiusPx?.edge ?? 8);
    if (distance > radius) return null;
  }
  const faceNormal = face ? tupleFromVector(face.normal) : undefined;
  const normal = faceNormal ?? normalizeTuple(rawHit.normal);
  const edgeStart = readVertex(mesh, edge.edgeVertices[0]);
  const edgeEnd = readVertex(mesh, edge.edgeVertices[1]);
  const edgeTangent =
    edgeStart && edgeEnd && edgeEnd.distanceToSquared(edgeStart) > 1e-12
      ? edgeEnd.clone().sub(edgeStart).normalize()
      : edge.tangent;
  const bitangent = new THREE.Vector3().crossVectors(vectorFromTuple(normal), edgeTangent);
  if (bitangent.lengthSq() > 1e-12) bitangent.normalize();
  const pick = {
    ...makeBasePick("edge", rawHit, object, `${objectLabel} edge [${edge.edgeVertices[0]}, ${edge.edgeVertices[1]}]`),
    pickEntityId: sharedPickEntityId({
      workspace: "geometry",
      objectId: object.objectId,
      kind: "edge",
      localId: makeGeometryEdgeKey(edge.edgeVertices[0], edge.edgeVertices[1]),
    }),
    worldPoint: tupleFromVector(edge.point),
    faceIndex: face?.faceIndex,
    edgeVertices: edge.edgeVertices,
    edgeKey: makeGeometryEdgeKey(edge.edgeVertices[0], edge.edgeVertices[1]),
    sourceTriangle: face?.vertexIndices,
    normal,
    faceNormal,
    tangent: tupleFromVector(edgeTangent),
    bitangent: tupleFromVector(bitangent),
    tangentKind: "edge-direction" as const,
    edgeTopology: context.includeTopology === false ? undefined : summarizeGeometryEdgeTopology(mesh, edge.edgeVertices),
  };
  return { ...pick, topologyReference: makeGeometryTopologyReference(pick) ?? undefined };
}
