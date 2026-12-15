# MK-C04 — Stable linear algebra and interpolation

## Shared core implementation

- `mathematicalNumericLinearAlgebra.ts`: finite real dense binary64
  matrix/vector addition, scaling, transpose, products and dot products.
  Explicit shape, finite-value, work, deadline and cancellation diagnostics.
- LU decomposition with partial row pivoting of a globally scaled square matrix.
  The returned factors satisfy `A[permutation, :] / scale = L U`; pivot
  count and row swaps are recorded. The solver uses triangular substitution.
  Factor reconstruction residual and solution residual are independently
  evaluated, and inverse infinity-norm condition estimation uses bounded
  triangular solves against identity columns. A computed zero pivot is
  labelled singular (not an exact singularity proof); small estimated
  reciprocal condition is labelled near-singular, even when residual is small.
- Thin QR with column-pivoted Householder reflections, not normal equations.
  `A[:, permutation] / scale = Q R`. The rank threshold is configurable
  relative to the largest diagonal magnitude; reconstruction and QᵀQ
  diagnostics check the decomposition. Least squares checks the normalized
  normal-equation residual, not the size of the data residual alone. A rank
  deficient design returns no unique answer. The reciprocal condition estimate
  refers to R, not the rectangular A. Underdetermined / minimum-norm solving
  is explicitly unsupported.
- Solver residuals include absolute Euclidean norm (when representable),
  relative-to-RHS norm (when defined), normwise backward error and scaled
  normal residual. Common scale normalization reduces avoidable overflow.
  Residuals and conditioning are estimates in binary64, not proofs; near
  singular or unconverged candidates must not be interpreted as qualified
  answers.
- Symmetric eigensolver: scaled cyclic Jacobi rotations for real symmetric
  matrices only; nonsymmetric input is rejected rather than silently
  symmetrized. Sorted eigenvalue/eigenvector pairs, deterministic sign choice,
  residual against the original matrix and orthogonality evidence. Sweep
  exhaustion preserves explicitly unconverged candidates, while computation
  budget/cancellation returns no eigenpairs. Repeated eigenvectors need not
  be unique.
- `mathematicalInterpolation.ts`: linear and cubic piecewise interpolation
  with strictly increasing finite knots. Cubic requires an explicit natural
  (zero endpoint second derivatives) or clamped (specified endpoint slopes)
  boundary condition. The tridiagonal second-derivative system is solved in
  linear work. Segment coefficients use normalized local coordinate
  `t=(x-left)/(right-left)`. Binary search selects the segment; value and
  first/second derivatives are evaluated. Interior linear kinks return null
  derivatives; endpoint derivatives are one-sided. Extrapolation is disabled.
  Knot, C1/C2 and endpoint-condition residuals are checked against relative
  1e-10 verification thresholds. Extreme nonrepresentable arithmetic is
  reported, not silently regularized.
- `mathematicalNumericLinearReference.ts`: opt-in comparison of a numerical
  square-system solution with B06 from genuinely exact matrix/vector inputs.
  Returns exact reference coefficients and approximate maximum absolute
  difference when a unique reference and usable numerical solution exist.
  Input rational-to-binary64 conversion may round; the observed difference
  includes input and computation error. Unrepresentable conversions and
  bounded B06 failures are explicit. No promotion of rounded floats to exact
  symbolic numbers. B06 has its own bounded work and trace budgets.

## Scope and limits

The shared APIs are exported through `@math3d/core`. No new package dependency.
Small dense matrices only (64 rows/columns, 4,096 cells, 4,000,000 work units,
100 eigensolver sweeps), up to 2,048 interpolation knots. Work counters are
algorithmic units rather than hardware FLOPs. Cancellation/deadline checked in
numerical matrix loops; exact reference B06 uses its independent bounded work
and is checked before/after. Existing Graph spline/regression, Geometry/Curve,
Surface and vector-field code continue using their current authorities.
No implicit migration of an existing document schema or scientific result.
No new end-user UI or installed-app qualification is claimed.

## Acceptance

- Exact B06 comparisons on integer/rational inputs; pivot-required system
  and known well-conditioned systems have a relative RHS residual <= 1e-10.
- Computed singular / near-singular / rank-deficient cases distinguished,
  and invalid inputs, cancellation, work and dimension limits checked.
- Rectangular noisy least-squares fixture matches the analytic fit, with
  nonzero data residual but small normal residual.
- Symmetric eigenpairs verified by eigenpair residual <= 1e-10, repeated
  eigenvalues, zero matrix, scaled inputs and unresolved sweep diagnostics.
- Linear/natural/clamped interpolation hits knots, natural C2 and clamped
  boundary conditions verified; clamped cubic reproduces x³ on nonuniform
  knots; duplicate knots and extrapolation rejected.

Local validation: 533/533 cumulative kernel tests (22 new), 67/67 targeted
Graph, Curve, Surface and vector-field regression tests, scoped TypeScript
validation and dependency architecture checks. Remote CI is a separate gate.

## Local deterministic performance baseline

Run `npm run benchmark:math:linear` (seed 0x4d4b4334, nine warm runs;
Node v24.24.0, Linux x64; local host only). The script checks residual before
recording timing. This is a baseline, not a speedup or general guarantee.

| Fixture | Median ms | Maximum measured relative residual (knot residual is absolute) |
| --- | ---: | ---: |
| LU 24×24 | 1.78 | 2.46e-16 |
| QR 48×24 | 4.56 | 3.87e-16 |
| Symmetric eigen 24×24 | 2.12 | 3.29e-14 |
| Natural cubic 1001 knots | 1.32 | 3.47e-18 |

Next: MK-C05 — automatic differentiation.
