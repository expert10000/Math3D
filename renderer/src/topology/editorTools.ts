import { cloneFundamentalDiagram } from "./quotientBuilder";
import { isEdgeWordIdentifier, tokenizeSignedEdgeWord } from "./polygonWord";
import { inspectSourceAttachment } from "./sourceAttachment";
import type { FundamentalDiagram, FundamentalDiagramBoundaryHalfEdge, FundamentalDiagramFace, Orientation } from "./types";

export type FaceAttachmentEditResult =
  | { ok: true; diagram: FundamentalDiagram; normalizedWord: string }
  | { ok: false; diagram: FundamentalDiagram; errors: string[] };

export type CellSelection = { dimension: 0 | 1 | 2; id: string };

export type DiagramCellDeletion = {
  readonly source: FundamentalDiagram;
  readonly target: CellSelection;
  readonly vertices: readonly string[];
  readonly edges: readonly string[];
  readonly faces: readonly string[];
};

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

export const nextDiagramId = (prefix: string, existingIds: string[]): string => {
  let n = 0;
  const idSet = new Set(existingIds);
  while (idSet.has(`${prefix}${n}`)) n += 1;
  return `${prefix}${n}`;
};

export const regenerateBoundaryWordsInPlace = (diagram: FundamentalDiagram): void => {
  for (const face of diagram.faces) {
    diagram.faceBoundaryWords[face.id] = face.boundary
      .map((entry) => {
        const sign = entry.direction * (diagram.edgeOrientations[entry.edgeId] ?? 1);
        return `${diagram.edgeLabels[entry.edgeId] || entry.edgeId}${sign < 0 ? "^-1" : ""}`;
      })
      .join(" ");
  }
};

export const formatFaceAttachmentById = (diagram: FundamentalDiagram, face?: FundamentalDiagramFace): string | null => {
  if (!face) return "";
  const tokens: string[] = [];
  for (const { edgeId, direction } of face.boundary) {
    if (!isEdgeWordIdentifier(edgeId)) return null;
    const sign = direction * (diagram.edgeOrientations[edgeId] ?? 1);
    tokens.push(`${edgeId}${sign < 0 ? "^-1" : ""}`);
  }
  return tokens.join(" ");
};

const resolveAttachmentBoundary = (
  diagram: FundamentalDiagram,
  rawWord: string
): { boundary: FundamentalDiagramBoundaryHalfEdge[]; errors: string[] } => {
  const tokens = tokenizeSignedEdgeWord(rawWord);
  if (!tokens.length) return { boundary: [], errors: ["Enter at least one oriented edge token."] };
  const errors: string[] = [];
  const boundary: FundamentalDiagramBoundaryHalfEdge[] = [];
  const edgesById = new Map(diagram.edges.map((edge) => [edge.id, edge]));
  const idsByLabel = new Map<string, string[]>();
  for (const { id } of diagram.edges) {
    const label = diagram.edgeLabels[id]?.trim().toLowerCase();
    if (!label) continue;
    const ids = idsByLabel.get(label) ?? [];
    ids.push(id);
    idsByLabel.set(label, ids);
  }
  for (const { base, rawToken, orientation } of tokens) {
    if (!isEdgeWordIdentifier(base)) {
      errors.push(`Token '${rawToken}' is malformed. Use an edge ID such as e0 or e0^-1.`);
      continue;
    }
    const candidates = edgesById.has(base) ? [base] : idsByLabel.get(base.toLowerCase()) ?? [];
    if (candidates.length > 1) {
      errors.push(`Label '${base}' matches multiple source edges. Use an edge ID from ${candidates.join(", ")}.`);
      continue;
    }
    const edgeId = candidates[0];
    if (edgeId === undefined) {
      errors.push(`Token '${rawToken}' does not match a source edge ID or label.`);
      continue;
    }
    const authoredOrientation = diagram.edgeOrientations[edgeId] ?? 1;
    boundary.push({ edgeId, direction: (orientation * authoredOrientation) as Orientation });
  }
  if (errors.length) return { boundary: [], errors: [...new Set(errors)] };
  for (let index = 0; index < boundary.length; index += 1) {
    const current = boundary[index];
    const next = boundary[(index + 1) % boundary.length];
    const currentEdge = edgesById.get(current.edgeId);
    const nextEdge = edgesById.get(next.edgeId);
    if (!currentEdge || !nextEdge) continue;
    const currentEnd = current.direction > 0 ? currentEdge.to : currentEdge.from;
    const nextStart = next.direction > 0 ? nextEdge.from : nextEdge.to;
    if (currentEnd !== nextStart) {
      errors.push(`Attachment is not closed between occurrences ${index + 1} and ${(index + 1) % boundary.length + 1} (${currentEnd} != ${nextStart}).`);
    }
  }
  return { boundary, errors };
};

