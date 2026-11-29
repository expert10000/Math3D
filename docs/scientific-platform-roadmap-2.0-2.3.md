# Scientific platform roadmap: 2.0 foundation to 2.3+

Updated: 2026-11-30. Baseline: tracked `main` at `4aca750e` (package version
`2.0.1`). This is a delivery plan, not a declaration that the 2.1-2.3 releases
or their acceptance gates have passed. Local uncommitted work is not counted as
delivered. The [source proposal](reference/Math3D_Scientific_Platform_Roadmap_2.0-2.3.pdf)
sets the research direction; it explicitly did not audit the repository. Its
sample commands, package layout, milestones and release allocation are design
inputs. The status and order below use current source and tracked evidence.

## Outcome and boundaries

One versioned scientific operation should be discoverable, executable where a
verified host binding exists, inspectable, and usable by a workflow. A complete
research investigation should preserve the exact definition, source identities,
units, methods, outputs, validation, and conclusions through Project save,
reopen, and independent execution. Journeys are guided research navigation;
Flows are executable dependency graphs; an Experiment varies a Flow; a Run is
an execution record. Opening a Journey never asserts that a calculation ran.

Keep the existing Project schema compatibility and installed-app release gates.
Reuse [the capability registry](scientific-capability-registry.md),
[the worker platform](worker-platform-roadmap.md), and
[the Project model](unified-projects-roadmap.md). A scientific operation, UI
command, visualization, validator, and exporter have different contracts. A
registered bounded example does not imply general mathematical coverage. A
passing schema test is not an independent numerical reference check.

## Reconciled baseline

| Area from the proposal | Tracked baseline | Remaining qualification |
| --- | --- | --- |
| Catalog and Capabilities UI | 13-module catalog, 77 complete bounded operation descriptors, explicit host bindings, generated parameter metadata and workflow nodes, coverage view, docked operation inspector, and distinct functional kinds. The registry records C4 for narrow reference fixtures; no operation is C5. | Review wider domains and failure cases; add current-object adapters only where source, frame, units and exact input match. Keep host readiness distinct from maturity. |
| Execution and Flow | Versioned workflow/run records, typed DAG with fan-out and joins, targeted runs, preflight, checked reuse, local saved complete runs, and limited reusable Subflow templates. | Portable partial-run/checkpoint semantics, cancellation and recovery across hosts, and a demonstrated cross-module Surface-to-Mesh study. |
| Project research | Project/Journey/Workflow/Experiment/Run/Evidence types exist. The guided Catenoid Journey and workflow editor are separate. At this baseline, workflow records are local and Project association is by checked ID, not embedded portable research records. | Persist exact linked research records and artifacts in a versioned Project package; qualify legacy import, source tampering, and cold reopen. Current local work on this area requires its own commit and acceptance evidence before status changes. |
| Programmatic access | Loopback scientific API executes the 77 complete bounded operations; TypeScript and Python HTTP clients use verified server bindings. | Versioned CLI, authenticated/non-loopback policy if introduced, async jobs/cancel, Project/artifact API, headless Project creation, and UI/API/CLI numerical parity. The Python transport is not a full static SDK. |
| Validation and benchmarks | Narrow known-result or exact-preset checks and schema-checked benchmarks support the registry's C4 labels. Existing module-specific Surface/Mesh/Project tests and retained comparisons cover more cases. | Independent reference corpus, declared tolerances and units, negative tests, convergence at multiple resolutions, and portable run evidence. Do not promote C4 to C5 from fixture counts alone. |
| Experiments and authoring | Bounded module-specific sweeps and a workflow graph presentation exist. | General parameter sweep scheduler, comparable run metrics, user-authored Journey definition/import, visual builder, and publication bundle. |

The baseline above is a repository inventory, not a fresh end-to-end test run.
Before marking a gate complete, attach the exact commit, command, environment,
run output, and any scientific reference result. The
[scientific capability inventory](scientific-capability-registry.md) owns
operation-level status; this document owns cross-module sequencing.

## Delivery sequence

### 2.0 / 2.0.1 foundation: protect and measure

The current package identifies as 2.0.1. Preserve the existing 2.0 Project and
worker behavior while qualifying the Catenoid Journey, retained results,
source freshness, Workbook links, and cold reopen. Do not fold an unfinished
programming engine into a maintenance release. Windows installed-app evidence
and signing remain separate release decisions. Establish a small numerical
corpus with plane, sphere, catenoid and invalid-input cases before widening the
operation surface. Record exact oracle, domain, units, algorithm, tolerance,
backend and dependency versions for each case.

**Gate FND-01:** a supported Project/Journey saves, closes and reopens with
correct document/result/Workbook relationships; missing or changed source
bytes are unavailable rather than silently recomputed. A passing UI journey
and a passing numerical reference are separate pieces of evidence.

### 2.1: one portable, programmable vertical slice

1. **Research record portability (SCI-21-01).** Version the Journey/Flow/
   Experiment/Run/Evidence links inside the existing Project package. Keep
   definitions separate from session and execution state. Round-trip exact
   source revisions, hashes, methods, units, artifacts and manual decisions.
   Import must reject malformed references and preserve legacy Projects.
2. **Source-bound execution (SCI-21-02).** Extend the existing operation
   executor with explicit Project input adapters for the first Surface and
   Mesh path. Reuse the worker platform's admission, cancellation and resource
   ownership. Retained output adapters must not infer current-object identity
   from module selection. Prove that direct inputs and Project references
   resolve to equivalent operation inputs when their declarations match.
