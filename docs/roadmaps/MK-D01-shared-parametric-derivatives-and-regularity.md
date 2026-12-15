# MK-D01 — Shared parametric derivatives and regularity

Phase D begins after merging Phase C into main (base 1b4f8f114557b8fb53c15233482acb0533054c0a). This commit adds a shared native differential API and opt-in inspectability, not a replacement of existing Curve or Surface engines.

## Delivered

- `prepareMathematicalParametricMap` accepts typed one- or two-parameter real maps (2D/3D curves, 3D surfaces), bounded intervals, endpoint inclusion, periodic metadata, coordinate ASTs, fixed numeric bindings, assumptions and source generation.
- `evaluate` returns the point, Jacobian (ambient components by parameters), coordinate Hessians, raw tangent vectors, numerical rank and its threshold, minimum/maximum stretch, unit tangents only for regular maps, diagnostic, work and evaluation counters.
- Explicit policies: C05 order-two forward AD, B03 unconditional symbolic differentiation with C01 evaluation, or independent centered finite differences with a pair of refinements. There is no silent fallback. Original formula evaluation retains domain restrictions even on the symbolic path. All evaluated outputs are binary64, not exact symbolic values.
- Rank is assessed with absolute and relative tolerances (defaults 1e-12 and 1e-10). For two columns the scaled Gram matrix and cross-product area estimate singular values. A rank-deficient or unresolved map never supplies unit tangents. Finite-difference rank near the threshold is withheld when refinement disagreement makes it uncertain.
- `sampleMathematicalParametricRegularity` creates a deterministic domain grid (maximum 1024 points), mask, per-sample status and bounded aggregate accounting. Closed endpoints are included; open endpoints excluded. Periodicity is metadata, not permission to wrap a stencil. Partial results never classify omitted points.
- Source adapters use the A07 legacy Real bridge (including natural log and approximate legacy numeric leaves). The original document/source generation, text and scene are not changed. The live Surface adapter uses the existing source definition fingerprint, explicitly identified as a surface-definition rather than a saved document hash.
- Curve scene and Surface analysis expose a collapsible **Shared parametric derivatives** inspector with policy and parameter inputs, local results, a small selectable diagnostic grid, and generation provenance. Curve can locate a parameter using the existing probe callback; Surface can use a current UV probe. Inputs and evidence reset when source generation changes.

## Qualification / scope

| Acceptance fixture | Expected |
|---|---|
| Circle | Radius perpendicular to tangent; analytic first/second derivatives agree across methods |
| Torus | AD and symbolic Jacobians and mixed partials agree with analytical reference |
| Sphere | Both poles rank deficient, interior regular, mask includes poles |
| Stationary curve | Zero-speed tangent not normalized |
| Cusp | AD undefined and finite-difference refinement disagreement |
| Domain and budget | Outside/open endpoint rejected; centered boundary stencil withheld; bounded grid and cancellation |
| Original domain | A denominator zero remains unavailable after rewriting |
| Native fixed bindings | 3D curve derivative and work budget |
| Document sources | Existing identity, revision and serializations unchanged; legacy natural log preserved; unsupported representation or unresolved symbols not silently interpreted |

This milestone does not certify geometric regularity over a continuous domain: a grid can miss isolated singularities and finite-difference refinement is a heuristic, not a rigorous error bound. Absolute/relative rank tolerances depend on coordinate/parameter units. Centered finite differences require strict interior points and do not wrap periodic seams. AD and symbolic policies can inspect included endpoints in their formula domain but do not infer one-sided derivatives from an interval. Evaluation counters count vector AD calls or scalar primal/derivative calls, so policies have different units of evaluation count. Symbolic derivative construction is bounded and cached per plan after success.

Adapters support direct Real coordinate formulas only. Unresolved symbols, degree angles, constructed, recipe-driven, implicit, mesh and spline sources require later adapter policies; settings are not guessed to be mathematical bindings. The live Surface inspector evaluates recorded formulas, not the existing renderer's independent evaluator, and does not change scientific results. Existing persistence schemas, analysis algorithms and scene rendering remain unchanged. D02 will introduce surface normals and fundamental forms/metric diagnostics on these qualified derivative results.

## Local verification

The focused D01 fixtures and C06 ODE/optimization regression fixtures were executed using Node's test runner with a local Vitest import bridge against a partial source snapshot of the pinned main plus the change. Strict scoped TypeScript checking of the two new core modules and their dependencies passed. Full renderer/Vitest, UI interaction, build and GitHub CI qualification are separate gates; no full checkout/toolchain was available in this workspace.
