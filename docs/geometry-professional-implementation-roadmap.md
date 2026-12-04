# Geometry professional implementation roadmap

Assessment date: 2026-09-10

Reviewed checkout: `63559ee` — docs: mark mesh analysis commit 12 complete

Planning source: `MATH3D_GEOMETRY_MODULE_PROFESSIONAL_PLAN.md`

The numbered commits below are implementation plans. Their titles do not claim that corresponding Git commits are complete. This roadmap compares the professional Geometry sketch with the current application, records what already works, and defines additive work that preserves the existing Geometry module.

## Preservation rule

Existing Geometry capabilities remain available while this roadmap is implemented. Reorganization begins by placing current tools inside clearer, expandable groups. A tool may be renamed, moved, merged, or retired only after its replacement covers the same workflow and a later review explicitly accepts the change.

The following are protected compatibility workflows:

- Object Gallery and scene Gallery, including search, filters, quick add, scene opening, timelines, and autoplay.
- New-object and new-scene entry points.
- Demo preview and replayable demonstration scenes.
- Procedural Geometry.
- Scratch editor and Workbook scene modes.
- Construction Lab, including Task, Build, Inspect, Claims, Script, and Scene.
- Scene to Script and Script to Scene in both directions.
- Existing transforms, direct topology edits, construction relationships, dependency views, histories, saved presets, and Geometry↔Mesh handoffs.

When a planned tool does not fit the eventual professional layout, keep it in an expandable **Existing tools** or **More** group until a separate decision is recorded here.

## Current implementation assessment

The current Geometry module is already substantial:

- Procedural objects have stable IDs, names, parameters, transforms, materials, visibility, and groups.
- Object and scene galleries exist, with filtering, quick add, replay steps, demos, debug scenes, and canonical scenes.
- Geometry supports object, face, edge, and vertex picking with hover preview, committed selection, topology references, stale-reference checks, contextual commands, and Inspector readouts.
- Construct includes primitives, parametric polyhedron families, reference geometry, placement previews, mathematical relationships, a dependency graph, and Construction Lab.
- Modify includes transforms and direct face, edge, and vertex edits with previews and operation history.
- Sections, measurements, object comparisons, variants, saved section curves, quick analysis snapshots, topology summaries, and Mesh Analyze handoff exist.
- Derived products expose readiness, stale state, provenance, regeneration, deletion, and dependency inspection.
- Geometry↔Mesh promotion, source restoration, topology history, object/face/edge/vertex trace maps, and round-trip demonstrations exist.
- Geometry has adapters for the shared analysis registry and result store.
- Scene scripting has a parser, transactional executor, diagnostics, serializer, and stable Scene→Script→Scene tests.
- Canonical regression scenes and release/stability tests already protect important workflows.

At the original assessment, the largest architectural gap was mathematical representation. Commits 6–18 closed that roadmap gap with analytic/parametric sources, explicit sampled fallbacks, shared results and provenance, Geometry↔Mesh comparison, maintained regression gates, and a frozen professional workflow. Exact Geometry results remain visibly distinct from discrete mesh estimates.

Baseline verification at this assessment:

- **98 Geometry unit tests across 19 files** pass with `npm --prefix renderer test -- src/geometry`.
- The current repository checkpoint has **426 renderer tests across 80 files** passing.
- Existing E2E coverage includes Geometry picking, Gallery/object scenes, responsive layout, topology editing, Mesh↔Geometry handoff, round-trip demos, and release preset loading.

## Implementation progress

| Plan | Status | Already implemented | Main work remaining |
| --- | --- | --- | --- |
| 1 — Professional workflow and scene contracts | Complete (`179793c`) | Additive professional shell, expandable compatibility groups, revisioned shared scene identity, Geometry adapters, identity-aware scene behavior and protected navigation/persistence | None for Commit 1 |
| 2 — Navigation, picking, semantic selection | Complete (`72709a8`) | Shared pick contract, stable Geometry semantic identities, selection filters and selectors, navigation commands, saved-result provenance, and Geometry↔Mesh selection mapping | None for Commit 2 |
| 3 — Construct hierarchy | Complete (`35603d4`) | Expandable six-family catalog, complete current-tool mapping, sampled curve/surface/solid/derived construction recipes, shared draft lifecycle, source lineage, and Scratch/Workbook scene publication | None for Commit 3 |
| 4 — Selection-driven Modify | Complete (`48e150e`) | Semantic entity-specific Modify groups, 49-command capability registry, routed current operations, sampled/CGAL warnings, exact-kernel explanations, and expandable discrete topology edits | Exact execution for disabled curve/surface/body commands remains owned by later representation milestones |
| 5 — Metadata, lineage and dependencies | Complete (`107d40e`) | Canonical metadata schema, revision causes, unified construction/operation/analysis/Mesh lineage, source and dependent navigation, recompute/freeze/detach actions, and persisted provenance | None for Commit 5 |
| 6 — Shared analysis request/result pipeline | Complete (`3e3a3b6`) | Live revision-safe requests/results, caching, invalidation, cancellation, history, and Geometry UI integration | None for Commit 6 |
| 7 — Exact curve differential analysis | Complete (`31a5ae9`) | Analytic curve sources, exact derivatives, Frenet quantities, characteristic points, overlays, and tests | None for Commit 7 |
| 8 — Exact surface differential analysis | Complete (`77f9255`) | Analytic surface sources, exact partials, fundamental forms, shape operator, classification, overlays, and tests | None for Commit 8 |
| 9 — Intrinsic geometry and geodesics | Complete (`ef64e17`) | Metric, Christoffel symbols, distortion, canonical continuous geodesics, provenance, and UI | None for Commit 9 |
| 10 — Characteristic and critical geometry | Complete (`2e5efc5`) | Characteristic curves, singularities, critical geometry, reusable overlays, saved results, and UI | None for Commit 10 |
| 11 — Topology, trim, continuity and validity | Complete (`518d2ba`, `9d7f024`) | Native shell/trim/continuity/domain diagnostics, shared severity, semantic evidence, and issue overlays | None for Commit 11 |
| 12 — Measurements, sections and reports | Complete (`2c46721`) | Unit-aware measurements, exact/sampled methods, sections, reports, provenance, and exports | None for Commit 12 |
| 13 — Sampled fields, workers and overlays | Complete (`9d7f024`) | Progressive worker analysis, cancellation, revision-safe publication, scalable overlays, and budgets | None for Commit 13 |
| 14 — Analytic-versus-discrete comparison | Complete (`537a786`) | Exact-vs-sampled fields, norms, worst regions, correspondence-aware visualization, and exports | None for Commit 14 |
| 15 — Inspector, saved results and provenance | Complete (`abf8197`) | Unified scientific results, saved lifecycle, comparison, stale handling, and complete provenance | None for Commit 15 |
| 16 — Geometry↔Mesh navigation and round trips | Complete (`f2ddae5`) | Shared lineage, tessellation settings, selection correspondence, source regeneration, and navigation | None for Commit 16 |
| 17 — Regression scenes, tolerances and performance | Complete (`dc2b4ca`) | Canonical/pathological cases, tolerance classes, numerical contracts, and reviewed performance budgets | None for Commit 17 |
| 18 — Professional workflow freeze | Complete (`8c7f093`) | Maintained acceptance command, seven frozen journeys, responsive layout gate, and final additive UI decisions | None for Commit 18 |

