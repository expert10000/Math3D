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
| 01 | IMPLEMENTED | The matrix and checkpoint sections reconcile the AP charter, study and native entry points, known limits and receipts through HC-60. `docs/ROADMAP.md` records the scoped outcomes. | Release and platform evidence is listed under AP-24. |
| 02 | IMPLEMENTED | HC-61 records repeated p50/p95, analytic values, error and coverage for the Mesh, Graph and Curves charter fixtures. HC-08 and HC-51 extend the Mesh samples to scaled, near-degenerate and curved references. | Wider viewport timing is tracked under AP-23. |
| 03 | PARTIAL | Linked Graph exports check the original tables, HC-11 rejects queued messages after cancel, and HC-12 checks Curve generation and indexed Mesh bytes after project reopen. HC-21 gives Guided Mesh, Graph and Curves downloads the same versioned evidence envelope and verifies recorded details and source generation on read. HC-24 and HC-27 verify standalone offline Graph profile and Guided study report recovery. HC-46 verifies the native and Guided volume qualification and the existing archive replay path. | Broader offline coverage across the full workbenches and external providers. |
| 04 | IMPLEMENTED | HC-02 verifies disk χ=1, tetrahedron χ=2, torus χ=0 and blocked joins that create duplicate faces or a pinched vertex. The translated box section integral returns 24 within 0.005 scene-unit³. HC-08 qualifies relative face degeneracy and stable corner angles. HC-43 and HC-51 check spherical, toroidal, prolate and saddle references across coordinate scales. HC-52 exercises boundary links and bounded Solid checks for multiple crossing shells. | General repair is tracked under AP-05. |
| 05 | PARTIAL | HC-07 and HC-15 qualify selected cap and edge repairs. HC-30 adds a bounded indexed issue navigator, direct repair entry and same-winding duplicate cleanup with retained face mappings. HC-44 adds a shallow nonplanar cap, a Guided split for a vertex shared by two closed fans and removal of an explicitly selected crossing shell under complete Solid checks. | General intersection repair, strongly warped holes and ambiguous nonmanifold neighborhoods. |
| 06 | PARTIAL | `meshRefinement.ts` retains the conforming parent map and interpolated UVs. The PR #287 Box verifies physical neighbor splits across chart boundaries. HC-31 remeshes a convex 3–12 face fan with an affine field, preserves the rim and checks patch drift in both directions. HC-44 preserves a 45° crease while removing its straight interior vertex between two planar sectors. | Feature preservation on wider or genuinely curved remeshing neighborhoods. |
| 07 | IMPLEMENTED | HC-02 records plane and sphere tolerances and field masks. HC-29 and HC-35 qualify geodesic scale, residuals and numerical limits. The Mesh analysis exposes extracted features and linked convergence. HC-43 checks icosphere convergence. HC-51 verifies signed H, K and the two principal fields across scaled spheroid and saddle refinements, and HC-56 shares face evidence with the native command. | Independent live-provider comparison is NOT_RUN. |
| 08 | PARTIAL | HC-11 qualifies actual Mesh worker stages, cancellation, retry and stale-message rejection. HC-28 verifies the Guided path at 49,928 faces and the Full Diagnostics path on the original 100,352 faces, with frame delivery recorded in both. HC-49 tests persistent Guided Mesh canvas identity during source-face selection. | Wider viewer interaction and repeated responsiveness qualification across Guided and Full. |
| 09 | IMPLEMENTED | `graphStudy.test.ts` covers reciprocal and tangent poles, cusp values and unresolved oscillation. HC-06 checks downsampled display against 10k raw rows. HC-20 exercises unresolved coverage. HC-45 qualifies clipping on independent display scales, and HC-65 verifies authored region values and units with logarithmic axes. | Bounds and sample limits remain part of the evidence. |
| 10 | IMPLEMENTED | HC-03 and HC-16 qualify quadratic integrals, exact endpoints, sampled even-root candidates and unresolved poles. HC-32 masks off-grid gaps. HC-45 and HC-54 qualify pair and envelope measurements. HC-65 distinguishes sampled crossings, contacts, endpoints and coincident samples. | Observation limits remain explicit. |
| 11 | IMPLEMENTED | Graph units cover independent ODE references, rising and falling events, an off-grid fold and branch joining. HC-20 qualifies `x′ = r − x²` and a falling event at `t = 1`. HC-45 checks stale replies and cancellation. HC-66 verifies total work caps and reports each pass. | Dedicated live-provider ODE comparison is NOT_RUN. |
| 12 | PARTIAL | Electron checks linked rows, synchronized Graph views, scales, narrow layout and the profile control at 200% zoom in light and dark. Chromium verifies bounded display of 10,000 rows. HC-50 checks the editable Graph parameter panel at 360 × 640 in both browser locales. | The physical mobile layout matrix. |
| 13 | PARTIAL | HC-09 and HC-24 qualify linked and standalone profile exports with exact rows and gaps. HC-36 adds independent historical and repaired grids with table verification, source revisions and paired archive presentation. HC-46 shares closed volume qualification between the native command and Guided export. | Broader cross-module report pairings and replay outside the recorded route workflow. |
| 14 | IMPLEMENTED | `exactCurveAnalysis.test.ts` covers exact line and circle measurements. The final Curves pack checks inverse distance on regular pieces, long linear and quadratic splines across knots, recorded edge length, stationary cusps and closure. | The numerical workflows report incomplete length or unresolved seams explicitly. |
| 15 | IMPLEMENTED | `differentialGeometry.test.ts`, `exactCurveAnalysis.test.ts` and HC-04 qualify circle κ and helix κ/τ, straight-line and zero-speed behavior, inflection evidence and transport after a gap. The desktop inspection checks the native osculating overlay and cusp masking. | Frenet quantities depend on regularity. Bishop transport reports unresolved seam closure. |
| 16 | IMPLEMENTED | The native suites check smooth and recorded crossings, tangency, near misses, distinct visits, incomplete coverage and 3D closest parameters. HC-10 qualifies recorded retraces at a joint and the closed seam, reports both intervals and keeps the ordinary seam out of the result. | Contact coverage is bounded. The smooth solver reports sampling and refinement limits. |
| 17 | PARTIAL | Integrated Electron fits recorded points, edits spline handles and constrains a real pair to G2. HC-17 verifies signed offsets and contact evidence. HC-34 retains spline preset undo and redo across workspace navigation. HC-47 adds in-session formula and recorded-vertex undo and redo with fresh source revisions and source–offset contact evidence. | Wider history and offset construction across supported recipes and replay modes. |
| 18 | PARTIAL | HC-26 sends each Guided station or recorded vertex to the Full Analysis probe. HC-34 evaluates an incoming off-grid parameter separately from its exported stations and retains that exact probe when returning to Full. HC-47 preserves exact off-grid probes while qualifying the portable sweep workflow. | Broader representation and physical-device interaction coverage. |
| 19 | PARTIAL | HC-13 shares indexed Curve station lookup between Guided Mesh, the CLI and the Chromium Notebook. HC-35 publishes common `M3DMeshDistance` evidence and verifies it against the Guided result for identical buffers. HC-46 verifies M3DClosedMeshVolume parity including withheld results. | UI and language parity across the rest of the scientific workflows. |
| 20 | PARTIAL | HC-05 checks physical arc length and straight and bent curvature. HC-25 retains the independent before/after wall grids. HC-33 resolves a picked triangle’s wall and its exact representative Graph sample. HC-36 checks both archived grids. PR #287 tests offline camera restoration in B49. HC-48 persists separate physical clearance grids and threshold annotations for tube variants and retains pending-view field of view. | Broader route annotation and camera and zoom coverage across workspaces. |
| 21 | PARTIAL | HC-05 verifies the sampled circle sweep, Graph slab return and measured section transfer. HC-12 qualifies the cold welded seam. HC-20 verifies the 2,328-face capped Helix, native curvature `1/1.04`, Euler characteristic 2, and the exact Graph quality bin → Mesh face → Curve station 50 journey. HC-47 prevents a superseded portable Guided sweep from publishing a handoff. | Sweep cancellation coverage for other source types and constructions. |
| 22 | PARTIAL | PR #287 covers offline recovery of pending Mesh edits and applied Geometry copies. HC-27 verifies standalone Guided report recovery. HC-36 retains both source generations and independent wall tables in the Graph document and Kernel Lab archive, and rejects an incomplete pair. HC-48 verifies independent variant clearance records on replay and keeps older checkpoints compatible. | Pending-preview restoration and paired report replay across other combinations, native OS dialogs and optional providers. |
| 23 | PARTIAL | HC-14 records paired Mesh boundary-inspection gains of 37% and 58% at p95. HC-37 repeats four Electron viewport workloads. HC-40 lowers the median p95 frame interval by 47% in paired Guided Curves runs. HC-49 profiles and measures paired performance for the changed Guided Mesh and Curves workloads. | Remaining Guided Mesh and Curves stalls, and broader platform coverage. |
| 24 | PARTIAL | HC-38 and HC-50 record production builds, source and Project checks, Electron and Chromium regressions and scoped fixes. HC-50 exercised the Graph parameter panel at 360 × 640 in both browser locales. | Open native product requirements and independent release sign-off. Signed installers, physical devices and live providers remain separate gates. |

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

## HC-06 performance and usability checkpoint

The measurements below are from 2026-12-26 23:55 UTC. On 2026-12-27 the session resumed from `f9f01e827` on the same branch. The existing unstaged convergence case and generated test artifacts were preserved. The resume reused the benchmark receipt and completed zoom evidence.

`scripts/astra-professional-profile.ts` ran on Windows 11 Pro, Intel i9-12900K, 24 logical processors, 127.75 GiB RAM and Node 24.19.0. Each workload used three warmups and 20 timed runs. The RSS column shows the process immediately before the timing loop and the maximum observed after a timed iteration. It includes shared process memory across workloads. The times measure native calculation and record handling inside Node. Browser rendering, Electron IPC and peak GPU memory require separate measurements.

| Workload | p50 ms | p95 ms | RSS before / observed max MiB | Coverage |
|---|---:|---:|---:|---|
| Guided Mesh quality and curvature, planar grid | 348.660 | 546.250 | 346.11 / 473.46 | 50,000 faces, 48,608 curvature faces, 700 boundary edges |
| Full Mesh quality metrics, planar grid | 266.367 | 423.913 | 434.41 / 622.80 | 100,000 faces, 900 boundary edges |
| Graph line preview with one gap | 0.343 | 1.484 | 548.05 / 538.25 | 10,000 retained rows, 800 display evaluations, 2 segments |
| Curves recorded-path sampling | 34.815 | 48.295 | 538.50 / 538.50 | 1,000 stations, 24,000 output bytes |
| Curves recorded-path sampling | 98.488 | 118.030 | 538.59 / 542.40 | 10,000 stations, 240,000 output bytes |
| Curves recorded-path sampling | 298.658 | 329.420 | 549.28 / 556.16 | 100,000 stations, 2,400,000 output bytes |

Receipt at `test-results/astra-professional-profile.json`. To reproduce the native measurements:

```powershell
renderer/node_modules/.bin/esbuild.cmd scripts/astra-professional-profile.ts --bundle --platform=node --format=esm --alias:@math3d/core=./packages/core/src --outfile=test-results/astra-professional-profile.mjs
node --expose-gc test-results/astra-professional-profile.mjs
```

`benchmark:mesh:test` passed 9/9, `benchmark:graph2d` passed 7/7 and `profile:curves:v1` passed 6/6 in the preceding session. No paired speedup is established. The existing 4/4 integration receipt includes the linked Graph profile at 200% zoom in both themes and the previous 13/13 run includes the local narrow layout, cold reopen and late-result regression.

The interrupted Graph desktop run left artifacts for GGL13, GGL10 and G2D38. All four targeted cases, including delayed resampling, passed on resumption in `test-results/hc06-resume-graph-focus.log`.

### HC-06 resumed gate receipts

The resumed runs use local Electron 39.2.6 and Playwright 1.58.2. The source-build Electron renderer was rebuilt after HC-05. The web build was rebuilt from the same application source. The interrupted Projects Mesh redo case passed on resumption. No product regression was reproduced in the interrupted Graph cases.

