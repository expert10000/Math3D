# PS-10–PS-12 — interactive inspection, linked traversal and qualification

Continuation of [PS-06–PS-09](graph2d-parametric-singularity-ps06-09-evidence.md) on PR #152, feature branch `feature/graph2d-parametric-singularities`.

## Implementation

| Milestone | Result |
|---|---|
| PS-10 | The Graph Report Locate action presents interactive markers and a branch inspector. Choose individual parameter visits, view actual source position, observed speed, regular or limiting tangent and available regular curvature. Cusps never obtain regular curvature from zero speed. Retrace candidates display two separately sampled parameter intervals, directional arrows and orientation. Markers support keyboard selection and the selected event synchronizes its report row. The inspection is bounded to 256 raw expression evaluations, distinct from the original scan, and cannot rewrite the recorded classification. Hidden, stale, version-mismatched or parameter-preview evidence is suppressed. Invalid log positions are withheld; tangent directions use the log-axis Jacobian. |
| PS-11 | Choose an eligible visit pair or an explicit candidate retrace interval, then Measure signed area + traversal length. The worker replays the original scan on the exact source, checks the parent result and event IDs and the selected interval, rejects stale/altered links and possible source gaps, and independently checks closure with the v2 signed-area kernel. It then uses v2 traversal length, with separate documented budgets. Both results, version stamps, numerical validation, source and parent IDs are part of the bounded publication, saved report settings and CSV. The linked recipe replays its measurement on the same source; selecting a different source/version requires a new scan and explicit visit choice. |
| PS-12 | Worker-handler, fixture, bounded stress, overlay markup, CSV/HTML, Project and portable-package regression tests. Desktop Playwright scenario includes visit selection, Locate, linked measure, PDF bytes, cold Project reopen, CSV and stale-source rerun rejection. Browser scenario uses the bundled native worker with the optional service unavailable; includes cusp and tangency inspection, linked measure, JSON/CSV and Project reload in both configured locales. Both are wired into Graph2D Professional Software Acceptance CI. |

The old transverse-only operation and `math3d.graph-report.v1` storage format are unchanged. The new operation uses an optional linked recipe setting rather than changing the source document or report schema version. General loop integration is not certified geometry; the linked result is a source-integral observation with numerical closure.

## Scientific checks

| Authored reference | Linked signed area | Additional check |
|---|---:|---|
| F01 nodal cubic | 8/15 | Positive traversal length; two visits |
| F03 quadratic tangency | −32/105 | Both regular tangent probes at t≈−1,+1 |
| F06 ordinary cusp | Not a loop pair | Limiting tangent; zero speed; regular curvature unavailable |
| F10 line out and back | 0 | Positive traversal length |
| F11 parabolic retrace | 0 | Positive traversal length |
| F14 double circle | 2π | Full observed repeated span selected explicitly; closure rechecked |
| F21 figure-eight | +4/3 and −4/3 | Both lobe intervals independently measured |

Closure is an absolute endpoint-distance test separate from the quadrature tolerance. Very tight closure tolerance can reject floating-point endpoint agreement; an independently open loop receives neither linked area nor linked length. Possible source-domain boundaries withhold both. Finite retrace evidence remains a candidate, not an exact overlap certificate. Clusters summarize visits; unresolved/cusp-only events are not automatically loop pairs.

## Executed locally (2026-12-15)

- Focused native, Graph Report and overlay tests: **152/152 passed (19 files)**.
- Full Graph2D folder attempted: **767 tests passed (111 loaded suites)**; four suites failed to load, not four assertion failures: missing KaTeX, Three.js, and mobile tsconfig dependencies for two suites. No full Graph2D-folder PASS is claimed.
- Strict targeted TypeScript for edited core, inspection/loop/qualification tests and the overlay: **PASS**.
- Broader renderer typecheck attempted; unavailable dependencies (including Three.js, base-64 and Vite environment types) block completion. No diagnostics attributable to the three edited graph UI files in the scoped output.
- Focused runner: Node 24, Vitest 4.1.10, TypeScript 5.9.3, source alias to the checked-out core. Existing offline locked installation failure: uncached TypeScript 5.9.2 tarball. Full locked build, Electron app, actual browser and PDF export have **not** been executed locally.

Reproduce on a normally installed checkout from the renderer directory:

```sh
npm test -- src/graph2d/graph2dParametric*.test.ts src/graph2d/graph2dSingularity*.test.ts src/graph2d/graph2dReport*.test.ts src/graph2d/GraphReportSingularityOverlay.test.tsx
```

From repository root after the corresponding builds:

```sh
npx playwright test tests/e2e/graph2d-parametric-singularities.spec.ts tests/e2e/graph2d-parametric-self-crossings.spec.ts --workers=1 --retries=0 --reporter=list,json
npx playwright test --config playwright.graph2d.config.ts parametric-singularities.spec.ts --retries=0 --reporter=list,json
```

## Acceptance gate

PS-10 and PS-11 feature implementation and focused verification are complete. PS-12 qualification harness and local checks are implemented; **product qualification remains open** until GitHub Actions records a passing desktop/web matrix for the final candidate SHA, including the PDF, cold-reopen, portability and backward-compatibility scenarios. Do not equate finite numerical scan completion with mathematical completeness; do not promote the draft merely because local unit tests pass.

The final PR head and associated CI artifacts are the authoritative release evidence. No installer gate is claimed.
