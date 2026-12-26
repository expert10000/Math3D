# Professional modules recovery checkpoint

Working branch `astra/professional-modules-20261224`. The starting remote revision was `731cdf2dc`. Resume from the latest branch tip. Keep the Geometry, Mesh and Graph document histories intact.

## Implemented batches

* `14c87a9ba` and `73fbf07e9` break supported Graph poles and mark unresolved sampling intervals on the plot and in the inspector.
* `c29268bca` and `85b3b1b93` measure recorded curve edges directly, transport sampled sweeps and orient tube walls and caps consistently.
* `e3c73a226` requires complete intersection coverage for Mesh health and separates candidate pairs from confirmed intersections.
* `440a87c08` preserves the live Curves viewport on narrow docks. `cff589fa9` sends station profiles to Graph and links exact samples back to the source during the current session.
* `e32400aea` adds background Mesh study calculations with indexed topology, curvature, previews, sections and bounded native solid checks.
* `e323881a9` adds the guided Curves and Graph viewers, JSON reports, full workspace controls and Geometry analysis shortcut. `001c730ef` withholds integrals over unresolved plot coverage.
* `8874a639b` adds original-vertex probes and discrete turns by arc length for recorded sections.
* `4d863ec6d` connects Mesh studies to the active dataset. Returning from a saved Geometry copy bypasses automatic conversion of that copy once. Selecting another object retains the ordinary conversion path.

## Verification

On Windows, the Graph 2D unit suite passed 974 tests, Curves passed 352, Mesh Analyze passed 59, and the study suite passed 163. Tests overlap between runs. The Torus, clean sphere, Fandisk, Stanford Bunny and open-boundary Mesh cases ran in Electron. The geodesic case used the locally installed CGAL helper through `MATH3D_CGAL_GEODESIC_EXE`.

## Continuation verification

* `npm.cmd run build:core` built the desktop app. The renderer TypeScript project passed with `--noEmit`. Vite still warns about large chunks.
* The targeted scientific run passed 199 tests across 14 files, including 165 study tests. `npm.cmd run check:kernel:boundaries` found no violations.
* Electron passed all five cases in `tests/e2e/professional-modules.spec.ts` and the Geometry sphere return case in `tests/e2e/mesh-analyze-science.spec.ts:103` combined. The report checks read the generated download blobs before OS file selection.
* The icosphere started with 162 vertices and 320 faces. The refinement preview had 171 vertices and 338 faces. Returning from the detached copy preserved the initial counts and source fingerprint. The sampled circle sweep passed the genus-one and polygonal-volume checks before a section was transferred to Curves.

## Continuation from `50676b114`

* Graph point series now carry versioned Curves and Mesh station links. Graph replay and direct document reopen preserve the selected row and source mapping. The focused profile and curve suites passed 7 tests with a fresh table store on reopen.

* `021d1d336` published the profile changes. Geometry now rebuilds the latest detached Mesh study insertion on reopen, including a pending redo. Native Geometry restore and viewport tests passed 14 tests, including two serialized project round trips.

* `372b7bdea` published detached copy history. Mesh previews now interpolate UVs on split edges and preserve them on winding repair and compatible joins. Conflicting welded seams and invalid attributes are disclosed in the viewer and report. The focused Mesh run passed 31 tests across four files.

* Continued from `a9f32c412`. Graph can resolve an inactive curve against its saved definition and native document, including recorded Mesh section coordinates and provenance. Two focused recovery tests passed. The Electron Geometry undo and redo case passed. A separate desktop retest covers returning to the helix from Graph.

* `bf75f31e1` passed the renderer type check and the Electron helix project reopen case. The Studies toolbar now opens a searchable four-module gallery backed by the Geometry catalog and existing guided viewers. Both gallery model tests passed.

* Added the native heat-method and edge-path study with a station probe, Curves transfer and Graph plots. Uniform midpoint refinement keeps endpoints on the same indexed surface and displays solver residuals. The square example retains edge-direction bias despite refinement. Three path tests and ten Mesh model tests passed.

