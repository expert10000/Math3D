# Professional Field Explorer delivery plan

Audit base a3660dd82, isolated astra/field-explorer-20261229. Read alongside
[SCI](scientific-field-explorer-roadmap.md), [GF](graph-field-explorer-convergence-roadmap-2026-11-03.md)
and [handoff](project-handoff-contract.md). Rows describe gates, not release claims.

## FEX-01 capability audit

* SCI-01–04,07,18 already bind regular axes, checked dataset transfers, saved references,
  orthogonal slices, probes and overlays. GraphsWorkspace owns the session and opens
  vectorfield3d/VectorField3DPanel, whose existing native grid contains ArrowView,
  SliceView and FieldExplorerBaselineViews. Do not fork FieldExplorerLab or create a window.
  Existing split/quad use one 3D orbit and independent slice cameras. Comparison takes
  precedence over layout and does not forward camera or rectangle state.
* SCI-05–06,08–09,12–14 own solvers, calculus, topology, iso, fixtures, seed groups
  and inspection. SCI-10–11,15–17,19–24 cover adapters, playback, rendering,
  reports, Theory, capabilities, geometry, accessibility and release. Their proposals
  are not evidence of shipped backends. Preserve capability and verification gates.
* GF-01–07 own derived sources, provenance and inspector routes. GF-08–23 own
  spatial operations including GF-18 volume metrics. GF-24 exports the checked
  physical centerline norm through projectComparisonProfileRows. GF-26–65 add
  rebase, temporal, overlap, tensor, topology, mobile and transport work. GF-34
  overlap interpolation must never silently replace the exact native lattice.
* Core vectorField3DDocument validates exact workspace keys. fieldExplorerWorkflow
  pins a snapshot-of document and resolves its exact generation. math3dProject
  serializes mixedWorkspace checkpoints. Keep display edits outside scientific identity,
  legacy bytes unchanged and derived pixels out of Projects. Missing or changed B
  and failed bundle verification withhold values. Never synthesize measurements.
* HC-51–60 touches GraphsWorkspace on astra/professional-followup-3. Keep the
  comparison inspector return action local and review that hunk at integration.
  JN branch e8363c7e4 supplies no shared host contract. Keep a field-only adapter,
  no shell routing, global shortcuts, translation inventory or shared Journey edits.

## Delivery sequence and acceptance

|Gate|Change and observable check|
|---|---|
|FEX-01|Trace above owners and compare current checkout with advisory search before edits.|
|FEX-02|Group native view, analysis and Project actions. Disable unavailable operations for scalar sources.|
|FEX-03|Adjust either side width with keyboard ranges and collapse independently without losing state.|
|FEX-04|Switch single, split, quad and pinned A/B/Δ in place. Leave comparison visibly on layout change.|
|FEX-05|Share physical plane, probe and slice camera across matching maps. Retain independent 3D orbit.|
|FEX-06|Extend Project hierarchy with map visibility and opacity. Distinguish shared A/B, signed and norm legends.|
|FEX-07|Recover bounded panel preferences and scientific workspace. Check tab focus and narrow stacking.|
|FEX-08|Map guided, native and split host intents to field actions. Test without a Journey dependency.|
|FEX-09|Validate finite nonnegative thresholds with explicit units, strict boundary and missing policy.|
|FEX-10|Mark exceeding cells without changing scale or measurements. Verify equality stays clear.|
|FEX-11|Share physical rectangle with the existing bounds editor. Exclude other planes and clipped cells.|
|FEX-12|Report valid count, extrema, mean, RMS and strict exceedance. Check empty and constant subsets.|
|FEX-13|Round-trip settings and source pair through portable Project. Reject invalid recipes and stale generations.|
|FEX-14|Bin eligible errors and sweep the same threshold rule. Check conservation and monotonicity.|
|FEX-15|Use saved GF-24 physical difference profile and return to exact source A. Withhold stale navigation.|
|FEX-16|Compare relative, angular and symmetric normalized errors against zero, parallel and opposed vectors.|