| Gate | Result | Receipt under `test-results/` |
|---|---|---|
| `npm.cmd run test:graph2d:desktop:e2e` | 47 passed, exit 0 | `hc06-resume-graph.json`, `hc06-resume-graph.log` |
| `npm.cmd run test:curves:v1:e2e` | 20 passed, exit 0 | `hc06-resume-curves.json`, `hc06-resume-curves.log` |
| `npm.cmd run test:mesh-analyze:v1:e2e` | 8 passed, exit 0 | `hc06-resume-mesh.json`, `hc06-resume-mesh.log` |
| `npm.cmd run test:projects:desktop` | 40 passed, exit 0 | `hc06-resume-projects.json`, `hc06-resume-projects.log` |
| Graph web parity, en-US/UTC and pl-PL/Auckland | 154 passed, exit 0 | `hc06-resume-web.json`, `hc06-resume-web.log` |
| `npm.cmd run typecheck:noemit` | Exit 0 | `hc06-resume-typecheck.log` |
| `npm.cmd run check:kernel:boundaries` | Exit 0, 3,702 modules and 11,035 dependencies | `hc06-resume-boundaries.log` |
| `npm.cmd run build:web` | Exit 0 with existing chunk warnings | `hc06-resume-build-web.log` |
| `npm.cmd run build:core` and post-HC-05 `npm.cmd run build:renderer` | Both exit 0 in the preceding session | Source-build desktop receipts above and `hc05-hc06-professional/.last-run.json` |

The original Mesh run reached the native worker and failed its graph-versus-surface case because the CGAL executable was undiscovered. The resumed pack pointed only its process environment to the existing installed `cgal-geodesic.exe` with SHA-256 `df51bdc744586acf313ca36f9ef798c0fda690526a407858f28fa1221a80e7cb`. This qualifies native CGAL geodesics on that test fixture from the branch’s source-build app.

The stock web parity command found port 8787 occupied before running browser tests. The resumed suite uses `test-results/astra-web-parity.config.ts` with test servers on 18787 and 14173. It retains the stock case selection and two locale/timezone projects and uses two workers. The unrelated existing listener was left running.

```powershell
$env:MATH3D_WEB_WORKER_PROXY_PORT = "18787"
$env:MATH3D_WEB_WORKER_PROXY_TARGET = "http://127.0.0.1:18787"
npx.cmd playwright test --config test-results/astra-web-parity.config.ts --workers=2 --reporter=list,json --output=test-results/hc06-resume-web
```

Qualification closed at 2026-12-27 11:15 UTC. The five resumed acceptance packs report zero failed, skipped or flaky tests. The pre-existing unstaged convergence case remains in `tests/e2e/professional-modules.spec.ts`. Qualification regenerated the untracked desktop gallery screenshot. The 29 pre-existing web captures were restored and checksum-verified, and the new web captures are archived in `test-results/hc06-resume-web-captures`.

The local commits are `7bc241d8b` (source recovery), `333026083` (Mesh repair), `56b78cd32` (Graph), `b2a15383a` (Curves), `f9f01e827` (integration) and `67eb941c9` (performance and zoom), followed by this qualification record. The resumed MCP status and semantic search confirmed the same checkout and index. Trace archives, direct source reads and actual reruns settled the interruption. The completed benchmark and earlier bounded Qwen analysis were reused from the prior checkpoints. Token usage and paid API receipts are NOT_AVAILABLE.

The source-build desktop and local Chromium gates cover the tested workflows. Signed installer, physical mobile devices, CI, native OS dialogs and live Sage, Wolfram, and VTK qualification were NOT_RUN. The targeted CGAL geodesic receipt covers the existing helper and the fixture that ran. The AP matrix retains the remaining product and evidence gaps.

## HC-07 guided planar repair

Continued from `073e8ffae`. The local continuation specification ends at HC-06, so the follow-on checkpoints use the outstanding AP acceptance rows. Local repository intelligence located the existing planar cap and crossing checks. A bounded Qwen review examined the coverage guard, and native tests checked the implementation against the source.

- Guided Mesh uses the selected source face to identify one indexed rim of 3–12 edges. The preview gives the cap-to-source pair coverage and before/after topology. Save is available once the crossing check covers every pair and confirms no conflict and the new topology passes validation. Saved copies preserve the existing vertex indices and UVs, rebuild normals and carry source face ancestry for surviving faces.
- The targeted model, cap and topology tests passed 37/37. Three translated, scaled boxes close their four-edge rims, add two triangles and the analytic face area, and enclose the analytic volume. The negative fixtures cover an unrelated source face, incomplete pair coverage and five crossing pairs.
- `npm.cmd run build:renderer` exited 0 with existing chunk warnings. `professional-mesh-repair.spec.ts` passed 1/1 against the local Electron build. The open fixture checked 20/20 pairs, went from four boundary edges to zero, saved one independent Geometry body, then exercised undo, redo and return to the original open Mesh. Receipts are `test-results/hc07-renderer-build.log` and `test-results/hc07-mesh-repair.{log,json}`.

## HC-08 scale-aware Mesh face quality

Two reference cases reproduced shape-dependent errors in the native face metric calculation. An equilateral triangle at scale `1e-12` was marked degenerate by the absolute cutoff. A near-collinear face survived the same cutoff, and the cosine formula rounded a very acute angle toward zero. Double area is now checked against `32 × Number.EPSILON × longest edge²`. Corner angles use the cross product magnitude and dot product with `atan2`. The report records the relative tolerance, and degenerate faces withhold their normal.

`npm.cmd run test:mesh-analyze:v1:unit` passed 63/63. The guided Mesh model, scientific report, verification and benchmark fixture regression tests passed 43/43 in a separate run. The analytic check compares translated equilateral fixtures at scales `1e-12`, `1` and `1e12`, and distinguishes a valid angle near `2e-8` rad from a near-collinear face. These are face metric checks. The differential and larger edit preservation gates remain in the matrix.

## HC-09 linked Graph profile evidence

The Graph source bar exports the checked native sample tables as CSV and JSON. Both include source identity and revision, the profile fingerprint, exact rows, sample gaps and the selected row when it is linked. JSON includes the original table references, source mapping and any saved Mesh study recipe. New links record axis and unit metadata. Earlier links retain their original labels and binding hashes. Export verifies every table in the profile and withholds output for changed sources or missing tables.

Three targeted suites passed 17/17 in `test-results/hc09-profile-unit.log`. The replay case checks both original series with a finite companion point at a source gap, an exact row, a mismatched probe and a missing companion table. In Electron, 4/4 passed in `test-results/hc09-profile-desktop.{log,json}` after a production renderer build. The app exported both formats from the third Helix sample, retained keyboard navigation at 200% zoom in both themes and reopened a saved Mesh source after restarting. The export assertions capture download bytes before native file selection.

## HC-10 recorded Curve retraces

Two worker cases reproduced missing retraces at a recorded joint and at closure. The recorded-edge scan now checks adjacent pairs within the same bounded comparison budget and retains positive-length overlaps. Ordinary joints and closure keep their prior point-contact exclusion. The contact table displays both oriented source intervals, and inspection retains their original 3D coordinates. Sampled smooth-curve contacts still use their separate adaptive method and coverage limits.

The focused unit run passed 44/44 in `test-results/hc10-recorded-contact.log`. Electron reproduced both parameters of the retraced branch after import, displayed their reversed order and inspected `(2, 0, 0)` on both passes. The same test distinguished an ordinary square seam, preserved a narrow 1,027-edge crossing and reopened the same evidence in a fresh process. This case passed in `test-results/hc10-hc11-desktop.{log,json}`.

## HC-11 guided Mesh calculation progress

Guided jobs report source preparation, native face and indexed-edge passes, and curvature, with distinct phases for topology edits, solid validity, surface paths and sections. Cancel terminates the current worker before its queued updates can publish. Retry starts a fresh attempt, and export remains unavailable until the new result finishes. A later typecheck caught the inferred HC-07 edit-preview union omitting `cap`. The preview now declares its optional cap evidence and source ancestry explicitly.

The focused Electron pack passed 4/4 in `test-results/hc10-hc11-desktop.{log,json}` after a production renderer build. The controlled worker delivery test observes the real curvature phase, cancels after a final reply is queued, delivers both old progress and result, and confirms that the canceled calculation still has no report. A fresh attempt produces a report, and the old reply cannot replace the edit preview. Display frame time at the large fixtures remains unmeasured.

## HC-12 saved sweep face to original Curve stations

Triangulated CurveMesh snapshots carry compressed runs of the actual generated vertex parameters. The station map is tied to the indexed geometry checksum and the original Curve identity, revision and canonical fingerprint. Each face can expose multiple original stations, including both sides of a weld. Opening a station changes the Curve probe to that recorded parameter. A saved sweep exposes Guided Mesh study directly from its project toolbar.

The focused unit suites passed 32/32 in `test-results/hc12-mapping-unit.log`. The native Mesh adapter preserves the run table across serialized restore, while a changed coordinate or reversed triangle with the same counts invalidates the map. A cold Electron project reopened the 2,304-triangle circle sweep and queried face 2280. It offered station 0 and station 95 of 96, and returned to the original Circle at station 95. That route passed 1/1 in `test-results/hc12-mapping-desktop.{log,json}` after a production renderer build.

## HC-13 shared native face station lookup

`M3DMeshFaceStations[indices,vertexCount,stationRuns,face,{tMin,tMax}]` accepts a flat triangle index list, zero-based face and vertex indices, and ordered `{firstVertex,parameter}` runs beginning at vertex 0. It returns each distinct stored parameter of the three vertices and its normalized coordinate. The command operates on the supplied tables. Guided Mesh also verifies the saved geometry bytes and current Curve generation before it offers navigation.

The focused command, closed-volume and CurveMesh tests passed 16/16 in `test-results/hc13-native-command-unit.log`. `npm.cmd run build:math` passed. The built CLI evaluated `M3DMeshFaceStations[{0,2,4,0,4,3},5,{{0,0},{2,3/4},{4,0}},0,{0,1}]` and returned the two stations 0 and 0.75 with the same normalized coordinates. Receipt `test-results/hc13-language-cli.log` records result hash `sha256:985a347b3f3750a1af1a3cedd9617995365e409cc2cf52b0ba9913a67fa6b1d5`.

## HC-14 paired boundary-inspection measurement

Mesh boundary walks now track visited edges in a set. They preserve the order of ordinary loops and the existing branch-order rule. The targeted topology and planar cap suites passed 19/19. The paired fixture also compared the complete topology report from each implementation for exact equality before timing.

The comparison used the file from `c6478f05d` and the optimized implementation in the same Node 24.19.0 process on the HC-06 machine. Two deterministic planar annuli each had two open boundaries. Each version ran three warmups and 20 timed runs, alternating order with collection before each run. RSS is the process reading immediately after a run, so it includes shared process memory. Renderer build and typecheck activity overlapped this paired run. These figures measure the whole topology inspector on these fixtures, including ordering, without GPU or Electron display.

| Triangles / boundary edges | Before p50 / p95 ms | After p50 / p95 ms | p95 reduction | Before / after max observed RSS MiB |
|---|---:|---:|---:|---:|
| 4,096 / 4,096 | 27.030 / 31.169 | 16.433 / 19.519 | 37.4% | 212.16 / 216.54 |
| 16,384 / 16,384 | 381.692 / 409.681 | 142.581 / 172.298 | 57.9% | 390.01 / 386.68 |

Local receipt and reproducer are `test-results/hc14-topology-paired.json` and `test-results/hc14-topology-paired.ts`. HC-06 workloads were reused from their receipts.

### Main reconciliation

Fetched `origin/main` at `a08fbdb75cf2db065cddcd1d1551783e7c9b7afd`. The sole incoming change after the common ancestor was the professional modules brief. The add/add conflict affected the invocation section. The merged brief preserves the common AP requirements and reflects the current ChatGPT-authenticated Codex and local MCP workflow. The pre-existing unstaged convergence test retains Git blob `d3ae9cc55e4e8f9261d3529e6d8a5fea7868cc52`.

### Integrated qualification scope

The production source under test is merge commit `79079c16efdd5bb66392c97f87f6bda5284f3740`. The desktop build identifies working changes because the user’s convergence case and the qualification documentation and test additions are present locally. The convergence case ran from the working tree and remains unstaged. The current Graph, Curves and Mesh units ran after main reconciliation. Earlier broad desktop and 154-case browser results remain the HC-06 baseline receipts. The six HC-06 performance workloads were reused.

