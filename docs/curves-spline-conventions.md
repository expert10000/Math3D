# Curve spline conventions

Math3D stores Bézier, B-spline, and NURBS curves as mathematical definitions. Display tessellation is derived data and is never serialized as the curve definition.

## Canonical definition

A version 1 spline contains a stable ID and revision, name, kind, dimension, degree, ordered control points, complete knot vector, one positive weight per control point, closure/periodicity/clamping flags, and the valid parameter domain. The knot vector has `controlPointCount + degree + 1` nondecreasing entries. The valid domain is `[U[degree], U[controlPointCount]]`.

Bézier curves use a clamped two-value knot vector with endpoint multiplicity `degree + 1`; their degree is `controlPointCount - 1`. Non-rational B-splines store unit weights. NURBS weights are finite and strictly positive. Rational evaluation occurs in homogeneous coordinates before projection back to Euclidean space.

`closed` means the evaluated endpoints represent one topological point. `periodic` means the basis and control sequence repeat across the seam. `clamped` means each endpoint knot has multiplicity `degree + 1`. A definition cannot be both periodic and clamped.

## Evaluation and editing

Knot spans use the half-open convention `[U[i], U[i+1])`, with the final domain endpoint assigned to the last span. Basis values use the stable local Cox–de Boor recurrence. Bézier construction evidence uses De Casteljau levels; B-spline and NURBS evidence uses De Boor levels and the active basis values.

Control-point, knot, degree, and weight edits create a new revision. Bézier subdivision and degree elevation preserve geometry exactly. Degree reduction and knot removal return no result when reconstruction exceeds the requested tolerance. Knot insertion uses homogeneous coordinates for NURBS curves.

Join tools use these meanings:

- `C0`: coincident endpoint position.
- `C1`: equal first derivative after accounting for degree.
- `C2`: equal first and second derivatives after accounting for degree.
- `G1`: parallel tangents with the receiving curve's handle length retained.
- `G2`: `G1` plus aligned second-order shape behavior.

## Serialization

Spline JSON stores the complete version 1 definition, including control points, knots, and weights. Parsing validates the definition and returns an independent copy. Runtime evaluators, construction evidence, display samples, and undo cursor state are rebuilt and are not serialized into the curve definition.

## Correctness qualification (2026-12-09)

Version 1 remains the serialization format. Parsing now rejects inconsistent active domains, invalid clamping, non-unit weights on non-rational splines, and periodic flags without a repeating control/weight sequence and periodic knot extension. These were invalid declarations under the existing contract; no valid-data migration is required. Span lookup rejects nonfinite parameters and cannot loop indefinitely on an inconsistent definition.

First and second derivatives are evaluated by differentiating the homogeneous control net and applying the rational quotient rule. Knot arithmetic uses zero-denominator handling rather than an absolute parameter-size cutoff. Common rational weight scaling does not change evaluation.

The endpoint constraint editor currently supports two non-rational Bezier curves. C1/C2 account for both degree and parameter-domain span; G1 retains the receiving curve's original handle length, and G2 matches the corresponding curvature under tangent scaling. Unsupported B-spline/NURBS joins are unavailable explicitly, rather than applying Bezier endpoint formulas to another basis.

## Fitting recorded points (2026-12-09)

`fitSplineToPoints` and the yielding `fitSplineToPointsSteps` create a non-rational, clamped B-spline of degree 1–3. The method solves endpoint-constrained least squares using banded Givens QR. It does not form normal equations or a dense sample-by-control matrix. Provided strictly increasing parameters are retained; otherwise normalized chord length is used, with uniform parameters for a constant point set. Consecutive repeated positions may share a chord parameter. Knot placement uses parameter quantiles for approximation and standard averaged knots for interpolation. Rank-deficient requests fail explicitly rather than selecting points as a fallback.

Each result retains the canonical definition, original observations, assigned sample parameters, individual Euclidean residuals, maximum and RMS residual, requested tolerance, and whether the measured maximum meets it. Residuals are evaluated from the resulting canonical spline at the recorded parameters. This criterion is not a nearest-point distance, an error bound between observations, or a proof that the source curve is approximated everywhere. Endpoint positions are preserved. A closed fit uses a clamped basis; periodic derivative continuity is not imposed.

Limits are 100,001 observations (including a possible closing observation), 25,000 controls, and the caller's worker/transfer budget. Local basis evaluation visits only degree + 1 controls, so residual measurement does not scan the entire control net for each point. Coordinates are normalized during solving and restored before canonical residual measurement.
