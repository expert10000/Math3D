# HC-121–HC-140 native comparison performance

Local continuation of `astra/hc91-110-live-workspaces` from `409aec196` in `C:\Math3D-Astra\test-results\hc110`. Prior commits, benchmark receipts and independent worktrees remain in place.

| Commit | Shared implementation |
|---|---|
| `5c81c0f8f` | Profiler, adaptive frame cache, worker BVH, native comparison routes and portable repair archive. |
| `0c9e54c4f` | Desktop peer-window bridge, local ASAR probe and three-window acceptance. |
| `05ffbcb20` | Incremental exact normal upload and saved Mesh native-route acceptance. |
| `0f53e8af3` | Explicit optional archive guard during Journey checkpoint capture. |
| `466cc02d5` | Synchronization toolbar placement, mode-specific subscribers and exact three-window regressions. |
| `d3ba0679d` | Minimal worker payload, overlay visibility and frame checks. |

## HC-121–122. Diagnosis and reproduction

The measured workload uses two native SurfaceViewer panes at 1440 × 900. Each case samples 90 animation-frame intervals around the same 20-step orbit. The harness records the WebGL renderer, CDP GPU feature status and main-thread duration counters, JS heap, Three draw calls and triangles, estimated geometry buffer bytes and renderer resource counters. Reports include actual active triangle counts at several points. The clock includes drawing and frame scheduling.

Headless Chromium selected **ANGLE Vulkan SwiftShader (Subzero)** and CDP reported software WebGL. The GPU timer-query extension was unavailable in that run. **Headed Chromium selected Intel UHD Graphics 770 via ANGLE D3D11**, with hardware WebGL enabled. The workstation reported a separate NVIDIA RTX 3080. The comparison receipts do not attribute any renderer workload to it.

On the headless 250k pair, source generation was approximately 10 ms and sampled main-thread JavaScript time was approximately 10 ms, while full-resolution p95 was 216.6 ms. One full-quality pane at the same resolution reached 16.8 ms p95. Two wireframe panes reached 783.4 ms p95 and submitted lines instead of triangles. Headed hardware WebGL reached 16.8 ms p95 on the original full 250k pair. The baseline uses no scientific picks or linked React state. These controls identify full geometry rendering and edge submission on software WebGL as the dominant workload. The experiment does not isolate a separate vertex-processing, rasterization or driver-queue duration.

Run from the worktree using `npx playwright test -c playwright.comparison.config.ts --grep "native pair" --output=test-results/new-baseline`. Set `MATH3D_COMPARISON_VARIANT` to `&adaptive`, `&onePane` or `&edges` for the corresponding comparison. Use `MATH3D_COMPARISON_HEADED=1` for the headed probe. Set `MATH3D_COMPARISON_ASSERT_TARGETS=1` to enforce the p95 limits for an adaptive run on the reference host. The workflows use the same local build inputs and immutable fixture topology.

| Source triangles per pane | Full p50 / p95 / max (ms) | Adaptive p50 / p95 / max (ms) | Target p95 (ms) | Full → adaptive peak JS heap |
|---:|---:|---:|---:|---:|
| 50k | 16.7 / 16.7 / 66.6 | 16.7 / 16.8 / 16.8 | 20 | 74.6 → 76.5 MB |
| 250k | 16.7 / 216.6 / 216.7 | 16.7 / 16.8 / 16.8 | 33 | 88.5 → 87.7 MB |
| 1M | 783.3 / 800.1 / 816.7 | 16.7 / 16.8 / 16.8 | 50 | 132.7 → 133.3 MB |

The solid fixture reported one draw call per pane. The release adaptive probes reported 8,000 triangles during motion and restored the full index count. The first-pane sampled geometry buffer estimates were 0.90, 4.51 and 18.20 MB in the final run. These counters describe tracked buffers. Driver VRAM and GPU execution timing were unavailable. Both released viewer contexts retained the pool's one texture and reported zero geometries. [50k baseline](evidence/hc140/baseline-50000.json) · [50k adaptive](evidence/hc140/adaptive-release-50000.json) · [250k baseline](evidence/hc140/baseline-250000.json) · [250k adaptive](evidence/hc140/adaptive-release-250000.json) · [1M baseline](evidence/hc140/baseline-1000000.json) · [1M adaptive](evidence/hc140/adaptive-release-1000000.json)

The first adaptive pass generated normals both in the worker and at viewport mount. The final pass installs that exact attribute when the worker completes and retains the original buffers. The first pane’s estimated buffer allocation dropped from 24.23 to 18.20 MB at 1M during the measured startup window. Once full normals attach, they consume their normal buffer allocation. [Headed control](evidence/hc140/headed-250000.json) · [Single-pane control](evidence/hc140/one-pane-250000.json) · [Edge control](evidence/hc140/edges-250000.json)

## HC-123–134. Implementation and routes

