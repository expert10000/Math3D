# Field Explorer FEX-61–80

The Windows worktree is `C:\Math3D-FieldExplorer`. The clean FEX-41–60 tip
`365dfdb0e` is an ancestor of integration revision `e99118fbf`.
Fetched `origin/main` was `5fe800332` and did not contain that revision.
The local branch `astra/field-explorer-fex61-80` starts directly at
`e99118fbf`. This preserves the integrated Field, HC and RH history.

The capability audit used the [41–60 ledger](FEX_41_60_PROGRESS.md),
[professional roadmap](field-explorer-professional.md), [SCI roadmap](scientific-field-explorer-roadmap.md),
[study catalogue](field-explorer-scientific-studies.md) and
[native integration record](NATIVE_SCIENTIFIC_INTEGRATION.md). The selected
worktree has no root `AGENTS.md`. The original FE-ST catalogue remains separate.
The implementation stays inside Field, its numerical contracts and receiving
adapters. The integrated shared Journey host continues to own navigation.

## Implementation and scientific acceptance

| FEX | Native operation and evidence | Local changes |
| --- | --- | --- |
| 61 | Local sliders and exact numeric coordinates move the six physical clip faces. The 3D wireframe follows the Project clip. Native mode exposes these controls in the viewer. Invalid inversions retain the last valid box. | `c09054eda`, `efa08d327` |
| 62 | Set a Cartesian normal and anchor it at the probe or slice intersection. The 3D view intersects all twelve clip-box edges, samples the section and omits triangles with undefined field samples. The Project preserves the original normal, origin and physical hit. For bundles the continuous hit uses verified trilinear interpolation and the linked probe uses a lattice position. The (1,1,1) reference cuts six edges. | `c09054eda`, `fa72ebeb9` |
| 63 | Slice and 3D camera-ray proposals can reposition a named seed. The source-generation check precedes the edit, which preserves the ID and group and uses SCI-13 undo. Movement is available at the 32-seed cap. | `c09054eda` |
| 64 | Grid counts in each physical clip direction define rakes, planes and volumes. Singleton axes use the clip midpoint. Multi-point axes include both endpoints. A batch that would exceed 32 seeds fails before mutation. | `c09054eda` |
| 65 | A bounded six-second display replay follows an admitted saved GF-28 trajectory. Play, pause and time scrubbing update a pink marker in the existing 3D view. Playback uses the curve's physical time domain, including early stops. The arrows retain their active-frame meaning. | `fa72ebeb9` |
| 66 | GF-27–29 own physical time interpolation, fixed-RK4 pathlines and finite-release streaklines. Replay requires the current temporal source, verified transfers and an active frame in its pinned lineage. Exact knots, endpoints, temporal gaps and cancellation reuse the existing timeline contracts. | `fa72ebeb9` |
| 67 | The existing finite-difference Jacobian and curl supply velocity gradient and vorticity. A symmetric strain-rate table uses the same checked Cartesian decomposition as the vortex measures. | `088d2338e` |
| 68 | Q and the middle eigenvalue of S² + Ω² use the existing bounded eigensolver. Rotation at unit angular speed gives Q = 1 and λ₂ = −1. Pure planar strain reverses these signs and has Frobenius norm √2. The Inspector parenthesizes squared derivative units. | `088d2338e` |
| 69 | Bounded transfer sampling plugs into the established oriented midpoint flux and Simpson circulation routines. Bundle results are independently exportable with the saved source generation, oriented geometry, component hashes, transfer shape and units. | `89b197d29` |
| 70 | Stokes and closed-box divergence compare boundary and interior results at the requested and coarse resolutions using the verified transferred field. An 80³ vortex fixture checks oriented box flux against 2 sin(1) and square circulation against 128 atan(1/√17)/√17. The transfer lattice has 32³ samples per component. | `89b197d29`, `fa72ebeb9` |
| 71 | Signed derived scalars and pinned vector-difference magnitudes render through the existing marching-tetrahedra mesh in the native 3D canvas. A direct A/B surface checks identical physical frames and uses fresh component transfers for bundles. For Δ = (x,0,0), level 0.5 gives two components at x = ±0.5. Identical fields give zero range and no crossing at positive level. | `fa72ebeb9` |
| 72 | Threshold patches use four-neighbor connectivity on the displayed slice. Clip, selected rectangle, undefined errors and strict threshold equality bound support. The peak selector returns to the exact physical sample. Reports retain cell labels, valid count, selected count and component sizes. | `c467d54e7` |
| 73 | Reuses the existing absolute selected-channel, vector-norm, relative, symmetric normalized and angular measures. Relative error is undefined at zero B, including two zero vectors. A zero denominator in symmetric normalization is also undefined. | `c467d54e7` |
| 74 | The opt-in GF-34 overlap sampler now exports per-sample B lattice membership, the untrimmed A sample count and wider-stencil sensitivity. Missing estimates remain null. Resolution spread describes sensitivity and provides no certified error interval. | `c467d54e7` |
| 75 | Existing physical transects, Graph return and spectral plots remain in use. Histogram bins select their first eligible physical sample. Temporal plot points and keyboard-accessible frame buttons use the same validated frame and pathline selection. | `c467d54e7`, `fa72ebeb9` |
| 76 | Derived Mesh promotion requires every ordered root in the scalar recipe and the checked geometry buffers. Difference glTF includes both generations, references, verified transfer keys and sampled coordinates. The native Volume layer checks generation, manifest, selected dataset, component and samples before displaying a transfer. | `9a22bdbae`, `fa72ebeb9` |
| 77 | Helical vortex transport and crossed-field guiding-center drift have native study documents, units and exact trajectories. Lorenz adds local speed and instantaneous growth of squared phase-space radius. The existing study guard withholds references for edited equations. | `088d2338e`, `efa08d327` |
| 78 | The sampled comparison JSON contains ordered sources, axes, exact plane and clip, thresholds, selected probe, A and B vectors, mask, component IDs, units, histogram and coverage. Integrals export a separate report with physical quadrature geometry and transfer fingerprints. Existing portable Projects supply the source bytes for replay. | `89b197d29`, `c467d54e7` |
| 79 | Worker termination cancels bundle reductions and difference extraction. Source changes and reverification invalidate pending results. Native playback uses a mutable marker reference so time ticks do not rerender the workspace. Oblique sampling is cached across camera and probe-only updates. | `89b197d29`, `fa72ebeb9` |
| 80 | Consolidated qualification and measured acceptance are recorded below. | `4e5498368`, `c493f96d1` |

