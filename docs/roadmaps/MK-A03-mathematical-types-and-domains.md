# MK-A03 — Mathematical type and domain contracts (v1)

Extends [MK-A02](MK-A02-portable-mathematical-ast.md), retains all existing AST, document and engine contracts. Implementation: `packages/core/src/mathematicalTypes.ts`, exported from `@math3d/core`. No computation is registered or dispatched by this change.

## Domain versus exactness

Scalar descriptors carry both a domain and exactness:

| Domain | Meaning | Exactness |
|---|---|---|
| integer | Z, signed exact integer representation | exact |
| rational | Q, reduced numerator/denominator | exact |
| real | R, including exact symbolic quantities such as pi and approximate decimal values | exact, approximate, unknown |
| complex | C, exact symbolic or rectangular numeric components | exact, approximate, unknown |

A rational value remains exact, including when its least supported domain is widened to real/complex. This is classification, not a floating-point conversion. Approximate real or complex values are never silently presented as exact. For symbolic variables of unknown accuracy, declare unknown exactness instead of inferring it.

`validateMathematicalScalarValue` reuses the A02 numeric-literal grammar and supports rectangular complex values with two real literal components; a decimal component makes the complex representation approximate. This does not evaluate symbolic complex expressions or impose a branch on a complex number.

## Mathematical object descriptors

- Scalar: domain and exactness.
- Vector: positive length and scalar element descriptor.
- Matrix: positive rows/columns and scalar element descriptor; product bounded by the AST node budget.
- Real interval: real scalar endpoint type and open/closed endpoint flags. Actual endpoint values and ordering checks belong to later assumptions/value work.
- Finite set: scalar element descriptor; not a claim of uniqueness or materialized membership.
- Equation: common scalar side type; not a solved equation or proof.
- Function: bounded list of scalar parameter types and scalar result type; not a callable function implementation.
- Parameter: local identifier and scalar type; not a persistent project parameter or bound value.

These are immutable detached descriptors. The intentionally closed v1 grammar excludes rings, finite fields, algebraic number types, tensors, nested collection types and arbitrary code. Complex is rectangular representation only at the numeric payload layer. Existing Sage specialist domain descriptors remain untouched.

## Coercion and linear shape rules

`classifyMathematicalCoercion(source,target)` classifies identity, widening, explicit approximation required, or unsupported. The domain chain is integer → rational → real → complex. Narrowing and upgrading approximate or unknown precision to exact are rejected. No numeric conversion is performed. Mixed expression inference keeps approximate input uncertainty (rather than claiming exact cancellation); this is not a request to perform an implicit conversion.

`inferMathematicalBinaryType`:
- scalar add/multiply join domains, preserving exactness metadata; scalar division promotes integers to rationals and requires a nonzero denominator.
- equal-shape vector/matrix addition only; no broadcasting.
- scalar scaling; matrix × matrix and matrix × column vector with compatible inner dimensions.
- vector/matrix divided by scalar conditionally; no implicit matrix inverse.
- vector × vector is ambiguous until a dot, cross or outer product is explicitly specified.
- unsupported shapes or resource-exceeding outputs produce structured diagnostics.

Examples: rational + rational → rational exact; matrix(2×3) × matrix(3×4) → matrix(2×4); matrix(2×3) × matrix(2×4) → unsupported; exact rational → approximate real requires explicit approximation.

## AST inference and result states

`inferMathematicalAstType` validates the unchanged AST and optional free-symbol types. Literals, constants, declared scalar expressions, equations and supported binary operations are classified conservatively. Lists remain ambiguous (no automatic vector/matrix semantics). Power/domain-sensitive inference that cannot be justified is unresolved. A complex logarithm requires an explicit branch policy; a principal branch policy is recorded in its conditional type result, not a proof of branch validity. Calls with unresolved definedness produce a conditional candidate type, not a mathematically evaluated result. For nested unverified conditions v1 returns unresolved rather than moving obligations to the wrong subtree.

Versioned generic result union:
- `value`: available **descriptor**, not a computed mathematical value in this module.
- `conditional`: candidate descriptor, explicit unverified obligations, branch policy and diagnostics.
- `unresolved`: insufficient context/semantic rules.
- `unsupported`: operation/type/shape outside the defined contract.

A05 introduces actual assumptions/predicates and scoped obligations; this commit does not establish semantic domain validity (e.g. sqrt(-1) in real mode, division by zero, branch cuts), perform equation solving, or rewrite expressions. A04 implements exact arithmetic on the existing lexical literals. Provider adapters must not advertise these types as runnable capabilities merely because contract validation succeeds.

## Validation

`npm run test:math:kernel` includes the MK-A03 tests alongside MK-A02 and the existing shared expression pipeline. Tests cover strict schemas/shape budgets, exact and approximate rectangular complex representations, no-loss coercion classification, linear shape inference, free symbol ambiguity, conditional division, branch policy, and non-propagation of unverified nested obligations.

No existing document/schema or provider operation is changed; browser/mobile and installed-app qualification remain separate gates.

### Local verification (2026-12-15; Linux, Node 24)

| Check | Result |
|---|---|
| Scoped strict TypeScript noEmit of mathematicalTypes.ts | PASS |
| npm run test:math:kernel | PASS: 81 tests / 3 files (47 new tests, 34 existing) |
| npm run check:kernel:boundaries | PASS: 2,649 modules / 7,637 dependencies, no violations |
| Full repository TypeScript check | Started; final result tracked in PR |
| Full GK19, mobile, desktop/web E2E and installer qualification | Not run |

Previous MK-A02 full typecheck completed successfully. Previous PR head's Gallery Quality job failed `geometry-gallery-cards.png` snapshot dimensions (486×506 expected, 486×725 actual). Build core passed in that workflow; no snapshot changes are made here. The visual discrepancy requires a separate baseline investigation, not an assumed kernel regression or a blind snapshot update.
