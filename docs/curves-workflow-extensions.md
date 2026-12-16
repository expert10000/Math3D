# Curves workflow extensions, milestones 1–5

Implemented against the project-owned Curve scene introduced in `4a17fc76`. Open **Curves → Scene**. Editable recipes are directly below the source list. Expand **Curve laboratory · contacts, distance, spline, exchange** for the numerical and authoring tools.

## 1. Persistent evaluator recipes

Trim, split, reverse, join and offset retain the operation, parameters, branch, source generations and complete input definitions. Existing Derived-panel operations also commit evaluator recipes into Scene. Their sampled preview vertices are stored separately from the mathematical source. A reopened derivative evaluates its retained recipe at arbitrary parameters; it does not interpolate its preview vertices.

**Apply parameters and regenerate** replaces a derived source in place, retaining its Curve ID and advancing its revision. **Regenerate stale recipes** follows dependencies before their dependents, independently of source-list order. Locked sources, missing inputs, cyclic dependencies, failed operations and unavailable branches reject the transaction. Old reports retain their original values. Split branches remain independently addressable.

**Freeze recipe** retains its evaluator and source snapshots without following source edits. **Resume recipe** restores explicit regeneration. **Detach recipe** removes live dependency membership while retaining an independent evaluator and its archived inputs. Recipe history retains the last 32 lifecycle events; before/after workflow evidence is independently exportable. Nested evaluator recipes are bounded to 12 levels. Use sampled exchange to simplify an intermediate source when necessary.

## 2. Adaptive intersections and closest points

**Contacts** analyzes an ordered pair, the active source's self-intersections, or a 3D closest-point problem. It uses adaptive geometric/tangent sampling, segment bounds, closest-point seeds, and bounded two-parameter refinement on the original evaluators. Results distinguish crossings, tangencies, sampled collinear overlap intervals, near-contact candidates, stationary contacts, and closest-point estimates. Adjacent self-spans and an ordinary closed seam are excluded from self-intersection candidates.

Each retained row includes both original parameters, both 3D positions, residual distance and any overlap intervals. Optional tolerance/4 analysis records a second actual study. Reports include sample counts, valid parameter coverage, settings and sampler diagnostics. Invalid samples do not become connecting segments. The contact budget is 65–4096 samples per source, with at most 256 retained candidates.

When both sources in a pair are directly recorded polylines, **Contacts** compares their stored edges, including any implicit closing edge. **Active curve self-intersections** also uses stored edges for a recorded polyline. It checks each nonadjacent pair once and excludes the ordinary closed seam. The sample-budget control is hidden in these studies, and evidence records edge counts and the recorded-edge method. An isolated contact at a vertex is labeled separately because a corner has no single smooth tangent. Studies above one million edge pairs are refused before saving results. The same 256-candidate limit applies.

Use **Contact run** to inspect candidates from either tolerance. **Inspect** marks the stored points A and B and draws their gap in the viewport. The overlay clears when an input changes, a source is edited or hidden, or Contacts closes. The saved study remains available in Evidence.

For an interior crossing of two visible open planar curves, choose **Split both at crossing** while inspecting the candidate. Scene adds two evaluator-backed branches per original using the full recorded parameters. The originals stay available. The split records the input revisions, contact study and run, and the measured gap between the cut endpoints. Save the Project to retain the branches and evidence.

For an interior self-crossing on an open recorded planar curve, **Extract loop** copies the vertices between the two visits into an editable closed curve. The cut points must agree to numerical roundoff. The original trace stays available, and evidence records its revision, both cut parameters, and the cut gap.

Separate passes through the same position retain their own parameter pairs. A sampled overlap suppresses a duplicate point only when both parameters fall inside the recorded overlap intervals.

Finite sampling does not certify completeness, exact tangency/coincidence or a global distance minimum. Near contacts are explicitly labelled; overlap intervals describe sampled collinear spans, rather than analytic identity. Stationary tangents do not receive a regular crossing/tangency claim.

The laboratory runs contact and distance studies in background workers. **Cancel study** stops the current calculation. Changing its inputs, closing the laboratory, or switching tools discards pending work. A completed study is added to the journal only if its inputs still match. If a study reaches the 45-second deadline, reduce the sample budget and retry.