## Scope of the results

The oblique layer colors the vector magnitude sampled at each triangle's centroid.
The control box and continuous section require compatible Cartesian coordinates.
The connected components describe a single sampled plane. Scientific-bundle
integrals measure the transferred interpolant. Refining quadrature alone cannot
recover information absent from that transfer. Direct difference surfaces require
matching source frames. Cross-grid comparisons use the separate explicit overlap
policy in linked slices and reports. Saved analytic scalar recipes use the Project
Mesh promotion route. Direct A/B surfaces export a two-source glTF. The finite
bundle format withholds measurements on failed transfers. RH owns masked complex
grid generation and HC owns the shared shell.

## Local qualification

The dedicated repository-status result matched the working directory. The
database was `C:\Math3D-Hybrid\data\field-explorer.sqlite` with
`nomic-embed-text` and 768-dimensional embeddings. The baseline refresh
processed 67 changed files and reached 5,968 indexed files and 20,181 chunks.
The implementation refresh processed 43 files and reached 5,982 files and
20,203 chunks. Both incremental runs completed with zero errors.

One semantic search returned mostly general roadmap and topology documents.
Two bounded `qwen2.5-coder:7b` reviews covered transfer interpolation,
connectivity and refinement evidence. The second review did not supply the
requested sign derivation. An independent SymPy calculation verified the
helical solution, Q = 4, λ₂ = −4, Lorenz squared-radius growth of 76 at
(1,2,3) and the square-loop circulation formula. Local inference and cloud
token counters were unavailable. Repository inference used the dedicated local MCP.

The two qualification refreshes processed five and two changed files, ending
at 5,984 indexed files and 20,208 chunks with zero errors. Local branch
creation through acceptance and the ledger update took about 45 minutes on
1 January 2027, from 11:37 to 12:22 CET. Qualification used Windows Electron
and Chromium. Hardware GPU, Linux and physical-device performance were unmeasured.

