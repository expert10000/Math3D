import { describe, expect, it } from "vitest";
import { analyzeGraph2DCriticalPoints, analyzeGraph2DIntervals, applyGraph2DAuthoring, createEmptyGraph2DDocument, createGraph2DDocument,
  isGraph2DIntervalAnalysisCurrent, type Graph2DDocument } from "@math3d/core";

const documentFor = (expression: string): Graph2DDocument => {
  const scene = applyGraph2DAuthoring(createEmptyGraph2DDocument("interval:" + expression), { type: "create", draft: {
    label: "f", expression, domain: { min: -10, max: 10, includeMin: true, includeMax: true },
    style: { color: "#2563eb", lineWidth: 2, lineStyle: "solid", visible: true },
  } });
  return createGraph2DDocument({ source: scene.source, display: scene.display, stableKey: "interval:" + expression });
};
const analyze = (expression: string) => analyzeGraph2DIntervals({ document: documentFor(expression),
  objectId: "function_1", interval: { min: -2, max: 2 } });
const at = (result: ReturnType<typeof analyze>, x: number) =>
  result.partitions.find((part) => x > part.min && x < part.max);

describe("Graph2D interval diagnostics", () => {
  it("partitions x² at its minimum and shares the table/overlay identity", () => {
    const document = documentFor("x^2");
    const result = analyzeGraph2DIntervals({ document, objectId: "function_1", interval: { min: -2, max: 2 } });
    expect(at(result, -1)?.monotonicity).toBe("decreasing");
    expect(at(result, 1)?.monotonicity).toBe("increasing");
    expect(at(result, -1)?.concavity).toBe("up");
    expect(at(result, 1)?.concavity).toBe("up");
    expect(result.partitions.every((part) => part.resultId === result.resultId)).toBe(true);
    expect(result.publication.resultId).toBe(result.resultId);
    expect(isGraph2DIntervalAnalysisCurrent(result, document)).toBe(true);
  });

  it("separates concavity at an inflection without inventing an extremum", () => {
    const result = analyze("x^3");
    expect(at(result, -1)?.monotonicity).toBe("increasing");
    expect(at(result, 1)?.monotonicity).toBe("increasing");
    expect(at(result, -1)?.concavity).toBe("down");
    expect(at(result, 1)?.concavity).toBe("up");
  });

  it("isolates an undefined sample as unknown rather than asserting smooth signs", () => {
    const result = analyze("1/x");
    expect(result.invalidSamples).toBeGreaterThan(0);
    expect(at(result, 0)?.monotonicity).toBe("unknown");
    expect(at(result, 0)?.concavity).toBe("unknown");
    expect(at(result, -1)?.monotonicity).toBe("decreasing");
    expect(at(result, 1)?.monotonicity).toBe("decreasing");
  });

  it("does not assign a sign outside the source domain", () => {
    const document = documentFor("x^2");
    const result = analyzeGraph2DIntervals({ document, objectId: "function_1", interval: { min: 11, max: 12 } });
    expect(result.status).toBe("unavailable");
    expect(result.partitions).toHaveLength(0);
  });

  it("keeps distinct branches between off-grid poles in an authored tangent", () => {
    const result = analyze("tan(x)");
    expect(result.invalidSamples).toBe(0);
    expect(result.status).toBe("incomplete");
    for (const pole of [-Math.PI / 2, Math.PI / 2])
      expect(at(result, pole)).toMatchObject({ confidence: "unknown", monotonicity: "unknown" });
    for (const x of [-1.9, -.25, .25, 1.9])
      expect(at(result, x)).toMatchObject({ confidence: "numerical", monotonicity: "increasing" });
  });

  it("withholds smooth branches across a scan that ran out of budget", () => {
    const document = documentFor("x^2");
    const input = { document, objectId: "function_1", interval: { min: -2, max: 2 } };
    const criticalPoints = analyzeGraph2DCriticalPoints({ ...input, maxEvaluations: 4 });
    const result = analyzeGraph2DIntervals({ ...input, criticalPoints });
    expect(result.publication.status).toBe("heuristic");
    expect(result.partitions).toMatchObject([{ min: -2, max: 2, confidence: "unknown" }]);
  });
});
