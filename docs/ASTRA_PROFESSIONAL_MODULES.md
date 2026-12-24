# Math3D — Astra Professional Modules
**Execution brief · 24 December 2026 · Mesh / Graph / Curves · 24 proposed commits**

## Mission
Upgrade the existing modules into a coherent, professional scientific workstation. Implement actual reusable mathematics, responsive interaction and repeatable evidence, not a second application or a cosmetic rewrite. Work in the real Math3D source. Native Math3D is the default/offline authority within its qualified scope; Sage, Wolfram, VTK and CGAL are optional, honestly labeled providers. Keep both the existing scene script and Wolfram-style command language. Do not copy proprietary interfaces, add mandatory paid APIs or require internet for native features.

## Verified baseline and audit targets
- Repository: expert10000/Math3D; main observed at `b1c3ffd7715cdac4f5d8ce0801f4ede217fd584f`, version 2.0.1, B20–B55 integrated; #283 merged. Current main CI: 16/17 workflow runs successful; Mobile iOS Companion Gate failed (run 51568476297); do not claim installed-app or iOS qualification.
- `docs/ROADMAP.md`: B01–B10 integrated through MK-N170, MK-I153, GC-150, GUX-96; B56–B58 next (Geometry → Mesh → Analysis → Graph).
- Mesh: `renderer/src/mesh/{meshHealth,meshOps,meshEditOps,meshDocumentAdapter,meshQualityReport,meshAnalysisKernelBridge}.ts`; `packages/core/src/meshDifferentialGeometry`. Health already distinguishes Healthy/Warning/Invalid/Unverified; audit any consumer treating Unverified/cleanMesh as proof. Indexed versus spatial-weld topology, shell volumes and crossing diagnostics already exist. Reuse rather than duplicate.
- Graph: `renderer/src/graph2d/{Graph2DPlot,Graph2DFunctionInspector,GraphsWorkspace}.tsx`, existing sampling/analysis workers, GraphReport, result evidence and linked cursors. Existing core types and analysis come from @math3d/core. Numerous tests for singularities, retraces, ODE events, phase portraits, limits, and parameter folds already exist; improve gaps instead of rebuilding features.
- Curves: `renderer/src/curveAnalysis/{curveComputation,curveNumericalStudy,curveNumericalWorkflows,curveEngines,curveDocumentAdapter}.ts`. Existing worker distinguishes recorded polyline approximation, differential estimates, segment proximity, B-spline residuals and analytic definitions; worker budgets and source fingerprints already exist; optional VTK/CGAL capabilities are not proof of actual installed endpoints.
- Shared: renderer/src/kernel, packages/core, existing operation/capability registry, artifact registry, scientific execution broker, unified selection and Projects. Inspect nearest AGENTS.md if present and root agent.md; use actual source and scripts, not assumptions.

## Execution rules
1. Fetch main, record exact SHA, compare to baseline, reconcile completed/overlapping work (including B56–B58 and open PRs). Mark each ID EXISTING-VERIFIED, IMPLEMENT, DEFER or BLOCKED with evidence. Read narrowly selected source/tests; no whole-repo context dump.
2. Use a single isolated branch/worktree, with one logically scoped local commit per implemented ID (fewer if already verified). Reuse common core algorithms, versioned contracts, existing UI patterns and evidence plumbing. Do not change unrelated UI, packaging, version, or release workflows.
3. Before editing record reproducible baseline, then tests first for defects. Run targeted local tests per commit; build and run broader acceptance once per batch, no routine CI polling and no new PR per commit. Keep numerical budgets, cancellation, input validation, topology and units explicit. Preserve manually authored data, camera/zoom, undo/redo and cold-reopen.
4. Stop after the explicitly requested batch, even when everything passes; write `docs/ASTRA_PROFESSIONAL_PROGRESS.md` with test commands, counts, machine/versions, before/after metrics, hashes, open risks and next ID. No automatic push to main, merge, or creation of many CI runs; user reviews batch and credit usage before the next prompt. If inaccessible worker, browser, or platform evidence is required, mark NOT_RUN/BLOCKED. No fabricated evidence.
5. Favor actual mathematical correctness and completed end-to-end slices over breadth. If capped or unexpectedly difficult, finish the smallest complete slice, document remaining work, and stop. No Fast tier or other paid agents unless authorized.

