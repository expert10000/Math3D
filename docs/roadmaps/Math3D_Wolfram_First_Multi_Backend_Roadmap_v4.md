# Math3D 2.1+ — Wolfram-First and Multi-Backend Scientific Computing Roadmap

**Date:** 2026-12-11
**Status:** Proposed development roadmap; no implementation or runtime qualification claimed
**Target repository:** `expert10000/Math3D`
**Development principle:** Wolfram first for the new mathematical capabilities; backend-neutral orchestration from the foundation, followed by incremental qualification of existing and additional providers.
**Revision:** 4 — general Scientific Computation journey with its own dedicated central flow; torus curvature is the first operation template, not the journey architecture. Existing journeys unchanged; broad Wolfram-first coverage retained.
**Source review:** 2026-12-11, repository HEAD `398936a2a54a03102c41ac2c27236124f01817a3`; static source inspection, no application/kernel/test qualification performed.
**Backlog:** Section 12 is authoritative. Former W/R IDs are historical aliases in section 16.8. Saved as a new repository revision 4 document; original v2/v3 documents are preserved. Journey labels/layout below are design proposals, not application changes.

## 1. Vision and decision

Math3D should become an interactive computational mathematics application that combines the extensive mathematical capabilities of Wolfram Engine with its own native 3D scene, geometry tools, scientific workflows, workbook, theory resources and project persistence.

The initial implementation is deliberately **Wolfram-first**, not an attempt to implement every backend simultaneously. Math3D nevertheless owns a backend-neutral operation contract and a minimal deterministic computation router from the foundation. The long-term architecture is a unified multi-backend scientific computing platform. Wolfram Language is the primary language for new advanced symbolic and numerical mathematical operations. Python is initially the bridge and orchestration layer, not a competing symbolic implementation. Existing Math3D functionality, Python/VTK workers, rendering and mesh operations remain intact. No existing capability should be removed merely because Wolfram has a similar function.

The goal is a broad Wolfram capability platform, not a one-off calculator or a narrow curvature plugin. The user should be able to discover a mathematical function, run it, understand the output, transform appropriate results into editable scene objects, and preserve the entire computation in a project or workbook.

**First delivery milestone, accessed through Scientific Computation with the torus template:** open a torus from the Curvature Atlas or create it in Geometry; derive exact differential-geometric properties using Wolfram Engine; display formulas and a colored 3D curvature map; change a parameter; recompute; inspect provenance; save, close and reopen the project with its mathematical dependencies preserved.

## 2. Scope and constraints

### 2.1 Wolfram-first scope

- Start with a local, persistent Wolfram kernel on Windows and a native Wolfram Language package owned by Math3D.
- Create a general Scientific Computation journey with its own dedicated flow as the central access point. Deliver torus curvature as the first typed operation template; design shared investigation/template/run contracts for other operations without advertising them as qualified. Preserve existing journeys/toolbars; broaden the Lab after the first saved study.
- Implement reusable mathematical operation families, then progressively expose them inside every appropriate existing workbench.
- Support exact symbolic expressions, arbitrary-precision numerical data, structured results, graphics, sampled fields, mesh data, graphs and mathematical documents.
- Add controlled raw Wolfram Language evaluation for trusted local development; do not expose it to untrusted projects, plugins or remote users.
- Reuse and compatibly extend existing scientific contracts, registries, execution broker, scientific workflows and native scene lifecycle through a new additive journey adapter. Preserve existing Geometry Journey definitions and behavior. Add provider bindings and semantic eligibility without a second scheduler, router, catalog or workflow engine. General selection UI and cross-engine comparison follow torus qualification.
- Discover capabilities broadly; qualify each individual operation before labeling it supported. "All from Wolfram first" is an architectural direction, not an assertion that every Wolfram function is appropriate or immediately available in Math3D.

### 2.2 Licensing — hard gate, not a later cleanup

Wolfram Engine Community Edition is proprietary and intended for software development, testing and demonstrations. It does not authorize ordinary end-user production deployment even when the product is free or open source. Free Engine binaries cannot be redistributed. A separately authorized license or a special open-source arrangement is required for public production integration. A user-supplied installation is not by itself evidence of such permission.

Official references (checked 2026-12-11):

