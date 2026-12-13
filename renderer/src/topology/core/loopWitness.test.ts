import { describe, expect, it } from "vitest";
import { buildFiniteSourceDiagram } from "../finiteSourceAuthoring";
import { TOPOLOGY_PRESET_BY_ID } from "../presets";
import { projectSourceEdgeOccurrences, projectSourceOneChain } from "../projectSourceOneChain";
import { buildQuotientPipeline } from "../quotientBuilder";
import type { FundamentalDiagram, FundamentalDiagramBoundaryHalfEdge as HalfEdge } from "../types";
import { findLoopWitness, formatLoopWitnessPermutation } from "./loopWitness";

const edge = (edgeId: string, direction: 1 | -1 = 1): HalfEdge => ({ edgeId, direction });
const preset = (id: string) => TOPOLOGY_PRESET_BY_ID.get(id)!.buildDiagram();
const commutator = [edge("e0"), edge("e1"), edge("e0", -1), edge("e1", -1)];
const inputs = (diagram: FundamentalDiagram, trace: HalfEdge[]) => {
  const build = buildQuotientPipeline(diagram);
  expect(build.fundamentalGroup.status).toBe("exact");
  return {
    edges: build.topologyObject.canonical.edges,
    trace: projectSourceEdgeOccurrences(diagram, build, trace),
    presentation: build.fundamentalGroup.value!,
  };
};

describe("ordered loop witnesses in S₃", () => {
  it("finds a nonidentity 3-cycle for the homologically zero Klein commutator", () => {
    const diagram = preset("klein_bottle_square");
    const build = buildQuotientPipeline(diagram);
    expect(projectSourceOneChain(diagram, build, commutator)).toEqual([]);
    const result = findLoopWitness(inputs(diagram, commutator));
    expect(result).toEqual({
      kind: "witness", word: "g1 g2 g1⁻¹ g2⁻¹", loopImage: [2, 3, 1],
      generatorImages: [
        { symbol: "g1", edgeId: "qE0", image: [2, 1, 3] },
        { symbol: "g2", edgeId: "qE1", image: [2, 3, 1] },
      ],
      verifiedFaces: ["qF0"],
    });
    expect(formatLoopWitnessPermutation([2, 3, 1])).toBe("(1 2 3)");
  });

  it("is inconclusive for b to the sixth power, the signed Klein face word, and the Torus commutator", () => {
    const klein = preset("klein_bottle_square");
    for (const [diagram, trace] of [
      [klein, Array.from({ length: 6 }, () => edge("e1"))],
      [klein, ["e0", "e1", "e2", "e3"].map((id) => edge(id))],
      [preset("torus_square"), commutator],
    ] as const) {
      expect(findLoopWitness(inputs(diagram, trace))).toMatchObject({ kind: "inconclusive", assignments: 36 });
    }
  });

  it("requires every face relation to hold", () => {
    const diagram = buildFiniteSourceDiagram({
      kind: "cw", name: "Klein relation with b² = 1", vertices: "v", edges: "a v v\nb v v", faces: "f: a b a^-1 b\ng: b b",
    });
    const trace = [edge("a"), edge("b"), edge("a", -1), edge("b", -1)];
    expect(findLoopWitness(inputs(diagram, trace))).toMatchObject({ kind: "inconclusive", assignments: 36 });
  });

  it("locates a broken join or closing gap and collapses tree traversals only after checking contiguity", () => {
    const diagram = buildFiniteSourceDiagram({ kind: "cw", name: "Two loops and a bridge", vertices: "v w", edges: "a v v\nb w w\nc v w", faces: "" });
    expect(findLoopWitness(inputs(diagram, [edge("a"), edge("b")]))).toEqual({
      kind: "broken-walk", after: 1, before: 2, end: "qV0", start: "qV1", closing: false,
    });
    expect(findLoopWitness(inputs(diagram, [edge("c")]))).toEqual({
      kind: "broken-walk", after: 1, before: 1, end: "qV1", start: "qV0", closing: true,
    });
    expect(findLoopWitness(inputs(diagram, [edge("c"), edge("b"), edge("c", -1)]))).toMatchObject({
      kind: "witness", word: "g2",
    });
  });
});
