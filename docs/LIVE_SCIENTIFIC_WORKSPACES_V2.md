# Live Scientific Workspaces v2 local integration

The isolated checkout is `C:\Math3D-Astra\test-results\live-scientific-v2` on `integration/live-scientific-workspaces-v2`. PR #295 head `e99118fbf` is the common ancestor of all three branches. The fetch returned `origin/main` at `5fe800332`, which is already an ancestor of the PR head. No history rewrite was required.

| Qualified history | Included head | Integration merge |
| --- | --- | --- |
| `astra/hc91-110-live-workspaces` | `0ef8d79ae`, including HC-120 `409aec196` and the later HC-140 qualification | `133ed7f37` |
| `astra/field-explorer-fex61-80` | `5595dc52d` | `74300c5f2` |
| `feature/rh-complex-analysis-s33-s52` | `11ce1913e` | `463b41cb4` |

Git merged the three histories without textual conflicts. Integration checked the shared App host, source-revision handling, native comparison, Project reopens, and Field and RH adapter routes. The Field and RH branch worktrees were inspected read-only. The Geometry recovery correction is `939d45f03` and the cross-workspace qualification changes are `9cb0ae95e`.

## Acceptance

- The combined renderer unit run passed 7,399 tests in 1,085 files. Two existing optional-provider tests were skipped. The native mathematical kernel group passed 740 tests and the bundled scientific CLI passed 20. These suites overlap.
- The final focused renderer and science check passed 556 tests in 67 files. The local RH precision-grid provider passed two tests. Project qualification passed 571 document contracts, 105 native storage and transfer checks, and portable fixture TypeScript.
- The final production desktop and web builds passed in 4 min 20 s and 4 min 14 s for their renderer stages. The existing Vite chunk-size notice remains. All four TypeScript no-emit projects passed. The final dependency check covered 3,838 modules and 9,909 dependencies with no violations.
- Chromium passed 12 Journey and viewer cases, 12 RH cases, and four Field Explorer cases. The final native run covered all four B54/B55 regressions, including offline draft recovery and non-Journey Full Geometry restoration. The Field cases used the initial merged build with test imports corrected before rerun.
- Electron passed seven cases on the rebuilt unpacked ASAR app, including the three-window offline Mesh replacement, native comparison, saved paired meshes, and RH cold reopen. Ten separate source-build Field Explorer cases exercised Project and Workbook restart, derived Mesh promotion, verified time frames, and physical picks.
- Cold RH coverage now opens a saved landscape, validates its exact rational inputs, enters Field Explorer in the main content area, and returns with the same exact inputs, height component, phase contour and layout.
- Geometry Project hydration owns its captured revisions until the exact restored scene reaches the history effect. This removes the wall-clock dependency that could falsely mark a pending Mesh draft stale when the browser was busy.
- The initial Field export assertion imported a constant from the older parent checkout through the dependency junction. Diagnostics confirmed that both result records reached the local Project. The qualification commands specify `--tsconfig tests/e2e/tsconfig.json` so imported Math3D packages use the isolated source paths.
- Qualification command logs are under `C:\Math3D-Astra\test-results\v2-*.log`. The final browser and packaged desktop traces use explicit paths in the isolated checkout under `test-results/v2-probes`. Signed installers, physical mobile devices, live external providers, and fresh formal verification were outside this run.

## WebGL and comparison workload

The machine has an NVIDIA GeForce RTX 3080 with 12,288 MiB, driver 560.94, and an Intel UHD Graphics 770. Chromium's default headless context reported ANGLE SwiftShader and software WebGL. Default headed Chromium selected Intel D3D11. Headed Chromium using `--use-angle=d3d11 --force_high_performance_gpu` selected the physical RTX 3080 and reported the WebGL timer-query extension. The Vulkan probe also selected the RTX 3080. The Electron software acceptance launch reported SwiftShader in both native canvases. The production Electron launch with its ordinary settings selected Intel D3D11 in both.

[Chromium renderer probe](evidence/live-scientific-v2/chromium-webgl-probe.json) · [Electron software acceptance](evidence/live-scientific-v2/electron-swiftshader-comparison.json) · [Default production Electron](evidence/live-scientific-v2/electron-production-default.json) · [Prior HC-140 measurements](ASTRA_HC121_140_HANDOFF.md)

