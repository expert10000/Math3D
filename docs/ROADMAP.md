# Math3D roadmap

**24 December 2026 · Geometry, Mesh, Graph and Kernel Lab**

[Start here](#what-to-try) · [Next batch](#next-batch) · [Acceptance tests](#acceptance-tests) · [Future batches](#future-batches) · [Kernel foundations](#kernel-foundations) · [PR ledger](#pr-ledger) · [Related plans](#related-plans)

A plane through a torus can cut two separate disks, a ring with a hole, or a single circle of contact. The current work lets you follow those changes across a spatial view, Graph and a saved project. The integrated baseline extends those cuts into uniform and adaptive volume profiles, then compares midpoint and signed tetrahedral volume on indexed meshes and runs bounded nonadjacent geometric diagnostics.

**Integrated baseline** · [B01–B10, ending at #276](https://github.com/expert10000/Math3D/pull/276) delivered through MK-N170, MK-I153, GC-150 and GUX-96. All 54 original source heads were preserved. [B08](https://github.com/expert10000/Math3D/pull/274) added adjacency, BVH traversal, containment probes and diagnostic replay.

## Native Scientific Workspaces

The [V4 integration report](LIVE_SCIENTIFIC_WORKSPACES_V4.md) records the combined HC-160, Field Explorer FEX-120 and RH Laboratory S92 checkpoints, their native workflows, and qualification evidence.

The [HC-141–HC-160 professional workspace ledger](HC_141_160_PROGRESS.md) records the local V4 handoff, named workspace layouts, source-checked Project measurements, experiments, rendering diagnostics and remaining acceptance.

The [HC-91–HC-110 live workspace ledger](ASTRA_LIVE_WORKSPACES.md) covers linked Curve and Graph stations, native Mesh comparisons, Geometry revision inspection and reproducible analysis replay.

The local candidate now includes the Field Explorer FEX-60 and RH Laboratory S32 handoffs. [Combined workspace navigation and qualification](NATIVE_SCIENTIFIC_INTEGRATION.md)

The [HC-71–HC-90 local ledger](ASTRA_NATIVE_SCIENTIFIC_PROGRESS.md) tracks the integration of the recovered Journeys into the production viewers, with separate entries for exact handoffs, Project recovery and remaining release gates.

## B44–B46 · Geometry → Mesh on local B25

1. **B44 · Open one body.** Select the default box or a tube from **Connect ports** in Geometry. Click **Mesh flow**, then **Mesh** on the strip over the viewer. The main view switches to a working copy in Mesh. The strip stays visible. **Geometry** returns to the original view. The body is already in world coordinates, so the transfer applies no further transform.
2. **B45 · Inspect and refine.** Check boundary edges, winding, connected components and minimum triangle quality. Click a triangle or enter its ID. Choose **Preview refinement**. On the default box, triangle 5 with neighbors off increases the count from 12 to 18. Area stays at 9.44 u² and signed volume at 1.92 u³. Click a child triangle to see its source. Try **Cancel refinement** and repeat with **Include edge neighbors**.
3. **B46 · Compare and apply.** Choose **Compare in Geometry**, toggle **Show refined edges**, then **Apply linked copy**. The new editable body shares the original location. Hide one to inspect the other. Undo removes just the copy and Redo restores it. The link records the source revision and triangle correspondence. Later edits to the source do not propagate automatically.

To test recovery, save a Geometry and Mesh project through **Projects** during the preview. Reopen it and choose **Resume in Mesh**. Math3D rebuilds the preview from the selected triangle, neighbor option and saved source fingerprint. Changing the source invalidates the pick. While the preview is in memory, reset the patch or keep the previous result as a separate branch.

**Scope.** The study controls operate on one isolated working copy with up to 50,000 input triangles. Guided keeps the existing Mesh document separate. Full workspace temporarily opens the study copy in its place. Each pass splits one triangle or its edge neighborhood, with conforming splits along shared edges. Exactly coincident display vertices are joined for topology, so the vertex count can decrease. Signed volume is shown only when the body passes the volume checks. Planar subdivision preserves the piecewise flat shape.

## B47–B49 · Geometry → Mesh → Analysis on local B25

**B47 · Inspect the preview.** After **Preview refinement**, click **Analysis** in the viewer strip. The Mesh analysis view runs Math3D’s quality and differential geometry routines on the current preview. Check the bounds, count, area and signed volume. Click a triangle, **Find smallest angle** or **Peak |H|**. The orange outline follows the selected triangle. Switch back to **Mesh** to inspect its parent, or use **Compare in Geometry**. You can still go directly from Mesh to Geometry.

**B48 · Follow a bend.** Create a second box with **Box study**, close the split tool and open **Studies → Connect ports**. Use triangle 8 on each default box. Advance through Waypoint, Section and Review, then apply. Open **Mesh flow**, select triangle 27, preview the split and choose **Analysis**. Turn off Wireframe. Try **Straight**, **Bend**, the section slider and **Focus section**. **Fit** restores the whole tube.

- The red section lies halfway along the original station interval of the selected triangle. The inner wall runs through the stations in reverse. End caps have no wall interval.
- Centerline curvature is zero along a line and 1/R along a circular fillet. The surface value is the average of the absolute discrete mean curvatures at the three triangle vertices. The two region buttons select the largest available value in their respective regions. Boundary and invalid samples are excluded. This estimate depends on tessellation.
- The reference volume uses the polygonal annulus area times the exact filleted path length. The difference is measured closed-mesh volume minus that reference. Subdivision preserves the flat triangles. Improving the curved approximation requires resampling the sweep.

**B49 · Reopen and repair.** Use Projects to save a Geometry and Mesh project while inspecting a bend. Reopen it and click **Resume Analysis**. The version 2 recipe stores the source revision, fingerprints, camera views, triangle, parent and interval. The reader also accepts version 1 two-step studies. Changed or missing dependencies invalidate the selection.

Return to Geometry and open **Studies → Applied studies → Move connected part**. Change Y by 0.4 u, preview the repair and replace the connection. Close the measurement tool. Keep the old preview as a separate branch or choose **Refresh on repaired tube** while the replacement is still in the open study. Refresh finds the nearest relative station of the same kind on the same wall and profile edge. It rebuilds the patch and selects a child of the matched parent. It does not claim that a triangle ID survived a change in topology. The original source must be available to rebuild a saved preview.

## B50–B52 · Guided and Full workspace on local B25

**B50 · One study across both viewers.** Open **Geometry → Mesh flow → Mesh**. In Guided, enter triangle 5 on the default box and click **Preview refinement**. The working mesh has 18 triangles. The study tracks the source revision, exact preview positions and indices, and the original face behind a selected child. The project recipe stores the viewer choice. Older recipes open in Guided.

**B51 · Use the Mesh module.** Select **Full workspace**. The native Mesh module opens the same preview with 11 vertices, 18 faces and face 7 selected. Its Operations, Analyze, Topology Edit, Outliner, Snapshots and Reports tabs remain accessible. **Details** exposes the study controls. Switch back to **Guided** to continue with the same patch. Leaving Full workspace restores the previous Mesh document.

Try **Subdivide** on face 7 and **Apply** in the native toolbar. The count becomes 20. A topology change can invalidate triangle correspondence. The strip offers **Discard Mesh edits** or **Continue with copy**. The latter creates a separate Geometry body and starts a fresh patch on it. Return to Geometry and Undo to remove the new body. B55 adds project recovery for pending surface edits. Resolve them before replacing a project. Tools that require an external worker still require that worker.

**B52 · Inspect results in either viewer.** With an unchanged refinement, choose **Analysis** on the strip or **Analyze** in the full Mesh workspace. The native analysis tab opens on differential geometry. Check Mesh quality and switch to Guided. **Results synced** indicates that Guided can use quality and curvature fields for this preview. A mesh with different coordinates or connectivity cannot supply these fields even if its counts match. A guided calculation remains available while native results are unavailable.

## B53–B55 · Geometry workspaces and project recovery on local B25

**B53 · Switch views in the middle of a study.** Open **Geometry → Box study**, set width to 2 and select **Full workspace**. The inspector and Geometry panels surround the same scene. Click **Create & split**, pick **¼** and choose the negative half. Switch between **Guided** and **Full workspace**. Both show the same plane, current step and 0.6 u³ half to mirror. Choose **Split & mirror → Apply mirror → Inspect mathematics → Undo study**. One undo removes the complete chain. The viewer switch is available on the study strip for sleeve and catalog studies as well. In Mesh flow the Geometry and Mesh viewer choices are independent.

**B54 · Rebuild or branch after an edit.** Start with the default box, choose **Mesh flow → Full workspace → Mesh**, preview triangle 5 and open Analysis. Return to Geometry and change the width to 2 in the object inspector. The preview and analysis become stale and the strip disables onward navigation. Choose **Refresh same patch** or **Keep branch and refresh**. The second choice keeps a detached 18-triangle body. The new surface area is 11.2 u², up from 9.44 u². Check that triangle 7 still maps to source 5. A changed index order or changed seam connectivity requires a new patch. Repaired tubes use the B49 station mapping.

**B55 · Save and reopen.** Use Projects to save a Geometry–Mesh project and reopen it offline. Try these cases separately.

- **Inspected preview.** In Analysis select triangle 3 and choose Full workspace. After reopen, **Resume Analysis** returns to the native Analyze tab. The saved geometry and mesh view choices, overlay and selected triangle are independent. Quality and curvature fields are recomputed for the current input.
- **Pending Mesh edits.** Subdivide face 7 and apply in the Mesh toolbar. Save while the strip shows 20 triangles. **Resume Mesh edits** restores the edited surface for a keep or discard decision. Keeping it creates an independent body. Undo restores the pending decision and Redo restores the body.
- **Applied refinement.** Apply a linked copy. With the result still selected, save and reopen. Undo returns to the source and preview. Redo restores the same linked copy. Recovery checks the source ID, revision, result buffers and triangle mapping before offering Undo.

A saved draft carries validated mesh buffers up to 50,000 triangles. The full native command stack stays in memory. Project recovery reconstructs one matching linked refinement. Earlier workspace edits retain their saved results. Missing or changed dependencies invalidate replay.

## Next batch

### B56–B58 · Geometry → Mesh → Analysis → Graph

Extend the same strip with **Graph**. Begin with the bend from **Connect ports**. Guided Graph should show the selected series with a movable cursor. Full workspace should open the same series in the native Graph module while retaining existing plots and annotations. The [four-module design study](geometry-mesh-flow.html) illustrates the intended navigation.

Desktop Electron verifies both walls of a **Bent tube** and a repaired **Connect ports** route. Mesh Analysis plots sampled wall curvature with its centerline reference against physical arc length. The repair comparison retains the paired length and curvature readings across Project reopen. A saved Graph profile can reconstruct the exact tube preview and return to the same face and section after the Mesh flow is closed. Comparative Graph series, clearance and the full camera and zoom matrix remain open.

| Batch | User action | Acceptance |
|---|---|---|
| B56 · Plot along the tube | Open Graph from a selected section. Plot surface and centerline curvature against physical arc length, with clearance when available. | Preserve source IDs, units, sample intervals and gaps. Separate curvature and clearance scales. Verify zero centerline curvature on straight intervals and 1/R on bends. |
| B57 · Link selections | Drag the Graph cursor to a peak. Return to Analysis or Geometry and see the same section. Click a 3D triangle to move the cursor back. | Check both walls, ends and a repaired bend. Preserve the active camera and plot zoom. Handle unavailable data without picking a different sample silently. |
| B58 · Compare revisions | Move a port, keep the old curve and refresh the affected series. Reopen offline. | Compare at physical or normalized arc length with explicit labels. Keep annotations, manual series and unrelated work unchanged. Undo only the committed change. |

### Astra professional modules · HC-07–HC-14

- **Mesh.** Guided repair can cap one selected planar boundary after a complete cap-to-source crossing check. The detached output retains vertex and UV data and supports Geometry undo and redo. Face quality uses relative area tolerance and stable corner angles. Guided jobs show their current calculation phase, and a canceled attempt cannot publish a queued result.
- **Graph.** A linked study can export its original full-resolution rows with source revision, units, gaps and an exact selection. CSV and JSON verify the original table references before download. Cold recovery can open the checked native source of a linked row.
- **Curves and Mesh.** Recorded contacts retain oriented intervals when the path retraces at a joint or the closed seam. A saved triangle sweep can open its Guided Mesh study directly and list the exact source Curve stations of a selected face. In the 96-station circle sweep, face 2280 offers stations 0 and 95 after a cold Project reopen. `M3DMeshFaceStations` exposes the same indexed lookup in the native Math3D language.
- **Qualification.** The paired annulus comparison preserved the full topology report and reduced native inspector p95 by 37% at 4,096 faces and 58% at 16,384 faces. The [AP acceptance matrix](ASTRA_PROFESSIONAL_PROGRESS.md#hc-01-recovery-and-traceability) records per-requirement scope and release gates.

### Astra professional modules · HC-15–HC-20

- Guided Mesh can remove degenerate faces or one selected incident face from a three-face edge. The preview checks winding before saving and reports oriented shell volume where defined. Conforming refinement adds a bidirectional sampled distance check and blocks a child whose normal reverses after midpoint rounding.
- Guided Graph labels exact endpoints, possibly even zeros and unresolved intervals. The authored scalar ODE journey follows the saddle-node across zero and checks the falling event against its analytic solution.
- Curves previews use signed planar offset curvature and report sampled self-contact parameters. A capped Helix sweep links an exact Graph quality row to its Mesh face and both recorded source stations.
- Graph opens checked linked profile evidence in the Kernel Lab Notebook. The Notebook shows the original selection and revision, and its offline download retains all sampled rows and gaps.
- The [qualification report](ASTRA_PROFESSIONAL_PROGRESS.md#hc-20-integrated-scientific-evidence-and-qualification) lists the covered desktop and browser workflows, open native requirements and separate external checks.

### Astra professional modules · HC-21–HC-28

- Guided Mesh, Graph and Curves export a shared scientific envelope. Kernel Lab verifies standalone Guided reports and linked Graph profiles and opens them as offline snapshots.
- Guided Mesh can simplify a selected coplanar three-face fan with its rim, affine attributes and face ancestry preserved. Native numerical reference tests cover translated sources at several scales and establish consistent Frenet fields in Guided Curves and the language adapter.
- Tube repairs can show the previous and repaired wall peaks on their own arc-length grids and select an existing Graph row from a repaired Mesh station. Guided Curves can open the same station in the full Analysis probe.
- Guided Mesh withholds scientific results for a fast-load display proxy. The [AP acceptance matrix](ASTRA_PROFESSIONAL_PROGRESS.md#hc-01-recovery-and-traceability) records covered fixtures, viewport measurements and the remaining native and release requirements.

### Astra professional modules · HC-29–HC-38

- Guided Mesh opens exact indexed findings and repair previews. Same-winding duplicate cleanup and bounded convex planar remeshing preserve face ancestry, and native convergence reports carry the solver qualification used by `M3DMeshDistance`.
- The Graph Function Inspector separates unresolved neighborhoods from classified intervals. A branch can open the same region calculator. Repaired-tube comparisons retain separate historical and current station grids through Project replay and Kernel Lab export. Reverse selection uses the picked triangle’s wall and its exact sampled station.
- Guided Curves retains off-grid probes from the Full workspace. The spline preset editor keeps its in-session undo and redo across viewer navigation.
- The [professional progress ledger](ASTRA_PROFESSIONAL_PROGRESS.md#hc-29-surface-solver-scale-and-conditioning) records the verified scope, local qualification and open AP and release requirements.

### Astra professional modules · HC-43–HC-50

- Mesh has independent sphere and torus reference tests for area, volume and curvature. Guided repair supports shallow convex nonplanar rims, a split for a vertex shared by two closed fans and removal of a selected crossing shell when the retained solid passes validation. Simplification preserves a straight crease between two flat patches. More general intersection and nonmanifold repair remains open.
- Graph clips solid series in their displayed axes and preserves discontinuities. The Function Inspector reports which function lies above the other by measured area. The Differential Equations Lab applies the selected work budget and can cancel an active request.
- Guided Mesh and the native language share volume qualification. Curves keeps authored source edits reversible within a session, discards obsolete offset previews, and uses a cancellable worker for portable sweeps.
- Tube comparisons retain independent physical clearance grids and threshold annotations through offline replay. Pending Mesh flows retain the camera field of view. The [professional progress ledger](ASTRA_PROFESSIONAL_PROGRESS.md#hc-43-curved-mesh-references) records the measured viewport results, test coverage and outstanding acceptance requirements.

### Astra professional modules · HC-51–HC-60

- Scientific Mesh now has native and renderer references for prolate spheroids and catenoids through three resolutions and three coordinate scales. Guided repair supports concave shallow rims, two open fans at a pinched boundary and a choice of which crossing shells to retain. Adaptive splitting preserves existing indexed creases and per-vertex UVs and normals while reporting sampled distances in both directions.
- Graph measures the envelope across three functions on a shared axis and carries branch-change brackets to the Graph Report. ODE studies expose the event count alongside the work budget. Mobile Graph supports entering a pinch from a held placement and shows its toolbar actions in a compact menu on narrow or large-text layouts.
- Curves retains scene spline history during workspace navigation. Recorded-section probes use physical distance along the stored chords. Recorded sweeps run in a cancellable worker, and the transferred Mesh stores source parameters for its indexed faces. The native `M3DMeshFaceCurvature` command shares the Guided and Full Mesh field qualification and is available in both the CLI and Notebook.
- Cold tube-comparison replay retains the selected metric, independent path lengths and physical clearance annotations. Guided Mesh reuses completed quality results for the same source. The Curves viewer redraws on demand and pauses Full workspace draws while Guided Curves is open. The [professional progress ledger](ASTRA_PROFESSIONAL_PROGRESS.md#hc-51hc-60-qualification) records the measured results and remaining acceptance gates.

### Astra professional modules · HC-61–HC-70

- The native reference profile records timing, analytic error and coverage for the Mesh, Graph and Curves charter fixtures. Guided Mesh can separate multiple open or closed fans in one preview. Adaptive splits choose the interior diagonal with the larger minimum angle on the rounded mesh.
- Graph region evidence distinguishes sampled crossings, contacts, endpoints and coincident samples in authored coordinates. The Differential Equations Lab reports one total evaluation cap across both solvers, event search and stiffness probes.
- Curves batches frame and comb geometry, preserves history on unchanged source edits and checks recorded turns before the sweep grid can skip a reversal. Kernel Lab can archive and reopen two independently validated study reports. Mobile Graph rebases replacement fingers and exposes the compact toolbar's expanded state.
- AP-02 and AP-09–AP-11 have implementation and native acceptance evidence. The viewer p95 target, broader Mesh repair and remeshing cases, and physical-device and release qualification remain open.
- The [continuation ledger](ASTRA_PROFESSIONAL_PROGRESS.md#hc-61hc-70-continuation) records the scoped qualification, measured viewport results, and remaining AP gates.

### B59–B61 · Kernel Lab and B62–B64 · Report

Send the section definition, bend angles, units and sampling assumptions to a native notebook. Compare the analytical integral with successive sweep resolutions and graph the error. Save a reproducible report with links back to each input. A cold offline replay must identify the backend, reproduce the numbers within declared tolerances and mark missing inputs.

### How to extend the workflow

- Keep one strip above the active workspace. Use module names as navigable steps, a fixed **Next** button for the next action and **Back** to revisit a completed view. Use overlays for the current tool and its parameters. Reserve tabs for alternative views of the same step. On a narrow display show the current module, step count and Next.
- Store a workflow ID, version, current step and completed steps. Each step records its input and output references, source revision, coordinate frame, units, parameters, validation results and view state. Each module supplies the existing commands for preview, apply and restore. Allow a saved study to end at any module.
- Use dependencies between results to support branches. For example, two Mesh refinements can share a Geometry part. Editing one branch should invalidate only downstream results that use it. Explicitly confirm replacements. Preserve the last successful result on failure.
- Keep navigation separate from editing. Back restores a view. Undo reverses a committed change. Test interruptions during a handoff, missing assets and a save after a partial run. Start with the two-module path before adding a workflow editor.

## B41–B43 · Local B25 integration

Connect two ports on actual parts. Let the user pick the endpoints directly in the main viewer, route around obstructions in three dimensions and see the impact of moving a part before applying changes.

| Batch | User action | Acceptance |
|---|---|---|
| B41 · Pick ports | Pick an inlet and outlet on two faces or circular rims. Inspect the center and normal, flip the arrow and set the stand-off. | Check transformed coordinates, nonuniform scaling and reversed normals. Reject ambiguous picks. Restore references by object and feature ID and flag changed topology. |
| B42 · Route in 3D | Drag a waypoint out of the original plane and choose the bend planes. Inspect moving sections along the route. | Check port positions and tangents, minimum bend radius, transported frame continuity, length and wall orientation. Reproduce the planar case and reject self-crossings. |
| B43 · Review a moved assembly | Move a connected part. Highlight which routes and checks changed. Preview a repair and compare the old and new clearance plots. | Keep untargeted parts and manual Graph edits intact. Require explicit Apply, support grouped Undo and verify all references after offline reopen. |

### Try a connected assembly

1. Start with a box. Open Box study, create a second box and close Split body. Open **Geometry → Studies → Connect ports**.
2. Pick the top face on each part using **Pick inlet** and **Pick outlet**. Alternatively use **By triangle ID** with triangle 8 on each default box. Check the arrows, flip if needed and set stand-off.
3. Choose **Waypoint**. Drag in XY and XZ or enter coordinates. Each bend plane follows the incoming and outgoing legs. Inspect the section at several stations and optionally select another visible obstacle.
4. Choose **Review → Apply study**. Save the project. Reopen **Studies → Applied studies → Move connected part**, enter a Y displacement of 0.4 u and preview the move. Compare the saved and proposed clearances, then cancel or replace the result. Undo reverses the combined move and route replacement.
5. For a part already moved outside the study, use **Preview repair**. Missing, hidden or remeshed sources require attention. Re-pick replaced features in Edit result. Other affected routes must be reviewed individually.

### Limits of this study

- Pick a connected planar patch, a circular cap or a triangle touching a single open circular rim with at least six vertices. Ports use object ID, triangle ID and the local mesh revision. The interactive picker accepts up to 50,000 triangles per part.
- A single waypoint and two tangent leads determine the centerline. The section has twelve sides and a constant inset. Bends use parallel transport with a maximum chord angle of 10°. The preview checks the faceted boundary. The analytic sweep and the mesh have different volumes.
- The plots use 41 evenly spaced stations per part and an adaptive contact check on the swept outer section. Clearance is unsigned. A contact or unresolved result remains visible for inspection and does not certify a fit. The move tool translates one part at a time. Review the other routes separately. Graph series are left untouched.

## B38–B40 · Local B25 integration

Route a pipe between two fixed ports through a crowded assembly. Compare verified candidates before applying one.

| Batch | User action | Acceptance |
|---|---|---|
| B38 · Multiple obstacles | Pick a set of bodies and set individual gaps. Click a conflict to highlight its obstacle and section. | Test two close blockers, a hidden obstacle and a tie. Identify the earliest confirmed violation. Never mark the set clear while a member is unresolved. |
| B39 · Constrained rerouting | Fix inlet and outlet, set bend limits and request two alternatives. Rank feasible candidates by length and clearance. | Recheck every candidate with the B38 inspector. Show when the search exhausts its budget. Preserve the original until the user applies a route. Undo the whole edit once. |
| B40 · Route review | Save the chosen route with a dimensioned view, obstacle list, bound, plots and assumptions. Reopen it and recheck after moving a blocker. | Link evidence to source IDs and revisions. Mark changed evidence stale, retain the previous result, export the station data and verify offline replay. |

### Try a multi-obstacle study

1. Keep the default box and apply a second solid, such as a vase. Open **Geometry → Studies → Bent tube → Path**. Choose **Add second bend** and advance to **Bend**.
2. Select the first **Obstacle**, choose **Add obstacle** and set each required gap. Click a conflict to highlight the body and move the section to its threshold. An unavailable body blocks verification. A simultaneous hit lists the tied obstacles. The red overlay is temporary.
3. Set the first arc origin in world coordinates. For a reproducible conflict, keep the default box and turned vase. Use gaps of 0.1 u for the box and 0.3 u for the vase. Set the origin to (6.4, 0, 0.6) u. The initial route reaches the vase threshold around 4.368 u from the inlet. Expand **Find alternate routes**, set the minimum and maximum radii and maximum turn, then click **Find two routes**. Stop the search at any time. With the default limits, the two routes are about 6.458 u and 7.041 u long. The longer one has more verified spare clearance. Choose either preview or **Restore original route**.
4. Continue through **Compare → Review**. The report covers the chosen route (B when paired). Inspect the XZ centerline, port coordinates, wall, each obstacle’s bound and the sampled gap curves. Export the 41 stations per body as CSV or the review and input as JSON.
5. Save a named **Project checkpoint** and save the workspace using **Projects → New from current workspace**. **Apply study** creates one Geometry history entry. Verify **Inspect mathematics → Undo study** returns the assembly to its earlier state.
6. Reopen the saved project and resize an obstacle. Open **Studies** to see stale evidence. **Recheck route** opens a fresh preview and retains the old record. Save under a different name to keep both versions. A missing obstacle must be shown or replaced before the new route can be verified.

### Search and evidence limits

One to eight visible obstacles share the placement, with a different required gap for each. The linked Graph clearance curve uses the nearest physical distance at each station. The route review plots the individual curves and their thresholds. The spare gap used to rank candidates is the minimum over obstacles of the verified lower bound minus that obstacle’s required gap. An unresolved interval prevents a clear verdict even when all sampled distances look safe.

The search tests a deterministic subset of up to 36 planar two-bend candidates. It varies the initial straight length, both radii and the first turn. The second turn preserves the outlet direction. A two-by-two solve determines the remaining straight lengths. Candidates must reproduce both endpoint positions and tangents, pass mesh validation and clear all selected obstacles. The first suggestion minimizes length among checked solutions. The second maximizes spare clearance among the remaining solutions. The finite search does not establish a global optimum or prove infeasibility.

The saved review records the route parameters, source IDs, transformed mesh revisions, contact results, bounds and sampled distances. Reopening checks the evidence against the saved inputs. Replaying a checkpoint also recomputes the measurements. The review JSON is an evidence export. Use the Math3D project to retain scene geometry and reopen the interactive study.

## B35–B37 · Local B25 integration

In **Geometry → Studies → Bent tube**, use the fixed Next action above the viewer. Keep the movable panel clear of the route.

| Batch | User action | Acceptance |
|---|---|---|
| B35 · Chain bends | Add a second bend and a straight connector. Drag either join, set the turn direction and lock the outlet. | Check tangent continuity, total length and frame orientation through an S-bend. Flag infeasible locks. Reopen the path and undo the last change. |
| B36 · Check scene clearance | Pick an existing box or mesh as the obstacle, specify a required gap and jump to the first violation. | Match a known plane case, detect a narrow obstacle between stations and handle grazing contact. Distinguish a verified bound, an estimate and an unresolved result. |
| B37 · Link Graph and Geometry | Select a point on a clearance plot to move the section in the viewer. Edit the tube, compare variants and refresh the plot. | Preserve source IDs, indicate when a plot is stale, keep manually edited series intact and verify the link on project reopen. |

### Try a routed tube

1. Start with a visible box. In **Path**, choose **Add second bend**. Drag the orange join to resize the first arc and the green join to slide the connector. Choose reverse for an S or continue for a C. **Lock outlet** fixes its position. The connector and outlet lengths adjust to changes in the radii. Unlock before changing placement.
2. In **Bend**, choose the box under **Obstacle**. The origin fields locate the first arc in world coordinates. Change the required gap, then choose **First gap threshold** to move the gold section. The red section marks the detected contact. Move the origin away from the box to check the clearance bound.
3. In **Compare**, keep A and change B’s radius. Both variants are checked at B’s placement. A is shown to the right for comparison. Click the plot to move the normal sections together. **Plot both in Graph** creates two series. **Open station in Graph** selects the nearest of 41 samples. Use the Graph probe or station slider, then **Show section in Geometry**.
4. Edit a radius to make the plot stale. **Refresh both in Graph** updates both curves in one Graph history entry. Changing either Graph series manually protects the pair from refresh. Use **Plot as new pair** to preserve the original.
5. Apply the study. Use **Projects → New from current workspace** and save to keep both Graph and Geometry. After reopening, choose **Studies → Edit result**. The focused Geometry–Mesh project can omit Graph. If the original document is unavailable, the study offers to publish a new pair.

### Clearance and routing assumptions

The two bends are planar. Signed curvature preserves the section orientation through a reversal. Locking solves a two-by-two system for the lengths of the connector and final tangent. Parallel directions or lengths outside 0.1–10 u invalidate the lock. The swept volume integral uses the centroid of the material section. Each bend contributes its absolute angle times its radius to the length.

The scene check measures unsigned distance from the **filled outer polygon** to each selected visible obstacle. Procedural boxes include their interior. Other meshes are triangle surfaces, including open meshes. The check covers the ideal sweep, excludes the bore as a free passage and does not qualify every body in the scene. The interactive limit is 250,000 obstacle triangles.

For interval length h, endpoint distances d₀ and d₁, and maximum section-point speed v, a lower bound is max(0, (d₀ + d₁ − vh)/2). Use speed 1 on a straight segment and the largest |1 + x/R| over the profile on a signed arc. Subdivide uncertain intervals in path order. The contact tolerance is 0.00001 u. If the per-obstacle 768-evaluation budget leaves a possible violation, report unresolved. The sampled minimum is an estimate. A narrow obstacle can fall between the 41 stations in Graph.

## B32–B34 · Local B25 integration

In **Geometry → Studies → Bent tube**, use the fixed strip to advance through Profile → Path → Bend → Compare → Review. The movable panel contains each step’s controls.

| Batch | User action | Acceptance |
|---|---|---|
| B32 · Edit the path | Drag the endpoints and bend radius of a straight–arc–straight path. Enter exact lengths and angle. | Check tangent continuity, total centerline length and the straight limit. Reject inadequate bend radius. Save, reopen and undo. |
| B33 · Inspect sections | Slide a cutting plane along the path and read local area, minimum wall thickness and clearance. | Compare with a known straight sleeve. Highlight the first interference and distinguish sampled clearance from a verified bound. |
| B34 · Compare variants | Link radius and wall dimensions, retain A, edit B and compare volume and clearance in Graph. | Recompute both variants after a linked edit, preserve their parameters on reopen and restore both in one Undo. |

### Try the linked bend

1. Keep the default profile and choose **Path**. Drag either blue endpoint or the orange radius handle. Arrow keys move the focused handle in 0.05 u steps. Set both straights to 1 u and the radius to 1.3 u.
2. Choose **Bend**, set 90° and enter a stop distance of 2 u. The local stop is at X = −2. The outlet reaches X = −2.3, so minimum clearance is −0.3 u. **First contact** moves the section to approximately 3.742 u along the path.
3. Choose **Compare → Keep A and edit B**. Change B’s wall to 0.15 u. The A wall remains 0.1 u. Link the bend radius and change B’s radius to 1.6 u. Both paths update. Unlinking retains the current dimension.
4. Choose **Clearance** or **Ideal cumulative volume** and click **Plot both in Graph**. The linked series contain 41 samples against normalized distance s/L. Graph Undo removes the two series together. The table shows measured mesh volumes, which differ from the ideal integral for a faceted bend.
5. Apply the study and save the Geometry project. Reopen and choose **Studies → Edit result**. Replace both tubes, then use **Inspect mathematics → Undo study**. The previous pair and its links should return together.

The section model uses a fixed convex polygon and a constant wall. For a tangent path the length is L = inlet + Rθ + outlet, with θ in radians. A zero angle leaves the two straight lengths. The ideal volume is AL. With n arc facets the measured volume approaches A(inlet + nR sin(θ/n) + outlet). The **Use single arc** option retains the older fixed-length bend and its straight limit.

With **Local plane** selected and one bend, clearance is measured against one local plane per variant. For a profile coordinate x, the arc’s X derivative is −(R + x) sin θ. The valid radius check keeps R + x positive and θ stays in [0, π]. Every point moves monotonically toward the stop or parallel to it, giving the outlet bound independently of the 41 graph samples. First contact uses bisection. For a second bend, the plane test also checks each join and turning point before bisecting the first interval with contact.

## B20–B31 · Local B25 integration

The source builds on the B19 branch. The local batches stay together while the preceding GitHub queue advances one integration PR at a time.

| Batch | Where to try it | Acceptance |
|---|---|---|
| B20 · Split | Graph or Kernel Lab → Closed mesh volume check → Indexed mesh studies → Split | Split a harmonic field on two pins. Reconcile both patch areas with the original area. |
| B21 · Extract | Select Extract and choose a band number and count | Clip a band and retain original face IDs in exported triangles. |
| B22 · Mirror | Select Mirror and inspect an output face | Verify orientation, area and source face mapping. Recompute saved results on replay. |
| B23 · Body tools | Geometry → viewer toolbar | Open, move and close a panel. Check locked targets and newer changes block unsafe history restores. |
| B24 · Box | Box study → Split → Mirror | Change the plane and choose either half. Apply, undo the entire chain and redo. |
| B25 · Measure | Measure → Inspect mathematics | Check area and volume differences for a mirror. Pin dimensions on the scene. |
| B26 · Pattern | Select a body → Pattern | Preview line, grid, ring and reflection. Cancel without committing or undo the group. |
| B27 · Extrude | Sleeve study → Profile | Compare a polygonal prism, hollow shell and cup. Reject a collapsed interior. |
| B28 · Sleeve | Arrange ring → Review → Apply study | Verify count and dimensions. Restore a named local checkpoint. |

### B29 · Fixed Next action

Open a study from the viewer toolbar or use **Journey → Browse tasks** to search by title. The strip above the canvas shows the study, current position, ordered steps and a fixed action at the right. The label states exactly what happens on the next click. During construction, the underlined steps take you back to edit dimensions. The overlay holds controls for the active step, the model finding and the checkpoint section. On narrow screens the position and action stay visible.

- **Box study** runs through Box → Split → Mirror → Measure → Math. A plane outside the box blocks the split. Choose a valid fraction and select a half. The initial mirror plane places the copy just clear of the stock. Drag the plane to change it, then inspect the reflected result and undo the chain.
- **Sleeve study** runs through Profile → Ring → Review → Measure → Math. Try the Square cup preset and six copies on a ring. The original Sleeve tool retains its own browser-local checkpoints.
- **Bent tube** accepts a closed, strictly convex, counterclockwise profile with 3–24 vertices. Moving a vertex past an edge or collapsing the offset blocks the next action. Use the dial, numeric input or slider to turn the path through 0–180 degrees.

### B30 · Twenty additional studies

Each construction continues to **Review → Apply study → Measure → Inspect mathematics → Undo study**. The Measure panel describes the first mesh. Use the study finding for the quantity being explored, especially where a tube depicts a trace or a marker. Open surfaces have no enclosed volume.

| Group | Study | Editable sequence | What to check |
|---|---|---|---|
| Build a solid | Bent tube | Profile → Path → Bend → Compare | Refine the bend and compare with the straight volume. |
| Build a solid | Turned vase | Profile → Revolve → Hollow | Inset the wall and floor. Check the capacity. |
| Build a solid | Tapered hopper | Openings → Loft → Shell | Check capacity with the bottom sealed. |
| Build a solid | Counterbored plate | Stock → Recess → Repeat | Space the holes along the plate. |
| Build a solid | Helical spring | Wire → Wind → Compress | Watch the clearance approach zero. |
| Cut and compare | Oblique cylinder cut | Cylinder → Tilt → Trace | Refine the boundary of the ellipse. |
| Cut and compare | Torus sections | Torus → Slice → Loops | Inspect the number of loops and refine the trace. |
| Cut and compare | Equal-volume cuts | Stock → Target → Solve | Solve for height by bisection. |
| Cut and compare | Sphere and cap | Sphere → Slice → Verify | Compare the closed cap with the exact formula. |
| Cut and compare | Cavalieri’s principle | Prisms → Shear → Slice | Compare sections at equal heights. |
| Curves and surfaces | Rolling circle | Circles → Trace → Close | Follow the orbit to its first complete period. |
| Curves and surfaces | Helix frame | Helix → Frame → Unroll | Unwind the curve at constant length. |
| Curves and surfaces | Saddle curvature | Surface → Point → Section | Rotate a section through the point. |
| Curves and surfaces | Möbius strip | Band → Join → Cut | Separate the two sides of the centerline. |
| Curves and surfaces | Shortest surface route | Start → End → Refine | Refine inscribed chords along the arc. |
| Test a claim | Pythagoras by dissection | Triangle → Arrange → Verify | Lift the center square and compare areas. |
| Test a claim | Euler characteristic | Solid → Tunnel → Count | Retriangulate the boundary. Check V − E + F. |
| Test a claim | Dual polyhedra | Cube → Dual → Return | Take the dual again. |
| Test a claim | Center of mass | Drill → Move → Balance | Compare the marker with the support footprint. |
| Test a claim | Volume by refinement | Sphere → Mesh → Refine | Double the subdivision and inspect absolute error. |

For the single-arc bent tube, the continuous volume is A L for section area A and centroid length L. For n equal segments of an arc of angle θ radians, multiply by sin(θ/n)/(θ/n), with limit 1 for the straight case. Use the mesh control to see the error shrink.

These studies work within their listed construction families. The spring shows axial clearance, the shortest route is a great-circle construction on a sphere, and the offset editor accepts convex sections. The native boundary validator can withhold volume for particular mesh resolutions. Change a dimension or subdivision count if a boundary is rejected.

### B31 · Project replay

A Geometry project retains up to 24 different checkpoint names. A saved checkpoint returns to the saved step. A replay first recomputes the outputs and checks their measurements. Applied results support **Edit result** and **Replay as copy**. A replacement checks visibility, lock state, dependencies, placement, indices and vertex positions. Undo restores the previous group.

Try **Geometry → Studies → Bent tube**. Move a vertex with the arrow keys. Enter a 75° bend, save a named checkpoint, apply the study and save the Geometry project. Reopen, replay the checkpoint, then cancel. Choose **Edit result**, change the wall thickness and apply the replacement. **Undo study** should restore the first tube without adding a copy.

## B17–B19 · Harmonic studies

These studies share the two-pin harmonic field from B15.

### B17 · Harmonic contour lines

| Milestones | Implementation and acceptance |
|---|---|
| MK-N195–198 | Interpolate edge crossings, identify shared edges by vertex IDs, classify connected segments and report isolated points and flat faces. Check a square diagonal is counted once. |
| MK-I178–181 | Enter the two pins and a level, rotate the contour, select a segment and inspect its source faces. Editing the level clears stale results. |
| GC-187–192 | Compare the potential field with segment lengths, link graph samples to the overlay and export the level, length and flat-face count to CSV. |
| GUX-133–138 | Recompute the contour from archived mesh bytes and pin values. Restore the selected segment offline and reject changed face IDs. |

Use **Graph → Study → Sections → Closed mesh volume check → Box → Indexed mesh studies → Contour**. With pins 0 and 1 at 0 and 1 V, select 0.35 V. The loop contains five segments. Choose the segment series to inspect a source face. Values are compared on the computed piecewise-linear field. A full face exactly at the requested level has area, so the total contour length is withheld.

### B18 · Surface area by harmonic level

| Milestones | Implementation and acceptance |
|---|---|
| MK-N199–202 | Integrate a piecewise-linear field on each triangle using similar triangles. Include flat faces at equality, exclude unpinned components and verify that area scales quadratically with length. |
| MK-I182–185 | Choose 2–128 intervals, inspect the range including overshoot, clip the projected mesh at the selected threshold and report excluded faces. |
| GC-193–198 | Plot area at or below the threshold, complementary area, fraction, area at equality and potential. Select levels, publish series and export component area and interval count. |
| GUX-139–144 | Preserve pin order, interval count and threshold index. Recompute the profile and its overlay offline and reject changed sampling settings. |

Select **Area profile** on the box with pins 0 and 1 and eight intervals. Expect nine levels and total area 52 u². The triangles are clipped at the selected potential, including values equal to the threshold in the lower region. The reported area uses the original 3D triangle geometry. A flat face contributes its entire area at one level.

### B19 · Equal-area bands

| Milestones | Implementation and acceptance |
|---|---|
| MK-N203–206 | Invert the area distribution by bounded bisection, verify individual areas and their sum, assign equality once and report infeasible cuts through a plateau. Test a square, scaled torus and constant face. |
| MK-I186–189 | Set 2–32 bands, select a band, inspect its clipped patches and read its interval, area, iteration count and maximum error. |
| GC-199–204 | Plot upper levels, band areas, signed errors and potential widths. Export both interval boundaries, achieved area and bisection count for each band. |
| GUX-145–150 | Store the band count, pins, mesh, selection and computed boundaries. Recompute on a fresh offline client, reject a modified threshold and clear stale results on invalid input. |

Choose **Bands** on the box with pins 0 and 1 and four bands. Each band should cover 13 u². The first interval includes both endpoints. Each subsequent band excludes its lower endpoint and includes its upper endpoint. The inspector shades only the selected region, which can have several disconnected patches.

The native solver uses the triangle distribution directly, independent of the sampling intervals in Area profile. It allows 64 bisections per cut and checks every band against 10⁻⁸ of its target area. A jump in the area distribution can make a split infeasible. In that case the solver returns a diagnostic and withholds the partition. These measurements apply to the piecewise-linear harmonic field on the pinned component.

Try the equivalent commands on a right triangle. The two pins have potentials zero and one.

```text
M3DMeshContour[{0,0,0,1,0,0,0,1,0},{0,1,2},{1,2,0.5}]
M3DMeshAreaProfile[{0,0,0,1,0,0,0,1,0},{0,1,2},{1,2,4}]
M3DMeshBands[{0,0,0,1,0,0,0,1,0},{0,1,2},{1,2,4}]
```

## B14–B16 integration

**B14 → B15 → B16**. The following studies extend the indexed mesh inspector in Graph and Kernel Lab. B14 measures edge routes, B15 solves for a harmonic field and B16 estimates surface distance. Each study uses the same zero-based vertex IDs and mesh units. Keep one integration PR active at a time.

### B14 · Shortest paths along mesh edges

| Milestones | Implementation and acceptance |
|---|---|
| MK-N183–186 | Validate a pair of used vertices, weight edges by 3D length, run Dijkstra with deterministic ties and reconstruct the route. Verify scaling, equal lengths, coincident endpoints and disconnected components. |
| MK-I166–169 | Set the endpoints, swap them, rotate the route and inspect its ordered IDs. An edit clears prior measurements. |
| GC-169–174 | Compare edge distance, straight chord and excess distance by vertex. Inspect cumulative distance on the path, plot complete series and export CSV with endpoints. |
| GUX-115–120 | Retain mesh bytes, endpoints, path, series and sample. Recompute offline, reject changes to the route and preserve unreachable values as missing. |

In **Graph → Study → Sections → Closed mesh volume check → Box → Indexed mesh studies**, choose **Path**, start 1 and end 3. Expect 1 → 0 → 3, length 5 and chord √13. Edge routes bound the intrinsic distance from above. The chord bounds it from below. Both bounds depend on the input geometry. This study uses the same validated manifold surface as Curvature.

### B15 · Harmonic fields between two pins

| Milestones | Implementation and acceptance |
|---|---|
| MK-N187–190 | Assemble the cotangent stiffness operator, eliminate two pins, solve the free system by diagonally preconditioned conjugate gradients and check flux balance against energy. Verify scale invariance, reversed endpoints and a known square. |
| MK-I170–173 | Select the zero and unit pins, inspect conductance, imbalance and convergence, and flag overshoot. Reject equal or disconnected pins. |
| GC-175–180 | Plot potential, integrated flux and solver residual history. Inspect free vertices, export the two constraints and withhold incomplete Graph series. |
| GUX-121–126 | Retain settings, fields, convergence history and selection. Recompute offline, reject a changed pin and clear stale values after editing. |

Choose **Harmonic** on the periodic torus, set end vertex 23 and swap endpoints. Vertex 23 becomes the zero pin. Vertex 0 becomes the unit pin. At unit sheet conductivity, the quadratic energy equals conductance for this unit voltage difference. Components without pins have no assigned field. Negative cotangent weights can give values outside the pin range, which are retained. The solver allows up to 4,096 iterations and verifies the final relative residual against 10⁻⁹.

### B16 · Heat-method surface distance

| Milestones | Implementation and acceptance |
|---|---|
| MK-N191–194 | Solve one implicit heat step, normalize downhill gradients on each face, fit a potential with a pinned Poisson solve and compare with chord and edge distances. Check mass, residuals, scale, winding reversal and disconnected targets. |
| MK-I174–177 | Set the endpoints and positive time factor, inspect both solves and separate the estimated distance from the displayed edge route. |
| GC-181–186 | Link the estimate, chord, edge distance and both signed differences to original IDs. Export time, residuals and counts of flat faces and out-of-bound estimates to CSV. |
| GUX-127–132 | Retain the mesh, endpoints, time factor, route and selected discrepancy. Recompute in an offline client and reject altered settings and invalid time. |

Select **Distance** on the box and set start 1, end 3 and factor 1. Compare the estimate (about 3.594) with the chord (√13) and edge route (5). A coarse estimate can fall outside those bounds. The study preserves the signed discrepancy. The highlighted path follows mesh edges.

The time step is the positive factor times the square of the source component's mean edge length. With natural boundary conditions, solve (M + tK)u = eₛ. Fit the field −∇u/|∇u| by minimizing the integrated squared gradient mismatch with distance zero at the source. Faces with gradient magnitude times mean edge length at most 10⁻¹² of peak heat contribute zero direction. The count is reported. Unreachable estimates are missing. Linear residuals alone give no distance accuracy guarantee.

The sparse solves reuse the manifold triangle and reduction limits of B11 and have no dense 64-vertex mode matrix. The 9 × 9 planar grid exercises 81 vertices. These commands take flat positions and triangle indices followed by settings.

```text
M3DMeshPath[{0,0,0,1,0,0,0,1,0},{0,1,2},{1,2}]
M3DMeshHarmonic[{0,0,0,1,0,0,0,1,0},{0,1,2},{1,2}]
M3DMeshDistance[{0,0,0,1,0,0,0,1,0},{0,1,2},{0,2,1}]
```

## B11–B13 integration

The integration order is **B11 → B12 → B13**. [B11 (#277)](https://github.com/expert10000/Math3D/pull/277) covers mesh topology and homology. B12 adds discrete curvature and B13 adds the heat equation and spectral geometry. The sections below describe each candidate. Check GitHub for current merge and qualification status.

Prepare B11, B12 and B13 locally as a group before starting the PR sequence. Only one combined integration PR is active at a time. Keep full CI, deployments and predecessor checks. Track macOS runner acquisition independently from actual iOS failures and release qualification.

### B11 · Mesh topology and homology

| Milestones in order | Implementation and acceptance |
|---|---|
| MK-N171–174 | Index the triangle complex, classify edge incidence and vertex links, extract boundary loops and orientation, reduce triangle boundaries over ℤ/2 and return actual H1 cycles. Torus Betti numbers are (1,2,1). An open tube has two boundary loops and one generator. |
| MK-I154–157 | Use the selected source or a torus or tube fixture, inspect component invariants, rotate the wireframe, and highlight a selected cycle by source vertex ID. |
| GC-151–156 | Plot Betti numbers by dimension and Euler characteristic by component, select samples, link cycle paths, export CSV and publish point series. |
| GUX-97–102 | Version the study, store source bytes, retain selections, replay independently of the current fixture, reject tampering and restore in a fresh offline client. |

Run **Graph → Study → Sections → Closed mesh volume check → Periodic torus → Indexed mesh studies → Run mesh study**. The native command `M3DMeshTopology[{0,0,0,1,0,0,0,1,0},{0,1,2}]` describes a disk. Connectivity ignores unused vertices and geometric embedding. The search accepts at most 4,096 faces and two million elimination steps and displays up to 64 homology representatives. Nonmanifold components retain mod-2 homology but have no genus or boundary-loop claim.

### B12 · Discrete differential geometry

| Milestones in order | Implementation and acceptance |
|---|---|
| MK-N175–178 | Assemble barycentric vertex areas and cotangent weights, separate interior defects from boundary turns, compute Gaussian curvature and mean-curvature magnitude, and check Gauss–Bonnet by component. A unit octahedron has mean magnitude one. Tripling the mesh divides mean magnitude by three and Gaussian curvature by nine. |
| MK-I158–161 | Select Curvature, inspect the area and per-component residuals, choose a vertex or rotate its local view and inspect which boundary values are unavailable. |
| GC-157–162 | Plot area, defect, Gaussian curvature and mean magnitude by source ID, link markers to samples and export units and missingness to CSV. Withhold point series containing missing values. |
| GUX-103–108 | Preserve the operator version, mesh bytes, selected metric, vertex and loop. Recompute on restore, reject altered values and verify offline replay of an unavailable sample. |

Select **Open tube → Indexed mesh studies → Curvature**. The eight rim vertices have turning angles, but no interior curvature samples. Switch to **Periodic torus** for signed interior fields. The command `M3DMeshCurvature[{0,0,0,1,0,0,0,1,0},{0,1,2}]` gives area 0.5 and total turning 2π. The mean magnitude is half the norm of the cotangent Laplacian of the embedding. Cotangent weights keep their signs. Nonmanifold sources and ill-conditioned faces are rejected.

### B13 · Surface PDEs and spectral geometry

| Milestones in order | Implementation and acceptance |
|---|---|
| MK-N179–182 | Assemble the mass-normalized symmetric cotangent matrix, verify eigenpairs, check one zero mode per connected component and evolve a unit heat impulse. A right unit triangle gives eigenvalues 0, 3 and 9. Check energy decay, mass conservation, no transfer between components and inverse-square scaling. |
| MK-I162–165 | Choose Heat, set source vertex and time, inspect the spectral gap and numerical residuals, and clear previous results after edits or invalid requests. |
| GC-163–168 | Plot heat density, eigenvalues, mode shapes, total mass and squared L² norm. Link field samples to source vertices and export source, time, residual and units to CSV. |
| GUX-109–114 | Save both input settings and the selected mode and sample. Recompute on fresh offline replay, verify all fields, reject changed recipes and withhold unsupported or unconverged results. |

Use **Periodic torus → Indexed mesh studies → Heat**, source vertex 4 and time 1. The impulse integrates to one. In the graph menu, compare mass with the squared L² norm. Select an eigenmode, move the sample slider and reopen the saved study in Kernel Lab. The native command below runs the right triangle fixture.

```text
M3DMeshHeat[{0,0,0,1,0,0,0,1,0},{0,1,2},{0,0.25}]
```

The solver uses barycentric mass M and cotangent stiffness K in M du/dt = −K u, with unit diffusivity and zero normal flux on open boundaries. It diagonalizes M⁻¹ᐟ² K M⁻¹ᐟ² with the bounded native symmetric Jacobi solver. The dense limit is 64 used vertices. A mode is mass-normalized and its sign depends on the basis. Repeated eigenvalues can have multiple valid bases. Negative cotangent weights may produce negative densities, which remain visible. The reported residuals concern the discrete numerical solve. They do not estimate the error relative to a continuous surface.

### B09 · Exact predicates and solid validity

| Milestones in order | Implementation and acceptance |
|---|---|
| MK-N163–166 | Use a common binary lattice for determinant signs. Reject nonmanifold fans and improper intersections. Require two agreeing rays per shell relation and alternating orientation. Sum exact signed volume numerators. A one-ULP gap stays separate, a box with a cavity measures 21 and a partial search withholds volume. |
| MK-I146–149 | Check the selected indexed source, adjust or cancel the budget, inspect failing faces and select a shell to inspect its parent, orientation role and Euler data. |
| GC-139–144 | Draw signed shell bars around zero, select by source ID, label units and cavity sign, export CSV, publish a point series and disable publication for invalid or unresolved results. |
| GUX-85–90 | Version the study, encode exact source bytes, retain the budget and selection, recompute on import, reject altered or mismatched live data and restore a cavity offline. |

### B10 · Mesh Boolean operations

| Milestones in order | Implementation and acceptance |
|---|---|
| MK-N167–170 | Check both operands, partition triangle boundaries using rational cuts, construct union/intersection/A minus B and recheck the rounded indexed output. Verify the 40.5, 7.5 and 16.5 volume identities, oblique tetrahedra and coincident, nested, touching and disjoint cases. |
| MK-I150–153 | Choose a local second mesh or import JSON, select operation and budget, distinguish empty and withheld results, and inspect the selected output triangle and source face in the local view. |
| GC-145–150 | Compare A, B and result volume, publish Graph points, link output faces to input IDs, export CSV and indexed mesh, block incomplete publication and retain a true empty volume of zero. |
| GUX-91–96 | Archive both operands, operation and budget, preserve the selected output face, recompute rounded output and provenance, reject changed studies without replacing prior results, and replay offline on a fresh narrow client. |

See the [solid study and Boolean exercises](mesh-geometric-diagnostics.md#b09--exact-shell-study). Both studies use the native command layer and record installed and independent qualification separately.

## What to try

1. Open **Graph → Study → Sections** or **Kernel Lab → Notebook → Sections and continuation**. Expand **Arbitrary plane sections** on the candidate branch.
2. Select `Torus[3,1]` and **Vertical cut**. Choose Path 2. Move the linked sample and check the same vertex in both projections. Pin the plane and move it.
3. Choose **Equator**. The two paths now surround an annulus. Its exact area is 12π. At height 1 the plane touches one ring of length 6π and encloses zero area. Mesh lengths approximate these values.
4. Scan the offsets. Jump to a change in path count. Export the selected 3D Curve or save the Surface with every Curve. Reopen in another loaded browser with networking disabled. Recall a pin and check which path is selected.

### Work delivered for review

| Stage | Native and interactive work | Graph and project work | Reproduction guide |
|---|---|---|---|
| MK-N127–130 · MK-I110–113 · GC-85–90 · GUX-31–36 | Adaptive continuation, fold refinement, two-surface residuals, linked visits and evidence per quantity | Bounded envelopes, oriented lobes, multiple cut targets, preview, fork, undo and portable studies | [Portable studies](https://github.com/expert10000/Math3D/blob/13dc60f718215a651a614d2288e438c0cdb0cbcb/docs/portable-studies-gux31-36.md) |
| MK-N131–134 · MK-I114–117 · GC-91–96 · GUX-37–42 | Indexed triangles, clipped paths, refinement levels and comparison to analytic radii | Native Graph, Curve, Surface and Mesh package with verified binary resources and offline remeasurement | [Ring and mesh](https://github.com/expert10000/Math3D/blob/13dc60f718215a651a614d2288e438c0cdb0cbcb/docs/ring-mesh-sections.md) |
| MK-N135–138 · MK-I118–121 · GC-97–102 · GUX-43–48 | Arbitrary planes, contour nesting, supporting contacts, sweeps and linked local views in Geometry, Surface and Mesh | Independent Graph paths, 3D Curves, project relations, eight pins, comparison and offline replay | [Arbitrary sections](https://github.com/expert10000/Math3D/blob/13dc60f718215a651a614d2288e438c0cdb0cbcb/docs/arbitrary-plane-sections.md) |

### Command contract

Run each line in the same native session. The existing Scene Script remains available. Commands, inspectors, notebooks and CLI runs should identify the same source, units, coordinate convention and numerical method.

```text
M3DMeshSection[3,1,0.6]
section=M3DPlaneSection[Sphere[3],{1,1,1},2]
M3DSectionArea[section]
M3DSectionLength[section]
M3DSectionContours[section]
M3DSectionSweep[Torus[3,1],{0,0,1},{-2,2,0.125}]
```

The plane satisfies unit(normal) · position = signed distance. Reversing both signs keeps the plane. For the sphere above the reference area is 5π. Closed, disjoint or nested simple loops admit an even–odd area. Open or ambiguous sections withhold total area. Mesh tangencies, narrow components and intermediate topology changes can be missed. Geometry uses the local object definition. Raw indexed meshes support inspection and Curve export. Recipe replay requires a parameterized source.

## Earlier mesh diagnostics

**B08 ([#274](https://github.com/expert10000/Math3D/pull/274))** · MK-N159–162 · MK-I142–145 · GC-133–138 · GUX-79–84 added adjacency-aware intersection classification, conservative filtered predicates, component containment and hierarchical acceleration. No solid certification until all required topological and geometric checks are independently qualified. Keep exact source identity, unresolved predicates, budget exhaustion and candidate counts visible. Real Sage, Wolfram, Windows installed and Android installed qualification remain outstanding.

### B08 acceptance breakdown

| ID | Change | Acceptance |
|---|---|---|
| MK-N159 | Adjacency-aware pair classification | Distinguish expected shared vertex/edge from intersection extending beyond the shared simplex; unresolved remains explicit. |
| MK-N160 | Filtered orientation and plane predicates | Compare binary64 determinate decisions with exact rational fixtures; near-tolerance ambiguity cannot become an unsupported definitive result. |
| MK-N161 | Hierarchical candidate acceleration | A deterministic BVH or equivalent bounded hierarchy produces equivalent evidenced pairs to the sweep on regression fixtures; retain visited/pruned/budget counts. |
| MK-N162 | Component containment probes | Test disjoint, nested, touching and crossing shells; withhold inside/outside when shell validity or probe is ambiguous. |
| MK-I142 | Compare sweep and accelerated diagnostic | Select strategy, inspect candidate counts, cancel and invalidate on source edits. |
| MK-I143 | Inspect adjacency evidence | Show common vertex/edge and intersection evidence independently. |
| MK-I144 | Link issue to live spatial face highlighting where supported | On a verified live mesh highlight source face IDs; explicitly withhold unsupported frame mappings. |
| MK-I145 | Inspect component containment and missing prerequisites | Label candidate inside/outside/ambiguous with supporting probe and limitations. |
| GC-133 | Compare candidate distributions | Show strategy, component, counts and unresolved status. |
| GC-134 | Plot exact/filtered disagreement | Preserve the probe or face-pair identity. |
| GC-135 | Plot component relation network | Use only evidenced relations; distinguish unknown. |
| GC-136 | Select linked diagnostic pair or probe | Source IDs and Graph selection agree. |
| GC-137 | Export relation and strategy CSV | Source checksum, method, tolerance, budget and status accompany every row. |
| GC-138 | Regression tests for unsupported or incomplete relations | Refuse misleading complete Graph snapshots. |
| GUX-79 | Version portable geometry evidence | Keep earlier archive replay and explicitly version new predicates. |
| GUX-80 | Save strategy and containment settings | Exact mesh bytes, probe recipe and selected issue persist. |
| GUX-81 | Recompute before accepting saved results | Refuse forged changes and unsupported versions. |
| GUX-82 | Transfer fresh offline | Reopen the selected relation or pair on a loaded offline client. |
| GUX-83 | Document separate external/device qualification | Preserve missing and unresolved states. |
| GUX-84 | Add combined acceptance gate | Native, CLI, production browser, installed and independently reproduced evidence tracked separately. |

### Recently delivered geometric-diagnostic acceptance breakdown (#262–265)

| ID | Change | Acceptance |
|---|---|---|
| MK-N155 | Bounded triangle broad phase | A separated pair is excluded and overlapping bounding boxes are counted; exhaustion is explicit. |
| MK-N156 | Nonadjacent intersection/contact classification | Known crossing, coplanar overlap and clean separation fixtures distinguish confirmed, contact and unresolved cases. |
| MK-N157 | Connected shell component diagnostics | Retain per-component orientation, face counts and cross-component contacts without inferring solid containment. |
| MK-N158 | Cancellation, scale and deterministic fixtures | Identical input yields stable issue order; cancellation or budget exhaustion cannot claim complete qualification. |
| MK-I138 | Launch geometric diagnostics from closed shell inspector | The topology result remains separate; run and cancel the geometric check. |
| MK-I139 | Inspect face pair and reason | Selecting an issue identifies both triangle indices and the evidence. |
| MK-I140 | Link issue to source-indexed local projection | Select the same pair in XY, XZ and YZ projections; live 3D viewport highlighting remains a follow-on. |
| MK-I141 | Preserve invalidation and missing evidence | Source edits clear stale geometric findings; no automatic volume certification. |
| GC-127 | Ordered issue table | Sort stable face pair IDs, component IDs and reason. |
| GC-128 | Issue distribution by component | Counts preserve unknown or budget-limited status. |
| GC-129 | Create diagnostic Graph samples | Project only evidenced quantities with coordinate and unit labels. |
| GC-130 | Inspect selected diagnostic sample | The selected Graph point and source issue agree. |
| GC-131 | Export issue CSV | Include source checksum, face identifiers, classification and method. |
| GC-132 | Regression tests for gaps and snapshots | Incomplete diagnostics do not become a complete connected series. |
| GUX-73 | Save geometric evidence archive | Preserve exact mesh bytes, bounded search settings and selected issue. |
| GUX-74 | Replay and compare | Recompute results before accepting archived measurements. |
| GUX-75 | Reject tampered or foreign inputs | The previous valid study remains intact. |
| GUX-76 | Fresh offline client replay | Selected issue and evidence are restored in portrait. |
| GUX-77 | Evidence manifest | Platform and optional provider execution are independently marked. |
| GUX-78 | Combined acceptance gate | Include native, CLI, production browser, and separately verified installed-device results. |

### Recently delivered batches

- MK-N155–158 / MK-I138–141 / GC-127–132 / GUX-73–78: [#262–265](https://github.com/expert10000/Math3D/pull/265) bounded nonadjacent crossing, coplanar overlap, contact and unresolved classifications; component edge and algebraic volume checks; `M3DMeshGeometry`; local projections, Graph point-pair snapshots, CSV and exact-byte archive replay. See [geometric diagnostics](https://github.com/expert10000/Math3D/blob/083132568342f1b520940d7ce1c997c2dc004234/docs/mesh-geometric-diagnostics.md). Local exact-integer SAT comparison on 2,000 deterministic triangles: 1,994 determinate decisions agree, 6 unresolved, zero contradictory decisions. Scope excludes shared-vertex pairs and containment; this is not geometric certification. Final local acceptance: 452 curve/Graph tests, 740 kernel tests, six CLI tests, actual headless native command, 29 production Chromium journeys, inventory and changed-file TypeScript passed. Real installed devices and optional compute engines remain unverified; browser worker diagnostics were unavailable and build workers were serialized locally.

- MK-N151–154 / MK-I134–137 / GC-121–126 / GUX-67–72: [#258–261](https://github.com/expert10000/Math3D/pull/261) exact mesh and slab identity, independent Sage/Wolfram runners and Python control, per-quantity agreement/disagreement/missing, sampled native convergence, residual Graph snapshots and verified offline comparison archives. See [mesh provider comparison guide](https://github.com/expert10000/Math3D/blob/c0735de91fbf0c44bf67abcf3f4eed7c4f88d089/docs/closed-mesh-reference.md). 443 curve tests, 740 kernel tests, six CLI tests, 26 production Chromium journeys and changed-file TypeScript passed; actual Python control agreed on 66 axial box, 130 diagonal box, and 66 tetrahedron cells. Native and offline browser evidence only; optional worker diagnostics were unavailable. Live external engine and installed device evidence remain unverified.

- MK-N143–146 / MK-I126–129 / GC-109–114 / GUX-55–60: [#250–253](https://github.com/expert10000/Math3D/pull/253) adaptive sampling, split history, sampled topology brackets, separate seed/refined Graph profiles and offline replay. See [adaptive volume](https://github.com/expert10000/Math3D/blob/5988e9060bbd3a3b08ea9d0706bce25f17df2245/docs/adaptive-volume.md).
- MK-N147–150 / MK-I130–133 / GC-115–120 / GUX-61–66: [#254–257](https://github.com/expert10000/Math3D/pull/257) oriented indexed shell validation, tetrahedral vs midpoint volume, cancellable inspector, Graph snapshot and CSV, exact binary mesh archive with checksum and remeasurement. See [closed mesh volume](https://github.com/expert10000/Math3D/blob/7a684daff2635300eab11d79674c19817064a31a/docs/closed-mesh-volume.md). Closed oriented topological prerequisites are checked; geometric self-intersections and rigorous error bounds are not certified. Local combined acceptance: 437 native curve tests, 740 kernel tests, six CLI tests, 23 Chromium production-build journeys and changed-file TypeScript passed; hosted CI and installed candidates remain separate gates.

### Uniform volume batch (retained acceptance criteria)

**Available for review** · [Native commands #246](https://github.com/expert10000/Math3D/pull/246) → [Inspector #247](https://github.com/expert10000/Math3D/pull/247) → [Graph profiles #248](https://github.com/expert10000/Math3D/pull/248) → [Offline replay #249](https://github.com/expert10000/Math3D/pull/249). Use [the combined test guide](https://github.com/expert10000/Math3D/blob/7c7be9faac98c4b9761c283e9abae4fb66cece86/docs/section-volume.md) on the last branch.

In **Arbitrary plane sections**, choose a sphere or ring torus, then **Volume from parallel sections → Estimate volume**. Use **Selected slab** to inspect a midpoint. Cumulative volume is plotted at each slab’s upper boundary. Use **Save volume profile** for a replayable measurement file. This is separate from the Surface and Curve project.

Estimate volume by adding thin slabs across the full support of a sphere or ring torus. Each slab contributes its midpoint section area times its thickness. Keep the surface grid and the number of slabs independently visible. Compare the result against the smooth solid and repeat with half as many slabs on the same grid. The difference is a sensitivity check. It cannot certify the discretization error.

```text
M3DSectionProfile[Torus[3,1],{0,0,1},32]
M3DSectionVolume[Sphere[3],{1,1,1},32]
```

Each row defines a commit and an observable acceptance criterion. Review one PR per track, starting from #245 and continuing in table order. The combined source is on #249. Check its CI separately from local acceptance.

| ID | Change | Acceptance |
|---|---|---|
| MK-N139 | Compute analytic support and smooth volume for a normalized direction | Sphere radius 3 spans ±3. Torus 3,1 spans ±1 axially and ±4 transversely. Reject open sources. |
| MK-N140 | Sample bounded midpoint sections with path counts, holes, area and perimeter | Reversing the normal reverses the profile. A cancelled run stops. |
| MK-N141 | Sum slab contributions and compare half-resolution and analytic volumes | Withhold incomplete estimates. Check 36π for the sphere and 6π² for the torus. |
| MK-N142 | Register both commands and include native regression tests | CLI and session results agree. Invalid counts and a zero normal fail explicitly. |
| MK-I122 | Add on-demand volume controls in the plane inspector | The user can choose the slab count separately from the mesh grid. |
| MK-I123 | Compare the estimate, analytic reference and coarser run | Show the difference in volume units. Unavailable values stay unavailable. |
| MK-I124 | Link individual slab samples to the cutting plane | Selecting a row changes the distance without changing the source or normal. |
| MK-I125 | Invalidate results on recipe changes and test the interaction | Changing the grid, direction or source removes stale results. |
| GC-103 | Build ordered area and perimeter series | Horizontal coordinates are signed offsets. Keep distinct units. |
| GC-104 | Calculate slab contributions and running volumes | The last cumulative value equals the full estimate. |
| GC-105 | Draw selectable profile samples | Selected points and the plane agree. Undefined values cannot become zero samples. |
| GC-106 | Send the selected quantity to Graph as a point-table snapshot | Use one ordered series. Block incomplete lines. |
| GC-107 | Export the sampled table | Include offsets, counts, area, perimeter, contribution and running total in CSV. |
| GC-108 | Test point-table creation, ordering and export | Verify row counts and snapshot independence after a new run. |
| GUX-49 | Navigate samples with the keyboard | First and last samples are reachable from the slider. |
| GUX-50 | Locate the largest sampled section | Jump to a measured row and identify it as a sample maximum. |
| GUX-51 | Save the recipe, selected row, metric and measurements | Keep grid, normal, slab count and method version together. |
| GUX-52 | Recompute before accepting saved data | Changed measurements, invalid selections and unsupported versions are rejected. |
| GUX-53 | Restore a profile into a loaded offline inspector | A rejected import leaves the existing study intact. |
| GUX-54 | Exercise transfer and Graph export end to end | Open a fresh narrow browser, disconnect, restore, navigate and compare. |

## Acceptance tests

### Reproducible checks

Run from the root of the candidate checkout with dependencies installed. On earlier branches some suites and commands will be absent.

```sh
node scripts/build-math.mjs
node tools/math/language/inventory.mjs --check
node tools/math/curveAcceptance.mjs
npm --prefix renderer run build:web
node tools/math/curveAcceptance.mjs --web
```

Record the commit, tree, dirty state, runtime, browser, grid, input, tolerance and resulting files. Inspect `output/curve-acceptance/<commit>/`. Compare the actual PR head with its intended parent. After integration, run again on the resulting main commit. A successful local browser run covers the loaded client only. Collect desktop cold-start, Android device and live provider results separately.

**Baseline at [#245](https://github.com/expert10000/Math3D/pull/245)** · Local production build, command inventory, changed-file TypeScript, 411 curve tests, 740 kernel tests, six CLI tests and 16 Chromium cases passed. A separate live mesh export check used 33 × 33 and 17 × 17 grids. External engines, installed desktop and physical devices were outside that run. Test counts describe that revision only.

**Volume batch at [#249](https://github.com/expert10000/Math3D/pull/249)** · Local checks passed the production build, command inventory, changed-file TypeScript, 425 curve tests, 740 kernel tests, six CLI tests and all 18 Chromium cases. Browser tests covered selecting a slab, invalidation, CSV and Graph transfer, reopening in an offline 412 × 846 client and refusal of altered measurements. Live engines and installed platforms remain unverified for this batch.

The convergence test covers 54 combinations of two solids, three normals, three mesh grids and three slab counts. Maximum observed relative errors were 5.066% at grid 16, 1.266% at grid 32 and 0.356% at grid 64. These are fixture results. Increasing the number of slabs can expose more mesh error.

### Regression gates

| Area | Exercise | Evidence to retain |
|---|---|---|
| PS-01–12 and GC-01–24 | Repeat F01–F22 and R01–R15, endpoint derivatives, both node visits, clipped implicit curves, retracing and reversal | Source identity, open bounds, selected parameter, tangent availability, signed loop area, traversal length and every unsupported case |
| GC-25–60 | Clustered roots, irrational directions, a line lying on the curve, uncertain cells, holes and corner contacts | Separate enclosures from midpoint estimates. Retain the uncertified width. Refuse ambiguous extrusion. |
| GC-61–78 | Reverse an oriented hole, change grid depth, compare Green identities and re-open a revolved profile | Preserve axis mapping. Reject the old receipt after an edit. |
| MK-I94–113 and GUX-01–24 | Start 2D with WebGL unavailable, replay a geodesic, compare a quantity in the command bar and notebook, refine near a fold | Record step rejection, residuals, exact scope and backend version. Missing Sage or Wolfram evidence stays unverified. |
| GC-79–90 and GUX-25–36 | Restrict y = 2ax − a² to a ∈ [−2,2], measure both figure-eight lobes, cancel and undo a shared edit | Exclude x = 2.1 from the envelope. Recover signed lobes of magnitude 4/3 for the reference fixture. Preserve independent targets. |
| GC-91–96 and GUX-37–42 | Export two linked ring cuts, reopen in a fresh library and remove a required buffer from a disposable copy | Remeasure the actual stored triangles. Refuse a missing resource or duplicate identity without changing the open project. |
| GC-97–102 and GUX-43–48 | Compare horizontal and vertical torus cuts, a supporting ring, an open chart and a zero normal | Preserve separate 3D paths, hole parity, nullable values, original selection and pin order. |
| Volume profiles | Repeat with 16, 32 and 64 slabs. Rotate the normal and refine the mesh separately. | Check reference volumes, sampled differences, missing data, exact exported row counts and refusal of altered measurements. |

## Future batches

These studies landed in B05–B10. Live external engines and installed devices require separate qualification.

| Proposed range | Scientific question | Acceptance before advancing |
|---|---|---|
| MK-N143–146 · MK-I126–129 · GC-109–114 · GUX-55–60 (review: #250–253) | Where should a profile be sampled more densely? Refine around large area changes and changes in contour count. | Retain the original grid, mark unresolved transitions, stop at the evaluation budget and reproduce the adaptive samples from the saved recipe. |
| MK-N147–150 · MK-I130–133 · GC-115–120 · GUX-61–66 (review: #254–257) | Can arbitrary closed meshes support volume checks? Compare oriented triangle volume with slice integration. | A known box passes under translation and rotation. An open shell, invalid winding or non-manifold edge blocks certification. Reopen from archived mesh bytes. |
| MK-N151–154 · MK-I134–137 · GC-121–126 · GUX-67–72 (review: #258–261) | How reproducible are the results across clients and providers? | Compare native, optional Sage and Wolfram results per quantity. Repeat installed offline transfer on Windows and Android. Preserve disagreement and missing evidence. |
| MK-N155–158 · MK-I138–141 · GC-127–132 · GUX-73–78 (review: #262–265) | Can topologically valid meshes be checked for geometric intersections? | Bound pair enumeration, distinguish excluded adjacency and unresolved contacts, inspect offending faces, retain snapshot provenance and replay exact mesh bytes without certifying an incomplete search. |
| MK-N159–162 · MK-I142–145 · GC-133–138 · GUX-79–84 (B08) | Can adjacency-aware and hierarchical diagnostics identify geometric validity prerequisites and nested components? | Verify expected shared simplex, filtered predicates, equivalent candidate sets, withheld ambiguous containment and replay. |
| MK-N163–166 · MK-I146–149 · GC-139–144 · GUX-85–90 (B09) | Can a bounded exact search check shell orientation and cavity nesting? | Preserve exact determinant signs, withhold incomplete volumes and replay the selected shell. |
| MK-N167–170 · MK-I150–153 · GC-145–150 · GUX-91–96 (B10) | Can the checked shells produce reusable Boolean meshes? | Recheck rounded output, preserve face provenance, and distinguish zero volume from unavailable evidence. |
| MK-N171–174 · MK-I154–157 · GC-151–156 · GUX-97–102 (B11) | Mesh topology and homology | Verify cycles against source edges and Euler identities. |
| MK-N175–178 · MK-I158–161 · GC-157–162 · GUX-103–108 (B12) | Discrete differential geometry | Verify curvature, scale laws and boundary terms. |
| MK-N179–182 · MK-I162–165 · GC-163–168 · GUX-109–114 (B13) | Surface PDEs and spectral geometry | Check eigenpairs, heat mass and energy. |
| MK-N183–186 · MK-I166–169 · GC-169–174 · GUX-115–120 (B14) | Edge shortest paths | Compare chord and route, preserve original IDs and missing samples. |
| MK-N187–190 · MK-I170–173 · GC-175–180 · GUX-121–126 (B15) | Harmonic potentials | Verify pinned values, free residual, flux balance and conductance. |
| MK-N191–194 · MK-I174–177 · GC-181–186 · GUX-127–132 (B16) | Heat-method surface distance | Verify scaling, solver residuals, disconnected targets and comparison bounds. |
| MK-N195–198 · MK-I178–181 · GC-187–192 · GUX-133–138 (B17) | Harmonic contours | Verify edge ownership, connected loops, isolated points and plateaus. |
| MK-N199–202 · MK-I182–185 · GC-193–198 · GUX-139–144 (B18) | Sublevel area | Verify complementary area, exact flat levels, scale and linked clipping. |
| MK-N203–206 · MK-I186–189 · GC-199–204 · GUX-145–150 (B19) | Equal-area bands | Verify inversion, conservation, clipping and infeasible plateaus. |

## Kernel foundations

These merged changes supply the operations used by the studies above. A merged implementation does not establish that every platform or optional provider has been qualified.

| Milestones | What to keep working | Evidence |
|---|---|---|
| MK-A01–07 · MK-B01–07 | Preserve typed expressions, assumptions and exact values across Graph and Surface. Replay simplification, differentiation and exact linear algebra. | [#148](https://github.com/expert10000/Math3D/pull/148) · [#149](https://github.com/expert10000/Math3D/pull/149) |
| MK-C01–06 · MK-D01–10 | Check numerical quadrature and linear algebra, differential geometry, intrinsic operators, Surface Atlas, Geometry and Mesh against reference data. | [#150](https://github.com/expert10000/Math3D/pull/150) · [#151](https://github.com/expert10000/Math3D/pull/151) · [#154](https://github.com/expert10000/Math3D/pull/154) · [#155](https://github.com/expert10000/Math3D/pull/155) · [#157](https://github.com/expert10000/Math3D/pull/157) |
| MK-ARCH-01–20 · GEO-G01–03 | Inspect expressions, domains and execution decisions. Open matching Theory and Atlas examples. Reuse mathematical input in Graph. | [#156](https://github.com/expert10000/Math3D/pull/156) · [#158](https://github.com/expert10000/Math3D/pull/158) · [#159](https://github.com/expert10000/Math3D/pull/159) · [#165](https://github.com/expert10000/Math3D/pull/165) · [#166](https://github.com/expert10000/Math3D/pull/166) · [#167](https://github.com/expert10000/Math3D/pull/167) |
| MK-E01–12 · MK-F · MK-G01–06 | Keep native execution available. Check routing, isolated providers, notebook dependencies, cycles, stale results and journey replay. | [#164](https://github.com/expert10000/Math3D/pull/164) · [#167](https://github.com/expert10000/Math3D/pull/167) |
| MK-Q01–04 · MK-H01–08 · MK-N01–27 · MK-I01–15 · MK-UI01–12 | Open a native study from Kernel Lab and preserve source identity, original provider and portable verification results. | [#168](https://github.com/expert10000/Math3D/pull/168) · [#169](https://github.com/expert10000/Math3D/pull/169) |
| MK-N28–45 · MK-I16–33 | Keep qubit channels, seeded measurements, one- and two-qubit reconstruction and uncertainty evidence reproducible. | [#170](https://github.com/expert10000/Math3D/pull/170) · [#171](https://github.com/expert10000/Math3D/pull/171) · [#172](https://github.com/expert10000/Math3D/pull/172) · [#173](https://github.com/expert10000/Math3D/pull/173) · [#174](https://github.com/expert10000/Math3D/pull/174) · [#175](https://github.com/expert10000/Math3D/pull/175) |
| MK-N46–60 · MK-I34–48 | Compare correlation and teleportation fixtures. Open editable Graph, Surface and Geometry documents from native commands. | [#178](https://github.com/expert10000/Math3D/pull/178) · [#179](https://github.com/expert10000/Math3D/pull/179) · [#180](https://github.com/expert10000/Math3D/pull/180) · [#181](https://github.com/expert10000/Math3D/pull/181) · [#182](https://github.com/expert10000/Math3D/pull/182) |
| MK-L01–15 · MK-N61–75 · MK-I49–63 | Plan and evaluate symbolic sessions from the command bar, notebook and CLI. Preview Scene Script and Journey migrations without overwriting the source. | [#183](https://github.com/expert10000/Math3D/pull/183) · [#186](https://github.com/expert10000/Math3D/pull/186) · [#187](https://github.com/expert10000/Math3D/pull/187) · [#188](https://github.com/expert10000/Math3D/pull/188) · [#189](https://github.com/expert10000/Math3D/pull/189) |
| MK-L16–44 · MK-N76–86 · MK-I64–69 | Keep Geometry identity through edits and replay. Distinguish exact, simulated and floating-point values in the study datasets. | [#190](https://github.com/expert10000/Math3D/pull/190) · [#194](https://github.com/expert10000/Math3D/pull/194) · [#195](https://github.com/expert10000/Math3D/pull/195) · [#196](https://github.com/expert10000/Math3D/pull/196) · [#199](https://github.com/expert10000/Math3D/pull/199) |

### Project and execution contracts

- Keep the original command, source ID, branch or traversal, domain and units together. Mark dependent results historical after a source edit. Review changes before applying them as one undoable operation.
- Keep the native kernel usable without an external engine. Record provider version, input, precision, supported quantity and residual for each comparison. Agreement on a scalar says nothing about an untested branch or mesh.
- A disconnected reader must be able to inspect historical results without executing saved commands. Verify binary resources before accepting a project transfer. Preserve a clear route back to the source object.
- [Document identity](kernel-document-identity.md) · [Command transactions](kernel-command-transactions.md) · [Dependency invalidation](kernel-derived-dependency-invalidation.md) · [Execution broker](kernel-scientific-execution-broker.md) · [Analysis results](kernel-analysis-results.md)

## PR ledger

This table is a historical snapshot. A child PR includes its parent’s tree. Land the parent first, refresh the child and check the new head. Independent changes such as #218 and #219 require a combined regression run before release.

| PR | Milestones | Delivered scope | At review |
|---|---|---|---|
| [#190](https://github.com/expert10000/Math3D/pull/190) | MK-L16–18 / MK-N76–78 / MK-I64–66 | Preserve Geometry identity across Scene Script, commands, inspector edits and replay | Merged |
| [#191](https://github.com/expert10000/Math3D/pull/191) | PS-01–12 | Recover parametric singularities, branch inspection and linked measurements on main | Merged |
| [#192](https://github.com/expert10000/Math3D/pull/192) | GC-01–06 | Correct curve derivatives, endpoint handling and plot sampling, then open ParametricPlot in Graph | Merged |
| [#193](https://github.com/expert10000/Math3D/pull/193) | GC-07–12 | Graph promotion, space curves and native curve studies | Merged |
| [#194](https://github.com/expert10000/Math3D/pull/194) | MK-L19–24 | Interactive Manipulate, live Geometry bindings and reusable project tools | Merged |
| [#195](https://github.com/expert10000/Math3D/pull/195) | MK-L25–30 | Native scientific commands and surface studies | Merged |
| [#196](https://github.com/expert10000/Math3D/pull/196) | MK-L31–36 | Language evidence, portable source, notebook revisions and compatibility preview | Merged |
| [#197](https://github.com/expert10000/Math3D/pull/197) | GC-13–18 | Inspect visits, compare intervals, measure loops and link spline and surface evidence | Merged |
| [#198](https://github.com/expert10000/Math3D/pull/198) | GC-19–24 | Check curve evidence, replay linked traces and qualify interactive previews | Merged |
| [#199](https://github.com/expert10000/Math3D/pull/199) | MK-L37–44 / MK-N79–86 / MK-I67–69 | Native scientific commands, quantum controls and study datasets | Merged |
| [#200](https://github.com/expert10000/Math3D/pull/200) | GC-25–30 | Inspect implicit curves at integer points and replay local evidence | Merged |
| [#201](https://github.com/expert10000/Math3D/pull/201) | MK-L45–48 / MK-N87–90 / MK-I70–73 | Native runtime, reusable packages and worker qualification | Merged |
| [#202](https://github.com/expert10000/Math3D/pull/202) | GC-31–36 | Isolate and review line intersections of implicit curves | Merged |
| [#203](https://github.com/expert10000/Math3D/pull/203) | MK-L49–56 / MK-N91–94 / MK-I74–77 | Gallery commands, surface editing and replay | Merged |
| [#204](https://github.com/expert10000/Math3D/pull/204) | MK-N95–98 | Compare ring torus samples and verify sweep evidence | Merged |
| [#205](https://github.com/expert10000/Math3D/pull/205) | MK-I78–81 | Inspect torus sweep differences and reopen a selected chart | Merged |
| [#206](https://github.com/expert10000/Math3D/pull/206) | GC-37–42 | Inspect sign intervals and length bounds on implicit curve sections | Open on main |
| [#207](https://github.com/expert10000/Math3D/pull/207) | MK-N99–102 | Measure a closed triangular ring torus through the native command language | Merged |
| [#208](https://github.com/expert10000/Math3D/pull/208) | MK-I82–85 | Compare measured torus grids and download the selected mesh | Merged |
| [#209](https://github.com/expert10000/Math3D/pull/209) | GC-43–48 | Bound implicit region areas and verify the exported window | Open on #206 |
| [#210](https://github.com/expert10000/Math3D/pull/210) | MK-N103–106 | Compare analytical and discrete curvature across surface families | Merged |
| [#211](https://github.com/expert10000/Math3D/pull/211) | MK-I86–89 | Link analytical and discrete probes, convergence and Mesh handoff | Merged |
| [#212](https://github.com/expert10000/Math3D/pull/212) | GC-49–54 | Integrate implicit regions, inspect boundaries and reopen Mesh extrusions | Open on #209 |
| [#213](https://github.com/expert10000/Math3D/pull/213) | MK-N107–110 | Measure directional curvature, Gauss–Bonnet terms and refinement order | Merged |
| [#214](https://github.com/expert10000/Math3D/pull/214) | GC-55–60 | Combine implicit regions, inspect holes and send verified extrusions to Mesh | Open on #212 |
| [#215](https://github.com/expert10000/Math3D/pull/215) | MK-I90–93 | Rotate normal sections and inspect Gauss–Bonnet and convergence | Merged |
| [#216](https://github.com/expert10000/Math3D/pull/216) | GUX-01–06 | Open Graph 2D without WebGL, route modes and navigate the Inspector | Open on #214 |
| [#217](https://github.com/expert10000/Math3D/pull/217) | MK-N111–114 | Trace geodesics and parallel transport with refinement evidence | Merged |
| [#218](https://github.com/expert10000/Math3D/pull/218) | MK-I94–97 | Follow geodesics, inspect parallel vectors and replay paths | Open on main |
| [#219](https://github.com/expert10000/Math3D/pull/219) | GC-61–66 | Integrate region densities and compare circulation, flux and Green identities | Open on #214 |
| [#220](https://github.com/expert10000/Math3D/pull/220) | GUX-07–12 | Author planar fields, inspect 3D surfaces and link section views | Open on #216 |
| [#221](https://github.com/expert10000/Math3D/pull/221) | MK-N115–118 | Unified graph commands and exact native results | Open on #220 |
| [#222](https://github.com/expert10000/Math3D/pull/222) | MK-I98–101 | Graph calculation and backend controls in Kernel Lab | Open on #221 |
| [#223](https://github.com/expert10000/Math3D/pull/223) | GC-67–72 | Scientific projection, exact loci and receipt verification | Open on #222 |
| [#224](https://github.com/expert10000/Math3D/pull/224) | GUX-13–18 | Graph execution, Sage and Wolfram comparison, and editable results | Open on #223 |
| [#225](https://github.com/expert10000/Math3D/pull/225) | MK-N119–122 | Native profile, circulation and real cubic commands | Open on #224 |
| [#226](https://github.com/expert10000/Math3D/pull/226) | MK-I102–105 | Interactive scientific notebook and experiment replay | Open on #225 |
| [#227](https://github.com/expert10000/Math3D/pull/227) | GC-73–78 | Source-linked curve, field and mesh projections | Open on #226 |
| [#228](https://github.com/expert10000/Math3D/pull/228) | GUX-19–24 | Graph scientific experiments, linked projects and report evidence | Open on #227 |
| [#229](https://github.com/expert10000/Math3D/pull/229) | MK-N123–126 | Inspect multivariable jets, continue implicit branches and verify sections | Open on #228 |
| [#230](https://github.com/expert10000/Math3D/pull/230) | MK-I106–109 | Explore turning points and linked 2D and 3D cuts in Kernel Lab | Open on #229 |
| [#231](https://github.com/expert10000/Math3D/pull/231) | GC-79–84 | Link and regenerate height sections and promote intersections to 3D Curve | Open on #230 |
| [#232](https://github.com/expert10000/Math3D/pull/232) | GUX-25–30 | Explore linked sections, refresh Graph objects and reopen experiments | Open on #231 |
| [#233](https://github.com/expert10000/Math3D/pull/233) | Roadmap | Graph, Curves and Kernel through GC-132 and GUX-78 | Open on main |
| [#234](https://github.com/expert10000/Math3D/pull/234) | MK-N127–130 | Adapt continuation, refine folds and verify section quantities | Open on #232 |
| [#235](https://github.com/expert10000/Math3D/pull/235) | MK-I110–113 | Follow numerical visits and export section evidence | Open on #234 |
| [#236](https://github.com/expert10000/Math3D/pull/236) | GC-85–90 | Preserve bounded envelopes and save linked cuts as native projects | Open on #235 |
| [#237](https://github.com/expert10000/Math3D/pull/237) | GUX-31–36 | Review linked changes and transfer scientific studies across browsers | Open on #236 |
| [#238](https://github.com/expert10000/Math3D/pull/238) | MK-N131–134 | Measure torus sections directly on the triangle mesh | Open on #237 |
| [#239](https://github.com/expert10000/Math3D/pull/239) | MK-I114–117 | Inspect measured cross sections and export a selected mesh run | Open on #238 |
| [#240](https://github.com/expert10000/Math3D/pull/240) | GC-91–96 | Package linked cuts with a reproducible Surface and Mesh | Open on #239 |
| [#241](https://github.com/expert10000/Math3D/pull/241) | GUX-37–42 | Export, review and reopen linked ring studies with mesh buffers | Open on #240 |
| [#242](https://github.com/expert10000/Math3D/pull/242) | MK-N135–138 | Intersect indexed surfaces with arbitrary planes and measure contours | Open on #241 |
| [#243](https://github.com/expert10000/Math3D/pull/243) | MK-I118–121 | Inspect a cutting plane in linked spatial and planar views | Open on #242 |
| [#244](https://github.com/expert10000/Math3D/pull/244) | GC-97–102 | Project plane paths, export 3D Curves and inspect topology changes | Open on #243 |
| [#245](https://github.com/expert10000/Math3D/pull/245) | GUX-43–48 | Probe, pin, compare and replay arbitrary plane sections offline | Open on #244 |
| [#246](https://github.com/expert10000/Math3D/pull/246) | MK-N139–142 | Estimate volume from parallel sections of spheres and ring tori | Open on #245 |
| [#247](https://github.com/expert10000/Math3D/pull/247) | MK-I122–125 | Inspect volume estimates and select individual cutting planes | Open on #246 |
| [#248](https://github.com/expert10000/Math3D/pull/248) | GC-103–108 | Plot area, perimeter and accumulated volume across a solid | Open on #247 |
| [#249](https://github.com/expert10000/Math3D/pull/249) | GUX-49–54 | Navigate, save and verify section volume profiles offline | Open on #248 |
| [#250](https://github.com/expert10000/Math3D/pull/250) | MK-N143–146 | Refine midpoint slabs at area and topology changes | Open on #249 |
| [#251](https://github.com/expert10000/Math3D/pull/251) | MK-I126–129 | Inspect adaptive samples and unresolved transitions | Open on #250 |
| [#252](https://github.com/expert10000/Math3D/pull/252) | GC-109–114 | Plot nonuniform sections and compare the original seed grid | Open on #251 |
| [#253](https://github.com/expert10000/Math3D/pull/253) | GUX-55–60 | Navigate transitions and replay adaptive profiles offline | Open on #252 |
| [#254](https://github.com/expert10000/Math3D/pull/254) | MK-N147–150 | Validate oriented indexed shells and compare volume methods | Open on #253 |
| [#255](https://github.com/expert10000/Math3D/pull/255) | MK-I130–133 | Inspect closed shell diagnostics and selected slabs | Open on #254 |
| [#256](https://github.com/expert10000/Math3D/pull/256) | GC-115–120 | Plot indexed mesh profiles, Graph snapshots and CSV | Open on #255 |
| [#257](https://github.com/expert10000/Math3D/pull/257) | GUX-61–66 | Verify binary mesh archives and replay measurements offline | Open on #256 |
| [#258](https://github.com/expert10000/Math3D/pull/258) | MK-N151–154 | Bind reference requests and compare independently computed mesh quantities | Open on #257 |
| [#259](https://github.com/expert10000/Math3D/pull/259) | MK-I134–137 | Import and inspect receipts; cancellable native convergence | Open on #258 |
| [#260](https://github.com/expert10000/Math3D/pull/260) | GC-121–126 | Plot native, provider and residual profiles, retain missing samples | Open on #259 |
| [#261](https://github.com/expert10000/Math3D/pull/261) | GUX-67–72 | Recompute portable comparison archives and restore selection offline | Open on #260 |
| [#262](https://github.com/expert10000/Math3D/pull/262) | MK-N155–158 | Bounded nonadjacent geometric diagnostics and unified command | Open on #261 |
| [#263](https://github.com/expert10000/Math3D/pull/263) | MK-I138–141 | Worker, component inspector and local pair projection | Open on #262 |
| [#264](https://github.com/expert10000/Math3D/pull/264) | GC-127–132 | Filtered pair distributions, Graph snapshots and CSV | Open on #263 |
| [#265](https://github.com/expert10000/Math3D/pull/265) | GUX-73–78 | Exact-byte geometric archive, replay and combined gates | Open on #264 |

## Related plans

The ledger and test gates above are the working plan. The detailed specifications remain available for tracing earlier decisions and fixture definitions.

- [Graph and Curves handoff, original GC requirements, provider contracts, singularity fixtures and Atlas audit](https://github.com/expert10000/Math3D/blob/0fcb5627e87b9a98e6a9f141f66bb79390d36cbf/docs/Math3D_Graph_Curves_Kernel_Roadmap_GC85-GC90_GUX31-GUX36.md)
- [Scientific platform 2.0–2.3](scientific-platform-roadmap-2.0-2.3.md) · [Application and kernel architecture](math3d-application-kernel-combined-roadmap.md) · [Scientific notebook](scientific-notebook-roadmap.md)
- [Graph desktop and mobile](math3d-graph2d-desktop-mobile-roadmap.md) · [Graph commands and constructions](math3d-graph-geo-g-roadmap.md) · [Field Explorer](scientific-field-explorer-roadmap.md)
- [Curves](curves-professional-implementation-roadmap.md) · [Parametric singularities](graph2d-parametric-singularity-analysis-roadmap.md) · [Geometry](geometry-professional-implementation-roadmap.md)
