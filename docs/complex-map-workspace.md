# Complex map workspace

Open **Complex Analysis → Complex map**. Its dedicated left panel is available in
both gallery and work layouts. It edits the existing complex-map specification:
direct `f(z)` or Re/Im components, rectangular domain, sweep/height representation,
value scale, sampling, clipping, and the `w^k = p(z)` sheet model.

Direct functions and algebraic coefficients accept scientific notation such as
`1e-3` and `2E+4`. Scientific literals also work in supported rational expressions.
Use explicit multiplication, as in `2*e-3`, for Euler's constant.

The linked Z/W planes use the last successfully built specification. Hover a plane
or the 3D surface to inspect a point; click to pin it. Coordinate inputs provide a
keyboard-accessible way to inspect and pin a domain point. Unpin resumes hover
inspection. W-plane hover previews a nearest sampled preimage; clicking refines
the target with a bounded multistart, damped real-Jacobian Newton search. **Find
preimages of w** also accepts a target by keyboard and lists converged alternatives
with sheet and residual. The search uses observed output variation to set its
tolerance. Close to floating-point resolution it checks uncertainty in the
source position and merges candidates whose estimated position ranges overlap.
Search can use all visible sheets or just the active sheet. It is numerical and
not guaranteed exhaustive. When no candidate converges,
the nearest approximation is explicitly labelled and requires a separate action
to inspect. The automatically fitted W window can exclude extreme values; an
off-screen selected point is labelled.

The inspector distinguishes the mathematical value `w` from the scaled/clipped
value used for the 3D embedding. Surface picking reads interpolated domain UVs and
the indexed triangle's sheet block, including combined Re/Im surfaces. Both planes
and the 3D marker update from that same point. Plane grids show the active sheet;
the readout identifies the sheet actually picked on the surface.

Pinned source coordinates survive changes to value scale, clipping, sweep axis,
representation, sampling, and coloring. A rebuild reevaluates their display
positions and preserves inverse evidence. Function, domain, and branch changes
clear pins with an explanation; hiding the pinned sheet also clears it. Picking
is disabled while controls differ from the last successful build. With Live update
off, **Build surface** applies pending controls. Invalid expressions, degenerate
domains, or builds without finite faces keep the previous surface and show an error.

Phase coloring uses mathematical `arg(w)`, independently of display scale and
clipping. Zero is neutral gray because its argument is undefined. Optional
logarithmic magnitude bands have bright rings at `|w| = 2^k`. The same cyclic hue
legend is shown beside the controls and in the viewport. **Solid** disables phase
colors without rebuilding geometry or discarding a pin.

Zero, pole, branch-point, and cut overlays can each be toggled. Supported rational
zeros and poles use numerical polynomial root estimates and cancellation of
removable factors. Other zeros use a bounded numerical search; general pole
classification remains unavailable. Branch detection follows `log`, `sqrt`,
constant fractional powers, and the `w^k = p(z)` model through the controlled AST.
Branch-point classification uses supported rational arguments; other arguments
use numerical zero candidates and a local winding test. Cut preimages are
sampled in the displayed domain. Complex or unsupported branch structures may
remain unclassified; these overlays are not proofs or a complete singularity list.

Mesh faces touching detected principal cuts are conservatively omitted. Cut banks
are mapped separately, avoiding artificial bridges between sheets. Poles and
other undefined values have no invented finite image: the Z-plane marks their
source location and 3D rims show finite neighborhoods. Feature notes state their
scope and numerical evidence.

Entry fits the surface in an isometric view. Subsequent live edits preserve the
camera. **Fit surface**, **Isometric**, **Top**, and **Front** explicitly reframe
after the mesh bounds and orientation have committed.

Validation: `renderer/src/math/complexMapInspection.test.ts` checks mathematical
versus display values, all embeddings/axes, sheets, omitted samples, and framing
bounds. `complexMapImprovements.test.ts` additionally checks cyclic colors, pinned
source identity, multistart inverse alternatives, unreachable targets, cut rotation,
and seam geometry. `tests/e2e/complex-map-workspace.spec.ts` and
`complex-map-improvements.spec.ts` exercise the linked workspace and all four
presentation/inspection improvements in Electron.

