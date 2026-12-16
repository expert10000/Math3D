# Math3D Architecture & Capability Explorer — Phase 2 (MK-ARCH-13–20)

**Status:** proposed implementation plan; Phase 2 implementation is gated on qualified and merged PR #158 (MK-ARCH-11–12). This document is not a claim that the proposed capabilities have shipped. Preserve the existing [Phase 1 roadmap](Math3D_Architecture_Capability_Explorer_Roadmap.md) and [qualification record](../architecture-explorer-qualification.md).

## 1. Product intent

Turn the Architecture Explorer into a living, interactive map of how Math3D actually represents, computes, verifies and reproduces mathematics. The user starts with the two-kernel architecture, clicks a node, sees a new diagram for the selected layer, and continues through mathematical families, operations, data structures, algorithms, execution paths and actual results. At every depth, a node has a useful explanation; a leaf has a full capability inspector. No catalogue of empty buttons or static marketing illustrations.

The existing architecture is preserved: application kernel (`@math3d/core` and `@math3d/kernel`, commands, documents, dependencies, jobs, history and replay); mathematical kernel (canonical AST, types, assumptions, symbolic/numerical methods); scientific broker (capabilities, routing, execution, limits); and optional providers (Native, Sage, Wolfram, Python, CGAL, VTK according to verified support). Workbenches remain owners of domain operations and documents. The Explorer is a presentation and orchestration surface using existing validated contracts, not an alternative kernel.

### The interactive diagram is the primary interaction

- The overview is a clickable SVG, backed by the registry. A layer opens a diagram of its own components; a component opens a diagram of its own capabilities. A leaf opens its description, not another empty page.
- A consistent detail pane explains the selected node: mathematical meaning, formulas (where applicable), inputs/outputs, assumptions and domain limits, implementation/package/source symbols, dependencies, registered providers, actual evidence, examples and supported handoffs.
- Use breadcrumbs, Back/Forward, Up, direct links, selected nodes and keyboard traversal. Preserve user position, level, selection and expanded state when returning. Do not mix a tree of containment with an execution flow or dependency graph; label edge semantics explicitly.
- Offer zoom, pan, fit-to-view, expand/collapse, edge highlighting and a reduced-motion mode. Use a semantic HTML tree/list with equivalent navigation as a fallback for narrow layouts, accessibility and dense graphs. Do not rely on color alone. Reuse existing disclosure, selection and CSS patterns.
- At each level distinguish catalogue, live state, retained/historical evidence and missing/unsupported data. Merely viewing a diagram or description never runs a job, connects to a CAS, mutates a Project or contacts a remote endpoint.
- Every illustrated dependency must come from a reviewed typed source reference or an explicitly recorded mathematical/data relation. A diagram is not evidence that a provider ran or a theorem was proved.

Example navigation (illustrative, not evidence of additional implementations):

```mermaid
flowchart TD
    A["Math3D architecture"] --> B["Mathematical Kernel"]
    A --> C["Application Kernel"]
    A --> D["Scientific Execution Broker"]
    B --> E["Expression representation"]
    B --> F["Differential geometry"]
    E --> G["Interactive AST"]
    F --> H["Metric and fundamental forms"]
    F --> I["Intrinsic operators"]
    I --> J["Laplace–Beltrami"]
    J --> K["Assumptions and domain"]
    J --> L["Actual computation and evidence"]
    L --> M["Project and Workbook"]
```

A complete leaf inspection is a useful outcome by itself, even without choosing to execute anything.

## 2. Shared diagram contract and navigation

MK-ARCH-13 establishes the common recursive diagram substrate for all following commits. Reuse `ARCHITECTURE_PROJECTION`, the existing architecture implementation and dependency indexes, `ArchitectureExplorerPanel`, the capability inspector and navigation URL parser. Add a bounded typed view-model in the renderer; promotion into core is justified only if a host-independent contract is required. Suggested interfaces (names are proposals, not existing APIs):

