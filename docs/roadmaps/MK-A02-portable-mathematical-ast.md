# MK-A02 — Portable mathematical AST v1 contract

See [MK-A01 ADR](MK-A01-native-mathematical-kernel-adr.md). Implemented in `packages/core/src/mathematicalAst.ts`, exported by `@math3d/core`. This is a separate, additive payload version, **not** version 2 of the existing expression service or any project document. It has no production execution route yet.

## Example: x² + sin(x)

```json
{
  "schemaVersion": 1,
  "symbols": [{"id":"s_x","name":"x"}],
  "root": {
    "kind":"add",
    "args":[
      {"kind":"power","base":{"kind":"symbol","id":"s_x"},"exponent":{"kind":"integer","value":"2"}},
      {"kind":"call","name":"sin","args":[{"kind":"symbol","id":"s_x"}]}
    ]
  }
}
```

| Node | Data | Notes |
|---|---|---|
| integer | value: signed decimal integer string | Canonical, no leading zeros or negative zero. Preserves integers above 2^53. |
| rational | numerator, denominator: integer strings | Positive denominator and gcd=1 required, not silently reduced. |
| decimal | value: canonical plain decimal string | Approximate representation, no exponent notation/trailing fractional zeros; does not establish accuracy or number of significant digits. |
| constant | pi, e, i | Symbolic, not automatically approximated. |
| symbol | id | Must match declared free symbol; ID and display name independent. |
| add, multiply | args (at least two) | Order preserved; no associativity/commutativity assumption. |
| list | args (0 or more) | Bounded ordered collection, not a set/matrix contract. |
| negate | operand | No folding. |
| divide | numerator, denominator nodes | Semantic domain checks deferred; 1/0 is structurally representable, not mathematically valid. |
| power | base, exponent | No simplification or branch selection. |
| call | name, args (exactly one) | Allowlisted scalar function; ln/log10/log2 are explicit; bare log rejected. |
| equation | left, right | Structural equality statement, not a proof or solved equation. |

Free-symbol IDs/names use bounded ASCII identifiers and are unique within each payload. Declaration order is canonicalized by ID. V1 deliberately has no quantifiers, lambda, variable binders or arbitrary function names. Future bindings and assumptions need their own versioned contracts. Symbol IDs are not executable identifiers and should be mapped to engine-safe names.

Only exact key sets, plain JSON records and dense arrays are accepted; accessors, custom prototypes, cycles, unknown fields, versions and nodes are rejected. The codec returns a deeply frozen detached copy. Limits: 64 levels, 2,048 node occurrences, 128 symbols/items, 256 literal digits, 262,144 canonical JSON characters. Strings are ASCII by grammar. Incoming text is bounded before parsing. Standard JSON parsing interprets duplicate input object keys by the platform JSON parser; the canonical serialized output contains unique keys. No semantic domain validation or evaluation is implied by acceptability.

## API

- `validateMathematicalAst(unknown)`: validate and normalize only structural declaration order, throw on invalid data.
- `serializeMathematicalAst(unknown)` / `parseMathematicalAst(text)`: deterministic encoding/validated decoding.
- `hashMathematicalAst(unknown)`: existing core SHA-256 structural hash; not an algebraic-equivalence proof.
- `validateMathematicalOperation(unknown)`: validate candidate F05 operation descriptor, without any execution or provider qualification.

Candidate operation payloads:
- `math.symbolic.differentiate`: expression and declared variableId.
- `math.symbolic.simplify`: expression.
- `math.numeric.evaluate`: expression and one literal binding for every declared symbol (ID-based, canonicalized order).

Actual F05 job metadata remains at the existing scientific job envelope boundary. A03/A05 add explicit domain/branch/exactness policies before dispatch is qualified; this schema contains lexical exactness only. These descriptors are not capability registry entries, and the adapter must not advertise them until verified.

Existing Graph/Real/Complex profile parser ASTs and saved source/provenance remain unchanged. A future adapter must preserve dialect-specific semantics and reject lossy conversion; existing rounded JS numeric literal nodes alone cannot reconstruct large exact integers.

## Tests

`npm run test:math:kernel` exercises the portable AST and existing math expression pipeline. Fixtures include the above expression, exact large integer, rational and decimal, log distinction, structural order, canonical/free-symbol scope, invalid fields/versions/arity, hostile accessors, cycles, deep/shared subtrees, unsupported functions and operation payloads. Normal renderer CI already runs this test file as part of its unit suite.

No solver, new parser, Wolfram engine execution, installer migration or mobile qualification is claimed in A02.

### Local verification (2026-12-15; Linux, Node 24.24.0)

| Check | Result |
|---|---|
| Baseline `npm run check:kernel:boundaries` (A01 only) | PASS: 2,645 modules / 7,631 dependencies, no violations |
| `npm run test:math:kernel` | PASS: 34 tests / 2 files (new AST and existing expression pipeline) |
| Strict scoped TypeScript noEmit on `mathematicalAst.ts` (ES2022, bundler module resolution) | PASS |
| GK19 renderer unit subset (first command of root test:kernel:gk19, including broker, lifecycle and persistence) | PASS: 113 tests / 17 files |
| Post-change `npm run check:kernel:boundaries` | PASS: 2,647 modules / 7,634 dependencies, no violations |
| Full GK19, mobile, desktop/web E2E and installed-app qualification | Not run |

Dependency install used npm ci --ignore-scripts in root and renderer; no installed Electron/Python qualification inferred. Full repository typecheck is tracked in PR evidence; these scoped checks do not claim the entire GK19 gate.
