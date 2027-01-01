# RH Laboratory S53–S72

This local branch starts at `11ce1913e`. The branch for S33–S52 remains at that revision for HC. The RH application shell uses the existing native Complex Analysis entry and retains Graph Studies. The desktop provider has a typed IPC adapter registered in Electron main and preload. App.tsx, the shared Journey host, the general scientific field renderer and the external theory and proof repositories are outside the diff.

## Study acceptance

| Study | Native path and evidence |
|---|---|
| S53 | Critical Strip or Zeta → Evidence → Local numerical providers evaluates the exact ζ probe with mpmath 1.3.0. Critical Strip accepts bounded rectangular grids. Values and literal coordinates remain in the Project. Browser clients can open the same receipts. |
| S54 | Select 24, 50, 80 or 120 decimal digits. The preference persists. The desktop broker caps jobs at two across windows and one per window, with a 45-second timeout and cancellation. The grid maximum is 17 × 17. |
| S55 | Parameters → Refine cells with sharp variation and Refinement threshold select bounded adaptive midpoint sampling. It makes one refinement pass with at most 512 additional points and reports excess flagged cells. |
| S56 | Probe → Pin grid for comparison and then change the continuation work budget. Domain coloring → Show budget discrepancy map plots same-lattice observed differences. Adaptive midpoint discrepancies measure disagreement with bilinear interpolation. Neither gives a bound on the true error. |
| S57 | Draw integration path in the domain pane, pick ordered vertices, undo or save open or closed. The exact sampled coordinates are retained as binary64 values in the Project contour. The numerical inspector accepts separately edited paths and still supports the existing reverse contour handoff. |
| S58 | The square enclosing the pole and the translated square excluding it compare midpoint quadrature of 1/z with the residue prediction from the sampled winding. |
| S59 | Verify ζ rectangle runs the Arb boundary coverage workflow. Verified results identify the actual rectangle, working bits, boundary boxes, winding, poles and zero count. Failure and inconclusive outcomes carry a reason. |
| S60 | A successful one-zero rectangle can split along its longer axis up to six times. Both child counts are checked. If a split is unresolved, the last verified enclosure remains valid and the receipt gives the stop reason. |
| S61 | Experiments → Hardy Z and Gram blocks compares the Riemann–Siegel main sum with the leading correction against Euler–Maclaurin. The discrepancy plot uses a common selection. Four 50-digit mpmath references and both removable correction singularities were tested. |
| S62 | Choose a starting Gram index and inspect three adjoining intervals, signed endpoint values and any plotted ordinate in the native Hardy Z viewer. These data are numerical. |
| S63 | Zero spacing uses the smooth counting main term for unfolding. Inspect every adjacent input gap. The source can be the archived ordinate midpoints or the imported critical-line catalogue. Input adjacency does not establish that the source is complete. |
| S64 | Compare with a reproducible 2 × 2 Gaussian Hermitian spacing simulation and the Wigner surmise. Tests check density normalization, deterministic simulation and the approximate ensemble mean. |
| S65 | Prime counts compare sieved π(x) and x/log(x) over selectable bounded grids. The existing native prime view provides θ and ψ and jump conventions. |
| S66 | The finite explicit-formula view shows reconstructed ψ and its signed discrepancy from the sieve using the half jump at prime powers. Choose zero to six conjugate pairs and transfer the plot station into the existing prime study. |
| S67 | Research Library loads an authorized read-only JSON snapshot of commit-pinned chapter or declaration locators. The adapter can be used by a Theory Study exporter without shared App or Journey changes. External live authoring and repository crawling are outside this adapter. |
| S68 | Choose a chapter, follow its declared prerequisites and bind a pinned declaration to the current experiment. Snapshot relationships are treated as supplied. |
| S69 | Theory Study and evidence identifies numerical samples, scoped Arb verification, archived proof locators and fresh Lean status separately. Lean is `NOT_RUN`. |
| S70 | Export a Jupyter notebook with input settings, embedded RH manifest and sampled series. Executing it regenerates the selected plot from the recorded data. Provider computations can be rerun separately with their recorded settings. |
| S71 | Export a standalone vector SVG with numerical axes, traces, legend and caption. It remains editable and resolution independent. The focused exporter covers the Experiments profiles. |
| S72 | See local qualification below. |

## Local providers and the theory adapter

From the local desktop, set `MATH3D_RH_PYTHON` to an interpreter containing mpmath 1.3.0 and optional Python-FLINT 0.8.0 with FLINT 3.3.1. The default executable is `python`. The renderer passes exact input through fixed argument schemas. An unavailable or incompatible provider yields an explicit outcome.

The version 1 `math3d.rh-theory-snapshot` object has an `entries` array of at most 64 items. Each entry contains a validated `math3d.rh-proof-explorer-reference` as `reference` and a list of prerequisite reference checksums as `prerequisites`. All declared links must resolve inside the supplied snapshot. Only the selected, bound reference becomes part of the RH Project. The UI can open pinned source and archive links. It does not execute Lean or establish that a declared dependency is correct.

