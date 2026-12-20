# PS-01–PS-05 — initial native implementation evidence

Base: `1b4f8f114557b8fb53c15233482acb0533054c0a` (main, MK-C01–C06 merged).
Roadmap: [graph2d-parametric-singularity-analysis-roadmap.md](graph2d-parametric-singularity-analysis-roadmap.md).

## Implemented and exercised

- PS-01: 22 authored analytical fixture definitions; all 22 parse, reference visits in the multi-visit cases evaluate at the expected origin; original crossing tests retained unchanged.
- PS-02: source-domain-aware cached jets through order three using bounded symbolic differentiation; two-sided multiscale finite-difference fallback, rejects disagreement and excluded source points, charges raw AST evaluations and honors cancellation.
- PS-03: stationary minima/refinement and ordinary cusp evidence, including off-grid and cycloid examples, endpoints and regular-image stationary parameters. A measured nonzero velocity does not establish a stationary root; higher-order cusp or retrace outcomes are not inferred by this stage.
- PS-04: bounded 96-cell candidate scan with midpoint and nonuniform probes, deviation-expanded boxes and closest-chord seeds; domain-gap and seam policy; finite coverage only. Full adaptive multilevel discovery is still a follow-up (narrow loops and contacts can be missed).
- PS-05: well-conditioned two-branch crossing refinement, parallel tangent/projection solve and multiscale common-normal gap verification for quadratic touches. Ill-conditioned mixed stationary/regular meetings and higher-order contacts stay unresolved. The current supported regular-branch classifier requires symbolic-rule derivatives; general robust fallback and certification remain future work.
- The raw-expression budget can be shared across the stationary and branch modules. New code does not modify the existing self-crossing operation or saved results.

## Observed local results (2026-12-15)

| Check | Result |
|---|---|
| Original self-crossing baseline, before changes | 5/5 PASS |
| New fixture authoring | 22/22 PASS |
| Jet evaluation | 4/4 PASS |
| Stationary/cusp analysis | 10/10 PASS |
| Near-contact candidate scan | 6/6 PASS |
| Regular-pair and shared-budget regression | 12/12 PASS |
| Final combined parametric suite (original parametric, differential, traversal length, signed area, self-crossings, and new suites) | 86/86 PASS, 10 files |
| Targeted strict TypeScript check of new sources and tests | PASS, no diagnostics |

Combined test runner: Node 24, Vitest 4.1.10 with a minimal local config resolving `@math3d/core` to the checked-out `packages/core/src/index.ts`; TypeScript 5.9.3 with `--noEmit --strict --skipLibCheck --target ES2022 --module ESNext --moduleResolution Bundler`. Dependencies for this focused test were already available in the execution environment. Full project `npm ci --offline --ignore-scripts` could not install an uncached locked TypeScript 5.9.2 tarball. No full repository build, desktop Playwright run, installer qualification, or clean lockfile installation is claimed.

On an ordinary installed Math3D checkout, use the repository's renderer test script for these files:

```sh
npm --prefix renderer test -- src/graph2d/graph2dSingularityFixtures.test.ts src/graph2d/graph2dParametricJets.test.ts src/graph2d/graph2dParametricStationary.test.ts src/graph2d/graph2dParametricBranchCandidates.test.ts src/graph2d/graph2dParametricTangencies.test.ts src/graph2d/graph2dParametricSelfCrossings.test.ts src/graph2d/graph2dParametric.test.ts src/graph2d/graph2dParametricDifferential.test.ts src/graph2d/graph2dParametricArcLength.test.ts src/graph2d/graph2dParametricSignedArea.test.ts
```

The mixed-branch fixture F17 exposed a false positive when a low residual and apparently transverse tangent angle were accepted near the zero-speed parameter. A local conditioning check now withholds a regular crossing when coordinate precision and acceleration imply unresolved velocity/parameter uncertainty. This regression is part of the 86-test final run.

## Remaining gates

These are native internal modules, not yet a new Graph Report operation. PS-06/07 must qualify higher-order contact/cusps and retracing/multi-branch classification; PS-08 must add the versioned public orchestrator, provenance, coverage accounting and deterministic event schema; PS-09–12 must wire the Graph Report and verify locate/export/project reopen and the applicable CI/build matrix. Current scan coverage is empirical, not a proof of absence. Near-zero gap and zero-speed evidence is conservative; even true roots may be unresolved with binary64 evaluation. No exact symbolic certification is claimed.