All progress entries now have their implementation Git hash after the relevant focused tests, full typecheck, production build, and required E2E checks passed.

## Frozen Geometry UI direction

The professional layout should resemble the Mesh workflow while preserving Geometry-specific authoring:

```text
Geometry
├── Panel: Scene | Object | View | Analyze | Services | Theory
├── Actions: Gallery | New | Demo | Compare | More
└── Tools: Construct | Modify | Analyze | Navigate
```

Provisional action behavior:

- **Gallery** opens the existing object Gallery and scene Gallery through one expandable entry.
- **New** offers a blank procedural scene, object creation, construction scene, Scratch, Workbook, and import choices.
- **Demo** opens the current demo preview and replayable demonstration catalog.
- **Compare** opens object, revision, saved-result, and later exact-versus-Mesh comparison.
- **More** keeps Script, presets, debug scenes, legacy tools, export, and other lower-frequency actions accessible.
- **Scratch** remains a first-class workspace. Its final placement can be reviewed after the new shell is usable.

Desktop scientific layout:

```text
left   = intent, target and parameters
center = geometry, selection and visual evidence
right  = selected entity, results, diagnostics and provenance
bottom = state, progress, units and execution engine
```

Responsive layouts may turn the left and right regions into drawers, but their responsibilities remain the same.

## Scene and script contract

Scene scripting is part of the Geometry product and must remain functional throughout every commit.

Required directions:

```text
Scene → Script → editable text → Scene
Script → validated preview → transactional apply → Scene
```

Required guarantees:

- Stable object IDs and deterministic output ordering.
- Parameters, transforms, material, visibility, name, group, and committed selection round-trip.
- Invalid scripts produce line-specific diagnostics and do not partially mutate the scene.
- Dataset-backed or protected objects cannot be accidentally cleared by an unsupported command.
- Construction dependencies and future analytic definitions gain explicit script forms instead of being silently discarded.
- Scene-generated comments can be preserved when the selected synchronization mode requests it.
- Round-trip tests expand whenever a new Geometry entity or metadata field becomes scriptable.

The existing procedural scene serializer/executor and Construction Lab script workflow may remain separate internally until a shared syntax and migration path are proven.

## Commit 1 — Professional Geometry workflow and shared scene contracts

Planned message: `geometry: establish professional module workflow and shared scene contracts`

**Status: complete — `179793c`.**

Already implemented:

- One application workspace with Geometry, Mesh, Surfaces, Curves, Volume, Topology, and other modules.
- Procedural, Demo preview, Scratch editor, and Workbook scene modes.
- Object Gallery, scene Gallery, viewer, Scene panel, right Inspector, histories, and saved presets.
- Geometry and Mesh coexist through shared application state and explicit handoffs.
- The additive Geometry shell exposes Panel, Actions, and Tools rows while retaining the current mode and workflow strips.
- Gallery, New, Demo, Compare, More, Construct, Modify, Analyze, and Navigate resolve to existing workspaces or expandable compatibility groups.
- A domain-neutral scene identity contract records revision, module/source kind, parent, derivation, dependencies, and metadata.
- Procedural and dataset-backed Geometry objects adapt to scene identities without changing their existing object payloads.
- Selection, visibility, isolation, locking, object commands, history, save/load, and workspace navigation retain scene identity, including legacy-workspace fallback IDs.

Remaining:

- [x] Introduce the professional Geometry shell additively: Gallery, New, Demo, Compare, and More actions plus Construct, Modify, Analyze, and Navigate tool groups.
- [x] Keep the current mode strip during migration and place existing panels into expandable groups.
- [x] Define a shared scene identity contract with object revision, module kind, source kind, parent, derived-from, dependencies, and metadata.
- [x] Adapt Geometry objects and dataset-backed objects without replacing their current payloads.
- [x] Ensure visibility, isolation, selection, history, save/load, and module switching use scene-level identity.
- [x] Preserve Scratch, Workbook, Procedural, Demo, Construction Lab, and Scene Script entry points.
- [x] Add navigation and persistence tests proving no existing workspace becomes unreachable.

Validation at `179793c`:

- **106 Geometry and scene-identity tests across 22 files** pass.
- The full renderer suite passes: **405 tests across 77 files**.
- `npm run typecheck:noemit` and `npm run build:renderer` pass.
- Geometry professional-shell, object/scene, and persistence E2E checks pass: **4/4**.
- Targeted Geometry picking and scene-Gallery checks pass: **2/2**.
- Workspace back/forward navigation checks pass: **5/5**.

Acceptance: the new shell can be used for normal Geometry work while every current Geometry mode and saved scene still opens.

## Commit 2 — Unified navigation, picking and semantic selection

Planned message: `geometry: unify picking navigation and semantic selection with Mesh`

**Status: complete — `72709a8`.**

Already implemented:

- Canonical Geometry picks for object, face, edge, and vertex.
- Hover preview and committed selection.
- World point, normal/tangent information, topology summaries, stale-reference detection, viewer highlights, breadcrumb, and Inspector readout.
- Contextual object/face/edge commands and E2E parity checks with Mesh.
- A domain-neutral base pick contract is shared by Geometry and Mesh selection adapters.
- Stable semantic identities cover bodies, shells, surfaces, curves, points, features, trim loops, parameter locations, and construction roles while recording scene source and revision provenance.
- The expandable Geometry Navigate panel supplies semantic filters, navigation commands, and relationship selectors without removing the existing Scene tools.
- Viewport, Scene tree, Navigate panel, Inspector, saved quick-analysis results, and Geometry↔Mesh handoffs retain the same semantic source identity.
- Geometry↔Mesh transitions preserve topology mode and indices when correspondence exists, and reverse navigation restores the original Geometry selection.

Remaining:

- [x] Extract or adopt a shared base pick contract used by Geometry and Mesh adapters.
- [x] Add Geometry semantic IDs for body, shell, analytic face/surface, edge/curve, vertex/point, feature, trim, parameter location, and construction role.
- [x] Add selection-level controls and filters for curves, surfaces, solids, construction, hidden, derived, and trim boundaries.
- [x] Synchronize selection across viewport, Scene tree, Navigate panel, Inspector, saved results, and derived Mesh mappings.
- [x] Add frame, isolate, hide others, parent/child, connected, loop, chain, similar, source, and derivative commands.
- [x] Add Geometry selectors for tangent/G0/G1 connectivity, same radius, coplanar, coaxial, same surface type, and trim loops.
- [x] Preserve empty-click clearing and tool-owned selection capture semantics.

Validation at `72709a8`:

- **34 focused selection tests across 4 files** pass.
- The full renderer suite passes: **417 tests across 79 files**.
- `npm run typecheck:noemit` and `npm run build:renderer` pass.
- Geometry professional-shell and object/scene E2E checks pass: **4/4**; the updated professional-shell scenario also verifies semantic filters, selection, navigation, and saved-result provenance.
- Geometry picking E2E checks pass: **11/11**, including the shared semantic identity and scene revision readout.
- Contextual-selection labels pass: **1/1**; workspace navigation passes: **5/5**.
- The Geometry/Mesh release scenario passes: **1/1**, with **24 actions** and **0 white screens**.

