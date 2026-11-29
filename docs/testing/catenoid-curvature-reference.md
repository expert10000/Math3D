# Catenoid Mesh curvature reference

This focused numerical gate supports the scientific platform roadmap's
`SCI-21-05` reference evidence and the later `SCI-22-02` convergence study. It
does not qualify Project research-record portability or headless parity.

## Fixture and oracle

- Parametric source: unit-neck catenoid
  `X(theta,z) = (cosh(z) cos(theta), cosh(z) sin(theta), z)`, with
  `theta` periodic in `[0,2 pi)` and `z` in `[-1,1]`.
- Analytic Gaussian curvature at each physical vertex:
  `K(z) = -1/cosh(z)^4`, in inverse squared source-coordinate units.
- Analytic mean curvature is `H = 0` everywhere on this regular catenoid,
  in inverse source-coordinate units. A sign convention cannot change zero.
- Discrete method: `computeMeshDifferentialGeometry`, angle defect with
  barycentric vertex area, using the input open-mesh winding. Mesh coordinates
  are stored as `Float32`; the oracle uses the stored vertex `z` to include
  coordinate quantization in the comparison.
- Correspondence: one discrete value and one analytic value at the **same
  interior vertex**. No nearest-neighbor search, interpolation, mesh-to-mesh
  correspondence, or boundary value enters the error. The two open end rings
  are excluded because their Gaussian angle target is `pi`, not `2 pi`.
- Validity: every included vertex must have a valid curvature mask, no boundary
  flag, and a finite error. A missing sample fails the gate rather than being
  silently dropped.

## Acceptance

| Mesh (azimuth x axial segments) | Compared vertices | RMSE limit | Maximum absolute error limit |
| --- | ---: | ---: | ---: |
| 16 x 8 | 112 | 0.020 | 0.030 |
| 32 x 16 | 480 | 0.005 | 0.008 |

Both fine-grid errors must also be less than half their coarse-grid values.
These limits are for this method, source domain, and mesh family. They do not
establish an asymptotic convergence order or accuracy for arbitrary meshes.

For mean curvature against zero, the corresponding coarse RMSE/max limits are
`0.020 / 0.025`, and fine limits are `0.005 / 0.007`. Both fine mean-curvature
errors must also be less than half their coarse values. The same exact vertex
correspondence and validity policy applies to `H` and `K`.

On the first local run, measured coarse RMSE/max were
`0.0124757876 / 0.0202736259`; fine were
`0.0030703505 / 0.0051768422`. The limits leave room for minor floating-point
variation while detecting a materially wrong curvature field. The test owns
the pass/fail decision; these recorded values are diagnostic, not a baseline
that future results must match byte for byte.

The first local mean-curvature run measured coarse RMSE/max
`0.0116101148 / 0.0161045920` and fine RMSE/max
`0.0028690988 / 0.0041353120`.

Run from the repository root:

```text
npm --prefix renderer run test -- src/mesh/catenoidCurvatureReference.test.ts
```

The test is in the regular renderer unit suite. A later Project gate should
retain the exact source generation, method version, measured errors, and test
receipt in the saved research evidence before using this result to claim a
reproducible Catenoid investigation.
