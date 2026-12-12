# Project-owned Curve scenes

The subsequent [Curves workflow extensions](curves-workflow-extensions.md) add persistent evaluator recipes, adaptive contacts, distance-based sampling/probes, stronger spline editing, fitting/exchange, and extensive retained workflow evidence.

Open **Curves → Scene** to add the current Gallery curve, duplicate an authored source, or create a new 2D/3D curve. Every scene entry has an independent stable identity and source revision. Formula/domain, polyline vertices, and Bézier/B-spline/NURBS control, knot and weight data are editable. A source edit increments its revision; renaming retains mathematical evidence. Locks protect source and metadata edits, while visibility remains independently adjustable.

The scene list supports ordered selection, naming, groups, visibility and ordering. Visible sources share the viewport; click a curve to activate it. The active source drives Analysis, Reports and CurveMesh. Gallery browsing remains available for adding another source.

Transferred Geometry section curves show the segment count and length of their current vertices. A separate provenance line records the Geometry revision, boundary role, segment count and length at import. Editing vertices updates the current measurements.

## Native project persistence

Use **Projects → Save project** to retain the scene alongside the other module documents. Its `MixedWorkspaceDocument.curveWorkspace` attachment contains the complete Curve workspace: canonical definitions, scene metadata and selection, pinned probes, annotations, construction records, committed native Curve documents, full report snapshots, scene studies, sampled intersection findings, and CurveMesh settings, geometry and correspondence arrays. Opening another project replaces this state, including when that project has no Curves attachment.

The attachment has a versioned envelope, canonical checksum and 8 MiB bound. Its bytes participate in normal project serialization and integrity checking. Scene sources are also saved as native `math3d.curve-document` entries with matching generations so the Project tree and downstream constructions use actual sources. Supported older native Curve documents migrate into a scene using their saved document IDs and replay-resolved generations. Unsupported source types remain intact in the Project tree.

Reopening an authored scene source keeps its scene identity, active selection and attached CurveMesh state, even when the project also retains its native document adapter. A scene display copy synthesized from a native source defers to that source's replay editor, preserving native undo/redo. The retained `documentId` link distinguishes those display copies; no schema migration is needed.

## Editing worker-fitted splines

In **Inspector → Selection → Sampling**, run **Fit B-spline with measured residuals**, then choose **Create editable fitted Curve**. This creates a separate authored scene source and opens the existing control and knot editor. Original source identity/revision, units, parameterization, observations, parameters, residuals, fit settings and measured acceptance remain in the source and retained fit evidence. The original source is preserved. Fits outside tolerance remain explicitly labelled editable candidates.

The editor compares the current spline definition with its creation definition. After a control or knot edit it states that the recorded creation residuals have not been remeasured for the current source; it does not silently recompute or claim tolerance acceptance. This qualification also covers shape-preserving knot insertion. Locks, source revisions, source JSON exchange and native project save/restart use the existing scene contracts. Interactive creation is bounded to 256 controls and 8192 observations; larger numerical fits remain available through the complete fit/residual download. Fit evidence tables and plots may display a labelled subset including the maximum residual; all original observations are retained in source data. Source identity, artifact/cache identity and storage budgets are checked before adding a source.

**Download project JSON** includes Curves data. Use **Download with resources** when other project modules need binary Mesh or scientific-data sidecars to reopen on another computer. The portable package includes those resources. Global Curves local storage provides working-session recovery; an explicitly opened project restores its own attachment without relying on that cache. CurveMesh typed arrays are reconstructed from the retained data, rather than generated again.

## Real multi-source operations

Select two sources in order to preview a join and commit it as an independent scene curve. New committed derivatives retain evaluator recipes with complete input definitions, source IDs/revisions, operation, parameters and branch; sampled preview geometry is separate. Editing an input marks a live recipe stale without replacing its recorded evaluator. Existing sampled derivatives remain readable and can be upgraded by regeneration. A preview cannot be committed after its input revision changes.

**Inspect selected intersections** records planar segment-crossing candidates using 257 samples per source, with both original parameters. These are sampled findings: tangencies, overlap and crossings between samples are not certified. Units and coordinate systems must match; no implicit conversion is performed.

The scene construction chooser uses the active source and a distinct second authored source for lofts or ruled surfaces. The native construction records retain both source generations and existing navigation/realization support. Other construction methods retain their existing supported input requirements.

Under **Construct from real scene sources**, **Reverse second curve** pairs the first profile’s start with the second profile’s end. When both profiles close within the construction tolerance, set **Second seam offset** to a fraction of the second profile’s parameter range. An offset of `0.5` starts halfway through that range. The seam offset sets the start, and reversal sets the direction from that start. Commit the construction to save the pairing and open it in the Surface viewer. Returning to a Curve from the Surface uses the paired source parameter.

## Extensive scene reports

Choose **Scene reports**, select selected/visible/all sources, and generate a named study. Each source receives a complete immutable report with retained geometry, source definition, length, speed, curvature, torsion, closure, continuity, extrema, singularity candidates, moving frames, diagnostics and charts where supported. Actual convergence and tolerance studies are included by default for evaluable curves; resampling a polyline is not claimed as independent numerical verification.

Analysis and reliability run sequentially in background workers, with source-labelled progress and **Cancel scene study**. Closing Reports, selecting a saved study, or changing the study settings or scene sources cancels pending work. A failed, cancelled or stale job saves no partial reports. Successful studies merge into the latest workspace, preserving concurrent evidence changes and rechecking the 12-report/12-study limits and 8 MiB project attachment budget. Each worker stage retains its 45-second deadline. Scene HTML/PDF layout formatting and workflow preview/export formatting run in cancellable background workers; native PDF printing remains in the desktop host. Formatting binds to the selected saved evidence and discards obsolete output on selection or evidence changes. No numerical recomputation is performed by publication workers.

The scene inventory freezes membership, names, groups, visibility, locks, recipes and applicable pair findings. Its measurement table identifies historical source revisions. Open any retained source report through the report source chooser for full evidence. HTML and PDF collect the inventory, recipes, intersection parameters and all individual publications, including numerical methods, reliability and provenance. Measurements retain their own units; cross-unit totals are not fabricated.

Existing limits remain explicit: up to 64 scene sources, 12 complete report snapshots, 12 study references and 64 pair findings. A scene study uses one snapshot slot per source. Removing a study reference leaves its snapshots available; export and remove older snapshots before creating more. Sampled geometry and empirical error estimates remain clearly distinguished from exact definitions and proven bounds.

## Validation

- `npm --prefix renderer test -- src/curveAnalysis/curveScene.test.ts src/curveAnalysis/persistence.test.ts src/core/mixedWorkspace.test.ts src/projects/projectTransfer.test.ts`
- `npm run typecheck:noemit`
- `npm run build:core`
- `npx playwright test tests/e2e/curve-scene-project.spec.ts tests/e2e/curve-reports.spec.ts tests/e2e/curve-publication-worker.spec.ts tests/e2e/curves-functional.spec.ts --reporter=list`

The scene acceptance flow exports a project package and imports it in a fresh Electron profile, checking source identities and settings, visibility/locks/groups, distinct loft inputs, findings, complete reports, PDF output and CurveMesh geometry/correspondence.
