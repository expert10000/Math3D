# JN-14 · Qualification matrix

**Release status at the design pin** · All production gates below are **NOT_RUN**. The isolated tests in [the lab](../../prototypes/native-journeys/README.md) validate models and a schematic only. A model pass never changes a product gate. HC checkpoint results are historical controls.

## Run rules

Use a clean disposable profile and a second populated Project. Seed an unrelated unsaved mesh with working undo, a plot with notes and custom zoom, two same-named bodies with different IDs, a saved curve and a surface with a seam. Record IDs, revisions, generations, hashes, layout and camera **before** each route. Capture token, target document and tool, working fingerprint, selection, view, command counts and evidence on each transition. Assert visible native content and interact with a real tool. A changed module label alone fails.

D = Windows Electron source build plus Linux desktop where supported. W = built web app in Chromium with persistent local storage. Run positive routes on each, then repeat cold with network blocked and a new process using the same saved files/profile. Use both locales, main and additional documents, Guided → Native → Split → Guided and the reverse order. Compare pre/post snapshots on exit. Platform capability gaps require a tested disabled reason and recovery path. Record unsupported provider runs separately as NOT_RUN.

| Gate | Platform and stimulus | Required observable result | Isolated coverage |
|---|---|---|---|
| A01 · JN-01 | D/W open legacy v1 review, v2 navigation and Gallery from existing Projects | Unchanged steps, valid saved member checks and working Full path. No migration on read. Reconcile HC-60 ownership. | Anchor check only |
| A02 · JN-02, JN-04 | D/W switch modes at a dirty input, enter two detours, return, suspend via module shortcut and resume | Same step ID and parameters, no duplicate strip, correct focus, prior camera and next action. No accidental completion. Native ↔ Split preserves viewer instance. | navigate, schematic |
| A03 · JN-03 | D/W rapid A→B→A, abort at resolve/mount/ready, wrong token, delayed worker, timeout and context loss | Only last valid request publishes. Previous document, adapter identity, undos, overlays and controls restored once. Retry succeeds. | Workspace rollback tests |
| A04 · JN-03 | D/W pan, orbit, change FOV/zoom, resize and switch Graph/3D twice. Inject invalid camera and log bounds. | Exact persisted fields or per-component 1e−6 camera tolerance after controls settle. No fit on pick or resize. Invalid view is explained. | viewOK and host layout |
| A05 · JN-05 | D/W default Box width 2, quarter split, negative half, mirror, measure and undo. Repeat with locked body. | Editable inspector with correct plane and body, 0.6 u³ half, one chain undo. Locked transform disabled. No double pose. | Routing only |
| A06 · JN-06 | D/W default Box triangle 5, neighbors off. Pick child 7, edge endpoints, Analyze and subdivide. Test reordered indices and display proxy. | 12→18 triangles, child 7→5, area 9.44 u², volume 1.92 u³ within 1e−5. Verify edge incidence. Native edit to 20 triggers keep/discard. Refuse mismatched scientific fields. | Bounds, proxy and stale guards |
| A07 · JN-07 | D/W publish profile twice via Open, pan, pick exact duplicate-x row then remove original table | One publication, prior annotation intact, matching row ID and exact floats. Preserve units and gaps. Missing table blocks return. | linkIndex exactness |
| A08 · JN-08 | D/W helix, cusp, off-grid parameter and periodic surface seam | For unit-radius helix rise 0.2 per radian compare κ=1/1.04 and τ=0.2/1.04 within 1e−5 on regular interior samples. Mask cusp. Off-grid leaves export unchanged. Require chart choice at seam. | Ambiguous station test only |
| A09 · JN-09 | D/W Graph→Mesh→Curve→Graph in each direction. Repeat after same-count mesh replacement, curve edit or table replacement. | One settled selection per action, no echo, stale badge and zero propagated writes on mismatch. Hover never commits. | Three origins and invalidation |
| A10 · JN-10 | D/W fork before repair, preview/cancel, apply, undo/redo, diverge and retry duplicate Apply | No canceled artifact, one command per accepted edit, intact sibling, no orphan redo, older evidence historical. Unrelated native undo blocked. | Journal transitions |
| A11 · JN-11 | D/W author and reorder four routes. Inject unknown task, cyclic edge, wrong unit, duplicate ID and unavailable capability. | Failing step and port named. No partial run or callback execution. Save version and review mapping. | Typed compiler subset |
| A12 · JN-12 | D/W offline reopen v1/v2, analyzed preview, pending edit and applied copy. Corrupt bytes or camera, revoke storage, change source. | Recover independent preferences, FOV, exact picks, draft decision and qualified linked undo. Preserve last saved checkpoint on quota error. Reject corruption without mutating active Project. | Fixture replay and legacy projection |
| A13 · JN-13 | D/W export pair, inspect in Kernel Lab offline, tamper one table, remove provider and swap units | Two independent grids, original checksums, gaps and warnings preserved. Disable altered comparison and historical live return. Valid sibling readable. | Pair fixture checks |
| A14 · JN-14 | D/W repeat workloads below on same machine and build settings | Meet defined budgets with raw traces and no duplicate viewer or leaked subscription. | NOT_RUN |
| A15 · JN-14 | D/W keyboard, accessibility tree, screen reader, high contrast and compact layout | Meet interaction criteria below across modes. | Schematic width and Enter smoke only |
| A16 · JN-14 | D/W production regression and packaging | Clean builds, contracts and targeted suites. Separate signed installer smoke where available. No accidental inclusion of lab. | NOT_RUN |

