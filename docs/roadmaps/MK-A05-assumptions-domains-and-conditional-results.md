# MK-A05 — Assumptions, domains and conditional results

Status: implemented as a bounded native core contract and root-rule reference implementation.

## Contract

- `createMathematicalAssumptions(ast, assumptions, branchPolicy)` validates the existing v1 AST, copies and freezes the symbol table and assumption predicates, and rejects contradictions in the supported fragment. Symbol IDs are local to the supplied table; a rewrite must use the same IDs and display names. An explicit context can be reused for another expression with that exact table. Reconstruct decoded contexts through the factory, never by trusting a deserialized object.
- Domain membership: integer ⊆ rational ⊆ real ⊆ complex; membership in a larger set never excludes membership in a smaller set. No implicit default domain.
- Comparisons: eq, neq, lt, le, gt, ge against canonical A04 integer/rational literals. Positivity, nonnegativity and nonzero are comparisons with zero. Intervals are pairs of strict or weak bounds; exact endpoints only. Ordered comparisons imply real membership, while a nonzero assertion alone does not.
- `checkMathematicalPredicate` returns the literal strings true, false or unknown. Unknown is never treated as false or as permission to rewrite. The checker combines strongest bounds and excluded points, can detect empty intervals including finite integer intervals exhausted by exclusions, and compares exact endpoints without floating point. It is intentionally incomplete (no cross-variable constraints, general expression predicates, disjunction, arbitrary negation or nonlinear theorem proving).
- Context size is capped by the AST list budget (128 predicates); exact literals use A04's limits. Input arrays/records are checked for plain data, and validated context internals are private. The contract is not yet a persisted project field or a backend request.
- Branch policy uses A03's unspecified/principal flag. Here principal means the conventional complex logarithm with argument in (-π, π] away from zero and the square root with nonnegative real part (nonnegative imaginary part on the negative real axis); these are policy semantics, not an implemented complex evaluator. No complex log/power splitting or branch-dependent simplification is performed.

## Conditional rewrite contract

`rewriteMathematicalWithAssumptions(ast, context)` is a small **root-only** reference for later symbolic rules, not a general simplifier. It returns source, expression, context, rule ID, and immutable conditions carrying a symbol predicate, role (required-assumption or source-domain), and tri-state truth. Even proved source-domain conditions are retained; they cannot be dropped if the expression is reused outside its original context.

| Input | Context | Result |
| --- | --- | --- |
| sqrt(x²) | x real | abs(x), value |
| sqrt(x²) | x ≥ 0 | x, value |
| sqrt(x²) | x complex only or unknown | unchanged |
| (x²-1)/(x-1) | x real | x+1, conditional on x ≠ 1 |
| (x²-1)/(x-1) | x > 1 | x+1, value; condition x ≠ 1 retained |
| (x²-1)/(x-1) | x = 1 | undefined, source retained |
| x/x or x^0 | x complex | 1, conditional on x ≠ 0 |
| x/x or x^0 | x = 0 | undefined, source retained |

For algebraic cancellation, an unknown scalar domain is an explicit additional complex-membership requirement. The rewrite matches only the shown AST patterns (including negative-one literal or negate-one), not algebraically equivalent rearrangements. A value status means valid within the attached context, not a globally valid identity. A conditional result is a candidate with unresolved obligations, not a proof. Undefined/unchanged expressions are not computed values. Consumers must check status and retain the context and conditions; passing only the replacement AST would discard the domain contract.

## Integration and verification

- Existing A02 AST and A03 result shapes unchanged. A03 type-inference obligations remain separate from proved predicates. No UI, project schema, provider dispatch, legacy parser, or capability registration changes.
- New regression file `renderer/src/math/mathematicalAssumptions.test.ts` covers the roadmap examples, exact intervals, contradictions, scalar-domain implications, input validation, isolation and immutability.
- Targeted suite: 146 passing tests in five files (34 new MK-A05 tests).
- Scoped strict TypeScript check of the new core module and tests: passed.
- Dependency boundaries: passed (2,654 modules, 7,651 dependencies).
- Full application, installer and mobile qualification remain separate.

Next: MK-A06 — safe portable parser, formatter and LaTeX export.
