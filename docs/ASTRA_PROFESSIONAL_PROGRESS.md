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
