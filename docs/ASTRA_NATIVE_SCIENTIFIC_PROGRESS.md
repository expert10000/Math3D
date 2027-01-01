# Astra Native Scientific Workspaces · HC-71–HC-90

The [live workspace follow-up](ASTRA_LIVE_WORKSPACES.md) records the local HC-91–HC-110 candidate.

The qualified Field Explorer and RH Laboratory handoffs arrived after the milestone checkpoint below. The [combined integration ledger](NATIVE_SCIENTIFIC_INTEGRATION.md) records the merge parents, desktop navigation, acceptance results and screenshots.

The local candidate starts from main `5fe800332`, which includes Field Explorer #293 and RH Laboratory #294. Merge `29053ce0a` preserves recovered head `557e71946` and previous integration `cf5eb4ec8`. The branch is `integration/native-scientific-workspaces`. The [recovery ledger](native-journeys/acceptance.md) records the historical A01–A16 gates and the earlier production runs.

| Milestones | Candidate behavior | Remaining evidence |
|---|---|---|
| HC-71 | Recovery history, contracts, implementation, prototypes and qualification audited against current main. Recovery-only merge passed 35 prototype and 81 focused tests. | A01–A16 remain an explicit release matrix. |
| HC-72, HC-74, HC-86 | The Mesh borrower prepares the replacement before changing workspace handles, skips repeat installation under the same owner and restores the original adapter and edit history on rollback. Graph scene publication remains a single native edit. | A staged activation failure is tested at the scope level. Viewer context loss and every interleaving remain open. |
| HC-73, HC-83, HC-84, HC-89 | Geometry and Mesh offer Guided, Full, Native and Split. Graph has Guided lesson controls, a Full numerical inspector, Native plot inspection and a keyboard-resizable Split inspector. Compact Split stacks above the plot. | Physical touch, screen readers and installer tests are NOT_RUN. |
| HC-75–HC-79 | Geometry construction and Mesh refinement open in their native workspaces. Calculus carries its function, viewport and probe into Graph and restores the lesson on return. A verified Curves sweep traverses Mesh and Graph and can return through either exact seam candidate. | Broader Curves editing history and persistent route switching remain open. |
| HC-80 | App registers Field Explorer Project checkpoints and RH sampled fields with their existing renderers. RH opens the sampled field in the main workspace and returns the selection, component, slice direction and surface choice to the study. | FEX-41–60 and RH-S17–32 require qualified local handoffs. |
| HC-81, HC-82, HC-87 | Refined faces, sweep parameters, Mesh cameras/FOV, layer preferences and branch-local guide state are carried by existing sources or checked Project frames. Legacy v3 fields retain their checksum representation. Tampered frames and same-shape changed sweep copies are rejected. | Saved Graph lesson and temporary sweep-session recovery remain open. |
| HC-85 | Existing Geometry refinement overlay and route comparison remain available. Graph Split shows the live native plot beside matched left/right numerical readings of the retained lesson. | Simultaneous before/after 3D viewers and compare-camera synchronization remain open. |
| HC-88 | Superseding a science activation settles outstanding readiness promptly. The scope test verifies no repeated adapter preparation, and the Chromium Graph check asserts the same plot across presentation changes. | Full device/frame-time/memory budget suite is NOT_RUN. |
| HC-90 | This ledger separates new local evidence from recovery receipts and records the companion handoff state. | Combined qualification requires both qualified companion handoffs. |

## Local qualification

- `29053ce0a` merged the recovery after 35 prototype cases (0.13 s) and 81 focused tests (5.62 s).
- `9321de66d` covers scene ownership, stale selections and cancellation. `438805e99` records optional guide state for the current and parked branches. The final focused run passed 92 tests across 11 files (21.60 s). The Graph handoff suite then passed four cases with expanded assertions for analytical area and redo.
- `npm run test:projects:contracts` passed 569 named contract cases (100.93 s), 105 storage and transfer regressions (42.08 s), and the portable fixture TypeScript gate.
- `npm run typecheck:noemit` passed. The dependency check passed across 3,776 modules and 9,778 dependencies. The desktop source build passed (renderer 5 min 41 s) and the integrated web build passed (7 min 27 s). Vite reported large output chunks.
- Eight Chromium routes passed in the integrated web build. Five exercised the Geometry, Mesh, calculus, repaired tube and sweep Journeys. The other three covered Field Explorer keyboard layout, RH Project/report replay and exact RH probe return from the main workspace. The calculus route checked native plot identity, keyboard dock sizing and a 390 × 700 view.
- The final viewer wiring is in `60ec14b33`. The final web rebuild took 6 min 14 s. Both focused Graph browser tests passed (21.3 s), including the check that reopening the same scene keeps one publication.
- The Electron cold-reopen test passed in 16.0 s, restoring Full guide state and refined face 7 offline before switching to Native. The Electron repaired-route regression passed in 1.3 min. The first sandboxed launch crashed and the first offline retry timed out in teardown after all scene assertions passed. The successful run restored network emulation before closing the test app.
- The independent references include box volume 1.92 u³ with child face 7 mapped to source triangle 5, circle curvature 1 with both exact seam choices, and odd cubic signed integral 0 and unsigned area 1.5 over [−1, 1].

Receipts are in the original checkout under `test-results/hc90-*.log`. Elapsed local work from the initial checkout audit through the qualified viewer commit was approximately 28 minutes. The suite timings above overlap where checks ran independently.

The last inspected companion heads were `astra/field-explorer-fex41-60` at `69b67824e` and `feature/rh-complex-analysis-s17-s32` at `83fc21727`. Both awaited qualified handoff. The current candidate uses the #293 and #294 baselines. When the newer RH handoff is qualified, its contour/index return controls and this branch's main sampled-field registration are both part of the App integration check.

## AP status

The [HC-70 AP reconciliation](ASTRA_PROFESSIONAL_PROGRESS.md#ap-reconciliation-through-hc-70) is the baseline. This batch adds scope, presentation, exact replay and local compatibility evidence for the existing AP-03, AP-08, AP-12, AP-17, AP-18 and AP-20–AP-24 gaps. Their PARTIAL states remain. The implementation status of previously qualified AP requirements is unchanged.

## Local harness

The dedicated MCP reported `C:\Math3D-Astra`, slot `astra`, and `C:\Math3D-Hybrid\data\astra.sqlite`, with 5,861 files and 19,951 chunks. The incremental refresh took 15.2 s, skipped 5,871 entries and reported zero indexing errors or new embeddings. The root index covers the preserved main checkout. Integration source was read directly in its separate worktree.

One semantic search returned five matches in 16.7 s measured at the caller. Two bounded `qwen2.5-coder:7b` reviews took 9.7 s and 14.8 s end to end. Source inspection and regressions independently checked the identified ownership and compatibility risks. Primary, cached and output token counts and local model token/inference breakdowns were unavailable. One GPU snapshot showed 84% utilization and 782 MiB used of 12,288 MiB, without per-process attribution. No managed API was used.
