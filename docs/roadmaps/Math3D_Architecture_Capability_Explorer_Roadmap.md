# Math3D Architecture & Capability Explorer
## Extended implementation roadmap — MK-ARCH-01–12
**Program:** MATH3D-2026 · Math3D 2.x
**Date:** 2026-12-16
**Status:** proposed roadmap; implementation and qualification evidence are tracked per commit.

## 1. Vision and design principles

Create a living, interactive scientific architecture and capability explorer inside Math3D. A diagram is not simply an illustration in a manual: each node is a navigable representation of a real application component, mathematical domain, capability, implementation, provider or result. Users can progressively inspect the mathematical meaning, prerequisites, source references, algorithms, execution choices, examples, tests, and reproducibility evidence. The system should serve mathematicians and students, scientific software users, contributors, and maintainers without requiring them to understand repository layout first.

The explorer must not invent implementation status. A planned capability, catalogued implementation, runtime availability, execution success and scientifically verified result are distinct facts. The explorer is read-only by default: viewing a diagram must not invoke a worker, change a project, perform a calculation or install a backend. Explicit execution is a later milestone with an existing command/job boundary.

Maintain separation between the application kernel and mathematical kernel. Do not duplicate the existing scientific capability registry, invent a parallel execution broker, or replace existing workspaces. Provide an additive, deterministic, typed projection of existing registry/inventory and architecture metadata. Stable identifiers, versioned data contracts, accessible navigation, browser/desktop parity, testable relationships, and offline behavior are more important than diagram ornamentation.

## 2. Two complementary kernels — architecture overview

```mermaid
flowchart TD
  A["Math3D Applications · Desktop · Web · Android · CLI · Scientific API"]
  W["Scientific Workbenches · Graph · Algebra · Number Theory · Geometry · Surfaces · Topology · Complex Analysis · Quantum · Workbook"]
  K1["Math3D Application Kernel · Commands · Documents · Transactions · Dependencies · Jobs · History · Provenance · Replay"]
  K2["Math3D Mathematical Kernel · Expression AST · Mathematical types · Assumptions · Symbolic operations · Numerical algorithms · Mathematical semantics"]
  B["Scientific Execution Broker · Discovery · Routing · Limits · Verification"]
  N["Math3D Native"]
  S["Sage CAS"]
  M["Wolfram CAS"]
  P["Python Scientific"]
  G["CGAL / VTK Geometry"]
  R["Verified Mathematical Results · Expressions · Proof evidence · Matrices · Meshes · Visualizations · Reproducible artifacts"]
  A --> W
  W --> K1
  W --> K2
  K1 --> B
  K2 --> B
  B --> N & S & M & P & G
  N & S & M & P & G --> R
```

This is the conceptual target, not a claim that every client, mathematical operation, proof object, backend, or interaction is implemented today. The application kernel uses the existing @math3d/core and @math3d/kernel foundation. The mathematical kernel must express the semantics and mathematical types of operations independently of any optional provider. The broker supplies capability discovery, routing, limits and verification; actual support is determined by registered implementations, platform constraints, runtime probes and test evidence. A native-only workflow must remain useful offline.

### 2.1 Architecture nodes and drill-down

- **Applications:** Desktop, Web, Android, CLI and Scientific API. For each client show supported features, platform restrictions and connection to the same mathematical architecture. Label aspirational interfaces separately.
- **Scientific workbenches:** Graph (functions, curves, intersections and scientific visualization); Algebra (symbolic expressions, equations and matrices); Number Theory (arithmetic and algebraic structures); Geometry and Mesh (construction and discrete geometry); Surfaces (fundamental forms and curvature); Topology (spaces, invariants and constructions); Complex Analysis; Quantum (Hamiltonians, wave functions and visualization); Workbook (reproducible scientific analysis). Workbench navigation should reuse existing destinations.
- **Application kernel:** document identity and revisions; commands; transactions; dependency and invalidation graph; jobs; undo/redo; provenance; replay; resource and artifact ownership. Actual implementation references discovered from source, not a duplicate command registry.
- **Mathematical kernel:** expression parsing/AST and normalization; typed scalars, vectors, matrices, functions, curves, surfaces, tensors; domain assumptions and constraints; symbolic differentiation, integration, simplification and equation solving; numerical root finding, interpolation, approximation and integration; continuous and discrete differential geometry; singularity and validity semantics. Individual algorithms can be planned, catalogued, implemented, supported or verified independently.
- **Scientific Execution Broker:** provider capability discovery; execution routing and fallback under explicit policy; cross-provider verification; limits, timeouts, cancellation and diagnostics; execution receipts. Never infer provider installation or a successful run from a static diagram.
- **Providers:** Math3D Native (built-in mathematical and geometry algorithms); Sage (number theory, abstract algebra, symbolic computation); Wolfram (symbolic mathematics, special functions, independent verification where licensed and available); Python (scientific/numerical computing, experiment workflows); CGAL/VTK (mesh processing and scientific geometry/visualization). Keep CGAL/VTK separate when their actual capabilities differ. Availability is per platform and session, not a static green light.
- **Verified results:** typed expressions, proof evidence where actually supported, matrices, meshes, visualizations, numerical results, scientific artifacts. Link the input, assumptions, precision, algorithm/provider version, limits, execution receipt and verification evidence. Distinguish exact from approximate data and unsupported from failed verification.

