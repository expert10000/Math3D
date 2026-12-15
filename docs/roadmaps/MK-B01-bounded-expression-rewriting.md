# MK-B01 — Bounded expression rewriting

Status: implemented as a native core rewrite engine. The A02 portable AST, A05 scoped predicates and A06 parser/formatter remain authoritative. No project schema, UI, legacy evaluator or backend dispatch changes.

## Public API and rule vocabulary

- `createMathematicalRuleRegistry(rules)` validates, detaches and freezes a declarative, ordered registry with unique IDs, descriptions, patterns, replacements and guards. Patterns use named captures (repeated names must match the same structural subtree), exact literal/constant leaves and fixed-arity operator nodes. All portable composite operators are supported, including unary allowlisted calls, lists and equations. Replacement captures and guards must refer to a captured name. Registration validates structure, arity, limits and bindings, **not mathematical validity**: custom rule sets are trusted, reviewed application-code definitions, not an end-user programmable CAS or backend capability.
- `rewriteMathematicalExpression(ast, {context, registry, budget})` validates the source and matches the full context symbol table. It defaults to an empty assumption context and the native registry. Guards check scalar shape or an explicit A05 domain/comparison predicate on a captured symbol. Unknown or false predicates block the rule; the engine does not emit a conditional replacement for downstream use. Scalar membership must be proved for free symbols; an untyped symbol is not automatically scalar.
- `mathematicalStructuralNormalForm(ast)` returns the canonical validated v1 serialization without algebraic changes, preserving order, grouping and exactness. It is intentionally separate from mathematical rewriting.

## Deterministic execution

Traverse children left-to-right, bottom-up. At each node, try rules in registry order; first matching rule with all guards proved wins. Identical replacements are skipped. After one successful step, rebuild the entire AST, validate it against A02, then restart traversal. This provides a deterministic fixed-point algorithm, not a heuristic search or claim of globally minimal expression.

Every committed step records stable rule ID, explanation, child-index path, before/after subtree, guards and proven scoped A05 predicates (including source-domain restrictions). The outcome retains the source AST and context; dropping provenance and context when reusing the result can change its meaning. Cycle detection compares complete canonical AST strings, not hashes; a repeated valid state is retained as the final cycle state.

| Status | Meaning |
| --- | --- |
| fixed-point | No applicable non-identical rule remains under this registry/context |
| cycle | A previously visited canonical whole state was reached |
| step-limit | Another rule is applicable but no steps remain |
| work-limit | Deterministic work budget exhausted |
| size-limit | Proposed whole AST exceeds A02 bounds; candidate not committed |
| storage-limit | Visited-state plus trace character budget exhausted; candidate not committed |

Default budgets: 128 steps, 50,000 work units, 1,048,576 stored serialized characters. Hard maxima: 256 steps, 200,000 work units, 2,097,152 characters; at most 64 rules, 64 pattern nodes, depth 16 and 16 guards per rule. Work charges traversal, matches, guard evaluation, instantiation, structural comparisons and whole-state encoding; storage accounts for unique canonical visited states plus serialized trace entries. These are deterministic algorithmic limits, not wall-clock or process-memory guarantees. A02 still limits every accepted tree to depth 64, 2,048 nodes and 262,144 canonical JSON characters. Any limit returns the last validated expression and applied trace, not an invalid partial tree.

## Native reviewed rules

- Binary exact additive/multiplicative identities (0 and 1), scalar division by 1, integer power 1 and double negation. Approximate 0.0/1.0 are not identities for this exactness-preserving rule set. Scalar shape checks do not prove definedness, so (1/0)+0 can become 1/0 but not a defined value.
- Self-division and zero powers only for a symbol proven complex/scalar and nonzero. Difference-of-squares cancellation only with a proven scalar symbol and original x != 1 exclusion, which remains in trace metadata.
- sqrt(x^2) to abs(x) only for a proved real symbol; abs(x) to x only for a proved real nonnegative symbol.
- No zero annihilation (0*(1/0) stays intact), no complex logarithm/power identities, no reordering, exact folding, term collection, variadic matching, substitution or general definedness theorem proving. N-ary operators can be matched by exact arity, but the default identity rules are binary. A05 conditional root rewrites remain available separately and cannot silently become B01 unconditional results.

## Verification

- 23 new focused tests, including deterministic bottom-up traversal, fixed-point idempotence, structural normal form isolation, repeated captures, rule priority, context and domain guards, source exclusions, trace detachment, invalid registry data, identical replacement, cycles, step/work/storage/size limits and precise exactness behavior.
- Cumulative mathematical kernel target: 225 tests across eight files.
- Scoped strict TypeScript (including erasableSyntaxOnly): passed. Dependency boundary check: passed (2,695 modules, 6,722 dependencies).
- No claim of full application/installed-app qualification; implementation is not wired to the UI or execution broker yet.

Next: MK-B02 — exact simplification and substitution (exact folding, collecting terms, flattening, safe rational normalization, capture-avoiding substitution and selected trigonometric identities).
