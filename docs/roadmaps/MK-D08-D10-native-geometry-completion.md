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
