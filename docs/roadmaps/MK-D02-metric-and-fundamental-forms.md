# MK-D02 — Metric and fundamental forms

The second Phase D commit follows MK-D01 (9ebb39ae54abd9433cc712278c84e68987f741f7). It consumes previously qualified D01 jets, uses the same derivative policy and source generation, and does not change saved Curve/Surface schemas or the established renderer differential/curvature pipeline.

## Native shared mathematical service

`computeMathematicalSurfaceMetric(differential, orientationSign)` derives a pointwise, typed, binary64 result from a real two-parameter map into three-dimensional space. `evaluateMathematicalSurfaceMetric(plan, point, settings, orientationSign, control)` is a convenience route through D01. The result retains the derivative status/reason, method, source, parameters, position, rank evidence, finite-difference diagnostics and derivative work/evaluation accounting.

For the ordered parameters (u,v), the service computes:

- First fundamental form: E = r_u·r_u, F = r_u·r_v, G = r_v·r_v; the metric tensor is I = [[E,F],[F,G]].
- Area element A = ||r_u × r_v|| and determinant det(I) = A². The cross-product expression avoids subtracting two nearly equal squared metric terms.
- Oriented unit normal n = s(r_u × r_v)/A for sign s = +1 or -1. A right-handed orthonormal tangent frame has t1 × t2 = n. Its first tangent follows increasing u.
- Inverse metric at qualified regular points. The normalized 2×2 closed form avoids direct subtraction E G - F². The inverse candidate is verified against the represented metric by the infinity norm of I I⁻¹ - identity. A dedicated fixed-size numerical formula is used instead of a general matrix decomposition.
- Second fundamental form: e = n·r_uu, f = n·r_uv, g = n·r_vv; II = [[e,f],[f,g]]. Reversing the selected normal reverses II and the appropriate frame direction, not I, area, length or angle.
- `measureMathematicalSurfaceDirections` computes local parameter-direction lengths, inner product and angle in radians by mapping directions through the Jacobian (equivalent to evaluation of the metric bilinear form). Using atan2 of the normalized cross and dot products avoids a poorly conditioned acos near 0 or π. A zero direction has length zero but no angle.

No exact symbolic tensor AST is claimed; symbolic differentiation is a selectable D01 policy, while the evaluated forms are binary64.

## Degeneracy and numerical qualification

- D01 must deliver a valid two-parameter, three-component jet. Degenerate or unresolved rank may still have a representable first form and area estimate, but must never supply a normal/frame, inverse, second form or local direction measurements.
- Even if custom rank tolerances admit a point as regular, an angle sine between tangent columns at or below 64 machine epsilons makes the normal numerically unresolved. No normalization is attempted.
- The metric condition estimate is the square of D01's stretch ratio, i.e. the 2-norm condition of the Gram metric. An inverse is withheld for condition above 1/(64 eps), undefined condition, an unrepresentable candidate, or an infinity-norm residual greater than 1e-8. A qualified normal/second form may remain available when only the inverse is withheld; result status is partial. These are conservative numerical safeguards, not global geometry proofs.
- Range failures are explicitly marked (null plus diagnostic); an unrepresentable nonzero area/determinant is not reported as zero. A determinant may be unrepresentable even when area and inverse remain representable. True rank deficits can yield tiny nonzero area estimates from rounded trigonometric coordinates.
- Direction measurements are pointwise; they are not integrated path length, global surface area, geodesic distance or curvature. Coordinates and tolerances retain the D01 units/parameter scaling. Finite-difference evidence remains approximate and no fallback changes the requested derivative policy.
- Derivative limits and cancellation are propagated without retry. Each metric evaluation after D01 is fixed-size arithmetic; no loops over unbounded input or extra expression evaluations.

## Shared Surface inspector

The D01 Surface inspector now exposes **Metric and fundamental forms (D02)** after a selected-point derivative evaluation. The panel displays coefficients and matrices I and II, determinant, area element, inverse and its qualification, oriented normal/frame, and a local direction calculator. Its default sign follows a recorded parameter-cross orientation when present; switching sign is an inspection-only operation. Other orientation conventions are not guessed. The same D01 generation and selected parameter evidence are consumed without re-evaluation. Curve inspection and existing Surface visualization, mesh curvature and saved scientific results are unchanged.

## Acceptance corpus

| Fixture | Expected evidence |
|---|---|
| Skew plane (2u+v,3v,0) | E=4, F=2, G=10, det I=36, area=6, II=0; inverse residual and three policies agree |
| Sphere radius 2 | E=4 sin²v, G=4, selected outward normal, e=-2 sin²v, g=-2; poles withhold inverse and normal |
| Cylinder radius 3 | E=9, F=0, G=1, e=-3, f=g=0 |
| Torus R=4, r=2 | E=(4+2 cos v)², F=0, G=4; area=2(4+2 cos v), e=-(4+2 cos v)cos v, g=-2; inner/outside/interior |
| Orientation reversal | Flip n and II while I, inverse, area and direction measurement remain unchanged |
| Nonorthogonal directions | Local lengths, inner product, opposite direction angle and undefined zero-vector angle |
| Exact rank collapse | Constant and collinear maps withhold singular normalization, inverse and II |
| Near-parallel parameter axes | Positive stable determinant; poor-condition inverse withheld; stricter normal guard for permissive rank settings |
| Binary64 range | Extremely large/small scaling: determinant unavailable but regular metric and qualified inverse remain |
| Unavailable derivative | D01 singular/undefined, outside domain, canceled or unsupported shape preserved or rejected |

## Verification

11 focused D02 fixtures plus 9 D01 and 17 C06 regression fixtures (37/37) passed using Node's test runner with a local Vitest import bridge against the available source snapshot. Strict scoped TypeScript checking passed; changed TSX transpiled without diagnostics. Two static inspector tests are registered with the renderer's native Vitest suite but were not executed locally because the complete renderer dependencies/configuration were unavailable. Full GitHub CI, UI interaction and renderer build qualification are separate gates.

## Follow-on

MK-D03 can consume this typed I, II, oriented frame and explicit qualification metadata to implement Gaussian and mean curvature, shape operator, principal curvatures/directions and comparison with discrete mesh estimates. Curvature computation and mesh comparison are deliberately not introduced in this commit.