3. **Declarative Journey (SCI-21-03).** Define a versioned JSON Journey with
   registered step IDs, routes, required capabilities, manual/approval stages,
   and Flow references. Migrate the Catenoid presentation without changing its
   existing semantics. Load a second small Journey using only a definition
   file, with no new navigation component. Unsupported headless decisions
   pause or fail explicitly.
4. **Headless parity (SCI-21-04).** Add a CLI over the same registry/API
   contracts, with bounded input, output, progress and errors. Run one
   viewer-independent operation first (spherical-cap area is a candidate),
   then a parametric curvature Flow. Produce a valid Project package from a
   headless run and cold-open it in desktop Math3D. Compare numerical outputs
   within declared tolerances; hashes only establish byte integrity.
5. **Reference evidence (SCI-21-05).** Qualify plane, sphere, cylinder,
   catenoid and torus where their registered methods and domains support the
   comparison. A missing analytic reference is `unavailable`, never a pass.
   Record failures and method versions with the saved Run. Measure any cache
   reuse against exact input and implementation identities.

**2.1 exit:** a user can load two data-defined Journeys, execute the supported
Catenoid Flow interactively and headlessly, save and reopen its Project with
retained evidence, and explain any numerical difference. The first headless
slice may use one resolution; a general parameter sweep is a 2.2 gate.

### 2.2: experiments and authoring

1. **Experiment scheduler (SCI-22-01):** bounded Cartesian and explicit-list
   parameter sweeps with concurrency, resource ceilings, cancellation, partial
   status and resumability based on exact definition/source identity. Metrics
   distinguish scientific error, wall time and peak memory; comparison checks
   units, frames, sample association and method compatibility.
2. **Convergence study (SCI-22-02):** Catenoid at multiple Mesh resolutions,
   analytic-to-discrete correspondence, valid masks, RMSE/maximum error, and
   error-versus-resolution plots. Save every source generation and method.
   An increasing resolution is not by itself proof of convergence.
3. **Builder (SCI-22-03):** author valid Journey JSON and typed Flow graphs
   using registered operations. Validate routes, ports, cycles and runtime
   requirements before execution. Start with reliable form/JSON editing;
   spatial graph editing and presentation design follow only after round-trip
   and execution evidence pass.
4. **Publication (SCI-22-04):** Workbook references exact Run, result,
   validation and Experiment IDs. Export a portable investigation manifest
   with hashes, versions, units, tolerances, artifacts and replay instructions.
   Import verifies bytes and never executes embedded code. Expand the Python
   client to an SDK only for operations with stable contracts and tested server
   bindings.

**2.2 exit:** a user-defined Flow and Journey round-trip without application
code changes, a bounded sweep can be resumed and compared, and a Workbook and
portable package can be checked independently against the retained evidence.

### 2.3+: advanced research ecosystem

Prioritize only after the 2.2 portable study works: sensitivity and uncertainty
propagation with explicit assumptions; adaptive exploration and optimization
with budgets; conditional or iterative Flows with bounded termination; trusted
operation providers and authenticated remote workers; cross-runtime numerical
characterization; independently replayable publication bundles. Any AI planner
may propose a definition, but execution and validation remain deterministic
services with reviewable inputs. These are proposed capabilities, not 2.3
commitments or current feature claims.

## Cross-cutting acceptance rules

- A gate is `passed`, `failed`, `blocked`, `missing`, `cancelled`, or
  `incomplete`, with the qualifying commit and run attached. A source proposal
  or screenshot cannot set a gate to `passed`.
- Each operation declares input/output schema, units and frame where relevant,
  method and implementation version, host binding, limits, invalid-input
  behavior, determinism/cache policy and any reference tolerance.
- Test missing host, unsupported operation, stale source, invalid parameter,
  cancelled run, missing artifact, legacy Project and tampered package. A
  cold-open test must inspect the restored relationships and data, not only the
  presence of a window.
- A quantitative Surface/Mesh comparison requires compatible physical points,
  units, orientations, sampling association and valid masks. Show differences
  only when the declared correspondence supports them.
- Keep software acceptance (schema, UI, API, persistence) distinct from
  scientific acceptance (independent oracle, error and convergence). Versioned
  test fixtures can establish narrow validity without certifying all inputs.
- Use existing CI and scoped native/release workflows. Add focused numerical
  gates to them; keep platform-specific installed and signed releases under
  their own qualification process.

## First reviewable implementation packages

| Order | Package | Evidence needed to close |
| --- | --- | --- |
| 1 | Portable Project research records and exact source links | Unit round-trip, save/reopen, legacy import, missing/tampered sidecar; no uncommitted implementation counted. |
| 2 | One Surface-to-Mesh Flow and independent reference cases | Typed DAG result, Project adapters, source revision guard, declared numerical tolerance and failed-reference receipt. |
| 3 | Data-defined Catenoid and second Journey | JSON schema, route/capability validation, manual decision behavior, cold reopen, no new Journey-specific UI code. |
| 4 | CLI/headless Project and parity | Same registered operation ID/implementation, package opened in desktop, output comparison, missing-host and cancel cases. |
| 5 | Sweep, convergence, builder and publication | Bounded scheduler, exact resumability, error/units report, portable bundle verification and Workbook reference checks. |

Do not restart completed registry, inspector, DAG, or loopback API work just
because the source proposal lists them as new commits. Extend those contracts
through the packages above, and update this status table only when their
acceptance evidence lands.
