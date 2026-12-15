# Graph Report analysis workspace and inspection

Open **Graphs → Graph Report** in the primary plot toolbar.

Report uses a Geometry-style split workspace: the live plot stays beside grouped evidence,
with a compact source header, status badges, family filters and expandable provenance.
Locate highlights and frames evidence without closing Report. Expand report temporarily
uses the whole workspace. On narrow screens the plot sits above Report; Save and export
has a compact disclosure. Tabs support arrow keys, Home and End; Escape closes Report.

Existing current critical-point, interval, differential, derivative, integral, regression
and checked probe evidence is included automatically as selectable publication cards.
Readable candidate/interval tables replace raw field dumps. Original kernel parameters,
warnings and incomplete states are retained. Up to 32 existing evidence cards are retained
for the current source; computed results have their separate 48-result cap.

**Compute compatible analyses** runs suitable operations for the selected source or scene.
Explicit functions gain first/second derivatives at a chosen coordinate and bounded
monotonicity/concavity partitions. Parametric/polar differentials expose speed/slope,
curvature, tangent, normal and singular/unresolved states. Parametric traversal length
integrates the authored speed `sqrt(x'(t)^2 + y'(t)^2)` using bounded adaptive Simpson
quadrature, independently of the viewport and plotted samples. Bounds are parameter `t`;
tolerance is absolute length tolerance. Repeated traversal counts toward the total, and
finite zero-speed points are valid. Both coordinate first derivatives must be supported
by the symbolic rules. Missing derivatives are explicitly unsupported; undefined samples,
excluded endpoints or exhausted budgets withhold the full length and error estimate.
The budget counts speed samples (at most four expression evaluations each), up to 12,000.
Refinement errors are estimated, not certified. Improper endpoint limits are not inferred.
Saved polygonal results retain their original method; new results have versioned quadrature
provenance and matching Report/publication values. The display sampler remains approximate.

Fitting supports the existing polynomial, smoothing-spline, exponential and logistic
kernels with original checksum-checked tables. Model parameters, normalized polynomial
basis, fit quality and bounded residual rows retain the existing statistical assumptions.
No fitting uses sampled display geometry or silently drops rows to fit a smaller budget.

Dynamics jobs use existing RK4 integration and phase-equilibrium kernels. Results retain
integration stops and sampled horizontal-level crossings. Crossing coordinates use linear
interpolation inside sampled brackets; up to 128 events are retained. Tangencies and narrow
events can be missed. Bracket width is not a certified event-time error. Equilibrium scans
retain the current bounded x/y region and local linearization qualifications; a linear
center does not establish nonlinear stability or periodicity.

For **Time-dependent ODE** sources, **ODE events and equilibria** joins the two integration
directions into one physical IVP before finding crossings. A seed on the level is retained
once; events are ordered by increasing time and can be filtered with **Scalar ODE crossing
direction → Both directions / Rising only / Falling only**. Bounds are time t, while the
horizontal event level is the state x(t). Isolated one-sided initial/end hits are included
with an explicit quality label; sampled tangencies are omitted from directional crossings.
Constant-level intervals are non-isolated and make the event search incomplete.

The scalar result displays requested, achieved and covered time intervals, with backward
and forward termination reasons. Uncovered requested time or a truncated event table makes
the search incomplete, even when integration stopped normally at a state guard. A requested
subwindow fully reached before that guard can still be complete. Saved Project reports,
CSV and publication HTML retain the same coverage, direction, trajectory and source identity.
The RK4 sampler and its tolerance are unchanged; there is no event-time refinement or
certified absence of crossings between samples. These changes apply to scalar time ODEs;
linked trajectories and phase portraits keep their existing report behavior.

Measurement sweeps compare signed integrals, arc lengths or bounded zero-candidate counts
across saved parameter controls. Each sample has an explicit interval, status and available
error estimate. Incomplete samples are excluded from the plotted study curve. Compare also
collects per-function measurements with their own requested domains and statuses.

The report runs selected-graph or whole-scene analysis directly. Choose bounds,
operations and a numerical budget, then **Compute report**. Each source/operation is a
separate job, with queued/running/complete/incomplete/unsupported/failed/cancelled states.
Only one worker runs at a time; cancelling terminates it and cancels pending jobs. Closing
the report or changing source also cancels. Limits are 48 jobs/run, 12,000 evaluations/job
and a 10-second worker deadline. These are bounded observations, not certified mathematics.

Explicit functions support roots/extrema/inflections, signed integrals, arc length,
pair intersections, difference curves and fixed-x parameter sweeps. Polar sources support
swept area and arc length; their interval bounds are angles. Other source/operation pairs
show an unsupported result instead of fabricating outputs. Domain clipping, open endpoints,
undefined samples, incomplete scans and estimated errors retain the kernel contracts.
The intersection kernel chooses its existing residual tolerance; the Report tolerance
control applies to critical-point/integration kernels. Comparison budgets are shared
between intersection scanning and adaptive difference sampling.

