# Curves Reports

Open **Curves → Reports ↗** in the module toolbar or beside the viewport's Display controls. The dedicated workspace links the interactive source curve to an extensive scientific report. At narrow widths the viewer stacks above the report. Escape or the close button returns focus to the opening control.

## Complete snapshots

**Snapshots → Save complete snapshot** retains the original canonical source, revision, units, domain, sampling and derivative settings, measured summaries, sample positions, differential series, moving frames, diagnostics, viewport capture, publication options, and any recorded reliability study or comparison. Values remain readable after closing and reopening Math3D. A snapshot is an immutable report of its original source; it is not restored into the live computation store.

Snapshots are stored in the Curve workspace, with up to 12 complete reports and a 2 MiB limit per report. Export snapshot JSON for portable storage or transfer, then import it in another workspace. Imported snapshots are shape-checked and checksum-checked before storage. Storage failures are reported without claiming that the snapshot was saved. Existing lightweight result references are preserved and remain distinct from complete snapshots.

Saving a native project now retains this complete workspace, including snapshots, annotations, constructions, scene sources and CurveMesh data. **Curves → Scene → Scene reports** creates a multi-curve inventory and complete reports per source, with combined HTML/PDF publication. See [Project-owned Curve scenes](curves-project-scenes.md) for authoring, transfer and persistence details.

## Comprehensive analysis

**Analysis** reports speed-integral length, adjacent-chord length, endpoint closure gap, endpoint tangent angle, closure and periodicity declarations, speed, curvature, signed planar curvature, torsion, sampled extrema, turning angle, turning number, Frenet/Bishop frame coverage and fallbacks, invalid/zero-speed candidates, inflection candidates, and continuity information.

Computation uses Curve Core with a uniform parameter grid augmented by geometric refinement and interior knot locations. Report controls select the sample budget, geometric tolerance, regularity and curvature thresholds, and automatic/provided derivatives or numerical finite differences. Length uses composite trapezoidal integration of speed over valid adjacent intervals. Missing positions break the chord sum and invalidate a global arc-length axis. A partial-domain length is labelled with its coverage.

Polylines retain adjacent-vertex length and geometry; differential quantities are unavailable rather than fabricated. Spline knot multiplicity provides conditional continuity bounds; nonpositive rational weights receive a denominator warning. Finite samples cannot prove global continuity or locate every singularity or extremum.

Report analysis and reliability studies run in a dedicated background worker. **Cancel report computation** terminates the active worker immediately and retains the previous report. Selecting a saved snapshot, closing Reports, changing the source, or submitting a newer job prevents an older result from replacing the selected evidence. Progress, failures and a 45-second deadline are visible; retry with a smaller sample budget or simpler source after a timeout.

Scene-wide studies use the same workers in sequence. Progress names the source and computation stage; **Cancel scene study** terminates the active stage and discards the incomplete batch. Complete studies merge into current workspace evidence only after every source succeeds and the storage limits are rechecked.

Workers reconstruct the original preset, stored definition (including retained recipes), or canonical spline evaluator and preserve its derivative policy. Recorded polylines preserve invalid intervals. Arbitrary JavaScript callback curves without a portable source definition cannot be recomputed in this worker; an explicit message is shown, and saved snapshots remain readable. Jobs accept at most 4 MiB of source data and 16 MiB of results; analysis retains at most 8192 samples including knots. Publication formatting uses the worker contract below; viewport capture remains in the interface.

## Interactive evidence

**Charts** switches between scalar fields and parameter or sampled arc-length axes. Clicking a chart or using the sample slider selects a recorded probe and, when its source fingerprint matches the active curve, moves the linked viewport probe. Invalid values break chart paths. Blue/red markers show sampled minimum/maximum candidates. The probe exposes retained tangent, normal, binormal and Bishop frame vectors. Archived snapshots from a different source show their own geometry illustration and do not move the live source's probe.

## Comparisons and reliability

**Compare** aligns saved snapshots or a snapshot and live report on their overlapping parameter domain. It reports overlays, means on the common domain, signed differences, RMS differences and maximum absolute differences. Linear interpolation uses adjacent valid samples and never crosses missing values. Comparison requires matching Curve lineage, dimension, coordinate system and units; there is no implicit unit conversion. Full-length differences require matching domains and full coverage.

**Reliability** actually recomputes three successive sample grids and three geometric tolerances, retaining sample counts, length estimates, successive differences, curvature means, valid coverage and sampler diagnostics. Studies are bounded and apply to the active evaluable source. Resampling a recorded polyline is not presented as independent verification. Differences and tolerance sensitivity are empirical estimates, not proven mathematical error bounds.

## Publication

**Publication** sets a title, author, notes and A4 orientation. Direct desktop **Export PDF** and **Preview PDF pages** use the same standalone layout, with numbered pages, repeated table headers, a captured curve view, vector source illustration and charts, moving-frame samples, measurement tables, methodology, diagnostics, provenance, comparisons and recorded reliability studies. Combined JSON retains all recorded samples and frame vectors; combined CSV provides the scalar series and comparison differences. HTML is portable and can be printed in a browser when desktop PDF export is unavailable.

Single-Curve, scene and workflow publications are formatted in dedicated background workers, including HTML, combined CSV/JSON, saved-snapshot JSON, selected-result exports and common receipts. Workflow evidence previews also use a worker. Probe movement and publication-field edits do not automatically regenerate the complete standalone report; it is formatted when requested. Publication edits receive a current snapshot checksum in the worker.

**Cancel publication formatting** terminates the worker before a download or PDF handoff. Changing the selected evidence, publication options, or closing its view discards obsolete output. Worker failures and the 45-second deadline are explicit and retryable. Structured-clone input is bounded to 32 MiB / 250,000 objects, and formatted output to 16 MiB. PDF layouts are checked against the desktop host's existing 4 MiB limit before handoff; export HTML or select fewer sources when that limit is exceeded.

Native PDF rendering, preview display, save dialogs and viewport capture remain host/interface operations. Once PDF rendering has been handed to the host, formatting cancellation cannot recall that request. The host PDF renderer accepts bounded HTML, disables JavaScript, and blocks non-data resources. Snapshot checksums detect accidental corruption and do not independently verify mathematical claims.

## Verification

- `npm --prefix renderer test -- src/curveAnalysis/curveReportAnalysis.test.ts src/components/CurveReportsPanel.test.tsx src/curveAnalysis/persistence.test.ts src/curveAnalysis/resultQualification.test.ts src/curveAnalysis/resultLifecycle.test.ts`
- `npx tsc -p renderer/tsconfig.app.json --noEmit`
- `npm run build:core`
- `npx playwright test tests/e2e/curve-reports.spec.ts tests/e2e/curve-publication-worker.spec.ts --reporter=list`

Numerical fixtures include circles, helices, a straight line, a cusp and invalid evaluations. Worker fixtures compare complete numerical results with the existing synchronous routines for presets, edited splines, stored definitions and recipes, and cover cancellation, supersession, stale sources, timeouts and transfer budgets. App coverage exercises cancellation/retry, snapshot selection during pending work, chart probes, complete snapshot restart recovery, comparison, reliability, import validation, JSON/CSV/HTML/PDF exports and narrow layouts.
