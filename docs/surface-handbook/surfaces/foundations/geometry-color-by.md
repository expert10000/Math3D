# Color fields in Geometry

In Geometry, select a surface and open **Analysis → Geometry Report → Evidence Layers**. The **Color by** menu shares the viewport, probe, legend, and Project study persistence. Custom fields update after typing; invalid formulas show an error and withhold the previous overlay. Grey means undefined, never zero.

| Color by | Meaning and example |
| --- | --- |
| k1 / k2 | Maximum and minimum signed normal curvatures, ordered k1 ≥ k2. Geometry uses II = −⟨rᵢⱼ,n⟩, so an outward sphere has k1 = k2 = +1/R. Reversing the normal changes (k1,k2) to (−k2,−k1). On a cylinder with elliptical section semiaxes a,b, the nonzero curvature is ab/(a²sin²u+b²cos²u)^(3/2); the axial curvature is zero. Sharp rims and singular chart samples have no qualified smooth curvature. |
| Normal direction | World normal components map to RGB = (n+1)/2. Alternatively show the angle in degrees to a chosen nonzero direction. A twisting helicoid makes its changing orientation visible. Source orientation or triangle winding determines the normal. |
| Height along axis | Dot product of world position with the normalized chosen direction. Equal-height lines include the actual zero level when it crosses the surface. A saddle's zero contours separate positive and negative heights. |
| Geodesic distance | Click once for the source and distance bands, then again for the path. A third click starts a new pair. Native spheres use great circles, finite affine planes use straight paths, and circular cylinder sidewalls use the unwrapped metric. Other surfaces use **sampled triangle-interior bands** and, with Automatic path solving, local smooth-source refinement where eligible or a continuous CGAL path through display-triangle interiors. This remains an approximation of a curved source. Unreachable components are undefined. The path readout compares surface distance with the straight chord; on a radius-R sphere, a quarter-circle has length πR/2 and chord R√2. Antipodal shortest paths are not unique. |
| Parameter distortion | u/v directional stretch per normalized parameter, singular-value anisotropy, or deviation of the grid angle from 90°. Both source domains are normalized to [0,1] for comparison. Longitude stretch on a sphere shrinks toward its poles; the singular pole chart is undefined. Imported triangle meshes have no source u,v grid. |
| Thickness | Distance along the inward display normal to the first identifiable opposing wall. Requires a finite closed consistently wound boundary, no detected triangle crossings, and locally verified material/empty-space orientation at both walls. An inner boundary of a hollow shell must point into the cavity. Missing, reversed, ambiguous, open, or unverified walls are undefined. This is a directional wall distance, not the minimum distance between walls. |
| Signed reference deviation | Select a different reference. Native sphere distances use the exact sphere, positive outside and negative inside. Finite oriented planes give a normal-side sign only within their rectangular footprint; they have no global inside/outside. Other references require a closed consistently oriented triangle boundary and qualified material occupancy. The magenta marker identifies the largest absolute **sampled** error, not a certified continuous maximum. Reference edits invalidate the old field. |
| Custom scalar field | Enter f(x,y,z) in world coordinates, or f(u,v) on supported source charts. Symmetric range shows negative values in blue, positive in red and zero pale. Contours are equal-value lines; the zero contour is white. Undefined/nonfinite evaluations are grey and do not become contour crossings. |

## Reference deviation tolerance

Choose **Signed reference deviation**, select a reference, and enter a nonnegative **Deviation tolerance** in scene units. The table shows the area and share of the displayed surface within ±tolerance, below −tolerance, above +tolerance, or unqualified. The tolerance limits themselves count as within tolerance. The estimate uses linear interpolation across each display triangle. Triangles with an undefined corner contribute their full area to the unqualified share.

Changing the tolerance reuses the current deviation field. Editing the source or reference hides the estimate until an updated field is ready. The tolerance is saved with the Geometry Project study.

## Sphere and torus examples

For a unit sphere, choose **Custom scalar field**, world x,y,z, and `z-0.5`. Negative values lie below z = 0.5, positive values above it. The white zero contour is the sphere/plane intersection:

    (x,y,z) = (√3/2 cos t, √3/2 sin t, 0.5).