## Local qualification

- Provider bridge and scripts are in `e98b24f04`. The numerical experiments, state contracts and reference tests are in `531edbc78`. Native integration and the theory snapshot adapter are in `56659c515`.
- The RH numerical, Project and Field receiver suite passed 48 tests across 13 files. A separate theory adapter test passed. The mpmath grid suite passed two tests. The pinned Arb provider reproduced four archived rectangular receipts. A separate run retained the narrower first-positive-zero rectangle with lower ordinate 14.1345 when the next split was inconclusive.
- The dedicated MCP reported `C:\Math3D-RH`, `rh.sqlite` and 20,138 chunks at entry. The first bounded incremental pass processed 18 files, reused 16 embeddings, generated 37 and reported 20,154 chunks. A two-result query located the earlier handoff and evidence notes. Qwen 1.5B reviewed bounded provider and refinement excerpts. Direct inspection confirmed that the subprocess uses fixed script names and argument validation, and that subdivision retains the preceding certified rectangle upon inconclusive child coverage. Qwen supplied no token counts.
- Both production bundles built with existing large-chunk warnings. The renderer no-emit check passed before the final adapter fix. The new browser journey first exposed a test selector mismatch and then a snapshot adapter defect. The adapter now validates the canonical `sha256:`-prefixed document checksum. A focused regression checks successful and dangling links.
- Python 3 and Matplotlib 3.7.3 executed the exported explicit-formula notebook headlessly from the browser artifact. The replay produced two 97-station data series.
- Final Chromium qualification passed all 13 journeys in 58.7 seconds. Electron passed all four in 36.4 seconds with live providers enabled. The final Chromium journey also exercised ordered path drawing, residue inclusion and exclusion, both research exports and dependency binding. Electron restarted with the 80-digit Project settings and a three-by-three precision receipt. A second incremental RH MCP pass processed 24 files, reused 62 embeddings and added 29, with no errors and 20,175 chunks in the dedicated index.

The explicit-formula experiment was visually inspected in the Chromium workspace at 1440 × 850. The main and residual plots share a probe and scroll within the research panel. The sample figure is vector SVG. [Workspace screenshot](evidence/rh-s53-s72/rh-experiments.png) · [Vector figure](evidence/rh-s53-s72/explicit-formula.svg) · [Notebook](evidence/rh-s53-s72/explicit-formula.ipynb)

The research workspace distinguishes finite numerical observations, independent numerical comparisons, certified interval statements, archived declarations and fresh formal verification. The surface and field plots use binary64. A completed rectangular check establishes a count only on its bounded region. Nothing here establishes a global RH or GRH conclusion.

The Project retains camera and probe state, refinement and precision settings, numerical receipts, prepared experiment settings and the selected pinned declaration. Difference baselines and the open theory snapshot are session controls. A fresh Arb receipt is exported as its own file, and a notebook replays its saved observations. The live provider routes were tested in Electron from the source build. Installer and fresh Lean verification were outside the local test matrix.

## Follow-up from `dbf1151dd`

In **Critical Strip**, evaluate a decimal grid from **Evidence** or import a saved grid from **Parameters**. Open **Precision grid** to inspect its 3D landscape, phase-colored domain and numerical difference profile. The profile follows the selected ordinate. Select a domain sample, mesh vertex or profile station to send the original rational or decimal coordinate to the native probe. The readout retains the full provider strings. The separate comparison uses the current native work budget at rounded coordinates and measures the observed modulus of the difference after conversion. Coincident rendering coordinates with distinct exact inputs withhold the plot. Pole samples are masked.

In **Research Library → Theory Study and evidence**, select an authorized reference and a prepared experiment, then choose **Open experiment with source pin**. The resulting experiment carries the chosen locator and keeps its unverified formal status. The locator makes no assertion about which experiments prove or instantiate the declaration.

The dedicated MCP reported `C:\Math3D-RH` and 20,175 chunks at entry. A bounded local Qwen review considered the projection boundary. Its suggestion to carry only rounded coordinates was rejected. The adapter recovers the original coordinate strings by receipt row, and an independent projection regression checks that transfer.

The implementation is `033018d05`. The RH suite passed 51 tests across 15 files. The bounded MCP update processed 18 files, added 33 embeddings and reported 20,189 chunks with no errors.

Both production builds passed. The focused Chromium journey passed in 10.9 seconds and verified that the prepared xi study opens with its exact probe and chosen source pin. The focused Electron journey passed in 24.9 seconds and verified live provider evaluation and cancellation, Arb verification, cold Project reopen, projection of the 80-digit 3 × 3 grid and selection of the exact station `1/2 + (28269/2000)i`. Review of the first capture led to smaller overlays for coarse lattices and wrapping of the full decimal readout. Both final desktop captures were visually inspected. [1440 × 900](evidence/rh-s53-s72/precision-grid-1440x900.png) · [1920 × 1080](evidence/rh-s53-s72/precision-grid-1920x1080.png)
