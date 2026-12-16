import type { CanonicalTopologyComplex } from "./core/contracts";
import { TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS } from "./core/exactAnalysisBudget";
import { findQuotientWalkGap } from "./core/orderedQuotientWalk";
import { buildFiniteSourceDiagram } from "./finiteSourceAuthoring";
import type { FundamentalDiagram } from "./types";

export type CocycleDoubleCoverPreview =
  | { kind: "ready"; diagram: FundamentalDiagram }
  | { kind: "odd-face"; faceId: string }
  | { kind: "unavailable"; reason: string };

/** A selected edge joins opposite sheets. A lifted face closes iff its edge assignment has even parity. */
export const previewCocycleDoubleCover = (
  complex: CanonicalTopologyComplex,
  selectedEdges: readonly string[],
): CocycleDoubleCoverPreview => {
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

  const sheets = [0, 1] as const;
  const vertexIndices = new Map(vertices.map(({ id }, index) => [id, index]));
  const edgesById = new Map(edges.map((edge) => [edge.id, edge]));
  const selected = new Set(selectedEdges);
  for (const id of selected) {
    if (!edgesById.has(id)) return { kind: "unavailable", reason: `Unknown canonical edge '${id}'.` };
  }
  const liftedVertex = (vertexIndex: number, sheet: number) => `v${2 * vertexIndex + sheet}`;
  const liftedEdge = (edgeIndex: number, sheet: number) => `e${2 * edgeIndex + sheet}`;
  const vertexIds = vertices.flatMap((_, index) => sheets.map((sheet) => liftedVertex(index, sheet)));
  const edgeLifts = new Map(edges.map(({ id }, index) => [id, { index, flip: selected.has(id) ? 1 : 0 }]));
  const liftedEdges: string[] = [];
  for (const [index, { id, endpoints: [from, to] }] of edges.entries()) {
    const start = vertexIndices.get(from), end = vertexIndices.get(to);
    if (start === undefined || end === undefined) {
      return { kind: "unavailable", reason: `Edge ${id} has an unknown endpoint.` };
    }
    const flip = edgeLifts.get(id)!.flip;
    for (const sheet of sheets) {
      liftedEdges.push(`${liftedEdge(index, sheet)} ${liftedVertex(start, sheet)} ${liftedVertex(end, sheet ^ flip)}`);
    }
  }

  const liftedFaces: string[] = [];
  for (const face of faces) {
    const { attachment } = face;
    if (!attachment.length || attachment.some(({ edgeId, direction }) =>
      !edgesById.has(edgeId) || (direction !== 1 && direction !== -1)) || findQuotientWalkGap(edgesById, attachment)) {
      return { kind: "unavailable", reason: `Face ${face.id} needs a closed signed boundary.` };
    }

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
      if (sheet !== initialSheet) return { kind: "odd-face", faceId: face.id };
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
  return { kind: "ready", diagram };
};