Contour vertices are root-refined on the actual source surface. They are not points linearly interpolated through the interior of the display sphere. The intervening polyline segments approximate the circle. The panel's **Surface handbook examples** applies this formula or torus `x*y`; on a torus, xy separates the positive and negative quadrants with zero curves in the coordinate planes.

Contours use a sampled source grid, so sufficiently small features or roots with no sampled sign change can be missed. World-coordinate scalars refine within the actual mesh triangles; vertex-only fields retain linear interpolation. Native cylinder distance is defined only on the sidewall, not its caps. Curvature keeps its own boundary and sharp-edge masks; a custom field or height may be valid at the same boundary vertex where smooth curvature is undefined.

## Reliability and saved studies

Settings, color values, contours, clicked points, path, reference identity and revision are stored with the Geometry Project study. Source revisions, display fingerprints, formula/options and reference revisions qualify the viewport. Superseded workers are terminated, and late results from changed sources or references are rejected. Invalid saved data is discarded. Computation runs in a worker, with bounded display, contour and boundary-intersection workloads; exceeding a qualification budget shows availability guidance rather than an invented sign or thickness.

The [surface catalogue](../catalogue/index.md) uses the mathematical convention S = −dn and its stated chart normal. Geometry's II = −⟨rᵢⱼ,n⟩ convention has the opposite curvature sign for the same normal. Compare conventions before comparing signed principal or mean curvatures; Gaussian curvature is unchanged.

## Adaptive contour detail

Source-chart contours now refine near level curves, changing surface geometry and nonlinear scalar regions. **Contour detail → Balanced / High detail** trades sampling work for finer curves. The chosen detail and sampling diagnostics round-trip in Geometry Projects. Older cached color fields refresh because their sampling implementation or settings no longer match the current field key.

A source zero curve is searched even when every coarse display vertex has the same sign. For example, a plane colored by `(x-0.123)^2+(y-0.234)^2-0.0036` has a small circular zero contour between its corner vertices. The white source contour is available while the coarse fill still uses corner values; refine the display tessellation to show the interior negative colors.

High detail allows deeper local refinement and up to 360,000 scalar evaluations; Balanced allows 120,000. Both modes cap output at 25,000 segments. A workload limit is shown as **incomplete**, and unresolved detail has an explicit warning. These are bounded sampled approximations, not proofs that all roots or tangencies have been found. Root refinement rejects nonfinite samples and sign jumps that do not approach the requested scalar level. Field rescaling does not intentionally change the zero contour.

Vertex-only fields retain triangle interpolation. Sampled distance contours also use interior graph samples. World-coordinate scalar fields refine within the actual triangles, as described below. Trimmed charts are not filled by sampling their untrimmed parameter rectangle. General continuous paths use the represented triangle surface; exact smooth trimmed-source geodesics remain outside this solver.

Signed color ranges normalize before interpolation, so rescaling a finite field does not intentionally wash out its signs or overflow the palette. White contour strokes denote level exactly zero, rather than all levels smaller than a fixed scene-independent threshold.

## Adaptive contours on triangle surfaces

World-coordinate custom fields, height and reference deviation now reevaluate their scalar within the actual mesh triangles. Balanced/High detail works on these mesh-only surfaces as well as native charts. A curved zero set between positive corner samples can therefore appear without adding display vertices. The fill still uses display-vertex colors; refine display tessellation to show its interior signs.

This adapts scalar sampling, not the underlying shape: each point stays on an existing triangle. Holes, disconnected pieces and trimmed-away faces remain absent; no untrimmed chart rectangle is filled. Nonfinite evaluations and unresolved detail retain the same masks and bounded-work diagnostics. Normal-angle contours still interpolate the vertex field. Sampled distance contours interpolate a subdivision of the display triangles.

## Continuous paths on general and trimmed triangle surfaces

With **Path solver → Automatic**, spheres, planes and cylinder sidewalls use their analytic solvers when the display matches the complete native tessellation. If the mesh is trimmed or otherwise differs from that tessellation, Automatic uses its display triangles. Other eligible smooth charts can try local numerical refinement. Triangle surfaces request the continuous CGAL shortest path after the second click. **Continuous display triangles** explicitly selects that solver, including on native smooth objects. Endpoints remain at the picked surface positions rather than snapping to vertices. Paths cross face interiors and respect existing boundaries, holes and trimmed-away faces. A curved source is still approximated by its display triangles; this is not an exact smooth-surface geodesic. Trim descriptions alone do not define a traversable surface: the trim must already be represented by removed triangles.