## Proposed continuation after consolidated desktop qualification

|Gate|Dependency, delivery and exit condition|
|---|---|
|FEX-17|After 16, publish a versioned region result with both generations. Replay agrees with preview.|
|FEX-18|Bind 17 to Workbook evidence. Changed inputs invalidate the card on reopen.|
|FEX-19|Extend GF-24 to arbitrary in-plane transects with gaps. Reverse endpoints reverse rows.|
|FEX-20|Link Graph brushing to 19. Round-trip a physical interval without event loops.|
|FEX-21|Expose GF-34 overlap as explicit opt-in. Show native versus interpolated counts.|
|FEX-22|Propagate interpolation uncertainty from 21. Validate linear and curved manufactured fields.|
|FEX-23|Add area-weighted ROI reports after 17. Constant integral equals area times value.|
|FEX-24|Compare saved regions after 23. Block incompatible units and disjoint planes.|
|FEX-25|Drive A/B from GF-27 frames. Reopen with one missing frame and withhold that pair.|
|FEX-26|Plot exceedance over 25 with explicit times. Missing frames remain gaps.|
|FEX-27|Link 26 to GF-28 pathlines. Verify frame and probe follow physical time.|
|FEX-28|Annotate GF-52 surface events on 26. Check topology changes break correspondence.|
|FEX-29|After 16 add percentile scales with saturation labels. Confirm statistics stay invariant.|
|FEX-30|Offer accessible palettes and patterns after 29. Audit grayscale and keyboard descriptions.|
|FEX-31|Profile quad and 25 under memory pressure. Record peak bytes and interaction latency.|
|FEX-32|Move costly reductions identified by 31 to existing jobs. Cancel stale generations and compare CPU output.|
|FEX-33|Budget transfer reuse after 32. Reverify changed bytes before every cache hit.|
|FEX-34|Once JN contracts land bind 08 to host lifecycle. Test back, resume and ownership in three modes.|
|FEX-35|After HC inventory stabilizes localize 34 and scientific units. Check long labels and decimal entry.|
|FEX-36|After 30 and 35 test touch rectangle editing on physical devices. Preserve accessible alternatives.|
|FEX-37|Round-trip 17 via mobile handoff. Detect concurrent desktop edits and preserve both copies.|
|FEX-38|Export a reproducibility package after 18 and 37. Replay offline with explicit missing-source diagnostics.|
|FEX-39|Run cold browser, Electron and device matrix after 33–38. Record regressions and resource budgets.|
|FEX-40|Review SCI-24 evidence, migrations, rollback and supported capabilities. Require integration signoff before release.|

## Desktop contracts delivered in this branch

* The workspace retains the existing preview actions. A/B/Δ requires a resolvable
  Project pair and defaults to identical physical lattices. Verified bundles
  can opt into the physical overlap policy described below. The two sides share a scale.
  Signed Δ remains centered at zero and the magnitude scale starts at zero.
  Opacity zero hides a map. Panel widths and collapse flags are local UI preferences.
  Cameras, display settings, clip, probe and linked rectangle are Project state.
* Quad camera linking synchronizes zoom and normalized centers across the three
  orthogonal maps. Physical synchronization is separately controlled by the existing
  probe link. The 3D orbit keeps its own projection. Guided opens field guidance,
  Native honors restored layout, Split requests the native two-view workspace.
  The optional journeyMode prop is ready for JN host adoption.
* Choose two sampled points in any combination of A, B and Δ. On Δ, arrows move
  the candidate and Enter accepts each corner. The existing overlayRegion bounds
  are shared with the Inspector. A rectangle on another plane withholds statistics.
  Only sample centers within the inclusive rectangle and physical clip participate.
  These sample counts are unweighted. Region evidence separately integrates area.
