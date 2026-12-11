import { describe, expect, it } from "vitest";
import { emptyVisualDiagram, inspectVisualAttachment } from "./visualCellAuthoring";
import { attachmentWithVisualRepair, suggestVisualAttachmentRepairs } from "./visualAttachmentRepairs";
import type { FundamentalDiagramBoundaryHalfEdge as HalfEdge } from "./types";

const triangle = () => ({
  ...emptyVisualDiagram(),
  edges: [
    { id: "a", from: "v0", to: "v1" },
    { id: "b", from: "v1", to: "v2" },
    { id: "c", from: "v2", to: "v0" },
  ],
});
const word = (...edges: string[]): HalfEdge[] => edges.map((edge) =>
  edge.startsWith("-") ? { edgeId: edge.slice(1), direction: -1 } : { edgeId: edge, direction: 1 });

describe("visual CW attachment repair previews", () => {
  it("reverses the exact signed occurrence and repairs both adjacent joins", () => {
    const diagram = triangle();
    const draft = word("a", "-b", "c");
    const gaps = inspectVisualAttachment(diagram, draft).gaps;
    expect(gaps).toHaveLength(2);
    for (const gap of gaps) {
      const repairs = suggestVisualAttachmentRepairs(diagram, draft, gap);
      expect(repairs).toEqual([{ kind: "reverse", index: 1, edgeId: "b", direction: 1 }]);
      expect(attachmentWithVisualRepair(draft, repairs[0]!)).toEqual(word("a", "b", "c"));
      expect(draft).toEqual(word("a", "-b", "c"));
    }
  });

  it("inserts distinct parallel edges with the signs required at a closing gap", () => {
    const diagram = triangle();
    diagram.edges.push({ id: "parallel", from: "v0", to: "v2" });
    const draft = word("a", "b");
    const [gap] = inspectVisualAttachment(diagram, draft).gaps;
    const repairs = suggestVisualAttachmentRepairs(diagram, draft, gap!);
    expect(repairs).toEqual([
      { kind: "insert", index: 2, edgeId: "c", direction: 1 },
      { kind: "insert", index: 2, edgeId: "parallel", direction: -1 },
    ]);
    for (const repair of repairs) {
      expect(inspectVisualAttachment(diagram, attachmentWithVisualRepair(draft, repair)).closed).toBe(true);
    }
    expect(draft).toEqual(word("a", "b"));
  });

  it("inserts an existing edge at an internal gap and ignores a stale gap on a repaired draft", () => {
    const diagram = triangle();
    const draft = word("a", "c");
    const [gap] = inspectVisualAttachment(diagram, draft).gaps;
    const [repair] = suggestVisualAttachmentRepairs(diagram, draft, gap!);
    expect(repair).toEqual({ kind: "insert", index: 1, edgeId: "b", direction: 1 });
    const closed = attachmentWithVisualRepair(draft, repair!);
    expect(closed).toEqual(word("a", "b", "c"));
    expect(suggestVisualAttachmentRepairs(diagram, closed, gap!)).toEqual([]);
  });

  it("keeps occurrences of a repeated edge distinct and offers only whole-walk repairs", () => {
    const diagram = triangle();
    const draft = word("a", "a");
    const [gap] = inspectVisualAttachment(diagram, draft).gaps;
    const proposed = suggestVisualAttachmentRepairs(diagram, draft, gap!);
    expect(proposed.map(({ kind, index }) => ({ kind, index }))).toEqual([
      { kind: "reverse", index: 0 }, { kind: "reverse", index: 1 },
    ]);
    expect(proposed.map((repair) => attachmentWithVisualRepair(draft, repair))).toEqual([word("-a", "a"), word("a", "-a")]);
    const multipleGaps = word("a", "a", "a");
    const [first] = inspectVisualAttachment(diagram, multipleGaps).gaps;
    expect(suggestVisualAttachmentRepairs(diagram, multipleGaps, first!)).toEqual([]);
  });

  it("counts the insertion toward the total attachment budget while excluding the face being replaced", () => {
    const diagram = triangle();
    const draft = word("a", "b");
    const [gap] = inspectVisualAttachment(diagram, draft).gaps;
    diagram.faces.push({ id: "large", boundary: Array.from({ length: 4094 }, () => word("a")[0]!) });
    expect(suggestVisualAttachmentRepairs(diagram, draft, gap!)).toEqual([]);
    expect(suggestVisualAttachmentRepairs(diagram, draft, gap!, "large")).toEqual([
      { kind: "insert", index: 2, edgeId: "c", direction: 1 },
    ]);
  });
});
