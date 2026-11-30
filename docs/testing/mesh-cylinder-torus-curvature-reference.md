# Mesh cylinder and torus curvature references

These independent analytic oracles extend the Catenoid reference for roadmap
`SCI-21-05`. The focused gate is
`renderer/src/mesh/meshCurvatureNumericalReference.test.ts`.

## Physical sources and correspondence

Coordinates are in a declared source length unit `L`; `K` and `H` are in
`L^-2` and `L^-1`, respectively. Both meshes use outward triangle winding.
The method is `computeMeshDifferentialGeometry`, with angle-defect Gaussian
curvature, cotangent mean curvature, barycentric vertex area, and the Mesh
method parameter version `2`.

| Surface | Parametric physical point | Analytic `K` | Analytic outward `H` | Included vertices |
| --- | --- | --- | --- | --- |
| Open cylinder, `r=2L`, `z` in `[-1L,1L]` | `(r cos(theta), r sin(theta), z)` | `0` | `1/(2r)=0.25 L^-1` | All interior axial rings; both end rings excluded |
| Closed ring torus, `R=2L`, `r=0.75L` | `((R+r cos(phi)) cos(theta), (R+r cos(phi)) sin(theta), r sin(phi))` | `cos(phi)/(r(R+r cos(phi)))` | `(R+2r cos(phi))/(2r(R+r cos(phi)))` | Every vertex, including both periodic seams |

Each oracle value is evaluated at the parameter point used to create that
same indexed vertex. No nearest-neighbor search, interpolation, mesh-to-mesh
mapping, or index shift is used. Mesh positions are stored in `Float32` and
the oracle uses the nominal parameters and radii; the resulting coordinate
quantization is part of the measured numerical error.

The cylinder boundary rings are excluded because the discrete Gaussian
angle target is `pi` there. Every included vertex must have `validMask=1`,
no boundary warning, and finite `K` and `H` errors. A mask or boundary-count
mismatch explicitly fails. A null computation is `unavailable`; an empty
comparison set is also `unavailable`. An error beyond tolerance is `failed`.

## Declared acceptance limits

All limits are absolute in the units above. RMSE and maximum error are
checked separately for each field.

| Surface grid (segments) | Expected samples | `K` RMSE / max | `H` RMSE / max |
| --- | ---: | ---: | ---: |
| Cylinder 16 azimuth x 8 axial | 112 | `1e-9 / 1e-9` | `1e-5 / 1e-5` |
| Cylinder 32 azimuth x 16 axial | 480 | `1e-9 / 1e-9` | `1e-5 / 1e-5` |
| Torus 16 major x 12 minor | 192 | `0.020 / 0.040` | `0.025 / 0.040` |
| Torus 32 major x 24 minor | 768 | `0.006 / 0.012` | `0.008 / 0.012` |

The torus gate also requires both fine-grid RMSE and maximum errors to be
below coarse-grid errors. The cylinder's discrete values are already at
roundoff at the coarse resolution, so monotone improvement is not expected.

Negative controls confirm that reversed cylinder winding fails the signed
`H` oracle, a torus oracle offset by `0.25 L^-2` fails `K`, and accidentally
including a cylinder boundary vertex fails the validity rule. An empty mesh
checks the explicit `unavailable` status. These are method-specific gates for
these regular mesh families, not an accuracy claim for arbitrary meshes.

Run from the repository root:

```text
npm --prefix renderer run test -- src/mesh/catenoidCurvatureReference.test.ts src/mesh/meshCurvatureNumericalReference.test.ts
```