export const setFaceAttachmentWord = (
  diagram: FundamentalDiagram,
  faceId: string,
  rawWord: string
): FaceAttachmentEditResult => {
  const resolved = resolveAttachmentBoundary(diagram, rawWord);
  if (resolved.errors.length > 0) return { ok: false, diagram: cloneFundamentalDiagram(diagram), errors: resolved.errors };
  const next = cloneFundamentalDiagram(diagram);
  const face = next.faces.find((entry) => entry.id === faceId);
  if (!face) return { ok: false, diagram: next, errors: [`Unknown face '${faceId}'.`] };
  face.boundary = resolved.boundary;
  regenerateBoundaryWordsInPlace(next);
  return { ok: true, diagram: next, normalizedWord: next.faceBoundaryWords[faceId] ?? "" };
};

export const addFaceFromAttachmentWord = (
  diagram: FundamentalDiagram,
  rawWord: string,
  name = "Face"
): FaceAttachmentEditResult => {
  const resolved = resolveAttachmentBoundary(diagram, rawWord);
  if (resolved.errors.length > 0) return { ok: false, diagram: cloneFundamentalDiagram(diagram), errors: resolved.errors };
  const next = cloneFundamentalDiagram(diagram);
  const faceId = nextDiagramId("f", next.faces.map((face) => face.id));
  next.faces.push({ id: faceId, name: name.trim() || faceId, boundary: resolved.boundary });
  regenerateBoundaryWordsInPlace(next);
  return { ok: true, diagram: next, normalizedWord: next.faceBoundaryWords[faceId] ?? "" };
};

export const renameDiagramCell = (
  diagram: FundamentalDiagram,
  dimension: 0 | 1 | 2,
  cellId: string,
  name: string
): FundamentalDiagram => {
  const next = cloneFundamentalDiagram(diagram);
  const normalized = name.trim() || cellId;
  if (dimension === 0 && next.vertices.some((entry) => entry.id === cellId)) next.vertexLabels[cellId] = normalized;
  if (dimension === 1 && next.edges.some((entry) => entry.id === cellId)) next.edgeLabels[cellId] = normalized;
  if (dimension === 2) {
    const face = next.faces.find((entry) => entry.id === cellId);
    if (face) face.name = normalized;
  }
  regenerateBoundaryWordsInPlace(next);
  return next;
};

export const reverseFaceAttachment = (diagram: FundamentalDiagram, faceId: string): FundamentalDiagram => {
  const next = cloneFundamentalDiagram(diagram);
  const face = next.faces.find((entry) => entry.id === faceId);
  if (!face) return next;
  face.boundary = [...face.boundary].reverse().map((entry) => ({ edgeId: entry.edgeId, direction: (entry.direction * -1) as Orientation }));
  regenerateBoundaryWordsInPlace(next);
  return next;
};

const appendUnpairedDiagramEdge = (diagram: FundamentalDiagram, from: string, to: string): string => {
  // A new edge must not resolve an existing dangling reference.
  const edgeId = nextDiagramId("e", [
    ...diagram.edges.map((edge) => edge.id),
    ...Object.keys(diagram.edgePairings),
    ...Object.values(diagram.edgePairings).flat(),
    ...diagram.faces.flatMap((face) => face.boundary.map((entry) => entry.edgeId)),
  ]);
  diagram.edges.push({ id: edgeId, from, to });
  diagram.edgeLabels[edgeId] = "";
  diagram.edgeOrientations[edgeId] = 1;
  diagram.edgePairings[edgeId] = [];
  return edgeId;
};

