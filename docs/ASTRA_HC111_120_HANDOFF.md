# HC-111–HC-120 local integration handoff

The [HC-121–HC-140 handoff](ASTRA_HC121_140_HANDOFF.md) records the large-mesh renderer measurements, portable repair recovery and packaged peer-window acceptance.

The existing `astra/hc91-110-live-workspaces` worktree at `C:\Math3D-Astra\test-results\hc110` advanced from `659747825`. The five HC-91–110 commits are ancestors. Field Explorer and RH's independent branches are outside this batch.

| Commit | Shared implementation |
|---|---|
| `cc517bab5` | `renderer/src/journeys/syncGroup.ts` defines the ordered selection envelope. `packages/core/src/curveMeshFaceStations.ts` uses binary lookup without changing indexed seam membership. |
| `ce9b91ba8` | `MeshFlow.tsx`, `meshFlowProject.ts`, `LiveComparison.tsx` and `comparisonCheckpoint.ts` restore a historical repair surface and regenerate the validated repaired surface. They save independent camera positions, targets, up vectors and FOV with view presentation. |
| `c2bd99493` | `App.tsx`, `SweepJourneyBar.tsx`, `SweepSyncControls.tsx` and `sweepSyncProject.ts` bind three independent native workspaces to the same Project sweep. |
| `fe32a155a` | `SurfaceViewer.tsx` uses comparison-owned read-only CPU arrays and disposes per-view GPU geometry when replacing a frame. The standalone comparison fixture mounts two actual native viewers and measures the configured triangle tiers. |

## Three-window recovery

1. Save a Project with a Curve profile. Start **Curves study → Sweep → Start sweep Journey** on that Curve.
2. In Mesh, choose **Create Project selection group** when the quality reading is available. Enable **Link this workspace**.
3. In two other windows using the same profile or browser origin, open the same saved Project. Open the corresponding Curve through **Graphs → Show in Curves** so the active source revision matches.
4. Keep one window in Curves. In the other, return to **Graphs → Plot group stations**. Enable **Link this workspace** in both.
5. Pick a Mesh face, Graph row or exact Curve station. Use **Open group sweep** in Mesh after reopening a window. The saved group restores the bounded sweep and resumes the local link preference and verified selection. Loading the application shell still follows the host's normal offline behavior.

One group is stored per Project on the current origin and profile. Each event carries a revision, logical clock, sender and indexed pick. Concurrent events use logical-clock order and a stable sender tie-break. Older, duplicate, mismatched and out-of-domain events are rejected. Live delivery uses BroadcastChannel and the local selection checkpoint converges by the same event ordering. Applying a remote update suppresses republication. Mesh-to-Curve chooses the first exact indexed corner station when a face has more than one candidate. Curve and Graph rows preserve the exact selected parameter and its incident indexed face. Remote views accept only mapped samples.

## Repair comparison recovery

After approving the matched repair station, use **Compare meshes → Compare approved repair stations**. Orbit or unlink cameras, choose **Capture Project view**, then save the Project. Reopen the Project, resume the analysis and open **Compare meshes**. The Project retains the original preview buffers and correspondence. The repaired preview is rebuilt from the saved source and verified against the recorded fingerprint and face. Binary history has a 1.5 MB per-snapshot limit. Larger historical previews remain available during the live session and show a persistence limitation. Source and camera mismatches fail validation. Legacy Projects keep their ordinary repair readings.

## Field Explorer and RH boundary

The shared envelope accepts finite physical coordinates with explicit units and exact complex literals as text. Field Explorer remains responsible for selected layer, sample lattice, units and document generation. RH Laboratory remains responsible for parsing exact literals, verifying its sampled grid and preserving masks and manifest identity. The native adapters retain ownership of those checks. This batch adds envelope and generation contract coverage without subscribing the independent Field Explorer or RH workspaces to the sweep group.

## Performance and release gates

The two-view native fixture uses 50,000, 250,000 and 1,000,000 indexed triangles per pane at 1440 × 900 in local Chromium. It measures 90 frame intervals during a scripted orbit and records peak sampled JS heap. This is a raw renderer workload with full interaction quality. The Geometry Journey's existing 50k inspection limit still applies. Process working set and GPU memory were unavailable. Full-quality 1M comparisons exceed an interactive frame budget on this host. AP-08 and AP-23 remain partial.

| Triangles per pane | p50 (ms) | p95 (ms) | Max (ms) | Sampled peak JS heap |
|---:|---:|---:|---:|---:|
| 50,000 | 16.7 | 16.8 | 99.9 | 74,655,525 bytes |
| 250,000 | 16.7 | 216.7 | 233.3 | 85,419,891 bytes |
| 1,000,000 | 783.4 | 816.6 | 816.7 | 132,491,995 bytes |

All three fixtures mounted both viewers and removed both native viewer hosts on release. The recorded startup time includes the local Vite server's module work, particularly for the first case. Build work overlapped the sample runs. These are point measurements on this host. [50k raw receipt](evidence/hc120/comparison-50000.json) · [250k raw receipt](evidence/hc120/comparison-250000.json) · [1M raw receipt](evidence/hc120/comparison-1000000.json)

The dedicated Astra MCP reported the parent root `C:\Math3D-Astra`, 5,861 files and 19,951 chunks. It exposes no checkout selector. The isolated sources were inspected directly. Two bounded Qwen 7B reviews of supplied excerpts returned in 6.16 s and 3.68 s end to end. Per-model token counts and attributed GPU measurements were unavailable.

No installer, physical-device, external-provider or Lean qualification was run. Cross-origin, cross-device, exported-package group recovery and packaged three-window Electron acceptance remain open. No remote publication was performed.

## Local receipts

The final production build inputs match the source at `fe32a155a`. Desktop renderer compilation took 6 min 39 s and the web build took 6 min 35 s. Both emitted the existing Vite chunk-size notice. The focused Journey and study suite passed 354 tests, the Field Explorer and RH boundary suite passed 187 tests, and the mathematical kernel passed 740 tests. The Project suites passed 571 document contracts and 105 storage and transfer regressions. The portable TypeScript fixture check passed after correcting the union-type guard on immutable Mesh buffers. The dependency check passed across 3,809 modules and 9,849 dependencies. Focused test counts can overlap.

Command logs live under `C:\Math3D-Astra\test-results\hc120-*.log`. The browser and desktop acceptance artifacts were originally written under `test-results/hc120-release` and `test-results/hc120-electron-release` in the isolated worktree. A later diagnostic cleared that ignored output directory. The command logs and checked-in benchmark receipts, including all 90 raw intervals per run, remain available.

The final production Chromium run passed all 11 cases in 1.9 min, including four B54/B55 cases, active Journey guide and exact face recovery, and a three-window Project opened while offline. Electron passed both native acceptance cases in 19.6 s. Earlier browser attempts exposed a missing source activation in the Graph-window test and a timeout in the development server. The final regression restores the exact source Curve in each window and exercises the production build.

The supplemental Chromium run passed native Field Explorer layout and linked cameras, the RH research workspace route and its Field handoff, and linked versus independent native comparison cameras with the original canvases retained. All three passed in 27.9 s. The adapter evidence is limited to the mainline snapshots in this integration branch.

The final no-emit TypeScript gate passed for the scientific kernel, desktop, renderer and E2E code. Local execution spanned approximately 12:28–12:59 Europe/Warsaw on 1 January 2027, with several builds and checks overlapping.
