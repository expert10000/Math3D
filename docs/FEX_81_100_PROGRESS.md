# Field Explorer FEX-81–100

The clean local branch `astra/field-explorer-fex81-100` starts at
`5595dc52d`. The branch `astra/field-explorer-fex61-80` remains there for
HC integration. The working directory and dedicated index matched
`C:\Math3D-FieldExplorer`. Work began at 14:33 CET on 1 January 2027.

The audit used the [SCI roadmap](scientific-field-explorer-roadmap.md),
[professional roadmap](field-explorer-professional.md),
[scientific studies](field-explorer-scientific-studies.md),
[native integration contract](NATIVE_SCIENTIFIC_INTEGRATION.md),
[FEX-41–60](FEX_41_60_PROGRESS.md) and [FEX-61–80](FEX_61_80_PROGRESS.md).
The prior implementation provided verified point volumes, budgeted
marching tetrahedra, an oblique probe and physical box, adaptive steady and
temporal integration, local equilibrium directions and separatrix Curves,
bounded FTLE with two-scale indicators, paired comparisons and Project
resource verification. HC's app shell and RH's grid generation remain on
their own worktrees. This branch adds Field-owned controls and receiving types.

## Feature and scientific acceptance matrix

| FEX | Native operation and evidence |
| --- | --- |
| 81 | WebGL2 scalar ray marching with a bounded 3D texture and physical ray-box intersection. The shader brackets the original rounded lattice nodes before filtering. The existing verified point overview is selectable. A CPU sample-plane view survives ray compilation or context loss. An asymmetric ramp checks indexing and the declared 8-bit display quantization. |
| 82 | Ordered color and opacity stops, stop insertion and deletion, ray steps and representation live in the Field workspace. The source values and checksums remain at source precision. |
| 83 | Four simultaneous nonnegative speed levels use one sampled lattice, a single worker and a shared triangle budget. Tests check nested spheres for `F=(x,y,z)` against a bound derived from interpolation along a grid edge. Existing scalar and pinned-difference paths still share the viewer. |
| 84 | Three directed physical half-spaces combine with the clip box. The 3D scene draws the clipped outlines and intersection edges. The raycaster restricts its integration interval to the retained half-spaces. |
| 85 | Bounded tube sweeps reuse accepted trajectory vertices. Local interval speed controls radius for time-parameterized trajectories. Normalized field lines use constant radius. |
| 86 | Transported ribbons share the bounded sweep. The Inspector reports polygonal turn and signed torsion in radians. A flat manufactured orbit checks zero torsion. |
| 87 | A physical-time control releases up to eight markers per steady emitter from eight existing trajectories. A mutable clock drives one instanced mesh. Time-dependent playback continues through the separately verified pathline and streakline panel. |
| 88 | Gold segments show the interval inside the clip box. Integration sums elapsed intervals between solver knots. A straight crossing of a unit-width fraction in a larger segment verifies the interval fractions. |
| 89 | A worker locates Q values exceeding their four transverse neighbours with negative λ₂ on a bounded analytic lattice, reports coverage and links candidates to a physical probe. Adjacent-plane mutual nearest matches form sampled core traces. The Gaussian vortex study gives an exact straight core, and uniform rotation gives no isolated candidates. |
| 90 | Current equilibrium candidates and saved stable/unstable separatrix Curves render in the main view. The receiving adapter checks the curve family and exact source generation with the existing construction status before showing its vertices. |
| 91 | The native time Inspector displays saved and live FTLE samples, physical positions and numerical indicators. It adds 2–4 seed grid choices, plane controls and forward/backward physical deformation. An asymmetric linear field gives inverse-time exponents 0.4 forward and 0.2 backward. |
| 92 | Positive-contrast transverse sample stencils mark ridge candidates only when the neighboring numerical indicators leave sufficient contrast. These cues guide exploration. The 2 × 2 field has no interior stencil. |
| 93 | A worker compares two to eight explicitly chosen runs against the active source on a 16 × 16 physical slice. It exports every measured position and the ordered sources, revision identities and transfer fingerprints. A 0.5 m/s manufactured offset verifies the RMS. |
| 94 | The same reduction records min, max, mean, individual speed values and sample standard deviation. Invalid cells are explicit gaps. Spread measures the supplied ensemble and may be zero. |
| 95 | A/B/C measurements retain exact source-frame probe coordinates. The viewer reports displacement, distance, angle and triangle area in physical units. A 3–4–5 reference verifies distance, angle and area. |
| 96 | The scalar volume expands into one linked plane in split or three in quad. Selected cells use the verified storage indices and shared physical probe contract. Ensemble and FTLE cells can also mark the 3D view. |
| 97 | Bounded legacy ASCII VTK STRUCTURED_POINTS point VECTORS convert to the existing portable Project format. The adapter verifies unit declarations, order and original file checksum. An asymmetric 2 × 3 × 2 fixture checks source and export order after reopen. Export requires a complete native lattice. |
| 98 | The vector and verified scalar ray viewers render their current cameras to bounded independent WebGL targets. The 2200 × 1600 PNG plates include title, axis units and source revision. The scalar plate includes its transfer scale. Companion JSON records source revisions and display evidence, including the scalar camera matrices and verified sample hashes. |
| 99 | The renderer caps ray steps, ray texture shape and device pixel ratio. It disposes old textures, palettes, render targets and superseded workers. Backend and process memory observations are recorded separately below. |
| 100 | Local production build, unit/reference checks, browser and Electron acceptance. Read the scope and recorded observations below. |