Acceptance: a semantic selection retains its identity across supported panel and Geometry↔Mesh transitions.

## Commit 3 — Construct organized by geometric entity hierarchy

Planned message: `geometry: reorganize Construct around geometry entity hierarchy`

**Status: complete — `35603d4`.**

Already implemented:

- Searchable object Gallery with primitives, polyhedra, surfaces/helpers, quick add, parameters, and placement.
- Construction Lab nodes, constraints, claims, graph evaluation, previews, script, Scene view, and history.
- Reference points, lines, planes, relationships, sections, and mathematical construction presets.
- An expandable, searchable Construct catalog groups tools as Primitives, Reference, Curves, Surfaces, Solids, and Derived while retaining the legacy creation panels.
- The catalog maps the eight current primitives and all 39 current reference commands before exposing 26 additional sampled construction recipes.
- Curves include polyline, interpolation, Bézier, B-spline, NURBS, helix, and composite recipes; surfaces include ruled, extrude, revolve, sweep, loft, Bézier, B-spline, NURBS, and Coons recipes.
- Solids include extrusion, revolution, sweep, and loft recipes; Derived includes offset, projection, intersection, boundary, iso-curve, and normal-curve recipes.
- Every catalog tool follows one draft lifecycle: choose tool, collect references, preview, edit parameters, and commit. The translucent preview is excluded from picking, scene identity, object counts, and permanent history.
- Committed constructions are ordinary scene objects. Source object IDs populate parent, derivation, dependency, and metadata fields for scene lineage and Scene Script round trips.
- Scratch and Workbook expose **Publish to scene**, producing ordinary constructed objects with their authoring source, source entity IDs, and serialized scene payload preserved.

Remaining:

- [x] Organize expandable Construct groups: Primitives, Reference, Curves, Surfaces, Solids, and Derived.
- [x] Map every existing creation tool into the taxonomy before adding new tools.
- [x] Add missing curve types: polyline, interpolation, Bézier, B-spline, NURBS, helix, and composite.
- [x] Add missing surface types: ruled, extrude, revolve, sweep, loft, Bézier, B-spline, NURBS, and Coons patch.
- [x] Add solid construction for extrusion, revolution, sweep, and loft.
- [x] Add derived offset, projection, intersection, boundary, iso-curve, and normal-curve creation.
- [x] Standardize choose tool → collect references → preview → edit parameters → commit.
- [x] Keep previews out of permanent scene history until committed.
- [x] Ensure Scratch and procedural authoring produce ordinary scene objects with preserved source metadata.

Validation at `35603d4`:

- **22 focused construction, scene-identity, and Scene Script tests across 4 files** pass.
- The full renderer suite passes: **426 tests across 80 files**.
- `npm run typecheck:noemit` and `npm run build:renderer` pass.
- Geometry professional-shell and object/scene E2E checks pass: **4/4**, including legacy Reference access, the uncommitted-preview boundary, catalog commit, Scratch publication, and Scene Script round trip.
- Geometry picking and construction E2E checks pass: **11/11**.

Acceptance: existing construction tools retain behavior and every new tool uses the same preview/commit lifecycle.

## Commit 4 — Selection-driven Modify and Operate

Planned message: `geometry: consolidate selection-driven Modify and Operate tools`

**Status: complete — `48e150e`.**

Already implemented:

- Translate, rotate, scale, alignment, duplication, visibility, and variants.
- Direct face extrude/inset/delete/subdivide; edge split/bevel/collapse; vertex move/weld.
- Contextual previews, source slots, operation history, editable operation tree, undo/restore, and replay.
- Modify now resolves the selected semantic body, surface, curve/trim, point, or construction role before presenting commands.
- A 49-command registry covers transform, curve, surface, body, reference, and discrete-topology operations with backend and capability metadata.
- Existing transform, construction-line, projection, Boolean, section, mirror, and face/edge/vertex implementations are routed from the semantic command surface.
- Sampled and CGAL-backed workflows disclose their backend and warnings; operations that require a later exact representation are unavailable with a visible explanation instead of being relabeled as exact.
- Constructed curve, surface, and solid objects retain their entity kind in semantic selection instead of collapsing to a generic constructed object.

Remaining:

- [x] Make Modify respond to the selected semantic entity rather than expose a flat command inventory.
- [x] Add curve trim, split, join, extend, offset, reverse, reparameterize, approximate, smooth, degree, and knot operations.
- [x] Add surface trim/untrim, split/join/extend/offset/orientation, projection, intersection, degree, and knot operations.
- [x] Add body boolean, split, section, shell, thicken, offset, mirror, and pattern operations using the appropriate exact or sampled backend.
- [x] Add reference move/reorient/rebuild/align/project operations.
- [x] Represent every command as available, available with warning, or unavailable with an explanation.
- [x] Preserve current direct topology tools as an expandable discrete-edit group when they do not apply to exact Geometry.

Validation at `48e150e`:

- **129 Geometry tests across 24 files** pass, including semantic entity classification, complete operation registration, backend fallback, operand readiness, and discrete-edit grouping.
- The full renderer suite passes: **433 tests across 81 files**.
- `npm run typecheck:noemit` and `npm run build:core` pass.
- The Geometry professional-shell E2E check passes: **1/1**, including selection-driven body tools and explicit warning/unavailable states.

Acceptance: the selected entity determines applicable tools, and current edit/history workflows remain usable.

## Commit 5 — Geometry metadata, lineage and dependency inspection

Planned message: `geometry: add Geometry object metadata lineage and dependency inspection`

**Status: complete — `107d40e`.**

Already implemented:

- Construction dependency tree, update chain, operation tree, histories, variants, derived products, stale states, and regeneration actions.
- Geometry↔Mesh provenance and object/face/edge/vertex trace maps.
- Source restoration before/after mesh edits and dependency overlays in the viewport.
- Scene identities carry a versioned canonical Geometry metadata schema with target and source revisions, representation, source kind, producing operation, primitive/constructed kind, parameterization, degree, knots, control count, trim state, closed/periodic state, orientation, bounds, units, and precision.
- The Dependencies Inspector presents canonical metadata together with typed construction, operation, analysis, dependency, and Geometry↔Mesh round-trip edges.
- Object history records parameter, transform, topology, dependency, tessellation, or metadata revision causes; stale outputs report the exact cause and source revision transition.
- Open parent/source, full dependency/dependent traces, recompute, freeze derivative, and lineage-safe detached-copy actions are available from one panel with explicit applicability.
- Scene identities and revision causes persist through workspace save/load; object params retain reconstructable metadata through Gallery, Scratch/Workbook, and script flows.

Remaining:

- [x] Add canonical object revision and representation/source metadata.
- [x] Record primitive type, parameterization, degree, knots, control count, trim state, closed/periodic state, orientation, bounds, units, and precision when applicable.
- [x] Unify construction, operation, analysis, and Geometry↔Mesh edges in an inspectable lineage model.
- [x] Add Open parent, Open source, Show dependencies, Show dependents, Recompute, Freeze derivative, and Detach copy.
- [x] Define revision propagation and stale reasons for parameter, transform, topology, dependency, and tessellation changes.
- [x] Persist lineage through scene save/load, Gallery presets, Scratch/Workbook handoff, and scripts where representable.