## Complex map workbench extensions

The **Sampling**, **Contours**, **Series**, **Families**, and **Algebraic** buttons
share the linked planes and 3D viewport. The right panel now starts with the
mathematical inspector; generic geometry diagnostics remain under **Display mesh
details**.

- **Adaptive sampling** uses a bounded quadtree with conforming coarse/fine
  boundaries, midpoint/edge interpolation errors and phase checks. Pole exclusion
  disks and a raw magnitude cutoff avoid rendering artificial bridges through
  singularities. The optional error colors range from blue to red relative to the
  requested tolerance. Depth/budget limits are reported. This estimates sampled
  interpolation error, not a certified global error. Sheet IDs are stored per
  vertex, keeping colors and raycast inspection aligned for adaptive meshes and
  combined Re/Im heights.
- **Mathematical inspector** shows the built function, domain, singularity
  candidates, critical points and values, selected sheet, numerical derivative,
  normalized Cauchy–Riemann residual, Jacobian, local scale and rotation. Two
  finite-difference step sizes assess agreement. Near domain boundaries, cuts or
  root-label seams, derivative information is qualified or unavailable.
- **Contour deformation** supports circles, rectangles and authored polygons.
  Translation and scaling interpolate with a deformation slider. Domain, mapped
  image and 3D paths update together. Adaptive Simpson integration reports an
  estimated error and evaluation budget; coarse/refined image winding is checked.
  Known pole encounters along the deformation are located numerically. Supported
  rational maps also compare against winding-weighted residue estimates obtained
  from separate small circles, and zeros-minus-poles with multiplicity. Paths
  crossing a cut, touching a known pole or leaving the domain are not qualified.
  **Save contour** records a circle's current center and radius or a finished
  polygon's ordered vertices in the Project document. Open a saved contour
  to edit it or calculate it against the current map. **Replace saved contour**
  updates the selected record. **Reload saved contour** restores its saved
  geometry. Project replay preserves the shapes, and Contours recomputes their
  integrals and winding when opened.
  **Preimages inside saved contour** counts solutions of `f(z) = w` with
  multiplicity for standard rational maps. Use a saved circle or simple polygon
  with up to 64 vertices. The count combines counterclockwise image winding and
  enclosed pole multiplicity. A clockwise polygon keeps its original signed
  integral and vertex order. For real targets and a certified cancellation of a
  single linear denominator, the count subtracts any multiplicity at the
  excluded point in the original map. Boundary contact or unresolved winding or
  hole evidence leaves the count unavailable.
  After submitting a target for a saved circle, **Find closest boundary approach**
  samples the circle and refines one promising arc. Squares mark the corresponding
  Z and W points, and the panel reports the sampled image-to-target gap. Exact
  contact and other minima may remain unresolved.
  After a positive count, **Locate preimages** searches within the contour's
  bounding rectangle and checks disjoint disks inside the saved shape with local
  winding. Each reported disk has a radius and an estimated count with
  multiplicity. Pin an approximate location or inspect the center of a disk
  containing multiple preimages. The search reports any count it could not
  locate. Reopening or editing the inputs clears the locations
  so you can run a fresh search.
- **Taylor/Laurent explorer** accepts center, order (1–16), and coefficient-circle
  radius. Clicking the Z-plane changes the center. Coefficients use 256/512-sample
  Cauchy/Fourier estimates with an agreement indicator. Taylor estimates must
  agree with the center value and across the chosen radius and half that radius.
  The first eight negative Fourier modes must also be near zero on both circles.
  Failed checks withhold the coefficients and heat map. Taylor terms below the
  resolution of the sample grids are omitted from the approximation. The heat map
  and approximation trace omit locations where the estimated coefficient uncertainty
  is large. These estimates are numerical, and finite sampling can miss singularities.
  The Z-plane heat map shows
  relative approximation error. A violet mapped circle and 3D approximation trace
  compare the expansion with the function. Supported rational expressions give
  a convergence disk/annulus from their poles; other singularity bounds are
  explicitly incomplete. Branch cuts and numerically nonholomorphic inputs are
  rejected. Point inspection shows the approximation's absolute error.