## AP-A · Foundation and qualification (AP-01–03; suggested $6)
| ID | Deliverable | Acceptance |
|---|---|---|
| AP-01 | Audit capability and algorithm ownership across the three modules; reconcile existing PRs/roadmap and create a compact traceability matrix. | Identify source, UI, command, existing tests and unverified boundaries per capability. No speculative duplicates. |
| AP-02 | Deterministic reference fixtures and baseline performance: mesh box/sphere/torus/open sheet/bow-tie; graph poles/cusp/oscillation; curve line/circle/helix/cusp. | Report analytic vs sampled errors, coverage, topology assumptions and baseline p50/p95. Distinguish exact, estimated, unresolved and invalid. |
| AP-03 | Normalize result status/provenance via existing contracts; stale result rejection and backend availability across modules. | Source revision/fingerprint, frame, units, backend/version, tolerance, budget, coverage, validity and warnings survive offline save/reopen; no stale overwrite. |

## AP-M · Mesh professional engineering (AP-04–08; suggested $18)
| ID | Deliverable | Acceptance |
|---|---|---|
| AP-04 | Harden topology and robust diagnostics: seams, duplicates, zero area, nonmanifold edges/vertex links, disconnected/nested shells, self-contact and BVH budget. | Tetrahedron χ=2, torus χ=0, open disk χ=1; bad/ambiguous meshes cannot claim verified closed-solid status. Test translated/scaled and near-degenerate cases. |
| AP-05 | Interactive deterministic repair preview and selection-aware issue navigator; weld, orient, remove degenerates, bounded planar caps and any supported nonmanifold repair. | Explicit tolerances, before/after issue table and area/volume deltas; preserve original, reject harmful repairs, one undo/redo; unsupported topology not silently repaired. |
| AP-06 | Quality-driven refinement and feature-preserving simplification/remeshing slice using existing mesh/modifier stack. Start with constrained conforming refinement; extend collapse/flips only if safe. | No cracks, inverted/degenerate faces or unintended topology changes; preserve boundaries, features, attributes and source maps; measure minimum angle, area/volume and bidirectional sampled distance; label sampling limits. |
| AP-07 | Scientific field workbench: curvature (H,K,k1,k2), geodesics, feature extraction and convergence view, using shared core. | Plane H=K=0 away from boundary; sphere radius R gives abs(H)=1/R and K=1/R² under explicit convention; converging refinements, invalid vertices masked; compare optional backend only if actually available. |
| AP-08 | Integrated professional Mesh viewer: selectable issue overlay, histogram linked to faces, before/after split view, command/evidence/report export, worker progress/cancel. | Existing Guided/Full mesh workflow, document isolation and undo preserved; 50k/100k triangle local test; larger tier measured if feasible, no UI freeze or false completion. |

## AP-G · Graph professional analysis (AP-09–13; suggested $16)
| ID | Deliverable | Acceptance |
|---|---|---|
| AP-09 | Audit/harden domain-aware adaptive sampling, discontinuities, clipping and multi-axis units. | No false line across 1/x or tan(x) poles; abs(x) cusp retained, rapid sin oscillation bounded by declared budget and unresolved intervals marked. Verify display vs full-resolution data. |
| AP-10 | Extend unified Function Inspector and numerical evidence (root isolation, extrema, derivatives, definite/improper integrals, branch/interval handling). | x² derivative/integral analytic fixtures; distinguish even-multiplicity candidate, endpoint root, pole and non-differentiable point. Show numerical error, method and invalid domains; no false proof of completeness. |
| AP-11 | Harden parameter studies, continuation/bifurcation and vector/ODE field workflows; connect existing native command/evidence APIs. | x'=−x solution vs exp(−t), x'=r−x² saddle-node candidates across r=0, event/direction checks; budget termination, stale rejection, optional backend comparison. |
| AP-12 | Professional graph interaction: linked plot/table/probe, multiple synchronized views, peak/interval navigation, readable axes/units, precise keyboard controls, responsive overlays. | Zoom/selection retained, light/dark and narrow layout, 200% zoom, no regression in existing object toolbar/command routes; dense-series benchmark with raw result retained. |
| AP-13 | Native Graph ⇄ Curve/Mesh/Kernel Lab result handoff, export CSV/JSON and report with reproducible data. | Preserve source IDs, gaps, exact versus interpolated selection, units and revision; user/manual series unchanged; cold reopen retrieves same dataset/selection and flags stale inputs. |