Validation at `107d40e`:

- **132 Geometry tests across 25 files** pass, including canonical metadata, revision-cause classification, stale explanations, identity lineage, and scene identity coverage.
- The full renderer suite passes: **436 tests across 82 files**.
- `npm run typecheck:noemit` and `npm run build:core` pass.
- Geometry professional-shell and workspace-persistence E2E checks pass: **2/2**, including all lineage actions, saved metadata, reopen, and reconstruction.

Acceptance: every derived object can explain its source, revision, operation, dependencies, and stale state.

## Commit 6 — Shared AnalysisRequest and AnalysisResult pipeline

Planned message: `geometry: connect Geometry to shared AnalysisRequest AnalysisResult architecture`

**Status: complete — `3e3a3b6`.**

Already implemented:

- Domain-neutral analysis contracts, registry, dependency resolution, result store, history, revisions, variants, and invalidation.
- A thin Geometry adapter registers basic metrics, topology, section, differential, curve, surface, intrinsic, feature, diagnostics, measurement, comparison, and report families without moving domain mathematics into the generic core.
- Canonical Geometry requests record the target object and scene identity, source revision, semantic selection, domain, sampling policy, parameters, precision, requested outputs, and registered variant.
- Live Basic metrics, Topology summary, Section analysis, and Differential geometry handoff actions run through the shared registry and result store rather than a parallel component result array.
- Exact parameter fingerprints, source-revision identities, cached requests, registered variants, exact dependency keys, transitive invalidation, retained stale payloads, result versions, and computation history use the shared lifecycle.
- Scalar, vector, curve, point, table, summary, and warning outputs share one Geometry payload contract with backend and algorithm provenance.
- The Analyze panel exposes stored current/stale results, lifecycle state, source/result revisions, request domain and outputs, parameter fingerprint, backend/algorithm provenance, computation time, and history; saved JSON includes the same lifecycle metadata.
- Quick Geometry analysis snapshots, metrics, topology, section summaries, variants, JSON save, and Mesh Analyze handoff remain available through the existing UI.

Remaining:

- [x] Define Geometry request metadata for target object, semantic selection, domain, sampling, parameters, precision, and requested outputs.
- [x] Route live quick analyses through the shared Geometry registry/result store rather than parallel component state.
- [x] Expand result kinds for curves, surfaces, intrinsic geometry, features, diagnostics, measurements, comparisons, and reports.
- [x] Use exact dependency keys, parameter fingerprints, source revisions, cached variants, stale payload inspection, and computation history.
- [x] Standardize scalar/vector/curve/point/table/summary/warning payloads and backend provenance.
- [x] Keep Geometry algorithms in Geometry adapters and workers; do not move domain mathematics into the generic core.

Validation at `3e3a3b6`:

- **137 Geometry tests across 26 files** pass, including canonical requests, standardized payloads, exact-request caching, source-revision invalidation, retained stale payloads, dependency keys, computation history, and registry-only family extension.
- The full renderer suite passes: **441 tests across 83 files**.
- `npm run typecheck:noemit` and `npm run build:core` pass.
- Geometry professional-shell and object/scene E2E checks pass: **4/4**, including live execution plus lifecycle, request, fingerprint, provenance, history, and stored-result UI inspection.

Acceptance: adding a Geometry analysis family requires a registry definition and domain implementation, not new result lifecycle code in `App.tsx`.

## Commit 7 — Exact curve differential analysis

Planned message: `geometry: add exact curve differential analysis`

**Status: complete — `31a5ae9`.**

Already implemented:

- Versioned analytic/parametric curve definitions state parameter domain, dimension, formulas, units, orientation, revision, breakpoints, derivative capabilities, and closed-form or quadrature arc-length capability.
- Exact line, unit-circle, circular-helix, and declared piecewise-V definitions provide analytic first, second, and third derivatives; a compatibility adapter preserves the shared Curves-core model and frame conventions.
- Pointwise results include position, derivatives 1–3, speed, tangent, normal, binormal, curvature, radius of curvature, torsion, and full-domain arc length with method, tolerance, and uncertainty.
- Sampled analysis detects stationary/degenerate points, planar inflections, curvature/torsion extrema, and declared piecewise transitions; sampled derivative fallback is explicitly disclosed.
- Shared-pipeline payloads publish scalar, vector, curve, point, table, summary, and warning outputs together with exact backend and algorithm provenance.
- The Geometry Analyze result card now follows the Mesh scientific-result presentation: state badge, quantity/method/domain, pointwise statistics, computation metadata, provenance, and warnings.
- Interactive Geometry controls select the analytic curve and parameter; result visuals include Frenet frames, curvature combs, osculating-circle/plane availability, and speed/curvature/torsion plots, plus an exact-result-preserving Curves handoff.

Remaining:

- [x] Introduce analytic/parametric curve definitions with parameter domain, units, revision, and derivative capability metadata.
- [x] Compute position, first/second/third derivatives, speed, tangent, normal, binormal, curvature, radius of curvature, torsion, and arc length.
- [x] Detect stationary points, degenerate derivatives, inflections, and curvature/torsion extrema with uncertainty and tolerance metadata.
- [x] Add tangent/normal/binormal vectors, Frenet frames, curvature combs, osculating circles/planes, and plots.
- [x] Publish pointwise and sampled results through the shared pipeline.
- [x] Add exact line, circle, and helix tests plus degenerate and piecewise cases.
- [x] Reuse Curves-module mathematics when its contracts and conventions match, while keeping Geometry scene identity and results intact.

Validation at `31a5ae9`:

- **145 Geometry tests across 27 files** pass, including analytic line/circle/helix truth, stationary and degenerate derivatives, inflection and extrema detection, piecewise transitions, sampled-fallback disclosure, Curves-core compatibility, and shared-pipeline publication.
- The full renderer suite passes: **449 tests across 84 files**.
- `npm run typecheck:noemit` and `npm run build:core` pass.
- Geometry professional-shell and object/scene E2E checks pass: **4/4**, including the Mesh-style result card, exact curve controls, pointwise derivatives, visual overlays, plots, provenance, warnings, and Curves handoff.

Acceptance: exact curve quantities agree with analytic truth and state their parameter, orientation, units, and precision.

## Commit 8 — Exact surface differential analysis

Planned message: `geometry: add exact surface differential analysis`

**Status: complete — `77f9255`.**

Already implemented:

