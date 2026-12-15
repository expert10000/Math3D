# MK-B06 — Exact linear algebra

Status: native core matrix/vector arithmetic and rational Gaussian elimination using A03 type descriptors and A04 exact scalar arithmetic. No external CAS dependency, persisted project schema, UI or broker registration changes. No change to existing geometry/topology authorities.

## Public value contracts and APIs

`MathematicalExactMatrix` and `MathematicalExactVector` are immutable v1 values: an A03 matrix/vector type descriptor with exact rational scalar elements and dense, detached arrays of A04 canonical integer/rational literals. Integral rationals normalize to integer literals. All arithmetic is in Q, including integer inputs. Constructors take exact literal arrays (not JavaScript numeric arrays or arbitrary AST expressions); validation checks wire fields, shapes, scalar domain/exactness, and literal canonicality. No implicit interpretation of legacy list ASTs, no double-precision approximation, no symbolic or complex matrix evaluation.

- `createExactMathematicalMatrix`, `createExactMathematicalVector`, `validateExactMathematicalMatrix`, `validateExactMathematicalVector`: construction and boundary validation.
- `identityMathematicalMatrix`, `transposeMathematicalMatrix`, `addMathematicalMatrices`, `subtractMathematicalMatrices`, `scaleMathematicalMatrix`, `multiplyMathematicalMatrices`: exact matrix arithmetic with shape checks.
- `addMathematicalVectors`, `subtractMathematicalVectors`, `scaleMathematicalVector`, `dotMathematicalVectors`, `multiplyMathematicalMatrixVector`: exact vector and matrix-vector operations.
- `rowReduceMathematicalMatrix(a, {form, ...options})`: deterministic echelon form or reduced row echelon form (RREF, default); returns source, row-operation trace, pivot columns and rank on completion.
- `rankMathematicalMatrix`: echelon reduction with exact rank and trace.
- `replayMathematicalRowOperations(a, operations, options)`: validates and applies a complete trace or prefix; no untrusted functions or implicit indices.
- `determinantMathematicalMatrix`: square-matrix determinant by unscaled echelon reduction, diagonal product and swap parity; a rank-deficient square matrix has determinant zero.
- `invertMathematicalMatrix`: exact reduction of [A | I], verifies both A times inverse and inverse times A equal I before returning a value. A rank-deficient square matrix is singular.
- `nullspaceMathematicalMatrix`: basis vectors from RREF, free columns, rank and exact zero residuals.
- `solveMathematicalLinearSystem(A, b, options)`: exact single-right-hand-side solution, coefficient and augmented ranks, particular solution (free coordinates zero), free columns, nullspace basis and residual vectors. Supports square, underdetermined and overdetermined systems.

`NATIVE_MATHEMATICAL_SYMBOLIC_CAPABILITIES.linearAlgebra` declares local core capability only.

## Row operation history

Rows and pivot columns use zero-based indices. At each column the first nonzero remaining pivot is selected. Echelon form uses swaps and elimination below pivots (no row normalization). RREF scales pivots to one and eliminates above and below. Supported trace operations:

- `{kind:"swap", first, second}` — exchange distinct rows.
- `{kind:"scale", row, factor}` — multiply row by a nonzero exact rational factor.
- `{kind:"add", target, source, factor}` — add an exact multiple of a distinct source row to a target row.

Each operation is computed atomically before mutation or trace commitment. A limit returns a replayable prefix, null final matrix/rank and a limit status, never a falsely completed reduction. The pivot list then covers only fully processed pivots. For augmented solves/inverses the pivot column limit excludes the right-hand block; the trace acts on the entire augmented matrix, reducing only the coefficient block (not claiming full augmented RREF for inconsistent/singular cases). Replay checks data shape, row indices and elementary operation constraints; later B07 will add unified derivation integrity and persisted provenance.

## Exact classification and verification

| Status | Meaning |
| --- | --- |
| value | Completed row reduction, determinant, inverse or nullspace |
| singular | Square matrix has rank smaller than its dimension; no inverse |
| unique | Consistent system, rank equals number of unknowns |
| underdetermined | Consistent system, rank smaller than number of unknowns |
| inconsistent | An eliminated row has zero coefficients and nonzero right side; augmented rank exceeds coefficient rank |
| limit | Work, shape, exact coefficient or trace bound prevented a complete/verified result |

For a consistent system, return the affine solution family x = x0 + sum(t_j v_j), where the v_j are homogeneous nullspace basis vectors and the t_j are arbitrary scalars. The free coordinates of the basis form an identity matrix; pivot coordinates come from the RREF. Every returned basis vector is checked by exact multiplication A v_j = 0. The particular solution is checked by computing A x0 − b = 0; inconsistent systems have no particular solution or residual but can still return the homogeneous basis. Inverse verification and residual checks share the elimination work budget. If verification cannot finish, no inverse, particular solution or basis is returned as verified. Rank-only computation does not need those extra checks.

Input errors use typed `MathematicalLinearAlgebraError` codes invalid, unsupported, shape, or limit. Unsupported symbolic, approximate and complex entries are not coerced or evaluated; callers can present them as unresolved or route them to a separately declared backend. Basic arithmetic and replay throw a typed limit on exhaustion; traced calculations return explicit limit outcomes after valid input. Empty matrices/vectors are not supported (a trivial nullspace is represented by an empty basis array, not a length-zero vector).

## Resource bounds

Mathematical value dimensions up to 64 and at most 2,048 cells, including augmented matrices; a square inverse has a maximum dimension of 32 because its augmented matrix has twice the width and cell count. Defaults: 100,000 work units, 4,096 row operations, 1,048,576 serialized operation characters; hard limits 250,000, 8,192, 2,097,152. Work accounts for bounded loops, coefficient-operation groups, construction and verification; input validation is independently dimension/cell-bounded. A04 independently caps exact intermediate and output coefficient sizes. Trace storage counts serialized elementary operations, not the already shape-bounded source/result arrays. These algorithmic bounds are not wall-clock or memory guarantees; a large intermediate may stop an otherwise mathematically valid computation.

## Acceptance and evidence

- [[1,2],[3,4]] has determinant −2 and inverse [[−2,1],[3/2,−1/2]]; both exact identity products verified.
- Gaussian elimination, RREF, skipped pivot columns, rank and row trace replay verified against independent row arithmetic.
- Rational coefficients, exact values beyond IEEE-754 precision, rectangular matrix products, transpose and vector arithmetic verified.
- Singular matrices, nonrectangular arrays, unsupported entries, incompatible shapes and invalid row traces rejected.
- Unique, consistent overdetermined, underdetermined, inconsistent and zero-coefficient systems verified with exact residuals, rank-nullity and basis independence.
- Determinant checked with independent formulas and multiplicativity; deterministic generated matrix/system corpus verified.
- Work/row-operation/trace and coefficient overflow checks ensure only atomic replayable prefixes, and exhaustion after elimination cannot produce unverified inverse or solution outputs.
- 33 new focused tests; cumulative mathematical kernel 396 tests in 13 files. Scoped strict TypeScript including erasableSyntaxOnly passed. Dependency boundary check passed (2,706 modules, 6,767 dependencies).

No application/installer qualification or eigenvalues, decompositions, complex matrices or arbitrary symbolic entry claim.

Next: MK-B07 — replayable mathematical derivations.