## AP-C · Curves professional differential geometry (AP-14–18; suggested $16)
| ID | Deliverable | Acceptance |
|---|---|---|
| AP-14 | Strengthen curve authoring/validation and arc-length reparameterization across analytic, parametric, Bézier/B-spline and recorded polyline paths, without conflating representations. | Line and circle lengths, orientation and endpoints; monotone s(t) on regular pieces, stationary intervals/closed seams handled explicitly. |
| AP-15 | Rigorous differential fields: velocity, acceleration, κ, torsion, Frenet frame where regular; stable parallel-transport frame where appropriate. | Circle κ=1/R, τ=0; helix (R cos t,R sin t,h t) κ=R/(R²+h²), τ=h/(R²+h²); stationary/cusp/inflection undefined values masked; frame continuity tested. |
| AP-16 | Contacts and singularity qualification: intersections, tangencies, cusps, near misses, retraces, 3D closest approach. Reuse Graph singularity fixtures and existing Curve contact tools. | Multiple parameter branches preserved; recorded-segment versus smooth-curve coverage reported separately; seam/adjacency handling and bounded unresolved regions; no false negative guarantee from grid sampling. |
| AP-17 | Editing/construction quality slice: spline fit residuals, split/trim/join with continuity G0/G1 and optional G2, offsets or sweeps with explicit validity. | Test endpoint/tangent continuity, knots, closure, fit sensitivity; self-intersecting offsets flagged; traceable derived artifacts and non-destructive undo; no unsupported exact CAD claims. |
| AP-18 | Professional Curves viewer/inspector: linked t/s plots, frame and osculating-circle overlays, branch inspection, measured lengths, report and cancelable jobs. | Circle/helix/cusp examples, chart-to-3D and 3D-to-chart pick, correct masking and offline replay; benchmark existing 1k/10k/100k workloads. |

## AP-I · Unified workflows and final qualification (AP-19–24; suggested $10)
| ID | Deliverable | Acceptance |
|---|---|---|
| AP-19 | Register new/extended native operations, typed descriptors and UI/CLI/notebook routes using established command registry. | UI and command invocations agree on fixture outputs, validation and evidence; preserve existing scene script and commands. Document exact new Math3D command signatures; do not imply Wolfram compatibility without tests. |
| AP-20 | Reconcile B56–B58: Geometry → Mesh → Analysis → Graph, physical arc length and linked section selection across Guided/Full. | Straight and bend κ references (0,1/R), separate units/axes, missing data gaps, two walls and repaired revision; no camera/zoom or unrelated-series loss. |
| AP-21 | Curve → Mesh → Analysis → Graph: sweep or a supported derived tube/ribbon, inspect curvature and quality, link graph station to source curve/face. | Circle/helix fixture, orientation/source maps, compare sampled and analytic values under stated assumptions; cancellation and stale detection. |
| AP-22 | Cross-module Projects/evidence: branch comparison, offline recovery, typed inputs and optional provider parity receipt. | Save/reopen mid-preview and after apply, missing dependency fails closed; recompute matching evidence, undo/redo one committed edit, no duplicate/orphan artifact. |
| AP-23 | Performance and UX qualification of the three modules; profile the hotspots rather than rewrite. | Target ≥20% improvement for a measured bottleneck when achievable; same fixture/machine p50/p95 and memory. No material regression (>10% p95 on stable repeated fixture) without explanation. Record no-run/variance explicitly. |
| AP-24 | Final independent scientific review and regression fix; consolidate actual completed IDs into docs/ROADMAP.md and produce a release evidence summary. | Native/local targeted packs, typecheck, core/web builds and applicable end-to-end tests, no false CI/installed claims. Document remaining limits and human prerequisites. |

