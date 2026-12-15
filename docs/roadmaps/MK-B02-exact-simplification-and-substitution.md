# MK-B02 — Exact simplification and substitution

Status: native core implementation built on A04 exact arithmetic, A05 assumptions and B01 bounded fixed-point rewriting. No UI, provider, broker or persisted project contract changes.

## Public APIs

- `simplifyMathematicalExpression(ast, {context, budget})` opts into the reviewed B02 computed rules and B01 declarative rules inside the same bottom-up traversal, whole-tree validation, trace, cycle detection and work/storage/step bounds. B01's existing default remains unchanged. Arithmetic uses A04's bounded exact integer/rational operations; resource-limit or undefined arithmetic leaves the operation unresolved, never rounded or replaced by Infinity/NaN. Fixed-point means no more applicable rules under this limited rule set, not a fully solved expression.
- `substituteMathematicalExpression(sourceAst, [{symbolId, expression}])` validates each replacement as a portable AST, substitutes original occurrences simultaneously by stable free-symbol ID and returns immutable source, bindings, result and occurrence count. Replacement subtrees are not recursively substituted. V1 is binder-free; capture avoidance here means explicit compatible free-symbol declarations, rejecting same-ID/different-name or same-name/different-ID collisions rather than guessing identity or renaming silently. Original and new declarations are retained (including unused source declarations) to preserve IDs. This is structural substitution, not a type checker.
- `substituteAndSimplifyMathematicalExpression` composes the two APIs and retains both provenance records. Use a fresh context matching the substituted table if assumptions are required; original assumptions are not silently transferred to replacements.
- `NATIVE_MATHEMATICAL_SYMBOLIC_CAPABILITIES` identifies local core operations only; it does not register backend operations or claim a console is wired.

Substitution bounds: at most 128 bindings and symbols, aggregate validated replacement JSON length at most 262,144 characters; final expanded AST validated against A02's overall depth/node/size limits. Malformed, duplicate, undeclared or conflicting bindings fail atomically. No partial result is returned.

## Reviewed exact rules

| Rule | Supported form |
| --- | --- |
| Exact folding | Integer/rational add, multiply, negate, division, integer-exponent power, absolute value; integral rational normalized to integer at B02 only |
| Associative flattening | Ordered n-ary add/multiply of proved exact symbolic scalar structure; no floating-point reassociation or matrix reordering |
| Combining operands | Exact constants in scalar sum/product; exact n-ary neutral elements; never annihilate a possibly undefined factor with zero |
| Collecting terms | Exact coefficients of the same plain scalar symbol (including signed/rational coefficients); no arbitrary compound term cancellation or polynomial expansion |
| Rational normalization | Exact literal fractions, exact coefficient divided by nonzero literal; common plain-symbol factors only with proved scalar and nonzero membership |
| Pythagorean identity | sin²(t)+cos²(t)=1 for a proved real plain symbol or exact literal; no identity for potentially undefined compound t or unknown domains |

A05 explicit scalar membership remains required for unknown free symbols. For example, 2x+3x folds to 5x with x real (or complex); an undeclared domain does not silently become scalar. Decimal leaves are not exact and do not enter computed scalar regrouping. Symbolic rules apply mathematically, not to IEEE-754 evaluation order.

## Domain and provenance contracts

- B01 retains every proved predicate and source-domain exclusion in applied step history, along with original source AST and context. B02 does not change A05's semantics.
- Example: (x²-1)/(x-1) becomes x+1 only when x != 1 is proved. For real x with unknown exclusion, the actual AST stays uncancelled. The A05 root-only preview may be included separately as `conditionalCandidate` with unresolved conditions; it is not an executed replacement and must not be used without its attached conditions.
- (2x)/(4x) becomes 1/2 only when x is a proven nonzero scalar. 0*(1/0), 0^0 and division by zero remain unresolved.
- Substitution accepts source ASTs, not prior simplification-result objects. Use the original source for subsequent substitution; substituting only a previously simplified replacement would discard its domain provenance. In particular, substituting x=1 into the original fraction yields 0/0, not 2. Context is not silently reapplied after substitution.
- The computed exact rules are internal reviewed code, not user-programmable callbacks. They share B01's deterministic algorithmic budget. A04 separately bounds digits, intermediate arithmetic and exponent magnitude. Optional root-only A05 conditional preview is bounded by A02's input limits; it is outside applied rewrite history.

## Evidence

- 38 new focused tests, including exact large integers, reduced fractions, negative exponents, partial/undefined operations, signed/rational collection, explicit scalar guards, ordered flattening, nonzero rational cancellation, conditional exclusions, supported trigonometric identity, simultaneous swaps, symbol collisions, output growth and composed substitution/simplification.
- Cumulative mathematical kernel target: 263 tests across nine files.
- Scoped strict TypeScript including erasableSyntaxOnly: passed. Dependency boundaries: passed (2,698 modules, 6,735 dependencies).
- No claims of application/installer qualification or full CAS coverage. General symbolic factoring, arbitrary polynomial/rational expressions, binders/capture-avoiding alpha-renaming and complete theorem proving are outside this commit.

Next: MK-B03 — symbolic differentiation.
