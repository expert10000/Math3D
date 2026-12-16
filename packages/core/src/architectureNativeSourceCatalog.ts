/** Reviewed source navigation records, not additional execution registrations. */
import type { NativeSourceReference } from "./architectureExplorer";
import { MATHEMATICAL_SURFACE_CURVATURE_OPERATOR } from "./mathematicalSurfaceCurvature";
import { MATHEMATICAL_FIELD_OPERATORS } from "./mathematicalFieldAnalysis";

export const ARCHITECTURE_NATIVE_SOURCE_IDS = Object.freeze({
  ast: "source.native.expression.ast", types: "source.native.expression.types",
  assumptions: "source.native.expression.assumptions", parser: "source.native.expression.parser",
  simplify: "source.native.symbolic.simplify", differentiate: "source.native.symbolic.differentiate",
  factor: "source.native.symbolic.factor", solve: "source.native.symbolic.solve",
  integrate: "source.native.symbolic.integrate", exactMatrix: "source.native.linear-algebra.exact-matrix",
  eigen: "source.native.linear-algebra.symmetric-eigen", numeric: "source.native.numeric.evaluate",
  automaticDifferentiation: "source.native.numeric.automatic-differentiation",
  roots: "source.native.numeric.roots", quadrature: "source.native.numeric.quadrature",
  interpolation: "source.native.numeric.interpolation", optimization: "source.native.numeric.optimization",
  ode: "source.native.numeric.ode", parametric: "source.native.surface.parametric-differential",
  metric: "source.native.surface.metric",
});
const id = ARCHITECTURE_NATIVE_SOURCE_IDS;
function src(id: string, title: string, module: NativeSourceReference["module"], category: string,
  file: string, symbol: string, description: string, testFile = file): NativeSourceReference {
  return { id, title, module, category, sourcePath: `packages/core/src/${file}.ts`, symbol,
    description, testReferences: [`renderer/src/math/${testFile}.test.ts`] };
}
const field = (operation: Exclude<keyof typeof MATHEMATICAL_FIELD_OPERATORS,"version">, title: string, description: string) =>
  src(MATHEMATICAL_FIELD_OPERATORS[operation], title, "field", "native-field-analysis",
    "mathematicalFieldAnalysis", "prepareMathematicalField", description);
export const ADDITIONAL_ARCHITECTURE_NATIVE_SOURCES: readonly NativeSourceReference[] = Object.freeze([
  src(id.ast,"Portable expression AST","cas","native-expression-foundation","mathematicalAst","validateMathematicalAst","Validate the bounded versioned mathematical expression tree."),
  src(id.types,"Mathematical type inference","cas","native-expression-foundation","mathematicalTypes","inferMathematicalAstType","Infer AST types with explicit symbol types and branch policy."),
  src(id.assumptions,"Mathematical assumptions","cas","native-expression-foundation","mathematicalAssumptions","createMathematicalAssumptions","Construct an assumption context for symbolic reasoning."),
  src(id.parser,"Mathematical expression parser","cas","native-expression-foundation","mathematicalParser","parseMathematicalExpression","Parse portable mathematical expressions with explicit symbol scope."),
  src(id.simplify,"Symbolic simplification","cas","native-symbolic","mathematicalSimplification","simplifyMathematicalExpression","Bounded domain-aware mathematical rewriting."),
  src(id.differentiate,"Symbolic differentiation","cas","native-symbolic","mathematicalDifferentiation","differentiateMathematicalExpression","Bounded symbolic differentiation with a declared variable and assumptions."),
  src(id.factor,"Polynomial factorization","cas","native-symbolic","mathematicalAlgebra","factorMathematicalPolynomial","Bounded polynomial factorization."),
  src(id.solve,"Polynomial equations","cas","native-symbolic","mathematicalAlgebra","solveMathematicalPolynomial","Bounded polynomial-equation solver."),
  src(id.integrate,"Polynomial antiderivative","cas","native-symbolic","mathematicalAlgebra","integrateMathematicalPolynomial","Polynomial antiderivative in the supported coefficient domain."),
  src(id.exactMatrix,"Exact rational matrices","cas","native-linear-algebra","mathematicalLinearAlgebra","createExactMathematicalMatrix","Construct a validated exact mathematical matrix."),
  src(id.eigen,"Symmetric numerical eigenpairs","cas","native-linear-algebra","mathematicalNumericLinearAlgebra","symmetricNumericEigenpairs","Bounded numerical eigenanalysis of symmetric matrices."),
  src(id.numeric,"Numerical expression evaluation","graph2d","native-numerical","mathematicalNumericEvaluator","evaluateMathematicalNumericExpression","Evaluate portable expressions under explicit numeric bindings."),
  src(id.automaticDifferentiation,"Automatic differentiation","graph2d","native-numerical","mathematicalNumericEvaluator","differentiateMathematicalNumericVector","Numeric vector differentiation and derivatives.","mathematicalAutomaticDifferentiation"),
  src(id.roots,"Numerical root finding","graph2d","native-numerical","mathematicalRootFinding","solveMathematicalRoot","Bounded numerical root solver."),
  src(id.quadrature,"Numerical integration","graph2d","native-numerical","mathematicalQuadrature","integrateMathematicalNumeric","Bounded numerical quadrature."),
  src(id.interpolation,"Interpolation","graph2d","native-numerical","mathematicalInterpolation","createMathematicalInterpolation","Construct an interpolant from supported knots."),
  src(id.optimization,"Numerical optimization","graph2d","native-numerical","mathematicalOptimization","optimizeMathematicalExpression","Bounded expression optimization."),
  src(id.ode,"ODE systems","graph2d","native-numerical","mathematicalOde","solveMathematicalOdeSystem","Bounded initial-value solver for systems of ordinary differential equations."),
  src(id.parametric,"Parametric differential plan","surface","native-surface-geometry","mathematicalParametricDifferential","prepareMathematicalParametricMap","Prepare derivatives and regularity evaluation of a parametric map."),
  src(id.metric,"Fundamental forms and metric","surface","native-surface-geometry","mathematicalSurfaceMetric","computeMathematicalSurfaceMetric","First and second fundamental forms, metric tensor and qualified inverse."),
  src(MATHEMATICAL_SURFACE_CURVATURE_OPERATOR.id,"Native surface curvature","surface","native-surface-geometry","mathematicalSurfaceCurvature","computeMathematicalSurfaceCurvature","Gaussian and mean curvature, principal values and directions in the declared orientation convention."),
  field("gradient","Cartesian field gradient","Derivative of a scalar field in Cartesian coordinates."),
  field("directionalDerivative","Directional derivative","Scalar directional derivative along a normalized direction."),
  field("hessian","Cartesian Hessian","Scalar second derivatives."),
  field("jacobian","Cartesian Jacobian","Vector first derivatives."),
  field("divergence","Cartesian divergence","Trace of a Cartesian vector Jacobian."),
  field("curl","Cartesian curl","Curl in supported Cartesian dimensions."),
  field("laplacian","Cartesian Laplacian","Trace of the scalar Hessian."),
  field("criticalPoint","Field critical-point classification","Bounded local classification using derivative/eigen diagnostics."),
]);