## Scientific scope and receiving interfaces

- `FieldAdvancedDisplay` is an optional strict Field workspace object. Older
  checkpoints omit the key. Camera, lifetime selections and published evidence
  keep their existing document and Project contracts.
- The volume preview accepts current verified Cartesian scalar components
  with a common axis unit. Intensities use a reported 8-bit display step.
  Point and CPU modes show the admitted samples. Layer opacity remains a
  presentation setting. No GPU readback becomes a scientific source.
- Speed levels share the geometry budget. Bounded analytic vortex traces
  connect sampled transverse extrema with unique mutual neighbours.
  Their edges express grid continuation. Physical centreline accuracy and
  behavior across unresolved planes require independent analysis. The
  current core scan requires analytic expressions. Ribbon torsion is a
  trajectory geometry diagnostic. The velocity curl stays in the field Inspector.
- FTLE samples and ridge candidates indicate finite-horizon deformation. They
  provide no certified error interval or proof of a material transport barrier.
  Ensemble spread is descriptive. Cross-grid comparisons remain in the
  dedicated A/B overlap workflow.
- VTK exchange supports one complete vector array, positive spacing, 2–32
  nodes per axis and ASCII legacy encoding. The user declares the spatial unit
  because this VTK profile has no standardized velocity unit metadata. The
  adapter creates a checksum-verified Project package through the existing
  scientific bundle contract. Binary VTK, XML, unstructured and time-series
  readers are outside this adapter. Input SHA-256 is recorded in the manifest.
- HC can mount the existing `VectorField3DPanel` with its standard Project
  callbacks. The renderer exposes `FieldPointOverlay` for verified physical
  sample positions and `FieldSceneCapture` for the viewer's camera buffer.
  The VTK adapter returns the ordinary portable package. No adapter requires
  a shared Journey or RH source change.

## Local qualification

The initial incremental MCP refresh processed zero changes at 5,984 indexed
files and 20,208 chunks using 768-dimensional `nomic-embed-text`. A semantic
search and two bounded local `qwen2.5-coder:7b` requests assisted the audit.
The numerical reference tests check the implementation independently.
No token counter was exposed by the MCP or chat session. The FTLE direction
change and reference case are in `1220d4cfd`. The workspace state and
bounded adapters are in `9e621b5c4`.
Native rendering, controls, reporting and the scientific reference suite
are in `dcd34ee0a`.
The implementation refresh processed 32 files and reported 6,003 indexed
files and 20,244 chunks, with zero errors. Local references passed 211 tests
across 43 files in 27.31 s. The three dedicated FTLE files independently
passed nine tests, including the backward reference and saved profile checks.

The baseline hardware query reported an RTX 3080 with driver 560.94 and
12,288 MiB. Default Windows hardware mode selected Intel UHD 770 through
ANGLE/D3D11. The isolated `--use-angle=vulkan --force_high_performance_gpu`
launch selected NVIDIA on the actual WebGL context. The launch flags apply
to the isolated acceptance process.

The original checkpoint production renderer SHA-256 was
`92b9f214f37251f5f174ef69e7343542cde0dcf84ec058c632e0492376595186`.
The Vite stage passed in 3 min 32 s after the completed core build.
The four TypeScript no-emit projects passed. The build reported pre-existing
large application chunk warnings.

| WebGL backend | Opacity interaction samples (ms) | Median (ms) | GPU-process resident memory after (KiB) | Changed thumbnail channels |
| --- | --- | ---: | ---: | ---: |
| NVIDIA RTX 3080, ANGLE/Vulkan 1.3.280 | 141, 51, 66, 67, 67, 66 | 66.5 | 375,316 | 3,085 / 16,384 |
| SwiftShader, ANGLE/Vulkan 1.3.0 | 126, 131, 52, 134, 113, 224 | 128.5 | 442,540 | 3,134 / 16,384 |

