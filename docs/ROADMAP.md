# Math3D roadmap

**23 December 2026 · Graph, Curves, native mathematics and Kernel Lab**

[Start here](#what-to-try) · [Next batch](#next-batch) · [Acceptance tests](#acceptance-tests) · [Future batches](#future-batches) · [Kernel foundations](#kernel-foundations) · [PR ledger](#pr-ledger) · [Related plans](#related-plans)

A plane through a torus can cut two separate disks, a ring with a hole, or a single circle of contact. The current work lets you follow those changes across a spatial view, Graph and a saved project. The integrated baseline extends those cuts into uniform and adaptive volume profiles, then compares midpoint and signed tetrahedral volume on indexed meshes and runs bounded nonadjacent geometric diagnostics.

**Integrated baseline** · [B01–B10, ending at #276](https://github.com/expert10000/Math3D/pull/276) delivered through MK-N170, MK-I153, GC-150 and GUX-96. All 54 original source heads were preserved. [B08](https://github.com/expert10000/Math3D/pull/274) added adjacency, BVH traversal, containment probes and diagnostic replay.

## Next batch

**Local preparation · B17 → B18 → B19**. The next studies share the two-pin harmonic field from B15. Trace a level set, measure the surface area below a threshold and choose levels that divide the pinned component into equal areas. Prepare all three locally while B11–B16 move through GitHub one PR at a time. Check GitHub for live status.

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
