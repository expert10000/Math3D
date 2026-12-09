import { describe, expect, it } from "vitest";
import { analyzeCanonicalTopologyObject } from "./analysisPipeline";
import { createTopologyObjectFromCWComplex } from "./canonicalize";
import { TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS } from "./exactAnalysisBudget";
import { smithNormalForm, TopologyExactAnalysisLimitError, TOPOLOGY_SNF_LIMITS } from "./smithNormalForm";

const loopComplex = (count: number, occurrences = 0) => createTopologyObjectFromCWComplex({
  id: "budget-graph", name: "Budget graph", vertices: [{ id: "v" }],
  edges: Array.from({ length: count }, (_, index) => ({ id: `e${index}`, endpoints: ["v", "v"] })),
  faces: occurrences ? [{ id: "f", attachment: Array.from({ length: occurrences }, () => ({ edgeId: "e0", direction: 1 })) }] : [],
});

describe("synchronous exact topology budgets", () => {
  it.each(["cells", "attachments"])("withholds expensive %s before publishing dense matrices or partial answers", (kind) => {
    const object = kind === "cells"
      ? loopComplex(TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS.maxChainDimension + 1)
      : loopComplex(1, TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS.maxAttachmentOccurrences + 1);
    const before = JSON.stringify(object);
    const result = analyzeCanonicalTopologyObject(object);
    expect(result.cellularBoundaryOperators.status).toBe("unsupported");
    expect(result.cellularBoundaryOperators.diagnostics[0]?.code).toBe("exact-analysis/synchronous-budget");
    expect(result.cellularBoundaryOperators.value).toBeUndefined();
    expect(result.homology.status).toBe("unsupported");
    expect(result.fundamentalGroup.status).toBe("unsupported");
    expect(result.surfaceClassification.value).toBeUndefined();
    expect(JSON.stringify(object)).toBe(before);
  });

  it("retains exact results at the chain-dimension limit", () => {
    const result = analyzeCanonicalTopologyObject(loopComplex(TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS.maxChainDimension));
    expect(result.homology.status).toBe("exact");
    expect(result.homology.value?.integer.groups[1].bettiNumber).toBe(256);
    expect(result.homology.value?.mod2.groups[1].dimension).toBe(256);
  });

  it("bounds reduction operations, dimensions and integer growth without mutating input", () => {
    const matrix = [[2n, 3n], [5n, 7n]];
    expect(() => smithNormalForm(matrix, 2, 1)).toThrow(TopologyExactAnalysisLimitError);
    expect(matrix).toEqual([[2n, 3n], [5n, 7n]]);
    expect(() => smithNormalForm([], TOPOLOGY_SNF_LIMITS.maxDimension + 1)).toThrow(TopologyExactAnalysisLimitError);
    expect(() => smithNormalForm([[1n << BigInt(TOPOLOGY_SNF_LIMITS.maxIntegerBits)]])).toThrow(TopologyExactAnalysisLimitError);
  });

  it("keeps independent mod-2 representatives when boundaries are dependent", () => {
    const object = loopComplex(4);
    if (object.source.kind !== "cw-complex") throw new Error("Expected CW source");
    const source = structuredClone(object.source.value);
    source.faces = [[0, 1], [1, 2], [0, 2]].map((indices, index) => ({
      id: `f${index}`, attachment: indices.map((edge) => ({ edgeId: `e${edge}`, direction: 1 })),
    }));
    const analysis = analyzeCanonicalTopologyObject(createTopologyObjectFromCWComplex(source));
    expect(analysis.homology.value?.integer.groups[1].notation).toBe("Z ⊕ Z/2Z");
    const mod2 = analysis.homology.value!.mod2.groups;
    expect(mod2.map((group) => group.dimension)).toEqual([1, 2, 1]);
    const masks = mod2[1].generators.map((generator) => generator.representative.coefficients.reduce(
      (mask, { cellId }) => mask ^ (1 << Number(cellId.slice(1))), 0
    ));
    const boundarySpan = new Set([0, 0b0011, 0b0110, 0b0101]);
    const fullSpan = new Set([...boundarySpan].flatMap((mask) => [mask, mask ^ masks[0]!, mask ^ masks[1]!, mask ^ masks[0]! ^ masks[1]!]));
    expect(fullSpan.size).toBe(16);
  });
});
