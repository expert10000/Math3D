import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createGraph2DDocument, parseGraph2DExpression, integrateGraph2DNativeQuadrature, serializeGraph2DDocument } from "@math3d/core";
import { Graph2DNativeQuadratureLab } from "./Graph2DNativeQuadratureLab";
import { Graph2DIntegrationLab } from "./Graph2DIntegrationLab";
const graph = (source: string) => {
  const parsed = parseGraph2DExpression(source, ["x"]); if (!parsed.ok) throw Error("parse");
  return createGraph2DDocument({ stableKey: "mkc03-quadrature", source: { objects: [
    { id: "curve", kind: "explicit-cartesian", label: "Function", domain: { min: 0, max: 4, includeMin: true, includeMax: true },
      expression: { source, variable: "x", ast: parsed.ast } },
  ], variables: [], assumptions: [] } });
};
describe("Graph native quadrature", () => {
  it("uses the authored source and domain without mutating document identity", () => {
    const doc = graph("x^2"), before = serializeGraph2DDocument(doc);
    const r = integrateGraph2DNativeQuadrature(doc, "curve", { method: "adaptive-simpson", lower: 0, upper: 1 });
    expect(r.status).toBe("converged"); expect(r.value).toBeCloseTo(1/3, 12);
    expect(serializeGraph2DDocument(doc)).toEqual(before);
    expect(integrateGraph2DNativeQuadrature(doc, "curve", { method: "simpson", lower: -1, upper: 1 }).reason).toBe("closed-domain-required");
  });
  it("retains Graph dialect and rejects unsupported conversion", () => {
    const r = integrateGraph2DNativeQuadrature(graph("log(x)"), "curve", { method: "adaptive-simpson", lower: 1, upper: 2 });
    expect(r.value).toBeCloseTo((2*Math.log(2)-1)/Math.LN10, 7);
    expect(() => integrateGraph2DNativeQuadrature(graph("sec(x)"), "curve", { method: "simpson", lower: 0, upper: 1 })).toThrow(/native numerical recipe/);
  });
  it("renders native controls and preserves the existing integration tabs", () => {
    const doc = graph("x^2"), object = doc.source.objects[0]!;
    if (object.kind !== "explicit-cartesian") throw Error("fixture");
    const props = { document: doc, object, onPreview: ()=>{} };
    const html = renderToStaticMarkup(<Graph2DNativeQuadratureLab {...props}/>);
    expect(html).toContain("Adaptive Simpson"); expect(html).toContain("Integrate natively"); expect(html).toContain("Absolute tolerance");
    const integration = renderToStaticMarkup(<Graph2DIntegrationLab {...props}/>);
    expect(integration).toContain(">Native quadrature</button>"); expect(integration).toContain(">Improper integral</button>");
  });
});