Both observations used the 715 × 360 ray view, 96 steps and a verified
17 × 17 × 17 potential lattice. The scalar texture used 4,913 bytes and
the palette used 1,024 bytes. The sample periods cover the input and two
animation frames under concurrent local qualification. Electron process
working sets measure resident host memory. Dedicated GPU VRAM and shader
execution time were unavailable. Both tests checked the opacity change
against rendered pixels, forced loss of the established context, recovered
into the CPU sample planes and selected a linked point in quad.

Chromium passed four cases in 2.8 min. They cover Guided, Full and Native
layouts, an identical pair, two 0.5 m/s bundle fixtures, the measured
multi-run report, and portable Project reopen with missing and corrupt
sidecars. Electron passed the cold multi-isosurface and measurement reopen,
PNG dimensions and source JSON, computed-and-reopened backward FTLE,
scalar and complex source reopen, quad clipping and SCI-08 equilibrium
classification. The GPU and new Project workflow regressions are in
`6d8bfa1c3`.

The Field Gallery round trip passed in 23.0 s after the test targeted the
compatibility sheet beside the Project drawer. It verified the Graph row
return, Study and Workbook source, resource transfer, and a disabled Open
action for a package missing its Graph point-table sidecar. The host's
existing review behavior was preserved. In total, nine Electron cases
passed across the backend, Project and topology runs.

The acceptance index refresh processed three files with zero errors and
reported 6,005 indexed files and 20,250 chunks. Worktree setup through
qualification took about 40 minutes, from 14:33 to 15:13 CET. The
qualification platform was Windows Electron and Chromium.

Run the numerical and browser gates from the repository root.

```powershell
npm run typecheck:noemit
npm run build:core
node renderer/node_modules/vitest/vitest.mjs run --config renderer/vite.config.ts renderer/src/vectorfield3d renderer/src/projects/derivedScalarIsosurfaceMesh.test.ts tests/unit/gf50TemporalLyapunovField.test.ts tests/unit/gf53TemporalFtleProfile.test.ts tests/unit/gf56BundledFtleProfile.test.ts --maxWorkers=3
node node_modules/@playwright/test/cli.js test -c playwright.field-explorer.config.ts --workers=1
```

In an isolated shell, the desktop GPU acceptance harness reads
`FEX_ACCEPT_GPU=hardware`, `FEX_ACCEPT_REQUIRE_NVIDIA=1` and
`FEX_ACCEPT_GPU_ARGS=--use-angle=vulkan --force_high_performance_gpu` for
the NVIDIA run. Use a fresh shell with `FEX_ACCEPT_GPU=swiftshader` for the
software run. Each backend is asserted from `WEBGL_debug_renderer_info`.

```powershell
node node_modules/@playwright/test/cli.js test tests/e2e/field-explorer-advanced-visualization.spec.ts tests/e2e/graph-field-gf26-gf28.spec.ts --workers=1
```

## Follow-up from `c405de3a4`

The resumed scan and study reference are in `eeba8a4ad`. The Field Explorer
unit directory passed 201 tests in 39 files. New tests cover the exact
Gaussian vortex axis, a manufactured contrast cutoff, separate tilted traces,
ties, excessive increments and an empty intermediate plane. The linking
metric uses transverse grid indices so anisotropic physical spacing is explicit
in the exported scan geometry.

The scalar publication action uses the same bounded render-target capture as
the vector action. Its PNG includes the selected component and transfer scale.
Its JSON includes the exact scientific document and component, source and
sample hashes, lattice sizes, projection, quaternion, ray settings and probe.
After loss of an established WebGL context, CPU slices stay usable while the
viewer can retry using a new WebGL context.

The dedicated MCP matched the worktree and the opening incremental pass found
zero changed files. One semantic search and one bounded Qwen 7B review
assisted the work. Reference results were checked independently. Token counts
were unavailable. The implementation refresh processed 13 changed files
with zero errors, bringing the dedicated index to 6,005 files and 20,256
chunks.

The local core build completed. The resumed renderer SHA-256 was
`3532f66ed2627eb079cef65e538c048d45d334acbee32eb599f6de80f06e4edb`.
The Vite stage took 8 min 20 s under concurrent local work.
Chromium passed the interactive Gaussian study in 42.2 s, including the
exported five-point trace and its removal at higher contrast.

Windows Electron exported a nonblank 2200 × 1600 scalar plate with matching
sample and source identities on both actual WebGL backends. It checked the
ray view, linked quad probe, CPU recovery and retry of a forced
context loss before export. The 715 × 360 opacity-action medians were 204 ms
on the RTX 3080 and 197.5 ms on SwiftShader. The runs used different local
load conditions. The qualification asserts backend identity and rendered
pixel changes.

The existing vector figure and cold Project reopen passed in the same
Electron run. The viewer changes and acceptance cases are in `3a8e03d82`.
The focused renderer TypeScript check passed with 13 roots and 2,036
files in its dependency graph. The additional repository-wide no-emit run
was stopped after the focused check passed. This follow-up took about
21 minutes.