### Plane crossings and datum clipping

For a recorded 3D polyline, **Plane crossings** scans the stored edges. It uses the same signed-distance interpolation as **Create clipped curves**. The result distinguishes crossings, vertex touches, and contiguous spans within plane tolerance. A closed loop counts a crossing at the stored start once. A span that wraps through the start gives its start and end parameters in traversal order. **Locate** moves the probe to a point result. Saved evidence retains the datum, tolerance, source revision, and rows. Formula curves and splines use the sampled study.

**Create clipped curves** keeps the chosen side of a recorded polyline as editable portions. For a closed loop, a retained portion through the stored seam stays connected. The original loop remains in the scene. A fully retained loop or an isolated touch creates no new curve.

## 3. Arc-length workflows

**Distance** performs two adaptive studies at the requested tolerance and tolerance/4, records their chord-length estimates and empirical difference, then constructs equal-distance samples using bracketed inversion and eight-chord local quadrature. A separate measurement of each output interval supplies maximum and RMS spacing residuals. Counts are bounded to 2–512 samples and budgets to 128–8192 source samples.

**Probe retained distance** projects a distance from the start back into the active curve's parameter and linked viewport probe. It rejects a changed source generation. Invalid gaps or zero measurable length withhold the global distance axis and equal-distance output; partial-domain diagnostics remain reportable. A mismatched closure declaration produces a warning and no invented closing segment. Declared closed polylines retain their actual closing edge.

For an open Curve with a complete distance study, enter two distances from the start and choose **Create trimmed curve**. Scene keeps the original and activates a new evaluator-backed Curve. Evidence records the distance study, original revision, requested distances and resolved parameters. Rerun the study after a source edit or a sampling limit before creating a trim.

In **Evidence**, select a saved arc-length study and choose **Compare sample budgets**. The worker recomputes both budgets on the saved curve revision with its original settings. The comparison shows the two refined lengths, observed chord excess, sample counts, and valid parameter coverage. A length change requires a complete distance axis from both runs. **Save budget comparison** adds one journal entry linked to the original study. Either run can be cancelled before saving.

Refinement differences and spacing residuals are numerical evidence, not proven error bounds. Retained rows include distance, original parameter, 3D position, interval length and spacing residual.

In **Curves → Analysis → Layer presets**, **Distance and tangent** plots speed against normalized arc length `s/L` and shows tangent arrows on the active curve. The preset needs a visible source with a valid distance axis and tangent samples. Apply it again after changing the source revision.

## Area of edited Geometry sections

Select the visible boundaries from one Geometry section transfer in **Curves → Scene** and choose **Measure selected section area**. Include each boundary you want in the calculation. The worker measures their current vertices in the recorded section plane and identifies material and holes by containment. The viewer fills the measured material. Editing, hiding or changing the selected boundaries clears the fill.

Open or off-plane boundaries, touching or crossing rings, and boundaries from different transfers withhold the measurement. **Save section area** records the net area, plane and exact Curve source revisions in Evidence. Save a Project to retain that record. Older transfers use the original Curve group and matching Geometry provenance to identify their boundaries.

The measurement also gives the material centroid in scene coordinates and the minimum and maximum second moments of area about that centroid. The moments use the fourth power of the position unit. The saved evidence includes both properties and their units. If the centroid and moments cannot be resolved reliably, the area and fill remain available with a diagnostic.

## 4. Spline authoring and real-source continuity

**Spline tools** provides draggable control handles in an explicitly selected XY/XZ/YZ coordinate plane, keyboard movement with a configurable step, a projected curvature comb, knot insertion, and shape-preserving degree elevation for one clamped Bézier span, including positive rational weights. Coordinates outside the selected projection and NURBS weights are retained. General multi-span degree elevation is explicitly withheld.

Select two authored splines in order to constrain the first source's end to the second source's start. C0, G1, G2, C1 and C2 operate on the actual two sources. Endpoint jets use Cox-de Boor basis derivatives and rational quotient derivatives, including nonuniform knot spans and unequal positive weights. The second source's endpoint controls are solved with its knots/weights fixed, and position/tangent/curvature evidence is verified after editing.

