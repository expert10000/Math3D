# Scientific Computation journey — design proposal

Date: 2026-12-11. Open **Scientific Computation** from the main Math3D navigation or from **Projects → Journeys → Open Scientific Computation**. The separate design preview remains available in Journeys.

Scientific Computation is a new general journey with its own dedicated flow as the central access point. The torus curvature investigation is its first operation template and first delivery example. Further operations use the same journey rather than acquiring a separate application shell for each problem.

Existing journeys, toolbars, navigation definitions and application behavior remain unchanged. Geometry's Stage/Flow/Task model and existing Surface/Mesh study headers supply reference patterns and reusable interfaces. They are not renamed or replaced by this design.

## Product structure

The journey has three levels:

1. **Scientific Computation:** a persistent investigation shell, its dedicated upper flow, source context and current run.
2. **Operation template:** the mathematical problem, input contract, executable operations, contextual tasks, output views and verification requirements. Torus curvature is the first template.
3. **Run:** the chosen inputs, source revisions, assumptions, arithmetic requirements, actual execution/provenance, outputs and evidence. A changed input creates a new run or invalidates affected work; it does not rewrite historical evidence.

The proposed common flow is **Set up → Compute → Explore → Verify → Record**. Compute includes exact derivation and numerical execution; Explore accommodates formulas, tables, curves, fields, meshes and graphs. Labels and subtasks follow the operation's meaning. The design does not impose the example Create/Place/Modify/Analyze/Report sequence or require artificial geometry/placement steps for a matrix or equation.

The dedicated upper flow stays visible when a task opens a contextual tool. Geometry, Surface, Mesh, CAS, Graphs and Workbook are workspaces reached from the journey. A workspace change retains the journey, operation template, source identity, current phase, task and evidence. It never becomes a new investigation implicitly. Local module navigation is subordinate to the active investigation and remains accessible.

## First screen and interactions

The header names Scientific Computation. An operation-template selector sits below the title; its default is **Torus curvature · first example**. The selected template supplies the source summary and operation-specific workspace actions. The first design shows future matrix and ODE examples to exercise the layout; those entries are explicitly marked as future design examples, not runnable product capabilities.

The upper flow is the main way to start, continue and revisit the investigation. Beneath it, the central workspace displays the selected mathematical result or source. The adjacent inspector contains the current task, compatible task choices, execution requirements, primary action, result state and expandable provenance.

Selecting a phase or browsing a task opens a view. It never starts computation or marks scientific work complete. Explicit Run, Cancel, Recompute, Apply or Record actions operate on the pinned source and validated input. The preview uses example data and labels simulated actions accordingly.

The module controls adapt to the operation. The torus recipe offers Geometry/Surface/Mesh; a matrix recipe offers CAS/Workbook; an ODE recipe can offer CAS/Graphs/Workbook. The journey's upper flow is retained for all of them. A future operation without a 3D result does not receive a meaningless torus scene or Mesh action.

Switching templates restores that template's own phase and task in the preview. In the application, every operation instance/run has its own versioned state, inputs and evidence; no result, completion state or cache entry is transferred from another template merely because both use the same phase names.

## Contextual templates

| Phase | Torus curvature — first delivery | Matrix eigenproblem — future | ODE initial-value problem — future |
| --- | --- | --- | --- |
| Set up | Surface, R/r, domain, units, orientation, assumptions | Matrix, coefficient domain, requested eigensystem | Equation, domain, initial/boundary conditions, arithmetic |
| Compute | Exact fundamental forms and curvature; declared sampling | Exact or precision-qualified eigensystem | Symbolic solution or precision/tolerance-qualified solver |
| Explore | K/H fields, formulas and optional source-linked mesh | Eigenvalue table, eigenvectors and suitable views | Solution formula, curve and numerical samples |
| Verify | Independent analytic reference, sampling convergence, seams/masks | Eigenpair residuals and applicable reconstruction checks | Equation residual, initial/boundary conditions, convergence where numerical |
| Record | Formulas, artifacts, evidence and portable project | Matrix, exact/numerical results and evidence | Equation/conditions, solution, samples and evidence |