- Versioned analytic surface definitions state valid `u/v` domains, periodic seams, singular boundaries, trims, units, revision, orientation, formulas, and exact/sampled derivative capabilities.
- Exact plane, unit-sphere, unit-cylinder, torus, and hyperbolic-paraboloid definitions provide position plus first and second analytic partial derivatives.
- Pointwise analysis computes `r_u`, `r_v`, `r_uu`, `r_uv`, `r_vv`, oriented normal, tangent basis/plane, Jacobian and area element, first/second fundamental forms, metric tensor, and shape operator.
- Principal values and directions use the explicit Mesh-compatible convention `k1 >= k2`, `H=(k1+k2)/2`, `K=k1*k2`, and positive outward-convex curvature; normal curvature follows Euler's formula.
- Exact classification distinguishes elliptic, hyperbolic, parabolic, planar, umbilic, and degenerate points, including singular sphere poles and declared trim/seam metadata.
- Shared-pipeline payloads include pointwise tables/scalars/vectors, sampled grids, extrema, classification counts, backend/algorithm provenance, precision, and sampled-fallback warnings.
- Geometry Analyze now provides surface/preset and `u/v/θ` controls plus tangent/normal/principal-direction glyphs, normal sections, curvature glyph readiness, scalar `K/H/k1/k2` heatmaps, conventions, and a Surfaces handoff while retaining exact Geometry history.

Remaining:

- [x] Introduce analytic/parametric surface definitions with valid parameter domains, seams, trims, orientation, and derivative capability metadata.
- [x] Compute `r_u`, `r_v`, normal, tangent plane, Jacobian, first and second fundamental forms, metric tensor, area element, and shape operator.
- [x] Compute `k1`, `k2`, `H`, `K`, principal directions, normal curvature, and elliptic/hyperbolic/parabolic/planar/umbilic/degenerate classification.
- [x] Establish orientation and sign conventions shared by Inspector, overlays, export, and exact-versus-Mesh comparison.
- [x] Add tangent bases, normals, principal directions, normal sections, curvature glyphs, and scalar heatmaps.
- [x] Add exact plane, sphere, and cylinder tests, then torus and saddle tests.
- [x] Mark sampled fallback explicitly when an exact derivative is unavailable.

Validation at `77f9255`:

- **154 Geometry tests across 28 files** pass, including exact plane/sphere/cylinder truth, torus inner/outer signs, saddle forms/directions, Mesh-compatible curvature identities, singular poles, seams, trims, glyph/section/heatmap data, sampled fallback, and shared-pipeline publication.
- The full renderer suite passes: **458 tests across 85 files**.
- `npm run typecheck:noemit` and `npm run build:core` pass.
- Geometry professional-shell and object/scene E2E checks pass: **4/4**, including exact surface controls, full forms, classifications, overlays, scalar heatmaps, conventions, provenance, warnings, and Surfaces handoff.

Acceptance: plane, sphere, and cylinder quantities match analytic truth under documented conventions.

## Commit 9 — Intrinsic geometry, metric and geodesics

Planned message: `geometry: add intrinsic geometry metric and geodesic analysis`

**Status: complete — implemented in `ef64e17`.**

Implemented:

- [x] Add curve/surface arc length, metric tensor, Christoffel symbols, area, volume, normal curvature, and geodesic curvature.
- [x] Add Jacobian magnitude, local scale, anisotropy, angle distortion, area distortion, parameter stretch, and metric condition number.
- [x] Implement start/destination picking for continuous or parametric geodesics.
- [x] Add parameter grid, metric ellipse, distance contours, path, fan, direction-field, and normal-section overlays.
- [x] Reuse appropriate existing parametric, heat, and CGAL geodesic engines through Geometry adapters with explicit provenance.
- [x] Support disconnected domains, seams, poles, trims, multiple paths, and unavailable-engine diagnostics.
- [x] Save path and distance-field results with source revision and endpoint semantics.

Delivered:

- Exact metric and Christoffel evaluation is derived from analytic first/second surface derivatives; canonical plane, unwrapped-cylinder, and sphere great-circle paths identify their analytic engine.
- Non-canonical surfaces use a clearly labeled Geometry parametric adapter and sampled uncertainty. The result contract reserves explicit provenance for parametric, heat, and CGAL adapters without claiming unavailable local engines.
- Periodic seams preserve winding alternatives, poles and trims produce diagnostics, and endpoints retain picked-surface-point semantics and source revision in saved results.
- Geometry Analyze exposes start/destination controls and a Mesh-style result card for metric, distortion, paths, overlays, engine, tolerance, and endpoint semantics.

Validation:

- Canonical plane/cylinder/sphere metric, length, area, and volume tests pass, including seam-shortest cylinder paths and sphere great-circle distance.
- The full renderer suite passes: **468 tests across 87 files**.
- `npm run typecheck:noemit`, `npm run build:core`, and Geometry professional-shell E2E checks pass (**4/4**).

Acceptance: analytic and numerical intrinsic results identify their engine and satisfy canonical plane/cylinder/sphere tests.

## Commit 10 — Characteristic curves, singularities and critical geometry

Planned message: `geometry: add characteristic curves singularities and critical geometry`

**Status: complete — implemented in `2e5efc5`.**

Already implemented:

- Line/plane and other construction relationships, plane sections, saved section curves, relation constraints, and point/polyline overlays.

Completed in this commit:

- [x] Add umbilics, parabolic curves, elliptic/hyperbolic regions, ridges, valleys, silhouettes, isophotes, and curvature extrema.
- [x] Classify curve-curve, curve-surface, surface-surface, surface-solid, and self-intersections as transverse, tangent, overlap, near-contact, or degenerate.
- [x] Detect rank-deficient Jacobians, poles, seams, trim singularities, and collapsed spans.
- [x] Publish characteristic points, polylines, isolines, bands, glyphs, labels, confidence, and uncertainty as reusable result layers.
- [x] Promote an overlay to editable Geometry only through an explicit action.
- [x] Add analytic cases and perturbed near-contact tests.

Delivered:

- Sampled exact-surface derivatives drive semantic layers for curvature regions and features, with `n·view=0` silhouettes, configurable isophotes, confidence, localization uncertainty, and source revision.
- Intersection probes report mathematical type independently from display form, including transverse, tangent, overlap, near-contact, degenerate, and disjoint outcomes.
- Rank loss, declared poles, identified seams, trims, and collapsed parameter spans remain distinct diagnostics instead of being conflated with tessellation defects.
- Every characteristic layer is display-only by contract. Geometry Analyze exposes a separate explicit **Promote overlay to editable Geometry** action.

Validation:

- Analytic sphere/torus/saddle feature tests and transverse/tangent/overlap/degenerate/perturbed near-contact classification tests pass.
- Shared-pipeline publication, source provenance, reusable-layer, and explicit-promotion tests pass.
- The full renderer suite passes: **468 tests across 87 files**; typecheck, production build, and Geometry E2E pass (**4/4**).

Acceptance: characteristic and intersection results distinguish mathematical type, numerical uncertainty, and display layer.

## Commit 11 — Topology, trim, continuity and validity diagnostics

Planned message: `geometry: add topology trim continuity and validity diagnostics`

**Status: complete — implemented in `518d2ba` with semantic-evidence coverage completed in `9d7f024`.**

Already implemented:

- Triangulated readiness checks, basic topology summary, construction validity, stale dependency states, problem presets, and diagnostic scene patterns.

Completed:

