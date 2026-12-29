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
  Project pair and identical physical lattices. The two sides share a scale.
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
  There is no area weighting or extrapolation.
* A strict greater-than test uses the stored binary64 values before display rounding.
  Absolute means |selected channel| in field units. The other modes use full vectors
  independently of the displayed channel. Relative = ‖A−B‖/‖B‖, normalized =
  ‖A−B‖/(‖A‖+‖B‖), angular = angle between nonzero vectors in radians using
  the half-angle formula. Undefined ratios and angles are counted separately.
  Empty support yields no metrics. RMS and mean scale by the maximum before
  reduction. Histogram bins include their lower boundary and the last includes
  its upper boundary. Sensitivity rows are selectable and use the same predicate.
* Changing the measure or channel resets the threshold. Only the recipe travels
  with the Project. Edits to A recompute the display against the exact saved B.
  The existing GF-24 Graph operation is the saved grid's central x profile of the
  vector-difference norm. It does not claim to plot a rectangle, signed channel
  or normalized sample series. Return navigation checks the current result and
  uses the matching live A generation or the Project checkpoint.
* Existing readers that enforce exact keys require this update for the optional
  analysis, opacity and camera fields. Unedited legacy checkpoints retain their
  original representation. No migration of shared Journey or HC infrastructure.

## Local qualification record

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
