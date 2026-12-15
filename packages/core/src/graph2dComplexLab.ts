import { complexAnalysisSourceHash, createComplexAnalysisDocument, type ComplexAnalysisDocument,
  type ComplexAnalysisStructuralSource } from "./complexAnalysisDocument";
import { parseComplexExpressionAst } from "./complexExpressionAst";

export type GraphComplexLabBranch = "none" | "sqrt" | "log";
export type GraphComplexLabRecipe = {
  expression: string;
  branch: GraphComplexLabBranch;
  unitCircle?: boolean;
};

/** Reuse the native complex AST and keep a reviewed Graph contour's origin and refresh checks. */
export function createGraphComplexLabDocument(recipe: GraphComplexLabRecipe, contour?: ComplexAnalysisDocument): ComplexAnalysisDocument {
  const expression = recipe.expression.trim();
  const parsed = parseComplexExpressionAst(expression, ["z"]);
  if (!parsed.ast) throw new TypeError(parsed.error?.message ?? "Enter a complex function in z.");
  if (!["none", "sqrt", "log"].includes(recipe.branch)) throw new TypeError("Select a supported branch model.");
  const graphSource = contour?.provenance.graphSource;
  if (contour && (!graphSource || graphSource.targetStructuralHash !== contour.identity.structuralHash))
    throw new TypeError("A current reviewed Graph contour is required.");
  const branch = recipe.branch;
  const source: ComplexAnalysisStructuralSource = {
    function: { sourceText: expression, normalizedAst: parsed.ast, astVersion: 1, allowedVariables: ["z"] },
    parameters: [], assumptions: [],
    domain: contour?.domain ?? { re: { min: -3, max: 3 }, im: { min: -3, max: 3 }, exclusions: [] },
    sampling: contour?.sampling ?? { strategy: "uniform-grid", columns: 64, rows: 64, maximumSamples: 4096, tolerance: 1e-8 },
    contours: contour?.contours ?? (recipe.unitCircle ? [{
      contourId: "complex-lab-unit-circle", kind: "circle",
      center: { re: 0, im: 0 }, radius: 1, innerRadius: null, points: [], closed: true, winding: 1,
    }] : []),
    branchPolicy: { profile: branch, cut: { kind: "principal", angleRadians: null, points: [] },
      includeInfinity: branch !== "none", sheetCount: branch === "sqrt" ? 2 : branch === "log" ? 5 : 1, activeSheet: 0 },
    covering: null, mobius: null,
  };
  return createComplexAnalysisDocument(source, {
    stableKey: { lab: "graph-complex", contourId: contour?.identity.id ?? null, expression, branch, unitCircle: !contour && !!recipe.unitCircle },
    ...(contour && graphSource ? { provenance: { ...contour.provenance,
      graphSource: { ...graphSource, targetStructuralHash: complexAnalysisSourceHash(source) } } } : {}),
  });
}
