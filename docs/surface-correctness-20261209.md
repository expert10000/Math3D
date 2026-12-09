# Surface correctness follow-up — 2026-12-09

Base: remote `main` at `7f1ff08e2f63a147abfd93169fde450f656f95bd`. Work is isolated in `codex/surface-correctness-20261209`; the user's dirty shared checkout is untouched. The user authorized implementation and a normal push to main after the earlier read-only review.

## Implemented scope

- Canonical graph bounds match the viewer/baker half extents. Rotational profiles/axes, spline grids, ribbon twist, and Weierstrass rescaling participate in source fingerprints. Parameterized source snapshots retain their consumed settings and evaluator contract version 2. Actual App memo regressions cover immediate profile/axis and rescaling edits.
- Custom parametric preview and baking share the mathematical expression compiler. Undefined samples, incident triangles, unreferenced invalid vertices, and Float32 overflow are withheld. Invalid graph expressions no longer fall back to a default saddle or zero differential plane. Empty custom previews expose an actionable expression/domain message.
- Viewer principal curvature delegates to the canonical boundary-aware differential engine and propagates uncertainty. Reversing implicit orientation changes the normal and signed curvature once; sorting mesh/field curvatures preserves their direction pairing.
- Every scheduler request supersedes earlier work, including cache hits. Superseded progress and final states are withheld. LRU caching defaults to eight entries and 64 MiB of typed-array backing stores, and memory accounting includes every retained buffer exactly once.

## Validation

- Focused renderer regression run: **45 files / 208 tests passed**, including Surface Analysis, actual App memo wiring, expression/tessellation validity, sampling, exact Geometry, charts, splines, geodesics, saved Surface bindings/Mesh promotion, resolution/sweep/ridge studies, and Surface Inspector/computation controls.
- Command: `node node_modules/vitest/vitest.mjs run src/surfaceAnalysis src/math/surfaceEvaluation.test.ts src/math/expression.test.ts src/math/sampling src/geometry/exactSurfaceAnalysis.test.ts src/math/chartGridDiagnostics.test.ts src/math/splineSurface.test.ts src/math/selection/geodesicGraph.test.ts src/workspace/savedSurfaceDefinition.test.ts src/workspace/surfaceDocumentBinding.test.ts src/projects/savedSurfaceMesh.test.ts src/projects/surfaceStudySweep.test.ts src/projects/surfaceResolutionStudy.test.ts src/projects/surfaceRidgePublication.test.ts src/components/SurfaceAnalysisComputationPanel.test.tsx src/components/SurfaceAnalysisInspectorPanel.test.tsx src/components/SurfaceMeshReviewJourney.test.tsx --maxWorkers=1 --no-cache --configLoader runner --reporter=dot` (from `renderer`).
- Main-process build passed (`npm run build:main`). Renderer typecheck and production build passed during development; final-source reruns and native lifecycle checks are pending and will be recorded before main publication.
- `git diff --check` passed.

## Evidence limits and deferred enhancements

The 10k/100k performance gate measures field packaging, not the entire derivative/worker/viewer pipeline. The corrected 100k fixture accounts for 17.6 MB of input/result backing stores instead of 6.4 MB. Complete latency and long-session memory profiling, a richer saved-result recovery UI, and optional VTK/CGAL/installed-release qualification remain separate work. This change preserves the v1 workspace parser, lightweight saved references, shared result owners, and existing method/provenance labels; it does not claim universal backend certification.