- `ArchitectureDiagram`: schema/version, stable view identity, scope (architecture / AST / assumptions / trace / provider comparison / dependency / journey / project / API), typed nodes/edges and source identity. Do not duplicate the capability registry.
- `ArchitectureDiagramNode`: stable ID within the graph, type, concise label, optional detail reference and optional child diagram reference. Include semantic role as data, not a component callback or arbitrary URL. Select a node with a path, not display text; use canonical validated IDs, bounded paths and versioned navigable references.
- `ArchitectureDiagramEdge`: stable endpoint IDs, relation (contains, operand, requires, implies, derived-from, transforms, runs-on, produces, verifies, depends-on), optional reviewed source/receipt. Avoid displaying proof implication for a merely implemented operation.
- `ArchitectureDiagramSelection`: view path, node ID, source document/result identity where applicable. Use existing URL keys with an explicitly versioned extension; URL state may select existing safe graph entities but must not contain secret inputs, arbitrary scripts, large AST payloads or unvalidated file URLs. A missing/stale source shows a safe unresolved state.
- Deterministic tree/layered layout for the first implementation; viewport culling or progressive expansion for large trees. A diagram may summarize unexpanded children, but cannot silently omit terms from the underlying AST or scientific trace. Provide full accessible textual data on request.
- Shared pure projection validation and adapter tests, SVG layout tests, keyboard/URL tests and portable evidence tests. Initial target: no unbounded recursion and no more than 150 visible nodes without progressive expansion; preserve core AST caps (64 depth, 2048 nodes, 128 symbols/items, canonical payload limits). Profile large fixtures rather than claiming arbitrary performance.
- Inspector content is independent of the diagram geometry. Each supported view exposes actual source/version and status, description, relevant formulas or structured data, and navigable implementation/dependency/evidence references. Unsupported actions stay disabled with an explanation.

## 3. Commit-by-commit implementation

### MK-ARCH-13 — Interactive mathematical AST explorer and recursive diagrams

**Goal:** make the actual expression representation inspectable, and establish general diagram navigation rather than merely adding an AST tab.

**Implementation:**
1. Build the shared diagram contract, layout, semantic fallback, breadcrumb and deep-link extensions described above. Convert the overview's drill-down from flat lists to diagrams for reviewed architecture paths while preserving the original Workbench/Native/optional-provider capability routes.
2. Use `packages/core/src/mathematicalAst.ts`, `mathematicalParser.ts` and `mathematicalTypes.ts`: parse with explicit free-symbol declarations, validate decoded AST v1, canonicalize through existing core helpers, format using the official expression/LaTeX formatters. Keep the existing legacy/profile parser AST distinct; bridge only with supported mappings.
3. Display a tree for the actual source: integer/rational/decimal literals, constants, symbols, ordered operands, add/multiply/list, negate, divide, power, calls and equations. Use edge roles (numerator/denominator, base/exponent, argument index, left/right); repeated subexpressions remain actual occurrences, not fictitious shared computations.
4. Provide a linked expression preview and node inspector showing kind, child paths, literal exactness, symbol ID, subtree, inferred type/diagnostics and source provenance. Select/highlight a subtree from either the tree or accessible view; source spans only where the parser actually supplies them. A typed canonical AST is not necessarily the user's original syntax or an algebraic normal form.
5. Offer editable bounded expression/symbol input and reviewed fixtures (e.g. `(x^2-1)/(x-1)`, `sin(x^2)`, equation with rational literals). Parse and validate explicitly, provide diagnostic and span on failure, do not evaluate arbitrary JavaScript. Reuse the current AST validation limits and opaque safe URL state.
6. Connect AST node to relevant capabilities and implementation references; no automatic computation. Export the canonical AST, not the visual SVG as the mathematical source of truth. If adopted into a Project later, use an existing compatible typed document/result/resource contract rather than inventing a parallel file format.