For the swept circle fixture, 96 longitudinal intervals and 12 radial intervals give 1,152 vertices and 2,304 triangles. The weld starts at face `(96 − 1) × 12 × 2 = 2280`. Its vertices map to `0` and `2π × 95/96`, so the correct return is either side of that seam. The shell check compares to the sampled polygonal tube, whose section area is `6 r² sin(2π/12)` and whose signed sweep factor here is `96 sin(2π/96)` at unit radius. The live mapping is withheld on a changed Curve generation, missing Curve source, or changed Mesh geometry bytes. The local MCP reviewed targeted source discovery and the interrupted sweep test. Source reads, the analytic construction and actual test outputs determine the receipt.

| Integrated gate | Result | Receipt under `test-results/` |
|---|---|---|
| `npm.cmd run build:core` and `npm.cmd run build:web` | Both exit 0 with existing chunk warnings | `hc14-build-core.log`, `hc14-build-web.log` |
| `npm.cmd run typecheck:noemit` | Exit 0 | `hc14-typecheck.log` |
| `npm.cmd run check:kernel:boundaries` | Exit 0, 3,705 modules and 11,044 dependencies | `hc14-boundaries.log` |
| Graph, Curves and Mesh unit gates | 974, 355 and 63 passed respectively | `hc14-graph-unit.log`, `hc14-curves-unit.log`, `hc14-mesh-unit.log` |
| Focused studies, station command, topology and cap unit gate | 62 passed | `hc14-focused-unit.log` |
| `npm.cmd run test:projects:contracts` | 566 and 105 passed, portable mobile fixture TypeScript exit 0 | `hc14-project-contracts.log` |
| Source-build Electron professional journeys and Mesh Analyze acceptance | 28 passed, including the cold sweep seam, the unstaged convergence case and native CGAL geodesics | `hc14-integrated-desktop.{log,json}` |
| Chromium en-US/UTC and pl-PL/Auckland | 8 passed, including offline profile downloads and the native notebook | `hc14-integrated-web.{log,json}` |

Integrated browser and desktop qualification closed at 2026-12-27 12:09 UTC with zero failed, skipped or flaky tests. Chromium used the HC-06 loopback port override and two workers. The case filter selects `linkedStudyEvidence.spec.ts` plus the pending-inspector and logarithmic-clipping regressions in `professional.spec.ts`. Both locales preserve the selected row and all 97 samples in each of two retained series. The command notebook reports the same stations `0` and `0.75` as the HC-13 native CLI.

Signed installer, physical device, interactive native file chooser and live Sage, Wolfram and VTK checks are NOT_RUN. The targeted source-build CGAL geodesic case uses the existing helper with SHA-256 `df51bdc744586acf313ca36f9ef798c0fda690526a407858f28fa1221a80e7cb`. The draft integration status reflects the open AP requirements in this matrix. Local source-build receipts do not substitute for hosted checks.

## HC-15 Guided Mesh topology repair

Continued from `998bc5623`. The local continuation specification ends at HC-06, so HC-15–HC-20 follow the outstanding AP product requirements. The existing unstaged convergence case remains at blob `d3ae9cc55e4e8f9261d3529e6d8a5fea7868cc52`. Local repository intelligence and bounded Qwen analysis located and checked the shared nonmanifold repair boundary. The source and test fixtures establish the actual winding behavior.

Guided Mesh reuses the Full Mesh three-face edge validator. Remove the selected incident triangle and inspect the new edge and winding counts before saving. Save is blocked when two retained faces traverse the same edge in the same direction. Degenerate cleanup uses the existing relative double-area mask, preserves retained UVs and face ancestry, and rejects an empty result. Both operations create detached previews.

The focused Mesh model, topology and cap suites passed 39/39 in `test-results/hc15-mesh-unit.log`. A separate unit fixture retains a well-shaped `1e-12`-scale triangle while removing collinear and repeated-index faces. The production renderer built successfully. Both guided repair Electron cases passed in `test-results/hc15-mesh-repair.{log,json}`, including a blocked deletion, a safe deletion, detached undo/redo and the existing cap regression.

## HC-16 Graph root and interval evidence

The bounded critical scan now evaluates the original upper endpoint even when adding the interval width would round it away. It requires a genuine local variation before trying a residual minimum and clips the heuristic search at suspected domain boundaries. A sampled zero with equal-sign neighbors and a zero symbolic first derivative can be marked possibly even. A cusp retains its zero without that smooth-root label. Guided Graph distinguishes interval endpoint zeros and shows residual, method, estimated x error and the scan's unresolved intervals.

The reference and inspector suites passed 33/33 in `test-results/hc16-graph-unit.log`. The production Electron test retained `x = 2` at the upper endpoint of `x − 2`, showed one possibly even `x²` zero and kept the reciprocal pole in the unresolved interval list with the integral withheld. The shared renderer build and the two Graph/Curves desktop results are under `test-results/hc16-hc17-*`.

## HC-17 Curves offset validity

The planar offset warning uses signed curvature in `1 − dκ`, matching the left-normal convention used to evaluate the offset. An inward unit circle at distance 1 collapses while the outward distance −1 produces radius 2 without a singularity warning. The existing native contact scan now inspects the actual offset at user preview or regeneration. It reports both parameters of a detected contact with the tolerance and discloses incomplete coverage. The recipe retains the warning through save and reopen.

The derived operation, scene, recipe and numerical contact suites passed 45/45 in `test-results/hc17-offset-unit.log`. The parabola offset at distance 1 reproduces the crossing at `t = ±√3/2` and point `(0, 1.25)`. The desktop scene preview and reload case passed in `test-results/hc16-hc17-desktop.{log,json}` and verified that the original source expression remains intact.

## HC-18 Connected-port repair comparison

Refreshing Mesh analysis after **Move connected part** pairs the old and repaired child faces by wall, bend or straight class, and nearest normalized route distance. The analysis table shows both revisions, parent faces, physical arc distance, whole-route length, centerline curvature and sampled face `|H|`. Project recovery validates the current source generation and exact refined preview before showing the saved comparison. The table keeps the prior reading as historical evidence.

The Electron journey creates two ports on split Geometry parts, moves one part by 0.4 units and repairs the connection. The selected inner-wall bend retains parent face 991 at `s = 0.39854 u`, while the route grows from `3.17549 u` to `3.20957 u` and the displayed mean curvature changes from `10.3772 u⁻¹` to `10.3157 u⁻¹`. The table survives a Graph round trip and a Project reopen after reloading the renderer. The default Geometry dock could intercept clicks on the workflow overlay after reopen. The header now exposes **Resume Mesh analysis** when the selected source has a current preview, and Electron verifies the pointer return. The focused source checks are in `test-results/hc18-hc19-unit.log`. The desktop journey is in `test-results/hc20-resume-desktop.{log,json}`.

## HC-19 Durable Graph return to a Geometry tube

New tube profiles carry a typed refinement recipe. A Graph return reconstructs the saved preview from the visible Geometry source, checks the source ID and revision, the route fingerprint and the exact preview fingerprint, then returns to the selected child face. The paired Graph tables still verify their own row and probe identities. Changed coordinates with the same counts, a broken port and an altered recipe fail the source check. JSON profile evidence carries the recipe.

The unit pack passed 20/20 in `test-results/hc18-hc19-unit.log`. Electron verified both walls on the Bent tube and reopened the same face and section from Graph after closing the Mesh workflow, saving an ordinary Project and restarting the app. The older Curves → Mesh → Graph slab return also passed in the same desktop pack.

## HC-20 Integrated scientific evidence and qualification

Guided Mesh previews show signed volume for one closed, consistently wound indexed shell. Open, ambiguous and multi-shell previews withhold this quantity. This measurement requires a separate Solid validity check for intersections and containment. A translated, scaled cap fixture has no oriented volume before repair and returns `24 × scale³` after the cap. A conforming split compares both directions using vertices and centroids within each parent and its children. The oblique Float32 fixture measures midpoint roundoff. A second fixture reproduces one reversed child even though the indexed topology checks are clean. The preview blocks saving that split.

The authored ODE uses `x(0) = 1`, state bounds from the saved graph, and `r = −0.25, 0, 0.25`. The root table shows none, one double root with zero slope, and the unstable `−0.5` and stable `+0.5` roots respectively. At `r = 0`, the exact IVP solution `x(t) = 1/(1+t)` reaches `x = 0.5` at `t = 1`. The ODE Lab checks the falling event and excludes it in rising-only mode. A held reply from the old parameter interval previously discarded the current result. The guarded worker now retains the refreshed `[-0.75, 0.75]` interval and its roots. The preceding renderer failed this control in `hc20-stale-control.log`, and the guarded renderer passed in `hc20-accepted-desktop.{log,json}`. The capped Helix checks `κ = 1/1.04`, 2,328 triangles and no indexed boundary. Its exact Graph row returns to face 1176 and either of the source stations `49 × 10π/96` and `50 × 10π/96`.

The earlier PR head `998bc5623` had three hosted failures. The quarter-point test now uses a non-polynomial denominator so the quarter probe observes the invalid point instead of deferring to algebraic exclusion. The generated kernel inventory now includes `M3DMeshFaceStations`. The Windows Geometry Add Object screenshot was refreshed after reproducing the `310 × 685` versus `310 × 647` mismatch locally and comparing the displayed cards and controls. The Geometry baseline then passed without snapshot update mode.

Graph now opens its checked linked profile in the Kernel Lab Notebook. The Notebook shows the source revision, units, selected row, row and gap totals and paired values. Its download carries the original full-resolution rows and selection. Chromium compares the Notebook JSON to the Graph JSON while offline, obtaining two complete 97-row Helix series in each locale. Electron sends the Helix Mesh quality bin to Notebook and returns through Graph to the same face and Curve station. Receipts are `test-results/hc20-notebook-web.{log,json}` and `test-results/hc20-notebook-desktop.{log,json}`.

The hosted Unified Projects and Build and Worker Smoke jobs on `a66b8eca1` both failed `projectDependencyRefresh.test.ts:88` after the critical-point version change. The adapter now accepts the current algorithm version alongside the historical versions. The existing Project test recomputes at the recorded bounds, tolerance and evaluation budget while retaining the historical evidence. The focused run passed 33 tests in `test-results/hc20-pr-projects-local.log`. The complete local Project contracts passed 566 and 105 tests plus the portable mobile fixture TypeScript check in `test-results/hc20-pr-project-contracts.log`.

`git fetch origin main` returned `a08fbdb75cf2db065cddcd1d1551783e7c9b7afd`, already an ancestor through the prior Astra merge. The convergence case remains unstaged at Git blob `d3ae9cc55e4e8f9261d3529e6d8a5fea7868cc52`. Prior performance and benchmark measurements were reused. The local MCP handled targeted retrieval and a bounded review of refinement measurement. Source checks and test output establish the receipts.

| Targeted gate | Result | Receipt under `test-results/` |
|---|---|---|
| Production core and web builds | Exit 0 on source commit `644131e43`, with existing chunk warnings | `hc20-release-core.log`, `hc20-release-web-build.log` |
| Source TypeScript | Exit 0 across scientific, Node, renderer and Electron tests, plus the renderer and Graph/browser rechecks | `hc20-final-typecheck.log`, `hc20-resume-typecheck.log`, `hc20-notebook-typecheck.log` |
| Native Mesh, Graph solver and sampler, linked profile units | 73 passed across 6 suites | `hc20-focus.log` |
| Kernel dependency boundaries | Exit 0, 3,708 modules and 11,061 dependencies | `hc20-final-boundaries.log` |
| Source-build Electron final integration | 4 passed on `644131e43`. Includes the delayed ODE worker, the preserved convergence test, repaired-route cold pointer return and Helix Notebook round trip. | `hc20-release-desktop.{log,json}` |
| Source-build Electron checkpoint coverage | 11 distinct cases across the checkpoints and final integration, including both updated Mesh repairs, the crossing offset and Geometry gallery baseline. | `hc20-desktop.{log,json}`, `hc20-visual-offset.{log,json}`, `hc20-mesh-evidence.{log,json}` and the final receipts above |
| Chromium en-US/UTC and pl-PL/Auckland | 4 passed on the final web build. Both locales transfer and export the offline Helix profile and evaluate the indexed face's two stations in the native notebook. | `hc20-release-web.{log,json}` |
| Native language inventory | Generator and comparison check exit 0. Only the indexed face command row changed. | `hc20-inventory.log` |

### Native gaps still open