- **Parameter families** provide a real parameter `a ∈ [-2,2]`, animation and two
  comparison snapshots. Named families include `z²-a`, `exp(a z)`,
  `(z-a)/(z+a)`, `w²=z²-a`, and `w³-w=a z`. Analytic feature trajectories show zeros,
  critical values and branch collisions. Gray curves compare captured snapshots.
  Live update must be enabled to animate geometry. Leaving the tool, leaving the
  workspace or editing the function stops animation. Snapshots and lab controls
  belong to the current workspace session.
- **Algebraic surfaces** accept equations polynomial in `w` of degree 1–6, with
  supported single-valued holomorphic coefficients in `z`. A controlled AST
  parser rejects code, division by `w`, excessive degree, and multivalued or
  nonholomorphic coefficients. Aberth root estimates carry normalized polynomial
  residuals and separation. Numerical `P=Pw=0` candidates mark branch collisions.
  Display patches omit triangles across local root-label seams; they are not a
  globally labelled atlas. All-root continuation uses minimum-cost matching and
  adaptive path subdivision. A closed collision-free path reports a numerical
  sheet permutation; unresolved paths do not claim monodromy. Lifted paths are
  visible in W and 3D. Algebraic surfaces always use adaptive patches.

General singularity detection, root completeness and numerical continuation are
not formal proofs. The existing saved Complex Analysis document model does not
yet persist these session-only lab controls or general algebraic equations.

`complexMapExtensions.test.ts` covers mesh conformity and budgets, pole disks,
sheet metadata, local holomorphic/nonholomorphic behavior, contour and series
results, controlled parameter substitution, cubic discriminants, and monodromy.
`tests/e2e/complex-map-extensions.spec.ts` exercises all six extensions in Electron.


## Reuse of mathematical diagnostics

The linked overlays and workbench share one current mathematical analysis per
workspace. Algebraic collision candidates are searched once and used by both
views. Function/model, domain, active sheet, root degree and cut-angle changes
invalidate that result. Value scale, display clipping, representation, sweep axis,
mesh resolution, isolines and visible-sheet layout do not. Removing the built
source releases the stored result; no global expression history is retained.

Contour/series calculations and algebraic continuation use the same stable
mathematical source. Their own contour, center, order and radius edits still
recompute them. Display geometry, feature embeddings, picking and pinned-point
positions use the current built specification, so reused diagnostics do not retain
an old scale or clipping setting. Numerical qualification is unchanged.

`complexMapAnalysis.test.ts` checks reuse, source invalidation, independent
known-value parity, failure retry, and cache lifetime. The desktop journey
`complex-map-analysis-reuse.spec.ts` checks display rebuilds and changed equations.
To profile cold duplicate/shared searches and repeated display edits, run:

```powershell
npm --prefix renderer run bench:complex-map-analysis
```

The benchmark uses a degree-six algebraic equation; timings depend on the host and
are diagnostic, with no timing threshold in the correctness suite. Full geometry
sampling and inverse searches remain separate work. This benchmark measures the
kernel and cache lookup; it excludes worker startup and message transport.


## Cancellable source analysis

Global zero/pole/cut searches, critical-point searches and algebraic collision
searches run in a module worker after a successfully built mathematical source
changes. The mesh stays visible and local point inspection remains available.
The controls show computing/ready/cancelled/error status, with **Cancel source
analysis** and **Retry source analysis** actions. Changing source or leaving the
workspace terminates outstanding work; a 30-second deadline also bounds stalled
workers. A worker failure is explicit, with no blocking UI-thread fallback.