## End-to-end route fixtures

| ID | Setup and path | Assertions before and after cold resume |
|---|---|---|
| R1 · bend | Apply single bend. Split a wall face. Plot outer then inner wall. Choose peak, return via non-peak sibling, inspect centerline and cap. | Geometry body ID and pose unchanged. Parent/child mapping, wall order and exact row agree. Straight κ=0, bend κ=1/R within 1e−8 away from joins. Missing cap station stays unlinked. |
| R2 · sweep | Sweep sampled circle with 96 intervals and 12 sides. Test welded seam and regular helix. Graph quality bin → Mesh → explicit original vertex station. | Match indexed checksum, ordered station runs and original t. Both seam branches offered. Changing original Curve blocks live return while frozen snapshot stays readable. |
| R3 · surface | Select torus chart, record (u,v), tessellate and inspect oriented curvature. Publish sample path to Graph. Return via a vertex and a periodic seam. | Source ID, chart, correspondence, unit and orientation match. Separate H and K. Verify positive outer and negative inner K at regular equatorial samples. Missing payload cannot open a fabricated mesh. |
| R4 · repair | Connect default box ports, capture before, move part Y by 0.4 u, preview repair and fork. Compare physical grids, then edit an obstacle. | Distinct source revisions and station arrays. Historical line read-only. Repaired face returns to existing row. Clearance invalidates separately. Undo restores prior connection and decision. |

## Performance and accessibility gates

Proposed thresholds for review after HC-60. Use the same device, power mode, viewport, GPU, build and saved inputs on the reconciled baseline and candidate. Run one warmup then five measured repetitions per workload. Collect each run's raw frame intervals, p50, p95, maximum stall, first usable frame, worker round trip, peak heap and live canvas/context count. Report median of per-run p95 values and all outliers. Split preparation time from worker time. No extrapolation across devices.

- Reuse `tests/e2e/professional-viewport.spec.ts` workloads at 49,928 faces Guided, 100,352 faces Full Diagnostics, oscillating Graph and 256-interval helix. The larger case tests Full diagnostics independently of the 50k Geometry handoff. Include a 2,048-row paired profile.
- Require median frame p95 and time to usable result within 10% of baseline on shared workloads. Target ≤100 ms p95 for 100 warm linked picks and ≤250 ms p95 for 30 Native ↔ Split toggles after data preparation. Measure input to painted selection with animation-frame markers. No new worker or viewer per pick. After 30 exit cycles verify original handles, zero extra listeners/contexts and ≤10% retained heap growth after equivalent collection.
- At 1440 × 900, 1024 × 768 and 360 × 640, 100% and 200% zoom, run keyboard-only, reduced-motion, touch and screen-reader scenarios. Check tab order and return focus, current step, selected modes, visible focus, disabled reasons, status announcements, Escape scope, arrow-key editing, no hidden actions or page overflow. Require 4.5:1 body-text contrast and 3:1 control contrast, no color-only information, labeled units and table equivalents. Pair automated accessibility checks with NVDA desktop and a supported browser screen reader. Physical devices require separate receipts.

## Candidate commands after integration

```sh
npm run typecheck:noemit
npm run check:kernel:boundaries
npm run test:projects:contracts
npm run test:mesh-analyze:v1:unit
npm run test:graph2d:desktop:unit
npm run test:curves:v1:unit
npm run build:core
npm run build:web
npx playwright test tests/e2e/professional-{modules,integration,study-recovery,sweep-stations,repaired-route,evidence,viewport}.spec.ts --workers=1
```

Add the new Electron suite and a dedicated browser test entry in the integration phase. The pinned `playwright.web.config.ts` restricts testMatch to two unrelated files. Selecting that config alone would miss Journey coverage. Keep signed installers, external solvers, optional live services and physical devices separate. For each gate record commit, OS, app/browser build, seed, input hashes, command, exit code, counts, trace path, failure and retry. Mark blocked or unavailable evidence NOT_RUN. A regression or stale live selection blocks rollout.
