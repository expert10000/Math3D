import {
  createAnalysisResultEnvelope,
  structuralHash,
  type AnalysisResultEnvelope,
  type ComplexAnalysisDocument,
  type ComplexExpressionAst,
  type ComplexPoint,
  type ScientificSourceGeneration,
} from "@math3d/core";
import { add, C, isFiniteC } from "./complex";
import { complexContourPreflight, createComplexContourBudget, integrateComplexPath, estimateComplexPathWinding, selectComplexContours } from "./complexContourAnalysis";
import { compileComplexExpressionAstPreview } from "./complexExpr";

export const COMPLEX_EXACT_MVP_VERSION = "complex-exact-residue-contour@2" as const;

export type ExactComplexFeature = Readonly<{
  point: string;
  classification: "pole" | "removable";
  order: number;
  residue: string;
}>;
export type ExactSeriesTerm = Readonly<{ power: number; coefficient: string }>;
export type ComplexExactMvpAnalysis = Readonly<{
  symbolic: AnalysisResultEnvelope;
  contour: AnalysisResultEnvelope;
}>;

const sourceOf = (document: ComplexAnalysisDocument): ScientificSourceGeneration => ({
  documentId: document.identity.id,
  revision: document.identity.revision,
  structuralHash: document.identity.structuralHash,
  generation: document.identity.revision,
});
const normalizedSource = (source: string) => source.toLowerCase().replace(/^f\s*\(\s*z\s*\)\s*=\s*/, "").replace(/^w\s*=\s*/, "").replace(/\s+/g, "");

const cloneAst = (ast: ComplexExpressionAst): ComplexExpressionAst => JSON.parse(JSON.stringify(ast)) as ComplexExpressionAst;
const number = (value: number): ComplexExpressionAst => ({ type: "number", value });
const binary = (operator: "+" | "-" | "*" | "/" | "^", left: ComplexExpressionAst, right: ComplexExpressionAst): ComplexExpressionAst => ({ type: "binary", operator, left, right });

export const differentiateComplexAst = (ast: ComplexExpressionAst): ComplexExpressionAst => {
  switch (ast.type) {
    case "number": case "constant": return number(0);
    case "variable": return number(ast.name === "z" ? 1 : 0);
    case "unary": return { type: "unary", operator: "-", argument: differentiateComplexAst(ast.argument) };
    case "binary": {
      const left = cloneAst(ast.left);
      const right = cloneAst(ast.right);
      const dl = differentiateComplexAst(ast.left);
      const dr = differentiateComplexAst(ast.right);
      if (ast.operator === "+" || ast.operator === "-") return binary(ast.operator, dl, dr);
      if (ast.operator === "*") return binary("+", binary("*", dl, right), binary("*", left, dr));
      if (ast.operator === "/") return binary("/", binary("-", binary("*", dl, right), binary("*", left, dr)), binary("^", cloneAst(ast.right), number(2)));
      if (ast.right.type === "number") return binary("*", binary("*", number(ast.right.value), binary("^", left, number(ast.right.value - 1))), dl);
      throw new TypeError("Exact differentiation of a variable complex exponent is outside the C08 MVP.");
    }
    case "call": {
      const argument = cloneAst(ast.argument);
      const derivative = differentiateComplexAst(ast.argument);
      if (ast.name === "sin") return binary("*", { type: "call", name: "cos", argument }, derivative);
      if (ast.name === "cos") return binary("*", { type: "unary", operator: "-", argument: { type: "call", name: "sin", argument } }, derivative);
      if (ast.name === "tan") return binary("/", derivative, binary("^", { type: "call", name: "cos", argument }, number(2)));
      if (ast.name === "exp") return binary("*", { type: "call", name: "exp", argument }, derivative);
      if (ast.name === "log") return binary("/", derivative, argument);
      if (ast.name === "sqrt") return binary("/", derivative, binary("*", number(2), { type: "call", name: "sqrt", argument }));
      throw new TypeError("abs is not holomorphic and has no Complex derivative in this Analyze layer.");
    }
  }
};