- [x] Define Geometry-native bodies, shells, faces, loops, edges, and vertices independently from render triangles.
- [x] Detect invalid parameter domains, degenerate curves/surfaces, invalid trims, self-intersections, open shells, non-manifold joins, orientation problems, zero-length edges, collapsed trims, and duplicate boundaries.
- [x] Evaluate `C0/G0`, `C1/G1`, and `C2/G2` continuity with position gap, tangent angle, normal angle, and curvature mismatch.
- [x] Diagnose singularities, seams, poles, excessive stretch, poor metric conditioning, and trim-domain pathologies.
- [x] Reuse the application severity vocabulary and expose Frame, Select, Isolate, Open source, and Attempt repair actions.
- [x] Separate exact Geometry validity from tessellated-display mesh health while allowing both to be inspected.

Delivered:

- Analytic semantic topology defines bodies, shells, faces, loops, edges, and vertices without deriving identity from render triangles.
- Parameter, curve/surface degeneracy, trim, shell, join, orientation, edge, duplicate-boundary, singularity, seam, pole, stretch, and conditioning checks publish semantic entity IDs, severity, tolerance, and actions.
- Boundary sampling reports continuity class together with position gap, tangent angle, normal angle, and curvature mismatch.
- Geometry Analyze presents exact semantic validity and **Tessellated display mesh health** as distinct evidence; mesh checks explicitly state that they are not exact B-rep validity.

Validation:

- Semantic topology, identical-patch `C2/G2`, invalid/duplicate trim, pole, non-manifold join, orientation, zero-length edge, duplicate boundary, and open-shell tests pass.
- Shared-pipeline and Geometry UI tests verify triangle independence, semantic actions, and mesh-health separation.

Acceptance: Geometry diagnostics identify semantic entities and never present a triangle-mesh check as exact B-rep validity.

## Commit 12 — Measurements, sections and quantitative reports

Planned message: `geometry: add measurements sections and quantitative reports`

**Status: complete — implemented in `2c46721`.**

Already implemented:

- Point coordinates, object metrics, topology counts, distances, angles, bounds, sections, section length/area, saved section curves, object comparisons, and JSON result export.

Completed:

- [x] Register point-point distance, curve/edge length, angle, dihedral, radius, diameter, area, volume, centroid, bounds, and principal extents as canonical analysis results.
- [x] Prefer exact analytic values when available and label numerical/tessellated fallback.
- [x] Add plane, axis, normal, parameter, iso-u, and iso-v sections with stable result identity.
- [x] Apply scene units consistently to length, area, volume, curvature, Gaussian curvature, torsion, and angles.
- [x] Add display precision, scientific/engineering notation, and absolute/relative tolerance controls.
- [x] Add report tables and export that preserve source, revision, selection, units, engine, parameters, and timestamp.
- [x] Map current measurement tools into one expandable Measure group without removing shortcuts.

Delivered:

- Canonical measurements carry quantity, dimensional unit, exact/numerical/tessellated method, absolute/relative tolerance, and source revision.
- Exact sphere/cylinder/torus and analytic curve values are preferred; sampled centroid, bounds, extents, and unsupported analytic areas identify numerical-parametric fallback.
- Six section modes use stable source/revision/kind/parameter identities and publish reusable curve outputs.
- The expandable **Measure — canonical results and sections** group adds fixed/scientific/engineering display, precision, tolerances, section control, report table, and reproducible export payload without removing existing shortcuts.

Validation:

- Exact sphere area/volume/radius, point distance, angle/dihedral, closed-form curve length, dimensional units, all section identities, fallback labels, formatting, and report provenance tests pass.
- Shared-result publication preserves source, selection, revision, parameters, engine, precision, units, and timestamp.

Acceptance: every displayed measurement can be saved, reproduced, and traced to an exact or sampled method.

## Commit 13 — Sampled fields, workers and scalable overlays

Planned message: `geometry: add scalable sampled fields and worker-backed overlays`

**Status: complete — implemented in `9d7f024`.**

Already implemented:

- Geometry interaction-quality controls, fast/full rendering, overlay primitives, Mesh analysis workers, cancellation patterns, and revision-safe result publication elsewhere in the app.

Completed:

- [x] Add Geometry worker requests for dense curve/surface sampling and supported analyses.
- [x] Publish pointwise/basic, coarse preview, refined, and full results progressively.
- [x] Support cancel, supersede, timeout, stale-result rejection, and source-revision validation.
- [x] Reuse shared overlay types for scalar heatmaps, vector fields, points, polylines, contours, glyphs, frames, labels, and diagnostics.
- [x] Add per-layer visibility, opacity, density, scale, legend, range, clamp, source result, and source object metadata.
- [x] Set budgets for samples, glyphs, labels, polylines, upload size, and frame time.
- [x] Keep viewport interaction responsive during 10k and 100k-sample analyses.

Delivered:

- A dedicated Vite module worker accepts serializable analytic curve/surface requests and samples curvature, torsion, speed, Jacobian, and surface-curvature fields off the UI thread.
- Every request emits pointwise, coarse, refined, and full stages, yielding cooperatively in chunks so cancel and supersede messages are processed.
- The worker client implements timeout, cancellation, supersession, request identity, and source-revision gates; only completed matching results enter the shared analysis store.
- Nine shared overlay kinds carry visibility, opacity, density, scale, legend, range, clamp, source result, and source object metadata.
- Default budgets cap 100k samples, 2k glyphs, 300 labels, 1k polylines, 16 MB uploads, and an 8 ms target frame slice, with explicit clamp/upload diagnostics.

Validation:

- Progressive lifecycle, 10k/100k surface fields, 10k curve fields, budget enforcement, cooperative cancellation, timeout, supersession, stale revision rejection, overlay metadata, and shared-store publication tests pass.
- The full renderer suite passes: **488 tests across 91 files**.
- `npm run typecheck:noemit`, `npm run build:core`, and the Geometry professional-shell E2E test pass (**4/4**), including a real 10k worker run and overlay publication.

Acceptance: heavy Geometry analysis runs outside the UI thread, can be cancelled, and cannot publish onto a changed source.

## Commit 14 — Analytic-versus-discrete comparison

Planned message: `geometry: add analytic-versus-discrete comparison`

**Status: complete — implemented in `537a786`.**

Already implemented:

- Object A/B comparison, variant comparison, Geometry source versus promoted-mesh topology summary, Geometry↔Mesh trace maps, and linked source history.

Completed:

- [x] Compare analytic Geometry with display tessellation, derived analysis Mesh, and saved Mesh results.
- [x] Add position, normal, curvature, area/volume, boundary, geodesic, and feature comparison metrics where correspondence supports them.
- [x] Compute signed/absolute error, relative error, RMS, percentile, maximum, and worst-region selection.
- [x] Show side-by-side values, difference heatmap, correspondence lines, worst markers, and summary tables.
- [x] Record both source revisions, tessellation parameters, mapping confidence, engines, units, and tolerances.
- [x] Explain unavailable comparisons when semantic correspondence is missing.

Delivered:

- One comparison contract supports display tessellation, derived analysis Mesh, and saved Mesh-result targets while keeping analytic and discrete values visibly distinct.
- Position uses signed analytic-normal and absolute Euclidean error; normal uses angular error; compatible saved fields enable curvature, geodesic, and feature comparisons; area, volume, and boundary metrics retain their mathematical units.
- Every supported quantity reports signed mean, absolute mean, relative mean, RMS, median, p95, maximum, and worst sample indices.
- Reusable visualization data includes difference heatmaps, correspondence lines, worst markers, and side-by-side summary tables.
- Target role, analytic/discrete revisions, tessellation settings, mapping confidence/method, engines, units, tolerances, and timestamp remain in the saved result.
- Missing normals, curvature fields, compatible endpoints, feature definitions, closed analytic volumes, or semantic correspondence produce explicit per-quantity explanations.
- Geometry Analyze exposes target-role and tolerance controls plus a Mesh-style comparison result card.