* A strict greater-than test uses the stored binary64 values before display rounding.
  Absolute means |selected Δ channel| in field units. The independent vector
  measure always uses ‖A−B‖. On the magnitude map the two measures coincide.
  On the p map, A=(0,3,0) and B=(0,1,0) give absolute p error 0 and vector error 2. The other modes use full vectors
  independently of the displayed channel. Relative = ‖A−B‖/‖B‖, normalized =
  ‖A−B‖/(‖A‖+‖B‖), angular = angle between nonzero vectors in radians using
  the half-angle formula. Undefined ratios and angles are counted separately.
  Empty support yields no metrics. RMS and mean scale by the maximum before
  reduction. Histogram bins include their lower boundary and the last includes
  its upper boundary. Sensitivity rows are selectable and use the same predicate.
* Changing the measure resets the threshold. Changing the map preserves
  the measure and threshold. The Project stores the view recipe. Saving a region
  additionally records a pinned result. Edits to A recompute the display against the exact saved B.
  The existing GF-24 Graph operation is the saved grid's central x profile of the
  vector-difference norm. It does not claim to plot a rectangle, signed channel
  or normalized sample series. Return navigation checks the current result and
  uses the matching live A generation or the Project checkpoint.
* Existing readers that enforce exact keys require this update for the optional
  analysis, opacity and camera fields. Unedited legacy checkpoints retain their
  original representation. No migration of shared Journey or HC infrastructure.

## FEX-17–28 workflow and numerical contracts

1. Save both fields in a Project. In A/B/Δ choose a measure and a rectangle.
   Edit either physical endpoint or reverse the transect. Save region study
   creates a versioned analysis result and ordered analysis-of relation, then
   save the Project. Restore saved region lists current studies for that pair.
   Identical recipes reuse the same result. Source revision, structural hash,
   verified transfer, plane, clip, policy, line and summary participate in replay.
2. In Project results choose Create verified region Workbook. The reference
   retains the result identity. Publication and card rendering recompute against
   both Project checkpoints. Losing a required transfer or changing B withholds
   values. Focus changes and scientific re-verification invalidate loaded evidence.
3. Open transect in Graphs sends 16 evenly spaced physical distances, including
   both endpoints, through GF-24. The ordinate is the selected nonnegative error.
   Analytic sources use direct evaluation. Bundles use verified trilinear samples.
   Outside-domain, clipped and undefined samples become gaps. The transect can
   extend outside the rectangle. Both in-plane axes must use the same unit.
   Drag the profile or use its distance sliders in either Inspector. The interval
   is session state keyed by result. Return restores the plane and shows that
   segment in the native Δ map. Saved recipes retain the whole line.
4. For nonmatching verified bundles explicitly choose physical overlap. GF-34
   checks the frame, units and overlap. A retains its sampled plane. B is
   evaluated at those A nodes inside common support, without extrapolation.
   The reported counts classify native and interpolated B samples separately.
   For each off-grid axis compare the fine interpolation with a stencil widened
   by one adjacent node on either side where possible. Sum the directional
   vector discrepancies. Native nodes have zero resampling spread. An off-grid
   two-node axis lacks an independent estimate. Propagate this empirical radius
   through the error measure, then reduce lower and upper RMS and strict counts.
   Ratios vary numerator and denominator conservatively. Angular sensitivity uses
   asin(radius/‖B‖) when defined. Missing sensitivity stays unavailable.
   This diagnostic cannot guarantee field accuracy or quantify instrument noise.
5. The integral sums error times nodal control area. Midpoints partition each
   axis, truncated at the sampled domain and clipped to the selected rectangle
   and workspace bounds. A node outside a cut can contribute a partial cell.
   Undefined support contributes neither mass nor area. Compare covered area
   with requested area before interpreting the weighted mean. Compare saved
   regions reports preview minus saved mean on compatible overlapping rectangles
   in one plane. Each mean uses its own support.
6. In Temporal source contract select a saved GF-27 source, choose reference B
   and inspect exact frame counts and fractions. The graph uses physical times.
   A missing reference prevents all pairs. Other missing frames leave gaps.
   Select a different frame A to open the pair. A linked GF-28 path uses its
   saved fixed-step RK4 polyline at the frame time, with no extrapolation past
   its stopping time. The comparison plane stays fixed. GF-52 labels refer to
   intervals ending at the plotted times. They never imply material identity
   or interpolation across a topology change.

