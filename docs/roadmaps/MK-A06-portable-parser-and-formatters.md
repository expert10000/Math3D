# MK-A06 — Portable parser, formatter and LaTeX export

Implemented in `packages/core/src/mathematicalParser.ts`. This is a separate, opt-in mathematical dialect, not a replacement of the released Graph/Real/Complex parsers.

## Grammar and semantics

- Scope: explicitly supply the portable AST symbol declarations (ID and display name). Unrecognized names/functions are rejected. Constants: pi, e, i. Unary functions: the A02 allowlist; logarithms must use ln, log10 or log2, not ambiguous log.
- Operators, low to high: equation (=, non-chaining); addition/subtraction; multiplication/division (left associative); prefix +/-; exponentiation (^, right associative); postfix superscripts ² and ³. Parentheses override precedence. Subtraction is add/negate. Unicode minus, multiplication and division signs are accepted.
- Implicit multiplication has the same precedence as explicit multiplication, with a following name or opening parenthesis (2x, 3(x+1), (x+1)(x-1), x sin(x)). Names are maximal tokens; xy is not split. Adjacent numeric tokens are rejected. Declared x followed by '(' means multiplication; allowlisted function names require one parenthesized argument. No user-defined functions.
- Plain digit literals are exact integers, even above JavaScript safe integer range; decimal-point and scientific-notation literals are approximate decimal nodes with string normalization, not binary floating-point parsing. Division is an AST operation, not a rational literal. Signed numbers use unary negation except explicit literal constructors.
- Lists use [a,b]. Parenthesized equations can occur as AST subexpressions, but unparenthesized chained equations are rejected. The AST is a syntactic contract, not a promise that every combination is mathematically typed.
- Canonical text supports integer(-2), decimal(-1.5), rational(-1,3), symbol(id), and add(a,b,c)/multiply(a,b,c) to retain all v1 node distinctions and n-ary grouping. Reserved display names can be printed using symbol(id). Round-trip requires the same explicit symbol table.
- `formatMathematicalLatex` creates display-only TeX from the validated AST, including fractions, powers, roots, absolute values and explicit logarithm bases. Validated identifier underscores are escaped. No arbitrary LaTeX import, code execution or backend access.

## Diagnostics and limits

`parseMathematicalExpression` returns success with a validated immutable AST and immutable span list (UTF-16 start/end, exclusive end; root/child-index path), or syntax/scope/limit diagnostic. Group spans include parentheses. AST limits remain authoritative; source length, token count, recursion, numeric exponent and argument counts are bounded before construction. Final AST validation failures report a whole-source limit diagnostic, not an invented precise span.

## Evidence

- 38 new parser/formatter cases, 184 cumulative targeted tests, all passing.
- Covered unary/power precedence, implicit multiplication, exact and approximate literals, equations, nested division, canonical round-trip (including maximum AST depth), source spans, syntax injection and size limits.
- A06 alone does not affect Graph/Surface save or preview. MK-A07 adds read-only translation and opt-in inspection; native numerical evaluation remains a later C-track feature.