**Acceptance tests (ARCH-13-A–H):**
- A: architecture → Mathematical Kernel → Expression representation → AST nodes, and Mathematical Kernel → Differential Geometry → intrinsic capability, both navigate through actual child diagrams and show useful descriptions. Back, Up, keyboard, focus and reload restore selection safely.
- B: parse `(x^2-1)/(x-1)`; verify ordered numerator/denominator and power roles against the validated AST, including exact integers and scoped symbol ID.
- C: parse `sin(x^2)`; selecting the power subtree shows the correct arguments and formatted expression; duplicate subexpressions use distinct occurrence paths.
- D: reject invalid syntax, illegal symbol scope, unknown AST schema, oversized, circular and malformed payloads. Diagram navigation is side-effect-free.
- E: exact rational literals and inferred types agree with existing core tests; export/reimport matches canonical AST. A diagram alone does not imply expression equivalence.
- F: responsive 390px semantic fallback, wide diagram, keyboard activation, light/dark, fit/zoom/pan and focus visibility.
- G: at core limits, bounded progressive projection displays a finite summary and permits drill-down; invalid URL/source state cannot trigger a run or load arbitrary content.
- H: prior Architecture Explorer navigation, Atlas and evidence tests regressions pass.

### MK-ARCH-14 — Mathematical assumptions and domain inspector

**Goal:** make the validity and limits of each mathematical result visible as a graph that the user can explore.

**Implementation:**
1. Reuse `mathematicalAssumptions.ts`, `mathematicalTypes.ts` and guarded rewriting: `createMathematicalAssumptions`, `checkMathematicalPredicate`, `inferMathematicalAstType` and explicit branch policy. The inspector binds to the same validated AST and symbol IDs from MK-ARCH-13.
2. Render a diagram from expression → free symbols → declared type/domain → predicates → required/source-domain obligations → actual truth status → conditional result. Each predicate opens structured detail with scope, exact value, comparable relation, source and explanation.
3. Support editable predicates supported by the existing scalar model (integer/rational/real/complex, comparisons, exact values; principal or unspecified branch policy). Distinguish user-declared premises from derived obligations, contradictions and unknown facts. Reject incompatible scope or unsupported predicates rather than treating unknown as true.
4. Show exact vs approximate types, coercion/precision requirements, conditional vs unchanged vs undefined outputs. Explain that this is a bounded assumption system, not a general theorem prover. For valid examples, inspect guarded rewrite before/after and link to MK-ARCH-15.
5. Keep context draft local until an explicit action; invalidate dependent preview on AST/assumption edit. Save assumptions with real run/result receipts; compare old and new contexts without silently changing retained evidence. No unapproved modification to the source document.

**Acceptance tests (ARCH-14-A–G):**
- A: `sqrt(x^2)` with real x does not unconditionally become x; nonnegative and negative assumptions produce the correct core-qualified result.
- B: `x/x` with unspecified x retains source-domain obligation; x≠0 permits appropriate exact rewrite; x=0 is undefined, not valid cancellation.
- C: incompatible/contradictory predicates and unknown symbol IDs show validation; the diagram reflects true, false and unknown distinctly.
- D: branch policy change produces the existing core result/diagnostic; no new unsupported complex theorem is fabricated.
- E: assumptions can be navigated from AST, selected by keyboard and exported with their original typed expression and result.
- F: changing the input marks old observation stale/historical; saved prior revision remains recoverable and unchanged.
- G: cross-check with mathematicalAssumptions, mathematicalTypes, exact rewrite and simplification tests plus component scenarios.

### MK-ARCH-15 — Algorithm execution and intermediate-step visualization

**Goal:** inspect actual algorithm steps rather than presenting guessed derivations.

