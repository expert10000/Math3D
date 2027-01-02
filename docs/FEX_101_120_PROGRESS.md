# Field Explorer FEX-101–120

The local branch `astra/field-explorer-fex101-120` starts at `c4d915c71`.
The prior branch `astra/field-explorer-fex81-100` remains at that checkpoint
for HC Integration V3. Work began on 2 January 2027 at 11:42 CET in
`C:\Math3D-FieldExplorer`. This ledger covers local implementation and
qualification. HC owns the shared App and Journey shell.

## Baseline audit

The audit used the [professional plan](field-explorer-professional.md),
[scientific study catalogue](field-explorer-scientific-studies.md),
[SCI roadmap](scientific-field-explorer-roadmap.md),
[native integration contract](NATIVE_SCIENTIFIC_INTEGRATION.md),
[FEX-41–60](FEX_41_60_PROGRESS.md),
[FEX-61–80](FEX_61_80_PROGRESS.md), and
[FEX-81–100](FEX_81_100_PROGRESS.md). Existing native views already supported
single, split and quad, Project-bound camera and selection state, linked
scientific sources, and the Guided, Full and Native presentation modes.

The numerical baseline used the existing verified transfer reader and
tile cache, adaptive steady-field integration, temporal RK4 paths and
streaklines, finite-difference Jacobians and candidate classification,
separatrix promotion, bounded FTLE, and scalar and vector publication
figures. The changes here reuse those contracts. The original catalogue
continues as a separate roadmap.

## Milestones

| FEX | Native operation and evidence |
| --- | --- |
| 101 | The current dataset and generation lead the Sources column. Rendering and Project view presets use the contextual workspace toolstrip. The existing viewer, Inspector, keyboard panel controls and mode transitions remain the entry points. |
| 102 | The visualization pipeline exposes source-dependent glyphs, orthogonal slices, oriented sections, isosurfaces and trajectories. Focus an operation to inspect its inputs, readiness and recomputation action. Visibility controls change the main scene. Scalar verification remains on demand. |
| 103 | Vector color map, layer opacity and legend visibility live with the current view. Scalar ray transfer range and normalization reuse the existing data, symmetric, percentile and manual controls. Vector scale and sampling density keep their existing controls. Native invalid samples remain explicit gaps. |
| 104 | Named presets capture layout, camera, linked probe, clipping, view transforms, layers, display settings and a pinned temporal position. Exact vector and scalar source identities gate restoration. The portable Project reference test reopens the saved view and rejects an out-of-domain probe. |
| 105 | WebGL2 ray marching retains ordered transfer stops and adds optical opacity and optional gradient lighting. The shader estimates gradients in the displayed physical frame. Verified points and CPU slice fallbacks keep the original samples available. |
| 106 | Scalar textures at or above 4,096 admitted samples pack in a cancellable worker. A verified physical slice is available while it runs. GPU quality varies ray steps independently from the imported lattice. The inherited tiled vector path still verifies chunks and bounds its resident cache. Native IPC can finish in flight after cancellation, and the reduction withholds superseded output. |
| 107 | Draft, adaptive and configured ray-step policies separate interactive rendering from scientific data. Adaptive mode lowers steps while orbit controls move and restores configured steps after motion stops. |
| 108 | The volume Inspector shows the renderer reported by WebGL, active ray backend, drawing buffer, maximum 3D texture size, floating-point target availability, recent median frame intervals during motion and texture-byte estimates. Fallback displays its reason. |
| 109 | A trajectory lab inspects the accepted knots from existing seed, direction and termination controls. It reports physical position, path parameter, arc length, per-segment mean speed for time-parameterized paths and maximum estimated local error. Exact source-lattice selection gates native bundle probes. |
| 110 | Bounded candidate classification and existing separatrix geometry gain endpoint screening. The screen requires distinct classified saddles, a matching trajectory generation and a unique endpoint within each tolerance neighborhood. The independent field `(1−x²,y,−z)` checks the candidate and a stricter rejection. |
| 111 | Verified pathline playback pins an exact time and curve generation and reports residence inside the physical clip through the playhead. The calculation uses elapsed fractions of saved RK4 polyline intervals. Existing GF temporal interpolation and streakline analysis supply their own sampling contracts. |
| 112 | The study picker combines the existing rotation, magnetic, Lorenz and Gaussian heat models with frozen-phase double gyre, variable-amplitude ABC flow and a softened dipole. Analytic curl, divergence and symmetry checks use independent manufactured references. |
| 113 | Users select the reference from up to eight compatible sources. RMS vector differences and pair counts rank separately for each run. Physical sample cells link back to the Explorer and can be marked in the 3D view. |
| 114 | The dashboard maps coverage, mean speed, sample variance, standard deviation or interquartile range. The selected sample shows each run and its quartiles. Missing runs and insufficient variance samples are explicit. Run spread describes the supplied ensemble. |
| 115 | Verified import accepts legacy ASCII structured points and exactly uniform rectilinear grids with a single point vector array. Explicitly timed series of two to four matching lattices use the existing portable temporal contract. Round-trip tests cover an asymmetric lattice, exact frame times, native units, interpolation and rejection of a nonuniform lattice. |
| 116 | `prepareFieldWorkspaceHandoff` and `restoreFieldWorkspaceHandoff` are typed Field-owned return adapters for Graphs, Curves, Surfaces, Mesh, Volume and Kernel Lab. The Explorer exports and imports a bounded return selection. Matching Project, source revision, scalar generation and workspace checksum gate restoration. Existing native promotions continue to use their existing routes. |
| 117 | Native studies supply prepared fields, selectable parameter recipes, equations where provided, an analytic probe table and a reproducible reference export. Existing vortex, transport and nonlinear study tools remain in the native scene. |
| 118 | The scalar image companion now records ray quality, optical opacity and lighting. The source-pinned ensemble adds sample CSV and a JSON report with lineage. The existing figure outputs retain the high-resolution plate and viewport and transfer metadata. |
| 119 | Independent pack timings and byte counts cover 8³, 17³, 32³ and 64³ arrays. CPU reference coverage includes the inherited large tiled vector fixture. Hardware and software Electron evidence is recorded separately below. |
| 120 | Local build, type, unit, Chromium, Electron and portable Project evidence are recorded below with the tested scope. |

