import { describe, expect, it } from "vitest";
import { previewCocycleDoubleCover } from "./cocycleDoubleCover";
import { TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS } from "./core/exactAnalysisBudget";
import { buildFiniteSourceDiagram } from "./finiteSourceAuthoring";
import { buildQuotientPipeline } from "./quotientBuilder";

const base = (faces: string) => buildQuotientPipeline(buildFiniteSourceDiagram({
  kind: "cw", name: "One loop", vertices: "v", edges: "a v v", faces,
}));

const fourfold = () => base("f: a a a a");
const preview = (built: ReturnType<typeof base>, selected: boolean) =>
  previewCocycleDoubleCover(built.topologyObject.canonical, selected ? [built.edgeClassBySource.a] : []);

describe("editable double covers from mod-2 cocycles", () => {
  it("lifts a fourfold loop attachment to a connected two-sheet complex with exact integral homology", () => {
    const source = fourfold();
    const before = JSON.stringify(source.topologyObject);
    const cover = preview(source, true);
    if (cover.kind !== "ready") throw new Error("Missing connected cover.");
    expect([cover.diagram.vertices.length, cover.diagram.edges.length, cover.diagram.faces.length]).toEqual([2, 2, 2]);
    expect(cover.diagram.edges).toMatchObject([
      { id: "e0", from: "v0", to: "v1" },
      { id: "e1", from: "v1", to: "v0" },
    ]);
    expect(cover.diagram.faceBoundaryWords).toEqual({ f0: "e0 e1 e0 e1", f1: "e1 e0 e1 e0" });
    const lifted = buildQuotientPipeline(cover.diagram);
    expect(lifted.cellularBoundaryOperators.value?.chainCondition.holds).toBe(true);
    expect(lifted.homology.status).toBe("exact");
    expect(lifted.homology.value?.integer.groups.map(({ notation }) => notation)).toEqual(["Z", "Z/2Z", "Z"]);
    expect(JSON.stringify(source.topologyObject)).toBe(before);
  });

  it("makes two disjoint copies for the zero assignment", () => {
    const cover = preview(fourfold(), false);
    if (cover.kind !== "ready") throw new Error("Missing zero-assignment cover.");
    expect(cover.diagram.edges).toMatchObject([
      { id: "e0", from: "v0", to: "v0" },
      { id: "e1", from: "v1", to: "v1" },
    ]);
    expect(cover.diagram.faceBoundaryWords).toEqual({ f0: "e0 e0 e0 e0", f1: "e1 e1 e1 e1" });
    const lifted = buildQuotientPipeline(cover.diagram);
    expect(lifted.homology.value?.integer.groups.map(({ notation }) => notation)).toEqual(["Z^2", "Z/4Z ⊕ Z/4Z", "0"]);
  });

  it("uses the sheet at the positive edge start when reversing a traversal", () => {
    const cover = preview(base("f: a^-1 a a^-1 a"), true);
    if (cover.kind !== "ready") throw new Error("Missing signed cover.");
    expect(cover.diagram.faceBoundaryWords).toEqual({ f0: "e1^-1 e1 e1^-1 e1", f1: "e0^-1 e0 e0^-1 e0" });
  });

  it("withholds the whole cover for an odd face and identifies its canonical ID", () => {
    const source = base("f: a a\ng: a^-1");
    expect(preview(source, true)).toEqual({
      kind: "odd-face", faceId: source.topologyObject.canonical.faces[1]!.id,
    });
  });

  it("withholds unknown selections, an open source face, and covers above the existing limits", () => {
    const source = buildQuotientPipeline(buildFiniteSourceDiagram({
      kind: "cw", name: "Nonloop", vertices: "v w", edges: "a v w\nb w v", faces: "f: a b",
    }));
    const { canonical } = source.topologyObject;
    expect(previewCocycleDoubleCover(canonical, ["stale"])).toMatchObject({ kind: "unavailable", reason: expect.stringContaining("Unknown canonical edge") });
    const [face] = canonical.faces;
    expect(previewCocycleDoubleCover({ ...canonical, faces: [{ ...face, attachment: face.attachment.slice(0, 1) }] }, []))
      .toMatchObject({ kind: "unavailable", reason: expect.stringContaining("closed signed boundary") });
    const { maxChainDimension, maxAttachmentOccurrences } = TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS;
    for (const oversized of [
      { ...canonical, vertices: Array(maxChainDimension / 2 + 1).fill(canonical.vertices[0]) },
      { ...canonical, faces: [{ ...face, attachment: Array(maxAttachmentOccurrences / 2 + 1).fill(face.attachment[0]) }] },
    ]) {
      expect(previewCocycleDoubleCover(oversized, [])).toMatchObject({ kind: "unavailable", reason: expect.stringContaining("exact limits") });
    }
  });
});