* `c92a4abc0` added Mesh distance and convergence. Study viewers now offer numeric inputs, expanded results, station markers, previous and next navigation, and exact linked readings. Renderer build and type checks passed for the viewer controls. The helix reopened successfully. Guided Geometry hid the main toolbar, so its body tools now also expose the gallery.

* `4c3a9b99d` published the viewer controls. Graph now compares 13 coefficients at a fixed probe or integration interval. The native analysis carries unresolved poles into the response plot as gaps and can add the series in one Graph command. Seven focused Graph study tests passed.

* `2d0329f23` published the parameter sweep. Curves now integrates curvature and signed torsion over sampled chord lengths, reports frame orthogonality and handedness, and saves sweep snapshots through the detached Geometry command. Four focused tests passed including analytic reference curves and a cusp.

* `bd72e4a9f` published arc integrals and detached sweeps. Graph study functions now launch linked native Geometry and Curves objects. A failed validation leaves Graph history unchanged. Two transfer tests passed.

* `3207dc3b3` published native Graph transfers. Mesh now locates curvature extrema and compares oriented shell sums with midpoint integrals over 16, 32 or 64 parallel cuts. The selected slab opens in Sections and net areas plot in Graph. Eleven Mesh model tests passed including a translated box and an open shell.

* `262394d60` published volume profiles. Mesh quality, route, convergence and section series now retain validated native study settings and station mappings. Graph can reopen the matching active Mesh at a selected row. Four profile tests passed including recipe validation and replay.

## Remaining checks

Verify full desktop project navigation, native save dialogs and live optional Wolfram and Sage sessions separately. Interactive inspection is bounded at 50,000 triangles and the native solid check at 10,000 vertices and triangles. The complete desktop and web regression matrices remain outside this targeted run.

## HC-01 recovery and traceability

The local continuation started on 2026-12-26 UTC at `73fed6edc9a6dc3ca9ecd0940f73e70fcb24bed5` on `astra/professional-modules-20261224`. The branch contains `41eb38551`. HEAD has seven professional Electron cases. A pre-existing unstaged eighth case in `tests/e2e/professional-modules.spec.ts` covers Graph-to-Mesh convergence and edge-path transfer to Curves. That file is left unstaged.

Local MCP `repository_status` returned the matching `C:\Math3D-Astra` checkout, 5,834 files and 19,843 Nomic chunks at 768 dimensions. Two `search_repository` calls covered linked source return and Mesh inspection. Semantic hits mainly pointed to specification and historical evidence, so targeted `rg`, `git ls-files` and direct excerpts supplied the current code. Model available to this session is Codex based on GPT-6. Reasoning configuration, usage, cost and service receipts are NOT_AVAILABLE. No paid API was called.

Windows 11 Pro, Intel i9-12900K, 127.75 GiB RAM, Node 24.19.0, npm 11.14.0, Electron 39.2.6 and Playwright 1.58.2. Both npm lockfiles report version 3 and the configured dependencies were used in place.

- `npm.cmd run build:core` exited 0 on the baseline application with the pre-existing eighth test available. Vite reported existing large chunks.
- `npx.cmd playwright test tests/e2e/professional-modules.spec.ts --reporter=list --output=test-results/hc01-electron` passed 8/8 on that build, including exact convergence level, route length within 0.000005 scene units, detached copy undo/redo and unchanged source fingerprint. A sandboxed reproduction hit Electron renderer `launch-failed`, exit code 49. The isolated test run outside that sandbox resolved the launch error.
- The focused Vitest run across `studyProfile.test.ts`, `curveProfileSource.test.ts`, `meshStudyModel.test.ts`, `graphStudy.test.ts`, `curveStudy.test.ts` and `meshHealth.test.ts` passed 39/39. `npm.cmd run test:projects:contracts` passed 566 and 105 tests in its two suites plus portable fixture TypeScript. `npm.cmd run check:kernel:boundaries` found no violations. `npm.cmd run typecheck:noemit` passed the first source-identity slice.
- A new regression reproduced a lost Mesh source after an Electron process restart in `test-results/hc01-source-evidence`. The Graph table and exact row survived, but source return only looked at the active Mesh. The return now resolves the matching saved native document and its fingerprint when that document is inactive.
- At 2026-12-26 23:46 UTC, the rebuilt renderer passed 13/13 in `professional-modules.spec.ts`, `professional-study-recovery.spec.ts` and `mesh-analyze-science.spec.ts` using the isolated Electron runner, with its receipt in `test-results/hc01-hc02-desktop`. The cold launch selects face 63 on the original native Mesh. Switching to an unrelated Mesh withholds the link, and injecting a late real worker result leaves the subsequent edit preview in place. The targeted source-resolution checkpoint is implemented. Wider provenance and workflow gates remain in the matrix.