## 3. Integration in the Kernel workspace

Prefer extending the existing Kernel workspace rather than an independent application. Proposed information architecture (fit into existing tabs/routes, avoiding redundant tabs):

| View | Purpose |
| --- | --- |
| Overview | Both kernels, current scope and boundaries |
| Architecture | Clickable SVG architecture diagram |
| Capabilities | Searchable mathematical catalogue, filtering by domain/provider/status |
| Algorithms | Mathematical algorithm, theory, assumptions and examples |
| Backends | Native, Sage, Wolfram, Python, CGAL, VTK and other registered providers |
| Execution | Explicit execution and routing inspection |
| Verification | Tests, comparisons and actual scientific evidence |
| Dependencies | Relationships between capabilities, implementations and artifacts |

Architecture and Capabilities share the same projection, capability IDs and inspector, not copies of each other. Keep current kernel UI, document state, existing capability controls and runtime receipts functional. Architecture is a new navigation lens; changing it does not switch a project document or mutate scientific state.

### 3.1 Five levels of dynamic exploration

1. **Architecture** — choose Mathematical Kernel (or Application Kernel, workbench, broker, provider, results).
2. **Mathematical domain** — choose Differential Geometry.
3. **Capability family** — choose Intrinsic differential operators.
4. **Capability** — choose Laplace–Beltrami operator.
5. **Implementation and execution** — mathematical definition, source reference, algorithm strategy, supported inputs/outputs, caveats, examples, test evidence, backend routes and explicit run action (when implemented).

Each level may have a task-specific SVG view rather than a giant diagram. Show breadcrumbs and Back/Up, search, stable deep links, focus restoration, and an accessible list alternative. Use node outlines and text labels; color is a secondary encoding. Keep labels readable, connectors visible, and active node visually distinct. A selected node focuses a detail pane without losing context. On desktop/web, the architecture map and inspector can sit side by side; narrow screens use a stacked or drill-down view. Use a consistent theme, scalable viewBox and compact controls.

### 3.2 Individual capability inspector

Example: Laplace–Beltrami for a scalar function on a regular surface.

```
Delta_g f = (1/sqrt(|g|)) * partial_i(sqrt(|g|) * g^{ij} * partial_j f)
```

- Input: surface metric and differentiable scalar function, valid regular chart. Output: scalar field; singular charts must not be silently evaluated.
- Related capabilities: gradient, divergence, metric tensor, inverse metric and derivative operations.
- Example: unit sphere, coordinate function z, where the convention Delta_g = div grad gives Delta_g z = -2z. Chart singularities require appropriate treatment.
- Dependency view: surface parametrization -> metric tensor + inverse metric -> intrinsic differential operator -> mathematical result. Generate actual dependencies from registered metadata; a conceptual diagram is not proof of source dependency.
- Details: ID, domain, family, definition/units, exact/approximate semantics, assumptions, implementation status and references, available providers, supported types, native/external differences, tests, references, limitations.
- Actions: Open theory; View implementation (repository-relative path and pinned revision when available); Run example (explicit, existing job/command boundary); Open in workbench (explicit documented result transfer); Compare backends; View tests; Inspect dependencies. Unimplemented actions must be absent or visibly disabled with explanation, not inert buttons or fabricated links.
- A verification record must name test or artifact, revision, inputs, tolerance if applicable, observed outcome and date. A source/test path alone does not establish passing evidence.