The AP matrix remains the acceptance ledger. Open product scope includes unified provenance across all operations, a broader Mesh repair issue navigator and qualified simplification, standalone Notebook profile recovery, comparative repaired-route Graph series and reverse selection, and full cross-module preview and report recovery. Wider numerical references, Curves viewer interactions, and frame timing remain local qualification gaps. The six baseline performance workloads and the paired topology measurement remain the prior receipts.

### External and release gates

Signed installer, physical devices, interactive native file selection, independent scientific release review and live Sage, Wolfram and VTK checks were not run in HC-20. The prior source-build CGAL geodesic receipt remains narrowly applicable to its fixture. Hosted checks on the pushed revision are tracked in draft PR #287. Pending hosted results and open AP obligations preclude release sign-off.

## HC-21 Unified guided scientific provenance

Guided Mesh, Graph and Curves reports retain their existing fields and add a normalized native `AnalysisResultEnvelope`. Evidence records the input generation or snapshot fingerprint, coordinate frame, units, numerical precision, applied tolerances, work limits, coverage and warnings. The raw report and its envelope are checked together. Offline reads describe an archival snapshot. A supplied current source is compared across identity, revision and content fingerprint.

The focused regressions pass JSON round trips, reject changed details and authority, and distinguish a current source from a same-count changed source. Electron downloaded the Graph pole, semicubical-cusp Curve and checked Mesh reports. The initial renderer runs exposed incorrect Curve bounds names and missing numerical precision. Both were corrected. The three downloads were reached in `test-results/hc21-hc25-desktop.{log,json}` before the case moved on to the later HC-27 archive controls.

## HC-22 Feature-preserving planar Mesh simplification

Guided Mesh can replace the three triangles at one selected interior vertex with their rim triangle. The worker checks one closed consistently wound vertex link, local coplanarity at a relative tolerance of `64 × Number.EPSILON`, strictly interior barycentric coordinates, and affine UVs and supplied normals in the stored Float32 representation. The output preserves the original rim and neighboring crease, records all three original face ordinals and participates in the existing detached Geometry undo. Folded patches, open vertex links and changed attributes fail closed.

The model tests check the separate neighboring face, area, Euler characteristic, UVs, normals and invalid cases. Electron imports a three-triangle OBJ, reduces it to one triangle, saves the detached copy and undoes the Geometry save in `test-results/hc21-hc25-desktop.{log,json}`.

## HC-23 Numerical scale and convergence

The local branch and draft PR resumed from `7108beb33`, which already contains `a66b8eca1`. Fetched main at `a08fbdb75cf2db065cddcd1d1551783e7c9b7afd`, already an ancestor. The unstaged convergence test retains blob `d3ae9cc55e4e8f9261d3529e6d8a5fea7868cc52`.

The previous Frenet check compared the unnormalized derivative cross-product magnitude to a curvature threshold. A Helix at scale `1e-6` lost its frame while otherwise identical unit and large-scale Helices retained theirs. The native evaluator now takes the cross product of normalized derivative directions and applies an angular conditioning check separately from the curvature cutoff. The analytic Helix uses scales `1e-6`, `1`, and `1e6`, checking curvature, signed torsion, radius and the expected chord-length error reduction between 32 and 128 intervals. Mesh shell and slab volumes agree with the translated `24 × scale³` box at three dyadic scales. Graph verifies both integrals of a translated quadratic at the same three gains.

The negative control failed only for the small Helix in `test-results/hc23-scale-control.log`. The corrected run passed 30/30 across four suites in `test-results/hc23-qualified-unit.log`. The native Math3D language adapter also consumes the normalized binormal. `nativeCurveCommands.test.ts` uses a language-authored Helix at scale `1e-6` and verifies `5 × 10⁵` for both curvature and torsion. The combined run passed 77/77 in `test-results/hc28-focused.log`. These are numerical reference checks. The warmed HC-06 timing receipts were reused.

## HC-24 Graph to Kernel Lab

Kernel Lab can open a downloaded linked Graph profile from a fresh workspace. `profileEvidenceArchive.ts` verifies the packet, bounded row data, original table checksums and IDs, shared station grid, gap masks and the exact saved selection. New exports include a packet checksum. Previous v1 exports remain readable if their recorded tables and selection verify. Imported evidence displays as an offline snapshot. `linkedStudyEvidence.spec.ts` reopens a 97-row pair after reload with the network disabled, verifies its selected row, rejects a changed table and retains the previous report. It also checks the recorded Mesh face lookup in the native Notebook. The production Chromium run passed 4/4 across en-US/UTC and pl-PL/Auckland in `test-results/hc28-web.{log,json}`.

## HC-25 Repaired-route Graph comparison and reverse selection

When a selected tube repair is accepted, the existing repair evidence can retain up to 2,048 samples of the previous wall peak on its original physical arc-length grid. Graph publishes the before and repaired series together and links the repaired series to the exact source revision, preview recipe and face mapping. `Show station in Graph` updates an existing linked selection using the same wall, exact station distance and representative triangle. The unit test covers different arc-length grids, an exact row, a stale source and undo. `professional-repaired-route.spec.ts` passes the repaired inner-wall workflow through Graph, changes the station in the Mesh preview, then selects the same existing Graph row and returns to the precise triangle. Receipt: `test-results/hc28-desktop.log`.

## HC-26 Curves inspection and viewer interoperability

Guided Curves offers `Inspect station in Curves` and `Inspect vertex in Curves`. Both transfer a normalized position to the native Analysis probe. The Electron evidence journey selects station 72 of 96 on the semicubical cusp and verifies `0.75` in the full workspace before continuing to Mesh. Receipt: `test-results/hc28-desktop.log`. Undo and offset construction across additional Curve representations remain under AP-17.

## HC-27 Guided report recovery

The Kernel Lab Guided report archive verifies a standalone Guided export from Mesh, Graph or Curves and displays its recorded algorithm, warning and source revision. It can download the archive as originally read and retains the prior valid snapshot after an invalid file. `professional-evidence.spec.ts` downloads all three native study reports. After reloading Electron, it opens the cusp report, checks the archival evidence and rejects a same-shape changed length. The desktop case passed in `test-results/hc28-desktop.log`. In-progress Project previews and paired cross-module reports remain wider acceptance items under AP-22.

## HC-28 Viewport performance and final qualification

`professional-viewport.spec.ts` imports a deterministic indexed OBJ sheet with 25,281 vertices and 49,928 faces. On the local Windows Electron source build, the interval from opening Guided Mesh through its current quality result yielded 88 animation-frame intervals over 2,728.6 ms. The median was 16.7 ms, p95 was 83.4 ms and the longest interval was 250 ms. Raw intervals are attached to `test-results/hc28-viewport.json`. This single run records stalls as well as frame delivery. Qualification for a stable frame budget needs a repeated run on a controlled system. Prior HC-06 and HC-14 benchmarks were reused.

The 100,352-face import uncovered a source mismatch. Guided Mesh previously treated a 1,152-face display proxy as the active scientific input under the original filename. It now displays both counts, prevents the worker and report from running on the display proxy, and keeps the full Mesh route available. The Full Diagnostics comparison measured 50,625 vertices, 100,352 faces and 896 boundary edges on the retained original source. Opening Full Analysis through the completed topology comparison yielded 128 frame intervals over 2,297.4 ms, with a 16.7 ms median, 16.8 ms p95 and 116.8 ms maximum. The two captures represent different operations and workloads. Full receipt in `test-results/hc28-final-desktop.json`.

| Local gate | Result |
|---|---|
| Focused studies, Curves and native language units | 572 passed across 66 files in `hc28-scientific-regression.log`. |
| Production core and web | Both builds exited successfully with the existing chunk warnings. Desktop identifies its base as `84cef82a2` with the working proxy guard. See `hc28-proxy-core.log` and `hc28-proxy-web.log`. |
| Final Electron workflows | 6 passed, including the preserved convergence case, repaired-route comparison, analytic Helix sweep, planar Mesh simplification, Guided evidence recovery and Full Mesh diagnostics. See `hc28-final-desktop.{log,json}`. |
| Final Chromium workflows | 4 passed across both locales. See `hc28-final-web.{log,json}`. |
| Source TypeScript and dependency boundaries | Full no-emit command passed during HC-28. The boundary check found zero violations across 3,714 modules and 11,076 dependencies in `hc28-boundaries.log`. |

Receipt paths are relative to `test-results/`. Local Qwen retrieved targeted source and reviewed the proxy measurement guard. The installed Codex CLI reported ChatGPT authentication. The active model variant was not independently verified.

### Native gaps still open after HC-28

- AP-05–07 retain complex repair navigation, broader feature-aware remeshing and numerical coverage by field and representation.
- AP-09–13 retain wider authored Graph branch and multi-axis evidence and independent-grid comparison report pairing.
- AP-17–22 retain Curves edit and undo coverage across representations, reverse viewport inspection, broader command parity, route clearance and camera evidence, and full Project pending-preview and paired-report recovery.
- AP-23–24 retain comparative viewport measurements and final independent scientific review. See the matrix for the remaining acceptance conditions on each partial row.

### External and release evidence for this revision

Signed installer, physical devices, interactive native file dialogs and live optional provider parity were not run locally in HC-21–HC-28. Earlier installed-helper CGAL evidence remains specific to its geodesic fixture. Hosted and local results have separate receipts. PR #287 was still draft at the HC-28 checkpoint.

## PR #287 interim integration milestone

The `web` and Graph `software-acceptance` jobs failed on `7108beb33`. The former reproduced a Geometry Box refinement with 16 triangles and no enclosed volume. The latter stopped at `Stale preview asset: damped-wave.svg` before its browser and desktop packs. Main was fetched again at `a08fbdb75cf2db065cddcd1d1551783e7c9b7afd` and was already an ancestor.

The Geometry refinement uses exact welded position identities to find adjacent physical edges and separate chart indices to interpolate UVs. The UV-bearing Box control failed with 16 faces before the fix. The corrected branch has 18 faces, a closed consistently wound surface with unchanged area and signed volume, valid child orientation, and bidirectional drift below `32 × Number.EPSILON` on that fixture. The existing Guided Mesh split-chart test retains its original five-face result. The focused run passed 47/47 and the broader scientific regression passed 573/573 in `test-results/pr287-mesh-regression.log` and `test-results/pr287-scientific-unit-final.log`.

The viewer-study browser tests scope the `All studies` action to its active panel and read the numerical route length with units. The generated Damped wave SVG and PNG are recorded in the manifest with 451 samples. The generator and verification commands both completed successfully and verified all 26 preview pairs. The separate Graph gallery typecheck exposed a DOM and Node timer mismatch in `ParamSurfaceViewer`; the browser timeout handle now has its actual numeric type.

All 23 `viewer-study.spec.ts` cases passed on the production web build, including the cold Box preview, unapplied edit recovery and exact triangle return cases. The full Graph desktop pack passed 47/47, with 976 desktop Graph unit tests, 425 mobile model tests and 62 gallery unit tests also passing. Both production builds, the source and mobile TypeScript gates, the gallery and parity TypeScript configurations, and the dependency boundary check passed. The native parity corpus returned the same digest in both configured timezones. See `test-results/pr287-viewer-study.{log,json}`, `pr287-graph-desktop.log`, `pr287-graph-parity-unit.log` and the matching build and typecheck logs.

The Analysis summary uses the physical edge incidence and labels the separate display vertex count. The final production B47/B52 run passed 2/2 and asserts zero physical boundary edges alongside the 18 faces and preserved volume. The final source-built Electron integration passed 5/5, including the unchanged convergence case. Chromium passed the gallery, native Notebook, offline profile and numerical worker parity cases in each locale. Receipts under `test-results/` include `pr287-viewer-boundary.{log,json}`, `pr287-astra-desktop.{log,json}`, `pr287-graph-web.log` and `pr287-graph-web-polish.{log,json}`.

This checkpoint is an intermediate software integration milestone. The remaining partial AP rows retain their open product requirements. Release and external platform evidence remain separate, including installer, physical devices, interactive OS file dialogs and optional provider parity.

## HC-29 Surface solver scale and conditioning

The follow-up branch `astra/professional-followup-20261228` started at the PR #287 merge `71e9e7f11`, matching the local `origin/main` ref. The pre-existing unstaged Electron case retains blob `d3ae9cc55e4e8f9261d3529e6d8a5fea7868cc52`. Local repository intelligence confirmed 5,834 indexed files and 19,843 chunks in this checkout. Its targeted searches, bounded analysis and log summary were checked against the source and Vitest output. The installed CLI reported ChatGPT authentication. The active model variant and usage are unverified.