The path status identifies the continuous result separately from the distance bands, which use sampled routes through triangle interiors. **Display edge graph preview** explicitly selects the cheaper approximation. Missing CGAL support, invalid/nonmanifold triangles, stale picks or a workload limit show guidance and retain a labeled preview; disconnected results clear the path. Consistently oriented manifold surfaces with boundaries and up to 25,000 display triangles are supported. Computation and result verification run away from the interface. New picks/settings invalidate old results and replace waiting work; an already-running native call can finish in the background. Saved studies retain the solver choice and qualified path with the source revision.

### Compare destinations from one source

In **Continuous display triangles**, select **Keep source**. The first pick sets the source. Each subsequent pick updates the destination while the distance bands and contours stay visible. Use **Clear distance points** to choose a new source. On a plate with a hole, compare a destination across the hole with one on the same side. The first path follows the boundary and the second can be straight.

Select **Pin as A** when a continuous path is ready. Pick a different destination to see B alongside A. The table shows the surface length, straight chord, and detour (the difference) in scene units. B's sampled preview is labeled while its continuous result is pending or unavailable. **Remove A** returns to a single route. Changing the source, mesh, or distance settings clears the pin. Route A lasts for the current session.

Once the source is ready, destination picks reuse the route search and contours. A mesh change, source change, or distance setting change requires a fresh source computation. The continuous CGAL result is still computed per destination. The preview reports the sampled graph route while that result is pending. The active endpoints and Keep source setting can be saved in a Project. Reopening a Project rebuilds the worker's source data on demand.

On the 32 × 16 sphere fixture, the median sampled preview query over ten destinations was 0.14 ms with a prepared source versus 42.4 ms for a fresh graph solve. Both returned the same path and length for each destination. These local timings cover the route calculation and target lookup. They exclude Electron transport, viewport rendering and CGAL refinement. Set `MATH3D_MEASURE_KEEP_SOURCE=1` when running `surfaceDistanceBands.test.ts` to repeat the comparison.

## Distance-band resolution

Automatic distance bands start at the actual picked point on the display surface and follow a graph of valid segments through triangle interiors. Shared edge samples and face centers reduce the directional bias of edge-only routing. **Distance detail → High detail** adds quarter-edge samples to the Balanced midpoint samples. It also tests crossings between samples on shared edges. Each selected crossing follows two adjacent triangles, with a bend on their common edge. The graph reuses space that uniform sampling spent on duplicate links. Contours interpolate the computed distances at shared edge samples, face interiors and the source. This can show rings inside a coarse face before any display vertex is reached. Surface colors and probes use display vertices. Picking the destination leaves the distance field and contours unchanged. **Display edge graph preview** keeps the original cheaper vertex-snapped mode.

The sampled route graph retains boundaries, removed faces and disconnected components. It supports the same finite, consistently oriented manifold surfaces as continuous triangle paths. High detail examines up to 160,000 pairs of samples for crossings and prioritizes longer edges when that budget is reached. Above 12,000 faces it uses Balanced sampling; surfaces above the qualification limit fall back to explicitly labeled edge routing. The source position, resolution, approximate bands and separately qualified continuous path persist in Geometry studies.

## Smooth-source path refinement

Automatic paths on eligible untrimmed source charts now minimize curve energy on the smooth source using its first and second derivatives, rather than treating a triangle path as the smooth geodesic. Periodic winding seeds and a sampled surface-path seed are compared locally, then the best candidate is refined at a higher parameter resolution. Picks are projected to the source chart; every rendered curve sample is evaluated there. The readout reports the integrated source-curve length and the estimated length change between resolutions.

This is a **local numerical candidate**, not proof of a globally shortest geodesic, and the refinement change is an estimate, not a certified error bound. Multiple windings and local minima can remain. Distance bands still describe sampled routes on the display triangles and have their own approximation label. **Distance detail** also controls the smooth path's refinement resolution.