## 4. Visualization modes

All modes derive from the same authoritative registry/projection:
1. **Architecture map:** components, kernels, workbenches, broker, providers and results; primarily semantic relationships and navigation.
2. **Dependency graph:** direct and transitive mathematical dependencies, implementation and artifact provenance; filter direction, depth and relation type; distinguish conceptual navigation edges from real dependency edges.
3. **Capability tree:** domain -> family -> operation, with searchable names, aliases and stable IDs.
4. **Execution flow:** request -> application command -> broker policy -> selected provider -> result -> verification receipt; show observed execution only from actual records.
5. **Backend matrix:** operations and providers, separate static support, live availability, limits and confidence/evidence.
6. **Verification map:** verified runs, failing/inconclusive tests, experiments, unavailable and planned operations. No counts derived from unsupported assumptions.

## 5. Registry and contracts

Illustrative target (reuse and adapt existing types instead of adding duplicate authoritative records):

```typescript
interface MathematicalCapability {
  id: string;
  title: string;
  domain: string;
  family?: string;
  description: string;
  inputs: MathematicalType[];
  outputs: MathematicalType[];
  implementations: ImplementationReference[];
  dependencies: string[];
  supportedBackends: BackendId[];
  examples: ExampleReference[];
  tests: TestReference[];
  theory: TheoryReference[];
  verificationStatus: VerificationStatus;
}
```

The explorer projection needs explicit schema/version, stable canonical identifiers and navigation node relationships, as well as an adapter from the existing registry. Use existing registry names, implementations, paths, status vocabulary, platform support and tests where available. New metadata should link to existing records by ID. Architecture-only categories remain explicitly conceptual metadata. Verify uniqueness, references, navigability, hierarchy cycles, schema compatibility and deterministic ordering. Avoid any new network dependency for showing the base catalogue. Path references are repository-relative and safe; runtime probes are opt-in. Track source revision and schema separately from actual test/run evidence.

## 6. Implementation commits

The first four commits form an MVP and may be developed in one review branch, in order. Each should be independently reviewable; no merge until tests and CI are reviewed. Later commits extend the same model. Specific source paths and symbols are resolved against current main rather than assuming a proposed file layout.

### MK-ARCH-01 — Unified architecture and capability registry

**Goal:** introduce a machine-readable, versioned navigation projection over the existing scientific capability inventory/registry, retaining the current registry as authority.

Implementation:
- Inventory present registry, mathematical kernel, broker, existing Kernel workspace and capability panel; document their boundaries and existing IDs.
- Create typed architecture nodes for applications, workbenches, two kernels, broker, provider families and results. Model category, parent, child ordering and navigation/semantic edges separately from technical dependencies.
- Define stable IDs (e.g. architecture node IDs distinct from registered capability IDs), display titles, brief descriptions, status/evidence fields, and lookup/filter functions.
- Project current registered operations into node/domain/provider views preserving IDs, actual implemented algorithms, paths and declared lifecycle state. Use explicit unmapped/unknown state rather than a synthetic capability.
- Add source metadata (registry origin, version and optional revision), a deterministic schema and validation for unknown references, duplicates, hierarchy cycles and unsupported enum values. No runtime execution, backend startup or project change.
- Export through agreed module boundary, avoid circular imports and avoid changes to existing API/schema and routing.
- Add roadmap document and unit fixtures; use actual registry fixture plus small invalid inputs.

Acceptance tests:
- ARCH-01-A: actual registry and architecture model load offline, IDs unique and navigation references resolve.
- ARCH-01-B: required conceptual layers and two kernel nodes exist, edge endpoints valid.
- ARCH-01-C: real catalogue IDs are retained exactly; no duplicated authoritative records or invented status.
- ARCH-01-D: deterministic repeat projection, stable ordering; no side effects.
- ARCH-01-E: duplicates/unknown references/cycles produce explicit failure or diagnostics; missing optional metadata safe.
- ARCH-01-F: unchanged registry validation, existing capability tests and type checking pass.

### MK-ARCH-02 — Interactive SVG architecture overview

**Goal:** new Architecture view inside Kernel workspace, using MK-ARCH-01 projection.

