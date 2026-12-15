# MK-B04 — Exact polynomial arithmetic

Status: native core implementation over Z and Q, using A02 portable AST and A04 exact arithmetic. No external CAS dependency, persisted project schema, UI or broker registration changes.

## Sparse representation and API

`MathematicalPolynomial` is an immutable v1 object with a stable variable declaration (ID and display name), explicit coefficient domain ("Z" or "Q") and sparse terms (nonnegative integer exponent, canonical exact integer/rational coefficient). Normalization combines duplicate exponents, drops exact zero terms, reduces integral rationals to integers and sorts terms in descending degree order. The zero polynomial has no terms, and its degree is treated as -1 for internal comparisons. Inputs are validated as bounded plain data; outputs are detached and frozen.

- `createMathematicalPolynomial(variable, domain, terms, options)` constructs normalized data; `normalizeMathematicalPolynomial(input, options)` validates and normalizes existing data.
- `addMathematicalPolynomials`, `subtractMathematicalPolynomials`, `multiplyMathematicalPolynomials`: exact arithmetic in the specified common coefficient domain, requiring matching variable identity and domain.
- `powerMathematicalPolynomial`: nonnegative integer powers by repeated squaring (formal ring convention p^0 = 1).
- `differentiateMathematicalPolynomial`: exact polynomial derivative using the power rule, within the same coefficient domain.
- `divideMathematicalPolynomials`: exact long division over Q, returning quotient and remainder. Z operands are explicitly promoted to Q; a zero divisor is rejected. Each iteration strictly decreases the remainder degree.
- `gcdMathematicalPolynomials`: exact Euclidean GCD over Q, normalized to monic form; gcd(0,0)=0 by convention. This is not a content-preserving integer-ring gcd.
- `mathematicalPolynomialFromAst(ast, variableId, domain, options)`: bounded native expansion, retaining validated source AST, work count, status and polynomial or null.
- `mathematicalPolynomialToAst(polynomial, options)`: canonical expanded portable AST, with the selected variable declared and other unused source declarations omitted.

All coefficient arithmetic reuses A04; no Number conversion of coefficients. `NATIVE_MATHEMATICAL_SYMBOLIC_CAPABILITIES.polynomial` advertises the local core implementation only.

## Conversion and domain safety

AST conversion supports exact integer/rational coefficients, one selected symbol, negation, n-ary sums/products, constant nonzero denominators and nonnegative exact integer literal exponents. Other free variables, approximate decimals, named constants, elementary calls, lists, equations, noninteger/general/negative exponents and variable denominators return unsupported rather than being approximated or treated as coefficient parameters. Over Z, every intermediate coefficient must be integral; use Q for rational intermediate arithmetic even when the final expression might simplify to an integer polynomial.

AST domain semantics differ from the formal polynomial ring: the source x/x is unsupported because a polynomial would lose x != 0; a nonconstant base raised to zero is likewise unsupported because A04 treats 0^0 as undefined. A proved zero denominator or zero-to-zero source returns undefined, including in otherwise zero products. Constant denominators may be recognized only from successful conversion of their entire expression (no cancellation of unsupported nodes). The polynomial is a formal algebraic object, not a proof of source-definedness outside this supported subset.

Structured conversion statuses: value, unsupported, undefined, limit. Non-value outcomes have null polynomial. Invalid input or unknown variable selection raises a typed error. Arithmetic APIs use `MathematicalPolynomialError` with invalid, unsupported, mismatch, undefined or limit codes; no incomplete polynomial is returned.

## Resource bounds

Maximum degree 127, 128 input and output terms, exponent 4096 (degree bounds apply independently), default 25,000 work units, hard maximum 100,000. A shared budget per operation covers input normalization, AST traversal, coefficient updates and multiplication pairs, repeated-squaring steps and Euclidean division iterations, including all GCD divisions. A04 independently limits coefficient digits, bit lengths and intermediate arithmetic; A02 bounds source and expanded AST. These limits are deterministic algorithmic bounds, not wall-clock or memory guarantees. Large intermediate degrees or coefficients can stop a calculation even when the final mathematical result would be small.

## Acceptance and evidence

- (x+1)^3 expands exactly to x^3+3x^2+3x+1; AST round trips verified.
- Exact long division identity p=q*s+r and deg(r)<deg(s) verified for six fixtures including zero dividend, constant divisor, rational coefficients and divisor degree larger than dividend.
- gcd(x^2-1,x-1)=x-1; additional common-factor, coprime, zero and constant cases verified. Exact division by each resulting GCD verifies common divisibility.
- Zero-polynomial division, incompatible domains and variables, unsupported ASTs, invalid data and overflow rejected.
- 35 deterministic generated polynomial pairs additionally verify distributivity, derivative product rule, and quotient/remainder reconstruction.
- 43 new focused tests; cumulative mathematical kernel 337 tests across 11 files passed. Scoped strict TypeScript including erasableSyntaxOnly passed. Dependency boundary check passed (2,702 modules, 6,751 dependencies).

No application/installer qualification; multivariate and symbolic coefficient rings, general rational functions, factorization, equation solving and integration are outside this commit.

Next: MK-B05 — basic factorization, equation solving and integration.