Validation:

- Exact/discrete separation, signed offset, statistics, worst-region, all three target roles, saved-field comparisons, provenance, heuristic correspondence, and unavailable-field tests pass.
- The full renderer suite passes: **492 tests across 92 files**.
- Renderer type checking, `npm run build:core`, and Geometry professional-shell E2E pass (**4/4**), including the comparison heatmap, statistics, overlays, provenance, and unavailable explanations.

Acceptance: exact and discrete values remain visibly distinct and the comparison can locate the largest approximation errors.

## Commit 15 — Inspector, saved results, provenance and comparison workflow

Planned message: `geometry: complete Inspector saved results provenance and comparison workflow`

**Status: complete — implemented in `abf8197`.**

Already implemented:

- Right-side Selection, Actions, and Dependencies workflows.
- Pick details, properties, operations, histories, quick analysis result cards, variant comparison, derived product provenance, stale summaries, regeneration, and JSON save.

Completed:

- [x] Establish Inspector sections for Selection, Geometry, Analysis, Diagnostics, Provenance, History, and Actions.
- [x] Display quantity, method, domain, units, precision, statistics, warnings, source revision, engine, sampling, parameters, timing, and timestamp consistently.
- [x] Route saved Geometry analysis results through the shared result lifecycle: running, preview, complete, saved, failed, cancelled, stale, and superseded.
- [x] Add Save, Rename, Compare, Duplicate settings, Recompute, Open source, Open derivative, Promote overlay, and Export actions.
- [x] Preserve stale result payloads for inspection while preventing them from driving the current viewport.
- [x] Retain the established left-side controls during acceptance testing while making the right Inspector the canonical result explanation and saved-result workflow.

Delivered:

- The right Inspector now has explicit Selection, Geometry, Analysis, Diagnostics, Provenance, History, and Actions destinations without removing the accepted left-side analysis controls.
- A persistent saved-result store keeps result payloads, parameters, statistics, warnings, provenance, timing, and source revisions available across reloads.
- Lifecycle normalization covers running, preview, complete, saved, failed, cancelled, stale, and superseded states; stale payloads remain inspectable but are blocked from viewport publication.
- The Analysis Inspector provides Save, Rename, Compare, Duplicate settings, Recompute, Open source, Open derivative, Promote overlay, and Export actions plus side-by-side metadata comparison.

Validation:

- Saved-result lifecycle, stale-payload preservation, viewport publication guards, settings duplication, comparison, persistence, and malformed-storage tests pass (**4/4**).
- Renderer type checking and the production renderer build pass.
- The Geometry professional-shell E2E acceptance test passes.

Acceptance: the left side answers what to do; the right side explains the selection and result without duplicating primary configuration.

## Commit 16 — Geometry↔Mesh navigation and round-trip source relationships

Planned message: `geometry: unify Geometry Mesh navigation analysis and cross-module round trips`

**Status: complete — implemented in `f2ddae5`.**

Already implemented:

- Geometry-to-Mesh promotion modes and validity metadata.
- Object, face, edge, and vertex trace maps with provenance.
- Mesh mutation trace propagation, Open Geometry Source, Open Mesh Source, topology-history restoration, linked source cards, and round-trip demos.

Completed:

- [x] Make derived analysis Mesh a first-class scene relation rather than only a handoff snapshot.
- [x] Separate ephemeral display tessellation from saved derived Mesh.
- [x] Add chord tolerance, angular tolerance, maximum edge length, parameter density, normal strategy, welding, and boundary-preservation settings.
- [x] Store Geometry revision and tessellation preset on every derived Mesh.
- [x] Transfer semantic selections in both directions with exact, heuristic, partial, or unavailable mapping confidence.
- [x] Regenerate linked meshes after Geometry changes while preserving history and comparison targets.
- [x] Generalize round trips beyond current procedural/dataset objects to analytic curves, surfaces, trims, shells, and solids.
- [x] Keep module navigation, Scene selection, Inspector, and camera context coherent.

Delivered:

- A first-class Geometry↔Mesh relation store now distinguishes ephemeral display tessellations, derived analysis meshes, and saved derived meshes.
- Promotion metadata persists the source kind and revision, stable relation identity, trace map, relation role, and complete tessellation preset on every linked derived Mesh.
- Balanced, fast-preview, and fine-analysis presets expose chord tolerance, angular tolerance, maximum edge length, parameter density, normal strategy, welding/tolerance, and boundary preservation in Geometry Object Details.
- Bidirectional semantic mapping reports exact, heuristic, partial, or unavailable confidence from the shared trace map for object, face, edge, and vertex selections.
- Relation regeneration updates linked scene meshes at the current Geometry revision while preserving stable relation identity, regeneration history, selection trace, and comparison targets.
- Relation source semantics cover procedural and dataset objects plus analytic curves, analytic surfaces, trims, shells, and solids.
- The Provenance Inspector exposes linked relations, settings, trace availability, staleness, open navigation, and regeneration; relation navigation retains Geometry and Mesh selection/camera contexts.

Validation:

- Relation roles, metadata, source revisions, tessellation settings, bidirectional mapping confidence, staleness, regeneration preservation, generalized source semantics, promotion registration, and navigation-context tests pass (**12/12**).
- The full renderer suite passes: **500 tests across 94 files**.
- Renderer type checking and `npm run build:core` pass.
- Geometry professional-shell and object/face/edge/vertex picking E2E acceptance tests pass (**2/2**).

Acceptance: Geometry→Mesh→Analyze→Compare and Mesh→Open Geometry Source→Analyze work without losing identity or provenance.

## Commit 17 — Regression scenes, numerical tolerances and performance gates

Planned message: `geometry: add canonical regression scenes numerical tolerances and performance gates`

**Status: complete — implemented in `dc2b4ca`.**

Already implemented:

- Canonical Geometry regression scenes, serialization checks, finite metric checks, object-reference cleanup, traceability tests, problem scenes, stability guards, Gallery/release tests, and responsive E2E coverage.

Completed:

- [x] Add canonical curves: line, circle, helix, Bézier, B-spline, and degenerate curve.
- [x] Add canonical surfaces: plane, sphere, cylinder, cone, torus, saddle, ruled, trimmed, and singular surface.
- [x] Add canonical solids and pathological shells/trims/continuity joins.
- [x] Define tolerance classes: symbolic identity, machine-precision analytic, numerically evaluated analytic, sampled field, and mesh approximation.
- [x] Add numerical convergence, perturbation/noise, orientation, units, and exact-versus-discrete tests.
- [x] Measure scene load, selection, pointwise analysis, 10k/100k sampling, overlay upload, cancel latency, module switch, Geometry→Mesh regeneration, and comparison.
- [x] Add worker failure, stale publication, memory/resource, and responsiveness gates.
- [x] Build one focused Geometry acceptance command analogous to Mesh Analyze v1.

