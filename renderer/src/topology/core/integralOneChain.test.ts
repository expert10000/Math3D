import { describe, expect, it } from "vitest";
import { buildFiniteSourceDiagram } from "../finiteSourceAuthoring";
import { buildQuotientPipeline } from "../quotientBuilder";
import { checkIntegralOneChain, compareIntegralOneChains } from "./integralOneChain";

const cw = (vertices: string, edges: string, faces = "") => {
  const { cellularBoundaryOperators, homology } = buildQuotientPipeline(buildFiniteSourceDiagram({
    kind: "cw", name: "Chain check fixture", vertices, edges, faces,
  }));
  expect(cellularBoundaryOperators.status).toBe("exact");
  expect(homology.status).toBe("exact");
  return { operators: cellularBoundaryOperators.value!, smith: homology.value!.integer.smith.boundary2 };
};
const term = (cellId: string, coefficient = "1") => ({ cellId, coefficient });

describe("integral one-chain checks", () => {
  it("finds the least bounding multiple and a signed filling in the original face basis", () => {
    const { operators, smith } = cw("v", "a v v\nb v v", "f2: a a\nf3: b b b");
    const check = (a: string, b: string) => checkIntegralOneChain(operators, smith, [term("qE0", a), term("qE1", b)]);
    expect(smith.diagonal).toEqual(["1", "6"]);
    expect(check("1", "1")).toEqual({ kind: "finite-order", order: "6", filling: [term("qF0", "3"), term("qF1", "2")] });
    expect(check("6", "6")).toEqual({ kind: "finite-order", order: "1", filling: [term("qF0", "3"), term("qF1", "2")] });
    expect(check("-1", "0")).toEqual({ kind: "finite-order", order: "2", filling: [term("qF0", "-1")] });
    expect(check("0", "2")).toEqual({ kind: "finite-order", order: "3", filling: [term("qF1", "2")] });
    expect(check("0", "0")).toEqual({ kind: "finite-order", order: "1", filling: [] });
  });

  it("returns the exact signed vertex boundary of a noncycle", () => {
    const { operators, smith } = cw("v w", "a v w");
    expect(checkIntegralOneChain(operators, smith, [term("qE0", "-2")])).toEqual({
      kind: "not-cycle", boundary: [term("qV0", "2"), term("qV1", "-2")],
    });
  });

  it("certifies infinite order on a circle and when other chains do bound", () => {
    const circle = cw("v", "a v v");
    expect(checkIntegralOneChain(circle.operators, circle.smith, [term("qE0")])).toEqual({
      kind: "infinite-order", evaluation: "1", cocycle: [term("qE0")],
    });
    const mixed = cw("v", "a v v\nb v v", "f: a a b b");
    const result = checkIntegralOneChain(mixed.operators, mixed.smith, [term("qE0")]);
    expect(result.kind).toBe("infinite-order");
    if (result.kind !== "infinite-order") return;
    const weights = new Map(result.cocycle.map(({ cellId, coefficient }) => [cellId, BigInt(coefficient)]));
    expect((weights.get("qE0") ?? 0n) + (weights.get("qE1") ?? 0n)).toBe(0n);
    expect(weights.get("qE0")).toBe(BigInt(result.evaluation));
    expect(result.evaluation).not.toBe("0");
  });

  it("rejects malformed or oversized coefficients and withholds an unverifiable filling", () => {
    const { operators, smith } = cw("v", "a v v", "f: a a a");
    expect(() => checkIntegralOneChain(operators, smith, [term("unknown")])).toThrow("Unknown canonical edge");
    expect(() => checkIntegralOneChain(operators, smith, [term("qE0", "1.5")])).toThrow("signed integer");
    expect(() => checkIntegralOneChain(operators, smith, [term("qE0", "9".repeat(1235))])).toThrow("exact integer limit");
    expect(() => checkIntegralOneChain(operators, { ...smith, rightTransform: [["0"]] }, [term("qE0")])).toThrow("filling could not be verified");
  });

  it("compares oriented annulus cycles and shows the filling or an obstruction", () => {
    const { operators, smith } = cw("v w", "a v v\nb w w\nc v w", "f: a c b^-1 c^-1");
    const a = [term("qE0")];
    expect(compareIntegralOneChains(operators, smith, a, [term("qE1")])).toEqual({
      kind: "compared", sameClass: true, difference: [term("qE0"), term("qE1", "-1")],
      evidence: { kind: "finite-order", order: "1", filling: [term("qF0")] },
    });
    expect(compareIntegralOneChains(operators, smith, a, [term("qE1", "-1")])).toEqual({
      kind: "compared", sameClass: false, difference: [term("qE0"), term("qE1")],
      evidence: { kind: "infinite-order", evaluation: "2", cocycle: [term("qE0"), term("qE1")] },
    });
  });

  it("requires both traces to be cycles even if their boundaries cancel in the difference", () => {
    const { operators, smith } = cw("v w", "a v w");
    const connector = [term("qE0")];
    const boundary = [term("qV0", "-1"), term("qV1")];
    expect(compareIntegralOneChains(operators, smith, connector, connector)).toEqual({
      kind: "open-input", currentBoundary: boundary, referenceBoundary: boundary,
    });
  });
});