Implementation:
- Build responsive React/SVG architecture map with logical row layout: applications, workbenches, complementary kernels, broker, providers, results. Render edges from registry relationship endpoints and node geometry, not duplicated labels in static drawings.
- Click/tap/Enter/Space selects a node; active node receives clear outline/label. Provide appropriate SVG title/description, role/button semantics, focus, accessible name and list alternative as necessary.
- Detail panel shows selected node description and related capabilities from projection; selectable capabilities do not trigger computation.
- Use current design tokens; responsive viewBox, no clipping or overlapping labels, keyboard accessibility, readable light/dark theme. Use reduced-motion settings if animation is introduced; no necessary information conveyed by color alone.
- Integrate with existing workspace navigation; preserve all existing tabs and controls; avoid taking control of global Project state.
- Include test selectors through existing naming convention, a test fixture, and visual inspection on desktop/web.

Acceptance tests:
- ARCH-02-A: Architecture view opens through Kernel workspace.
- ARCH-02-B: all major conceptual layers and diagram links render from the registry; both kernels separately identifiable.
- ARCH-02-C: click/tap/keyboard selects node, updates inspector and active styling without executing a job.
- ARCH-02-D: layout remains readable at desktop and narrow width; diagram/list remain accessible; selected node visible.
- ARCH-02-E: existing Kernel workspace and capability panels retain behavior.
- ARCH-02-F: render and test actual web/desktop build as available; report unsupported or unexecuted platform qualification explicitly.

### MK-ARCH-03 — Hierarchical navigation, breadcrumbs and deep links

**Goal:** navigate architecture -> domain -> family -> capability -> inspector with stable identity.

Implementation:
- Add a typed navigation state containing architecture node ID, optional capability/family ID and selection history. Support Architecture and Capabilities sharing the selected canonical capability.
- Display breadcrumbs and Back/Up; preserve selected node while inspecting an operation. Filter capabilities within valid domain/provider scope and allow search across names/aliases/IDs.
- Implement deep-link serialization and parsing with stable IDs using an application-compatible navigation/query/fragment mechanism; avoid overwriting unrelated routes or Project state.
- Validate missing, renamed and invalid links. Fall back to safe default with explicit message when appropriate. Keep links URI-safe and no arbitrary executable inputs.
- Support keyboard navigation and focus restoration as appropriate, mobile/narrow stacking and repeatable browser reload behavior when supported by the host.
- Keep navigation state distinct from scientific document and project persistence.

Acceptance tests:
- ARCH-03-A: choose node, domain/family and operation; breadcrumbs show correct hierarchy and Up/Back restore prior selection.
- ARCH-03-B: graph and catalogue selection refer to the same capability ID.
- ARCH-03-C: deep-link round-trip preserves valid selection, survives reload for supported host, unknown links safely recover.
- ARCH-03-D: search/filter matching is deterministic, empty result explicit and typing does not execute.
- ARCH-03-E: unrelated route parameters and project state remain unchanged; keyboard/touch navigation works.
- ARCH-03-F: test navigation, serialization, invalid data and existing workspace regression.

### MK-ARCH-04 — Mathematical capability inspector

**Goal:** expose truthful details for individual actual registered capabilities.

Implementation:
- Add inspector view with domain/family, canonical ID, mathematical purpose, input/output contracts if catalogued, implementation references, platform/provider support, status and limitations, and declared evidence/test references.
- Populate from registry; where actual details are not present say not catalogued, not observed or unknown instead of guessing. Separate conceptual architecture description from actual capability.
- Use an explicit selection path and stable anchor. Display repository-relative paths as references; do not generate external source links unless safe and grounded. Distinguish implementation declared from actual test result.
- Add a clear example using actual available mathematical capability information (prefer continuous differential geometry if catalogued) and defer execution, theory/implementation explorer and cross-verification actions to later milestones unless already functional and correctly wired.
- Support scroll/keyboard navigation, long source paths, responsive detail layout and empty/unavailable status.
- Provide unit/component fixtures and test no side effects.

Acceptance tests:
- ARCH-04-A: select existing capability; its title/ID/status and available implementation/provider metadata equal the registry record.
- ARCH-04-B: absent metadata and unavailable/experimental/planned states render honestly, no claimed test PASS from path alone.
- ARCH-04-C: inspector changes when capability changes, back retains navigation context, deep link points to intended record.
- ARCH-04-D: large descriptions and long paths remain usable; no inert run/verify buttons.
- ARCH-04-E: tests assert no execution, backend mutation or document mutation from inspection.
- ARCH-04-F: existing code quality/tests, desktop web build and CI considered; status recorded by actual evidence.