The field-only Journey boundary consists of fieldJourney, returnToRegion and
frameWorkspace. The existing host owns navigation, cancellation and history.
JN-15–34 can adopt these adapters independently. Shared Journey files are
unchanged. [FE-ST01–10](field-explorer-scientific-studies.md) remain separate.

## FEX-17–28 qualification on 2026-12-29

The measured worktree interval ran from 13:56:42 to 14:26:01 CET (29m19s),
excluding this record and publication. The existing session was retained.
No runtime model, authentication or token meter was available for independent
verification. Cloud and local token consumption are unknown. Local Qwen MCP
usage comprised one repository status check, one advisory search and two
bounded analyses covering file ownership, sampling and temporal verification.
The shared Astra index remained unchanged. Current source inspection and
executable references determined the implementation.

* Production build passed (Vite 3m25s, existing chunk and browser-data warnings).
  Full no-emit passed during implementation. Subsequent targeted diagnostics
  passed on 30 renderer/core and 38 acceptance files. Supplemental unit diagnostics
  used the renderer Vitest declarations. The final irregular-time test ran in Vitest.
* Renderer vectorfield3d passed 169 tests in 30 files. Six focused suites passed
  20 tests. The references include nonuniform clipped area, a constant integral
  of 32 within 1e-11, linear and quadratic stencil sensitivity, reversed lines,
  verified Workbook bytes, stale B, irregular frame gaps, RK4 and topology changes.
* Chromium passed four tests in 1.8 minutes with playwright.field-explorer.config.ts.
  Folder and ZIP imports exercise zero and 0.5 offsets, portable study recovery
  and resource loss. The corrected test re-enters Explorer after package export.
* Electron passed nine tests in 4.4 minutes. The six cases listed below were
  joined by graph-field-gf26-gf28, graph-field-gf52 and scientific-workbook-json-audit.
  This covers Graph interval round-trip, physical frame navigation, saved pathline
  selection, event labels and the existing SCI-19 audit. New region Workbook
  evidence was exercised in the Project resource round-trip test.
