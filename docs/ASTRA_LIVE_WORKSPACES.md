# Live scientific workspaces · HC-91–HC-110

The [HC-111–HC-120 handoff](ASTRA_HC111_120_HANDOFF.md) records the subsequent three-window sweep group and cold comparison recovery.

The local branch `astra/hc91-110-live-workspaces` starts at `e99118fbf`. At checkout, fetched main `5fe800332` did not contain the accepted PR revision. The isolated worktree is `C:\Math3D-Astra\test-results\hc110`. The base tree contains no tracked `AGENTS.md`.

## Using the workspaces

| Milestones | Entry point and behavior |
|---|---|
| HC-91, HC-92 | `dd073a536` adds a typed selection channel with a revision key, expected sequence, synchronous delivery and explicit unsubscribe. A nested update is rejected during delivery. [Field Explorer and RH adapter boundaries](LIVE_SCIENTIFIC_SELECTION.md) |
| HC-93, HC-94 | **Curves → Curves study → Plot in Graph** offers opt-in **Link live Graph and Curve stations** on a matching profile. Enable it in each window of the same saved Project. **Curves study → Sweep → Start sweep Journey → Linked station profiles** binds the curvature and angle plots to real sweep stations and the native Mesh selection. The angle uses the first indexed incident triangle. |
| HC-95, HC-96 | **Geometry → Mesh flow → Start Journey → Mesh → Preview refinement → Compare meshes** opens independent native 3D surfaces. Drag either pane with **Link cameras** enabled to move the other. Uncheck to inspect separately. **Reset cameras** frames the source bounds. |
| HC-97, HC-98 | **Journey history** exposes the checked branch-local visit list. Revisit a step without creating a new branch. After forking and previewing, **Compare branch** recomputes the parked recipe and shows face count, area and worst shape differences. **Restore branch** restores the checked Project frame. |
| HC-99, HC-100 | The comparison toolbar switches Single, Split or Quad, adjusts pane width by pointer or keyboard, and saves or replays an exact selected face for the current branch and generation. Compact panes stack vertically. |
| HC-101, HC-102 | From the Geometry Journey guide, **Construction dependencies** opens the Atlas at the source. Its expandable dependency tree shows descendants, shared nodes, status and revision. **Review affected objects** opens the source's triage plan. Regeneration uses the existing Geometry dependency and revision machinery. |
| HC-103, HC-104 | After accepting a repaired tube station, **Compare meshes → Compare approved repair stations** shows both retained 3D snapshots and the approved pair. Repair readings include minimum angle. Old Projects can omit that reading. The retained pair of 3D repair buffers is session-local. Ordinary refinement compares dimensionless triangle shape using the child's recorded parent. |
| HC-105, HC-106 | Quad mode links the native face selection, a window of up to 128 consecutive profile samples and an inspector with parent, child, revision, fingerprint and before/after values. Picking a source triangle uses its first indexed child. |
| HC-107, HC-108 | **Analysis → Face evidence → Export Workbook snapshot** embeds the checked Journey frame. **Replay Workbook or face report** validates it against the current Geometry Project, recomputes the indexed patch and numerical readings, and restores the frame or selects the verified report face. Older Workbooks can still be read as snapshots. `c47c950bc` covers the model and replay contracts. |

## Qualification scope

The local batch ran from approximately 11:36 to 12:17 Europe/Warsaw on 1 January 2027. The scientific, Electron, renderer and test TypeScript no-emit gate passed. The renderer typecheck passed again after the camera subscription change. Build and test timings overlap across processes.

The UI integration is in `d1ee06c3d`. The selection, numerical replay and profile components are in `dd073a536`, `c47c950bc` and `0aadc3358`. Desktop and web production builds passed. The desktop renderer compilation took 4 min 57 s and the web compilation took 5 min 8 s. Vite reported large chunks.