| AP | Status | Current source and evidence | Remaining qualification |
|---|---|---|---|
| 01 | PARTIAL | This matrix keys the current study, native and evidence entry points to the remaining HC batches. | Reconcile runtime and roadmap evidence through HC-06. |
| 02 | PARTIAL | `meshStudyModel.test.ts` covers box, torus and boundary/degenerate data. `graphStudy.test.ts` covers poles and oscillation. `curveStudy.test.ts` covers recorded turns and cusp masks. | Repeated measurements and the full reference grid. |
| 03 | PARTIAL | `studyProfile.ts`, `curveProfileSource.ts` and `App.tsx` now require source identity, revision and geometry fingerprint on return. `studyProfile.test.ts` exercises exact row, revision-only changes and unavailable sources/tables. `meshStudyModel.test.ts` rejects same-count changes through the fingerprint. | Runtime late-response and offline provenance coverage across all modules. |
| 04 | PARTIAL | `meshHealth.ts`, `meshStudyModel.ts` and their tests distinguish invalid topology and unresolved intersection coverage. The translated box section integral returns 24 within 0.005 scene-unit³. The torus integrated Gaussian curvature agrees with zero within 0.000005. | Tetrahedron/disk, scaled and near-degenerate cases. |
| 05 | PARTIAL | `MeshStudy.tsx` and native topology tools expose repair previews, winding, identical-position weld and planar cap routes. | Qualify issue navigation, metric deltas and undo. |
| 06 | PARTIAL | `meshRefinement.ts` and `meshStudyModel.test.ts` cover conforming splits, face ancestry and UVs. | Distance/angle comparisons, preservation boundaries and any further supported edits. |
| 07 | PARTIAL | `meshStudyModel.ts`, `meshPathStudy.ts` and `MeshStudy.tsx` provide field masks, extrema, histogram and distance convergence. | Plane/sphere analytic tolerances and convergence qualification. |
| 08 | PARTIAL | Guided Mesh and Full Analyze use `MeshStudy.tsx`, `useStudyJob.ts` and the established full analysis workspace. | Runtime worker control, report and 50k/100k evidence. |
| 09 | PARTIAL | `graphStudyModel.ts`, the Graph 2D sampler and `graphStudy.test.ts` carry gap/unresolved coverage. | Expand tan, cusp, clipping and multi-axis evidence. |
| 10 | PARTIAL | `Graph2DFunctionInspector.tsx` and `GraphStudy.tsx` cover exploratory roots, extrema, derivatives and definite integration. | Improper integration, root classification, branch/error presentation. |
| 11 | PARTIAL | `Graph2DOdeLab.tsx`, `Graph2DParameterBifurcation.tsx` and `graphStudy.test.ts` cover the native decay and parameter routes. | Saddle-node, event direction and cancellation qualification. |
| 12 | PARTIAL | `Graph2DPlot.tsx`, `ProfilePlot.tsx` and the professional Electron spec contain probe and layout checks. | Keyboard focus through linked rows, narrow and zoom verification. |
| 13 | PARTIAL | `studyProfile.ts` and `graphStudyTransfer.ts` publish native linked rows with revision and provenance. Tests cover replay and authored-series preservation. | Live different/missing sources, report and complete round trip. |
| 14 | PARTIAL | Existing Curve native adapter and `curveStudy.ts` retain the representation and use recorded segment lengths. | Line, spline, stationary and closed-seam arc-length checks. |
| 15 | PARTIAL | `curveStudy.ts` and the full Curve differential tools expose frame evidence and undefined masks. | Confirm analytic tolerances and overlay behavior in the supported viewer. |
| 16 | PARTIAL | Existing `curveNumericalWorkflows.ts` has the native numerical contact paths. | Verify branch, adjacency and incomplete coverage semantics. |
| 17 | PARTIAL | `meshHandoff.ts` and Curve sweep/fit tools support detached outputs and measured fits. | Qualify supported continuity, editing and undo. |
| 18 | PARTIAL | `CurvesStudy.tsx` and the full Curve workspace share native probes; report uses original stations. | Cross-selection, responsiveness and existing workload bounds. |
| 19 | PARTIAL | Native Graph command adapter and Mesh kernel bridge already own authoring and evidence routes. | Confirm UI/command parity and document exact supported signatures. |
| 20 | PARTIAL | `MeshFlow.tsx`, `TubeGraph.jsx` and `studyProfile.test.ts` map physical stations, both walls, gaps and child faces. | Full Geometry journey with straight/bend tolerances, same-node revisions and camera/zoom. |
| 21 | PARTIAL | `CurvesStudy.tsx` and the professional Electron spec provide sweep → Mesh → section → Curves; linked profiles now verify native revision. | Complete Graph source round trip and sampled circle/helix comparisons. |
| 22 | PARTIAL | `curveProfileSource.test.ts` verifies saved native definitions and recorded provenance. Electron spec contains detached copy and Graph profile reopen cases. | Cold reopen with pending work, unrelated-object preservation, native save dialogs and optional providers. |
| 23 | NOT_RUN | Existing benchmark and profiling commands are available. | Repeated measurements with environment, coverage, memory and UX checks. |
| 24 | NOT_RUN | Final acceptance is pending. | Local gates and roadmap reconciliation within confirmed scope. |