The benchmark records the actual WebGL context, backend features, frame intervals, draw counts, source triangles, sampled heap and renderer-tracked buffer estimates. It repeats the earlier 90-frame, 20-step orbit at 1440 × 900. With `MATH3D_COMPARISON_NVIDIA=1`, it checks the active canvas reports NVIDIA. It also checks that the pointer starts on the canvas and that both panes render a lower triangle count during adaptive runs. Set `MATH3D_COMPARISON_VARIANT` to an empty value for full-resolution display or `&adaptive` for interactive LOD. Use `playwright.comparison.config.ts` with `renderer/tests/comparison-browser/comparison.spec.ts` for Chromium. Set `MATH3D_COMPARISON_HOST=electron` and run `tests/e2e/comparisonElectron.benchmark.ts` for the desktop runtime. `MATH3D_PACKAGED_APP_EXE` can select an unpacked local ASAR build.

The Windows production Electron default is V8 `jitless`, which disables the WebAssembly simplifier. The verified RTX orbit in that configuration retains full triangle counts even with adaptive LOD requested. The desktop benchmark uses `MATH3D_V8_MODE=default` for its matched full and adaptive runs. This setting is scoped to the benchmark launch. The production default was chosen before this integration to limit renderer memory during startup.

All 12 final cases passed the RTX renderer and interaction assertions. The adaptive runs recorded 8,000 triangles in both panes and restored full detail. The 50k Electron cases required a separate cold-navigation retry before frame sampling.

| Source triangles per pane | Chromium full | Chromium adaptive | Electron full | Electron adaptive |
| ---: | ---: | ---: | ---: | ---: |
| 50k | 16.7 / 16.8 / 17.0 | 16.7 / 16.8 / 16.8 | 17.9 / 18.2 / 89.0 | 17.6 / 18.1 / 230.3 |
| 250k | 16.7 / 16.8 / 16.8 | 16.7 / 16.8 / 16.8 | 17.5 / 18.2 / 263.6 | 17.6 / 18.3 / 246.5 |
| 1M | 16.7 / 16.8 / 17.0 | 16.7 / 16.8 / 16.8 | 17.6 / 18.2 / 246.6 | 17.6 / 18.4 / 245.1 |

Values are median, p95 and maximum frame intervals in milliseconds. All p95 values met the reference limits of 20, 33 and 50 ms respectively. The Electron runs still show individual long intervals. The separate `jitless` RTX full-resolution orbits had p95 of 18.1 ms at each size.

The solid fixture showed one draw call per pane. At 1M triangles, peak sampled JS heap was 134.5 MB full and 133.6 MB adaptive in Chromium, and 157.4 MB full and 150.8 MB adaptive in Electron. The first pane's tracked geometry buffers peaked at 24.05 MB full and 18.03 MB adaptive in Chromium, and 24.23 MB full and 18.03 MB adaptive in Electron. These are sample peaks within the test window. NVIDIA telemetry CSVs report system-wide utilization and memory for the main runs. The timer-query extension was present. The fixture measures frame intervals and reports tracked buffers.

[Raw RTX frame and resource receipts](evidence/live-scientific-v2/) include the WebGL renderer, 90 intervals per accepted run, actual triangle counts, draw calls, JS heap and resource statistics. The aggregate command receipt is `C:\Math3D-Astra\test-results\v2-rtx-final-summary.log`.

## Local MCP

A separate stdio session verified its root matched the isolated checkout. The index reused 5,959 digest-matched files from the HC worktree's read-only cache and incrementally refreshed 85 files in 16.596 s. It reused 254 embeddings and computed 252, reaching 6,043 files and 20,473 chunks before the final source refresh. One five-result semantic search took 0.790 s. One bounded Qwen 7B review took 9.839 s. Manual inspection and application tests checked the route and persistence findings. The local index is `C:\Math3D-Astra\test-results\astra-live-scientific-v2-mcp.sqlite`. Token counts were unavailable. The shared index registrations and branch indexes were preserved.

The subsequent source refresh updated seven files in 9.95 s with no errors. The local qualification ran from approximately 14:12 to 14:51 Europe/Warsaw on 1 January 2027, including overlapping build and test commands.
