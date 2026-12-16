# Native geometry completion — MK-D08–MK-D10

Extends the native mathematical kernel after D07 without changing D07 v1 reports or persisted Mesh generation semantics.

## MK-D08 — topology, boundary orientation and Gauss–Bonnet
- Shared native indexed triangle-complex analysis: edge incidence, vertex links, connected components, actual boundary cycles, Euler characteristic, winding conflicts vs intrinsic orientability, genus/crosscaps, and piecewise-linear angle-defect plus boundary-turning Gauss–Bonnet residual per component.
- Accept only finite, nondegenerate, pure 2-manifolds with valid indices; withhold classification for nonmanifold edges, disconnected vertex links, orphan vertices or duplicate faces. Fixed vertex/face limits, deadlines and cancellation.
- Read-only D07 artifact analysis; separate open chart and allowlisted periodic Atlas quotient. Verify source generation, existing mesh checksum, exact grid mapping, connectivity and endpoint correspondence. No arbitrary proximity welding, pole collapse, cap generation, embeddedness or solid qualification. Existing D07 artifacts remain byte-identical.
- Acceptance: disk, tetrahedral sphere, cylinder, torus, Möbius band, disconnected components, reversed winding, invalid and nonmanifold inputs; unchanged Atlas torus/cylinder/catenoid quotient, stale or corrupted input and deterministic serialized source replay.
- The PL Gauss–Bonnet identity is not an independent continuous curvature integral or a proof of embedding.

## MK-D09 — Native geometry visualization and inspection
- Add UV-native and aligned discrete scalar field maps, explicit masks, probe coordinates and values; principal directions and geodesics with controls.
- Show selected-grid topology and boundary diagnostics in the shared Surface/Geometry/Mesh inspector, preserving lazy computation and exact source binding.
- Acceptance: signed/diverging value mapping, zero-range and missing samples, coordinate identity, interaction controls, stale-source withholding.

## MK-D10 — Native geometry scientific qualification
- Versioned separate source/study-bound qualification report; compare independent analytical atlas curvature references, common sample refinement, topology residuals and deterministic replay without confusing observed convergence with proof.
- Expose per-check pass/fail/unavailable, tolerances, sampled coverage and reproducible JSON export. Keep runtime performance measurements separate from deterministic hashes.
- Acceptance: analytical plane/cylinder/torus, periodic topology, source/mesh change rejection, documented scope and reproducible reports. Full CI and installed application checks remain independent gates.

## Verification evidence (local targeted execution, 2026-12-16)

The repository content was fetched at the main baseline ec0fbe720464fc4c7bd20fc06049fc7ca42e1757. The local sandbox had Node 24.24.0, but not the complete npm dependency installation/TypeScript compiler. A scratch-only Node ESM resolution hook loaded the actual selected core/renderer modules and executed the existing Vitest-style `describe`/`it` + Node assertions using Node's test runner. No numerical implementations were stubbed. All 21 selected tests passed (six existing D07 regression tests plus 15 D08–D10 tests). Full npm/Vitest and TypeScript checks, React controls, and Project-package integration tests are repository CI gates, not claimed locally.

Representative three-run default Atlas D07 9/17/33 studies, local elapsed times only (no performance budgets changed):

| Source | Median (ms) | Evaluations | Derivative work | Same report hash on all 3 runs |
| --- | ---: | ---: | ---: | --- |
| Plane | 101.52 | 1508 | 111592 | yes |
| Cylinder | 73.65 | 1508 | 99528 | yes |
| Torus | 89.85 | 1508 | 239772 | yes |

Independent smooth K dA quadrature, default Atlas recipes:

| Recipe | 32² estimate | Analytic integral | Residual | Relative area error |
| --- | ---: | ---: | ---: | ---: |
| Sphere | 12.571418627913278 | 12.566370614359172 | 0.005048013554105779 | 0.0004017081549653381 |
| Torus | -4.787836793695988e-16 | 0 | -4.787836793695988e-16 | 0 |

Sphere pole collapse/seam welding is deliberately withheld from the PL quotient; the independent smooth integral samples regular midpoints. The closed-recipe acceptance tolerances (absolute Gauss–Bonnet residual 0.006, relative area error 0.0005) are fixture-specific observed numerical checks, not rigorous integration error bounds. Runtime timings are not included in report hashes or asserted as portable performance thresholds.

The visualization is a UV map with sample probe and existing world-coordinate projected direction/geodesic view, not a new live 3D-overlay engine. The D10 report is exported separately; full new-report persistence in Workbook/Project and installed-app qualification are not implicitly claimed. Existing D07 Project records and mesh promotion remain compatible.


## PR #157 qualification follow-up

The initial full Windows renderer run at `e17f0062` passed 5,743 tests (including the D07 Project-package round trip and static D09/D10 controls), skipped one, and failed one combined three-fixture native qualification test on Vitest's default five-second wall-clock timeout. Source build and independent web/desktop TypeScript checks passed on that head. The existing flagship Catenoid cold-restart test also attempted to open a Study while the restored Project/layout was still transitioning. The archived trace reports a locator timeout, not a curvature or checksum mismatch.

The follow-up separates the three full-resolution qualification fixtures, each with a scoped 20-second test-runner timeout; no scientific tolerance, numerical budget or application deadline is relaxed. The Catenoid test now waits for saved and reopened Project states and selects the Studies/Overview route explicitly. New real Electron controls exercise the native Atlas torus including geodesic controls, signed UV sampling, topology quotient, qualification and JSON export. New real-browser package coverage imports, exports and cold-reopens source-linked native Surface/Mesh evidence and re-verifies exact checksums and report hashes. All need fresh CI on the follow-up head; initial results do not qualify that commit.
