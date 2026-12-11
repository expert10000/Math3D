import { TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS } from "./core/exactAnalysisBudget";
import { inspectVisualAttachment, type VisualAttachmentGap } from "./visualCellAuthoring";
import type { FundamentalDiagram, FundamentalDiagramBoundaryHalfEdge as HalfEdge } from "./types";

export type VisualAttachmentRepair = HalfEdge & {
  kind: "reverse" | "insert";
  /** A zero-based occurrence index, or the position before which to insert. */
  index: number;
};

export const attachmentWithVisualRepair = (attachment: readonly HalfEdge[], repair: VisualAttachmentRepair): HalfEdge[] => {
  const next = attachment.slice();
  const { edgeId, direction } = repair;
  next.splice(repair.index, repair.kind === "reverse" ? 1 : 0, { edgeId, direction });
  return next;
};

export const suggestVisualAttachmentRepairs = (
  diagram: FundamentalDiagram,
  attachment: readonly HalfEdge[],
  selectedGap: VisualAttachmentGap,
  editedFaceId?: string,
): VisualAttachmentRepair[] => {
  const otherOccurrences = diagram.faces.reduce((total, face) =>
    face.id === editedFaceId ? total : total + face.boundary.length, 0);
  const remaining = TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS.maxAttachmentOccurrences - otherOccurrences;
  if (!attachment.length || attachment.length > remaining) return [];

  const inspection = inspectVisualAttachment(diagram, attachment);
  const gap = inspection.gaps.find(({ after, before, kind, endVertex, startVertex }) =>
    after === selectedGap.after && before === selectedGap.before && kind === selectedGap.kind &&
    endVertex === selectedGap.endVertex && startVertex === selectedGap.startVertex);
  if (!gap || inspection.invalidOccurrences.length || inspection.gaps.length > 2) return [];

  const repairs: VisualAttachmentRepair[] = [];
  for (const index of new Set([gap.after, gap.before])) {
    const { edgeId, direction } = attachment[index]!;
    const reversal: VisualAttachmentRepair = { kind: "reverse", index, edgeId, direction: direction === 1 ? -1 : 1 };
    if (inspectVisualAttachment(diagram, attachmentWithVisualRepair(attachment, reversal)).closed) repairs.push(reversal);
  }

  // An insertion changes just the chosen join. Every other join must already match.
  if (inspection.gaps.length === 1 && attachment.length < remaining) {
    const index = gap.kind === "closure" ? attachment.length : gap.before;
    for (const edge of diagram.edges) {
      if (edge.from === gap.endVertex && edge.to === gap.startVertex) {
        repairs.push({ kind: "insert", index, edgeId: edge.id, direction: 1 });
      } else if (edge.to === gap.endVertex && edge.from === gap.startVertex) {
        repairs.push({ kind: "insert", index, edgeId: edge.id, direction: -1 });
      }
    }
  }
  return repairs;
};