The native surface PCG iteration now normalizes the free residual before forming quadratic dot products. The final solution uses the original units and its residual is recalculated with the original operator and pins. The heat-distance triangle at scale 2⁻²⁸⁰ previously failed at the first preconditioned dot product. The analytic estimate divided by scale now matches 1/√2 across four scales to 10 decimal places with residuals below 10⁻⁹. Guided Mesh also reproduces the normalized heat convergence sequence on translated Float32 squares at three scales, with edge distance 2 and chord √2 in normalized units. These checks cover arithmetic scaling on the fixtures. The existing subdivision sequence still measures a fixed triangulated surface.

The focused Mesh distance, discrete surface, harmonic, path and study model run passed 41 tests across five files. AP-02 and AP-07 retain wider field and representation qualification.

## HC-30 Guided topology issue navigation

Guided Mesh lists bounded examples for nonmanifold edges and vertices, winding conflicts, boundary loops and chains, duplicate faces and degenerate faces. It shows category totals, highlights the selected original face and related edge or loop, and opens an existing repair for eligible findings. The selected edge is checked against the exact index buffer before a three-face removal or cap. Duplicate cleanup retains the first triangle of each same-winding group, records every retained face ordinal and refuses opposite-winding duplicates. All previews keep the original and retain the established detached save and winding checks.

The focused study and topology run passed 35 tests across three files. The Electron repair case now exercises the navigator to select both a rejected and an accepted removal, then uses Geometry undo and redo. Electron qualification is reserved for the integration build. This covers a scoped AP-05 and AP-08 workflow.

## HC-31 Feature-preserving planar remeshing

The existing Guided planar simplification accepts a consistently wound interior fan of 3–12 triangles with a strictly convex rim. It compares rim-anchored triangulations by minimum angle and excludes diagonals already used elsewhere in the mesh. It verifies local coplanarity and affine UVs and supplied normals, retains the rim and adjacent faces, and records the complete source and replacement face groups. The preview measures bidirectional distance at patch vertices and triangle centroids.

The four-face fixture reduces to two faces and preserves its adjacent crease, Euler characteristic, boundary, area and UVs. The minimum angle increases and each sampled drift is below 10⁻¹² scene units. The focused run passed 38 tests across two files. AP-06 remains partial for general nonplanar remeshing and larger feature networks.

## HC-32 Graph interval branches

The Function Inspector now incorporates off-grid coverage warnings from the critical-point scan when partitioning monotonicity and convexity. Disjoint suspect neighborhoods leave the intervening branch available, and a work-limited scan withholds branch evidence where coverage is unresolved. A classified interval can open the existing region integrator with the same bounds and return through the inspector's analysis history.

The authored tangent fixture has no undefined grid samples and still isolates both poles, retaining the intervening sampled branches. A deliberately exhausted critical-point budget exposes a whole-range gap. The interval, critical-point, Function Inspector and Guided Graph packs passed 35 tests. The classifications remain numerical and AP-09–AP-11 retain wider multi-axis and provider qualification.

## HC-33 Route comparison and reverse Graph selection

The before/after route table shows physical and relative station coordinates with signed changes. Reverse selection resolves the picked preview triangle through its parent to the actual inner or outer wall, regardless of the visible wall profile. A cap has no wall station. A valid row represents the sampled peak face for that exact station and wall. The viewer states that correspondence before opening Graph.

The study profile pack passed eight tests. The reverse fixture selects a non-peak outer triangle and resolves the exact existing peak row. It also checks the inner wall, cap exclusion, gaps, stale generations and comparison undo. The Electron journey now checks the reported length change. AP-20 retains continuous clearance and the wider viewport matrix.

## HC-34 Curves editing and viewer probe interoperability

The spline preset editor retains its in-session undo and redo with the owning native adapter when Definition unmounts. Reopening Definition checks the saved history against the current spline shape. A Smooth Curves study evaluates an incoming off-grid parameter separately, puts its marker in the viewport, and allows return to the exact full Analysis probe. The exported station grid and field integration still use the chosen fixed sampling grid. Recorded paths can also return to the Full probe while keeping Guided measurements on original vertices.

The Curves study, spline and distance trim run passed 21 tests across three files. The added analytic probes verify actual coordinates and curvature between stations and refuse an excluded endpoint. The desktop scenarios now exercise a 0.731 round trip and undo/redo after leaving the spline editor. Project-wide editing history for arbitrary authoring operations remains broader than this preset workflow.

## HC-35 Native Mesh distance command and Guided evidence

`M3DMeshDistance[positions, indices, {source, target, timeFactor}]` and Guided Mesh now publish the same solver qualification. It records the boundary and gauge, binary64 precision, coordinate units, residual and heat-mass acceptance limits, gradient floor and iteration cap. Guided convergence retains the mesh checksum, actual iterations and used or masked gradient counts per level. Failed heat calculations retain the reason alongside available edge evidence.

The focused unit command passed 14 tests across three files, including equality of the native command and Guided result for identical indexed inputs. The separate bundled CLI passed the right-triangle receipt under `test-results/hc35-cli/`. Its evidence carries the same qualification and both residuals satisfy the recorded limit. The wider AP-19 command and provider matrix remains open.

## HC-36 Project and comparative report recovery

New repaired-route comparisons retain the original table reference and source generation on the repaired series. The Graph document and command replay carry both independent physical station grids. JSON and CSV exports include the historical rows and their gaps. Kernel Lab verifies the historical table separately and lists it as a historical grid. The repaired row keeps its own exact selection and a missing prior table withholds the paired export. Existing single-grid profile archives remain readable.

The focused persistence and study profile run passed 15 tests across three files. The normalized Graph document and freshly restored tables recover a four-row historical grid and three-row repaired grid with the original repaired face selection. The reader rejects missing or changed history. The updated Electron route journey checks the comparison in Kernel Lab before and after a Project reopen. AP-13 and AP-22 retain the other cross-module preview and report combinations in the acceptance matrix.

## HC-37 Repeated viewport qualification

Four Electron workloads ran three times each using one Playwright worker and isolated application profiles after the other qualification runs finished. All 12 cases passed. Measurements use the source build at `836947128` on Windows build 26200, Intel Core i9-12900K, 127.75 GiB RAM, Node 24.19.0, Electron 39.2.6 and Playwright 1.58.2. The table shows the range across the three runs.

| Workload | Frame intervals per run | Elapsed time (ms) | p50 (ms) | p95 (ms) | Longest interval (ms) |
|---|---:|---:|---:|---:|---:|
| Guided Mesh opens and completes quality on 49,928 faces | 82–91 | 2,602–2,747 | 16.7 | 83.3–83.4 | 299.9 |
| Full Mesh opens and completes full indexed topology on 100,352 faces | 127–129 | 2,285–2,296 | 16.7 | 16.7–16.8 | 116.7 |
| Graph samples `sin(75*x)` and moves the probe six times | 28–31 | 484–532 | 16.7 | 16.7–16.8 | 16.8 |
| Curves samples the helix at 256 intervals and moves the station six times | 62–64 | 3,517–3,554 | 16.7 | 233.4–250.0 | 300.0 |

The two Mesh windows match the separately documented HC-28 operations. Their repeated p95 ranges include the prior single-run measurements. Curves recorded the largest sustained frame stalls during this run. Initial and trailing timing and renderer JavaScript heap readings are retained in the raw attachments. The heap counter returned identical before and after values within each run, so these captures provide no allocation or peak-memory result. This run establishes a repeatable local observation. Comparative speedup and an enforced frame budget remain open.

Receipts are `test-results/hc37-viewport.log`, `test-results/hc37-viewport.json` and `test-results/hc37-viewport-summary.json`.

## HC-38 Integration acceptance

The first broad desktop run found an original report key collision that removed solid findings during export and prevented archive verification. The report now retains its checked solid result alongside the scientific envelope. The run also caught a regression that changed the plotted station when switching tube walls. The wall chooser keeps the physical station, and reverse selection uses the wall of the picked triangle. The repaired-route Project test saves the mixed workspace to retain its Graph document. The Curves offset test now checks the reported coverage warning, and the Graph branch test targets the appropriate interval form in the Function Inspector.

The initial gallery run refreshed 28 pre-existing screenshot timestamps and changed four image files. All 56 gallery screenshot hashes and modification times were verified against the preserved PR #287 output after restoration. The gallery test now places captures in its Playwright result directory.

| Local qualification | Result | Receipt under `test-results/` |
|---|---|---|
| Production desktop and web builds | Both passed after the integration fixes at `836947128`. Vite reported existing large chunks. | `hc38-final-core.log`, `hc38-final-web-build.log` |
| Full source TypeScript | Passed after the integration fixes across scientific, Node, renderer and Electron test configurations. | `hc38-final-types.log` |
| Mesh, Graph and Curves unit packs | 63 Mesh, 978 Graph and 357 Curves tests passed. Pack totals overlap with other rows. | `hc38-test-mesh-analyze-v1-unit.log`, `hc38-test-graph2d-desktop-unit.log`, `hc38-test-curves-v1-unit.log` |
| Focused studies and native regressions | 248 passed across 21 files. After the integration fixes, the focused Mesh study, profile and report pack passed 37 tests. | `hc38-studies.log`, `hc38-integration-fixes.log` |
| Projects and boundaries | 566 and 105 tests passed, with portable mobile fixture TypeScript. The dependency check found zero violations across 3,714 modules and 11,080 dependencies. | `hc38-test-projects-contracts.log`, `hc38-check-kernel-boundaries.log` |
| Standalone native language CLI | 21 passed on a fresh isolated bundle, including the native distance qualification checks. | `hc38-final-cli.log` |
| Final Electron acceptance | 41 passed, including the separately unstaged convergence case and the mixed Project and standalone report reopening offline. | `hc38-final-desktop.{log,json}` |
| Production Geometry browser acceptance | 23 viewer and Project cases passed. The four affected B48–B49 and B55 cases passed again after rebuilding the web client. | `hc38-viewer-web.{log,json}`, `hc38-final-viewer-web.{log,json}` |
| Final Graph and Notebook browser acceptance | Six passed across en-US/UTC and pl-PL/Auckland. Both locales verified gallery worker geometry, standalone offline profiles and the native station lookup. | `hc38-final-graph-web.{log,json}` |
| Repeated viewport qualification | All 12 cases passed. The frame intervals also record Guided Mesh and Curves stalls. | `hc37-viewport.{log,json}`, `hc37-viewport-summary.json` |

The local session reported `gpt-6.2-sol` with `high` reasoning effort. The installed CLI verified ChatGPT authentication. Local Qwen used the existing index for targeted search and bounded analysis and summarized test logs. Token and cost receipts are unavailable. The integration branch remains local, with a single PR draft in `test-results/hc38-integration-pr.md`.

## HC-39 Windows language registry test

The live language catalog previously executed every example inside one Vitest test and shared its timeout. Each of the 146 executable descriptors now has a named case and its own default timeout. The numeric result and validation assertions run separately. No registry entries, commands, timeout configuration or scientific results changed.

The original aggregate test passed locally on Windows, so the reported timeout was not reproduced in this environment. The revised registry pack passed all 149 cases and the targeted language and Curves study pack passed 172 cases. Receipts under `test-results/` are `hc39-language-control.log`, `hc39-language-registry.{log,json}` and `hc39-hc40-targeted-unit.log`.

## HC-40 Guided Curves viewport

The 256-interval helix control confirmed that probing replaced the canvas. A Windows Electron CPU profile around station moves recorded 2,951 ms of elapsed time, including approximately 319 ms sampled in `getProgramInfoLog`, 58 ms in `getContext` and 28 ms in `loseContext`. The scene effect was creating a new WebGL renderer and controls on each probe change. Guided Curves also rebuilt static frame, singularity and comb arrays on those changes.

Guided Curves now retains those static arrays. The viewport updates its marker, directions and osculating circle in place, keeping the canvas and camera through station changes. Explicit Fit includes the current probe and frame arrows. A second capture exposed work in the Full workspace behind the modal. Station moves now update local Guided state. Closing, browsing studies or handing off to another workspace transfers the exact normalized probe through the existing native selection path when the source and incoming probe still match. The sampled grid, differential fields, arc integrals and report values use the existing calculations.

