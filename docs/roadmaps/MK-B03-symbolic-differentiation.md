# MK-B03 — Native symbolic differentiation

Status: implemented in the portable mathematical core using A02 ASTs, A04 exact arithmetic, scoped A05 assumptions and B02 bounded simplification. No new persisted schema, UI, Graph/Geometry adapter or backend dispatch changes.

## Public APIs

- `differentiateMathematicalExpression(ast, variableId, {context, order, simplify, maxWork, maxTraceChars})` uses the declared stable symbol ID, treats other free symbols as independent parameters, and returns the derivative of a real scalar expression. The default order is one, with optional B02 simplification enabled. It never uses an external CAS, numerical estimation or executable source strings.
- `partialDerivativeMathematicalExpression` is the same API with an explicit independent-variable interpretation; `gradientMathematicalExpression(ast, variableIds, options)` returns one first-order outcome per distinct declared ID, in requested order, with independent per-component budgets.
- All successful calculations retain the original validated AST, scope, derivative AST, exact rule IDs and indexed traversal paths, domain conditions and per-order stages (raw formula, simplified formula, B01/B02 rewrite history). The paths refer to the current stage's input tree. Input and output use unchanged mathematical AST v1.
- `NATIVE_MATHEMATICAL_SYMBOLIC_CAPABILITIES.differentiate` declares local core support; it does not register a broker operation or imply user-interface availability.

## Rules and domain restrictions

| Expression | Rule / regular real domain |
| --- | --- |
| Constant or independent parameter | Zero, provided the original expression is defined |
| Selected symbol | One |
| Negation, n-ary sum and product | Linearity and generalized product rule |
| Quotient | Quotient rule; original denominator must be nonzero |
| Exact integer power | Power and chain rules; base nonzero for zero or negative exponents (kernel treats 0^0 as undefined) |
| sin, cos, tan | Chain rule; cos(argument) nonzero for tan |
| sinh, cosh, tanh, exp | Chain rule over reals |
| ln, log2, log10 | Positive argument |
| sqrt | Nonnegative source argument; strictly positive argument for regular chain rule |
| asin, acos | Source in [-1,1]; regular chain rule on (-1,1) |
| atan | Chain rule over reals |
| abs | Argument nonzero for the regular chain rule; sign-specific exact result when proved |

All used symbols, including the derivative variable, require real membership. Unknown membership is an explicit conditional requirement, not an implicit complex derivative. Integer/rational domain assumptions restrict admissible evaluation points, not the ambient real differentiation space.

The original tree is scanned for supported shape and definedness before each derivative, including independent subtrees whose derivatives would otherwise be zero. Conditions refer to validated AST fragments (not just individual variables), have true/false/unknown truth values, and distinguish source exclusions, regular derivative restrictions and real assumptions. Higher derivatives retain all prior stages and restrictions; simplification does not erase their meaning. Keep the outcome, not only its derivative AST, for downstream reuse.

## Result contract

| Status | Meaning |
| --- | --- |
| value | Requested regular derivative completed with all recorded conditions proved |
| conditional | Formula completed, but at least one required real/domain condition remains unknown |
| undefined | Original source is proved outside its domain |
| nondifferentiable | Direct abs(x) at the proven zero point has no regular derivative |
| unresolved | Regular formula is unavailable at a boundary or an intermediate derivative is outside its domain; does not claim a compound expression is necessarily nondifferentiable |
| unsupported | Noninteger/general powers, imaginary constants or nonscalar AST shapes are not supported |
| limit | Work, validated AST size or trace limit reached; no completed requested derivative is returned |

Boundary analysis is conservative: for example abs(x)^2 at x=0 requires further analysis, and unknown compound conditions are retained instead of pretending they are proved. The A05 predicate engine proves exact literal and scoped symbol comparisons, supplemented by selected structural nonzero checks; it is not a general inequality solver. Unsupported or incomplete requests have a null derivative and explicit status (the trace may still include earlier completed orders).

Limits: derivative orders 1–4, default 50,000 work units and 1,048,576 stored trace characters, hard maxima 200,000 and 2,097,152. Higher orders share the same work and trace budgets, including B02 simplification; every AST must satisfy A02 limits (depth 64, nodes 2,048, canonical JSON 262,144 characters). Gradients accept up to 16 distinct variables, with a separate bounded calculation per variable. These are deterministic algorithmic limits, not wall-clock or memory guarantees.

## Analytical acceptance and evidence

- d(x² sin(x))/dx = 2x sin(x) + x² cos(x).
- d(sin(x)/x)/dx = (x cos(x) − sin(x))/x², retaining x != 0; conditional when the exclusion is not established, undefined at proven x=0.
- Gradient of x²y + sin(xy): (2xy + y cos(xy), x² + x cos(xy)).
- The fourth derivative of x⁴ is the exact integer 24.
- abs(x) at x=0 is nondifferentiable; compound special-point cases are not misclassified.
- 31 new focused tests; cumulative mathematical-kernel target: 294 tests in 10 files. Scoped strict TypeScript including erasableSyntaxOnly passed. Dependency boundary check passed (2,700 modules, 6,745 dependencies).

No application/installer qualification or complex/general-power calculus claim. Mixed higher partials, symbolic Jacobians, differentiation of arbitrary functions and special-point limit analysis remain future extensions.

Next: MK-B04 — exact polynomial arithmetic over Z/Q.