Delivered:

- The professional regression catalog now covers six canonical curves, nine canonical surfaces, canonical solids, open/non-manifold shells, invalid trims, and G0/G1/G2 continuity failures.
- Five named tolerance classes establish explicit absolute/relative policies for symbolic, exact analytic, numerical analytic, sampled-field, and mesh-approximation assertions.
- Convergence, perturbation/noise, orientation reversal, unit scaling, and analytic-versus-discrete checks run against real curve and surface evaluators.
- Reviewed time budgets cover scene loading, selection, pointwise evaluation, 10k and 100k sampling, overlay preparation, cancellation, module switching, Geometry→Mesh regeneration, and comparison.
- `npm run test:geometry:professional` is the maintained acceptance command; it combines Geometry/shared unit tests, full type checking, the core build, cross-module/persistence/worker-failure E2E, and responsive-layout smoke coverage.

Validation:

- The focused Geometry/shared analysis gate passes: **202 tests across 39 files**.
- Canonical inventory, tolerance, numerical behavior, and reviewed responsiveness budget tests pass (**4/4** new professional-gate tests).

Acceptance: canonical and pathological cases pass documented tolerances and heavy analysis stays within reviewed responsiveness budgets.

## Commit 18 — Professional Geometry workflow freeze

Planned message: `geometry: freeze professional Geometry workflow and cross-module UX`

**Status: complete — implemented in `8c7f093`.**

Delivered:

- [x] Run the maintained Geometry unit, integration, E2E, numerical, backend, round-trip, persistence, failure-path, responsive, and performance gates.
- [x] Freeze Construct → Select → Inspect → Analyze.
- [x] Freeze Construct → Modify → Analyze → Compare revisions.
- [x] Freeze Validate → select issue → frame issue → inspect or repair.
- [x] Freeze Geometry → derived Mesh → Mesh Analyze → exact-versus-discrete Compare.
- [x] Freeze Mesh derivative → Open Geometry Source → mapped selection → analytic analysis.
- [x] Freeze Analyze → Save → modify source → stale warning → recompute/compare.
- [x] Preserve Gallery, New, Demo, Procedural, Scratch, Workbook, Construction Lab, Scene→Script, and Script→Scene entry points.
- [x] Record the final additive UI decisions for legacy groups and retain controls unless a separately accepted replacement exists.
- [x] Publish `docs/geometry-professional-workflow-freeze.md` and mark this roadmap complete.

Validation:

- The focused Geometry/shared-analysis suite, numerical contracts, full TypeScript check, and production core build pass.
- Geometry professional E2E, Geometry↔Mesh round-trip/persistence, and injected worker-failure coverage pass (**24/24**).
- Responsive drawer, sheet, viewer, and touch-containment smoke coverage passes on phone portrait, phone landscape, tablet, and desktop.
- The originally reported Geometry transform workflow regression is fixed and its focused E2E passes.

Acceptance: Geometry and Mesh feel like analytic and discrete views of one scientific scene, with no parallel identity, navigation, or analysis-result system.

## Frozen UI decisions

Commit 18 resolves the former deferred choices additively:

- The current Procedural/Demo/Scratch/Workbook mode strip remains as secondary navigation.
- Object Gallery and Scene Gallery remain separate choices under Gallery.
- Scratch remains available from New and the mode strip.
- Scene Script remains under More and in its established Procedural panel.
- Geometry owns semantic topology tools; discrete edits continue through the linked Mesh workflow.
- Duplicate controls remain until a separately reviewed replacement passes parity tests.

The normative workflow and invariants are published in `docs/geometry-professional-workflow-freeze.md`.

## Validation commands

Run the maintained professional acceptance gate from the repository root:

```powershell
npm run test:geometry:professional
```

## Main implementation references

- `renderer/src/App.tsx`: current Geometry modes, panels, actions, analyses, comparisons, persistence, and cross-module workflows.
- `renderer/src/components/GeometryViewer.tsx`: Geometry viewport, rendering, picking, transforms, overlays, and interaction-quality behavior.
- `renderer/src/components/GeometryPickReadout.tsx`: committed/hover selection and semantic readout.
- `renderer/src/components/ConstructionLabPanel.tsx`: construction graph, workspace tabs, and construction script/scene workflow.
- `renderer/src/geometry/proceduralObjects.ts`: current procedural object registry and tessellated builders.
- `renderer/src/geometry/construct.ts`: construction entities, constraints, and graph evaluation.
- `renderer/src/geometry/picking.ts`: canonical Geometry pick contract and topology summaries.
- `renderer/src/geometry/analysis.ts`: current geometric measurements and constraint analysis.
- `renderer/src/geometry/analysisBridge.ts`: quick analysis snapshots, metrics, topology summary, and Mesh handoff.
- `renderer/src/geometry/analysisInfrastructure.ts`: Geometry adapter for the shared analysis registry/result store.
- `renderer/src/analysis/`: domain-neutral analysis contracts, registry, result store, and dependency resolution.
- `renderer/src/geometry/constructionDependencyTree.ts`: construction dependencies and update chains.
- `renderer/src/geometry/GeometryDerivedProductsPanel.tsx`: derived products, stale state, provenance, and regeneration.
- `renderer/src/geometry/meshPromotionContract.ts`: Geometry-to-Mesh promotion modes and metadata.
- `renderer/src/geometry/geometryMeshTraceMap.ts`: bidirectional object/entity correspondence and provenance.
- `renderer/src/geometry/meshSection.ts`: section generation and measurements.
- `renderer/src/geometry/scripting/`: procedural Scene Script parser, executor, serializer, diagnostics, and tests.
- `renderer/src/geometry/sceneGalleryCatalog.ts`: replayable scene Gallery and demo timelines.
- `renderer/src/geometry/objectGalleryCatalog.ts`: object Gallery taxonomy and recipes.
- `renderer/src/geometry/canonicalRegressionScenes.ts`: canonical regression scene definitions and persistence cleanup.
- `tests/e2e/geometry-picking.spec.ts`: picking, Construct, scene Gallery, and responsive Geometry coverage.
- `tests/e2e/object-scene.spec.ts`: object Gallery, scene editing, persistence, and Scene Script coverage.
- `tests/e2e/mesh-topology-persistence.spec.ts`: shared selection semantics and Mesh↔Geometry round trips.


### Scene topology context and retained laboratory

Geometry → Analyze → Topology opens the current source, revision and display-mesh context. Selected-object scope never falls back to another object or scene totals. Visible scene rows select their sources; scene totals remain separate objects, not a computed union. Source-definition boundary counts remain distinct from render indices and from explicit coincident-position interpretation. The existing report computation records a qualified result for the selected source.

Raw index diagnostics remain under Advanced. Polygon identification, gluing animation, quotient realizations and standard-surface comparisons remain in the collapsed **Topology lab · standalone demonstrations**. These abstract models do not classify or change scene objects. The lab remains available for further development; closing it stops its animation.

Future work: derive a cell/adjacency view from the selected construction or mesh, locate connected components and boundary loops in the viewer, and link a scene-derived complex to the dedicated Topology module with recorded source revisions. Arbitrary polygon presets must not be presented as evidence about the scene.