Three runs of the same Windows Electron workload tracked the source and grid changes through six station moves. The median p95 frame interval fell from 250.1 ms to 133.3 ms (47%). The median elapsed time fell from 3,593.1 ms to 1,581.5 ms (56%). The final p95 range was 116.7–133.3 ms and the longest final interval was 300 ms. A separate profile around only the station sequence took 977 ms and recorded zero direct samples in the three WebGL functions named above. Both the Guided and Full workspace canvases survived all station moves in the final runs. The baseline replaced the Guided canvas and the intermediate build still replaced the Full canvas.

Receipts under `test-results/` are `hc40-curves-baseline.{log,json}`, `hc40-curves-baseline-profile.{log,json}`, `hc40-curves-final.{log,json}`, `hc40-curves-final-profile.{log,json}` and `hc40-curves-summary.json`.

## HC-41 Targeted integration regressions

Seven Windows Electron cases passed against the rebuilt production renderer. They covered cusp masking and an exact Guided-to-Full probe transfer, native evidence export, Curves-to-Graph station transfer, swept Mesh handoff and section return, revision-safe result cards, Geometry and Surface curve round trips, and spline undo. The Curves unit pack passed 356 tests across 50 files and the full source TypeScript gate passed. Receipts under `test-results/` include `hc41-final-curves-desktop.{log,json}`, `hc41-curve-unit.log`, `hc41-final-typecheck.log` and `hc40-final-renderer-build.log`.

## HC-42 Integration baseline

PR #288's first Windows renderer job passed the 149 registry tests and failed the aggregate viewer replay at the five-second default limit. Commit `96965bd8d` split the replay by study and stage while keeping its assertions. The local Windows replay passed 166 viewer cases and 149 registry cases. The new hosted renderer-unit step passed on the same head. The local receipt is `test-results/hc42-local-replay.log`.

## HC-43 Curved Mesh references

Three radius-two icosphere levels converge toward independent references for area, volume, mean curvature and Gaussian curvature. At 1,280 faces the relative area and volume errors are 0.476% and 0.861%. The normalized mean and Gaussian curvature mean absolute errors are 0.476% and 0.535% in the renderer and 0.414% and 0.479% in the native area-weighted field. At the 80-face level the renderer admits 12 of 42 vertex estimates. All vertex estimates pass the renderer mask at the 320- and 1,280-face levels. The test records the mask alongside convergence and enforces final errors below 0.6% for area, 1% for volume, 0.6% for both mean fields, and 0.7% for renderer Gaussian and 0.6% for native Gaussian.

The torus checks analytic area, volume and signed inner and outer fields at three translated power-of-two scales. The test uses 1% area and 2% volume tolerances, absolute tolerances of 0.02 and 0.04 for normalized mean and Gaussian curvature, and agreement to five decimal places across scales. At each of three native sliver scales, a relative altitude of 2×10⁻¹² produces a finite area with masked curvature and 2×10⁻¹⁴ fails the ill-conditioning guard. The HC-43/HC-44 focused Mesh run passed 58 tests. AP-02, AP-04 and AP-07 retain broader fixture coverage.

## HC-44 Bounded nonplanar repair and remeshing

Guided Mesh can opt in to a cap on an indexed rim with a strictly convex projection, at most 10% relative warp and cap triangle tilt of at most 45°. It uses the original vertices and UVs, checks winding and the full cap-to-source crossing budget, and blocks saving when coverage is incomplete or a separate tetrahedral obstacle crosses the cap. A four-edge fixture closes without modifying the source. Its two new faces have no original parent, while the ten original faces keep their ordinals.

Guided issue navigation can open the existing native split for a pinched vertex shared by two closed triangle fans. The second fan receives a coincident indexed vertex with the same UV and normal tuple. Both fans retain their face ordinals. Electron verifies the split and shallow cap through detached save, undo and redo. The expanded Mesh pack passed 63 tests, including open-fan rejection.

The Solid check can send a selected crossing shell into a detached repair preview. The source search must account for every finding as a crossing or overlap between that shell and a retained shell. The retained copy must pass its own complete Solid check. The unit fixture keeps the box and an unrelated shell, verifies physical volume, face lineage and reindexed vertex attributes, and rejects a disjoint selection and an exhausted budget. Electron verifies the Solid-to-repair path, detached save and undo.

Straight crease simplification replaces a vertex shared by two exactly planar convex sectors. It preserves the rim, straight crease, affine UVs and supplied affine normals. The 45° fixture replaces four triangles with two and preserves Euler characteristic, boundary, area and source lineage. Sampled drift in both directions is below 10⁻¹² scene units. Off-crease vertices, incompatible attributes, reused diagonals, insufficient topology and ambiguous cases are rejected. General intersection repair and arbitrary nonmanifold surgery remain open under AP-05 and AP-06.

## HC-45 Graph display and numerical coverage

Solid sampled strokes clip to both displayed axes after their independent linear or logarithmic transforms. Separate sampled segments and nonpositive log values leave gaps. Region evidence gives the two directional contributions to area only when both the signed and absolute estimates agree, and retains them on Project reopen. An off-grid pole, an excluded endpoint or an exhausted evaluation budget withholds the split.

The Differential Equations Lab applies the chosen evaluation limit to each solver and its event scan. It exposes cancellation and binds results to the current source, settings and attempt. The focused run passed 35 cases covering mixed-axis clipping, area partition and archival replay, solver budget and event truncation. AP-09–AP-11 remain partial for the wider Graph and provider matrix.

## HC-46 Native and Guided volume evidence

The `M3DClosedMeshVolume` command and Guided volume export share their numerical method, coordinate frame, precision, units and resolved slab count. An open shell preserves the withheld result in both interfaces. The native command payload and closed-mesh archive format remain compatible. The 165-case focused pack covers the shared command result, offline archive verification, Guided evidence and independent historical Graph tables. The standalone CLI reports volume 24 and 16 resolved slabs for the box and withholds the missing-face result. AP-03, AP-13, AP-19 and AP-22 retain other workflow pairings and external provider qualification.

## HC-47 Curve source history and sweep lifecycle

Authored formula and recorded vertex edits have in-session undo and redo across Scene and Analysis. Reapplying a prior shape creates a new revision and keeps the original workflow evidence. The preset spline editor retains its existing history. Edit history is scoped to the open Project session.

Guided sweeps with a portable evaluator use the same native mesh and station-binding calculation in a cancellable worker. The request keeps the captured source and settings, and superseded responses cannot publish a handoff. Callback-only evaluators retain their existing calculation path. Offset previews now check bounded contacts against their source and discard an unapplied preview when its source or controls change. Exact off-grid probe evaluation remains available. AP-17, AP-18 and AP-21 retain the wider representation and device matrix.

## HC-48 Paired clearance and camera recovery

Tube comparison records each variant's physical station grid, qualification and first recorded threshold alongside the sampled gap. The comparison plot annotates a threshold and the table can move both sections to that relative station. Project replay verifies the two independent records, including obstacle revisions, and accepts older checkpoints. Pending Mesh flow checkpoints now retain a valid field of view with the saved position, target and up direction. AP-20 and AP-22 retain broader cross-module and installed-platform recovery.

## HC-49 Guided viewport measurements

The Guided Mesh profile attributed roughly 375 ms of direct renderer samples to the loop that fingerprints the full mesh for volume sign evidence. The view requests that fingerprint only when Volume needs to compare live sign diagnostics. Exact fingerprint validation remains in the explicit Volume actions. The Curves viewer now retains its WebGL context and common line, frame and probe materials while rebuilding sampled geometry. The fixture checks canvas identity through a source change, a grid change and the station sequence. Mesh checks the canvas through a source-face selection.

The table gives medians across three Windows Electron runs per revision and workload. The before sets are reused from HC-37 for Mesh and HC-40 for Curves. The final captures used Windows build 26200, Intel Core i9-12900K, 127.75 GiB RAM, Node 24.19.0, Electron 39.2.6 and Playwright 1.58.2.

| Workload | p50 before → after (ms) | p95 before → after (ms) | Maximum interval before → after (ms) | Elapsed before → after (ms) |
|---|---:|---:|---:|---:|
| Guided Mesh opens and completes quality on 49,928 faces | 16.7 → 16.7 | 83.3 → 50.0 | 266.7 → 250.0 | 2,603.1 → 2,525.3 |
| Guided Curves opens a 256-interval helix grid and moves six stations | 16.7 → 16.7 | 133.3 → 99.9 | 299.9 → 199.9 | 1,581.5 → 1,314.9 |

Worst observed final intervals were 250.0 ms for Mesh and 200.0 ms for Curves. A renderer-only context reuse pass increased median Curves p95 to 150.0 ms. Retaining common materials reduced that figure to 99.9 ms. The final Curves profile recorded about 40 ms directly in `getProgramInfoLog` compared with 82 ms before, and zero direct context-loss samples compared with 8 ms before. The CDP captures retain JavaScript heap, backing storage, and garbage collection samples. Curves ended at 70.1 MB of JavaScript heap compared with 58.8 MB in the before profile, and Mesh ended at 213.7 MB compared with 237.3 MB. These are single snapshots around each operation. Peak memory, isolated worker CPU time and wider-platform frame budgets remain unqualified. The report retains existing worker cancellation and result checks.

The final Guided Mesh report recorded a 1,347.8 ms quality worker round trip on the same 49,928-face sheet in one diagnostic run. That elapsed time spans worker creation through result delivery. Receipts include `test-results/hc49-frame-comparison.json`, `hc49-mesh-after.{log,json}`, `hc49-curves-candidate.{log,json}`, `hc49-worker-timing.{log,json}` and the matching workload profiles. AP-08 and AP-23 remain partial.

## HC-50 Combined local qualification

| Gate | Local result | Receipts under `test-results/` |
|---|---|---|
| Production desktop and web | Both builds passed. The continuation rebuilt the desktop renderer in 1 min 41 s. Vite reported existing large chunks. | `hc50-candidate-build-core.log`, `hc50-candidate-build-web.log`, `hc50-resume-build-core.log` |
| TypeScript and Project contracts | Source and mobile type checks, 566 Project contract tests, 105 native storage and transfer tests, and portable mobile fixture TypeScript passed. The continuation reran the source gate after declaring the indexed output of face-component repair. | `hc50-candidate-types.log`, `hc50-final-mobile.log`, `hc50-final-projects.log`, `hc50-resume-types-final.log` |
| Scientific unit packs | 65 Mesh, 980 Graph, 358 Curves, and the 63-case focused Mesh repair pack passed. Totals overlap. | `hc50-mesh-unit.log`, `hc50-graph-unit.log`, `hc50-final-curves-unit.log`, `hc44-final-mesh.log` |
| Full renderer unit suite | 7,265 passed and 2 skipped across 1,058 files in 172.63 s at the initial combined checkpoint. | `hc50-candidate-full-renderer.log` |
| Mobile Graph models and native parity | 425 mobile model cases passed. The native Graph corpus produced the same digest in UTC and Pacific/Auckland. | `hc50-graph-mobile-unit.log`, `hc50-graph-parity.log` |
| Native CLI and dependency boundaries | Open and closed Mesh volume receipts matched. The dependency check reported zero violations across 3,715 modules and 11,091 dependencies. | `hc46-cli/verify.log`, `hc50-candidate-boundaries.log` |
| Windows Electron | 17 distinct scoped cases passed, including a separately qualified crossing-shell repair. | `hc50-final-desktop.{log,json}`, `hc50-candidate-desktop.{log,json}`, `hc50-candidate-pinched.{log,json}`, `hc50-resume-crossing-desktop.log` |
| Chromium and narrow layout | Four Geometry/Project cases and eight Graph/Notebook cases passed. The Graph parameter panel fits and remains editable at 360 × 640 in both locales. | `hc50-final-geometry-web.{log,json}`, `hc50-final-graph-web.{log,json}` |
| Physical phones and tablets, signed installer, live Wolfram/Sage/VTK | NOT_RUN for this local revision. | |

The initial combined qualification exposed a native TypeScript narrowing issue and an altered offset warning. The follow-up retained the existing self-contact parameter and archive text. The new pinched-vertex browser case passed after its nested locator was corrected.

### Hybrid harness measurements

The active rollout identifies `gpt-6.2-sol` with `high` reasoning effort. The local CLI confirmed ChatGPT authentication. Local MCP used Nomic Embed Text with 768-dimensional vectors for seven targeted retrievals. The existing repository index advanced from 5,834 files and 19,843 chunks to 5,841 files and 19,877 chunks during two bounded refresh requests. Both requests reached the MCP response timeout. The later status receipts confirm incremental progress.