Requests and data-only replies carry a source key, request generation and method
version. Replaced, cancelled or malformed results cannot publish old candidates
under the new function. Pending/cancelled/failed analysis has no global candidates;
the inspector states that they are unavailable. Compiled evaluators are rebuilt
from the validated source on the UI thread, without repeating numerical searches.

Display-only rebuilds retain the completed analysis and its generation. Only one
completed source is retained; removing the built source clears it. Numerical
qualification remains approximate, with no new exact or certified claims.

Mesh generation, plane grids and per-tool work use separate cancellable jobs, as
specified below. Local point probes still evaluate a single point on the UI thread.

`complexMapAnalysisWorkerClient.test.ts` checks transport parity, cancellation,
late/mismatched replies, timeout, failure/retry and cleanup. The desktop journey
`complex-map-analysis-worker.spec.ts` holds real-worker replies to exercise cancel,
retry, source replacement and stale-result exclusion while controls remain usable.


## Background geometry and tool calculations

Uniform/adaptive mesh construction and normals/adjacency/validation preparation, linked-plane grids and their sampled candidates,
contour integration, Fourier series coefficients, algebraic continuation, snapshot
diagnostics, inverse searches, and tool overlays/error tiles run in module workers.
Each calculation owns an interruptible worker, with request identity, complete input
key, method version, a 30-second deadline, cleanup and explicit failure reporting.
Replacing inputs, leaving the tool/workspace, or cancelling terminates outstanding
work. Already queued replies cannot replace newer results. There is no synchronous
fallback. Failed/cancelled jobs offer retry actions; the mesh uses **Build surface**.
The last successful surface remains visible while its replacement is computed.

Contours estimates image winding independently of integral quadrature and the
drawn preview. It refines two differently spaced phase grids within a fixed
sampling budget and reports an unresolved winding when they cannot support a
stable count. The contact check uses the scale of the mapped samples. Targets
indistinguishable from the sampled image at floating-point precision leave the
winding unresolved. The winding remains a numerical estimate.

Circular contours use the current center and radius for rational zero and pole
classification. Quadrature follows circular arcs and skips circles with a known
pole on or near the boundary. Rectangles and polygons are integrated along their
straight segments. Very close passes can exhaust refinement.

New mesh typed-array buffers are transferred from the worker; input requests never
contain viewer-owned buffers. Mesh/grid/overlay keys include display settings.
Mathematical tool keys use the neutral source and tool parameters, so scale, clipping
and representation edits retain contour/series/continuation results while overlays
are re-embedded separately. Series replies contain coefficients rather than closures;
only a small polynomial evaluator is reconstructed for local point inspection.
Snapshot searches run only in Families. Geometry rejects nonfinite/degenerate domains
and resolutions outside 2–1000 samples per axis before allocation.

Plane grids are unavailable during computation, cancellation or failure. W-plane
interaction waits for the current grid; Z-plane coordinate inspection stays available.
Inverse search alternatives and tool results are hidden while their mathematical
inputs are being replaced. Preimages survive display-only rebuilds; selecting an
alternative uses the current embedding, scale and clipping. Rendering, mesh installation, phase-color updates, point probes and the nearest
sample hover lookup remain on the UI thread. Session/comparison features are outside
this change and will be reassessed when they reach main.

`complexMapTasks.test.ts` checks numerical parity, cloneability, transfer ownership,
cut splitting, display re-embedding and worker lifecycle failures. The desktop journey
`complex-map-calculation-workers.spec.ts` holds real-worker replies to verify
cancel/retry, input replacement, late-result exclusion and display-only tool reuse.


## Background phase coloring

Phase/magnitude and interpolation-error colors run in a cancellable worker job.
The controls show color status with cancel/retry actions. New mesh identities,
color settings and source changes invalidate previous colors immediately; failed
or cancelled work has no stale color buffer. Leaving the workspace or selecting
Solid terminates the job. A 30-second deadline and response length checks share
the calculation-worker lifecycle. The viewer stays usable while colors compute.

