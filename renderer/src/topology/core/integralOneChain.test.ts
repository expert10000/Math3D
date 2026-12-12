import { describe, expect, it } from "vitest";
import { buildFiniteSourceDiagram } from "../finiteSourceAuthoring";
import { buildQuotientPipeline } from "../quotientBuilder";
import { checkIntegralOneChain, compareIntegralOneChains, decomposeIntegralOneCycle } from "./integralOneChain";

const cw = (vertices: string, edges: string, faces = "") => {
  const { cellularBoundaryOperators, homology } = buildQuotientPipeline(buildFiniteSourceDiagram({
    kind: "cw", name: "Chain check fixture", vertices, edges, faces,
  }));
  expect(cellularBoundaryOperators.status).toBe("exact");
  expect(homology.status).toBe("exact");
  const integral = homology.value!.integer;
  return { operators: cellularBoundaryOperators.value!, integral, smith: integral.smith.boundary2 };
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

describe("integral H₁ coordinates", () => {
  const fixture = () => cw("v w", "a v v\nb v v\nc w w\nd v w", "t: a b a^-1 b^-1\nf: c c c");
  const trace = (a: string, c: string) => [term("qE0", a), term("qE1", "2"), term("qE2", c)];

  it("uses the displayed free and torsion basis, including a signed reconstruction filling", () => {
    const { operators, integral } = fixture();
    const generators = integral.groups[1].generators;
    expect(generators.map(({ representative }) => representative.coefficients)).toEqual([
      [term("qE1")], [term("qE0")], [term("qE2")],
    ]);
    const coordinates = generators.map((generator, index) => ({ generator, coefficient: ["2", "-1", "2"][index] }));
    expect(decomposeIntegralOneCycle(operators, integral, trace("-1", "-4"))).toEqual({
      coordinates, filling: [term("qF1", "-2")],
    });
    expect(decomposeIntegralOneCycle(operators, integral, trace("-1", "-1"))).toEqual({
      coordinates, filling: [term("qF1", "-1")],
    });
    expect(decomposeIntegralOneCycle(operators, integral, trace("-2", "-4"))?.coordinates.map(({ coefficient }) => coefficient))
      .toEqual(["2", "-2", "2"]);
  });

  it("excludes open chains and unit invariant factors", () => {
    const { operators, integral } = fixture();
    expect(decomposeIntegralOneCycle(operators, integral, [term("qE3")])).toBeNull();
    const disk = cw("v", "a v v", "f: a");
    expect(decomposeIntegralOneCycle(disk.operators, disk.integral, [term("qE0")])).toEqual({
      coordinates: [], filling: [term("qF0")],
    });
  });

  it("withholds coordinates when the published representative does not verify", () => {
    const { operators, integral } = fixture();
    const [h0, h1, h2] = integral.groups;
    const [first, ...others] = h1.generators;
    const incorrect = { ...first!, representative: { degree: 1 as const, coefficients: [term("qE1", "2")] } };
    expect(() => decomposeIntegralOneCycle(operators, {
      ...integral, groups: [h0, { ...h1, generators: [incorrect, ...others] }, h2],
    }, trace("-1", "-4"))).toThrow("H₁ coordinates could not be verified");
  });
});