const profileFor = (document: ComplexAnalysisDocument, order: number) => {
  const source = normalizedSource(document.function.sourceText);
  if (source === "1/z") return {
    name: "reciprocal", derivative: "-1/z^2", classification: "meromorphic",
    features: [{ point: "0", classification: "pole", order: 1, residue: "1" }] as ExactComplexFeature[],
    series: [{ power: -1, coefficient: "1" }] as ExactSeriesTerm[],
  };
  if (["1/(z^2+1)", "1/(1+z^2)"].includes(source)) return {
    name: "paired-simple-poles", derivative: "-2*z/(z^2+1)^2", classification: "meromorphic",
    features: [
      { point: "i", classification: "pole", order: 1, residue: "-i/2" },
      { point: "-i", classification: "pole", order: 1, residue: "i/2" },
    ] as ExactComplexFeature[],
    series: Array.from({ length: Math.ceil(order / 2) }, (_, index) => ({ power: index * 2, coefficient: index % 2 ? "-1" : "1" })) as ExactSeriesTerm[],
  };
  if (["sin(z)/z", "sin(z)*(1/z)"].includes(source)) return {
    name: "sinc", derivative: "(z*cos(z)-sin(z))/z^2", classification: "entire-after-removable-extension",
    features: [{ point: "0", classification: "removable", order: 1, residue: "0" }] as ExactComplexFeature[],
    series: [
      { power: 0, coefficient: "1" }, { power: 2, coefficient: "-1/6" },
      { power: 4, coefficient: "1/120" }, { power: 6, coefficient: "-1/5040" },
    ].filter((term) => term.power < order) as ExactSeriesTerm[],
  };
  if (source === "exp(z)") return {
    name: "exponential", derivative: "exp(z)", classification: "entire", features: [] as ExactComplexFeature[],
    series: ["1", "1", "1/2", "1/6", "1/24", "1/120", "1/720", "1/5040"].slice(0, order).map((coefficient, power) => ({ power, coefficient })) as ExactSeriesTerm[],
  };
  return null;
};