## Numerical and integration limits

- The scalar texture uses an explicitly reported 8-bit display intensity
  step, and interpolation uses the verified overview when the native
  loader returns one. Scientific sampling retains source precision.
  Device-process memory and texture-byte estimates measure different things.
- Residence follows the stored polyline with a fixed time-step contract.
  Endpoint proximity, bounded topology search, finite differences and
  cross-grid interpolation provide numerical evidence for their stated
  settings. The implementation supplies no certified error bounds.
- Ensemble mean, standard deviation and quantiles use the declared
  speed unit. Sample variance uses its square and coverage is a run count.
  The pairwise ranking reports contributing pairs along with RMS.
- Double gyre displays frozen forcing phases. Lorenz uses the existing
  autonomous system. The electric field study uses a softened potential
  and unit-mobility drift; the heat study uses the existing Gaussian
  free-space reference sampled in a bounded window.
- VTK ingress requires the original velocity units to match the selected
  length unit per second. VTK has no time metadata in this import profile,
  so the operator supplies each time in seconds. Descending, nonuniform,
  binary, XML, cell-centered and unstructured cases are outside this profile.
- Hosts can carry a return record beside their current Graph, Curves,
  Surfaces, Mesh, Volume and Kernel Lab promotion payloads. The shared HC
  navigation stack has no new automatic route from this branch. The local
  import action restores the exact state on the matching source.

## Local repository intelligence

The initial repository status matched `C:\Math3D-FieldExplorer`,
`field-explorer`, and `C:\Math3D-Hybrid\data\field-explorer.sqlite`.
The index held 6,005 files and 20,257 chunks with 768-dimensional
`nomic-embed-text` vectors. The first incremental refresh after switching
branches indexed zero changed files and returned zero errors. Semantic
search found the native panel, Project workflow and verification entry
points. The current worktree was checked directly.

Bounded `qwen2.5-coder:7b` requests reviewed preset invariants and worker
publication and return validation. The suggested stale publication and
checksum cases were checked against worker cleanup, identity-keyed
delivery and the rejection tests. A third bounded request reviewed the
test log and distinguished texture upload bytes from GPU process
memory. The implementation refresh indexed 33 changes, reused 10
embeddings and generated 145, with zero errors. It measured 6,016
indexed files and 20,279 chunks. Local MCP and cloud token counts were
unavailable. The subsequent incremental pass indexed nine changes and
ended at 6,017 files and 20,281 chunks with zero errors. Indexing the
ledger and final layout case brought it to 6,018 files and 20,284 chunks.

## Local qualification

The first Field Explorer regression run passed 201 tests in 39 files.
The extended run passed 221 tests in 44 files, including the 0.5 m/s
comparison fixture and GF temporal sampling, pathline and streakline
tests. Manufactured packing measured 0.22, 0.52, 1.03 and 9.19 ms at the
four sizes in ascending order in that run. It allocated 512, 4,913,
32,768 and 262,144 texture bytes, respectively. The asymmetric ramp
checked each reordered voxel against half the declared display step
plus floating-point roundoff.
The separately rerun 80³ native tiled vortex oracle passed all 15
checks in 19.37 s, including flux, circulation, signed curl, divergence,
source-grid stencils, circular trajectories and verified tile reuse.