### MK-ARCH-05 — Implementation and source-code explorer

**Goal:** reveal the code implementing each capability, with provenance.

Implementation:
- Introduce typed implementation references (package/module, repository-relative path, exported symbol/operation, provider adapter, optional pinned revision).
- Generate or validate path/symbol metadata where practicable at build/CI time; distinguish manually maintained descriptions from machine validated inventory.
- Show capability -> implementation -> adapter -> runtime as navigable chain. Display native and external alternatives separately.
- Provide safe links to source at actual revision; do not load arbitrary local files or external URLs through untrusted metadata.
- Show algorithm, mathematical contract, limitations and code example in compact inspector; later external source view must respect offline use.
- Add source generation/verification script if needed, reports and documentation for maintainers.

Acceptance tests:
- ARCH-05-A: every implemented reference resolves to expected file/symbol or is explicitly unvalidated.
- ARCH-05-B: a capability with multiple implementations lists distinct providers, not duplicated operations.
- ARCH-05-C: broken/unsafe paths rejected; source link encodes revision and path safely.
- ARCH-05-D: offline inspector functions; missing code metadata does not block navigation.
- ARCH-05-E: source references match a pinned repository fixture and no arbitrary file/network read.

### MK-ARCH-06 — Dynamic mathematical dependency graphs

**Goal:** inspect mathematical prerequisites and application implementation relationships.

Implementation:
- Introduce typed relations (requires mathematical prerequisite, invokes implementation, produces artifact, invalidates resource, uses provider, verifies outcome); do not infer dependencies from navigation.
- Read existing dependency/provenance graph when appropriate; add declared mathematical relations with reviewed origin metadata.
- Render graph with direct/transitive modes, depth/edge filters and selection. Provide accessible list, cycle/strongly connected group handling, disconnected cases and stable layout.
- Show why relation exists and evidence/metadata behind it. Link nodes to same inspector, preserving context.
- Support sphere metric -> inverse metric -> gradient/divergence -> Laplace–Beltrami as conceptual example, only mark actual relations when verified.
- Limit rendered nodes and provide expansion, avoid performance regression.

Acceptance tests:
- ARCH-06-A: direct/transitive traversal returns correct relation set and deterministic ordering.
- ARCH-06-B: cycles terminate, unresolved references diagnosed, unrelated navigation edges excluded.
- ARCH-06-C: filters and clicks update graph and inspector consistently.
- ARCH-06-D: large fixture respects bounded view; accessible list conveys same information.
- ARCH-06-E: example geometry dependencies match reviewed source metadata.

### MK-ARCH-07 — Backend capability discovery and comparison matrix

**Goal:** compare native and optional execution providers according to actual implementation and runtime support.

Implementation:
- Adapt existing registry, platform capabilities and broker discovery receipts; distinguish declared, discoverable, ready, unavailable, unsupported, unknown, license-required and observed execution.
- Build operation x provider matrix, filters by workbench/platform/exact vs numerical, and relevant version/limit metadata.
- Probe only explicitly or through existing safe runtime lifecycle. No hidden backend installation, license activation, remote execution or network call.
- Show availability age and receipt origin; invalid/stale receipt becomes unknown. Do not hard-code Wolfram/Sage availability on any host.
- Explain fallback eligibility, provider restrictions and routing policy; actual route remains broker authority.
- Handle multiple registered providers, CGAL/VTK separate, absent optional providers and offline behavior.

Acceptance tests:
- ARCH-07-A: known registry fixture maps providers without incorrect support claims.
- ARCH-07-B: mocked ready/unavailable/unknown receipts display distinct statuses, age and reason.
- ARCH-07-C: status changes update view without mutating static registry.
- ARCH-07-D: offline/no-worker case retains native catalogue; no hidden probes/execution.
- ARCH-07-E: unsupported platform and licensing states visible; existing broker tests pass.

### MK-ARCH-08 — Interactive scientific execution flow

**Goal:** make the computation lifecycle inspectable and reproducible.

