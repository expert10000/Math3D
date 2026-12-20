# PS-06–PS-09 — native expansion and Graph Report evidence

Continuing [PS-01–PS-05](graph2d-parametric-singularity-ps01-05-evidence.md) on the feature branch `feature/graph2d-parametric-singularities`, against the [commit roadmap](graph2d-parametric-singularity-analysis-roadmap.md).

| Milestone | Implemented | Scientific limits |
|---|---|---|
| PS-06 | Symbolic jets through order five, common-coordinate graph derivatives, supported third-order tangential crosses and fourth-order touches, ordinary and supported (2,5)/(4,5) cusps. | Unsupported jets and ill-conditioned near contacts remain unresolved. No arbitrary-order cusp classification. |
| PS-07 | Finite affine retrace candidates with both parameter intervals, same/opposite orientation, residual and match counts; mixed stationary/regular visits; multibranch visit clusters. | No proof of interval identity, no general non-affine overlap classifier. Clusters summarize the pair records, not additional isolated points. |
| PS-08 | `analyzeGraph2DParametricSingularities`, typed observations, bounded single raw-expression budget, staged counters, diagnostic codes and provenance, deterministic IDs, numerical precision and effective domain. | Fixed-cell and nonuniform probes are empirical; results capped at 32 and compact-envelope limits. Completed means finite policy completed, never certified completeness. |
| PS-09 | Separate Graph Report operation, compatible scene jobs, worker dispatch, classification table, point/first-visit interval Locate, version checks, capability registration, existing v1 report JSON and CSV/HTML export. | Branch-specific probes and overlays, signed-area connections, and full installed-app/E2E qualification remain PS-10–PS-12. |

## Local verification

- Combined parametric and Graph Report regression: **132/132 passed (15 files)**, including the legacy self-crossing tests, native higher-order/stationary and retrace cases, public envelope tests, and Graph Report serialization, HTML, lookup registration, clipping and version checks.
- Targeted strict TypeScript check of public core/report modules and the new native/report tests: **PASS**.
- A desktop Playwright scenario has been added in `tests/e2e/graph2d-parametric-singularities.spec.ts` for higher tangency, Locate, project save and cold reopen, and CSV export. **Not run locally**.
- Full locked install still blocked by an uncached TypeScript 5.9.2 package; focused tests use existing Vitest 4.1.10 and TypeScript 5.9.3, source alias to the checked-out core. ScientificCapabilitiesPanel component test could not load `three` in this limited dependency environment; its discovery contract is exercised by the native/report test. No full build or Electron qualification is claimed.

Reproduce on a normally installed checkout:

```sh
npm --prefix renderer test -- src/graph2d/graph2dParametric*.test.ts src/graph2d/graph2dSingularityFixtures.test.ts src/graph2d/graph2dReport*.test.ts
```

The previous `parametric-self-crossings` operation remains unchanged. The new operation uses the authored parameter interval, independently of plot sampling; Locate only uses plot geometry to frame the already computed evidence. All full-precision branch visits, jet/gap checks, stage accounting and diagnostics are retained in the native publication and saved JSON.
