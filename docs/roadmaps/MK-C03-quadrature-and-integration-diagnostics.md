# MK-C03 — Quadrature and integration diagnostics

## Implementation

- Shared native core: `integrateMathematicalNumeric(request, control)` in
  `packages/core/src/mathematicalQuadrature.ts`. Real binary64-only evaluation
  uses the C01 compiled portable expression and explicit bindings/assumptions.
- Composite trapezoid and Simpson rules repeatedly double the subinterval count.
  Simpson requires an even initial subinterval count. The global successive
  difference divided by 3 (trapezoid) or 15 (Simpson) estimates truncation error.
- Adaptive Simpson seeds an ascending partition, compares a coarse Simpson panel
  against two halves, and splits the leaf with the largest estimated error;
  ties resolve leftmost. The integral is the sum of the finer Simpson values,
  and the error estimator is the sum of the local absolute differences / 15.
  No extrapolation correction is added. Reversed bounds negate the result
  but panel records remain ascending. Equal finite bounds yield zero only
  after validating the sample.
- The stopping criterion is estimated error <= max(absolute tolerance,
  relative tolerance × absolute estimate). All estimates are heuristic,
  not certified error bounds or a proof of integrability. Unsampled narrow
  spikes, jumps, singularities and aliasing may escape detection.
- The result records normalized settings, evaluations, operations, refinement
  history, final ordered panels and observed invalid samples. It separates
  converged, unconverged, invalid, unsupported and cancelled states. An
  exhausted budget preserves only the latest full partition, never an
  incomplete sum. A sampled invalid value invalidates the integral; prior
  trace rows remain historical only. Invalid domain boundaries and infinite
  bounds are rejected, not treated as improper integrals.
- Work limits: at most 16,385 unique samples/16,384 composite subintervals,
  2,048 adaptive leaves, depth 24, 2,000,000 expression operations; defaults
  are bounded too. Deadline and cooperative cancellation are checked during
  evaluation and subdivision.
- B05 comparison evaluates the bounded exact rational polynomial
  antiderivative at the exact binary64 endpoint rationals and subtracts
  them. It is an independent optional reference on converged, assumption-free
  exact polynomials without additional bindings. The numeric difference is
  approximate. The C02 endpoint conversion is shared. Rounded legacy Graph
  numeric leaves are not silently promoted to exact literals; comparison is
  unavailable for such expressions.
- Graph > Calculus > Integration > Native quadrature provides methods,
  bounds, tolerance, budget, cancellation, estimate/error, sampled singularity
  marker, refinement and panel selectors, sampled signed-area polygons and
  JSON export. The preview draws actual sampled polygons (not the Simpson
  interpolating polynomial); for large partitions only the selected panel
  is drawn. Worker execution has a bounded synchronous fallback. Existing
  legacy quadrature and improper-integral routes remain unchanged.

## Acceptance

- All three methods integrate x² on [0,1] and sin(x) on [0,π] within 1e-8.
- Reversed bounds, signed and zero-width integrals, B05 exact reference 1/3
  (and -1/3 reversed), exact noninteger binary64 endpoints.
- Invalid samples, unsupported open/infinite intervals, budget exhaustion,
  subdivision resolution/depth diagnostics, cancellation, deterministic
  ordered adaptive partitions, Graph dialect and document identity tested.
- UI checked by static component rendering; interactive desktop/installed
  application and future surface integration are not qualification claims.
- CI on the remote branch remains a separate gate.

Next: MK-C04 — stable linear algebra and interpolation.