The shared shell is designed once. Each template declares typed inputs, operation bindings, supported arithmetic, task dependencies, output adapters and validators. Initial implementation still qualifies only the torus recipe. Future examples do not imply arbitrary matrix/ODE support, new providers or broad mathematical qualification.

## Extension contract

Proposed definitions should be owned by the existing core/discovery contracts and an additive new journey adapter. Example identifiers are designs, not implemented interfaces:

```text
journey: scientific-computation
template: geometry.torus-curvature@1
operation: surface.differential-geometry.exact@1
run: unique immutable execution identity
```

Each template definition declares:

- A stable template ID/version, title, supported input domain and optional discovery examples.
- Input/source adapters and schemas, assumptions, units, coordinate conventions and exact/numeric requirements.
- Contextual phase/task definitions and explicit operation/workflow node references.
- Output kinds and registered view adapters: expressions, matrices/tables, curves, scalar/vector fields, meshes, graphs or documents.
- Verification requirements and validator references with mathematical domains, tolerances and evidence scope.
- Compatible workspace routes, artifact retention policy, explicit source dependencies and persistence/replay versions.
- Required provider capabilities, qualification and execution locality; provider availability is derived at runtime.

Reusable exact-value, job, result and provenance contracts belong to the computation platform, not a torus-specific UI state object. The template supplies mathematics and presentation bindings; the shared journey supplies navigation and investigation lifecycle. Backend selection and execution remain the responsibility of the existing broker and qualified operation adapters.

The first template can invoke several typed operations: define/derive, sample, validate and retain. Future multi-step recipes use the existing scientific DAG planner. The flow remains navigation over that execution graph, not a second scheduler or a replacement workflow engine.

Unsupported result kinds retain a typed, inspectable record with an explicit unavailable view. Do not silently coerce exact output to floating point, show a generic 3D scene for every result, or treat returned executable expressions as project code.

## Source identity, evidence and recovery

The run retains source document/object identity, revision, structural hash/generation, template and operation versions, canonical input/assumptions hash, precision/tolerance, actual backend/version, routing decision, attempts and artifact hashes. Completion requires current evidence for the exact run, task and declared domain.

Analytic surfaces and derived meshes are separate source-linked representations. Optional Mesh work preserves live/snapshot/detached semantics and correspondence; a discretized mesh is not proof of an analytic formula. Changes to R/r, assumptions, coefficient domain, equation conditions or other upstream inputs invalidate the affected dependent tasks and outputs.

Cancellation, timeout, failed validation, blocked authorization, missing input and stale output remain distinguishable. They cannot unlock scientific completion. Saved projects restore the journey's context and validated historical artifacts with no engine, while live recomputation and strict replay report their actual requirements. Opening a project does not execute code.

## Code alignment

The roadmap contains the full inspected source map. The key existing interfaces are:

- `packages/core/src/scientificCapabilityRegistry.ts`, `platformDiscovery.ts`, `scientificCapabilityInventory.ts`: operation contracts, host bindings and scoped maturity/evidence.
- `packages/core/src/scientificJobs.ts`; `packages/kernel/src/scientificJobService.ts`, `scientificExecutionBroker.ts`: source-bound execution, limits, cancellation, protocol guards and routing.
- `packages/core/src/scientificWorkflow.ts`, `scientificWorkflowRecords.ts`: execution graph and stored runs.
- `renderer/src/journeys/journeyTreeDefinition.ts`, `GeometryJourneyNavbar.tsx`, `SurfaceMeshReviewJourney.tsx`, `CatenoidJourneyWorkflow.tsx`: navigation/header patterns, kept compatible and unchanged in this design commit.
- Existing Surface curvature/reference operations and Surface/Mesh handoff contracts: first-template computation/view adapters, with a new exact symbolic descriptor where semantics differ.