## HC-02 Mesh repair checkpoint

2026-12-26 23:48 UTC. Base `7bc241d8b` on the existing Astra branch. The pre-existing Electron case remains unstaged. The HC-02 semantic search found the existing Mesh inspection stage and full topology paths. Bounded `analyze_locally` was called on the edit dispatch and risk check. Its conforming single-triangle split suggestion did not demonstrate a topology defect. Direct inspection of the native vertex-link checks supplied the two relevant weld fixtures.

- AP-04/AP-05 IMPLEMENTED for duplicate indexed faces and unsafe weld preview. `topologyInspector.ts` counts orientation-independent duplicate faces and requires their absence for closed/watertight topology. `meshStudyModel.ts` checks both preview vertex links and duplicate faces. `MeshStudy.tsx` includes the counts in its before/after table and disables saving the invalid preview.
- The two new `meshStudyModel.test.ts` cases both reproduced incorrect `risky: false` on the original code. The revised focused run passed 36/36 across the Mesh study, handoff, path, topology and analytic verification suites. The Mesh Analyze pack passed 59/59. `npm.cmd run benchmark:mesh:test` passed 9/9. Quad disk χ=1, tetrahedron χ=2 and torus χ=0 are verified on indexed fixtures. The existing plane center gives |H| and |K| within 0.000005 of zero. The level-three unit sphere mean absolute errors are below 0.04 for H and 0.08 for K.
- AP-06–08 PARTIAL. The 13-case desktop run also passed full Mesh curvature, diagnostic selection, guided refinement, detached return/undo and exact Graph convergence level. Preservation of arbitrary attributes, bidirectional distances, richer worker progress and 50k/100k frame responsiveness remain open. Live optional-provider parity was NOT_RUN. Next checkpoint is HC-03.

## HC-03 Graph keyboard and numerical checkpoint

2026-12-26 23:53 UTC. Base `333026083` on the existing Astra branch. The semantic search pointed to the full Calculus Explorer and its documentation. Targeted source reads found the native improper integrator, root candidates, parameter folds and ODE events already implemented. Those routes were reused.