**Implementation:**
1. Reuse `mathematicalDerivation.ts`, `mathematicalDerivationArtifact.ts`, the existing `MathematicalDerivationInspector` and Project resource reader. Build an Explorer view of validated derivation requests and actual before/after steps, reusing the existing inspector rather than duplicating trace replay.
2. Visualize expression → applied rule → transformed expression as a step graph with step index, rule/version, recorded conditions, hash and check status. Open sibling/child ASTs at any step, compare changed subtree, link to assumptions and source. For exact linear algebra show actual row operations in a matrix detail, not a fictional AST.
3. Initial native cases: simplification/rewrite, symbolic differentiation, exact row reduction and any already supported derivation request kind. Numerical iteration charts (quadrature, interpolation, ODE, optimization) are only exposed when the actual algorithm emits typed, bounded observations; add reviewed emission adapters in a follow-up within this commit or label unsupported. Do not infer iteration counts or intermediate steps from final results.
4. Explicit run/replay/cancel actions use current validated native execution/worker pathways and bounded resource budgets. Preserve complete vs truncated, verified vs verified-prefix vs invalid and native status. Recorded elapsed time only when supplied by actual execution; missing timing is unknown.
5. Retain the derivation through existing mathematical-derivation artifact publication when the user explicitly adopts it into the correct Project generation; validate hashes and bytes via existing resource API. Workbook may link an actual result/sidecar. Replaying a native trace is not independent proof of mathematical truth.

**Acceptance tests (ARCH-15-A–H):**
- A: guarded simplification graph matches actual step order, rule IDs, before/after hashes and conditions exactly.
- B: differentiation of a known polynomial/call composition shows actual trace; compare final value independently against a reviewed reference. No unrecorded rule node.
- C: exact matrix row reduction reproduces the retained matrix and rank via recorded row operations; selecting a swap/scale/add shows the true intermediate.
- D: budget forces truncation and verified prefix is labeled as such; result/conditions omitted by budget are visible omissions.
- E: modified rule/condition/hash, wrong source revision and corrupt artifact are rejected; verify independent Project-package reopen with sidecar intact.
- F: cancellation, limits, failure and absent provider do not become success; inspection without Run is side-effect-free.
- G: numerical trace, if supported, matches actual recorded sample/iteration values; saturation/limit and missing data are explicit. Unsupported trace families show no synthetic values.
- H: full native derivation and persistence checks and browser step selection/AST handoff.

### MK-ARCH-16 — Native, Sage and Wolfram result comparison

**Goal:** one semantically equivalent experiment, three independent eligible provider attempts and honest comparison.

**Implementation:**
1. Reuse scientific capability registry, platform discovery, existing optional adapters and `ScientificExecutionBroker` (where operations are registered); reuse existing reviewed workflow bindings when that is the actual execution path. Inventory supported intersections of operation ID, schema/version, precision, domain, assumptions and representation. Do not create a shadow broker or direct CAS script evaluator in the renderer.
2. Diagram: canonical request → validation → eligible provider branches → typed outcomes → comparison → evidence. Node selection exposes actual provider version/discovery age, adapter, transport, limits, mapping, result receipt, elapsed time when recorded and local execution restrictions. Native default; optional provider explicit opt-in, no silent network calls or automatic fallback across different semantics.
3. Start with exact rational/integer computations, polynomial differentiation or factorization, exact linear algebra, and bounded numerical samples **only where equivalent adapter operations exist**. Validate typed translations, quantify unsupported assumptions/domains and reject lossy mismatches.
4. Comparisons: canonical exact structural equality when valid; exact algebraic equivalence via verified supported semantics; numerical absolute+relative tolerance, precision, residuals and sample validity masks. Distinguish disagreement, inconclusive, unsupported and independently verified; equality between two engines does not by itself prove a theorem. Never treat missing provider as a failed mathematical value.
5. Explicit bounded execution per provider with timeouts, cancellation, per-attempt provenance, sanitized errors and idempotent retry rules. Honor local licensing/activation; do not install or activate optional engines on the user's behalf. Support native-only/offline pathway.
6. Save a versioned comparison receipt in existing Project/Workbook resources including exact canonical request, assumptions, provider results, versions, tolerances, revision, outcome and independent reference where applicable.

