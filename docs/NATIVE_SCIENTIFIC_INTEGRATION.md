# Combined native scientific workspaces

## Local candidate

The integration worktree is `C:\Math3D-Astra\test-results\hc90` on `integration/native-scientific-workspaces`. The fetched main was `5fe800332`. The Journey checkpoint `a6ea1858c` includes the recovered implementation `557e71946` and the qualified native integration `cf5eb4ec8`. Merge `b727e8c2a` brings in Field Explorer `365dfdb0e`. Merge `8759b3237` brings in RH Laboratory `5e3527dcc`. Both merges retain their parents.

The shared App host installs the RH research workspace directly in the main viewer. Opening its sampled field lends the main workspace to the field receiver. Returning restores the appropriate RH host, probe, field component, slice, camera and research layout. Projects saved through the older Graph gallery still open in their original study. The host uses the Field Explorer branch's physical-coordinate adapter to stage Project field selections.

## Find the workspaces

| Workspace | Navigation in the desktop app |
|---|---|
| RH Laboratory | **Complex Analysis → RH Laboratory**. **Critical Strip** opens the linked landscape and domain. Use **Viewer layout** for one, two or four panes. **Guided**, **Full** and **Native** switch presentation. |
| RH sampled field | In **Critical Strip**, choose **Open in Field Explorer**. Pick a grid point or surface point, then **Return to RH field probe**. |
| Scientific Field Explorer | **Graphs → More → Author → Scientific Field Explorer**. The **Field workspace mode** and layout controls are in the field toolbar. For a prepared source use **Projects → Starter projects → Guided** and open the field-line profile study. |
| Geometry construction | **Geometry → Box study → Start Journey**. Use **Native** for the construction in the Geometry viewer, or **Split** for its inspector. |
| Geometry to Mesh | **Geometry → Mesh flow → Start Journey**. Advance to refinement, choose a source triangle and use **Native** to inspect the prepared Mesh. |
| Graph calculus | **Graphs → Graph study → Start calculus Journey**. Advance to the integral step and choose **Add function and inspect in Graph**. Use **Return to study** to go back to that step. |
| Curves sweep | **Curves → Curves study → Sweep → Start sweep Journey** opens the prepared sweep in Mesh. The Journey toolbar links its face to the original Curve stations and the quality plot in Graph. |
| Reopen a saved investigation | Choose **Save Project** in the study, reopen the app, then choose the saved entry in **Projects**. |

## Combined revision qualification

The accepted local qualification at `50be13487` recorded **8,830 passing test executions and two skips** across the full renderer (7,372), Project (676), kernel (740), CLI (20), Chromium (17) and Electron (5) suites. The total excludes the additional 262-test focused run. Some suites exercise overlapping contracts. Publication ancestry was checked against fetched main `5fe800332` and all three qualified handoffs.

| Local check | Result |
|---|---|
| Production desktop and web | Both passed. Desktop renderer compilation took 5 min 50 s and web compilation took 5 min 46 s. Vite reported large chunks. The desktop identity references the production merge `8759b3237`. |
| Kernel dependency boundaries | Passed across 3,796 modules and 9,816 dependencies. |
| TypeScript | The no-emit checks for the scientific kernel, Electron, renderer and E2E code all passed. |
| Complete renderer unit suite | 7,372 passed, two skipped in 306.24 s. The skips require live Sage and external scientific Python. |
| Focused Journey, Field and RH renderer contracts | 262 passed across 50 files in 39.84 s. These overlap with the full renderer run. |
| Projects | 571 named contracts, 105 native storage and transfer regressions, and the portable mobile fixture TypeScript check passed. |
| Mathematical kernel | 740 tests passed across 49 files in 25.36 s. |
| Scientific CLI | The CLI bundle built and all 20 tests passed in 20.33 s. The script's root `npx vitest` invocation hit a cache permission error. The same test file ran with the repository's installed renderer Vitest. |
| Chromium | All 17 passed in 1.8 min against the web production build. Coverage includes synchronized Field views, RH field/contour handoffs, saved camera and exact probe, Guided/Full/Native transitions, native construction, repaired tube, calculus and the Curves–Mesh–Graph seam return. |
| Electron | All five passed in 1.7 min against the desktop production build. Coverage includes offline Mesh Project reopening, exact physical-station return, Field → Graph → Workbook and restart, RH restart, and a native Critical Strip → Field → RH round trip. |

The local Field Explorer Chromium test measured 2,258.8 ms for the quad layout, preview and linked-camera interaction sequence. Sampled JS heap peaked at 72,200,000 bytes with 32 MiB of deliberate pressure. The measurement covers the fixture and scripted interactions, including action waits.

The Electron split-to-quad transition at 1440 × 900 had a median frame interval of 16.70 ms, p95 of 16.80 ms and maximum of 33.37 ms over 90 intervals. These observations apply to this machine and interaction. [Frame samples](evidence/native-scientific-integration/split-to-quad-frame-times.json)

## Desktop inspection

The 1920 × 1080 capture shows the Critical Strip landscape and domain coloring side by side, with the shared probe and numerical inspector visible. The 1440 × 900 capture shows all four panes, including the selected slice and source samples. The pane contents scroll independently. Both captures were opened for visual review and their pixel dimensions were verified. [1920 × 1080 split](evidence/native-scientific-integration/combined-1920x1080.png) · [1440 × 900 quad](evidence/native-scientific-integration/combined-1440x900.png)

A separate production desktop launch in an isolated inspection profile verified that the Scientific Field Explorer opens from the Graph toolbar with a fresh document. It then opened the RH research workspace from Complex Analysis. [Field Explorer on direct entry](evidence/native-scientific-integration/field-explorer.png)

## Remaining acceptance and harness evidence

Physical devices, installers, live external providers and local Lean execution are **NOT_RUN** for the combined revision. Synchronization within the RH workspace and explicit inter-module handoffs passed. Concurrent selection broadcasts across independently open Graph, Curves and Mesh sessions, and a cross-device performance budget, remain open. The scope of the earlier AP reconciliation is recorded in the [HC ledger](ASTRA_NATIVE_SCIENTIFIC_PROGRESS.md).

The local Astra MCP reported `C:\Math3D-Astra`, 5,861 files and 19,951 chunks using `nomic-embed-text`. Its index covers the original checkout. Two bounded `qwen2.5-coder:7b` routing reviews were advisory. The review supplied with the merged App source took 4.34 s end to end. Production-build browser and desktop tests independently exercised that routing. Per-model token counts, attributed GPU use and per-call inference times were unavailable. Combined build and test commands ran concurrently from 00:28 to 00:38 local time on 31 December 2026.