The in-app workspace keeps one dedicated flow above the native Surface and Mesh viewers. Set up starts with R = 3 and r = 1. Enter whole-number radii in model units with 1 ≤ r < R ≤ 10 and choose **Apply radii** to create a new source revision. The equations, both viewers, Compute and Verify use the applied radii. Switching through the journey controls or through the main Surfaces and Mesh buttons retains the selected phase. Compute checks the local Wolfram kernel and offers installation and activation help. **Run with Wolfram** runs the exact operation in the desktop development build. Explore colors both views using the same returned samples. Verify compares the outer and inner Gaussian curvature, total Gaussian curvature, and surface area with independent analytic values. All 24 rings must also pass the analytic checks. The latest verified result for the current revision stays visible through retries and cancellation. Applying new radii cancels any in-flight run and withholds its reply from the new revision. Record lets you inspect and export the latest successful run from each of up to ten recent verified revisions. The applied radii and those runs are saved on this device when storage is available. JSON contains the formulas, source revision and fingerprint, engine version, UTC timestamp and verification scope. CSV contains the curvature rings, radii, source revision, fingerprint and run ID. Record can save a named Project snapshot with the current source and the retained verified runs. Opening it from Projects restores the pinned source and its evidence without a Wolfram request. Changes to a reopened investigation can be saved as a new Project. Additional operation templates are planned.

The torus operation uses the trusted script at `wolfram/torus-curvature.wls`. Install and activate [Wolfram Engine for Developers](https://support.wolfram.com/46069) or use an existing licensed installation. Math3D discovers WolframScript through `PATH` or its standard Windows location. Set `MATH3D_WOLFRAMSCRIPT` to an absolute executable path for a custom installation. A fresh, bounded local invocation runs each job. Test an activated installation with `$env:MATH3D_TEST_WOLFRAM_LIVE='1'` and `npx playwright test tests/e2e/scientific-computation-wolfram.spec.ts`. The desktop test runs both R = 3, r = 1 and R = 3, r = 2. Separate IPC fixtures cover UI integration, invalid responses, and a delayed reply after a radius edit.

Explore shows a curvature profile over the tube angle with a linked ring on the torus. It starts with the analytic reference and switches to Wolfram samples when a verified run is available. **Open in Surfaces** seeds the native curvature tools with the same parametric equations and selected angle. **Open in Mesh** opens the journey tessellation in Mesh Analyze. The journey flow stays above the native working copy. Returning restores the previous editor and keeps the selected phase and ring.

## Delivery and acceptance

1. Refine the general dedicated flow and first torus template in the interactive design.
2. Define the general investigation/template/run contracts and exact-value/provider interfaces. Exercise their schemas against torus and illustrative matrix/ODE data without advertising future execution.
3. Implement and qualify the Wolfram-backed torus recipe through existing scientific infrastructure.
4. Verify native display, parameter invalidation, explicit replay, Workbook/project retention and engine-free cold reopen.
5. Add each further operation only after its adapters, domain-specific validation and persistence are independently qualified.

Design checks require operation-template switching to update inputs/tasks/views/checks without losing the dedicated upper flow; workspace switching must retain the selected operation/source/phase; per-template progress must remain separate; non-geometric examples must not retain torus-specific fields or controls. Check keyboard access and 320px/narrow layouts.

Production acceptance additionally requires the roadmap's real-kernel, exact-value, isolation/recovery, mathematical reference, installed-app and licensing gates. Passing prototype navigation checks is not scientific or application qualification.

## Preview and roadmap

[Open the standalone design preview](design/scientific-computation-journey.html). Its template selector includes the first torus example and two explicitly future examples. All outputs are illustrative; it makes no engine/API calls.

[Wolfram-first roadmap, revision 4](roadmaps/Math3D_Wolfram_First_Multi_Backend_Roadmap_v4.md) retains the broad Wolfram-first scope and dependency-ordered torus-first delivery plan.