**Acceptance tests (ARCH-16-A–H):**
- A: deterministic fake provider adapters exercise exact match, equivalent non-identical representation, disagreement, approximate within/outside tolerance, unresolved semantics.
- B: native-only real known reference passes without discovering or contacting optional providers.
- C: real Sage and Wolfram comparisons run on qualified available local engines only; store actual versions and inputs. If absent, report skipped/unavailable; no fictitious result or qualified three-provider claim.
- D: unequal branch/domain/precision mappings rejected before dispatch, and unsupported operation never invoked.
- E: independent attempt timeout/failure/cancellation and unavailable licensing preserve other valid outcomes without changing provider identity.
- F: mismatch remains visible; canonical equality, numerical agreement and independent scientific verification have separate statuses.
- G: comparison receipt round-trip and tamper/stale tests preserve each branch, exact inputs and outcome; Project adoption doesn't override existing results.
- H: browser/desktop graph branch and comparison details, keyboard and native fallback; no secrets or unreviewed external URLs in receipts.

### MK-ARCH-17 — Mathematical dependency and theorem graph

**Goal:** explain why capabilities are related, while separating reviewed mathematical relationships from executable code and data dependency.

**Implementation:**
1. Extend existing `architectureDependencies.ts`, implementation index and kernel `dependencyGraph.ts` only through explicitly typed adapters. Define separate mathematical statement/definition/obligation nodes with reviewed source, revision, domain, hypotheses, conclusion and links.
2. Display layers for containment, mathematical prerequisite/uses-definition, reviewed implication, algorithm dependency, runtime data dependency and verification. Show legend and filter; an implementation dependency cannot be auto-promoted to theorem implication.
3. First curated families: field/metric/inverse metric → intrinsic differential operators; fundamental forms → shape operator → curvatures; exact arithmetic → polynomial/linear algebra; expression/assumption → symbolic rules. Include theorem-level references only when reviewed against authoritative local handbook or checked mathematical source. Distinguish source-written statement, derivation replay, reference comparison and proof artifact.
4. Click nodes/edges for definitions, formula, required assumptions, relation reason, source location and linked capability. Expand on demand, show appropriate edge direction, cycles for relationships where allowed; never accept cycles within a declared DAG view requiring acyclicity.
5. Synchronize real Project dependency freshness (current/stale/broken/unavailable) via the existing kernel graph without mutating it during viewing. Changes to AST, assumptions, source documents or results affect actual dependent entries through existing invalidation rules, not diagram heuristics.

**Acceptance tests (ARCH-17-A–G):**
- A: dependency endpoint and source reference integrity; reviewed theorem graph nodes require statement scope, hypotheses and source.
- B: metric/regular chart → inverse metric → Laplace–Beltrami relation is navigable and clearly typed; no claim that code dependency proves correctness.
- C: curvature graph displays distinct first/second fundamental forms and meaningful edge labels; reviewed formulas match actual local references.
- D: cycle handling and bounded neighbors; missing/dangling source yields explicit unavailable state, not inserted relation.
- E: edited Project generation changes actual downstream freshness while immutable historical observations remain intact.
- F: filter/search, keyboard, edge details, zoom/pan, responsive fallback and restored diagram path.
- G: no invented theorem/proof statuses or inferred provider support; prior dependency and native mathematical regressions pass.

### MK-ARCH-18 — Interactive scientific Journey Builder

**Goal:** compose reusable scientific journeys directly from capabilities without introducing a second workflow engine.

