import type { CanonicalTopologyComplex } from "./core/contracts";
import { TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS } from "./core/exactAnalysisBudget";
import { findQuotientWalkGap } from "./core/orderedQuotientWalk";
import { buildFiniteSourceDiagram } from "./finiteSourceAuthoring";
import type { FundamentalDiagram, FundamentalDiagramBoundaryHalfEdge as HalfEdge } from "./types";

export type CocycleCoverIssue = { kind: "odd-face"; faceId: string } | { kind: "unavailable"; reason: string };
type CoverProjection = { vertices: Record<string, string>; edges: Record<string, string>; faces: Record<string, string> };
export type CocycleDoubleCoverPreview = { kind: "ready"; diagram: FundamentalDiagram; projection: CoverProjection } | CocycleCoverIssue;

export const sheetChangeParity = (walk: readonly HalfEdge[], selected: ReadonlySet<string>) =>
  walk.reduce((parity, { edgeId }) => parity ^ Number(selected.has(edgeId)), 0);

export const checkCocycleCoverAssignment = (
  complex: CanonicalTopologyComplex,
  selectedEdges: readonly string[],
): { kind: "valid"; selected: ReadonlySet<string> } | CocycleCoverIssue => {
  const { vertices, edges, faces } = complex;
  const { maxChainDimension, maxAttachmentOccurrences } = TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS;
  const occurrenceCount = faces.reduce((sum, face) => sum + face.attachment.length, 0);
  if (2 * Math.max(vertices.length, edges.length, faces.length) > maxChainDimension ||
      2 * occurrenceCount > maxAttachmentOccurrences) {
    return {
      kind: "unavailable",
      reason: `The cover would exceed the exact limits of ${maxChainDimension} cells per dimension or ${maxAttachmentOccurrences} signed occurrences.`,
    };
  }

  const verticesById = new Set(vertices.map(({ id }) => id));
  const edgesById = new Map(edges.map((edge) => [edge.id, edge]));
  const selected = new Set(selectedEdges);
  for (const id of selected) {
    if (!edgesById.has(id)) return { kind: "unavailable", reason: `Unknown canonical edge '${id}'.` };
  }
  for (const { id, endpoints } of edges) {
    if (!endpoints.every((vertex) => verticesById.has(vertex))) {
      return { kind: "unavailable", reason: `Edge ${id} has an unknown endpoint.` };
    }
  }
  for (const { id, attachment } of faces) {
    if (!attachment.length || attachment.some(({ edgeId, direction }) =>
      !edgesById.has(edgeId) || (direction !== 1 && direction !== -1)) || findQuotientWalkGap(edgesById, attachment)) {
      return { kind: "unavailable", reason: `Face ${id} needs a closed signed boundary.` };
    }
    if (sheetChangeParity(attachment, selected)) return { kind: "odd-face", faceId: id };
  }
  return { kind: "valid", selected };
};

/** Lift the signed attachments to the two sheets of a verified edge assignment. */
export const previewCocycleDoubleCover = (
  complex: CanonicalTopologyComplex,
  selectedEdges: readonly string[],
): CocycleDoubleCoverPreview => {
  const checked = checkCocycleCoverAssignment(complex, selectedEdges);
  if (checked.kind !== "valid") return checked;
  const { selected } = checked;
  const { vertices, edges, faces } = complex;
  const sheets = [0, 1] as const;
  const vertexIndices = new Map(vertices.map(({ id }, index) => [id, index]));
  const liftedVertex = (vertexIndex: number, sheet: number) => `v${2 * vertexIndex + sheet}`;
  const liftedEdge = (edgeIndex: number, sheet: number) => `e${2 * edgeIndex + sheet}`;
  const vertexIds = vertices.flatMap((_, index) => sheets.map((sheet) => liftedVertex(index, sheet)));
  const edgeLifts = new Map(edges.map(({ id }, index) => [id, { index, flip: selected.has(id) ? 1 : 0 }]));
  const liftedEdges: string[] = [];
  for (const [index, { id, endpoints: [from, to] }] of edges.entries()) {
    const start = vertexIndices.get(from)!, end = vertexIndices.get(to)!;
    const flip = edgeLifts.get(id)!.flip;
    for (const sheet of sheets) {
      liftedEdges.push(`${liftedEdge(index, sheet)} ${liftedVertex(start, sheet)} ${liftedVertex(end, sheet ^ flip)}`);
    }
  }

  const liftedFaces: string[] = [];
  for (const { attachment } of faces) {
    for (const initialSheet of sheets) {
      let sheet: number = initialSheet;
      const word = attachment.map(({ edgeId, direction }) => {
        const { index, flip } = edgeLifts.get(edgeId)!;
        const nextSheet = sheet ^ flip;
        // The lift ID uses the sheet at the edge's positive start, even in reverse.
        const id = liftedEdge(index, direction === 1 ? sheet : nextSheet);
        sheet = nextSheet;
        return direction === 1 ? id : `${id}^-1`;
      });
      liftedFaces.push(`f${liftedFaces.length}: ${word.join(" ")}`);
    }
  }

  const diagram = buildFiniteSourceDiagram({
    kind: "cw",
    name: `Cocycle double cover of ${complex.name}`,
    vertices: vertexIds.join(" "),
    edges: liftedEdges.join("\n"),
    faces: liftedFaces.join("\n"),
  });
  // The authoring builder keeps the order of the two consecutive lifts of each cell.
  const baseIds = (lifts: readonly { id: string }[], base: readonly { id: string }[]) =>
    Object.fromEntries(lifts.map(({ id }, index) => [id, base[Math.floor(index / 2)]!.id]));
  return {
    kind: "ready", diagram,
    projection: { vertices: baseIds(diagram.vertices, vertices), edges: baseIds(diagram.edges, edges), faces: baseIds(diagram.faces, faces) },
  };
};
