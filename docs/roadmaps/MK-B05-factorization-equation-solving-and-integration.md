# MK-B05 — Basic factorization, equation solving and integration

Status: native core implementation over the B04 univariate polynomial subset, with A02 portable AST, A04 exact coefficients and B03 differentiation for acceptance. No external CAS dependency, persisted project schema, UI or broker registration changes.

## Public APIs

- `factorMathematicalPolynomial(p, options)` / `factorMathematicalExpression(ast, variableId, options)`: bounded factorization over Q[x]. Z input is promoted to Q; this is not separate integer-content factorization. The outcome retains the source, scalar unit, monic irreducible factors with multiplicities and unfactored residual. A nonzero polynomial always satisfies source = unit × product(factor^multiplicity) × residual, including partial results and search limits. A complete result has residual 1; zero polynomial factorization is undefined.
- `solveMathematicalPolynomial(p, {domain, ...options})` / `solveMathematicalEquation(ast, variableId, {domain, ...options})`: solve p(x)=0, or normalize an explicit lhs=rhs equation to lhs−rhs=0. The domain is real by default, or complex when selected. The result retains exact root ASTs, rational values where available, multiplicities and an unsolved polynomial residual when applicable.
- `integrateMathematicalPolynomial(p, options)` / `integrateMathematicalExpression(ast, variableId, options)`: exact polynomial antiderivative over Q; return its polynomial primitive and a portable AST including an arbitrary fresh constant independent of the selected variable. The primitive has zero integration constant. A caller may provide a constant symbol; it must not collide with any declared source ID or display name. Otherwise choose C, C1, ... with a separate stable ID. A zero integrand gives C.
- The AST wrappers retain the original validated AST and a nested typed result, or an explicit unsupported/undefined/limit outcome with null result if conversion cannot proceed. Invalid input or variable identity is rejected. Local capability identifiers describe the reviewed native subset, not a registered execution broker or a UI feature.

## Exact factorization and root search

For degree 1, use the exact linear formula; for degree 2, test the exact discriminant and rational perfect-square condition. For higher degrees, clear coefficient denominators, divide by integer content, and enumerate signed reduced rational candidates from divisors of the primitive integer constant and leading coefficients. Zero roots are handled directly. Intersection of the candidate set and roots is tested with exact Horner synthetic division. Extract a root's full multiplicity atomically, publishing it only after the remaining polynomial is proved not to contain that root. There is no approximate rationalization of floating-point values.

A nonconstant degree 2 or 3 polynomial with no rational roots after the reviewed exact search is irreducible over Q; normalize it to monic form and retain the original leading scalar in the unit. Degree 4 and above with no rational roots may still factor into higher-degree factors; return partial, not a claim of irreducibility. The method is deliberately not a full general polynomial factorization algorithm.

## Solving and result completeness

The quadratic formula uses exact rational arithmetic and exact integer square roots of numerator and denominator. Rational roots are normalized; irrational and complex roots are represented by portable exact radical ASTs (sqrt with positive rational radicand, and i for negative discriminant). Radicals are not necessarily in minimal squarefree form. Repeated quadratic roots have multiplicity two. Complex conjugates remain exact; no floating-point evaluation is used.

Higher-degree solve first extracts verified rational roots, then solves a remaining degree 1 or 2 polynomial exactly. A higher-degree residual with no rational roots is explicitly unresolved even if it is known irreducible over Q.

| Status | Meaning |
| --- | --- |
| complete | All roots in the selected domain were found, or factorization is complete over Q |
| none | Equation has no roots in selected domain (nonzero constant or negative discriminant over R) |
| all | Zero polynomial equation; every element of the selected domain is a solution |
| partial | Verified roots/factors may be returned but residual remains unresolved, or budget stopped after some verified results |
| limit | Budget stopped before any verified root/factor, or before antiderivative completion |
| unsupported / undefined | AST conversion cannot represent the expression safely, or the source is proved undefined |
| value | Completed exact polynomial antiderivative with fresh constant |

Do not infer "no solutions" from an empty root list with partial or limit status. A known rational factor is exact even when the remaining factorization is incomplete. No general cubic/quartic radicals, arbitrary algebraic-number arithmetic, transcendental solving, definite integration or rational-function integration is claimed.

## Domain and resource contracts

B04 restricts AST conversion to supported exact univariate polynomials. For example, x/x, variable denominators, x^0 with nonconstant base, other symbols used as coefficients, approximate decimals or transcendental functions are unsupported. Conversion does not erase original exclusions; a proved zero denominator is undefined. The integration constant is an independent scalar; the result is a formal polynomial antiderivative on the supported scalar domain. Source degree 127 may exceed the degree limit after integration and returns limit, never an incomplete primitive.

Defaults: 50,000 work units, 4,096 trial divisor iterations and 1,024 rational-root candidates; hard maxima 100,000, 16,384, 4,096. Direct zero/linear/quadratic shortcuts are not trial candidates. Work charges conversion, bounded coefficient-operation groups, polynomial construction, candidate enumeration, synthetic division and exact integer square-root iterations. Input normalization and AST validation are independently bounded by B04/A02; A04 bounds every exact scalar operation. Limits are deterministic algorithmic limits, not wall-clock or memory guarantees. Large intermediate coefficients or denominator clearing may terminate a search even if the final mathematical result would fit. Partial factorization construction is atomic with respect to each verified multiplicity.

## Acceptance and evidence

- x²−5x+6=0 gives exact roots 2 and 3; nonzero right-hand sides, repeated roots, constant equations and domain distinctions verified.
- x²−1 factors into x−1 and x+1; rational factors, units, irreducible quadratic/cubic residuals, partial quartics and exact reconstructions checked.
- The same x²+1 equation has no real roots and the two exact complex roots ±i.
- Rational and radical roots are substituted exactly, including complex radicals via an independent Q[s,i] test representation with s² equal to the exact radicand.
- x³ integrates to x⁴/4+C; the primitive differentiates to x³ both by B04 polynomial differentiation and B03 portable symbolic differentiation.
- Generated rational-root corpus checks multiplicities and exact residuals; sampled work cutoffs verify factor reconstruction and atomic repeated-root extraction.
- 26 new focused tests; cumulative mathematical kernel 363 tests in 12 files. Scoped strict TypeScript including erasableSyntaxOnly passed. Dependency boundary check passed (2,704 modules, 6,761 dependencies).

No application/installer qualification or advanced CAS completeness claim.

Next: MK-B06 — exact linear algebra.