**Implementation:**
1. Reuse `renderer/src/journeys/journeyDefinition.ts`, `journeyTreeDefinition.ts`, `JourneyDefinitionDesigner`, existing Project journey capability registry and core `scientificWorkflow.ts`/`scientificWorkflowRecords.ts`. Presentation journey (workbench navigation, manual/approval steps) and computation DAG (typed operations/ports) remain different contracts connected by validated references, not conflated.
2. Architecture nodes expose explicit Add to Journey when a reviewed route/capability or registered workflow operation is supported. Diagram builder provides configurable nodes, ports, nested subflows, typed input/output bindings, decisions and approval/manual gates, and explicit preflight. Existing v1 journey scope is not silently expanded; new route/contracts must be versioned and backward-compatible.
3. Inspect each node by opening original capability description and input/parameter schemas. Use existing workflow planning, selection modes (all, selected, downstream, missing) and preflight; reject incompatible schemas, unresolved bindings, cycles, unauthorized routes, stale sources and unavailable providers before dispatch.
4. Support reusable templates: symbolic investigation (AST → assumptions → derivation → comparison → evidence), surface investigation (Atlas → native metric/curvature → independent reference → Workbook), and exact matrix investigation. Include only operations actually registered; non-executable review steps remain explicitly manual.
5. Execute via existing job/worker/workbench paths with cancellation, status, dependency-aware reruns, checkpoints/results and error diagnostics. Manual/approval nodes do not silently execute or approve when reopening. Keep planning separate from execution and history.
6. Save typed versioned journey + workflow references, source identities, operation versions, parameters and result/evidence references in supported existing Project resources. Provide export/import, resume with stale/unavailable status and explicit rerun/upgrade actions. Never overwrite active documents on opening a capability.

**Acceptance tests (ARCH-18-A–H):**
- A: create a multi-step valid Journey from architecture nodes and navigate all levels; capability definitions/ports agree with registry.
- B: invalid type edge, cycle, unknown operation/route, broken subflow reference, unsupported migration and missing parameter fail preflight safely.
- C: valid native surface journey uses actual registered compute operations, correct independent reference and retained evidence through supported handoffs.
- D: manual/approval node remains paused on reload, explicit confirmation resumes; cancellation/fault recovery records real statuses and does not lose unrelated data.
- E: selected/downstream rerun uses existing graph planner and correct freshness; no duplicate jobs from inspecting diagrams.
- F: export/import and independent Project-package reopen preserve step order, branching, references, parameters and receipts; unsupported resource remains unavailable.
- G: optional-provider absence is a blocked or explicit alternative route, not a silent fallback.
- H: browser/Electron navigation and existing Journey designer, workflow, Project resource and replay regressions.

### MK-ARCH-19 — Project-wide scientific reproducibility dashboard

**Goal:** let users inspect all evidence for a Project and understand what can be recovered, reverified or rerun.

**Implementation:**
1. Build a read-only Project projection using `Math3DProject`/mixed workspace, result envelopes, existing document identities, dependency graph, scientific workflow records, artifact inventory, mathematical derivation resources and Workbook receipts. Do not mine arbitrary local stores to claim they belong to the Project; unresolved external IDs are historical references.
2. Provide an interactive graph: Project → source documents → operations/journeys → results → verification → Workbooks/artifacts. Select nodes for exact source revision/hash, provider/implementation version, operation, parameters, assumptions, verification method, dependency freshness and resource availability.
3. Evidence states: current, stale, broken, unavailable, unbound, not-run, actual pass/fail/inconclusive, replay verified/prefix/invalid, local vs CI, independent reference vs same-engine replay. Render distinct measures with denominators and filters; never combine optional unrun and verified-native counts into a misleading universal score.
4. Summary views: evidence coverage by workbench/function, missing resource or reference, unverified/stale results, provider presence, reproducible inputs, and relevant revision. Explicitly re-read/verify portable checksums or replay supported artifacts; do not replay computation when opening dashboard.
5. Guided actions: inspect source, open originating verified artifact/Workbook, reverify supported record or rerun through the owner workflow only on explicit request; show what is not currently replayable. Respect original revisions and no silent overwrite.
6. Generate a structured Project reproducibility report with linked evidence and status; avoid introducing a new independent persistence system. Keep hashes as integrity evidence, not authenticity. Respect export size limits, confidential parameters and untrusted links.