Native tori, ellipsoids and elliptical cylinder sidewalls support inverse picked-point parameters. Smooth refinement requires exact first/second derivatives, finite regular chart samples, valid display topology, a closing seam wherever the chart declares periodicity, and a candidate wholly inside the represented chart faces. Unknown trims, unavailable inverse parameters, singular or ill-conditioned charts, non-convergence and workload limits show guidance and retain a display-surface path. A candidate crossing a removed region is rejected; it does not fill the missing region. Display faces touching a declared chart pole are withheld from smooth refinement because their inverse longitude is ambiguous; their paths use the triangle solver. Partial torus arcs have open parameter boundaries and are never wrapped across their missing arc. Smooth status, length-change estimate, path and solver choice persist with the source revision.

## Geodesic accuracy on reference surfaces

The Geometry tests compare vertex distance bands and off-axis paths against Euclidean distance on a 4 × 4 planar grid with 8 × 8 cells and great-circle distance on a unit sphere with 32 × 16 segments. The native analytic results agreed within `1e-12` scene units in both fixtures. The table shows sampled graph errors in scene units. Path deviation is the maximum distance from a returned path sample to the reference line on the plane or to the great-circle plane on the sphere.

| Fixture | Detail | Band RMS error | Maximum band error | Preview path length error | Path deviation |
| --- | --- | ---: | ---: | ---: | ---: |
| Plane | Edge graph | 0.2720 | 0.7109 | 0.3603 | 0.5015 |
| Plane | Balanced | 0.0823 | 0.2325 | 0.0531 | 0.2508 |
| Plane | Uniform High | 0.0332 | 0.0964 | 0.0152 | 0.0571 |
| Sphere | Edge graph | 0.1532 | 0.4147 | 0.1646 | 0.3953 |
| Sphere | Balanced | 0.0385 | 0.1026 | 0.0621 | 0.1385 |
| Sphere | Uniform High | 0.0140 | 0.0358 | 0.0304 | 0.0824 |

The native CGAL verification uses a separate 64 × 32 sphere mesh. Its off-axis path measured 2.0612249 against the smooth great-circle length of 2.0635881, a 0.11% length error. Its maximum deviation from the great-circle plane was 0.00636. On the flat grid, CGAL agreed with the straight path to numerical precision and kept face-interior endpoints. In the planar trim fixture, the direct chord is 1.5 and intersects the hole. CGAL returned the analytic detour length of 1.618034, and every segment stayed outside the open hole. Balanced graph routing on that coarse mesh returned 1.849586 because the optimal route crosses between sampled edge points.

These measurements describe the stated meshes and picks. Display tessellation limits the CGAL approximation to a smooth surface, and graph sampling adds routing error to the bands and preview. High detail refines the sampled routes on the same triangles. Trim boundaries must be represented by the mesh before the triangle solvers can respect them.


## Adaptive crossings at the same graph budget

The same off-axis fixtures compare the previous uniform High detail graph with adaptive High detail. Each pair uses identical sampled nodes and the same number of directed graph links. Adaptive routing removes redundant links along shared edges, then spends those links on useful crossings found by unfolding adjacent triangles. Only actual shared edges qualify. The contours still interpolate the resulting distances on the represented triangles.

| Fixture | Nodes / directed links | Extra crossing checks | Band RMS, uniform → adaptive | Max band error, uniform → adaptive | Preview length error, uniform → adaptive | Median solve time, uniform → adaptive |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Plane | 835 / 20,007 | 11,264 | 0.03317 → 0.02248 | 0.09640 → 0.06816 | 0.01517 → 0.01452 | 10.8 → 21.9 ms |
| Sphere | 5,764 / 149,994 | 92,160 | 0.01401 → 0.00465 | 0.03580 → 0.01360 | 0.03040 → 0.00705 | 49.1 → 132.7 ms |

Errors are in scene units. Timings are local Windows medians of 12 alternating runs after four warmup runs, including mesh preparation and graph search, with contours disabled. Use `MATH3D_MEASURE_GEODESICS=1` when running the plane and sphere tests in `surfaceColorFields.test.ts` to reproduce the timing report. The fixed budget applies to graph storage and links. The adaptive search has a separate bounded cost and takes more time on both fixtures. The trim test checks complete path and contour segments against the open square hole.