export const subdivideFaceByDiagonal = (diagram: FundamentalDiagram, faceId: string): FaceAttachmentEditResult => {
  const next = cloneFundamentalDiagram(diagram);
  const face = next.faces.find((entry) => entry.id === faceId);
  if (!face || face.boundary.length < 4) {
    return { ok: false, diagram: next, errors: ["A face needs at least four boundary occurrences for diagonal subdivision."] };
  }
  const attachment = inspectSourceAttachment(next, face.boundary);
  if (!attachment.closed) {
    const errors = [
      ...attachment.invalidOccurrences.map((index) => `Occurrence ${index + 1} must refer to an existing edge with direction +1 or -1.`),
      ...attachment.gaps.map(({ after, before, endVertex, startVertex }) =>
        `Attachment is not closed between occurrences ${after + 1} and ${before + 1} (ends at ${endVertex}, starts at ${startVertex}).`),
    ];
    return { ok: false, diagram: next, errors };
  }
  const splitIndex = Math.floor(face.boundary.length / 2);
  const first = face.boundary[0];
  const second = face.boundary[splitIndex];
  const firstEdge = next.edges.find((entry) => entry.id === first.edgeId);
  const secondEdge = next.edges.find((entry) => entry.id === second.edgeId);
  if (!firstEdge || !secondEdge) return { ok: false, diagram: next, errors: ["Face boundary references an unknown edge."] };
  const startVertex = first.direction > 0 ? firstEdge.from : firstEdge.to;
  const endVertex = second.direction > 0 ? secondEdge.from : secondEdge.to;
  if (startVertex === endVertex) {
    return { ok: false, diagram: next, errors: ["The deterministic diagonal collapses to one source vertex; choose a less identified source face."] };
  }
  const diagonalId = appendUnpairedDiagramEdge(next, startVertex, endVertex);
  const originalBoundary = [...face.boundary];
  const secondFaceId = nextDiagramId("f", next.faces.map((entry) => entry.id));
  const originalName = face.name || face.id;
  face.name = `${originalName} A`;
  face.boundary = [...originalBoundary.slice(0, splitIndex), { edgeId: diagonalId, direction: -1 }];
  next.faces.push({
    id: secondFaceId,
    name: `${originalName} B`,
    boundary: [{ edgeId: diagonalId, direction: 1 }, ...originalBoundary.slice(splitIndex)],
  });
  regenerateBoundaryWordsInPlace(next);
  return { ok: true, diagram: next, normalizedWord: next.faceBoundaryWords[faceId] ?? "" };
};

export const moveVertexInDiagram = (
  diagram: FundamentalDiagram,
  vertexId: string,
  x: number,
  y: number
): FundamentalDiagram => {
  const next = cloneFundamentalDiagram(diagram);
  const vertex = next.vertices.find((entry) => entry.id === vertexId);
  if (!vertex) return next;
  vertex.x = clamp(x, -2.6, 2.6);
  vertex.y = clamp(y, -2.0, 2.0);
  regenerateBoundaryWordsInPlace(next);
  return next;
};

export const addVertexToDiagram = (diagram: FundamentalDiagram, x: number, y: number): FundamentalDiagram => {
  const next = cloneFundamentalDiagram(diagram);
  const vertexId = nextDiagramId("v", next.vertices.map((vertex) => vertex.id));
  next.vertices.push({ id: vertexId, x, y });
  next.vertexLabels[vertexId] = vertexId;
  regenerateBoundaryWordsInPlace(next);
  return next;
};

export const addEdgeToDiagram = (
  diagram: FundamentalDiagram,
  fromId: string,
  toId: string
): FundamentalDiagram => {
  if (fromId === toId) return cloneFundamentalDiagram(diagram);
  const next = cloneFundamentalDiagram(diagram);
  appendUnpairedDiagramEdge(next, fromId, toId);
  return next;
};

/** The complement of these source cells retains every boundary of its surviving cells. */
export const planDiagramCellDeletion = (source: FundamentalDiagram, target: CellSelection): DiagramCellDeletion | null => {
  const { id, dimension } = target;
  const cells = dimension === 0 ? source.vertices : dimension === 1 ? source.edges : source.faces;
  if (!cells.some((cell) => cell.id === id)) return null;
  const vertices = dimension === 0 ? [id] : [];
  const edges = dimension === 0
    ? source.edges.filter((edge) => edge.from === id || edge.to === id).map((edge) => edge.id)
    : dimension === 1 ? [id] : [];
  const removedEdges = new Set(edges);
  const faces = dimension === 2 ? [id] : source.faces
    .filter((face) => face.boundary.some((entry) => removedEdges.has(entry.edgeId)))
    .map((face) => face.id);
  return { source, target, vertices, edges, faces };
};

export const applyDiagramCellDeletion = (diagram: FundamentalDiagram, plan: DiagramCellDeletion): FundamentalDiagram => {
  if (plan.source !== diagram) throw new TypeError("The source changed. Review the deletion again.");
  const removedVertices = new Set(plan.vertices);
  const removedEdges = new Set(plan.edges);
  const removedFaces = new Set(plan.faces);
  const next = cloneFundamentalDiagram(diagram);
  next.vertices = next.vertices.filter((vertex) => !removedVertices.has(vertex.id));
  next.edges = next.edges.filter((edge) => !removedEdges.has(edge.id));
  next.faces = next.faces.filter((face) => !removedFaces.has(face.id));
  for (const id of removedVertices) delete next.vertexLabels[id];
  for (const edgeId of removedEdges) {
    delete next.edgeLabels[edgeId];
    delete next.edgeOrientations[edgeId];
    delete next.edgePairings[edgeId];
  }
  if (removedEdges.size) {
    for (const edgeId of Object.keys(next.edgePairings)) {
      next.edgePairings[edgeId] = next.edgePairings[edgeId]!.filter((peer) => !removedEdges.has(peer));
    }
  }
  for (const id of removedFaces) delete next.faceBoundaryWords[id];
  return next;
};