- [Wolfram Engine and installation](https://www.wolfram.com/engine/)
- [Wolfram licensing FAQ](https://www.wolfram.com/engine/faq/)
- [Developer license acquisition](https://www.wolfram.com/engine/free-license/)
- [Python client documentation](https://reference.wolfram.com/language/WolframClientForPython/docpages/intro.html)
- [WolframScript documentation](https://reference.wolfram.com/language/workflow/InstallWolframScript.html)
- [Wolfram Language documentation](https://reference.wolfram.com/language/)

Development actions:

1. Activate the developer engine on authorized development systems.
2. Contact Wolfram Research (`wolframengine@wolfram.com`) about open-source eligibility, optional integration with separately licensed user installations, production deployment, distribution, server execution and scientific output rights.
3. Determine permitted uses for desktop, web, Docker, research outputs, teaching and automated CI separately. Do not assume the developer license permits producing organizational scientific papers or operational reports.
4. Record applicable license terms or written approval, permitted deployment scope and evidence in an internal license decision record. Never store activation keys in Git, logs, project files or installer images.
5. Keep Wolfram functionality disabled for ordinary production users until the permitted licensing route is recorded and release policy is implemented. A UI license selector is not a substitute for licensing.

Record distinct licensing routes: developer prototyping; applicable Mathematica/Wolfram|One or organizational site-license rights, subject to their terms; a project-specific open-source arrangement; and production/server/distribution agreements. Existing applicable rights may authorize a use without special project approval. Successful activation alone does not establish the scope of those rights.

Existing Math3D releases must remain independently usable. Public release of the existing app must not be blocked by the optional experimental Wolfram integration. No Free Engine binaries in the Windows installer, Linux package, Android package or public Docker image.

### 2.3 General Scientific Computation journey: the central access point

**Product decision:** create a new **Scientific Computation** journey with its own dedicated flow. **Torus curvature is its first operation template and first delivered example.** The shared journey must support other mathematical operations through typed templates and adapters, rather than hard-code torus source, curvature fields, Geometry routes or a Wolfram console into the navigation shell. Existing journeys, toolbar layouts, default labels and recipes stay unchanged.

[Scientific Computation design specification](../scientific-computation-journey-design.md) and its [interactive preview](../design/scientific-computation-journey.html) describe the current design. All prototype data is illustrative; future matrix/ODE examples are not claims of implemented scientific capability.

The design has three versioned identities: a general journey, an operation template, and an execution run. The journey owns the dedicated flow, current investigation, phase/task navigation and module handoff context. A template defines typed mathematical inputs, tasks, operation/workflow bindings, result views, validators and persistence requirements. A run records actual source versions, inputs/assumptions, requirements, execution/provenance, results and evidence.

**Proposed shared flow:** **Set up → Compute → Explore → Verify → Record**. Compute covers exact derivation or numerical execution; Explore can show expressions, matrices/tables, curves, fields, meshes, graphs or documents. Contextual subtasks and labels follow the selected operation; do not force geometry creation/placement or a 3D preview into non-geometric work. A parameter/source edit loops back to the affected computation and verification tasks. These labels are design proposals, not a universal mandated lifecycle or changes to existing toolbars.

| Phase | General responsibility | First template: torus curvature |
|---|---|---|
| Set up | Select operation/source, typed parameters, assumptions, domain, units and arithmetic | R/r, regular periodic surface, outward orientation, real parameters |
| Compute | Explicitly execute qualified typed operations, with progress/cancel and real provenance | Wolfram I/II/S/K/H/area density; separate declared sampling |
| Explore | Use result-type-specific inspectors and compatible workspace views | Exact formulas and native K/H fields; optional derived mesh |
| Verify | Apply operation-specific references, residuals, convergence or invariants | Independent analytic reference, sampled error, masks/seams/units |
| Record | Retain inputs, outputs, evidence and investigation context; explicit replay | Workbook/project with exact formulas, artifacts and engine-free cold reopen |

Keep the journey's upper flow, selected operation, source and active phase/task when moving between compatible tools. Torus can use Geometry/Surface/Mesh; a matrix template can use CAS/Workbook; an ODE template can use CAS/Graphs/Workbook. Local module controls sit beneath the dedicated flow. Module switches do not reset the investigation or implicitly create a new source/run. Mesh is optional for the torus recipe; analytic/discrete and live/snapshot/detached representations keep separate identities and lineage.

The shared template contract declares stable ID/version, input schemas/adapters, typed operation bindings and dependencies, assumptions/precision, output kinds/view adapters, validators/tolerances/evidence, workspace routes, provider eligibility and retention/replay versions. Add a future operation by registering/qualifying those adapters, not by cloning the journey shell. Unsupported output views retain a typed inspectable record; no implicit exact-to-float coercion or generic 3D substitute.

The first implementation still qualifies the complete torus recipe only. Matrix eigensystem and ODE examples in the design exercise extensibility without expanding the first release gate. Each future operation requires its own supported domain, real execution, reference/failure, UI and persistence evidence.

Reusable observed boundaries include Geometry's Stage/Flow/Task and source-bound progress, Surface/Mesh study header-host patterns, typed scientific workflows, the execution broker, and existing source/artifact relations. `App.tsx` currently limits the Geometry strip to Geometry mode; persistent navigation for the new journey requires its own host/controller. Do not claim the existing strip already implements this design or mutate its definitions as a prerequisite.

Proposed additions are a general `ScientificComputationJourney` definition/controller/view, versioned operation-template definitions (torus first), and a task-to-execution/evidence adapter. The adapter binds task/operation/workflow IDs, source document/object/revision/hash/generation, template/run IDs and artifact/evidence references. The existing DAG/broker execute work; the flow is not another scheduler.

Completion requires current evidence for the exact operation/run/source/domain and provider-qualified implementation. Existing Geometry source-ID/result-kind/current checks are reference patterns, not sufficient exact-operation qualification. Numerical output cannot satisfy exact derivation; visiting/reviewing a task or displaying a picture cannot substitute for verified computation. Template instances keep independent inputs, progress, evidence and cache identity.

Begin with the general dedicated-flow design and torus template. Use explicit Run/Cancel/Recompute/Record, honest missing-runtime/policy states and engine-free historical viewing. Browsing/Next does not execute work. Preserve keyboard access and narrow layouts; existing journeys remain unchanged.

### 2.4 One state model, separate dimensions

These are proposed additions/projections onto existing contracts, not implemented enums. Use them consistently in the new journey, diagnostics, Capabilities and the later Backend Manager.

| Dimension | Representation / rule |
|---|---|
| Runtime health | `not-installed`, `not-configured`, `starting`, `ready`, `degraded`, `unavailable`, `error`; measured probes project onto the broker’s existing available/unavailable snapshot |
| Activation | `unknown`, `required`, `active`; separate from deployment rights |
| Authorization | `unknown`, `development-only`, `permitted`, `blocked`, with environment/use scope and policy evidence |
| Provider-operation qualification | `catalogued`, `experimental`, `reference-verified`, `integrated`, `release-approved`, `unsupported`, with scoped evidence |
| Scientific maturity | Existing evidence-derived C0–C5 from `scientificCapabilityInventory.ts`; extend provider/version/domain scoping before multi-provider claims |
| Job lifecycle | Existing scientific-job/broker events/outcomes; Busy is derived from active work |
| Journey task progress | Existing ready/needs-source/reviewed/current/stale/unavailable presentation, extended through the explicit evidence adapter; never inferred from runtime readiness |

Missing packages, network requirements and unsupported input domains are structured reasons. Eligibility is evaluated for the requested environment: reference-verified experimental work may run under an authorized development policy; production also needs release and licensing gates. Aggregate maturity or successful activation does not override these filters.

## 3. Architecture

```mermaid
flowchart TD
    J["Scientific Computation: dedicated persistent flow"] --> A["Explicit task-to-operation / evidence adapter"]
    UI["Existing Surface / Capabilities panels; broader Lab later"] --> D["Existing capability / discovery descriptors"]
    A --> D
    D --> JOB["Existing scientific job contract and service"]
    JOB --> P["Added semantic, license, qualification and locality policy"]
    P --> B["Existing ScientificExecutionBroker"]
    WF["Existing scientific workflow planner"] --> D
    B --> W["New managed Wolfram backend / Python worker"]
    B --> O["Existing backend interface; routes opt in individually"]
    W --> WL["Math3D Wolfram package / local kernel"]
    WL --> R["Validated exact results and sampled artifacts"]
    O --> R
    R --> S["Existing native Surface / Geometry scene layers"]
    R --> STORE["Existing project / dependencies / Workbook"]
    R --> A
```

The broker and DAG interfaces already exist; this does not claim all legacy workers have migrated. The new journey owns the guided investigation, while the broker owns execution; existing Geometry journeys remain unchanged. Native rendering is retained; VTK/CGAL are optional where a qualified operation needs them.

### 3.1 Responsibilities

| Layer | Responsibility |
|---|---|
| New journey UI | Dedicated central flow, source-bound tasks and evidence progress; tools open beneath a persistent investigation context |
| Capability registry | Operation IDs, schemas, examples, version requirements, optional packages, supported output types |
| Request/job layer | Validated requests, scheduling, cancellation, timeouts, resource bounds, errors |
| Existing execution broker + eligibility policy | Add semantic eligibility and decision provenance; retain broker cancellation, deadlines, attempts and deterministic selection |
| Backend manager | Discover configured providers, runtime health, licenses, capabilities and evidence of qualification |
| Python adapter | Local kernel discovery, persistent sessions, request conversion, WXF handling, result validation, restart |
| Wolfram package | Mathematical algorithms and structured results; Wolfram-native computation wherever appropriate |
| Math3D scene bridge | Converts validated curves, meshes, graphs and sampled fields into the established scene contract |
| Workbook and project | Exact results, assumptions, generated formulas, dependencies, versioned provenance and snapshots |
| DevShell | Installation, diagnostics, authorized activation workflow and controlled developer tests |

Keep raw Wolfram constructs out of the main UI-to-worker transport. Use typed operations and an explicit representation for symbolic expressions. Use one serialized managed session within a project, with job-local evaluation and explicit settings. Restart on project switch, interruption or uncertain cleanup; section 11.1 defines required isolation fixtures. Session pools, parallel kernels and remote services are later optimizations subject to licensing and resource tests.

### 3.2 Inspected integration map: extend existing code

These source boundaries were inspected or located at the recorded HEAD. Their presence does not prove Wolfram support, current host availability or passing runtime tests.

| Existing source | Observed responsibility | Planned extension / boundary |
|---|---|---|
| `renderer/src/journeys/definitions/geometry-navigation.v2.json`; `renderer/src/journeys/journeyTreeDefinition.ts` | Strict Stage/Flow/Task navigation and guided recipes | Reference model for a new sibling definition; existing tree/recipes unchanged; explicit adapter instead of hidden executable fields |
| `renderer/src/components/GeometryJourneyNavbar.tsx`, `GeometryJourneyTemplates.tsx`; `renderer/src/App.tsx` | Geometry toolbar, guided progress, template preview/apply and host wiring | Reference navigation/template primitives; new dedicated entry/view instead of changing the existing toolbar |
| `renderer/src/geometry/geometryJourney.ts`, `geometryStudy.ts` | Source-bound state, evidence/action completion, template capture and study persistence | Reuse source-bound principles in the new journey’s own evidence/run controller; existing state retained |
| `packages/core/src/workerOperationRegistry.ts` | Backend-neutral intent IDs and legacy mappings | Preserve existing IDs; new IDs only for new semantics |
| `packages/core/src/scientificCapabilityRegistry.ts`; `platformDiscovery.ts` | Single implementation ID per operation, complete/partial descriptors, host binding checks and registry kinds | Add versioned provider bindings with a compatibility default; exact descriptor and scoped availability |
| `packages/core/src/scientificCapabilityInventory.ts` | Evidence-derived C0–C5 and current-object applicability | Scope new evidence to operation/provider/version/domain; native evidence does not qualify Wolfram |
| `packages/core/src/scientificJobs.ts`; `packages/kernel/src/scientificJobService.ts` | Source-generation envelopes, resource limits, execution, progress, cancellation and stale handling | Reuse lifecycle; put typed symbolic data in versioned operation payload/output |
| `packages/kernel/src/scientificExecutionBroker.ts` | Discovery, deterministic preferences/priority/ID selection, retries/fallback, deadlines, cancellation and protocol guards | Implement `ScientificExecutionBackend`; extend hard eligibility and decision provenance without another router |
| `renderer/src/scientificOperationBindings.ts` | Verified UI/server operation bindings | Broker-backed async binding only on configured and qualified hosts |
| `renderer/src/surfaceAnalysis/parametricCurvatureOperation.ts`, `analyticCurvatureOperation.ts`, `surfaceCurvatureOperation.ts` | Numerical differentiation, matching-preset reference and sampled-field processing | Preserve existing semantics; exact symbolic derivation needs its own descriptor |
| `renderer/src/geometry/exactSurfaceAnalysis.ts` | Independent analytic references and positive outward-convex curvature convention | Preserve existing torus R=2/r=0.7; add a separate or parameterized R=3/r=1 fixture |
| `renderer/src/surfaceAnalysis/contracts.ts`, `surfaceScientificResult.ts`, `surfaceDocumentAdapter.ts`, `surfaceResultLayers.ts` | Canonical source/revision, curvature payloads, retained results and native layers | Explicit Geometry/Surface identity bridge, validated K/H adapter and linked symbolic artifacts |
| `packages/kernel/src/dependencyGraph.ts`, `artifactRegistry.ts`, `m3dResourceStore.ts` | Dependencies, artifact lifecycle and binary storage | Exact-result/artifact metadata and portable retention, using existing ownership |
| `packages/core/src/scientificWorkflow.ts`, `scientificWorkflowRecords.ts`; `renderer/src/scientificWorkflowStorage.ts` | Typed DAGs, targeted execution, cache reuse and saved definitions/runs | Torus recipe and task adapter first; version provider/provenance records and portable project retention |
| `renderer/src/components/SurfaceMeshReviewJourney.tsx`, `CatenoidJourneyWorkflow.tsx`; `renderer/src/surfaceAnalysis/surfaceMeshHandoff.ts`, `surfaceMeshKernelHandoff.ts` | Existing study/subflow header host and source-linked Surface/Mesh handoff | Reuse compatible components/relations for the new persistent cross-module flow; do not replace existing studies |
| `renderer/src/components/ScientificCapabilitiesPanel.tsx`, `ScientificWorkflowEditor.tsx`; `renderer/src/scientificWorkspaceObjectAdapters.ts` | Discovery/forms/workflow UI and explicit object adapters | Supporting inspector/reusable execution view; broad Lab follows new Scientific Computation journey |
| `src/main/python/pythonWorker.ts`, `workerRuntimePolicy.ts`, `workerRuntimeAvailability.ts`, `pythonWorkerDiagnostics.ts`; `python/worker/worker_impl.py` | Worker lifecycle, admission/restart, availability and diagnostics | Reuse conventions; optional separate Wolfram worker/kernel failure boundary |
| `services/scientific-api`; `packages/api-client/src/scientificOperations.ts`; `integrations/python/scientific_operations.py` | Existing loopback operation/workflow API and clients | Reuse endpoints and binding validation; do not advertise Wolfram on unconfigured hosts |
| `packages/core/src/mathExpressionRealAst.ts`, `complexExpressionAst.ts`, `mathExpressionService.ts` | Bounded expression infrastructure | Reuse compatible parsing/limits; current real AST has JS numeric values and is not an exact arbitrary-precision CAS format |

Registered capability, host execution, current-object compatibility and scientific qualification remain distinct. Broker availability does not mean every legacy route has migrated. Existing local workflow storage is not proof of portable project evidence or strict replay. Journey navigation/templates are not yet an automatic binding to arbitrary scientific workflow nodes.

### 3.3 Proposed additions and schema ownership

Place shared value/provider contracts beside `packages/core/src` scientific contracts, eligibility/backend integration beside `packages/kernel/src/scientificExecutionBroker.ts`, and desktop management beside `src/main/python`. Proposed new `python/worker/wolfram/` modules and `wolfram/Math3D.wl` plus operation/test subdirectories are not existing files. Keep the Wolfram client optional for current Python/VTK workers and app builds. Create only operation families needed by each delivery.

Use proposed `docs/wolfram/` for architecture/license/runtime/acceptance records. Avoid a parallel `contracts/computation/` authority: validators, descriptors, API clients and generated docs must share existing contract ownership or an explicit generation path. The discovery validator supports a limited JSON Schema subset; recursive symbolic data needs a bounded typed validator and tested descriptor representation.

Preserve strict job/broker/scene contracts, Geometry navigation v2, Geometry Journey v1 and existing workflow/run versions. Add fields only through an explicit version/migration or operation-specific payload/sidecar. Do not silently extend scene v1, navigation trees or broker snapshots.

## 4. Installation and first development experiment

On an authorized Windows development machine:

```powershell
winget install WolframEngine
# Reopen PowerShell if PATH was changed by installation.
Get-Command wolframscript
wolframscript --version
# First execution may prompt for Wolfram account activation.
wolframscript -code '$Version'
wolframscript -code 'Integrate[Sin[x]^2,x]'
python -m pip install wolframclient
```

Download/activate via official Wolfram channels if package installation fails. Use the organization's chosen Python virtual environment and pin a compatible client version after testing. Do not automate account credentials. Check whether particular operations require additional downloaded resources or external services; local execution does not guarantee every Wolfram capability works offline.

Minimal development-only test:

```python
from wolframclient.evaluation import WolframLanguageSession
from wolframclient.language import wl, wlexpr

# Use a configured kernel executable path if autodiscovery fails.
with WolframLanguageSession() as session:
    print(session.evaluate(wl.Plus(2, 2)))
    # Trusted literal only, never directly interpolate user input.
    print(session.evaluate(wlexpr("Integrate[Sin[x]^2,x]")))
```

Expected exact results: `4` and an expression mathematically equivalent to `x/2 - Sin[2 x]/4`. The code is illustrative and has not been executed against a licensed engine for this roadmap.

Start with existing worker diagnostics: kernel path, actual engine/client versions, probe evidence, activation, scoped authorization, active job, elapsed time, measurable memory and last error. Use section 2.4’s separate state dimensions consistently. A broad Backend Manager follows the torus milestone; successful launch never establishes deployment permission.

## 5. Capability catalog — broad Wolfram-first vision, incremental delivery

The full catalog remains the Wolfram-first program. Broad discovery metadata may be added early, but catalog completeness and other family implementations do not gate the first Geometry torus journey. Each group below is a proposed integration family. Listed functions are candidate Wolfram Language building blocks, not a guarantee of a complete domain implementation. Check the installed kernel version, packages, algorithm assumptions and license before marking support.

| Family | Candidate Wolfram operations | Math3D output / interaction |
|---|---|---|
| Expressions and simplification | `Simplify`, `FullSimplify`, `Expand`, `Factor`, `Together`, `Apart`, `Reduce` | Exact expressions, conditions, steps authored by Math3D |
| Calculus | `D`, `Integrate`, `Limit`, `Series`, `Sum`, `Product` | Formula panel, function plot, series and convergence explorer |
| Equation systems | `Solve`, `Reduce`, `FindRoot`, `NSolve` | Solution sets, intersections, roots, parameter branches |
| Linear algebra | `Eigensystem`, `NullSpace`, `MatrixRank`, `LinearSolve`, `SingularValueDecomposition`, `JordanDecomposition` | Matrices, basis vectors, transformations, eigenstructure |
| Vector calculus | `Grad`, `Div`, `Curl`, `Laplacian`, `JacobianMatrix` where available or derivatives | Vector fields, streamlines, scalar potential, flux |
| Differential geometry | `D`, `Cross`, `Dot`, `Det`, `Inverse`, `Eigenvalues`; Math3D Wolfram package for geometric tensors | Fundamental forms, normals, principal curvature, geodesics, curvature maps |
| Curves and surfaces | `ParametricPlot`, `ParametricPlot3D`, `ContourPlot3D`, `RegionMeasure`, `RegionDistance` | Curves, parametric surfaces, level sets, local frames, intersections |
| Computational geometry | `ConvexHullMesh`, `DelaunayMesh`, `VoronoiMesh`, `RegionIntersection`, `RegionUnion` | Meshes, region boundaries, spatial decomposition |
| Algebra | `PolynomialReduce`, `GroebnerBasis`, `Resultant`, `Factor` | Ideals, elimination, polynomial systems, varieties |
| Number theory | `Prime`, `FactorInteger`, `PowerMod`, `EulerPhi`, `MoebiusMu`, `MultiplicativeOrder` | Arithmetic explorer, modular residues, sequences, factor tables |
| Graph theory | `Graph`, `FindShortestPath`, `ConnectedComponents`, `AdjacencyMatrix`, `GraphDistance`, `FindGraphCommunities` | Graph scene, paths, connectivity, adjacency and Laplacian matrices |
| Topology | `SimplicialComplex` where supported, mesh incidence, boundary matrices, `SmithDecomposition` | Open-set explorer, finite complexes, connected components, homology for supported inputs |
| ODE and PDE | `DSolve`, `NDSolve`, `NDSolveValue`, `ParametricNDSolveValue` | Phase portraits, solution curves, time-dependent fields |
| Complex analysis | `Residue`, `Series`, `ComplexExpand`, `Re`, `Im` | Domain coloring, singularities, conformal maps |
| Optimization | `Minimize`, `Maximize`, `NMinimize`, `FindMinimum`, `LinearOptimization` | Objective surface, constraints, minima and maxima |
| Probability and statistics | `Probability`, `Expectation`, `CDF`, `PDF`, `RandomVariate`, `Mean`, `Variance`, `Fit` | Distributions, sampling, fitting, statistical tables |
| Numerical analysis | `N`, `NIntegrate`, `Interpolation`, `FindRoot` | Precision control, error and convergence charts |
| Signals and transforms | `Fourier`, `FourierTransform`, `LaplaceTransform`, `InverseLaplaceTransform` | Signals, spectra, filter and transform explorer |
| Quantum and mathematical physics | `Eigensystem`, `MatrixExp`, `NDSolveValue`, tensor and matrix operations | Hamiltonians, eigenstates, wavefunctions, probability density, time evolution |
| Discrete mathematics | `Permutations`, `Subsets`, `Binomial`, recurrence and combinatorial functions | Combinatorial structures, recurrence graphs, finite state models |
| Data and scientific visualization | `Dataset`, `Association`, `ListPlot`, `ListLinePlot`, `ListDensityPlot` | Data import, typed tables, charts and analysis artifacts |

Advanced number fields, Galois groups, tensor algebra, persistent homology, quantum circuits, specialized scientific models, curated data and external paclets require separate capability discovery. Do not promise parity with dedicated tools such as SageMath or specialized topology libraries. If the kernel lacks a capability, implement it in the Wolfram package when reasonable or explicitly mark it unsupported. New alternative-provider implementations are not required for the initial Wolfram capability program. Preserve existing integrations and register qualified alternatives incrementally in the router extension.

### Capability status model

Reuse existing capability `catalogued`/`operation-registered` status, complete/partial descriptors, host availability and evidence-derived C0–C5 maturity. Do not add a competing maturity lifecycle. Provider-operation qualification follows section 2.4, with separately recorded reference, UI, persistence and release evidence. A native C4 operation does not automatically qualify Wolfram. Missing packages/network/license and unsupported domains remain explicit reasons, not supported-feature counts.

## 6. Common operation and result contract — extend existing contracts

### 6.1 Semantic operation, provider binding and job envelope

Keep capability, operation descriptor, implementation binding and execution job separate. Introduce a **proposed**, currently unregistered `surface.differential-geometry.exact` descriptor for symbolic fundamental forms, curvature and area density, with a proposed `wolfram.surface.differential-geometry` implementation binding. Define surface-area/volume operations or bounded extensions separately with their preconditions; a regular patch does not necessarily enclose a solid.

Preserve current `surface.curvature.parametric` (numerical differential sampling), `surface.curvature.analytic-reference` (preset oracle) and `surface.curvature.compute` (processing supplied samples). They do not become exact symbolic operations by choosing Wolfram. Select semantically identical implementations through provider bindings; distinct outputs need distinct IDs or compatible versions. Map Journey tasks to these operations explicitly as in section 2.3.

Reuse `ScientificJobRequest`: `schemaVersion`, `jobId`, `source` document/revision/structuralHash/generation, `operation: {type, payload}`, optional resources, and absolute resource/deadline limits. Reuse current outcome envelopes and broker guards. Carry the symbolic output and provenance inside a versioned operation output initially; broker-wide fields require explicit schema decisions. Do not introduce the former parallel requestId/contractVersion envelope.

One normalized **proposed** execution-requirements object belongs to the operation call, Journey execution binding, scientific recipe and eligibility policy:

```json
{
  "schemaVersion": 1,
  "selectionMode": "automatic",
  "arithmeticMode": "exact",
  "selectionProfile": "default",
  "preferredProviderIds": ["wolfram"],
  "fallbackPolicy": "none",
  "locality": "local-only",
  "requiredQualification": "reference-verified"
}
```

Selection is automatic/manual/compare; manual requires one `pinnedProviderId`. Arithmetic is exact/numeric/any, independent of selection. Numeric requests declare precision and operation-specific tolerances. Performance is a later profile, never permission to relax arithmetic. Initially project this onto existing broker options `preferredBackendIds` and `allowFallback: false` after hard eligibility checks. The policy maps stable provider IDs to concrete registered backend IDs. This object is not an already implemented broker route-option schema.

### 6.2 Exact symbolic values before the viewer

Introduce a bounded Math3D-owned symbolic format before UI/result conversion. Proposed node types cover exact integer decimal strings, canonical rationals, precision-tagged real decimal strings with explicit precision/accuracy semantics, complex pairs, declared symbols, named constants, allowlisted calls, relations/logical assumptions, conditional/piecewise values and tagged special values. Tensors carry explicit shape. Define canonical encoding/hash inputs, symbol namespaces, units, limits and diagnostics. Never round-trip exact values through JS floating point.

Illustrative proposed operation input fragment, not a complete executable fixture:

```json
{
  "symbolicFormatVersion": 1,
  "surface": {
    "kind": "torus",
    "majorRadiusSymbol": "R",
    "minorRadiusSymbol": "r",
    "parameters": ["u", "v"],
    "bindings": {
      "R": {"kind": "integer", "value": "3"},
      "r": {"kind": "integer", "value": "1"}
    }
  },
  "assumptions": [
    {"kind": "relation", "operator": ">", "left": {"kind": "symbol", "name": "R"}, "right": {"kind": "symbol", "name": "r"}},
    {"kind": "relation", "operator": ">", "left": {"kind": "symbol", "name": "r"}, "right": {"kind": "integer", "value": "0"}}
  ],
  "parameterDomainKind": "real",
  "orientation": "outward",
  "curvatureConvention": "outward-convex-positive"
}
```

The full schema also requires typed parameter bounds and periodicity: integer zero and an allowlisted multiply(integer two, named constant pi), rather than executable `2 Pi` text. Validate declared symbols, domains, assumptions and bindings together. Distinguish derivation in R/r from the bound R=3/r=1 evaluation and hash both. Compile the typed surface descriptor into approved Wolfram expressions; arbitrary parametric x/y/z input is a separately qualified extension, never source interpolation.

A symbolic result contains authoritative AST, free variables, assumptions/domain, units and evaluated/conditional/unevaluated/unsupported state. LaTeX/InputForm are inert display text, not authoritative executable content. WXF stays inside the Wolfram/Python boundary. Exact decimal versus approximate real input must be explicit.

If a result cannot be mapped losslessly, retain a tagged provider-specific **inert artifact** with provider/version, format, hash and display representation. Cold reopen can inspect it; cross-provider evaluation is unsupported. Same-provider recomputation is an explicit authorized operation that revalidates input. Never deserialize arbitrary executable Wolfram expressions on open or promise universal symbolic translation.

The existing bounded real/complex expression infrastructure can supply compatible parsing, limits and diagnostics, but the current real AST uses JS numbers. Reuse it only through a documented lossless adapter; do not relabel it as an arbitrary-precision CAS representation.

### 6.3 Planned contract fixtures

D-03 defines actual valid/invalid round-trip fixtures before the D-06 viewer. These checks are planned, not executed by this document update.

| Fixture | Required outcome |
|---|---|
| Exact rational | 1/3+1/6 remains canonical 1/2 through worker, UI model, save and reopen |
| Large integer | Integer beyond 2^53 survives without conversion to a JS number |
| Precision-tagged real | More than machine precision and declared accuracy/precision survive serialization |
| Complex/tensor | Exact real/imaginary components and shape preserved |
| Assumptions/conditions | sqrt(x²) over real x yields abs(x); conditional integration retains conditions |
| Unevaluated/special | Unevaluated integral, infinity, indeterminate and missing sample remain distinct |
| Provider-specific construct | Inert saved artifact remains inspectable; implicit execution/cross-provider dispatch refused |
| Invalid input | Unknown executable head, undeclared symbol, conflicting bindings and excessive depth/nodes rejected before dispatch |
| Compatibility | Existing numerical operations, Journey/navigation, stored workflows and scene/project fixtures preserve meaning |

### 6.4 Sampled artifacts, evidence and provenance

Large arrays use existing resource/reference conventions, with validated shape, grid order, periodicity, frame, units, masks, checksum and generating source/job identity. Adapt them explicitly into current Surface payloads; retain exact formulas as linked artifacts instead of silently extending strict curvature/scene schemas. Sampling precision/convergence is separate from exact derivation.

Record actual provider/backend/kernel/client/package versions, operation/contract versions, source object/document/revision/hash/generation, canonical symbolic input/bindings hash, assumptions, orientation/convention, arithmetic requirements, sampling, policy, attempts and artifact hashes. Preserve broker outcome semantics; transport success does not establish scientific validation. Extend cache/replay checks so a changed provider/package, symbolic contract or execution requirement cannot reuse an incompatible prior output. Journey completion uses these records, not only a current numerical-result flag.

## 7. First vertical slice — differential geometry and Curvature Atlas

For an oriented regular parametric surface $X(u,v)$, calculate in Wolfram:

- Tangent vectors $X_u$, $X_v$ and unit normal $n=(X_u\times X_v)/\|X_u\times X_v\|$.
- First fundamental form $I=(g_{ij})$, with $g_{ij}=X_i\cdot X_j$.
- Geometric coefficients $b_{ij}=n\cdot X_{ij}$; existing Math3D stores $II_{ij}=-b_{ij}$ for its outward-convex-positive convention.
- Shape operator $S=I^{-1}II=-I^{-1}b$, Gaussian curvature $K=\det S$, mean curvature $H=\tfrac12\operatorname{tr}S$ and principal curvatures (eigenvalues of $S$).
- Surface area density $\sqrt{\det I}$ and bounded torus area/volume; Christoffel symbols and geodesics follow the first saved journey.

Static inspection of `renderer/src/geometry/exactSurfaceAnalysis.ts` confirms the existing negative normal second derivatives and positive outward-convex curvature convention. Match that convention, including the meaning of returned II. Reversing orientation negates H and principal curvatures while leaving K unchanged; compare curvature pairs without assuming their sorted labels survive reversal. Degenerate parametrization points must be masked or handled by a documented limit, not silently evaluated.

### Reference torus

$$X(u,v)=((R+r\cos v)\cos u,(R+r\cos v)\sin u,r\sin v),\quad R>r>0.$$

$$I=\begin{pmatrix}(R+r\cos v)^2&0\\0&r^2\end{pmatrix},\qquad K=\frac{\cos v}{r(R+r\cos v)}.$$

Using the positive-convex-sphere mean curvature convention:

$$H=\frac{R+2r\cos v}{2r(R+r\cos v)},\quad A=4\pi^2Rr,\quad V=2\pi^2Rr^2.$$

At $R=3,r=1$, verify $A=12\pi^2$, $V=6\pi^2$, $K(0)=1/4$, $K(\pi)=-1/2$, $K(\pi/2)=0$. The integrated Gaussian curvature is zero, consistent with Gauss–Bonnet and torus Euler characteristic $\chi=0$.

The existing torus oracle uses R=2/r=0.7. Preserve it and add an independent parameterized or separate R=3/r=1 fixture. The current parametric operation accepts a named reference only when formula, domain, units and orientation match. Do not attach the old preset ID to the new torus to manufacture verification. Wolfram must derive from the definition, not return the oracle formula.

### Wolfram package prototype (trusted development code)

```wolfram
ClearAll[u, v, R, r];
x = {(R + r Cos[v]) Cos[u], (R + r Cos[v]) Sin[u], r Sin[v]};
vars = {u, v};
assum = R > r > 0 && Element[{u, v}, Reals];
tangents = D[x, #] & /@ vars;
g = FullSimplify[Table[tangents[[i]].tangents[[j]],
    {i, 2}, {j, 2}], Assumptions -> assum];
normal = FullSimplify[Normalize[Cross @@ tangents], Assumptions -> assum];
b = FullSimplify[Table[normal.D[x, vars[[i]], vars[[j]]],
    {i, 2}, {j, 2}], Assumptions -> assum];
s = FullSimplify[-Inverse[g].b, Assumptions -> assum];
<|"Metric" -> g,
  "GaussianCurvature" -> FullSimplify[Det[s], Assumptions -> assum],
  "MeanCurvature" -> FullSimplify[Tr[s]/2, Assumptions -> assum]|>
```

This code is an unexecuted starting point; qualification must verify symbolic simplification, orientation and numerical sampling in the target kernel. Add tests for plane, sphere (away from coordinate poles), cylinder, torus, helicoid, saddle and singular surface patches.

### End-to-end new Scientific Computation journey

1. Open **Scientific Computation**, whose dedicated flow is the central access point, and choose the **Torus curvature** template. Existing Geometry journeys remain unchanged. Create/select the torus locally and bind its canonical definition and source identity. Atlas import is an additional entry once its deployed route is verified; an Atlas 404 cannot block the local path.
2. Follow the definition/basis task to inspect R/r, parameter bounds, units, orientation and assumptions; the review is tied to the current source key.
3. Open the exact derivation task in the existing analysis/Capabilities inspector and explicitly Run the registered Wolfram operation. Display formulas, messages, exactness and current job status; Cancel uses the managed backend.
4. Verify against independent analytic references and attach sampled Gaussian/mean curvature to the same source object through native Surface layers, with signed legend, units and missing-value mask. Principal-curvature, area-density and normal overlays follow supported adapters without delaying K/H.
5. Change R/r through the Geometry source definition. Mark dependent symbolic/sample/evidence records and Journey tasks stale; explicitly recompute. Preserve source identity and undo/redo semantics.
6. Record formulas, assumptions, validation and actual provenance in Workbook/report and persist the recipe/run/artifacts with the project. Saving only a workflow to local storage is insufficient.
7. Close/cold-reopen with the engine absent. Restore the new journey’s position, source selection and inspectable historical results. Do not automatically run embedded work. Reconnect and explicitly recompute or report the strict replay environment blocker.
8. Expose the same exact operation through the appropriate Surface/Capabilities entry after its explicit source adapter is verified; it reuses the Journey’s execution/evidence contract.

Native scene output is preferred. The existing Math3D renderer owns interaction, picking, selection and mesh editing; VTK is not a new mandatory dependency for the torus display. Curvature maps remain scalar fields attached to the selected source. Wolfram graphics may be sanitized supplementary previews.

### Journey-specific acceptance

| Test ID | Scenario | Required behavior |
|---|---|---|
| JRN-01 | Start from new journey | Scientific Computation flow is the central entry; torus is the selected first template; existing journeys unchanged; scene/source remains visible |
| JRN-02 | Browse, switch task or press Next | Opens the tool; never silently launches computation or marks scientific work complete |
| JRN-03 | Old numerical result exists | Cannot satisfy new exact derivation/verification completion |
| JRN-04 | Missing runtime, blocked policy, failure or cancellation | Actionable task state; no false progress; historical evidence remains accessible |
| JRN-05 | Edit radii/assumptions or switch source | Downstream progress becomes stale or incompatible; no evidence transferred to another source |
| JRN-06 | Save and cold reopen | Journey position/source and validated artifacts restored portably; no kernel execution |
| JRN-07 | Repeat saved template | Inputs/source/requirements previewed, explicit Apply, qualified operation reexecuted; no automatic use of saved code |
| JRN-08 | Existing recipes and narrow/keyboard layouts | Existing Journey behavior unchanged; new flow remains accessible |
| JRN-09 | Geometry/Surface/Mesh transition inside the new journey | Upper flow/current source/task remain visible; local tools change without resetting the investigation |
| JRN-10 | Optional Mesh branch or changed Surface source | Discrete/analytic claims and live/snapshot/detached lineage stay distinct; affected evidence is stale |
| JRN-11 | Flow design | Steps fit the torus case; no mandatory generic Create/Place/Modify sequence or change to existing journeys |

### General journey acceptance

| Test ID | Scenario | Required behavior |
|---|---|---|
| GEN-01 | Open Scientific Computation | Own dedicated flow is the central access point; torus is an operation template, not the shell identity |
| GEN-02 | Change operation template | Typed input/tasks/result views/validators/workspace routes update; dedicated flow remains |
| GEN-03 | Non-geometric example | No torus fields, forced geometry placement or unrelated Mesh controls; appropriate table/curve/expression adapter |
| GEN-04 | Switch contextual tool or return to template | Operation instance/run/source/phase/task retained independently; no evidence leakage between templates |
| GEN-05 | Future template is unqualified | Visible planning metadata does not advertise execution, scientific acceptance or provider support |
| GEN-06 | Add another operation | New typed template/adapters/evidence, without cloning the shell or altering existing journeys |

The interactive matrix/ODE examples exercise GEN-02/03/04 as illustrative UI data only. Their real operation qualification is later work. D-01/D-03 own the general definitions; D-08 owns the first fully qualified torus recipe.

New Wolfram task-to-workflow execution and replay are proposed adapters; existing navigation and creation/transform/report template support do not establish that integration already works.

## 8. Workbench integration

| Module | Wolfram-first user experience | First verification case |
|---|---|---|
| Geometry / Surfaces | Analyze selected object, exact formulas, curvature and transformations | Torus journey and sphere/cylinder invariants |
| Graph / Field Explorer | Symbolic function analysis, roots, level sets, vector fields, integral curves | Gradient and curl of a known analytic field |
| Mesh | Hulls, region properties, geometric comparison, topology derived from valid incidence | Tetrahedron with 4 vertices, 6 edges, 4 faces; Euler characteristic 2 |
| Topology | Finite sets, generated topologies, open/closed sets, closure/interior, complexes | Sierpiński topology; circle complex with Betti numbers (1,1) |
| Algebra / CAS | Formula editor, simplification, equations, polynomial ideals | Gröbner basis verified against ideal membership and known solutions |
| Number Theory | Modular arithmetic, prime tools, arithmetic functions, supported field operations | CRT system x≡2 mod 3, x≡3 mod 5 gives x≡8 mod 15 |
| Quantum / Theory Lab | Hamiltonian spectra, time evolution and wavefunction visualization | Two-level Hermitian Hamiltonian; norm preservation |
| Workbook | Store input, result, assumptions, notes, references and reproducible computation cells | Cold-reopen and recompute a torus cell |
| DevShell | Install/detect, health probe, run trusted WL tests, inspect kernel logs | Missing engine, activation requirement, timeout, restart |

For topology, start with finite representations: verify topology axioms, interior/closure and continuity for maps between finite spaces. For homology, construct integer boundary matrices and verify $\partial_k\partial_{k+1}=0$; compute ranks and torsion using mathematically appropriate exact algorithms. Do not equate graph connectivity with general topological invariants.

For quantum, start with matrices and differential equation solvers before external frameworks. Check normalization, Hermiticity, boundary conditions, units and time evolution; do not treat a numerical plot as validation.

## 9. Computation Lab and UI design

The new Scientific Computation journey is the first product entry, with existing scientific inspectors as supporting tools. Expand into a broad Computation Lab after the complete torus investigation; reuse descriptor-generated controls and the existing workflow editor rather than building a second catalog/editor. Suggested UI: left capability tree and search, center input/formula editor with parameters and assumptions, right exact result and messages, lower output preview or scene panel, and a compact runtime status indicator. Provide **Run**, **Cancel**, **Open in Scene**, **Add to Workbook**, **Save recipe** and **Inspect provenance** actions. Distinguish exact, approximate and conditional output clearly.

The user should be able to discover Wolfram features in two ways: browse mathematical families centrally, or invoke relevant operations directly on a selected object in an existing Math3D module. Every exposed operation has an example, expected inputs, output types and a short explanation. Avoid duplicating the same controls in each module. Use one computation job service with context-aware entry points.

A trusted developer-only Wolfram console should support `.wl`/`.wls` files, package loading, diagnostic evaluation and test runs, while remaining isolated from untrusted imported documents and remote execution. It must be clear that unrestricted Wolfram code can execute system commands, access files and make network requests. Production structured-operation mode should not expose this console.

## 10. Scientific workflows, API and persistence

Create Scientific Computation’s own general flow with typed operation templates, using the existing navigation patterns and scientific DAG planner through the explicit section 2.3 adapter. Preserve the distinction between navigation tasks and executable nodes; the adapter connects operation IDs, source identity, progress and retained evidence. Example: create surface → derive metric → compute curvature → sample field → attach to scene → record verification. A second example: build Hamiltonian → solve eigenproblem → select eigenstate → sample density → visualize → export workbook snapshot.

Workflow files should store versioned recipe IDs, operation versions, input and artifact hashes, engine/version metadata, assumptions, coordinate units, precision, tolerance, seeds where relevant, and source-object dependencies. User-triggered recomputation must update downstream results or mark them stale. Undo/redo should restore scientific dependencies, not just displayed geometry. Do not rerun embedded code automatically on open. Offline cold-reopen should render validated saved artifacts even when no kernel is available and clearly distinguish historical results from live outputs.

Reuse the existing scientific operation/workflow API and TypeScript/Python clients. Add asynchronous job status/cancellation endpoints only where needed; direct execute/workflow endpoints do not establish that those job endpoints already exist. Headless access uses the configured broker binding and existing job layer. A remotely accessible API is a separate release stage requiring authorization, authentication, access controls and appropriate Wolfram licensing; do not start a public service with the free developer engine.

## 11. Security, recovery and performance

- Implement allowlisted operation dispatch, schema validation, bounded AST depth, input dimensions and precision caps. Do not pass interpolated expressions to `ToExpression` or `wlexpr` for arbitrary user input. Build WL expressions from approved heads and typed arguments.
- Use operating-system process isolation, least-privilege execution, limited filesystem visibility and network restrictions where possible; language-level validation alone is not a sandbox. Treat returned graphics, files and labels as untrusted; sanitize active content and prevent path traversal.
- Use explicit job deadlines, Wolfram time constraints where applicable, worker-level timeout and process kill/restart as the final recovery. Ensure orphan kernels are cleaned up; mark interrupted work failed/cancelled and restart from known state.
- Start with a single persistent kernel; compare cold startup, warm execution, serialization, sampling, UI render and total latency. Measure peak memory, throughput, p50/p95 and failure rates. Do not promise specific performance before obtaining baseline evidence.
- Cache only deterministic, permitted operations using canonical input hash, operation version, engine version, assumptions, precision, seeds and relevant package/resource versions. Invalidate on changes; no silent reuse of stale results.
- Separate development fixtures/mocked tests from real licensed-kernel integration tests. Never report a mock success as scientific verification.
- Windows source-built and installed-app tests remain distinct. Do not conflate Wolfram acceptance with Math3D E6/E8 or installer-signing acceptance.

### 11.1 Persistent-session isolation and recovery gate

The initial managed kernel is serialized and belongs to one active project. Evaluate through a private package entry point, fresh job context, lexically scoped parameters, explicit assumptions/precision and controlled seeds. Snapshot/restore relevant settings and remove job-owned definitions; do not inherit mutable Global-context definitions or assumptions. Raw developer-console evaluation uses a separate kernel.

Project switch, cancellation, timeout, crash, protocol violation or uncertain cleanup discards the worker-owned kernel before new work. A job context alone is neither a sandbox nor proof of kernel-global cleanup. Track owned processes; never kill an unrelated user kernel. Broker cancellation may settle before the backend exits: suppress late artifact publication, keep queued work off the tainted kernel, and verify bounded exit/kill/restart before replacing capacity.

| Test ID | Real-kernel scenario | Required evidence |
|---|---|---|
| ISO-01 | A changes symbols/assumptions, B evaluates reference | B matches a clean kernel with declared assumptions |
| ISO-02 | A changes precision/context/random state | B preserves explicit precision, resolution and seeded behavior |
| ISO-03 | Switch projects with colliding symbols | Old kernel retired; no definitions or project data leak |
| ISO-04 | Cancel/timeout then run torus | One terminal outcome, no late publication; clean next kernel |
| ISO-05 | Crash/malformed response/cleanup failure with queued jobs | Bounded owned-process recovery, explicit queued-job outcomes, no orphans |
| ISO-06 | Developer console mutates state | Separate typed worker remains unaffected |
| ISO-07 | Source changes while computation finishes | Existing stale-source guard rejects publication; no stale scene/Workbook/Journey completion |

D-04/D-05 require these real-kernel tests separately from mocked transport checks. Record actual cleanup strategy and process ownership without credentials or confidential input dumps.

## 12. Implementation roadmap — one dependency-ordered backlog

This is the authoritative backlog. IDs/titles are proposed work units, not existing commits. Section 16.8 maps former W/R references; there is no second router/workflow program. Use incremental `codex/` branches and reviewed draft PRs. **Begin by designing the general Scientific Computation flow, operation-template/run contracts and evidence adapter; the first complete delivery is the saved torus investigation (D-00–D-08).** A broad catalog and changes to existing journeys/toolbars are not prerequisites.

| ID | Concrete delivery using existing code | Dependencies | Acceptance evidence |
|---|---|---|---|
| D-00 | Source integration map, licensing routes, schema-ownership ADR and bounded journey scope | — | Pinned source review, applicable development use, independent existing app |
| D-01 | General Scientific Computation flow/controller, template/run contracts and torus-first task-to-operation/evidence adapter | D-00 | Valid strict navigation definition and routes, source-bound task semantics, honest unavailable actions; JRN-01–03 contract checks; no fabricated scientific completion |
| D-02 | Authorized real kernel experiment and minimal existing-worker diagnostics | D-00 | Real arithmetic/integral smoke, actual versions/path, activation and scoped authorization |
| D-03 | Symbolic values, exact Surface descriptor, provider bindings and normalized requirements in existing core/discovery contracts | D-01; D-02 informs conversion | Section 6 fixtures, bounded validators, existing ID/schema compatibility and explicit migrations; no viewer before value format |
| D-04 | Managed Python/Wolfram backend implementing existing `ScientificExecutionBackend` | D-02, D-03 | Serialized real requests, canonical outcomes, owned-process lifecycle, ISO-01–03/06; app/workers build without optional Wolfram dependency |
| D-05 | Hard eligibility, allowlisted dispatch and recovery through existing broker | D-04 | Arithmetic/domain/license/locality rejection before dispatch, fallback off, ISO-04/05/07 and JRN-04; no orphans or late evidence |
| D-06 | Exact differential geometry and the new journey’s task/result inspector | D-03, D-05 | Definition-derived I/II/S/K/H/area density; plane/sphere/cylinder/torus/saddle checks, existing sign convention and exact/conditional display |
| D-07 | R=3/r=1 torus sampling, independent verification and native scene layers | D-06 | Existing R=2/r=0.7 oracle retained, new matching fixture, periodic seams/masks/units, K/H field tolerance and grid convergence |
| D-08 | Complete first torus recipe in Scientific Computation → scene → Workbook → portable project | D-07 | JRN-01–11: save/close/cold reopen without kernel, exact evidence/provenance, edit/stale/recompute, undo/redo, explicit template replay and strict environment blocker |
| D-09 | Expand Wolfram catalog through existing registries/inventory and broaden Computation Lab | D-08 | Searchable families, honest metadata/runnable distinction, provider-scoped evidence, generated controls; no duplicate catalog/editor |
| D-10 | Calculus, equations, linear algebra and polynomial operations | D-09 | Exact/conditional reference fixtures, coefficient domains, assumptions and retained outputs per operation |
| D-11 | Graph and vector-calculus workbench integration | D-09 | Graph semantics, paths/components and gradient/divergence/curl references with persistence |
| D-12 | Wolfram geometry/mesh operations where useful | D-09 | Hull/region reference measures, geometry validity, existing native/CGAL/VTK routes retained |
| D-13 | Finite topology and bounded simplicial/integer homology | D-09 | Topology axioms, boundary composition zero, circle/sphere Betti values; torsion fixture if integer homology advertised |
| D-14 | Number theory and compatible exact algebra | D-10 | CRT/factor/modular fixtures, explicit fields/embeddings/coercions; specialist Sage features preserved |
| D-15 | ODE/PDE and numerical analysis | D-10 | Initial/boundary conditions, oscillator/heat references, residuals/convergence at declared precision |
| D-16 | Complex analysis, optimization, statistics and transforms | D-10 | Residue/minimum/seeded sampling/transform fixtures; independent operation qualifications |
| D-17 | Quantum/mathematical physics journeys | D-10, D-15 as needed | Hermiticity, spectra, norm, units, boundary conditions and unitary evolution |
| D-18 | Generalize provider-aware recipes, Journey adapters and replay using existing DAG/API | D-08; domain adapters as needed | Typed DAGs, targeted runs, cache/provider/version invalidation, source-bound evidence, headless parity, old stored runs retained |
| D-19 | Broader measurements, platform/failure evidence and maintained runtime/function docs | D-08; new domains incrementally | Correctness-qualified cold/warm results, environments, actual theory links; early recovery remains D-05 |
| D-20 | Shared Backend Manager and advanced automatic/manual selection UI | D-08 | One state model, explanations, manual pin/exactness preserved; no fabricated status |
| D-21 | Opt qualified existing native/Sage/Python/VTK/CGAL routes into provider bindings | D-20 | Per-route semantics and regression evidence; no claim all legacy routes already use broker |
| D-22 | General mixed-provider journeys and independent comparison | D-18, D-21 | Compatible typed nodes, domain-aware exact/numeric/mesh comparisons, retained discrepancies; matching providers are not proof |
| D-23 | Comparable benchmarks and measured performance profile | D-21 | Correctness-qualified workload/version/hardware/sample sizes, cold/warm p50/p95; absent/stale evidence uses static policy |
| D-24 | Controlled cross-provider fallback and general strict replay through UI/API | D-18, D-21 | Extend existing broker rules, preserve pin/locality/exactness, attempt provenance, explicit record migrations |
| D-25 | Release-specific licensing, installed-app, upgrade and platform gates | D-08 for torus-only release; selected later deliveries as applicable | Permitted deployment rights, no unauthorized binaries/keys, source/installed evidence, existing app independent of Wolfram |

### Stage A — Journey definition and bounded foundation (D-00–D-05)

Design the general dedicated flow and typed template/task model first, then qualify the real local kernel, symbolic format, backend binding and isolation/recovery through existing infrastructure. Gate: valid navigation/adapters, section 6 fixtures, ISO tests and hard eligibility. Minimal metadata/diagnostics suffice; unavailable tasks remain honest until implementation passes. No broad Lab or universal symbolic translator is required.

### Stage B — First delivery: complete torus investigation (D-06–D-08)

Gate: exact derivation, independent references, sampled K/H, native display, radius edit/stale/undo behavior, Workbook/provenance, saved Journey progress and portable engine-free cold reopen. Pass JRN-01–11 and applicable SCI/ISO/RT cases; strict replay reports an absent recorded environment while ordinary viewing remains available. Atlas availability, optional VTK/CGAL, comparison engines and comprehensive catalog cannot block the local torus path. Production additionally requires D-25.

### Stage C — Broad Wolfram mathematical integration (D-09–D-17)

Expand catalog/Lab after the torus gate. Mathematical families can advance independently once their dependencies are stable, each with supported-domain, reference, UI, persistence and failure evidence. The broad vision is retained without making every family a first-release dependency.

### Stage D — General reproducibility and qualification (D-18–D-19; D-25 per release)

Generalize the already working torus evidence/replay/Journey integration and broaden headless/platform evidence. Torus persistence and recovery are Stage B work, not deferred here. A torus-only release need not wait for the full catalog, advanced routing or all platforms.

### Stage E — Multi-backend user experience (D-20–D-22)

After Stage B, add management/selection, opt existing routes in individually and provide general mixed-provider journeys/comparison. This may proceed alongside later Wolfram domains after shared contracts stabilize. Gate: compatible qualified choices, transparent provenance and no scientific/scene regression.

### Stage F — Evidence-based routing and general strict replay (D-23–D-24)

Extend the existing deterministic broker with measured selection and controlled cross-provider recovery. Gate: comparable correctness-qualified workloads, explicit attempts/discrepancies, versioned replay and preserved arithmetic/locality/authorization. No distributed scheduler or AI routing is needed.

## 13. Minimum scientific acceptance matrix

| Test ID | Operation | Expected result / acceptance criterion |
|---|---|---|
| SCI-01 | Exact arithmetic | 1/3+1/6 = 1/2, rational type preserved |
| SCI-02 | Derivative | d(sin(x)²)/dx = 2 sin(x) cos(x) |
| SCI-03 | Integral | derivative of returned antiderivative equals sin(x)² on stated domain |
| SCI-04 | Conditional algebra | sqrt(x²) = abs(x) for real x; not silently x |
| SCI-05 | Eigenproblem | diag(2,3) eigenvalues 2 and 3; verify eigenvector residuals |
| SCI-06 | Sphere | K=1/a², signed H consistent with convention, area 4πa² |
| SCI-07 | Cylinder | K=0, one principal curvature zero |
| SCI-08 | Torus | K formula, sign changes, area, volume, integral of K≈0 |
| SCI-09 | Singular patch | Explicit mask/error at vanishing metric determinant |
| SCI-10 | Vector field | F=(2x,2y,2z) has divergence 6 and curl zero |
| SCI-11 | Graph | Path graph on four vertices has end-to-end distance 3 |
| SCI-12 | Finite topology | Sierpiński topology validates; absent open sets rejected |
| SCI-13 | Homology | Circle β₀=1, β₁=1; sphere β₀=1, β₁=0, β₂=1 |
| SCI-14 | Number theory | CRT x≡8 mod 15 for the specified fixture |
| SCI-15 | ODE | y'=−y, y(0)=1 gives exp(−t) |
| SCI-16 | PDE | u_t=u_xx on (0,π), zero boundary, sin(x) initial state gives exp(−t)sin(x) |
| SCI-17 | Complex analysis | Residue of exp(z)/z at zero equals 1 |
| SCI-18 | Optimization | min x²+y² subject to x+y=1 is 1/2 at (1/2,1/2) |
| SCI-19 | Quantum | Hermitian H=diag(0,1), unitary evolution preserves norm |
| SCI-20 | Replay | Same input/assumptions/version reproduces equivalent result; no stale artifacts |

For exact mathematics, verify equivalence under explicit domains rather than expression-string equality. For numerical computations define precision, error norms and absolute/relative tolerances per fixture before execution. For sampled surfaces refine the mesh or parameter grid and test convergence separately from the exact formula. Record unsupported and conditional cases as such rather than coercing them to success.

## 14. Platform and release qualification

| Platform | Development path | Production constraint |
|---|---|---|
| Windows desktop | First local worker, native kernel, DevShell | Appropriate user/deployment license; no bundled Free Engine |
| Linux desktop | Second local worker, package detection | Same legal gate, qualification on Linux |
| WSL | Optional development diagnostic path if useful | Explicit path/transport tests; no need to duplicate native support initially |
| macOS | Potential local support later | Kernel and packaging tests; license gate |
| Docker | Official engine image for authorized development | Separate permissions for production images/services; no embedded keys |
| Web | Development prototype calling local/private service | Properly licensed server-side computation and security review |
| GitHub Pages / Atlas | Static documentation and permitted precomputed reference examples | No local kernel in a static page; check rights for generated artifacts |
| Android | Existing app renders compatible saved scene data; possible later API client | No claim of a supported native Wolfram kernel; licensed remote service required |

A missing, unlicensed or unavailable engine must not crash the app, corrupt a project or prevent access to previously saved compatible data. Add source-built verification first, then installed-app checks only with a permitted configuration. Keep upgrade and uninstall behavior separate from Wolfram installation lifecycle; never uninstall an independently owned Wolfram installation as a side effect of removing Math3D.

## 15. Evidence and definition of done

Each PR should record base/head/merge commit IDs as applicable, environment manifest, engine/client version, test fixture version, command, actual status, raw log, result/artifact checksum, screenshot where UI evidence matters, and missing tests. Use the existing Integration Planner/Lab evidence distinction between source-built and installed-app verification. Preserve prior accepted scientific functionality. License approval is a separate gate from mathematical correctness.

A capability is done only when its semantics, supported domain, failure behavior, result conversion, user interaction, dependency tracking and regression evidence are documented. A release is done only when relevant platform/installation and licensing gates pass. Unit tests without a real kernel are necessary but insufficient for scientific acceptance.

## 16. Multi-backend computation architecture — integrated extension

### 16.1 Strategic decision and sequencing

**Math3D decides which backend executes an operation, and the user can override that choice when a qualified alternative exists.** Wolfram is the first advanced mathematics implementation, not a permanent dependency or a universal substitute for specialized libraries. Retain the existing native geometry, rendering, Python and VTK routes throughout the transition. Keep existing SageMath and other specialized integrations independently usable. No rewrite of the accepted scientific or scene schema boundary is needed.

Section 12 is the single dependency-ordered backlog. D-00/D-01 design the new dedicated journey; D-02–D-05 establish the kernel, symbolic values and backend using existing infrastructure; D-06–D-08 complete the saved torus investigation. Broad Wolfram domains follow in D-09–D-17. Existing-route opt-in, comparison and measured routing follow in D-20–D-24. No existing journey is replaced and no second scheduler/workflow engine is introduced.

```mermaid
flowchart TD
    UI["Math3D workbenches / Workbook / API"] --> JOB["Semantic operation + inputs + requirements"]
    JOB --> ROUTER["Existing broker + added semantic eligibility"]
    REG["Capability registry"] --> ROUTER
    HEALTH["Backend manager: health / authorization"] --> ROUTER
    POLICY["Routing policy + measured performance"] --> ROUTER
    ROUTER --> W["Wolfram Engine"]
    ROUTER --> S["SageMath / PARI"]
    ROUTER --> P["Python / SymPy / SciPy"]
    ROUTER --> C["CGAL"]
    ROUTER --> V["VTK / VTK-m"]
    ROUTER --> N["Math3D native"]
    W --> R["Validated common result + provenance"]
    S --> R
    P --> R
    C --> R
    V --> R
    N --> R
    R --> SCENE["Scene / Workbook / workflow artifacts"]
```

The arrows represent target architectural interfaces, not a claim that the providers are currently installed or that all adapters are implemented. VTK and VTK-m may also be invoked as downstream visualization or numerical stages rather than alternatives to symbolic algorithms.

### 16.2 Capability registry and initial routing table

Capability selection is per operation, not per module and not per vendor marketing description. Each registered combination of operation, provider and version declares supported domains, input/output semantics, arithmetic and precision, resource limits, platform and transport, qualification evidence, and permitted execution environments. Use the independent state/qualification dimensions in section 2.4. An installed engine is not necessarily qualified or licensed for the requested task.

| Semantic operation | Proposed preferred provider | Candidate alternative | Selection note |
|---|---|---|---|
| `symbolic.integrate` | Wolfram | SymPy | Exact / conditional results with explicit assumptions |
| `surface.differential-geometry.exact` (proposed) | Wolfram | SymPy | Analytic curvature; fixed orientation and convention |
| `algebra.polynomial.factor` | Wolfram | SageMath | Coefficient field and extension must match |
| `algebra.galois_group` | SageMath | Wolfram where qualified | Restrict to supported polynomial/field cases |
| `numbertheory.number_field` | SageMath | PARI/GP | Match exact field and embedding representation |
| `geometry.surface.parameterize` | Wolfram | SymPy | Only supported classes; no general existence guarantee |
| `analysis.ode.solve_numeric` | Wolfram | SciPy | Initial/boundary conditions and error tolerances |
| `mesh.boolean.union` | CGAL | VTK where qualified | Robustness, watertightness, input preconditions |
| `mesh.delaunay` | CGAL | SciPy | Dimension, degeneracy and precision requirements |
| `field.isosurface` | VTK | VTK-m | Dataset types and output geometry semantics |
| `field.evaluate_grid` | VTK-m | NumPy | Size, memory, supported operations, measured throughput |
| `scene.transform` | Math3D native | None required | Interactive transforms without a kernel round trip |
| `quantum.eigenproblem` | Wolfram | SciPy | Exact vs numerical eigensystem; residual checks |
| `graph.invariants` | Wolfram | NetworkX | Directedness, weights, multigraph semantics |

Except for explicitly identified existing IDs, this table describes candidate semantic families, not an approved replacement namespace. Reconcile IDs against existing registries. These are proposed preferences, not measured performance claims. Qualify alternatives individually; some existing engines have only partial overlap. Do not pretend a numerical solver supports an exact symbolic operation. A backend missing from the table remains available for existing qualified features.

Example registry entry (illustrative, not observed runtime state):

```json
{
  "providerId": "wolfram",
  "displayName": "Wolfram Engine",
  "operationId": "surface.differential-geometry.exact",
  "operationVersion": 1,
  "supportedModes": ["exact", "numeric"],
  "inputSchema": "surface.differential-geometry.exact.input.v1",
  "outputSchema": "surface.differential-geometry.exact.output.v1",
  "constraints": {"surfaceKind": ["parametric"], "regularPatchRequired": true},
  "execution": {"transport": "local-worker", "persistentSession": true},
  "qualification": {"state": "experimental", "evidenceIds": []},
  "licensePolicyRef": "wolfram-development-policy"
}
```

Version and platform availability are populated from runtime discovery and qualification records, not hard-coded into this illustrative registry entry. A singular patch may return a structured mask or explicit unsupported-domain result where the operation contract allows it.

### 16.3 Routing policy: extend the existing broker

The current broker already discovers configured backends, filters operation/limits, orders preferences/priority/ID deterministically, handles cancellation/deadlines, records attempts and validates outcomes/source generation. Add arithmetic/domain/precision, authorization, qualification and locality eligibility before dispatch; use section 6.1’s normalized requirements and explicit provider-to-backend binding.

Keep the existing failure rules: scientific failures, protocol violations, cancellation, deadline and stale-source outcomes do not retry/fall back. Retry is limited to eligible transient transport errors for idempotent operations. The torus prototype disables fallback. Later compatible cross-provider fallback is explicit, bounded by the same deadline and cannot weaken requirements; mathematical nonconvergence is not a transport failure.

Manual mode pins one compatible provider. Compare is a later independent-evaluation mode; exact/numeric arithmetic is a separate requirement, and performance a later selection profile. Persist actual decisions, exclusions, policy/version and attempts through explicitly versioned output/run extensions. Existing numerical Surface operations keep their semantics and IDs.

### 16.4 Supporting backend controls

Start with concise runtime/authorization state and explicit Run/Cancel in the new journey task inspector, plus existing worker diagnostics. The dedicated flow remains the central product access point. After the torus milestone, D-20 can add shared Backend Manager and advanced selection UI; do not turn the initial flow into a backend administration console.

Use section 2.4 consistently. Display real provider/version, health, activation, scoped authorization, per-operation qualification and exclusion reasons; hide secrets. Setup/restart actions manage owned workers only and do not automatically install or activate third-party products. Add Auto/Manual/Compare controls only when their compatible implementations exist; remote execution is never silently substituted for local work.

### 16.5 Multi-backend scientific journeys

A single workflow can select a different provider at each typed operation node. Dependencies, scene object IDs and artifact hashes remain Math3D-owned. The workflow recipe stores selection policy, exact/numeric requirements, and optional pinned providers; each execution stores actual decisions and versions. Keep authoring and replay separate: replay can either strictly require the recorded environment or explicitly create a new run under the current policy with a provenance comparison.

**Torus journey — the primary demonstration:**

| Node | Operation | Proposed provider |
|---|---|---|
| T01 | Define a torus with R=3, r=1 and parameter domain | Math3D native |
| T02 | Derive the first and second fundamental forms | Wolfram |
| T03 | Compute K and H symbolically; retain assumptions | Wolfram |
| T04 | Generate a periodic surface mesh and sample K | Wolfram-first sampling or qualified native/NumPy route |
| T05 | Check derived mesh connectivity/topology when needed | Qualified native validator first; optional CGAL after qualification |
| T06 | Attach scalar field, legend, and color map | Existing native Surface/Math3D layers; VTK not mandatory |
| T07 | Independently verify symbolic formula if qualified | SymPy; analytic fixture remains mandatory |
| T08 | Persist source object, formulas, mesh, field and history | Math3D |

For R=3, r=1 the exact reference values are A=12π², V=6π², χ=0 and K=cos(v)/(3+cos(v)). The reference mean curvature is (3+2 cos(v))/(2(3+cos(v))) with the convention positive for a convex sphere. Test positive/negative curvature regions, periodic seams, sampling convergence, parameter edit, invalidation, undo/redo, and cold reopen when the Wolfram engine is missing. A valid mesh or a colored picture alone does not establish correctness of an analytic result.

Further journeys: Sage number-field construction → Wolfram symbolic manipulation where compatible → Workbook report; Wolfram Hamiltonian derivation → SciPy numerical eigensolver → VTK field visualization; CGAL mesh union → native validation → VTK scalar visualization; Wolfram graph construction → NetworkX independent invariant verification → Graph workbench. These are target examples, subject to compatible schemas and qualification.

### 16.6 Compare mode, benchmarks and scientific evidence

Compare exact results using domain-aware mathematical equivalence, not text equality. Independently verify that assumptions, branches, units, orientation, ordering and representation conventions are compatible. Compare numerical results via declared norm and absolute/relative tolerances, residuals, convergence studies or domain-specific invariants. For mesh algorithms compare topology, validity and geometry tolerances rather than byte equality. A disagreement produces an inconclusive or discrepancy record; two matching providers are not proof of correctness. Never silently choose the answer that looks more plausible. Use the existing analytic reference tests as independent evidence.

Benchmark only eligible providers on identical versioned workloads, hardware, precision and output requirements. Record cold and warm latency, serialization time, p50/p95, peak CPU/GPU RAM where available, throughput, failures and result correctness. Separate interactive rendering cost from scientific computation. Record sample size and environment. Do not choose a provider from an unrelated workload or compare different error tolerances as if they were equal. Publish policy thresholds only after measurement; use static preferences when evidence is insufficient.

### 16.7 Recovery, security and portability

A provider failure must not compromise the Math3D project. Cross-provider fallback obeys the existing broker transport-failure rules and is allowed only when explicitly enabled, semantically equivalent, licensed and qualified, with enough deadline remaining; use a new attempt ID under the same job ID. Never silently weaken exactness, precision, assumptions, data locality or reproducibility. Cancellation propagates through the active worker and cancels unstarted downstream nodes. Unknown completion status must be reconciled before retrying side-effectful operations. Prefer pure mathematical operation adapters; all artifact publication is atomic and validated.

Each provider is an independent failure boundary. Restrict raw language execution, filesystem and network access; no automatic execution of imported workflow or symbolic expressions. No arbitrary user code in public workers. Enforce authorization before provider dispatch, including remote fallback, and avoid sending confidential inputs to other services without explicit permission. Use separate job limits and environment configuration; do not distribute activation credentials or proprietary binaries.

The accepted source-built scientific baseline, E6/E8 installed-app qualification and signing remain separate gates. Missing Wolfram authorization must disable the Wolfram provider in production without preventing other qualified native and open-source routes. A user-installed kernel alone is insufficient evidence of permission. Browser and Android clients can use compatible saved artifacts or authorized remote providers; static GitHub Pages cannot run the local engine directly.

### 16.8 Historical W/R aliases — section 12 is the only backlog

| Former references | Canonical delivery |
|---|---|
| New dedicated-flow design, previously implicit | D-01; own journey definition/controller; existing journeys unchanged |
| W-00 | D-00 architecture/licensing |
| W-01–W-02 | D-02 minimal diagnostics and real kernel |
| W-03, R-01, foundational R-02 | D-03 symbolic values, existing registry/provider bindings and requirements |
| W-04–W-05, R-03 | D-04–D-05 worker, eligibility, isolation and recovery |
| W-08–W-10 | D-06–D-08 exact torus, native display, dedicated journey and portable lifecycle |
| W-06–W-07, broad R-02 | D-09 catalog/Lab expansion after torus |
| W-11–W-18 | D-10–D-17 mathematical-family expansion |
| W-19 | D-08 torus recipe first; D-18 general recipes/adapters/replay |
| W-20–W-21 | D-05 early recovery; D-19 broader measurements/docs |
| W-22 | D-25 release-specific gates |
| R-04–R-07 | D-20 manager/selection; D-21 individual existing-route opt-in; D-22 general mixed-provider work |
| R-08–R-10 | D-22 comparison; D-23 benchmarks/measured selection |
| R-11–R-12 | D-05 recovery and D-08 torus provenance/replay blocker first; D-24 general fallback/strict replay |

Aliases preserve old discussion references only, not a second work stream. Existing broker recovery, DAG execution and stored runs are foundations to reuse, not functionality to build again.

### 16.9 Router acceptance matrix

| Test | Scenario | Expected result |
|---|---|---|
| RT-01 | Wolfram eligible for exact curvature | Selected; reason, policy and version recorded |
| RT-02 | Wolfram installed but deployment not authorized | Excluded; no kernel dispatch in that environment |
| RT-03 | Wolfram missing and no equivalent qualified provider | Explicit unavailable result; existing app unaffected |
| RT-04 | Manual selection of unsupported provider | Actionable rejection; no silent substitution |
| RT-05 | Exact operation, only numerical provider available | No eligible backend; never downgrade to approximate |
| RT-06 | Multiple equivalent candidates with same preference | Deterministic tie-break; repeatable decisions |
| RT-07 | Provider timeout with allowed compatible fallback | New attempt recorded; original failure retained |
| RT-08 | User cancels a job | No fallback or downstream execution |
| RT-09 | Compare equivalent forms under explicit assumptions | Equivalent result with domain and method recorded |
| RT-10 | Compare inconsistent results | Discrepancy retained; no automatic success |
| RT-11 | Numeric residual exceeds requested tolerance | Failed validation; no scientific acceptance |
| RT-12 | Benchmark evidence absent or obsolete | Static preference; no invented performance ranking |
| RT-13 | Wolfram/native torus workflow; optional qualified Mesh/VTK/CGAL branches | Valid typed artifacts and matching analytic reference values |
| RT-14 | Edit upstream torus radius | Downstream results marked stale or recomputed by policy |
| RT-15 | Cold reopen on machine without Wolfram | Saved artifacts viewable; live recompute clearly unavailable |
| RT-16 | Strict replay with unavailable pinned version | Clear blocker; optional new run requires explicit choice |
| RT-17 | Imported workflow contains arbitrary code | Rejected or treated as inert data; never automatically evaluated |
| RT-18 | Local-only job, only remote alternative | No remote fallback; locality requirement preserved |
| RT-19 | Existing geometry/graph/mesh functions after adapter changes | No regression against accepted baseline |
| RT-20 | Source-built passes but installed worker missing | Installed-app gate remains open; no false release acceptance |

### 16.10 Deferred work and architectural limits

Do not attempt to wrap every CAS or every Wolfram Language function before useful workflows ship. Mathics, Maxima, GAP and other providers can be evaluated later according to demand, semantics and distribution licenses. Do not introduce AI-based routing, a distributed scheduler or a new service merely to choose a local provider. A deterministic registry and policy are sufficient initially. No claim of universal symbolic interoperability: unsupported expressions and backend-specific assumptions must be represented explicitly. Proprietary runtime rights and open-source redistribution obligations require separate review for each provider.


## 17. Immediate next steps

1. Work on the **general Scientific Computation journey design**: own dedicated central flow, operation-template/run identities, contextual typed tasks/results and persistent investigation context across tool handoffs. Torus curvature is the first template; other design examples remain explicitly future. Existing journeys/toolbars stay unchanged. Refine the torus-specific labels; no generic sequence is mandatory.
2. Record D-00/D-01’s source/ownership/licensing decisions, separate definition/controller/evidence adapter and design acceptance (JRN-01–11). The current design preview is illustrative, not kernel or application evidence.
3. On an authorized machine, run D-02’s real smoke and record versions, activation and applicable rights. Do not execute installation commands merely because they appear in this roadmap.
4. Define D-03’s exact-value fixtures, new semantic descriptor and requirements before viewer/backend conversion. Implement D-04–D-05 using existing worker/broker interfaces and pass isolation/recovery with fallback disabled.
5. Complete D-06–D-08: derive/verify the matching R=3/r=1 torus without misusing the current R=2/r=0.7 reference, display K/H, edit/stale/recompute, retain Workbook/provenance and reopen the saved investigation without an engine.
6. Expand the broad catalog/Lab and other Wolfram domains through D-09–D-17; this remains the strategic vision, not a prerequisite for step 5.
7. Determine production rights alongside prototyping and qualify each selected release via D-25. Existing public Math3D remains usable independently of Wolfram.
8. After the torus gate, add advanced provider UX, compatible route opt-in, comparison/benchmarks and general replay via D-20–D-24. No duplicate scheduler or workflow engine.

**Strategic decision:** broad Wolfram-first mathematics through a general Scientific Computation journey with its own dedicated central flow. Torus curvature is the first operation template and complete delivery example; future operations share the shell and supply their own typed tasks, views and validators. Reuse qualified computation/scene interfaces; preserve existing journeys, native functionality and data compatibility.

---

**Limitations of this roadmap:** revision 4 incorporates static source inspection at the recorded HEAD. No application, Wolfram kernel, installer or scientific tests were run for this document. Existing navigation, registry, broker, workflow and Surface/Mesh handoff code supplies reference boundaries; the new dedicated flow, symbolic format, provider bindings and D-series deliveries are proposals. Deployed Atlas/theory URLs, actual engine conversion/isolation/performance, platform behavior and licensing authorization remain unverified. The general interactive design uses illustrative torus/matrix/ODE data and runs no engine; future examples do not claim implemented operations. Recheck source changes after the pinned revision; preserve existing journeys, numerical/reference operations and strict schema compatibility. Broad catalog entries are targets, not claims of implemented support.
