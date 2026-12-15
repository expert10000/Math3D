# MK-D03 — Native curvature and discrete curvature comparison

Third incremental Phase D commit, following MK-D02 (6da0fb7525e4658537d1607d95f7f9f9b5d1d47f). D03 consumes existing qualified D01 derivative evidence and D02 metric results. It introduces a shared native pointwise curvature operator and an aligned comparison with the existing Mesh curvature estimator, without replacing the existing Surface or Mesh processing paths.

## Native curvature

- Public operator descriptor `MATHEMATICAL_SURFACE_CURVATURE_OPERATOR`, reusable `computeMathematicalSurfaceCurvature(metric)` and convenience `mathematicalSurfaceCurvatureFromDifferential(differential, orientationSign)`.
- Gaussian curvature K = (eg - f²)/(EG - F²), mean curvature H, coordinate shape operator S = I⁻¹ II and the same operator in the oriented orthonormal tangent frame. The determinant/trace are evaluated in the physical frame to avoid interpreting a non-Euclidean-symmetric chart operator as a Euclidean symmetric matrix.
- Ordered principal curvatures k1 >= k2, with a stable determinant division for the smaller eigenvalue when available. Ambient unit principal directions are recovered from the symmetric 2×2 eigenproblem in the orthonormal tangent frame; the scaled eigen residual is checked. Directions are unoriented lines (the sign of an eigenvector is not unique).
- Sign convention: II uses the selected normal; S = I⁻¹ II. Outward-convex surfaces have negative principal curvature under this convention. Reversing the normal preserves K, negates H, negates/swaps ordered principal curvatures and swaps the associated directions.
- Umbilic direction withholding: numerical principal-gap threshold max(1e-10, 1e-8 * max(|k1|, |k2|)); an umbilic is a complete scalar result, not a missing scalar. Tolerances depend on units and are not an analytical certificate for a continuous surface.
- Requires D02 regularity, qualified inverse and normal/second-form evidence. Degenerate, unresolved or ill-conditioned inputs do not supply unsupported curvature; numerical range failures are explicit nulls/partial diagnostics. Finite-difference results retain the D01 approximation evidence. No exact symbolic tensor AST, arbitrary precision or certified interval curvature is claimed.

## Aligned discrete comparison

The renderer adapter `compareNativeSurfaceMeshCurvature(plan, side, settings, orientationSign, control)` takes an expression-backed D01 two-parameter surface, samples a bounded open rectangular parameter chart (5–33 vertices per axis), and generates a temporary Float32 triangle mesh. UV coordinates, physical vertex indexes and source generation are recorded together; no nearest-neighbor association, imported mesh matching, seam welding or inferred correspondence is used. Closed endpoints may be distinct coincident boundary vertices. Open endpoints and finite-difference policy use a fixed interior inset for reproducible refinement. Missing positions do not generate fake vertices or bridged faces.

The chart is passed through the *existing* Mesh implementation `computeMeshDifferentialGeometry`, identified by its version-2 angle-defect/cotangent/shape-operator estimator descriptor. Barycentric vertex area and the estimator's boundary treatment are unchanged. Only matching qualified interior vertices contribute to K/H comparison. Grid edges, mesh boundary warnings (including holes), invalid native/mesh results, nonfinite errors and ambiguous normal alignment are masked. The estimator's principal-direction fit is not used as a K/H eligibility requirement. Both vertex positions and the actual generated mesh artifact plus vertex-to-cell relation are returned for reuse by subsequent consumers; no scene/document is published automatically.

Mesh H convention is positive outward convex; D03 uses the opposite sign for the *same* oriented normal. The mesh H is therefore multiplied by minus the sign of the mesh-normal/native-normal dot product; absolute dot must be at least 0.8. K is orientation invariant. The comparison records signed differences (aligned discrete minus native), per-vertex quantization distance, warnings/status, and per-field RMSE, max absolute error and mean signed bias. No missing or singular values are treated as zero errors.

`compareNativeSurfaceMeshRefinement` compares 9×9 and 17×17 charts using identical bounds and reports common qualified interior vertex statistics (nested UV grid). It does not assert universal monotone convergence. Statistics are from Float32 mesh samples and are estimator-dependent. Derivative work/evaluations are bounded in aggregate, cancellation/deadline checked between evaluations and before/after the existing bounded mesh calculation. The grid cap bounds the estimator itself; the estimator is synchronous and not interruptible mid-call.

## Inspector / integration

The D02 point inspector displays K, H, k1, k2, both shape matrices, principal directions or umbilic/unavailable status, eigen residual and orientation. The existing source-orientation switch also changes D03 results for inspection only.

A separate explicit comparison panel supports 9×9, 17×17 and 33×33 maps, a 9→17 refinement study, selectable K/H **signed error** maps with symmetric negative/zero/positive scale, separate gray missing cells, exact sample/vertex details and error summary. It uses the current D01 plan/policy, not a second formula or rendering engine. No existing curvature color scales are changed. This provides a shared result and generated-mesh mapping suitable for Mesh and Atlas integration; it does not yet publish a mesh/project result, overlay errors on the 3D scene, or support arbitrary imported meshes. The external Atlas publication/open-in-Math3D workflow is reserved for MK-D06.

## Acceptance

| Fixture | Reference |
|---|---|
| Plane, including skew chart | K=H=k1=k2=0, umbilic |
| Sphere radius 2 | K=1/4, outward H=-1/2, normal reversal changes sign, poles unavailable |
| Cylinder radius 3 | K=0, H=-1/6, k1=0, k2=-1/3; axial/azimuthal directions |
| Ring torus R=4, r=2 | K=cos(v)/(2(4+2cos(v))), H=(-cos(v)/(4+2cos(v))-1/2)/2, outer/interior/inner |
| Skew saddle chart | Non-symmetric coordinate operator, K=-4, H=0, k1=2, k2=-2 and correct physical eigendirections |
| Anisotropic curvature | Small nonzero principal eigenvalue retained by determinant division |
| Degenerate/inverse-withheld | No curvature/normal directions invented |
| Matched plane mesh | 49/49 interior 9×9 samples, boundary excluded, K/H RMSE near zero, vertex artifact relation |
| Matched cylinder mesh | Correct signed H on both selected orientations, K/H bounded errors |
| Torus refinement | 49 common qualified UV samples, finite per-resolution error statistics |
| Finite-difference refinement | Same fixed interior bounds in both grids, no periodic boundary fallback |
| Invalid/cancelled/limit | Mask and budget evidence preserved; no fake zeros |

## Verification

13 focused D03 fixtures (core + existing Mesh estimator) plus 11 D02, 9 D01 and 17 C06 regression fixtures (50/50) passed locally through Node's test runner with a Vitest import bridge. The actual existing mesh estimator and vertex-link code were fetched at the pinned base, executed unchanged, with the local core barrel and mesh input type facade limited to the required real definitions. Scoped strict TypeScript for the new core, comparison adapter and numerical fixtures passed; changed TSX transpiled without diagnostics. Two new static renderer inspector tests are registered with the renderer test suite but not executed locally because the complete renderer dependencies/configuration were unavailable. Full GitHub CI, UI rendering/interaction and renderer build qualification remain separate gates.

## Follow-on

MK-D04: native vector field gradient, divergence and curl. MK-D06: explicit Atlas-to-native-computation and mesh evidence relations, using the D03 curvature data and qualified correspondence rather than guessing a mesh mapping.
