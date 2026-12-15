import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createGraph2DDocument, parseGraph2DExpression, solveGraph2DNativeRoot, serializeGraph2DDocument } from "@math3d/core";
import { Graph2DNativeRootLab } from "./Graph2DNativeRootLab";
import { Graph2DCalculusExplorer } from "./Graph2DCalculusExplorer";
const graph = (source: string) => {
  const parsed = parseGraph2DExpression(source, ["x"]); if (!parsed.ok) throw Error("parse");
  return createGraph2DDocument({ stableKey: "mkc02-root", source: { objects: [
    { id: "curve", kind: "explicit-cartesian", label: "Function", domain: { min: 0, max: 4, includeMin: true, includeMax: true },
      expression: { source, variable: "x", ast: parsed.ast } },
  ], variables: [], assumptions: [] } });
};
describe("Graph native root explorer", () => {
  it("uses the saved expression and domain without mutating document identity", () => {
    const doc = graph("x^2-2"), before = serializeGraph2DDocument(doc);
    const r = solveGraph2DNativeRoot(doc, "curve", { method: "hybrid", bracket: [0, 3] });
    expect(r.status).toBe("converged"); expect(r.root!.x).toBeCloseTo(Math.sqrt(2), 9);
    expect(serializeGraph2DDocument(doc)).toEqual(before);
    expect(solveGraph2DNativeRoot(doc, "curve", { method: "bisection", bracket: [-1, 3] })).toMatchObject({ status: "failed", reason: "invalid-bracket" });
  });
  it("preserves Graph's log10 dialect and explicitly rejects unsupported native conversions", () => {
    const result = solveGraph2DNativeRoot(graph("log(x)"), "curve", { method: "bisection", bracket: [.5, 2] });
    expect(result.status).toBe("converged"); expect(result.root!.x).toBeCloseTo(1, 8);
    expect(() => solveGraph2DNativeRoot(graph("sec(x)"), "curve", { method: "newton", x0: 1 })).toThrow(/native numerical recipe/);
  });
  it("renders a Roots lab in the existing calculus explorer", () => {
    const doc = graph("x^2-2"), object = doc.source.objects[0]!;
    if (object.kind !== "explicit-cartesian") throw Error("fixture");
    const html = renderToStaticMarkup(<Graph2DNativeRootLab document={doc} object={object} onPreview={()=>{}}/>);
    expect(html).toContain("Safeguarded hybrid"); expect(html).toContain("Find root"); expect(html).toContain("Residual tolerance");
    const explorer = renderToStaticMarkup(<Graph2DCalculusExplorer document={doc} onPreview={()=>{}} onClose={()=>{}}/>);
    expect(explorer).toContain(">Roots</button>");
  });
});
