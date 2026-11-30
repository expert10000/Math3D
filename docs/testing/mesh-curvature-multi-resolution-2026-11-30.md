# Mesh curvature multi-resolution error report

Roadmap `SCI-22-02` measured on 2026-11-30 from `origin/main` at `2e30946d`.
This report uses the analytic Catenoid, cylinder, and torus oracles documented
in [the Catenoid reference](catenoid-curvature-reference.md) and
[the cylinder and torus references](mesh-cylinder-torus-curvature-reference.md).

Method: `computeMeshDifferentialGeometry` with
`TRIANGLE_MESH_CURVATURE_PARAMETERS.method =
angle-defect-cotan-shape-operator`, version `2`, barycentric vertex area.
Coordinates have source length unit `L`; Gaussian curvature and its errors
have unit `L^-2`, mean curvature and its errors have unit `L^-1`. All errors
compare the discrete sample with the analytic value at the **same physical
vertex**. Cylinder and Catenoid end rings are excluded; all torus vertices
are included. Every expected sample must be valid and finite.

| Surface | Resolution (segments) | Compared / expected | `K` RMSE | `K` max | `H` RMSE | `H` max | Status |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| Catenoid | 16 azimuth x 8 axial | 112 / 112 | 0.01247579 | 0.02027363 | 0.01161011 | 0.01610459 | passed |
| Catenoid | 32 azimuth x 16 axial | 480 / 480 | 0.00307035 | 0.00517684 | 0.00286910 | 0.00413531 | passed |
| Catenoid | 64 azimuth x 32 axial | 1984 / 1984 | 0.00075873 | 0.00131869 | 0.00071010 | 0.00105062 | passed |
| Cylinder | 16 azimuth x 8 axial | 112 / 112 | 0 | 0 | 0.0000000632 | 0.0000000894 | passed |
| Cylinder | 32 azimuth x 16 axial | 480 / 480 | 7.16e-15 | 1.81e-14 | 0.0000002095 | 0.0000003874 | passed |
| Cylinder | 64 azimuth x 32 axial | 1984 / 1984 | 2.39e-14 | 7.24e-14 | 0.0000015736 | 0.0000025034 | passed |
| Torus | 16 major x 12 minor | 192 / 192 | 0.01066898 | 0.02606637 | 0.01555714 | 0.02545611 | passed |
| Torus | 32 major x 24 minor | 768 / 768 | 0.00282757 | 0.00710494 | 0.00405211 | 0.00676153 | passed |
| Torus | 64 major x 48 minor | 3072 / 3072 | 0.00071761 | 0.00182528 | 0.00102334 | 0.00172511 | passed |

The executable report test declares per-resolution tolerances, checks each
status, and requires both `K` and `H` RMSE and maximum errors to decrease for
Catenoid and torus. The cylinder is already at roundoff at the coarsest grid;
its small increase with resolution is consistent with `Float32` coordinate
quantization and does not support a convergence-order claim. It remains below
its `1e-9` (`K`) and `1e-5` (`H`) absolute limits at all three grids.

The report data type records `passed`, `failed`, or `unavailable` and a reason.
A null computation or zero comparison vertices is `unavailable`; boundary,
mask, nonfinite-value, or tolerance violations are `failed`. The reference
tests exercise a reversed-winding cylinder, incorrect torus oracle, boundary
sample, and empty mesh as negative controls. A failure is never silently
omitted from the expected sample count or printed as a successful measurement.

Run from the repository root:

```text
npm --prefix renderer run test -- src/mesh/catenoidCurvatureReference.test.ts src/mesh/meshCurvatureNumericalReference.test.ts src/mesh/meshCurvatureResolutionReport.test.ts --reporter=verbose
```

The test prints `MESH_CURVATURE_REPORT_JSON=` followed by full-precision rows
for comparison with this rounded human report. The measurements establish
accuracy for these particular regular mesh families and resolutions. They do
not prove asymptotic order, arbitrary-mesh behavior, or research-record
portability.

Local receipt: Node `24.19.0`, Vitest `4.1.0`; the command above passed all
8 tests in 3 files. The checked-in table is rounded for display; test output
is the full-precision measurement source.