Implementation:
- Adapt existing application command, job service, execution broker and receipt events to typed read-only flow nodes.
- Render request/assumptions -> command -> routing decision -> provider -> result -> validation; show real timestamps/durations only when captured by actual receipt.
- Add explicit example start/cancel controls using existing command/job path, input validation, resource limits and documented policy. Do not call provider directly from SVG node.
- Show pending/running/succeeded/failed/cancelled/inconclusive states, fallback reason and diagnostics. Redact secrets/personal environment details from receipts and logs.
- Provide result/artifact links, run ID and replay descriptor, and distinguish planned flow from recorded run.
- Support event filtering and bounded history view; handle stale/missing events safely.

Acceptance tests:
- ARCH-08-A: deterministic fake execution fixture follows correct command/broker/provider/result nodes.
- ARCH-08-B: real supported native example produces actual receipt and typed result through existing execution path.
- ARCH-08-C: failure, timeout, cancellation and unavailable provider do not appear succeeded.
- ARCH-08-D: route decision and provider result correspond to observed events; no secrets shown.
- ARCH-08-E: inspection alone is side-effect-free, explicit run/cancel works; history bounded.

### MK-ARCH-09 — Verification and scientific evidence explorer

**Goal:** show actual scientific qualification, not an implied confidence badge.

Implementation:
- Introduce evidence link contract with operation ID, implementation/provider version, revision, test ID, exact inputs/parameters, assumptions, precision/tolerance, output, observed result and date.
- Reuse existing scientific test artifacts / execution receipts; import reviewed CI or local evidence only with provenance.
- Distinguish test catalogued, not run, pass, fail, inconclusive, stale revision, skipped and unsupported; avoid counts derived from metadata alone.
- Display per-capability test references and actual outcomes; cross-provider exact/numerical comparison only with appropriate semantics and tolerances.
- Provide filtering by platform, commit, evidence type and date. Support accessible details and safe artifact links.
- Define verification policy for known examples (e.g. sphere/plane/torus), measure error and report limitations, not certification beyond tested domain.

Acceptance tests:
- ARCH-09-A: fixtures for all outcome statuses display correctly; test path alone never implies pass.
- ARCH-09-B: evidence with mismatched revision becomes stale, not current pass.
- ARCH-09-C: known exact/numerical reference comparisons show units/tolerances and outcomes correctly.
- ARCH-09-D: failed/inconclusive evidence remains visible, no automatic suppression.
- ARCH-09-E: receipt export/reload preserves source IDs and values; CI evidence cross-check.

### MK-ARCH-10 — Runnable examples and links to workbenches

**Goal:** move from understanding a capability to a reproducible experiment.

Implementation:
- Define versioned example manifests with inputs, assumptions, intended workbench, expected result and tolerance, and preferred provider policy.
- Validate examples against capability operation and existing public command contracts; no arbitrary script execution.
- Add explicit Run example action with options, warning/confirmation where needed, job progress, cancellation and typed results.
- Add Open in Graph/Surface/Geometry/Algebra/etc. through existing command/adapter/transfer interfaces. Preserve the source/result relationship and avoid overwriting active documents.
- Project persistence/reopen of result and provenance; use workbook or project links where supported.
- Include native examples (e.g. differentiable functions, sphere/torus, basic matrices, topology) and optional-provider examples only where actual support exists.

Acceptance tests:
- ARCH-10-A: example manifest validates; mismatched operation/input rejected without execution.
- ARCH-10-B: known native run matches expected reference and produces reproducibility evidence.
- ARCH-10-C: Open in workbench creates/links using existing contracts, does not overwrite unrelated document.
- ARCH-10-D: provider unavailable/failure handled; user may choose appropriate supported native fallback explicitly.
- ARCH-10-E: save/cold-reopen preserves result and references; web/desktop parity where implemented.

### MK-ARCH-11 — Integration with Theory, Surface Atlas and Workbook

**Goal:** connect conceptual explanation, interactive catalogue and scientific reproduction.

Implementation:
- Add typed theory links to reviewed Math3D handbook and public Surface Atlas examples. Validate destinations, offer offline local fallback or clear unavailable state.
- Preserve canonical example/capability identity; enable Atlas -> Open in Math3D -> capability/workbench, and reverse links where supported.
- Expose theory definitions, assumptions, derivation and references in context; avoid scraping or mirroring unlicensed material.
- Workbook integration: insert a structured mathematical result, input/assumptions, provider/receipt, evidence and links, not just a screenshot.
- Use existing project artifact/relationship and export contracts; check links and references on cold reopen and version mismatch.
- Provide examples of complete journeys, especially parameterized torus/sphere curvature and intrinsic operators.

