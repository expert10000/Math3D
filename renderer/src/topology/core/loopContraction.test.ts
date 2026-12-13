import { describe, expect, it } from "vitest";
import { buildFiniteSourceDiagram } from "../finiteSourceAuthoring";
import { TOPOLOGY_PRESET_BY_ID } from "../presets";
import { projectSourceEdgeOccurrences } from "../projectSourceOneChain";
import { buildQuotientPipeline } from "../quotientBuilder";
import type { FundamentalDiagram, FundamentalDiagramBoundaryHalfEdge as HalfEdge } from "../types";
import { findLoopContraction, replayLoopContraction } from "./loopContraction";

const edge = (edgeId: string, direction: 1 | -1 = 1): HalfEdge => ({ edgeId, direction });
const input = (diagram: FundamentalDiagram, trace: HalfEdge[]) => {
  const build = buildQuotientPipeline(diagram);
  return {
    edges: build.topologyObject.canonical.edges,
    faces: build.topologyObject.canonical.faces,
    trace: projectSourceEdgeOccurrences(diagram, build, trace),
  };
};
const disk = () => buildFiniteSourceDiagram({
  kind: "cw", name: "Two-triangle disk", vertices: "v0 v1 v2 v3",
  edges: "a v0 v1\nb v1 v2\nc v2 v3\nd v3 v0\nx v0 v2", faces: "left: a b x^-1\nright: x c d",
});

describe("verified length-decreasing loop contractions", () => {
  it("uses both signed faces to contract the disk's outer edge walk", () => {
    const request = input(disk(), ["a", "b", "c", "d"].map((id) => edge(id)));
    const before = JSON.stringify(request);
    const proof = findLoopContraction(request);
    expect(proof).toMatchObject({
      kind: "contraction", steps: [
        { kind: "face", faceId: "qF0", before: request.trace, after: ["qE4", "qE2", "qE3"].map((id) => edge(id)) },
        { kind: "face", faceId: "qF1", before: ["qE4", "qE2", "qE3"].map((id) => edge(id)), after: [] },
      ],
    });
    expect(JSON.stringify(request)).toBe(before);
    if (proof.kind !== "contraction") throw new Error("Missing disk proof.");
    expect(replayLoopContraction(request, proof.steps)).toEqual(proof.steps);
    expect(() => replayLoopContraction(request, proof.steps.slice(0, 1))).toThrow("empty walk");
    const first = proof.steps[0]!;
    if (first.kind !== "face") throw new Error("Missing disk face move.");
    expect(() => replayLoopContraction(request, [{ ...first, direction: -1 }, ...proof.steps.slice(1)])).toThrow("signed trace");
  });

  it("replays the reverse orientation of a face and verifies immediate backtracks", () => {
    expect(findLoopContraction(input(disk(), [edge("d", -1), edge("c", -1), edge("x", -1)]))).toMatchObject({
      kind: "contraction", steps: [{ kind: "face", faceId: "qF1", direction: -1, after: [] }],
    });
    expect(findLoopContraction(input(disk(), [edge("a"), edge("a", -1)]))).toMatchObject({
      kind: "contraction", steps: [{ kind: "backtrack", at: 0, after: [] }],
    });
  });

  it("withholds a contraction for the Klein commutator and for a broken walk", () => {
    const klein = TOPOLOGY_PRESET_BY_ID.get("klein_bottle_square")!.buildDiagram();
    expect(findLoopContraction(input(klein, [edge("e0"), edge("e1"), edge("e0", -1), edge("e1", -1)])))
      .toMatchObject({ kind: "inconclusive" });
    expect(findLoopContraction(input(disk(), [edge("a"), edge("c")]))).toEqual({
      kind: "broken-walk", after: 1, before: 2, end: "qV1", start: "qV2", closing: false,
    });
  });
});
