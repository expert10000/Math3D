import { describe, expect, it } from "vitest";
import { checkIntegralOneChain } from "./core/integralOneChain";
import { buildFiniteSourceDiagram } from "./finiteSourceAuthoring";
import { buildDiagramFromPolygonWord, parsePolygonWord } from "./polygonWord";
import { projectSourceOneChain } from "./projectSourceOneChain";
import { buildQuotientPipeline } from "./quotientBuilder";
import type { FundamentalDiagram, FundamentalDiagramBoundaryHalfEdge as HalfEdge } from "./types";

const occurrence = (edgeId: string, direction: 1 | -1 = 1): HalfEdge => ({ edgeId, direction });
const setup = (diagram: FundamentalDiagram) => {
  const quotient = buildQuotientPipeline(diagram);
  expect(quotient.cellularBoundaryOperators.status).toBe("exact");
  expect(quotient.homology.status).toBe("exact");
  const project = (trace: HalfEdge[]) => projectSourceOneChain(diagram, quotient, trace);
  const check = (trace: HalfEdge[]) => checkIntegralOneChain(
    quotient.cellularBoundaryOperators.value!, quotient.homology.value!.integer.smith.boundary2, project(trace),
  );
  return { quotient, project, check };
};
const polygon = (word: string) => buildDiagramFromPolygonWord(parsePolygonWord(word));

describe("projection of signed source traces", () => {
  it("uses the authored signs even when both paired sides become the same quotient loop", () => {
    const diagram = polygon("a b a^-1 b^-1");
    const { project, check } = setup(diagram);
    expect(diagram.edges[0]!.from).not.toBe(diagram.edges[0]!.to);
    expect(project([occurrence("e0")])).toEqual([{ cellId: "qE0", coefficient: "1" }]);
    expect(check([occurrence("e0")])).toMatchObject({ kind: "infinite-order" });
    expect(project([occurrence("e0"), occurrence("e2")])).toEqual([]);
    expect(check([occurrence("e0"), occurrence("e2")])).toEqual({ kind: "finite-order", order: "1", filling: [] });
    expect(project([occurrence("e0"), occurrence("e2", -1)])).toEqual([{ cellId: "qE0", coefficient: "2" }]);
  });

  it("projects one or two passes along a projective-plane side with the certified filling", () => {
    const diagram = polygon("a a");
    const { check } = setup(diagram);
    const filling = [{ cellId: "qF0", coefficient: "1" }];
    expect(check([occurrence("e0")])).toEqual({ kind: "finite-order", order: "2", filling });
    expect(check([occurrence("e0"), occurrence("e0")])).toEqual({ kind: "finite-order", order: "1", filling });
    expect(check([occurrence("e0", -1)])).toEqual({ kind: "finite-order", order: "2", filling: [{ cellId: "qF0", coefficient: "-1" }] });
  });

  it("preserves the vertex boundary of a noncycle and rejects inconsistent maps", () => {
    const diagram = buildFiniteSourceDiagram({ kind: "cw", name: "Oriented interval", vertices: "v w", edges: "a v w", faces: "" });
    diagram.edgeOrientations.a = -1;
    const { quotient, project, check } = setup(diagram);
    expect(project([occurrence("a")])).toEqual([{ cellId: "qE0", coefficient: "-1" }]);
    expect(check([occurrence("a")])).toEqual({
      kind: "not-cycle", boundary: [{ cellId: "qV0", coefficient: "-1" }, { cellId: "qV1", coefficient: "1" }],
    });
    expect(() => project([occurrence("missing")])).toThrow("no signed canonical edge");
    expect(() => projectSourceOneChain(
      diagram, { ...quotient, vertexClassBySource: { ...quotient.vertexClassBySource, v: "qV1" } }, [occurrence("a")],
    )).toThrow("disagrees with the canonical endpoint order");
  });
});