Acceptance tests:
- ARCH-11-A: theory link routes to correct mathematical topic, missing links handled safely.
- ARCH-11-B: Atlas launch opens expected supported workbench/capability and preserves parameters.
- ARCH-11-C: Workbook records actual result/inputs/provenance; reopen retains links.
- ARCH-11-D: offline behavior deterministic; no hidden external dependency for explorer.
- ARCH-11-E: demonstrate complete surface-to-verification-to-workbook journey; evaluate platform limitations explicitly.

### MK-ARCH-12 — Desktop, web and reproducibility qualification

**Goal:** release-grade evidence and compatible delivery across target hosts.

Implementation:
- Document supported platform/features, schema versions, backend constraints and current limitations. Include accessibility, responsive and offline expectations.
- Run unit, integration, browser E2E and relevant native scientific tests on pinned commit. Qualify actual source-built and installed application separately (Windows installer, other platforms where supported).
- Test deep links, selection, capability status, provider absence, explicit execution, errors, project save/reopen, upgrade and recovery without silent loss.
- Verify reproducible examples against mathematical references and independent provider when actually available; save test IDs/artifacts and commit hash.
- Check keyboard navigation, focus, labels, dark/light themes, viewport widths and performance on large registry.
- Collect release evidence and CI statuses; no merge/release claim until required evidence confirmed; record deferred Android/CLI/installed qualification honestly.

Acceptance tests:
- ARCH-12-A: unit/integration/E2E pass on supported desktop/web builds with source commit pinned.
- ARCH-12-B: installer/cold-reopen/upgrade/recovery pass only when actually executed on installed candidate; source-build pass separate.
- ARCH-12-C: reproducibility artifact retains input, assumptions, output, provider/version, evidence and revision.
- ARCH-12-D: unavailable provider and offline cases remain usable; errors and limitations clear.
- ARCH-12-E: visual/accessibility inspection at target viewport and themes, no clipping/inert controls.
- ARCH-12-F: final evidence matrix separates verified, failed, unrun, unsupported and deferred; review and merge only after required gates.

## 7. Release sequence and review gates

| Milestone | Outcome | Gate |
| --- | --- | --- |
| MK-ARCH-01–04 | Living registry + architecture + hierarchy + individual inspector | Registry and UI tests, no false capabilities, no side effects |
| MK-ARCH-05–07 | Traceability, dependencies and provider discovery | Real source references, relationship validation, runtime receipt honesty |
| MK-ARCH-08–09 | Execution lifecycle and independent verification | Actual outcomes, limits, error handling, revision-bound evidence |
| MK-ARCH-10–11 | Reproducible examples across workbenches, Theory, Atlas, Workbook | Safe dispatch, project round-trip, sample journeys |
| MK-ARCH-12 | Release qualification | Evidence for source builds and installed application kept separate |

The strongest demonstration: from Architecture choose Mathematical Kernel -> Differential Geometry -> Intrinsic Operators -> individual operation; inspect actual implementation and assumptions; run a mathematically verified example using Native; optionally compare a separately available provider; open the result in Surface or Geometry; insert it with evidence into Workbook; save/reopen the project and confirm result, inputs, provenance and links remain intact. This is a target journey, not a completed feature claim.

## 8. Scope guardrails and acceptance reporting

For every commit publish the changed files, commit identity, exact test commands/results, known limitations, and unrun qualification. Reuse existing systems, preserve backwards compatibility and external provider optionality, keep graph details grounded in the registry, and never conflate implementation references with passing test evidence. Desktop, web, mobile and installed-app qualification are distinct. No automatic merge is implied by implementing the roadmap. Once the first four commits are reviewed, extend the same data model rather than building another parallel catalogue.

## Implementation checkpoint — MK-ARCH-08–10 (2026-12-16)