- AP-12/AP-13 IMPLEMENTED for consecutive keyboard selection on linked rows. `App.tsx` retains the Graph source control across row changes and `ProfilePlot.tsx` clears the transient gap when the exact anchor moves. `professional-graph-keyboard.spec.ts` passed in Electron and verifies focus after the first arrow and selection after the next arrow.
- AP-09–11 PARTIAL. The focused run passed 35/35 across the Graph study, calculus, parameter and event suites. Both tangent poles split display segments and block the affected integral. The cusp retains its value and has no ordinary slope at zero. The quadratic integral on [0,2] agrees with 8/3 and its derivative at one agrees with 2, both within 0.0000005. The existing improper tests qualify the exponential tail, integrable square-root singularity and non-canceling pieces at the reciprocal pole. The Graph desktop unit pack passed 974/974. Full interval/branch workflow and multi-axis usability remain open.

## HC-04 Curves station and osculating evidence

2026-12-26 23:54 UTC. Base `56b78cd32` on the existing Astra branch. The semantic search found prior Curve workflows and bounded arc-length coverage tests. Direct reads of `CurvesStudy.tsx`, native `differentialGeometry.ts` and `CurveViewer.tsx` located the already computed osculating circle and its renderer.

- AP-14/AP-15/AP-18 IMPLEMENTED for the guided station inspection slice. The study sends the parameter grid directly to the native evaluator so a throwing station leaves a gap instead of discarding the other positions. Export with missing positions withholds total length and records the measured chord length over available spans. Frames & Contacts now renders the native osculating circle and radius at the selected station. A straight or stationary point leaves the circle unavailable.
- Scoped Curve studies, workflows, fit and recorded-edge tests passed 37/37. Circle and helix curvature error stayed below 1e-10, torsion error below 0.001 and sampled length error below 0.001 scene units at 128 intervals. Osculating radius and center agree with the analytic references within 0.000000005. The Curve unit pack passed 352/352. The focused Electron suite passed 2/2 overall and covers the unit-circle radius, mask at the semicubical cusp and linked Graph keyboard behavior.
- AP-16/AP-17 and remaining AP-18 work are PARTIAL. Existing contact and fit paths have scoped tests. Full branch/retrace interaction, editing continuity across all supported sources and responsive cancel/replay across both viewers still need evidence. The 1k/10k/100k worker workloads are measured separately in HC-06.

## HC-05 integrated tube workflows

2026-12-26 23:56 UTC. Base `b2a15383a` on the existing Astra branch. The local MCP integration search surfaced CurveMesh correspondence and existing guided studies. The worktree calculation, native Mesh source resolution and report paths were verified by `rg` and direct reads.

- AP-20 IMPLEMENTED for a single straight–arc–straight Bent tube. `ViewerStudies.jsx` now builds the section and original face map from the saved bend parameters and original placement. Existing Mesh analysis still checks the exact geometry fingerprint. The native Graph handoff keeps the separate inner and outer face representatives at the same physical station. The new Electron journey first reproduced that a Bent tube reached Mesh Analysis but exposed no section data. The rebuilt renderer exposes zero centerline curvature on a straight and 1/1.3 within 0.0005 scene-unit⁻¹ on the bend. Both walls return to different original faces at the same station and the workflow returns to the source Geometry body.
- AP-21 IMPLEMENTED for the sampled sweep, exact slab and section branch. The second Electron journey compares the shell volume with the 96-segment by 12-sided polygonal torus within 0.0000005 scene-unit³ and distinguishes it from the smooth analytic torus. Graph slab 2 returns to the 9.375% cut and opens a recorded Curves section. Direct selection of the original centerline station from an arbitrary sweep face remains PARTIAL.
- The integration and zoom run passed 4/4 in `test-results/hc05-hc06-professional`. AP-19 and AP-22 remain PARTIAL. The native adapters and saved-source recovery are exercised, with more UI/command parity, pending-preview offline replay, report pairing and native save dialog evidence still required. Geometry revision comparison, Connect ports editing, secondary bends and optional provider parity were outside these two Electron fixtures.