* On PR #291 at 89f995033 eight hosted workflows passed, including native Field
  Explorer and build/worker smoke. Unified Projects and Graph2D acceptance were
  running at the cutoff. [Workbook audit job](https://github.com/expert10000/Math3D/actions/runs/52523061574/job/162497110865)
  timed out at the publication click on line 82. The content panel intercepted
  input. A local baseline rerun passed, suggesting layout-dependent behavior.
  The Inspector now scrolls the publication control into view on a new proposal.
  The normal click passed locally without a forced action. Hosted confirmation
  requires the updated head.

## FEX-29–40 implementation and release audit

| Milestone | Implementation and qualification |
|---|---|
| FEX-29 | Δ offers full range and nearest-rank 95th and 99th percentiles over the sampled plane. Positive and negative saturation counts are separate. Signed scales share the same absolute limit on both sides of zero. Error thresholds, histograms and reports always use the source values. |
| FEX-30 | Blue and orange and grayscale join the original palette. Grayscale enables patterns. Keyboard probe descriptions report physical position, signed value, error and saturation. |
| FEX-31 | Browser quad and Electron frame regressions retain a 32 MiB pressure buffer during interaction and write measurements to their Playwright reports. These diagnostics use bounded fixtures and do not predict production performance. |
| FEX-32 | The existing scientific worker runs temporal comparisons through the same CPU reducer. Closing the workspace or changing an analysis input terminates its current job. Results are published only for the current inputs. |
| FEX-33 | A 4 MiB budget covers cached decoded values and their manifest and key strings. The cache re-reads the current archive and checks each manifest and component checksum before reuse. Native readers still verify the source on each load. |
| FEX-34 | Guided and Split derive temporary views from a checkpoint. Native re-entry retains the checkpoint and comparison. The JN-31/32 adapter on the Journey production branch stages verified probes. The shared host has yet to mount Field Explorer through that adapter. |
| FEX-35 | Threshold and transect entries accept the host decimal separator and ungrouped scientific notation. Displayed statistics use locale formatting. Project values and unit symbols retain their original numerical meaning. Shared Journey label translation depends on the Field Explorer host route. |
| FEX-36 | The first corner stays marked while the second is chosen. Either tap the map or use coordinate pickers with 44 px controls. Arrow keys, Enter and the existing cancel control remain available. Chromium exercises touch input. Physical touch qualification is pending. |
| FEX-37 | A verified Project package retains source bytes, the region and its Workbook through mobile import and export. Diverged region packages appear as separate library snapshots with the original internal Project ID. Desktop conflict handling preserves the current Project and refuses to replace it with a different version. |
| FEX-38 | Project Results exports a standard reproduction package after replay against collected sources. On reopen, the region evidence card replays both generations before displaying numbers. A missing or changed source withholds the report. |
| FEX-39 | Local qualification covers Chromium, Windows Electron and mobile model/type tests. Device and Linux desktop qualification remain pending. |
| FEX-40 | The SCI-24 release checklist below records compatibility, limits and remaining integration signoff. |

### FEX-29–40 qualification

- PR #291 qualified at `98f8f6483` with 12 hosted workflows passing,
  including the SCI-19 Workbook audit and the Field Explorer native workflow.
  GitHub merged it as `b4c6f6039`. The milestones in this section were
  developed as local follow-up commits.
- The production build and full desktop and mobile typechecks passed.
  Existing bundle-size warnings remain. The focused set passed 37 tests, including the mobile snapshot and
  Workbook round-trip, both percentile policies and stale cache rejection.
  All four Chromium cases passed, including narrow touch selection and the
  region package download. Both targeted Electron reruns passed after the
  tests accepted localized decimals and waited for explicit Project restore.
- The Windows fixture retained 32 MiB during both profiles. Chromium spent
  4.31 s loading and interacting with the quad views. Its sampled peak
  JavaScript heap was 56.8 MB, excluding separately tracked buffer memory.
  Electron's exact-frame comparison took 0.80 s and agreed with the CPU
  reference. Its renderer peak working set was 610,528 KiB. These
  measurements describe single fixture runs on this host.
- The dedicated MCP index at `C:\Math3D-FieldExplorer` was refreshed
  incrementally. It reindexed 36 files with no errors and reported 5,887 files
  and 19,987 chunks. A semantic search and a bounded Qwen 7B review located the
  existing reopen assertions. Local and cloud token meters were unavailable.
  The resumed qualification ran from 11:18 to 11:30 CET on 30 December 2026,
  excluding the earlier implementation session and the final record commit.

### Follow-up integration qualification

The integration branch retains all five follow-up commits through `062d47aa5`
and merges main at `b4c6f6039`. The integrated production build passed.
The numerical, Project, mobile-resource and Journey regression run passed
186 tests across 35 files. Desktop and mobile TypeScript checks passed.
Local integration qualification ran from 11:46 through 12:00 CET on
30 December 2026, including the full desktop typecheck.

Four Polish-locale Chromium cases passed in 2.7 minutes, including touch
rectangle entry and offline Project reproduction. They checked that a saved
numeric threshold of 0.25 displays as `0,25` after reopening. Two Windows
Electron cases passed in 1.7 minutes. With 32 MiB retained, the quad fixture
took 3.26 seconds and the temporal worker reported 0.87 seconds with matching
CPU counts. The hosted Field Explorer workflow now runs both cold Project
and temporal Electron cases on Linux. No physical touch device was attached.

The Field Explorer test from the Journey production branch at `557e71946`
also passed against this checkout's core. It applied one physical probe while
preserving the camera and document identity, canceled superseded activation
and rejected a changed source. Shared Journey host mounting remains a
separate release dependency.

The dedicated MCP matched this worktree. An incremental refresh processed
50 files with zero errors. Semantic search and one bounded Qwen 7B review
informed the adapter check. The index reported 5,887 files and 19,998 chunks.
Neither local nor cloud token counts were available.

### SCI-24 release checklist

- Legacy comparison settings still open with the full-range blue/red defaults.
  No version change was needed for optional display keys. Older exact-key
  readers require a pre-change checkpoint if these new keys were saved.
  Preserve the verified Project package before downgrading. Keep the newer
  package alongside it for source and Workbook recovery.
- Region and Workbook evidence continue to use original A/B generations.
  Mobile snapshots preserve Project ownership inside the package and identify
  each copy in the mobile library. Portable scientific bundles retain the
  existing resource and package limits. A replay error withholds measurements.
- The frozen numerical references are the linear and curved manufactured
  fields, the two portable vortex sizes, the offset and identical paired runs,
  and the irregular timeline with one missing frame. Existing SCI-19 tests
  exercise complete and partial Workbook audit exports.
- Release signoff still requires the shared JN lifecycle, physical device touch
  and Linux desktop evidence. PR #291 qualified the earlier Field Explorer
  work and the SCI-19 Inspector fix independently.

## FEX-01–16 local qualification record

Windows worktree C:\Math3D-FieldExplorer, Node 24.19.0, npm 11.14.0.
Dependencies copied locally with package junctions targeting this checkout.
Qwen MCP status reported C:\Math3D-Astra, 5,861 files and 19,947 chunks.
One advisory semantic search and two bounded local Qwen analyses covered file
classification, workflow ownership and numerical review. The search returned
unrelated Complex material. Current source inspection and tests took precedence.
No index changes. Neither cloud nor local token counters were exposed.
HC-60 a9f5692da changed separate lines in GraphsWorkspace. JN e8363c7e4 had no
host contract at inspection. No changes were made to either parallel worktree.

The first renderer check passed. The full no-emit command logged no diagnostics.
After the final layout edits, TypeScript semantic checks covered 14 relevant
renderer/core files and seven test files with zero errors. The final vectorfield3d
Vitest run passed 169 tests across 30 files. The GF-24 suite passed three more.
A .5-offset bundle has last-bit roundoff. Its rectangle oracle uses .51 for the
no-exceedance case and exact integer inputs check strict equality separately.

The production build at aa2dffe3b passed (Vite 3m33s). Existing large-chunk
and browser-data warnings remain. Run npm run build:core before Playwright.
The browser suite uses playwright.field-explorer.config.ts on isolated port 45167.
The browser entry test uses packaged resources because the desktop-only import
menu is disabled there. Its quad check compares all three SVG view boxes after
zooming XY and panning XZ. It also passed separately after moving it alongside
the Graph browser fixtures.

Native Electron passed six cases in 1.7 minutes using the default Playwright
configuration with one worker. Run field-explorer-gf06, field-explorer-native-workflow,
field-explorer-scientific-workflow and graph-field-gf24 plus the SCI-02 contextual
Inspector and SCI-04/07 clip/camera cases in vector-field-3d.spec.ts. The initial
narrow import and a repeat GF-24 reload raced Project refresh. Acceptance now waits
for the actual Project readiness and restore messages. The consolidated run kept
the narrow viewport through import. The analytic case exercises keyboard and pointer
rectangles, shared map zoom and strict exceedance. The scientific case checks a
fresh profile, cold restart, recovered angular recipe and source verification.

Chromium passed all four cases in 2.2 minutes. Folder and ZIP imports covered
a 0.5 m/s offset and identical runs, threshold highlighting, histogram display,
portable recovery, missing or corrupt resources and re-verification. The
1440 × 1000 capture showed the three comparison maps together.

Measured worktree interval from the first recorded audit timestamp
2026-12-29 13:19:31 CET to 13:42:27 CET was 00:22:56.
This excludes initial discovery and subsequent PR publication.