Qwen Coder 7B reviewed the Mesh repair design, Curve request lifecycle and paired recovery. The Curve and recovery requests took 5.3 s and 11.2 s round trip. The MCP review response does not expose local token counts or inference timing. Two local Qwen Coder 1.5B classification requests reported 188 prompt tokens and 105 output tokens, with about 0.88 seconds of prompt evaluation and generation combined. These receipts report local inference separately from model loading.

At the local qualification checkpoint, 47 minutes after the request, the primary rollout recorded 63,546,899 input tokens, including 62,814,766 cached input tokens, and 109,141 output tokens since the prior checkpoint. Per-task execution and token shares are unavailable because implementation, tests and hosted checks overlapped. Local receipts are `test-results/hc43-hc50-primary-usage.jsonl`, `hc42-qwen-classification.json` and `hc50-qwen-classification.json`.

The delivery continuation verified `gpt-6.2-sol` at high reasoning effort and the installed CLI reported ChatGPT authentication. Eight minutes and 25 seconds into that continuation, the rollout recorded 6,051,802 input tokens, including 5,943,003 cached input tokens, and 16,633 output tokens. The snapshot is in `test-results/hc50-resume-primary-usage.json`. The first incremental index refresh processed 48 changed files without errors and advanced the index to 5,847 files and 19,906 chunks. One targeted retrieval returned five matches in about 119 seconds. A bounded Qwen Coder review examined the selected-shell repair. Source and regression checks verified the retained-solid validation and the reindexed attribute mapping. The MCP did not expose token counts or model-only inference time for that review.

| Scope | Measured local test duration | Receipt under `test-results/` |
|---|---:|---|
| HC-43 and HC-44 focused Mesh pack | 5.73 s | `hc44-final-mesh.log` |
| HC-45 focused Graph pack | 3.97 s | `hc45-graph.log` |
| HC-46 language and archive pack | 3.78 s | `hc46-evidence.log` |
| HC-47 held-sweep Electron case on the final renderer | 5.5 s | `hc50-candidate-desktop.log` |
| HC-48 tube and handoff pack | 11.59 s | `hc50-candidate-tube.log` |
| HC-49 repeated workload windows | Reported in the frame comparison above | `hc49-frame-comparison.json` |
| HC-50 Electron regression pack | 2.0 min | `hc50-final-desktop.log` |
| Delivery continuation Mesh and native volume unit pack | 63 passed in 5.75 s | `hc50-resume-mesh.log` |
| Delivery continuation crossing-shell Electron case | 1 passed in 6.1 s | `hc50-resume-crossing-desktop.log` |

## HC-51–HC-60 qualification

Branch `astra/professional-followup-3` started at `a3660dd822`, the merge of PR #289. The existing unstaged snapshot and professional-modules test remain in the checkout. The tests below use the Windows source build and local Chromium. Test packs overlap.

| Task | Qualified scope | Focused receipt under `test-results/` |
|---|---|---|
| HC-51 | Prolate spheroid and catenoid at three refinements and three binary coordinate scales each. Signed H, K and principal curvatures, boundary masks, Gauss–Bonnet, area and closed volume. | 24 passed in 6.85 s, `hc51-mesh.log` |
| HC-52 | Concave shallow caps with contact checks. Split two open fans with retained ordinals and attributes. Solid preview can remove the selected shell or keep it and remove its crossing neighbors. It requires a complete classification and a valid retained mesh. Electron exercised preview, detached save and undo and redo for the open fans. | 48 passed in 3.98 s, `hc52-mesh-repair.log`. The final model and Electron packs also cover the crossing choice. |
| HC-53 | Split long edges in a conforming pass on a folded patch and indexed cylinder. Test topology, face parents, UVs, per-vertex normals and sampled drift in both directions. | 42 passed in 5.94 s, `hc53-curved-remeshing.log` |
| HC-54 | Measure the three-function envelope on a shared x/y axis, retain branch-change brackets, and withhold area when an interval or budget is unresolved. The Full Inspector transfers the result into Graph Report. The ODE Lab supports a bounded event count and existing cancellation and stale response handling. | 28 passed in 6.14 s, `hc54-graph.log`. Graph handoff passed in `hc60-desktop-route-retest.log`. |
| HC-55 | In-session scene spline undo and redo, multiple offset-contact warnings, exact physical chord probes and cancellable recorded sweeps. The divided-box fixture catches coincident center-plane stations. Retained sweep rings preserve their original parameter and sample index. Electron opens the resulting snapshot in Mesh. | 52 passed in 6.88 s, `hc55-curves.log`. 21 follow-up cases passed in 5.29 s, `hc55-box-final.log`. |
| HC-56 | The shared native `M3DMeshFaceCurvature[positions, indices, face]` operation uses binary32 geometry and zero-based triangular indices and face ordinal. CLI and Notebook exercise withheld boundary evidence with provenance and units. The CLI and focused model cases also verify a qualified interior face. Guided Mesh and Full Diagnostics use the same face qualification. | 174 passed in 7.07 s, `hc56-native-evidence-final.log`. CLI evidence in `hc56-language-cli/verify.log`. |
| HC-57 | The Geometry comparison checkpoint restores the requested measure and both physical clearance paths. Annotations distinguish exact samples from interpolation and Graph selects the nearest stored sample. Chromium replay covers the cold comparison, repaired tube archive and unapplied topology edits. | 46 passed in 9.12 s, `hc57-paired-replay.log`. Three Chromium cases passed in `hc60-kernel-web.log`. |
| HC-58 | Guided Mesh reuses completed quality for the same source. Curves redraws on demand, pauses the covered Full canvas and resumes it on return. Electron records actual draw calls and worker submissions. | `hc60-final-desktop.log` and the viewport receipts below. |
| HC-59 | A second touch changes held Graph placement into viewport pinch using the pinned viewport. Compact actions remain reachable on narrow displays and with large text. | 427 mobile unit cases passed in 20.53 s, `hc59-mobile-final.log`. Android Hermes bundle and mobile TypeScript passed. |
| HC-60 | Rebuilt production desktop and web, checked TypeScript and dependency boundaries, ran renderer, Project contracts, native storage and transfer, Electron and Chromium. | The combined receipts below identify the scope and remaining release checks. |

### AP reconciliation

AP-01 and AP-14–AP-16 retain their implemented status. AP-04 now meets its indexed topology and diagnostics gate with the existing degeneracy and Solid checks, the scaled and translated references, and the analytic and sentinel regressions in HC-51. AP-07 meets its native workbench gate with the plane/sphere references, signed saddle and spheroid convergence, curvature masks, existing linked geodesics and feature inspection. Optional live-provider comparisons are tracked independently.

| AP | Status | Remaining evidence after HC-51–HC-60 |
|---|---|---|
| 02 | PARTIAL | The new analytic figures extend the Mesh reference corpus. A consolidated timing and numeric receipt across all reference cases remains open. |
| 03, 19 | PARTIAL | Face-curvature parity extends the shared native evidence path. Broader GUI/native/Notebook coverage and live optional providers remain open. |
| 05, 06 | PARTIAL | General same-shell intersection surgery, strongly warped rims, and feature-preserving collapse and flips on curved neighborhoods remain open. The split preserves the supplied UVs and normals. Arbitrary external scalar fields need independent qualification. |
| 08, 23 | PARTIAL | Repeated Mesh and Curves measurements and renderer checks verify the scoped workloads. Frame stalls and broader platform coverage remain open. |
| 09–11 | PARTIAL | The shared-axis envelope and event budget are covered. Independent-axis region conversion, wider Guided authoring and additional ODE cancellation and source-change cases remain open. |
| 12, 24 | PARTIAL | Mobile layout and gesture units and Android app qualification are tracked below. Physical Android and iOS, signed installers and independent release review remain open. |
| 13, 20, 22 | PARTIAL | Cold Geometry comparison replay and pending Mesh recovery pass. Further report pairings, pending previews in other workspaces and native OS dialogs remain open. |
| 17, 18, 21 | PARTIAL | Recorded Curve station and sweep handoff pass. Broader recipe history and offset validation, sweep topology for tighter bends, and more cancellation and device workflows remain open. |

### Viewport measurements

Three repeats per row on the Windows Electron source build. Frame p50, p95 and elapsed time are medians across the repeats. The maximum is the worst individual frame. Process memory is the largest lifetime peak working set reported by Electron for any single process in the fixture, including startup. The raw per-process and per-window values are in `hc58-frame-comparison.json`.

| Workload | HC-49 p95 | HC-58 p50 | HC-58 p95 | Maximum | Median elapsed | Peak process working set |
|---|---:|---:|---:|---:|---:|---:|
| Guided Mesh opens and analyzes 49,928 faces | 50.0 ms | 16.7 ms | 50.0 ms | 250.1 ms | 2,531.6 ms | 781.0 MiB |
| Full Mesh analyzes 100,352 faces | — | 16.7 ms | 16.8 ms | 133.3 ms | 2,318.0 ms | 888.1 MiB |
| Guided Curves switches to a 256-interval helix grid and moves six stations | 99.9 ms | 16.7 ms | 116.6 ms | 116.7 ms | 916.0 ms | 432.4 MiB |

The Curves window finished about 30% sooner than HC-49 and the worst observed interval fell from 200.0 ms to 116.7 ms. The repeated p95 rose by about 17%, from 99.9 ms to 116.6 ms, across the shorter windows. The frame counts and full interval distributions are preserved in `hc58-curves-final-frames.json`. The interaction regression verifies that the idle and covered canvases stop submitting draws, a probe redraws the Guided canvas and returning to Full redraws the original Full canvas. AP-23 stays partial pending a p95 improvement and wider measurement.

### Combined checks and mobile delivery

| Gate | Result and receipt |
|---|---|
| Production desktop and web | Both builds passed. Final rebuilds completed Vite in 3m31s and 3m28s, with the existing large-chunk warnings. `hc60-final-desktop-build.log`, `hc60-final-web-build.log` |
| TypeScript and dependency boundaries | Source, Electron tests, mobile and portable fixture checks. Zero dependency violations in 3,715 modules at the combined checkpoint. `hc60-typescript.log`, `hc60-final-typescript.log`, `hc60-boundaries.log` |
| Renderer, Project contracts, native storage and CLI | 7,281 passed and 2 skipped on the combined source, 566 Project contracts and 105 native storage/transfer cases passed. The final targeted Mesh and Curve changes passed 55 cases. The native CLI suite passed 20. `hc60-final-renderer.log`, `hc60-contracts.log`, `hc60-final-scientific.log`, `hc60-final-native-cli.log` |
| Windows Electron and Chromium | Eleven distinct targeted Electron cases passed across the initial and follow-up checks, plus nine successful viewport workload repetitions and three final Curves repetitions. Eleven Chromium cases passed, including both Graph locales and the cold Geometry and Mesh recoveries. `hc60-desktop.log`, `hc60-desktop-route-retest.log`, `hc60-final-desktop.log`, `hc60-final-evidence.log`, `hc60-graph-web.log`, `hc60-kernel-web.log` |
| Android | Local TypeScript, 427 mobile unit cases and Hermes bundle export passed. PR #290's initial Android gate built and verified the internal APK and passed the Android 16 emulator smoke. `hc59-mobile-final.log`, `hc59-android-bundle.log`, [hosted receipt](https://github.com/expert10000/Math3D/actions/runs/52509013895) |
| iOS runner investigation | The PR #289 merge workflow's first attempt was cancelled before a hosted macOS runner acquired it. GitHub annotated runner-capacity constraints. Attempt 2 passed the unsigned build and smoke on both simulator configurations. [Hosted receipt](https://github.com/expert10000/Math3D/actions/runs/52408760820) |
| Live Sage | NOT_RUN locally. The initial PR #290 Graph and flagship workflows passed their scoped live Sage Docker jobs. This qualifies the covered examples. [Graph receipt](https://github.com/expert10000/Math3D/actions/runs/52509013887) |
| Physical Galaxy A56, other physical phones, signed installers, interactive native file dialogs and live Wolfram or VTK parity | NOT_RUN. `adb` reported no connected physical device. |

### Hybrid harness receipts

The rollout used `gpt-6.2-sol` with `high` reasoning effort. The local CLI confirmed ChatGPT authentication. No managed Agents API was used. At the local qualification checkpoint, 45 minutes and 40 seconds after the request, the rollout recorded 61,514,506 input tokens, including 60,911,614 cached input tokens, and 92,661 output tokens. The receipt is `hc51-hc60-primary-usage.json`. Test and build clocks are recorded above. Per-task model totals and exclusive implementation time are unavailable because edits, builds and tests overlapped.

