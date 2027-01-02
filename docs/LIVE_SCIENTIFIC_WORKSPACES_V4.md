# Live Scientific Workspaces V4

The V4 worktree was created from fetched `origin/main` at `4cac8caa6ecc26196e7a2c3295a1dbd25d3faf18` on 2 January 2027 at 13:12 CET. GitHub reported all 11 main workflows successful for that V3 merge. [PR #297](https://github.com/expert10000/Math3D/pull/297)

## Frozen integration histories

| Track | Qualified checkpoint | Local merge |
|---|---|---|
| HC-141–160 professional workspaces | `b9117ce6c343df2d8a2e770aced52aa718239143` | `9a6b8c38f` |
| FEX-101–120 Field Explorer | `e9e7e5cd6354f08afe5a14b8068c314f2e73f294` | `531f3e758` |
| RH-S73–S92 Laboratory | `e567b8c62f9efa6b56cb9b13e16e59777a288a01` | `a03f9fcaa` |

The three frozen checkpoints were merged with regular two-parent commits. The qualification ledgers and the working trees for later batches were inspected independently. [HC](HC_141_160_PROGRESS.md) · [Field Explorer](FEX_101_120_PROGRESS.md) · [RH Laboratory](RH_S73_S92_PROGRESS.md)

The V4 integration changes are in `c1c3e5469`. They preserve the checked Field Explorer and RH interfaces as shipped by the two frozen checkpoints.

## Native workflows

- **Geometry → Mesh flow → Native → Compare meshes** opens the prepared mesh in the main viewer. Use Link cameras, Projection and Viewpoints to compare exact faces and restore independent camera poses. After reopening a saved Geometry Project, use **Resume Mesh** before re-entering the comparison.
- **Curves → Sweep Journey → Mesh inspection → Graph profile** carries the selected curve station into the welded mesh and its quality profile. The return action restores the source station.
- **Graphs → Field Explorer** hosts vector and scalar viewing, single/split/quad layouts, exact probes, verified VTK frame import, trajectory metrics, ensembles and named view presets. The Field Explorer scientific tools offer an exact return-selection file for matching Projects and source generations. Native line and isosurface promotions use their existing Graph and Mesh routes.
- **Complex Analysis → RH Laboratory** opens the synchronized research workspace. The navigator provides clipped landscapes, independent precision grids, adaptive sampling, critical-line comparisons and reproducible arithmetic reports. A qualified probe opens in Field Explorer and can return to the exact RH station.
- **Projects → Scientific cursor → Point measurements** computes checked measurements from compatible, revision-pinned points. Recompute from source verifies the recorded result. Create Workbook report publishes the formula, exact anchors, units and source reference. Named experiment variants remain separate Project documents and can be compared when their published results share a qualified generation and compatible units.
- **Workspace → View → Portable workspace layout** exports and restores a versioned layout file for the active module. The import checks dimensions, the named preset and the matching workspace. Dock widths, collapsed panels and viewer focus transfer with the layout. Live scientific state travels with its owning Project or module.

## Combined changes

- The compact Geometry viewport groups scene operations and Notes within its existing keyboard-operated popover. The primary controls occupy less vertical space. The rotate acceptance case checks the actual hit-tested Z axis and exercises an additional committed drag on the same handle.
- Project recomputation filters eligibility to affected relations and results before evaluating individual replay adapters. The host checks both the saved generation and subsequent workspace input before accepting a worker result.
- The new layout exchange keeps the existing viewer mounted and preserves saved custom widths. Field Explorer and RH continue to own their specialized state and numerical provenance.

## Qualification receipts

- The full renderer suite passed 7,452 tests in 1,095 files, with two skips. The focused run added a signed experiment delta and checked both previously timed-out Windows source files, `implicitComponent.test.ts` and `surfaceMeshStudy.test.ts`. All 54 targeted tests passed under their existing limits. The mathematical kernel group passed 740 tests in 49 files. The bundled scientific CLI passed 20 tests.
- Dependency analysis passed across 3,904 modules and 11,660 dependencies. Project and storage qualification passed 576 document contracts, 105 native storage and transfer regressions, and the portable mobile fixture TypeScript check. The mobile model suite passed all 428 tests with one worker. Three cases in the first parallel run reached the existing five-second test timeout.
- Production desktop core and web builds both completed. The first Vite stages took 5 min 34 s and 5 min 31 s respectively, with the existing bundle-size notice. Chromium passed all 13 selected cases, including all four B54/B55 Geometry regressions, exact Mesh and Curves handoffs, the named comparison cold reopen, keyboard dock adjustments and the new layout-file round trip. All 14 RH production Chromium cases passed, including prepared scenes, decimal grids and exact Field Explorer return.
- The independent `mpmath` 1.3.0 qualification passed 14 probes at 200 reference bits with maximum absolute error of `1.7341e-11` against the `1e-10` tolerance. A separate 50-decimal-digit check gave Gram point 126 near 282.454720823462 and Hardy Z there near −0.0276294988572. The combined native tests independently exercised validated scalar packing, physical unit checks, reference vector fields, contour quadrature and arithmetic replay.
- All four TypeScript no-emit projects passed in 707.68 s. The final compact-control renderer builds completed in 5 min 9 s for desktop and 5 min 6 s for web. Final Chromium passed the two layout cases and all four B54/B55 cases. Two more final-build Chromium cases verified a reversible worker refresh and an authored 5 m distance taken through replay and source-linked Workbook publication.
- The native Electron Geometry and comparison run passed 17 of 18 before the final spacing correction. The rotate case passed both drags. The density case measured 184.89 CSS px after the menu grouping, so the compact strip's vertical padding was removed. The final Electron retest preserved the 180 px threshold and measured Standard at 178.89 px, from 216.89 px on V3. It also measured Guided at 211.04 px and Compact at 171.89 px. It verified that opening the compact tools preserves viewer placement and that keyboard dismissal restores focus.
- Field Explorer passed four Chromium cases, including exact layout and VTK return-state recovery, both 0.5 m/s portable comparison fixtures and the identical-dataset case. Seven combined native research Electron cases passed, including Field Explorer ray fallback, native portability and export, and RH exact probe recovery, pinned local mpmath/Python-FLINT execution and cancellation. The source-build combined smoke also verified the inspected Intel WebGL adapter.

## Hosted regression follow-up

- Field Explorer's Linux Chromium runner found that the open Scientific tools panel intercepted pointer input for Single view. The disclosures now expand below the primary actions in the toolbar. The Chromium case exercises the layout switch at 1024 × 768 with the return-selection disclosure still open, then restores the exact quad checkpoint.
- The narrow Electron hierarchy case expected legacy panel ordering. It now verifies three non-overlapping sections below the toolbar in their current order: viewer, Sources and Inspector. Its keyboard access, provenance and focus-return checks still run.
- The hosted Kernel Lab failure screenshot showed the rendered box even though the WebGL readback returned zero. The Geometry regression now measures the composited canvas in both Electron and Chromium. It retains the minimum 4% coverage and the 2% relative translation tolerance, along with exact scene and undo/redo checks.
- Worker Smoke showed the same mismatch between the displayed canvas and the WebGL readback in the Draft planar picking and wireframe cases. Both regressions now sample the composited canvas at the same ray coordinate or central 15% window, with the original color, occlusion, selection and coverage assertions.
- The final desktop renderer and production web builds completed in 219.26 s and 218.02 s. The two Field Explorer regressions, the three Geometry Electron regressions and the shared Chromium Geometry translation case passed in scoped local runs. The rendering changes do not affect the previously qualified two-pane Mesh workload.

## Visual review

The populated cubic, its mathematical Inspector and the usable viewer bounds were inspected at all five sizes. At 1366 × 768 and 1024 × 768, the wrapped Graph toolbar uses some plot area. At 390 × 844, the application switches to compact navigation and collapsible object and Inspector panels. The Graph title truncates in that compact header.

[1920 × 1080](evidence/live-scientific-v4/graph-1920x1080.png) · [1440 × 900](evidence/live-scientific-v4/graph-1440x900.png) · [1366 × 768](evidence/live-scientific-v4/graph-1366x768.png) · [1024 × 768](evidence/live-scientific-v4/graph-1024x768.png) · [390 × 844](evidence/live-scientific-v4/graph-390x844.png)

[Mesh analysis in the main viewer](evidence/live-scientific-v4/native-mesh-analysis.png) · [Sweep Journey with the exact Mesh face](evidence/live-scientific-v4/sweep-journey.png) · [Field Explorer quad workspace](evidence/live-scientific-v4/field-explorer.png) · [Native RH split workspace](evidence/live-scientific-v4/rh-laboratory.png) · [Reclaimed Geometry viewer space](evidence/live-scientific-v4/geometry-compact-controls.png)

## GPU evidence

- The HC Electron baseline sampled one million exact triangles per pane on the NVIDIA RTX 3080 with ANGLE D3D11 and production `jitless`. Frame intervals were 17.6 ms median, 18.2 ms p95 and 242 ms maximum. Each pane issued one draw. The slowest interval was the fourth of 90. The next slowest was 18.5 ms. The retained CDP sample recorded 16.2 ms of script, 44 ms of task time and zero reported layout or style duration across its sample window. The trace lacks per-frame GPU and compositor attribution, so the 242 ms interval has no confirmed cause. This V4 batch carries forward the existing mesh-orbit receipt.
- The default HC Electron hardware launch used Intel UHD Graphics 770 with D3D11. Chromium's separate native comparison used SwiftShader. Field Explorer's 17³ ray volume release records separate hardware and software orbit, buffer, texture and process observations. These observations cover different workloads and local system load. [HC GPU receipt](HC_141_160_PROGRESS.md) · [Field Explorer GPU receipt](FEX_101_120_PROGRESS.md)
- The V4 Field Explorer Electron smoke independently detected SwiftShader and recorded a 52.9 ms recent frame interval in the 715 × 360 ray volume, with a 4,913-byte texture upload. The 344,060 KiB GPU process working-set observation covers that process. The RTX baseline uses an unrelated two-pane Mesh workload.

## Harness

- The integration uses a dedicated SQLite index under `C:\Math3D-Astra\test-results\astra-live-scientific-v4-mcp.sqlite`. The session's default MCP route pointed to the parent checkout. The dedicated local harness verified the V4 path and seeded 6,072 digest-matched files. The first incremental refresh indexed 66 paths, reused 198 embeddings and computed 55 new embeddings in 12.119 s without errors. It recorded 6,137 files and 20,762 chunks.
- A semantic retrieval returned five candidates in 1.258 s. A bounded local `qwen2.5-coder:7b` review took 7.623 s. Source inspection and contract tests verified generation checks and the bounded workspace validator. Primary and local token counters were unavailable.
- A second incremental pass processed 13 paths, reused 32 embeddings and generated 73 in 7.156 s, with zero errors. The isolated index reported 6,139 files and 20,767 chunks.
- During hosted triage a bounded review used the same checkout and database. Incremental refresh computed 23 embeddings and reused 38 in 4.290 s. Four semantic results returned in 0.637 s, and local Qwen replied in 5.287 s. The source, Playwright traces and platform tests determined the corrections.
- Local receipts were collected by 13:30 CET, about 18 minutes after checkout creation. Build and test timings overlap because independent gates ran concurrently.

## Remaining scope

- Inspector-only layout across modules, a common bookmark browser and additional selection/measurement adapters remain open. Verified Project point measurements require compatible coordinates and a common declared frame. Project measurement and experiment results keep their existing bounded replay scope.
- Dock layouts transfer as module-matched files. Project document state and scientific viewpoints continue using their native persistence contracts. The Field Explorer return file complements the existing automatic promotions. A shared automatic return route for every destination remains open.
- Worst-frame attribution for the isolated RTX outlier, physical-device acceptance, signed installer qualification, external paid compute and formal Lean acceptance remain open. The local RH provider and reference results have a bounded numerical scope.
- Hosted workflow and merge receipts are tracked on the consolidated V4 pull request. The test evidence in this document describes the local candidate.
