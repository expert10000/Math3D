# Live Scientific Workspaces v3 integration

The isolated branch starts at PR #296’s merge `6f55ce50f`. Its Git tree matches the qualified PR head `2a1c221e6`, including HC-140 and the earlier workspace histories.

| Work | Qualified head | Integration commit |
| --- | --- | --- |
| Windows scientific contract corrections | `a7c1d4eee` | `a7c1d4eee` |
| Field Explorer FEX-81–FEX-100 | `c4d915c71` | `cdb8df50d` |
| RH Laboratory S53–S72 | `fba0acfc0` | `f919e65e8` |

Both module merges preserved their original histories. Git combined the core exports, Electron main and preload registration, and the shared browser test inputs without conflicts. HC-140 stays on the base.

## Main CI diagnosis

- **Windows Source Smoke.** The GC-09 ring, clipping, promotion, and crossing case took 5,038 ms against the default 5,000 ms Vitest limit. The correction separates the assertions and removes traces whose results were discarded while setting up a document. The case retains both ring selections, regeneration, clipped branches, and both crossing resolutions. [Main failure](https://github.com/expert10000/Math3D/actions/runs/53209819162)
- **CI Build and Worker Smoke.** The full-grid Kernel Lab routing case reached the session’s 1,000 ms elapsed limit and raised `LANG010`. The routing cases now plan the original examples and execute a coarse version of each through the real session. The scientific tests still cover the full grids and numerical convergence. A deterministic clock test checks that an expired result is rejected. In a separate local probe, all four 33×33 commands ran with the real default and returned reports equal to direct full-resolution execution. Observed command times ranged from 144.4 to 356.4 ms on this workstation. [Main failure](https://github.com/expert10000/Math3D/actions/runs/53209819331)
- **Mobile iOS Companion Gate.** GitHub reported that no hosted runner acquired the `macos-15` job after multiple attempts and flagged constrained ARM64 capacity. The job had no runner name and no recorded steps. The prior baseline `34de62170` passed the same gate. The source, runner label and workflow time limit were preserved. [Cancelled job](https://github.com/expert10000/Math3D/actions/runs/53209819198/job/164775828431) · [Prior passing simulator workflow](https://github.com/expert10000/Math3D/actions/runs/53149260006)

The Windows fixes change test organization. The production mathematical tolerances, work caps and deadlines remain at their existing values.

## Workspace paths

- **Graphs → toolbar menu → Scientific field presets** opens verified datasets. In Field Explorer, the verified scalar volume supports the ray view, linked slices, projection and probe controls. The figure export pairs PNG with sampling, units, camera, source and probe evidence. [Field Explorer qualification](FEX_81_100_PROGRESS.md)
- **Complex Analysis → RH Laboratory → Critical Strip → Evidence** runs the bounded local decimal and Arb providers where configured. **Precision grid** shows the projected landscape, domain and ordinate profile. The selection returns the exact receipt coordinate. **Experiments** and **Research Library** expose reproducible plots and read-only theory references. [RH Laboratory qualification](RH_S53_S72_PROGRESS.md)
- **Geometry → Mesh flow** opens the prepared Geometry or Mesh scene through the Journey viewer. Verified Mesh, Graph and Curve peers retain exact station and face identity after offline reopen. [Prior HC-140 acceptance and RTX receipts](LIVE_SCIENTIFIC_WORKSPACES_V2.md)

## Local qualification

The desktop and web builds used `f919e65e8`. The renderer Vite stages finished in 7 min 10 s and 6 min 49 s with the existing bundle-size warnings. The desktop identity recorded a clean source revision. TypeScript no-emit passed for the scientific, desktop, renderer and E2E projects. The renderer suite passed 7,424 tests with two existing skips. The native mathematical kernel group passed 740 tests and the bundled scientific CLI passed 20. The Project suites passed 571 document contracts and 105 storage, Graph and transfer cases, plus the portable fixture TypeScript check. Dependency analysis covered 3,870 modules and 11,574 dependencies without violations. These suites overlap.

- Chromium passed 29 cases across the native Journey, Field Explorer and RH suites. Coverage includes all four B54/B55 Geometry recovery cases, independent three-window selections, portable Field Project reopens, RH-to-Field handoff, exact decimal inputs, camera restoration and report replay.
- The packaged ASAR passed four Electron cases for native comparison, Full-to-Native preview recovery, saved native pairs and three-window offline recovery. Eight additional source-build Electron cases passed for advanced Field plots, Project and Workbook transfer, RH providers and exact Project reopen. The RH provider test used local mpmath 1.3.0 and Python-FLINT 0.8.0 with FLINT 3.3.1. It exercised decimal cancellation, a reopened 80-digit receipt, and a bounded Arb rectangle count.
- An additional Electron Field ray case asserted the active RTX 3080 Vulkan WebGL context. The same case in the source suite asserted Vulkan SwiftShader. Both passed pixel-change, context-loss recovery, scalar figure export and sample/source identity assertions. The six opacity-action samples at 715 × 360 had medians of 64.5 ms on RTX and 150.5 ms on SwiftShader during runs with different concurrent local workloads. These observations cover that UI action. The prior HC-140 comparison performance receipts still apply to their original workloads.
- The exported 2200 × 1600 scalar figures were inspected visually, along with the native RH precision grid after a cold reopen at 1440 × 900 and 1920 × 1080. The smaller layout uses scrolling to reach the exact readout and lower controls. Local traces, images and figure receipts are under `test-results/v3-probes` in the isolated checkout. The command receipts are `C:\Math3D-Astra\test-results\v3-*.log`.

Signed installers, physical devices, cross-device synchronization, live external services and fresh Lean verification remain `NOT_RUN` in this local qualification. The ASAR and local numerical provider runs cover the specific desktop paths above.

### Local MCP

The dedicated stdio session verified `C:\Math3D-Astra\test-results\live-scientific-v3` and reused 6,064 digest-matched files from the existing v2 vectors. The merged-tree refresh checked 65 changed paths in 11.167 s, reusing 212 embeddings and generating 65. It reported 6,099 indexed files and 20,685 chunks with zero errors. Two five-result semantic searches took 0.870 s and 2.724 s. Two bounded Qwen2.5-Coder 7B reviews took 8.120 s and 7.891 s. Direct inspection verified the provider's fixed script and argument schemas, per-window/global job limits, and full-resolution scientific contracts. Token counts were unavailable.