## Gate commands (observed scripts in package.json)
Install pinned Node 24 (verify current .node-version); install locked dependencies according to repo CI/README (root and renderer have package-lock.json). Use real tests and inspect their options; do not assume unavailable workers installed. Run module-specific units during work and broader builds/tests at batch boundaries, only once where reusable:
```bash
node --version
npm ci
npm --prefix renderer ci
npm run test:mesh-analyze:v1:unit
npm run test:graph2d:desktop:unit
npm run test:curves:v1:unit
npm run typecheck:noemit
npm run check:kernel:boundaries
npm run test:projects:contracts
npm run build:core
npm run build:web
npm run test:mesh-analyze:v1:e2e
npm run test:graph2d:desktop:e2e
npm run test:curves:v1:e2e
npm run test:graph2d:parity:web
npm run benchmark:mesh:test
npm run benchmark:graph2d
npm run profile:curves:v1
```
Broader qualification: mesh backend verification and curves worker smoke have Windows-specific worker prerequisites; do not substitute mocks for actual VTK/CGAL availability. Where applicable, use test:graph2d:professional:acceptance on a fully configured environment and existing native/web relevant scenario packs. Add precise regressions for every AP defect. Record platform/device/installer gates separately.

## Invocation and credits — corrected 24 December 2026
The ChatGPT-linked promotional API grant does **not** cover Codex authenticated with an API key. Keep Codex signed in through ChatGPT for local repo/build/test/GUI work; do not unlink the organization. Use GPT-6.3 Astra (`gpt-6.3-astra`, reasoning `xhigh`, Standard speed) through the direct Responses API or a separately scoped Agents API harness for promotional-credit work. Official coverage: https://developers.openai.com/api/docs/guides/chatgpt-api-credits#what-the-credits-cover. Check https://platform.openai.com/settings/organization/billing/credit-grants and https://platform.openai.com/usage before and after each run. Never commit credentials. Batch allocations above are planning amounts, not hard spending caps.

### AP-01 pilot — direct Responses API, NOT Codex
From the dedicated branch on the local Math3D installation:
```powershell
python scripts/astra_ap01_audit.py
python scripts/astra_ap01_audit.py --execute
```
The first command is read-only and sends nothing. Inspect the listed committed source excerpts. The second explicitly makes ONE direct API request; if no OPENAI_API_KEY is set, enter the credited organization's project API key in the hidden prompt. It saves Markdown findings and a token-usage receipt outside the repository. No tool execution, automatic retries, Git changes, or model substitution. The bounded pilot does not build or launch the app; it must distinguish source findings from runtime gaps. Verify the actual grant deduction before more requests. On interruption, timeout, or incomplete response, check Usage before retrying.

### AP-03a local autonomous engineering pilot
See [ASTRA_IMPLEMENTATION_ROADMAP.md](ASTRA_IMPLEMENTATION_ROADMAP.md), the independent audit's revised priorities and the direct Responses API function-tool runner `scripts/astra_ap03a_agent.py`. Run dry mode first; execute only after confirming the grant deduction. No automatic push or merge. The live multi-turn path is not yet qualified.

### After the pilot
Give the local ChatGPT-authenticated Codex agent the audit and this roadmap. Have it independently build, launch, inspect, revise priorities, implement the first acceptance slice, test and commit locally. A direct API audit can issue recommendations but cannot operate your real repository without a separately configured execution harness. For credit-backed independent implementation, develop a narrowly permissioned Agents API or direct Responses function-tool harness only after the pilot proves billing; limit each session to a reviewed batch, fixed token/tool/step budgets, and local branch-only writes. Never let a paid coding loop run unbounded.

**Copy into ChatGPT-authenticated Codex at each stage:**
> Read docs/ASTRA_PROFESSIONAL_MODULES.md, current docs/ROADMAP.md, and the AP-01 API audit. Check exact main and existing work. Build and launch Math3D; independently assess Mesh, Graph and Curves. Create or revise docs/ASTRA_IMPLEMENTATION_ROADMAP.md, implement AP-A (AP-01–03) or the first agreed slice, run real tests, commit locally, and write progress. Stop after this batch with evidence and remaining risks. Do not push to main, create unnecessary PRs, run extra paid agents, or change CI configuration. Do not wait idly for CI.

Then explicitly request AP-M (AP-04–08), AP-G (AP-09–13), AP-C (AP-14–18), AP-I (AP-19–24), one at a time after checking budget and evidence. Reconcile current main; do not reimplement or renumber existing roadmap series.