The local `build:core` production build passed. Its Vite stage
transformed 3,639 modules in 3 min 15 s. It emitted both worker assets.
Vite reported its existing chunk-size and mixed static/dynamic import
warnings. The renderer rebuilt after the narrow-layout adjustment in
4 min 58 s, with SHA-256
`cd7e791b02c028d56ee65bbf6bfc34b3ec7bf159dff21061c79acf95ed17fd71`.
The separate `build:web` production build and local gallery asset copy
also passed. Its Vite stage took 8 min 2 s during concurrent
qualification.

Chromium passed all four production-preview journeys in 2.5 minutes.
They covered keyboard panel resizing, Guided/Full/Native transitions,
linked split and quad, named preset restore, VTK series conversion in
the browser worker, study controls and portable Project cold recovery
for folder and ZIP sources. The comparative fixtures included identical
runs and a measured 0.5 m/s vector difference. The quad run reported
2,944 ms with 32 MiB of synthetic pressure and a browser-reported
64,000,000-byte JavaScript heap before, after and at its sampled peak.
Those are process observations under local load.

The final 740 × 800 retest passed in 44.3 s. It checked the viewer
above the Sources panel, rendered the three quad slice maps, converted
a timed VTK pair, and exported and restored the exact view through a
Kernel Lab return record. The desktop 1440 × 900 and narrow screenshot
captures were inspected.

The standalone web build passed the 0.5 m/s folder and ZIP comparison
fixtures and the identical-dataset ZIP fixture in 7.4 minutes total.
The offset ZIP journey also switched the ensemble reference, checked
contributing-run coverage and exported its 256 sample rows as CSV. It
withheld results after a damaged or missing source resource and recovered
them after exact source restoration. Comparison assertions evaluate the
maximum error across all displayed samples at the existing tolerance.

| Electron backend | Actual renderer | Max 3D texture | Orbit interval | Median opacity action | GPU process working set |
| --- | --- | --- | --- | --- | --- |
| Hardware | NVIDIA GeForce RTX 3080 on ANGLE Vulkan 1.3.280 | 16,384 | 68.0 ms | 156 ms | 325,884 KiB |
| Software | SwiftShader Device (Subzero) on ANGLE Vulkan 1.3.0 | 2,048 | 53.0 ms | 322.5 ms | 323,860 KiB |

Both runs used a 715 × 360 buffer and a verified 17³ lattice with a
4,913-byte upload and a reported 0.1882 V display step. Tests asserted
96 → 32 → 96 ray steps around camera interaction, opacity pixel changes,
restart after forced context loss, a linked quad probe and a nonblank
2200 × 1600 figure with the exact source identities and lighting setting.
The median frame intervals describe sampled application frames during
each interaction. The runs used different local load conditions and are
independent backend measurements.

Five Electron journeys passed in 2.6 minutes under SwiftShader. The
additional cases covered exact native and portable Project reopen,
coexisting surfaces and measurements, the vector figure, native
replay of a named probe preset, and verified time frames, pathline
playback, a pinned playhead, residence, streaklines and source rebase.
The timeline measured 781.9 ms with 32 MiB of synthetic pressure. The
renderer process reported a 569,352 KiB working set and a 605,748 KiB
peak for that run.

The full `npm run typecheck:noemit` command passed. A focused renderer
type check also passed with 34 roots and 2,204 files in its dependency
graph, including the added scientific test files. The Electron and
browser acceptance TypeScript project passed separately.

Local evidence is under `test-results/fex101-web-narrow`,
`test-results/fex101-web-comparisons`, `test-results/fex101-electron`,
`test-results/fex101-nvidia-final` and
`test-results/fex101-swiftshader-final`. Local elapsed time through
qualification was approximately 57 minutes.

## Local commits

| Commit | Scope |
| --- | --- |
| `153514e51` | Field workspace validation and generation-bound presets and time cursor. |
| `e7f61eb06` | Numerical inspections, bounded studies and comparison statistics, portable VTK frames, exact return adapter and scientific regressions. |
| `c483e1950` | Native workspace, GPU rendering and diagnostics, temporal and topology Inspectors, bounded import workers and narrow viewer-first layout. |
| `8fc66dd85` | Chromium and Electron acceptance for the native studio, exact portable state, ensembles and GPU fallbacks. |