**Acceptance tests (ARCH-19-A–H):**
- A: mixed Project fixture with domain docs/results/Workbook/artifacts shows correct graph and counts, based on actual IDs.
- B: edits invalidate intended dependencies; stale/historical results remain accessible and never counted as current proof.
- C: missing/corrupt resource, unbound revision, unsupported replay and missing provider render distinct statuses; no false pass.
- D: real torus/sphere/roots/derivation Project package reopened from independent workspace shows same source, values, evidence and links without original local stores.
- E: report matches the visible evidence and does not leak secrets; imported HTML/links remain inert or allowlisted.
- F: repeated explicit verification/replay maintains original evidence and produces clearly new observation; merely viewing causes no run/network.
- G: large Project graph performance/profile, filters, keyboard and narrow responsive fallback; no duplicate Project results.
- H: Project-package, workflow replay, dependency and Workbook tests plus desktop cold-reopen and browser recovery.

### MK-ARCH-20 — Scientific API and CLI capability explorer

**Goal:** expose how the same registered mathematics is available outside the GUI, without claiming server/CLI support when only a renderer binding exists.

**Implementation:**
1. Reuse `packages/api-client/src/scientificOperations.ts`, existing server discovery/binding contracts and `tools/scientific-cli` (README, cli.ts, receipt.ts, fixtures). Inspect catalogue vs actually discovered version-matched bound implementations; distinguish desktop/browser/Android/CLI/server and provider constraints.
2. Diagram: registered operation → host binding → input/parameter schema → preflight/execution → validated result → receipt/verification. Click endpoints, CLI operations, examples and schema nodes; show actual reviewed contract paths, exact operation IDs and versions, safe sample request/command and response structure.
3. Generate documented request examples and CLI commands from existing operation descriptors and known CLI grammar; no random shell code. Copy action is inert. Any live connection is explicit to a validated user-selected/trusted HTTP(S) origin with no credentials in URL; default loopback per existing CLI documentation. Do not introduce a public unauthenticated service or call arbitrary URLs on page load.
4. Distinguish catalogue example (not executed), observed discovery, preflight, real execution and receipt verification. Validate operation/version/implementation and output schema; reject substituted, malformed or oversized responses. Explicit timeout/cancel and safe diagnostics; redact secrets, never expose unrestricted CAS or shell execution.
5. Support importing/exporting existing CLI/API receipts and connect compatible received results to Project/Workbook evidence using existing validated resource types. Receipt integrity and response schema checks are not independent correctness proof, server authentication or replay; show method scope.
6. Test host parity only for meaningful common bound operations (e.g. existing spherical cap area and curvature workflow fixtures). Reuse generated documentation and existing API tests; add actual real-host examples as supported, not just mocks.

**Acceptance tests (ARCH-20-A–H):**
- A: UI catalogue, API docs and CLI command generation agree with the registry operation identity, schema, version and implementation ID; unsupported host is clearly marked.
- B: real local service + actual CLI spherical-cap fixture returns 8π within existing tolerance and matches editor registered implementation; record actual endpoint/runner/version and receipt.
- C: multistep curvature workflow preflight and execute compare actual outputs on compatible hosts using existing fixtures and tolerances.
- D: malformed/missing/forged discovery or response, schema mismatch and incompatible version reject; no connection just by clicking diagram node.
- E: offline/endpoint unavailable, timeout, cancellation and credential-containing/or unauthorized origins fail safely; no remote secrets in display or export.
- F: imported valid receipt shows method and limitations; modified/oversized receipt rejected; compatible Project adoption and independent reopen preserve provenance.
- G: API/CLI parity gate includes tests of live server, known CLI fixtures, focused API-client tests and browser/desktop navigation. Android and installed hosts remain separately qualified.
- H: end-to-end Phase 2 demonstration starts in architecture, selects AST, explores assumptions, runs actual derivation, optionally compares eligible CAS, builds Journey, captures Project evidence and inspects equivalent API/CLI binding. Each displayed stage is grounded in an actual record or marked planned/manual/unsupported.

