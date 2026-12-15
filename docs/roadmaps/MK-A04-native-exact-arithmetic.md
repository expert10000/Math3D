# MK-A04 — Native exact integer and rational arithmetic

Extends [MK-A02](MK-A02-portable-mathematical-ast.md) and [MK-A03](MK-A03-mathematical-types-and-domains.md). Implementation: `packages/core/src/mathematicalExactArithmetic.ts` exported by `@math3d/core`. Exact literals remain A02 AST values; no new persisted format, no changed project schema, no registered scientific job or provider capability.

## Native API

| Function | Contract |
|---|---|
| makeExactInteger | Canonical signed decimal string → frozen integer literal |
| makeExactRational | Canonical signed numerator/denominator strings → reduced rational with positive denominator |
| validateExactMathematicalValue | Validate exact wire data via existing AST validator; reject noncanonical ratios and approximations |
| parseExactMathematicalValue / serializeExactMathematicalValue | Bounded JSON codec for existing exact literal shape |
| addExact / subtractExact / multiplyExact | Exact arithmetic; integer result for two integer inputs, otherwise rational |
| divideExact | Always rational; a zero divisor is a domain error |
| negateExact | Preserve integer/rational kind |
| compareExact | -1, 0, or 1 using exact cross-products |
| gcdExact / lcmExact | Integer literals only, nonnegative result; gcd(0,0)=0, lcm(0,a)=0 |
| powerExact | Exact integer exponent only; negative exponents return rational; 0^0 is indeterminate and 0^negative is division by zero |

Rational results retain their kind even if denominator=1. Narrowing to integer is not implicit. There is no floating-point conversion, no approximation API, arbitrary precision beyond the wire budget, complex arithmetic, symbolic simplification or expression evaluation in this commit.

Examples:

```ts
addExact(makeExactRational("1", "3"), makeExactRational("1", "6"))
// { kind: "rational", numerator: "1", denominator: "2" }

gcdExact(makeExactInteger("84"), makeExactInteger("30"))
// { kind: "integer", value: "6" }

makeExactRational("-2", "-4")
// { kind: "rational", numerator: "1", denominator: "2" }

powerExact(makeExactInteger("-2"), makeExactInteger("-3"))
// { kind: "rational", numerator: "-1", denominator: "8" }

addExact(makeExactInteger("9007199254740993"), makeExactInteger("1"))
// { kind: "integer", value: "9007199254740994" }
```

All inputs/outputs use JSON-safe decimal strings. The public constructors normalize signs and gcd; external wire data is required to be canonical already. Decimal numbers or JS Number values are not accepted as exact integer operands. In v1 a rational exponent with denominator 1 must still be explicitly supplied as an integer rather than silently narrowed.

## Limits and algorithm

- 256 decimal digits per integer, numerator or denominator (same as A02); 851-bit maximum operand and output size. Check decimal length before BigInt construction.
- Up to 1,703 bits for bounded rational intermediates: two 851-bit components can multiply to 1,702 bits and their sum can use 1,703. Normalize before checking final limits to allow cancellation. Cross-cancel factors before multiply/divide; gcd-based common denominator for add/subtract.
- Euclidean gcd uses pure BigInt; the internal shared primitive replaces the original duplicate A02 gcd while preserving behavior. Existing domain-specific Sage and elliptic-curve APIs are untouched.
- Signed exponent magnitude ≤4096, checked before work. Exponentiation by squaring checks product bounds before multiplication and resulting bit length after multiplication. No unbounded BigInt exponentiation; no output exceeding either bit or digit budget.
- Standalone codec capped at 640 JSON characters, checked before JSON.parse. Output canonicalization reused from core. Exact inputs are validated/copied by the current AST boundary, including rejection of accessors, foreign prototypes and extra fields.
- Typed arithmetic errors: invalid-exact-value, integer-required, division-by-zero, indeterminate-power, resource-limit. Errors are not NaN, infinity, approximate answers or successful F05 results.

## Verification

Run the focused suite with `npm run test:math:kernel`. It includes 31 new exact-arithmetic tests and 100 reproducibly seeded rational triples exercising addition/subtraction/multiplication/division against independent cross products, normalization by gcd, comparisons, exact distributivity/associativity and additive inverses. Also covers signs, zeros, above-safe-integer input, powers, unsupported types, round-trip codecs, resource boundaries and rational intermediate cancellation.

Portable-host smoke: a browser-targeted ES2022 bundle built using the existing renderer esbuild and was executed in a clean Node VM context without supplied Node globals. It produced 1/2 exactly for 1/3+1/6. This is a portability smoke for pure JS, **not an actual browser/Electron/Android run**. Chromium wrapper exists locally but its executable is absent; physical mobile and installed-app qualification remain pending.

Reproduction from repository root:

```sh
renderer/node_modules/.bin/esbuild packages/core/src/mathematicalExactArithmetic.ts --bundle --platform=browser --target=es2022 --format=iife --global-name=Math3DExact --outfile=/tmp/math3d-exact-browser-smoke.js
node -e 'const fs=require("node:fs"),vm=require("node:vm");const c=vm.createContext({});vm.runInContext(fs.readFileSync("/tmp/math3d-exact-browser-smoke.js","utf8"),c);const s=vm.runInContext("JSON.stringify(Math3DExact.addExact(Math3DExact.makeExactRational(\"1\",\"3\"),Math3DExact.makeExactRational(\"1\",\"6\")))",c);if(s!==JSON.stringify({kind:"rational",numerator:"1",denominator:"2"}))throw Error(s);console.log(s)'
```

MK-A05 is next: assumptions, domain predicates and conditional results. Do not reuse exact arithmetic to silently discharge symbolic domain obligations.

### Local verification (2026-12-15; Linux, Node 24.24.0)

| Check | Result |
|---|---|
| Scoped strict TypeScript noEmit on mathematicalExactArithmetic.ts | PASS |
| npm run test:math:kernel | PASS: 112 tests / 4 files (31 new, 81 existing) |
| Seeded property cases | PASS: 100 deterministic rational triples |
| Browser-targeted bundle + isolated JS VM smoke | PASS: exact 1/2 |
| npm run check:kernel:boundaries | PASS: 2,652 modules / 7,645 dependencies |
| Full repository TypeScript, actual browser/Electron/mobile and installed-app qualification for this head | Not qualified by these checks; tracked by normal PR evidence |

No application UI, provider capabilities or existing project schemas are changed.