- **08:** capability-scoped Compute Center observation, exact operation-ID matching, bounded existing history, actual settled provider attempts, result ID when supplied, no inference of unseen command/verification stages. Explicit native example execution reuses the registered workflow worker with its validated schemas; termination on cancel, timeout, unmount or completion. It is not a broker dispatch. Raw transport errors are not displayed. Broker job cancellation stays with its owning workbench.
- **09:** local retained scientific run/evidence records show outcome, inputs, resolved parameters, output, operation/implementation identity, date and source reference. Independently declared numeric/structural references use absolute tolerance and report maximum absolute error. Clean checkout build SHA is embedded when Git identity is available; unknown revisions remain unbound and mismatched revisions stale. Catalogue paths alone never imply pass. CI import and cross-provider comparisons remain open.
- **10:** eight immutable-by-validation reviewed manifests: quadratic roots, Euclidean distance, polynomial derivative, modular inverse, tetrahedron Euler characteristic, plane, sphere and torus Gaussian curvature. All invoke existing native workflow bindings, with fixed small inputs and explicit run. Save creates fresh standalone workflow, experiment, typed run and evidence in the existing stores; the existing scientific-workflow event opens the retained input/checkpoint. No existing project document is overwritten. Direct materialization into domain scene documents, project-portable artifacts, optional provider examples and installed application acceptance remain future work; local storage is not project-file portability.
- Windows build compatibility: renamed the backend matrix model to avoid a case-insensitive module-resolution collision observed in Gallery Quality.
- Local verification: 66 tests passed across 14 targeted Vitest files (all eight native example comparisons and scientific-store round-trip included). Focused renderer/core TypeScript check performed. Browser acceptance spec added; full production build, CI and browser/desktop installed-app acceptance must be separately recorded against the final head.

## Implementation checkpoint — MK-ARCH-11–12 (2026-12-16)

### MK-ARCH-11 — Theory, Atlas, Workbook

- The capability inspector now has **Theory & Atlas**. Reviewed local definitions and assumptions are associated with allowlisted Surface Handbook paths. Other capabilities explicitly indicate that no reviewed topic is mapped; inspection performs no remote request.
- Parameterized sphere and torus links use the existing version-1 Atlas contract, including editable parameters, probe and K/H metric. A validated Atlas launch can open the capability directly, and the capability can produce a matching link to a new editable Surface in web Math3D. It does not silently replace the current scene or claim a same-window transfer.
- The surface capability uses the existing native Atlas sampler and independent analytical K/H reference. The intrinsic Laplace–Beltrami experiment uses the native mathematical kernel with an independently declared sphere reference.
- **Create evidence Workbook** creates a fresh Workbook containing visible structured values, inputs, assumptions, source, comparison and provenance, and a versioned canonical receipt. For Atlas grids the original source document, sampled fields, validity mask and analytical comparison are included. A sphere grid with excluded singular samples is reported as inconclusive, not globally verified.
- A retained MK-ARCH-10 example can be captured with its actual original typed result, not a reconstruction or screenshot. The receipt is self-contained after export and independent Project-package reopen; reading does not need the originating workflow store. Revision mismatch is historical/stale, and an unknown revision is unbound. The content hash detects accidental modification, not author authenticity.
- Workbook creation is standalone by design. Use the existing Project → Add Workbook action to adopt it into a Project; the resource format is unchanged. Direct automatic scene-to-Project relationship creation, a same-window editable Surface handoff and a public Atlas deployment are not part of this commit.

### MK-ARCH-12 — Qualification infrastructure

- The new Architecture Explorer Qualification workflow runs the 17-file scientific/renderer regression selection, full TypeScript, full source build, browser acceptance and Electron cold-relaunch acceptance on Windows. The source identity, event head, runner, build identity and machine-readable test reports are retained as artifacts, including on failure.
- Browser scenarios cover architecture navigation, URL restore, reviewed implementation/dependency metadata, optional-provider discovery honesty, native example/verification persistence, Atlas parameter preservation, explicit offline computation, Workbook handoff and narrow responsive layout. Electron scenario exercises native example and Workbook recovery from an independently relaunched application using the same temporary profile.
- Local scientific regression result: 80/80 tests in 17 files, including native examples, Atlas and intrinsic comparison, source/version rejection, tamper detection and direct Project-package round trip. Focused renderer/core and E2E TypeScript checks passed. Local development Chromium: four of six full scenarios passed; native roots and Atlas offline Workbook paths reached their persisted evidence assertions but the browser crashed during reload. Full local typecheck was stopped without a result. Full production-browser/Windows Electron acceptance is not established by unit tests, test discovery or the partial development-browser runs.
- See [Architecture Explorer qualification](../architecture-explorer-qualification.md) for the acceptance matrix, commands and remaining separate release gates. Do not equate the source-built CI job with installed Windows app acceptance or installer signing.
