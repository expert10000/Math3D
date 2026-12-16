import { describe, expect, it } from "vitest";
import { compareCocycleDoubleCovers } from "./compareCocycleDoubleCovers";
import { findQuotientWalkGap } from "./core/orderedQuotientWalk";
import { buildFiniteSourceDiagram } from "./finiteSourceAuthoring";
import { buildQuotientPipeline } from "./quotientBuilder";

const parallelEdges = () => buildQuotientPipeline(buildFiniteSourceDiagram({
  kind: "cw", name: "Parallel edges", vertices: "v w", edges: "a v w\nb v w\nc v w", faces: "f: a b^-1",
}));

describe("comparing two covers over one canonical complex", () => {
  it("verifies the single vertex relabeling between different edge assignments", () => {
    const { topologyObject, edgeClassBySource: { a, b, c }, vertexClassBySource: { w } } = parallelEdges();
    const { canonical } = topologyObject;
    expect(compareCocycleDoubleCovers(canonical, [a, b], [c])).toEqual({ kind: "equivalent", flippedVertices: [w] });
    expect(compareCocycleDoubleCovers(canonical, [], [])).toEqual({ kind: "equivalent", flippedVertices: [] });
  });

  it("returns a signed closed walk with different sheet-change parities", () => {
    const { topologyObject, edgeClassBySource: { a, b, c } } = parallelEdges();
    const { canonical } = topologyObject;
    const result = compareCocycleDoubleCovers(canonical, [a, b], []);
    expect(result).toEqual({
      kind: "different", referenceParity: 1, currentParity: 0,
      witness: [{ edgeId: c, direction: 1 }, { edgeId: a, direction: -1 }],
    });
    if (result.kind !== "different") throw new Error("Missing closed walk.");
    expect(findQuotientWalkGap(new Map(canonical.edges.map((edge) => [edge.id, edge])), result.witness)).toBeNull();
  });

  it("validates the reference and the current assignments independently", () => {
    const { topologyObject, edgeClassBySource: { a, b } } = parallelEdges();
    const { canonical } = topologyObject;
    const issue = { kind: "odd-face", faceId: canonical.faces[0]!.id };
    expect(compareCocycleDoubleCovers(canonical, [a], [b]))
      .toEqual({ kind: "invalid-assignment", assignment: "Reference", issue });
    expect(compareCocycleDoubleCovers(canonical, [a, b], [b]))
      .toEqual({ kind: "invalid-assignment", assignment: "Current", issue });
  });

  it("chooses a root per component and keeps loop witnesses to one occurrence", () => {
    const { topologyObject, edgeClassBySource: { a, b }, vertexClassBySource: { w } } = buildQuotientPipeline(buildFiniteSourceDiagram({
      kind: "cw", name: "Separate edge and loop", vertices: "v w x", edges: "a v w\nb x x", faces: "",
    }));
    const { canonical } = topologyObject;
    expect(compareCocycleDoubleCovers(canonical, [a], [])).toEqual({ kind: "equivalent", flippedVertices: [w] });
    expect(compareCocycleDoubleCovers(canonical, [a], [b])).toEqual({
      kind: "different", referenceParity: 0, currentParity: 1, witness: [{ edgeId: b, direction: 1 }],
    });
  });
});