**Locate** on a root, extremum, intersection, integral interval or checked saved probe
frames the current evidence and adds a plot highlight with source revision and method.
Historical results cannot be located. Difference comparisons have their own bounded curve,
intersection candidates and optional authored difference curve in the scene. Parameter
sweeps require a saved control, stay inside its range, recompute dependent parameters and
retain undefined samples as gaps. Their horizontal coordinate is the parameter, not x.
Declared units are labels; no dimensional conversion or compatibility is inferred.

**Save to Project** stores a named report, compute settings/recipe, checked result cards,
source identity, declared units, publication settings and a raster figure inside the actual
Project payload. With no open Project this creates a Graph-only Project. An existing Project
retains its other documents. Open the Project from Projects after restart, then choose
**Graph Report → Saved**. Reports survive Project JSON export/import and ordinary Project
updates. Limits: four reports/Project, 512 KiB combined, 384 KiB/report and a 96 KiB captured
JPEG figure. A changed source marks saved evidence historical. Its original figure and
values remain exportable; live result values and plot actions are withheld until recomputed.

**Publication** assembles a figure, selected result cards, annotations, provenance, units
and warnings. Portrait/landscape A4 HTML is generated once for the sandboxed preview,
download and print action. In the desktop host, **Export PDF** renders that layout in an
isolated, script-disabled window and saves through a native file dialog. **Preview PDF pages**
shows the actual PDF, with A4 page sizes, page numbers, tagged content, repeated table headers
and unbroken table rows. Browser hosts retain **Print publication → Save as PDF**. Saved figures contain no executable
SVG; all annotation/table text is escaped. JSON retains structured evidence and CSV exports
current computed rows. **Graph image/data export** retains the existing bounded Graph export
workflow. Transient hover is excluded from publication.

## Recipes and numerical studies

**Save to Project** includes a bounded source-document snapshot and recipe revision. In
**Saved**, **Rerun recipe** uses the saved object IDs, operations, domains, tolerances and
settings against the current revision of the same Graph document. It saves a new report
revision with its parent ID, source changes, status changes and numerical differences.
Missing source objects, unavailable data sidecars, cancellation or failed jobs do not create
a replacement revision. Original evidence is retained. Historical source snapshots describe
the original inputs; they do not silently restore or overwrite the live graph. The existing
four-report / 512 KiB Project allowance applies to revisions too.

Selecting a plotted curve reveals its current report card. A nearby result marker also
selects its table row; this is a geometric proximity match, not a mathematical identification.
Clicking a result row (or its keyboard-accessible Locate button) frames its point or domain
and shows a source-checked plot overlay. Repeated clicks on the same plot point reveal the
card again. Historical values cannot control current plot geometry.

Under **Analysis → Configure and compute analyses**, choose **Convergence and uncertainty**
or **Two-parameter measurement map**. Both reuse the existing explicit-function integral,
arc-length or bounded zero-candidate kernels. The chosen evaluation allowance is shared
across all refinements or cells; the existing 10-second worker deadline and cancellation
remain in effect. These operations are explicitly unsupported for other Graph source kinds.

Convergence uses 3–6 increasing geometric budgets. A value is called stabilized only after
two successive complete refinements meet the relative-scaled tolerance, with available
kernel error estimates also within that threshold. Missing estimates remain unavailable.
Stable candidate counts do not prove all roots were found; differences are not certified
uncertainty bounds. Unresolved levels keep their kernel status and diagnostics.

Maps require two distinct saved control parameters and ranges within their controls. Choose
2–12 samples per axis, with at least 32 kernel work units per cell. Dependent variables are
recomputed by the parameter engine. Each cell retains its overrides, value, estimated error,
status and diagnostics. Incomplete/undefined cells are masked from the color scale; no
interpolation fills gaps. Select a cell for detail; arrow keys and Home/End move focus and
Enter selects. The authored plot parameters stay unchanged. Publication includes the map,
numerical table and grouped cell diagnostics. Display rounding does not alter saved values.

On screens up to 767px, the Graph header collapses to a Navigation button. Expanding it
exposes the existing module and application controls. Other workspaces retain their
navigation behavior. Graph headings, legend and result cards share sans-serif typography
and spacing. Mobile inspection and report controls have 44px targets.

Click/tap freezes inspection until dismissal or a source/viewport change. Entering the
inspection card also freezes the candidate position so reaching Pin does not move it.
Pin precedes the other branch action. Escape dismisses and restores viewer focus.

Trajectory and time ODE pins store their integration coordinate as parameter=x. They
declare `graph2d.integrated-probes.v1`. Current source hash, bounded sampled integration
and coordinate checks are required for markers/comparison/publication. They remain
approximate interpolated observations. Missing integration evidence is unverified;
source changes are stale. The original seed and linked field are covered by source hash.
With an integrated object selected, comma/period step samples and P pins. Existing
source-evaluated explicit/parametric/polar and checked row/orbit semantics remain.

Probe comparisons can choose A and B independently; parameter deltas require the same
object and orbit. Distance is a coordinate-space quantity, with mixed or unspecified
units called out. Labels do not perform dimensional validation or conversions.

## Parametric traversal-length validation