export const analyzeComplexExactMvp = (args: { document: ComplexAnalysisDocument; contourIds?: readonly string[]; expansionPoint?: ComplexPoint; seriesOrder?: number; tolerance?: number; now?: number }): ComplexExactMvpAnalysis => {
  const seriesOrder = Math.max(1, Math.min(8, Math.round(args.seriesOrder ?? 6)));
  const profile = profileFor(args.document, seriesOrder);
  const source = sourceOf(args.document);
  const expansionPoint = args.expansionPoint ?? { re: 0, im: 0 };
  const seriesSupported = !!profile && expansionPoint.re === 0 && expansionPoint.im === 0;
  const started = args.now ?? performance.now();
  let derivativeAst: ComplexExpressionAst | null = null;
  let derivativeError: string | null = null;
  try { derivativeAst = differentiateComplexAst(args.document.function.normalizedAst); }
  catch (error) { derivativeError = String((error as Error).message ?? error); }
  const exactStatus = profile && derivativeAst ? "exact" : "unsupported";
  const symbolic = createAnalysisResultEnvelope({
    resultId: `complex-exact:${args.document.identity.revision}:${args.document.identity.structuralHash.slice(-12)}:${structuralHash({ expansionPoint, seriesOrder }).slice(-12)}`,
    status: exactStatus,
    provenance: {
      source,
      operation: { type: "complex.exact-residue-series", algorithm: "normalized AST differentiation with reviewed exact profiles", algorithmVersion: COMPLEX_EXACT_MVP_VERSION, parameters: { expansionPoint, seriesOrder } },
      engine: { name: "Math3D exact Complex kernel", version: "1.0.0" }, elapsedMs: Math.max(0, (args.now ?? performance.now()) - started),
    },
    summary: {
      evidence: exactStatus === "exact" ? "exact-reviewed-profile" : "unsupported",
      profile: profile?.name ?? "unrecognized",
      classification: profile?.classification ?? "unknown",
      derivative: profile?.derivative ?? "unavailable",
      derivativeAstAvailable: derivativeAst !== null,
      singularities: profile?.features ?? [],
      seriesCenter: expansionPoint,
      seriesStatus: seriesSupported ? "exact" : "unsupported",
      series: seriesSupported ? profile!.series : [],
    },
    warnings: [
      ...(!profile ? ["Exact singularity/residue/series inspection is not available for this expression in the C08 MVP."] : []),
      ...(profile && !seriesSupported ? ["Exact local series is supported only at expansion point 0 for the reviewed profiles. Derivative and singularity results remain valid."] : []),
    ],
    diagnostics: derivativeError ? [{ code: "complex.exact-derivative-unsupported", severity: "warning", message: derivativeError }] : [{ code: "complex.exact-profile", severity: "info", message: "Exact output comes from a reviewed normalized-expression profile." }],
    artifacts: [],
  });

  const compiled = compileComplexExpressionAstPreview(args.document.function.normalizedAst, args.document.function.allowedVariables);
  if (!compiled.fn) throw new TypeError(compiled.error?.message ?? "Complex contour evaluator is unavailable.");
  const evaluate = (point: ComplexPoint) => compiled.fn!({ z: C(point.re, point.im), u: point.re, v: point.im });
  const tolerance = args.tolerance ?? Math.max(1e-10, args.document.sampling.tolerance);
  const records = selectComplexContours(args.document, args.contourIds);
  const contourIds = records.map(record => record.contourId);
  const preflight = complexContourPreflight(args.document, records), budget = createComplexContourBudget();
  let integral = C(), errorEstimate = 0, complete = records.length > 0;
  let argumentPrinciple = 0, argumentContours = 0;
  for (let i = 0; i < records.length; i++) {
    const contour = records[i]!, path = preflight.paths[i]!;
    const result = integrateComplexPath(path, evaluate, tolerance / records.length, budget);
    if (result.value && result.error != null) { integral = add(integral, result.value); errorEstimate += result.error; }
    else complete = false;
    const winding = contour.closed && preflight.holomorphic && !preflight.branchCutCrossings && !preflight.nearPole ? estimateComplexPathWinding(path, evaluate) : null;
    if (winding != null) { argumentPrinciple += winding; argumentContours++; }
  }
  const roundedArgument = Math.round(argumentPrinciple);
  const argumentQualified = argumentContours > 0 && argumentContours === records.length;
  const argumentResidual = argumentQualified ? Math.abs(argumentPrinciple - roundedArgument) : null;
  const finiteAggregate = isFiniteC(integral) && Number.isFinite(errorEstimate);
  const integralQualified = complete && finiteAggregate && !preflight.branchCutCrossings && !preflight.nearPole;
  const contourStatus = integralQualified ? "numerical" : "unsupported";
  const contour = createAnalysisResultEnvelope({
    resultId: `complex-adaptive-contour:${args.document.identity.revision}:${args.document.identity.structuralHash.slice(-12)}:${structuralHash({ tolerance, contourIds }).slice(-12)}`,
    status: contourStatus,
    provenance: {
      source,
      operation: { type: "complex.adaptive-contour", algorithm: "bounded adaptive Simpson quadrature and refined coarse/fine phase winding", algorithmVersion: COMPLEX_EXACT_MVP_VERSION, parameters: { contourIds, contourCount: records.length, maximumDepth: 12, maximumEvaluations: budget.maximum } },
      numericContext: { precision: { decimalDigits: 15 }, tolerance: { absolute: tolerance, relative: tolerance } },
      engine: { name: "Math3D TypeScript numerical kernel", version: "1.0.0" }, elapsedMs: Math.max(0, (args.now ?? performance.now()) - started),
    },
    summary: {
      integral: integralQualified ? integral : null,
      errorEstimate: integralQualified ? errorEstimate : null,
      samples: budget.evaluations,
      qualified: integralQualified,
      argumentPrinciple: argumentQualified ? argumentPrinciple : null,
      zerosMinusPoles: argumentQualified ? roundedArgument : null,
      argumentResidual,
      contourCount: records.length,
    },
    warnings: [
      ...(!records.length ? ["No committed contour is available."] : []),
      ...(budget.limited ? ["Adaptive contour integration reached its evaluation or subdivision limit."] : []),
      ...(!finiteAggregate ? ["The aggregate contour estimate exceeds the finite numerical range."] : []),
      ...(preflight.branchCutCrossings ? ["Contour crosses a principal branch cut of the evaluated expression; integral and argument principle are unqualified."] : []),
      ...(preflight.nearPole ? ["Contour meets or approaches a known pole; integral and argument principle are unqualified."] : []),
      ...(records.some(contour => !contour.closed) ? ["Open paths are integrated without a closing edge; argument principle requires closed contours."] : []),
      ...(!argumentQualified && records.length ? ["Argument principle is unavailable: every contour must be closed, avoid zeros/poles and cuts, and have agreeing coarse/fine holomorphic phase estimates."] : []),
    ],
    diagnostics: [{ code: "complex.adaptive-contour-status", severity: contourStatus === "numerical" ? "info" : "warning", message: contourStatus === "numerical" ? "Adaptive contour estimate completed with a numerical error estimate, not a certified bound." : "A complete contour integral is unavailable; inspect the qualification warnings." }],
    artifacts: [],
  });
  return { symbolic, contour };
};