## 4. Implementation dependencies and merge sequence

| Milestone | Dependency | Principal outcome |
| --- | --- | --- |
| MK-ARCH-13 | Qualified and merged PR #158 | Diagram substrate + actual AST |
| MK-ARCH-14 | 13 | Typed mathematical assumptions/domain graph |
| MK-ARCH-15 | 13–14 | Actual derivation and intermediate execution diagram |
| MK-ARCH-16 | 14–15; eligible backend contracts | Independently observed provider attempts and comparison |
| MK-ARCH-17 | 13–16; reviewed theory references | Typed relationship/theorem/dependency graph |
| MK-ARCH-18 | 13–17; existing Journey and workflow contracts | Safe composition and execution |
| MK-ARCH-19 | 15–18 | Project-wide portable reproducibility projection |
| MK-ARCH-20 | 13–19; verified API and CLI binding | Actual cross-host capability and receipt inspection |

Suggested review batches: 13–14, 15–16, 17–18, 19–20. Each planned commit remains independently reviewable; no cross-provider or host qualification claim until actually executed. Work on 13 must start from the final merged and qualified base, not from stale phase-1 source.

## 5. Acceptance and release discipline

### Before Phase 2 code starts

- Review PR #158 against its actual head and current main. Require architecture source qualification (full TypeScript, full production source build, browser acceptance including two recovery scenarios, Electron source-built cold relaunch, revision-bound artifact) and broader required CI. Investigate Chromium recovery crashes if reproduced; do not remove recovery assertions merely to pass.
- If the Architecture Explorer Qualification workflow is absent from the returned runs, obtain a run for the correct source/PR revision and actual test artifacts; absence or queueing is not a pass. Review draft status and merge only after required gates actually pass. Post-merge verify exact merge revision.
- Source-built qualification, deployed web smoke, installed Windows E8 (including upgrade, recovery and signed installer) and mobile host qualification are separate. Do not block or waive unrelated release gates by relabeling status. No installed-app claims from source-built tests.

### Per-commit acceptance evidence

Record exact head SHA and test commands, pass/fail/skipped/inconclusive, actual provider versions and runner, typed input and methods/tolerances, sample coverage, known exclusions and artifact links. Keep existing Phase 1 tests and add tests for the relevant projections. In each review batch run focused native tests, shared diagram model tests, full TypeScript, production build and relevant browser/Electron acceptance; test independent Project-package reopen for resources. Confirm all actuated controls have semantic behavior and no hidden execution.

### Final target journey

From Architecture, click Mathematical Kernel → expression representation → AST of a rational function. Inspect source-domain obligations and guarded cancellation, navigate to the actual native derivation and its before/after steps. Open a comparison only for available and semantically equivalent providers; verify against an independent reference. Follow a mathematical dependency into a documented capability; create a valid Journey with supported operations and manual review nodes. Export its results to an existing Project and Workbook, close and independently reopen, inspect evidence freshness and compatible CLI/API operation. Any absent optional provider, unsupported proof or missing trace is explicitly visible. The result is a reproducible scientific investigation, not merely a diagram or a sequence of screenshots.

## 6. Non-goals and guardrails

- No new mathematical engine, general theorem prover, arbitrary CAS/shell evaluation, hidden discovery/dispatch, automatic license activation or unsandboxed remote service.
- No fabricated operation descriptions, proofs, intermediate steps, CAS outputs or source/CI evidence. Reviewed mathematical examples and actual observed results remain separate.
- No competing catalogue, Project schema break, incompatible workflow format or silent overwrite of existing documents and Workbooks.
- No assumption that Android, CLI, web, installed Windows and source-built Electron expose identical capabilities. Compare only verified intersections.
- The recursive visual language is a core acceptance requirement at every Phase 2 level, not deferred cosmetic work. All future diagrams must offer actual click-through navigation, useful descriptions, and equivalent accessible controls.