The full renderer run passed 7,375 cases with two optional live-runtime skips. After the camera lifecycle change, the affected renderer contracts passed 364 cases. The native kernel passed 740, the CLI passed 20, and the Project suite passed 571 document contracts plus 105 native storage and transfer cases and its portable fixture TypeScript check. Counts from the focused and full runs overlap. Dependency boundaries passed for 3,802 modules and 9,831 dependencies.

The final production web build passed all 12 cases in the scoped Chromium run (2.6 min) plus the separate construction-tree and Workbook replay case (10.9 s). The tests included bidirectional station updates between two Project windows, two native repaired-tube scenes, exact sweep seam return, keyboard resizing and stacked panes at 390 × 700. They also checked that the linked camera followed an orbit, the independent camera held its position and the native canvas survived the leadership change. All four B54/B55 tests passed, including Full Geometry restoration outside a Journey. Both Electron cases passed in 36.7 s, including offline reopen of an active Full Journey and transfer of its exact face to Native mode.

The first production build exposed a Windows basename collision between the numerical model and the React comparison component. The model now has a distinct filename. A two-window test initially interacted with a hidden workspace and then an ambiguous slider label. The corrected test exercises each visible window directly. Camera testing also exposed a renderer effect tied to leadership changes. Leadership now switches through the existing controls subscription. The final regression reads camera positions because a linked scientific face selection can change both images even while camera positions are independent.

HC-109 recorded 90 frame intervals during a scripted native comparison transition in each renderer. Chromium measured p50 16.7 ms, p95 33.3 ms and maximum 133.4 ms, with 72,200,000 bytes of JS heap at the end of sampling. Electron measured p50 16.7 ms, p95 16.8 ms and maximum 100.0 ms, with 81,400,000 bytes of JS heap. Both runs used the small Geometry refinement fixture. These readings cover a single interaction and a point-in-time JS heap sample. [Chromium intervals](evidence/hc110/hc110-browser.json) · [Electron intervals](evidence/hc110/hc110-electron-release.json)

The dedicated Astra MCP is bound to the parent checkout, not the isolated worktree. Incremental refresh skipped 5,871 entries with zero errors and left 5,861 files and 19,951 chunks. One semantic search and one bounded local Qwen 7B review were used. The production integration and tests were checked directly in the isolated worktree. Per-model token counts and attributed GPU usage were unavailable.

The two-window broadcast was qualified for a verified native Curve profile. Mesh face, station and sample links were qualified within the active sweep Journey. A three-window broadcast among independently opened Mesh, Graph and Curves documents remains open. Route-history replay is scoped to the Geometry/Mesh Journey. Repair measurements survive Project serialization; simultaneously reopened historical repair buffers and independent camera poses across a cold restart remain open.

The new Workspace scope retains the HC-90 AP baseline. Cross-device performance budgets (AP-08, AP-23), physical-device and accessibility acceptance (AP-12, AP-24), broader Curve editing (AP-17, AP-18) and installed-platform recovery (AP-20–AP-22) need separate evidence. Field Explorer and RH module-specific implementations belong to their independent tracks. No installer, external-provider, physical-device or Lean execution was performed.

| AP requirements | Status after HC-110 | Scope |
|---|---|---|
| 01, 02, 04, 07, 09–11, 14–16 | IMPLEMENTED in the baseline | Existing numerical and contract qualification carries forward. |
| 03, 13, 19, 20, 22 | PARTIAL | The face Workbook recomputes its numerical table and returns to a checked Project frame. The face report revalidates its source, branch, correspondence and readings. Other report families and wider command parity remain open. |
| 05, 06 | PARTIAL | Before/after tube views and angle readings extend inspection. General intersection surgery and curved feature-preserving collapse remain open. |
| 08, 12, 23, 24 | PARTIAL | Local desktop and responsive Chromium evidence covers the tested comparisons. Large-scene budgets, assistive hardware, release platforms and live engines remain open. |
| 17, 18, 21 | PARTIAL | Linked Curve stations and the native Mesh sweep are exercised. Wider editing history, cold sweep-session replay and device workflows remain open. |