Early targeted runs passed 13 spatial tests, 23 quadrature tests and 25
comparison tests. The first quadrature run caught a text-encoding change in
two unit labels. The corrected run passed all 23. The consolidated renderer
and numerical run passed 99 tests in 26 files. The temporal, tensor and
study suite passed 40 in 12 files, and the focused worker, section and study
run passed 10 in three files. The suites overlap. The cancellation checks
cover pre-aborted source loads, replacement jobs, worker termination and
event-listener cleanup. These regressions are in `c874a8082`.

The final numerical and renderer run passed 132 tests in 36 files in 48.56 s.
The production build of Math3D 2.0.1 at `c874a8082` produced renderer SHA-256
`1f5aa1b55e2ba7954166b6014be75c6f1fd1966e51e2cf502ef98125d744ec56`.
The Vite stage took 4 min 59 s and warned about large existing application chunks.
Chromium took 2.876 s to switch to quad, render, zoom and pan linked views
with a touched 32 MiB allocation. Its sampled JS heap peak was 64,000,000
bytes. This measurement excludes separate buffers and GPU memory.

On that build all four Chromium acceptance cases passed in 3.5 min, including
the 0.5 m/s folder and ZIP pairs and the identical ZIP pair. The browser
checked exported samples and component membership, positive-level empty
surfaces, source corruption, missing sidecars and cold recovery. The initial
ZIP preflight identified an incorrectly scoped test selector for the level input.

Windows Electron passed the Field Gallery to Workbook round trip, Project
restart and transfer, saved scalar and complex Volume reopen, promoted Mesh
reopen, analytic sphere extraction, 3D seed placement and the verified time
series with pathline replay. The first consolidated desktop run also exposed
an oversized WebGL buffer after quad Project reopen and a slice-seed test
that assumed a click always landed at the exact painted cell center. The
correction bounds camera height in CSS pixels and gives linked rows a definite
height. The pointer regression compares the registered click with the known
80³ physical lattice under the displayed zoom.

The corrected Windows production renderer has SHA-256
`af4b7fb33843e0e817c68a7bd6e978dee74c703c3160b7f85ee9f6b858436b29`.
The Vite stage took 3 min 11 s. All four TypeScript no-emit projects passed.
On the corrected renderer Electron reproduced the exact oriented slice after
Project reopen, clicked it in quad and obtained the physical probe readout.
The 80³ slice-seed regression passed on XY, XZ and YZ, including a zoomed
pick and a five-seed clipped rake. Chromium verified the 260–640 CSS-pixel
camera height and measured the quad interaction at 2.859 s with the same
32 MiB pressure and 64,000,000-byte sampled JS heap peak. It also checked
the helical Q and signed crossed-field drift in the native study controls.

The corrected renderer passed four Chromium cases in 2.4 min and ten distinct
Windows Electron cases across the Project, physical-picking and keyboard runs.
The Project group passed seven cases in 2.0 min. The 512-glyph first stable
frame took 549, 533 and 500 ms on ANGLE SwiftShader, median 533 ms. The
keyboard regression checks the integrated Graphs navigation focus target after
Escape, including the compact navigation control. The older More-menu
expectation predated the integrated host's focus contract. The complete Field
renderer test directory and derived Mesh receiver passed 195 tests in 39
files in 23.18 s. This suite overlaps the 132-test scientific selection.

The local build and type gates are `npm run build:core` and
`npm run typecheck:noemit`. From the repository root the principal regression
commands are:

```powershell
node renderer/node_modules/vitest/vitest.mjs run --config renderer/vite.config.ts renderer/src/vectorfield3d renderer/src/projects/derivedScalarIsosurfaceMesh.test.ts --maxWorkers=3
node node_modules/@playwright/test/cli.js test -c playwright.field-explorer.config.ts --workers=1
node node_modules/@playwright/test/cli.js test tests/e2e/vector-field-3d.spec.ts tests/e2e/graph-field-gf14-gf16.spec.ts tests/e2e/graph-field-gf26-gf28.spec.ts tests/e2e/project-field-flagship-journey.spec.ts --grep 'SCI-04/07 clip|SCI-13 places oriented 80³ slice|SCI-13 places 80³ 3D|SCI-02 reopens a saved scalar|SCI-02 reopens a saved complex|SCI-09 analytic sphere|GF-14–16|GF-26–28|Field Gallery source|GRA-14 512-glyph' --workers=1
```