The operation requires open, clamped sources of the same dimension and units, with domains matching the clamped knot endpoints. Second-order conditions need degree at least two; stationary tangents reject regular tangent constraints. These endpoint edits can change the second curve's shape. Reports retain the before/after generations, lengths, endpoint gap, tangent angle and curvature-vector jump.

The original spline form editor remains available below the laboratory. External handle/constraint edits refresh it; a demonstration self-join is not offered as an actual scene-pair constraint.

For a fitted spline, **Recheck fit** measures the current revision against the original observations at their recorded parameters. The editor shows the current maximum and RMS residual, the worst observation, and whether the original tolerance is met. **Save fit recheck** keeps a separate evidence entry for that spline revision. The original fit record remains available for comparison.

## 5. Fitting and exchange

**Fit & exchange** accepts ordered CSV/semicolon/tab-separated numeric tables or JSON point arrays in 2D/3D. CSV headers can reorder x/y/z. Point input is bounded to 4096 finite points. **Import ordered point curve** preserves a sampled polyline without claiming smooth interpolation.

Fitting constructs an endpoint-constrained, clamped B-spline of degree 1–5 with at most 64 controls. It uses chord-length or centripetal parameterization and solves the overdetermined system by Householder QR. Optional ridge regularization penalizes interior control coordinates. Maximum and RMS corresponding-parameter residuals determine whether the requested tolerance is accepted. Failed fits remain inspectable and reportable; commitment requires a current accepted fit. The fitted source retains original points, parameters, options and residuals.

Geometry exports use stored polyline vertices in order, including the closing edge for closed paths. Formula, spline and recipe sources use adaptive samples and preserve gaps.

- **Source JSON** preserves the complete evaluator, settings and units with a checksum. Import it to recreate the source.
- **CSV** includes 3D coordinates, source parameters, segment IDs, validity and provenance. The ordered-point importer accepts up to 4,096 points in one connected path. Use Source JSON or a Project to reopen larger polylines.
- **SVG** draws the labelled XY/XZ/YZ projection of the path and embeds the complete source JSON.
- **OBJ** includes 3D vertices and polyline elements, with units and export method in comments.

These residuals are tied to the supplied point ordering and retained parameterization. They are not a certified global Hausdorff or orthogonal-fit error. Sampled exports retain gaps and do not claim analytic CAD geometry.

## Extensive retained reports

Source changes, recipe lifecycle/regeneration, numerical studies, spline edits, continuity constraints, point fits and imports retain workflow evidence. **Evidence** in the laboratory, and the corresponding section in Scene reports, provide generation status, tables, plots, source definitions, settings, warnings and JSON/CSV/HTML/PDF export.

Complete single-curve report snapshots freeze their applicable workflow studies. Scene studies freeze journal evidence as well as the existing inventory and per-source reports. Publication output includes historical before/after studies rather than silently recomputing them, with source formulas, spline controls/weights/knots, recipe inputs, and original fit-quality summaries. Displayed measurements use seven significant digits; data exports retain full recorded precision. Removing a live journal entry does not delete its frozen copies in existing reports.

The journal supports 64 studies, up to 1 MiB each. Existing limits also apply: 12 report snapshots, 2 MiB per snapshot and 8 MiB for the project-owned Curves attachment. Publication tables show the first 128 rows with an explicit count; JSON/CSV retain all rows. Export and remove older live studies when approaching these bounds.

## Validation commands

- `npx tsc -p renderer/tsconfig.curves-workflows.json --noEmit --incremental`
- `npm --prefix renderer test -- src/curveAnalysis/curveSceneRecipes.test.ts src/curveAnalysis/curveNumericalWorkflows.test.ts src/curveAnalysis/curveSplineAuthoring.test.ts src/curveAnalysis/curveFitExchange.test.ts`
- `npm run build:core`
- `npx playwright test tests/e2e/curve-workflow-extensions.spec.ts tests/e2e/curve-scene-project.spec.ts tests/e2e/curve-reports.spec.ts tests/e2e/curves-functional.spec.ts --reporter=list`

Acceptance exercises native project transfer into a fresh Electron profile, evaluator recipe lifecycle and restart, actual contact/distance studies and linked probes, accepted fitting, keyboard/pointer handle edits, knot insertion, degree elevation, G2 constraints between real sources, geometry/source exports and retained workflow PDF output.