- The native renderer retains the full indexed source frame and bounded display geometries. It reuses immutable CPU positions and indices, installs generated normals as one attribute, and switches GPU-resident tiers without rebuilding the viewport or mutating the source.
- A cancellable worker generates 8k and 24k target tiers using the existing meshoptimizer release and a border-lock/error constraint. It also builds an indirect full-resolution BVH. The source index order stays unchanged. Exact picks are verified on the original ray intersection and never return a proxy triangle index. Highly fragmented meshes can retain exact display when a lower tier fails to reduce the scene sufficiently.
- Orbit, zoom and linked camera motion use the small tier. A settling tier precedes automatic full restoration. Full edge rendering returns with the exact scene. The comparison scheduler renders upon changed scene or camera state. Linked adaptive cameras share view state directly without a React update on each orbit frame. Independent cameras retain their own poses.
- **Geometry → Mesh flow → Start Journey → Preview refinement → Compare meshes** keeps the existing Journey workflow and its scientific inspection limits. **Saved Surface analysis → Compare saved studies → Native geometry views** opens a checked saved Mesh pair up to 1M triangles per pane. The existing curvature view, reports and exports remain available through their original mode.

## HC-135–138. Historical meshes and desktop peers

The comparison exports the historical source as a bounded `.math3d-repair` binary. Open a Project with the matching approved repair to import the archive. The viewer checks the archive against the Project’s exact fingerprint, stored face and checksum reference. Large snapshots use a local IndexedDB record plus a Project reference, capped at 32 MiB. Transfer the binary alongside the Project when moving to another profile. The repaired pane is rebuilt from its saved exact recipe. The established small inline format still opens.

**Open workspace window** in a sweep selection group launches the packaged application's own renderer in the same profile. The three-window test used three real Electron windows, linked exact Mesh faces, Graph rows and Curve stations, then recovered a replacement Mesh window and reopened its Project while offline. The test verifies `app.isPackaged`. The usual Electron Builder probe failed in its dependency collector while resolving a junctioned native dependency. The local fallback `node scripts/package-workspace-sync-probe.mjs` assembled the production renderer and desktop runtime closure into an unpacked ASAR app. It exercises desktop packaging and transport. Installer and signing gates remain separate.

The synchronization toolbar sits above the native content area. A workspace mode change remounts the subscriber with that mode’s link setting. The shared Chromium and Electron acceptance compare exact faces and parameters from the saved recipe and verify that the Graph content area retains its layout.

## HC-139–140. Acceptance and remaining limits

The comparison harness passed five cases covering the three performance tiers, exact picking and camera/overlay interactions, and cold reload plus portable recovery of a 3.46 MB historical mesh. The scoped renderer, study and Project contracts passed 357 tests across 26 files. The native mathematical kernel group passed 740 tests across 49 files. Dependency validation checked 3,819 modules and 9,866 dependencies without a violation. These are scoped suites.

Production desktop and web builds compiled the source at `d3ba0679d` with the existing Vite chunk-size notice. Their renderer build times were 3 min 51 s and 4 min. The no-emit TypeScript gate passed for the scientific kernel, desktop, renderer and E2E code. All four final packaged Electron tests passed in 1.2 min, covering the native comparison, exact Native Journey restoration, saved native pair and offline three-window synchronization. The comparison interaction and large repair recovery were rerun against the final source and passed. Existing performance samples were retained for the unchanged workloads.

All nine final production Chromium tests passed in 2.1 min. They covered the comparison, approved repair recovery, exact welded sweep handoffs, the three-window group and all four B54/B55 regressions. The final Project run passed 571 document contracts in 103.71 s, 105 native storage, Graph and transfer tests in 22.43 s, and the portable fixture TypeScript check. Local command receipts live under `C:\Math3D-Astra\test-results\hc140-*.log`. The build logs end in `desktop-qualification.log` and `web-qualification.log`, the application results in `browser-qualification.log` and `packaged-qualification.log`, and the numerical and Project results in `kernel-release.log` and `project-qualification.log`. Recorded local execution spanned approximately 13:04–13:47 Europe/Warsaw on 1 January 2027, with several gates overlapping.

Production reports and numerical commands continue to use full-resolution inputs. Qualification covers regular, indexed fixtures on this host. The initial full-resolution upload and the full-detail restoration frame can still be expensive on software WebGL. The interactive timings start after the scene’s worker has prepared the selectable source and display tiers. The large archive fixture verifies the persistence and transfer path. The native scientific repair workflow still has its existing analysis budget, while the saved native viewer supports source pairs up to 1M triangles per pane. Large historical transfers use two files. Cross-device synchronization and release installer checks remain open.

The registered Astra MCP reported the parent root with 5,861 files and 19,951 chunks. Implementation began with direct inspection and a bounded Qwen 7B review of the isolated renderer source (4.46 s). A separate local stdio session then verified the isolated root before semantic retrieval. It reused parent embeddings for 5,777 digest-matched files and incrementally refreshed 232 files in 19.707 s, reusing 749 embeddings and computing 226. A later source refresh covered five changed files and seven embeddings in 4.118 s. It reported 6,008 indexed files and 20,239 chunks. One five-result semantic search took 0.699 s. One bounded Qwen 7B transport review took 8.043 s. Direct inspection verified which findings applied to the revision clock. The local index is `C:\Math3D-Astra\test-results\astra-hc110-mcp.sqlite`. Primary and local token breakdowns were unavailable.

An intermediate diagnostic Playwright configuration cleared the isolated worktree’s ignored `test-results` output directory when it used the default output path. The parent command logs and checked-in evidence survived. Subsequent runs used explicit per-run output directories.