**Graph Report → Analysis → Operations → Parametric traversal length** integrates
the magnitude `sqrt(x′² + y′²)`, counting all retracing without cancellation.
Algorithm **v2** requires agreement with a nonuniform split Simpson check before
accepting a candidate cell, using split fraction `(3 − √5)/2`. Disagreement forces
refinement. All validation samples share the existing 12,000 speed-sample limit;
up to four expression evaluations are needed per sample. Finite zero speed is
valid, including stationary curves. Results do not depend on plotted polylines or
the viewport.

This guards the uniform-lattice blind spot: `x=sin(1024*t), y=0` over `[0, 2π]`
previously reported `6433.981754551896` with zero estimated error; its exact
traversal length is `4096`. The new computation must resolve the requested
accuracy or return incomplete with full length/error withheld. Nonuniform check
and disagreement counts, algorithm version, source identity and numerical
diagnostics are retained in Project reports and exports. The error estimate
includes refinement and rule disagreement, and remains non-certified.

Stored v1 traversal-length results are labelled **recorded — rerun required**.
Original values/provenance remain recorded; **Saved → Rerun recipe** creates a
separate v2 revision, including incomplete status if the budget cannot resolve
the interval. HTML/PDF layout and CSV carry the warning; saved JSON keeps the
original versioned record. Source currency remains a separate check.

## Parametric signed loop area

Select an authored parametric curve, open **Graph Report → Analysis**, and under
**Operations** select **Parametric signed loop area**. Set **From x / θ** and
**To x / θ** to the desired **t** interval, inside the authored domain with included
endpoints. Set the area tolerance and separate **Endpoint closure tolerance**,
then **Compute report**. This operation is opt-in: automatic compatible analyses
remain useful for open parametric curves without assuming a loop interval.

The source calculation is ½∫(x y′ − y x′) dt, using supported symbolic coordinate
derivatives and bounded adaptive Simpson quadrature, never plot samples or the
viewport. A 3-by-2 ellipse has area 6π; reverse its traversal for −6π, traverse it
twice for 12π. Opposite lobes can cancel. This is signed area with multiplicity,
not geometric union area. Stationary finite points remain valid.

The result records endpoint positions, Euclidean closure residual, absolute
closure tolerance, quadrature estimate, evaluation budget and source identity.
Numerical endpoint closure is conditional, not exact certification. No closing
chord is inserted. Bounds are never silently clipped; excluded endpoints, open
loops, undefined samples and exhausted budgets withhold the full area. The
quadrature error estimate excludes endpoint mismatch, floating-point roundoff
and undetected discontinuities. The algorithm evaluates at most 12,000 parameter
samples, with up to four expression evaluations each and a fixed 256-cell prepass.
Like other sampled quadrature, it cannot certify arbitrary oscillatory sources.
Declared x/y units are retained; coordinate-space area uses their product without
inferring a physical-unit conversion.

The same values, diagnostics and closure settings are retained in Project report
snapshots, rerunnable recipes, JSON/CSV and publication HTML/PDF. Locate frames the
source interval; it does not draw an inferred union region or a closing chord.
Source edits make retained evidence historical under the existing report guards.

Signed-area algorithm **v2** also checks each candidate accepted Simpson cell
against an independently split nonuniform Simpson rule (split fraction
`(3 − √5)/2`). Disagreement triggers refinement; validation points share the
12,000-parameter-sample budget. Returned error is the sum of the larger local
refinement/agreement estimates. This catches the uniform-grid blind spot where
`3*cos(1024*t), 2*sin(1024*t)` on `[0, 2π]` previously appeared complete near zero
instead of `6144π`. Unresolved validation returns incomplete with area and full
error withheld. The report, Project evidence and exports retain validation rule,
check/disagreement counts and algorithm version. Finite agreement still cannot
certify arbitrary oscillations or discontinuities.

Stored v1 area is labelled **recorded — rerun required** in Report and publication;
its original numbers and provenance remain unchanged. Source currency remains a
separate check. Use **Saved → Rerun recipe** to save a new v2 revision. Historical
algorithm warnings also appear in HTML/PDF layout and CSV; JSON retains the
original versioned record rather than retroactively rewriting its computation.

## Verification

- Focused report, probe, hover, publication and capability inventory unit tests.
- Electron scene jobs, result location, cancellation, unsupported sources, comparisons,
  sweeps and publication preview screenshots.
- Cold Electron restart and explicit Project reopening retain reports and figure snapshots;
  source edits mark them historical.
- Project hashing, serialization, mutation retention, bounded validation and numerical
  reference values, including dependent-parameter sweeps and discontinuity gaps.
- Mobile header and minimum plot height assertions plus screenshots.
- Direct integrated Pin, stable readout and keyboard step/Pin.
- Existing checked row, phase orbit, parametric/polar keyboard/touch and crossing tests.
- Dense fixture records hover/pan rAF cadence and event-to-two-rAF timing in an artifact.
- Renderer and E2E typechecks, production main and renderer build.

Timing results are machine-specific; automated touch does not establish physical device
or screen reader signoff. Report viewer captures are bounded at 20,000 elements / 2 MiB.
Oversized captures are omitted without affecting existing source or analysis.