Viewer-owned UV/sheet/error arrays are cloned by postMessage, never transferred
or detached. Only the newly generated color buffer is transferred back. Input keys
use the immutable mesh build identity rather than serializing vertex arrays on
render. Point/hover updates do not restart coloring. Error-only coloring skips
function evaluation and algebraic root solving. Numerical phase, zero handling,
sheet selection and linear RGB conversion are unchanged.

`complex-map-phase-colors-worker.spec.ts` exercises real-worker cancellation,
retry, obsolete replies, failure reporting and solid-color switching.


## Indexed and coalesced plane hover

The plane-grid worker builds a balanced spatial index over finite mathematical
W samples. Exact duplicate values retain the first source sample. The packed
index buffers transfer with the grid and expire with its input key; no worker is
started for pointer motion. W hover uses bounding-box pruning rather than scanning
all samples, preserving Math.hypot distances and earliest-sample ties. This remains
a sampled approximation; a click still runs the bounded numerical inverse search.
Worst-case searches can visit the whole index, while constant maps collapse to one
entry. Tests compare against an independent exhaustive scan, including invalid,
subnormal and overflowing distances. Dense-plane checks visit fewer than 128 of
40,000 samples. A local folded-map probe (500 queries, 40,000 samples) visited 37
candidates on average (maximum 76); timings are host-dependent, with no speed threshold.

Pointer previews retain the 60 ms update budget and coalesce to the latest position,
including a trailing update after a burst. Pinning, leaving/cancelling the pointer,
changed bounds/state and unmounting cancel pending previews. Static grid paths,
features, cuts and tool overlays are memoized independently of linked-point markers;
hover does not regenerate their SVG paths or restart color/analysis workers.
`complexMapHover.test.ts` checks index parity, pruning, transfer and scheduling;
`complex-map-hover-performance.spec.ts` checks final positions, pin safety, drawing
reuse and worker reuse in the desktop app. Rendering, GPU uploads, local point
analysis and the legacy inspector's separate plot/probe pipeline remain outside
this optimization.

Families snapshots capture the built map settings for the selected family and
parameter. Restore reapplies the saved domain, sampling, sheet and display
settings. Snapshot previews break at detected cuts, known poles or branch
collisions, undefined samples and changes in algebraic root labels. A snapshot
using both height components shows both in the 3D preview.

Each snapshot lists the affected Im(z) slices and the evidence for their gaps.
Cut checks and algebraic collision estimates can be approximate. A gap without
a reliable classification says the cause is uncertain. These notes describe
the sampled preview and are not a complete list of singularities.

The worker checks the midpoint of each of the 64 base spans per slice and spends
at most 256 further samples per slice, with five levels of subdivision. It uses
these samples to narrow gaps and recover finite portions of steep curves. The
preview lists sampled real-coordinate ranges. A persistent numerical jump alone
leaves the cause uncertain, and features narrower than the sampling budget can
still be missed.

In Families, use **Locate gap** beside a reported range to compare the saved
snapshots on a shared Re(z) axis at that Im(z) value. Bands show the ranges and
the underlying tracks mark the portion of each saved domain in view. Evidence
stays attached to individual ranges when they touch or overlap. The view
distinguishes a slice outside the saved domain, unavailable preview evidence,
and a sampled slice with no gap reported. Selecting a range reuses the worker
results and preserves the live map and any pinned point.

**Export comparison** saves one or two named family snapshots in a versioned JSON
file. **Open comparison** checks the whole file (up to 16 KiB) before offering to
replace the current comparison slots. **Open and recompute** rebuilds the preview
evidence from those saved settings and preserves the active map and pin. Use
**Restore snapshot** to apply a saved view and rebuild the active map. The file
stores only family identity and view settings. Recomputed preview curves and
gap ranges may change as the numerical methods evolve.

Use **Analyze slice** to enter a custom Im(z) coordinate and compare the saved
snapshots along that horizontal line. A cancellable worker reuses the saved
branch estimates and the same sampling budget as the default slices. The shared
axis shows each range with its evidence and distinguishes a sampled slice with
no reported gap from a slice outside the saved domain. The chosen coordinate is
local to the Families view.