Ten targeted MCP retrievals used Nomic Embed Text with 768-dimensional vectors. Measured round trips ranged from 2.7 s to 12.8 s. Qwen Coder 7B supplied two bounded MCP source reviews in 17.3 s and 22.8 s round trip. The MCP responses had no inference or token counters. A third bounded review through the same local Ollama model measured 1,496 prompt and 180 output tokens, 2.047 s of prompt evaluation and generation, and 6.019 s round trip. Twenty-one GPU samples reached 100% utilization and 7,105 MiB on the 12,288 MiB RTX 3080. The local Qwen Coder 1.5B classification and summary calls reported 155 prompt and 30 output tokens with 0.368 s of prompt evaluation and generation combined. The first classification returned an incorrect status for mixed evidence and was excluded from acceptance. Local receipts are `hc60-qwen-7b-review.json`, `hc51-qwen-classification.json` and `hc59-qwen-mobile-summary.json`.

The existing index advanced from 5,849 files and 19,912 chunks to 5,849 files and 19,918 chunks during two bounded MCP refreshes that reached the response timeout. Running the same incremental function directly processed 23 changed files without errors in 56.6 s. The next MCP status confirmed 5,861 files and 19,947 chunks. All 48 changed files within the configured size limit matched their indexed digests at that checkpoint. The receipt is `hc60-final-index.log`.

The first hosted Kernel web job detected the missing generated `M3DMeshFaceCurvature` entry. The follow-up regenerates the native command inventory and verifies it with `node tools/math/language/inventory.mjs --check`.

The next Kernel web run passed 146 cases and found a stale routed-tube locator. The test now checks the exact endpoint handoff and an interpolated location that opens the nearest stored Graph station. The corrected B35–B37 journey passed against the production web build in 41.3 s including startup. `hc60-ci-route-final.log`

## HC-61–HC-70 continuation

The existing Astra checkout has the qualified source tree merged by PR #290 at `ed30eb184`. Local changes in the Graph continuity snapshot and professional-modules Electron spec remain unstaged. The repository MCP identifies this checkout as `astra` with 5,861 files and 19,947 chunks at the starting checkpoint.

### HC-61 deterministic reference receipt

AP-02 is implemented. The native reference mode in `scripts/astra-professional-profile.ts` measures the AP charter fixtures with three warmups and 20 timed iterations. `test-results/hc61-references.json` records p50, p95, maximum, memory samples, analytical values, residuals, coverage and status. Reproduce with the existing profile bundle command and pass `--references` to the bundled script. This measures calculation time inside Node on the Windows host.

| Workload | p50 / p95 | Numeric qualification |
|---|---:|---|
| Box, open sheet, bow-tie | 0.524 / 0.813 ms, 0.073 / 0.134 ms, 0.083 / 0.104 ms | Box volume is exactly 24. Solid verification withholds volume on both open cases. |
| Sphere and torus | 1.530 / 2.994 ms, 9.870 / 14.236 ms | All 162 sphere and 2,048 torus vertices qualify for comparison. Mean absolute H/K errors were 0.01773/0.02131 and 0.001361/0.001017, respectively. Worst sphere errors exceed the declared pointwise tolerance. |
| Reciprocal, tangent, cusp and rapid oscillation | 6.215 / 9.908 ms, 7.488 / 9.328 ms, 3.155 / 4.076 ms, 31.762 / 39.408 ms | Pole intervals and work limits withhold integrals. The absolute-value cusp retains integral 2 and withholds its ordinary slope at zero. |
| Recorded line, circle, helix and cusp | 0.001 / 0.022 ms, 0.772 / 1.251 ms, 0.747 / 1.065 ms, 1.105 / 1.508 ms | Exact recorded length is 5. Sampled circle and helix length errors are 0.000631 and 0.000619. The cusp station withholds curvature. |

### HC-62–HC-69 scoped changes and measurements

| Batch | Change | Focused receipt under `test-results/` |
|---|---|---|
| HC-62 | Guided separates up to eight disjoint open or closed fans of the same kind in one preview. The copy preserves position, normal, UV and source-face identities for each fan. Branched and mixed links fail preview. | `hc62-mesh.log` passed 50 in 6.72 s. Electron saved the three-fan copy and undid and redid it in `hc62-hc64-electron.log`. |
| HC-63 | Two-edge adaptive refinement chooses the better minimum-angle diagonal on the rounded mesh. The skew fixture improved the minimum child angle from about 15.26° to 18.43° and preserved area and sampled drift in both directions. | `hc63-remeshing.log` passed 48 in 6.05 s. |
| HC-64 | Curves renders one line-segment batch per frame axis and one for the curvature comb. The Electron station regression requires fewer than 16 draw submissions for a probe move and checks the idle and covered canvases. | `hc62-hc64-electron.log` passed 3. `hc64-frame-comparison.json` records three repetitions of the HC-58 Curves fixture. |
| HC-65 | Pair regions distinguish sampled sign changes, contacts, endpoints and coincident samples. Graph reports and the Inspector retain the authored axes and units, including when both display axes use logarithmic scale. Pair-only settings now hash and save with the third function omitted. | `hc65-graph.log` passed 30 in 10.53 s. `hc65-narrowing.log` passed 18 after the TypeScript follow-up. `hc70-serialization-regressions.log` passed 18 across Graph report and Guided archive regression cases. |
| HC-66 | The interactive ODE Lab caps total evaluations across both solvers, event search and stiffness probes. The native API retains the per-pass policy for existing callers. Shared-cap tests cover 3, 512 and 12,000 evaluations. | `hc66-ode.log` passed 16 in 6.13 s. |
| HC-67 | Recorded sweep preflight catches reversals at authored stations between samples. Applying the same Curve definition preserves its revision and undo history. | `hc67-hc68-models.log` passed 37 in 8.20 s, including the subdivided-box section and a hidden recorded retrace. Electron qualified revision and undo/redo, held-sweep cancellation, and the recorded Mesh section round trip. |
| HC-68 | Kernel Lab exports and reopens two independent Guided reports with their own source revisions, settings, units, gaps and evidence. A failed validation leaves the existing archive available. The archive reads both historical Mesh worker-stage metadata and the current report label and worker stage. | `hc67-hc68-models.log` and `hc70-serialization-regressions.log` cover pair revalidation, legacy downloads and tamper rejection. |
| HC-69 | Mobile Graph distinguishes replacement and duplicate pointers and exposes expanded state for the More control. | `hc69-mobile-final.log` passed 428 in 46.50 s with two workers. Android Hermes export and mobile TypeScript passed in `hc69-android-bundle.log` and `hc69-mobile-typecheck.log`. |

HC-64 measured the same three runs of the 256-interval Guided Curves fixture. Median frame p50 was 16.7 ms and p95 was 116.6 ms, matching HC-58. The worst frame was 133.3 ms, median elapsed time was 1,011.5 ms, and the highest reported lifetime process peak working set was 433.4 MiB. HC-58 recorded 116.7 ms, 916.0 ms and 432.4 MiB for those three values. The draw submission count fell and p95 was unchanged on this fixture. AP-23 remains partial.

### HC-70 local qualification and CI

- Windows checkout `astra/professional-followup-3`, Node v24.19.0 and npm 11.14.0. The complete scientific, Node, renderer and Electron TypeScript command passed (`hc70-qualified-typescript.log`). The portable project contracts passed 566 tests, 105 native integration tests and portable fixture TypeScript (`hc70-contracts.log`). The native CLI passed 20 tests (`hc70-native-cli.log`). The dependency check reported zero violations across 3,715 modules and 11,098 dependencies (`hc70-boundaries.log`).
- The clean renderer run passed 7,289 tests with two skips in 230.22 s (`hc70-final-renderer.log`). An earlier run had compared elapsed time for identical Graph reports. Its assertions now check report identity, status and numerical rows.
- The first integrated Electron run passed seven cases and found two serialization defects. The Graph Report's absent third function had entered the source hash as `undefined`. A Mesh export placed its worker-stage identifier where the archive expected the UI label. Both paths gained regression coverage.
- The targeted Electron rerun passed the pair-only report, three-function envelope and paired archive workflows in 25.2 s (`hc70-qualified-electron.log`). Chromium passed three viewer journeys, including pending topology edit recovery, and six offline Graph and Mesh Notebook evidence cases across English and Polish locale settings (`hc70-kernel-web.log`, `hc70-graph-web.log`).
- The final desktop and web builds passed in 258.7 s and 235.4 s (`hc70-release-desktop-build.log`, `hc70-release-web-build.log`). Electron on the final desktop build passed the standalone download from a reopened Guided pair and both Graph keyboard cases, including 200% zoom in light and dark themes, in 19.8 s (`hc70-desktop-accepted.log`).
- PR #290 passed 21/21 workflows. The iOS job on the merged `ed30eb184` commit was cancelled before a hosted macOS runner acquired it, with a runner capacity annotation. The separately advanced `origin/main` at `b4c6f6039` had a Windows Source Smoke failure in the native language example test for `M3DSurfaceMeshStudy`. That run is on PR #291's merged source. HC-61–HC-70 qualify on the local continuation branch.
- Physical Android and iOS, Android installed-app acceptance, iOS simulator, signed installer, and live Wolfram, Sage and VTK comparison are **NOT_RUN**. ADB found no attached device or provisioned emulator. The Android Hermes result covers the export and bundling gate.
- The `astra` semantic MCP resolved to `C:\Math3D-Astra`. The incremental refresh indexed 31 tracked files in 19.697 s, reusing 41 embeddings and generating 121 new embeddings with zero errors. The follow-up status reported 5,861 files and 19,951 chunks. Semantic retrieval used `nomic-embed-text`, and bounded local reviews ran on `qwen2.5-coder:7b`. The latest archive review took 2.423 s and follow-up retrieval took 1.490 s. Primary token categories, per-call model token counts, task-level GPU utilization and API savings were unavailable in session receipts.

### AP reconciliation through HC-70

| AP | Status | Qualification and remaining evidence |
|---|---|---|
| 01, 02, 04, 07, 14–16 | IMPLEMENTED | Current traceability and reference evidence extend the previous qualified native work. |
| 03 | PARTIAL | Cross-module archive members validate their own evidence and retain full provenance. Automated live-source reconciliation across workbenches remains open. |
| 05, 06 | PARTIAL | Scoped repair, attribute mapping, adaptive quality and undo evidence improved. Same-shell intersection surgery, strongly warped rims, and feature-preserving collapse on curved patches remain open. |
| 08 | PARTIAL | Guided and Full Mesh worker and viewer evidence covers the tested 50k/100k tier. Simultaneous before/after presentation and broader interaction performance remain open. |
| 09, 10 | IMPLEMENTED | The native Graph fixtures cover poles, cusp and work-limited oscillation, authored coordinates on independently scaled views, derivative and integral references, and bounded branch and contact observation. |
| 11 | IMPLEMENTED | The native ODE and parameter tools qualify decay, the saddle-node, directional events, shared budget and cancellation on the tested paths. A dedicated live-provider ODE comparison remains NOT_RUN. |
| 12 | PARTIAL | Desktop keyboard focus and both themes at 200% zoom passed, alongside native logical layout, pointer replacement and toolbar operation. Physical mobile layout and screen-reader interaction remain open. |
| 13, 19 | PARTIAL | The independent report pair and shared native face-curvature CLI and Notebook routes are covered. Wider typed native-result replay and source-linked table parity remain open. |
| 17, 18, 21 | PARTIAL | Scene history, exact recorded probes, source-station sweep checks and handoff are qualified on the tested representations. Wider cold history, controller and device workflows, and tighter bend sweep qualification remain open. |
| 20, 22 | PARTIAL | Cold Geometry, route and native Mesh preview evidence remains linked. Further cross-workspace camera and pending-preview coverage remains open. |
| 23, 24 | PARTIAL | The viewport p95 target, independent release sign-off, physical devices, installers, and live Wolfram and VTK parity remain separate gates. |

## HC-71–HC-90 Native Scientific Workspaces

The [local integration ledger](ASTRA_NATIVE_SCIENTIFIC_PROGRESS.md) records the recovered Journey merge, implementation checkpoints, qualification and outstanding companion handoffs.
