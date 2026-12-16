# Math3D 2.1–3.0: Native Mathematical Kernel and Multi-Backend Roadmap

**Date:** 2026-12-15  
**Repository:** expert10000/Math3D  
**Status:** Proposed implementation plan; no code changes or tests claimed.  
**Scope:** 35 individually reviewable planned commits, grouped into six phases.  
**Purpose:** Develop an independent, portable mathematical kernel while retaining the existing Application Kernel and integrating optional scientific engines.

## 1. Architectural decision

Math3D must have a useful offline native engine and its own mathematical representation. Wolfram Engine, SageMath, SymPy/SciPy/NumPy, CGAL and VTK remain optional, specialized execution backends. Scientific functionality must be available through a stable typed Math3D contract rather than a particular external language.

Existing source authorities:

- [GK20 Application Kernel architecture](https://github.com/expert10000/Math3D/blob/main/docs/application-kernel-architecture-and-extension.md)
- [F08 scientific execution broker](https://github.com/expert10000/Math3D/blob/main/docs/kernel-scientific-execution-broker.md)
- [GK03 domain adapter conformance](https://github.com/expert10000/Math3D/blob/main/docs/kernel-domain-adapter-conformance.md)
- [Combined kernel roadmap](https://github.com/expert10000/Math3D/blob/main/docs/math3d-application-kernel-combined-roadmap.md)
- [Sage CAS and Algebra roadmap](https://github.com/expert10000/Math3D/blob/main/docs/math3d-sage-cas-algebra-extended-roadmap-2026-11-03.md)

The Application Kernel owns identity, transactions, commands, history/replay, dependency invalidation, jobs, artifacts, provenance and broker policy. Domain adapters own mathematics and domain semantics. The new Mathematical Kernel is a reusable computation library and set of adapters, not a second application state store. The existing transport-neutral F08 broker remains the execution router. No reverse core/kernel imports into feature packages are introduced.

```mermaid
flowchart TD
  UI[Graph / Surface / Algebra / Topology / Workbook / CLI] --> DOMAIN[Domain adapters]
  DOMAIN --> APP[Existing Application Kernel: transactions, jobs, results]
  APP --> BROKER[Existing F08 broker]
  BROKER --> NATIVE[Math3D Native adapter]
  NATIVE --> MATH[Math3D mathematical library]
  BROKER --> SAGE[Sage adapter]
  BROKER --> WOLF[Wolfram adapter]
  BROKER --> PY[Python adapter]
  BROKER --> GEO[CGAL / VTK adapters]
  DOMAIN --> MATH
  MATH --> TYPES[Shared mathematical AST, types and semantics]
  SAGE --> TYPES
  WOLF --> TYPES
  PY --> TYPES
  GEO --> TYPES
```

Package names and test-script names below are proposed; confirm against the live tree in MK-A01. Begin with a cohesive framework-neutral package (provisionally `@math3d/math`), internally divided into expressions, types, domains, symbolic, numeric, linear algebra, geometry, discrete math and verification. Split packages only when actual dependency boundaries justify it. Host-specific adapters implement contracts in allowed feature/runtime layers.

### Non-negotiable invariants

- Preserve released schema v1 and existing domain adapters. New optional data requires compatible extension or an explicit version/migration with round-trip tests. Never reinterpret old expressions silently.
- No second source of truth for project or mathematical object revisions. All durable results and edits go through the existing authoritative command/result path.
- Mathematical domains, exactness, branch conventions, units if applicable, and assumptions must be explicit or unresolved; no silent downgrade to floating-point.
- Unavailable capability is different from a mathematical failure, timeout, cancellation, stale result or protocol error. F08 retry rules must remain intact.
- Optional engines are discovered without starting privileged transport on unsupported hosts. Never execute arbitrary backend-language input; validate typed allowlisted operations, bound resources and use least privilege.
- License approval for production/redistribution of Wolfram is a separate gate; developer experimentation does not establish that permission.
- Preserve the Math3D 2.0 scientific milestone and E8 installed-app qualification; do not make this program a prerequisite for resolving existing release gates.

## 2. Commit execution and evidence conventions

Each ID is a planned commit subject prefix and may be implemented as one atomic commit (or an individually tracked small PR when necessary). All commits start pending. Use an isolated feature branch after checking the actual baseline and open PRs; do not push to main without appropriate review. Record actual SHA, parent, PR, CI run, host, command, fixture count, result and evidence path after implementation. Never label optional-engine tests passed if skipped.

Every commit should include its code, targeted tests and short running documentation in the same logical change. Planned paths are illustrative. Execute existing `npm run check:kernel:boundaries` and applicable existing conformance suites (GK03/GK19) when touching boundaries. Add a scoped mathematical suite, provisionally `npm run test:math:kernel`, early; extend it per commit. Confirm actual scripts before reporting results. Existing version and platform fixtures remain required.

A work item is accepted only if its positive and negative fixtures pass, documentation and operation capabilities agree, no regressions appear in impacted workbenches, and evidence is attached. For numerical results specify units, tolerance and method; compare mixed absolute/relative error, not relative error alone near zero. For exact results use independently checkable identities. Proposed tolerances below are fixture-specific, not universal mathematical guarantees.

## 3. Phase MK-A — Mathematical foundations (2.1)

### MK-A01 — docs(kernel): establish native mathematical kernel architecture

- **Purpose:** Establish the extension boundary before any new computational library is added.
- **Dependencies:** Existing GK20/F08/GK03; pin actual baseline.
- **Implementation:** Audit existing parsers, math utilities, worker adapters and command schemas across Graph, Surface, Curve, Algebra, Complex and Topology. Map reuse candidates and duplicated logic. Author ADR with ownership, package graph, schema policy, capability policy, threat model and explicit non-goals (full CAS, arbitrary code execution, replacing the application kernel).
- **Deliverables:** ADR, current-vs-target package inventory, operation registry skeleton, migration/test plan, baseline CI evidence. Proposed docs under `docs/kernel/math/`.
- **Acceptance:** Existing boundaries and GK19 test gate run against baseline; report any pre-existing failures. No changes to v1 documents; dependency graph never points core/kernel at UI, host or feature math. Identify actual parser entry points before future migrations.
- **Exit:** Reviewed ADR and baseline SHA; no runtime behavior change.

### MK-A02 — feat(math): versioned expression AST and canonical encoding

- **Purpose:** Represent mathematical expressions independently of JS, Sage and Wolfram syntax.
- **Dependencies:** A01.
- **Implementation:** Define discriminated nodes for Integer, Rational, Decimal, Symbol, constants, Add, Multiply, Power, function application, Eq and bounded collections. Define symbol IDs, scope/binding conventions and exactness. Store arbitrary integer values as canonical decimal strings; allow future extensions only through a versioned schema. Strict validators reject malformed, oversized or deeply nested inputs. Canonical encoding is deterministic without unsafe algebraic rewrites.
- **Deliverables:** AST types, codec, validation, canonical hash, fixture corpus, minimal adapter operation schemas (differentiate/simplify/evaluate).
- **Acceptance:** Parse/serialize the tree for x²+sin(x); round-trip preserves type, binding and exact values, e.g. 9007199254740993. Reject unknown nodes, cyclic inputs, invalid rationals, excessive depth and future unsupported versions; equivalent canonical serialization hashes identically.
- **Exit:** Typed interface ready for Native, Sage and Wolfram development; no requirement to finish the full native CAS before external adapter work.

### MK-A03 — feat(math): typed numbers, domains and mathematical objects

- **Purpose:** Establish the type system for reliable mathematical operations.
- **Dependencies:** A02.
- **Implementation:** Add integer, rational, approximate real/complex, vector, matrix, interval, finite set, equation, function and parameter types. Distinguish domain from representation and exactness. Define stable result variants: value, conditional, unresolved, unsupported; include explicit diagnostics. Set dimension/shape and coercion rules. Reserve advanced algebraic numbers, rings, fields and tensors for later extensions rather than pretending completeness.
- **Deliverables:** Type/domain descriptors, inference/validation utilities and errors.
- **Acceptance:** Reject incompatible matrix shapes; distinguish scalar, vector and matrix; reject unsupported coercions; rational + rational remains exact, approximate inputs remain approximate; complex output carries branch semantics as relevant.
- **Exit:** Common typed values usable by symbolic, numerical and adapter layers.

### MK-A04 — feat(math): arbitrary-size exact integer and rational arithmetic

- **Purpose:** Provide a deterministic offline exact arithmetic baseline.
- **Dependencies:** A03.
- **Implementation:** Implement signed BigInt arithmetic, Euclidean gcd, normalized rational pairs (positive denominator, reduced by gcd), comparison, powers with bounded work, and JSON codecs. No float conversion except explicit approximation. Enforce operand and output bit-length limits.
- **Deliverables:** Arithmetic library, native tests, edge-case and property fixtures.
- **Acceptance:** 1/3+1/6=1/2 exactly; gcd(84,30)=6; (-2)/(-4)=1/2; large integers beyond JS safe range preserve precision. Denominator zero produces domain error; reject resource-bound-exceeding exponents. Verify distributivity and normalization with seeded random fixtures.
- **Exit:** Arithmetic usable on supported desktop, web and mobile JS runtimes (test host capabilities).

### MK-A05 — feat(math): assumptions, domains and conditional results

- **Purpose:** Ensure transformations preserve mathematical meaning.
- **Dependencies:** A03, A04.
- **Implementation:** Introduce immutable assumptions (real, complex, integer, positivity, nonzero, interval), domain constraints, contradiction detection for supported cases, and tri-state predicate evaluation. Attach conditions and obligations to results. Preserve original domain restrictions through cancellation and power rules. Specify principal branches for complex functions.
- **Deliverables:** Assumption context, predicate checker, conditional-result metadata and tests.
- **Acceptance:** sqrt(x²)=|x| for real x and simplifies to x only under x≥0; (x²−1)/(x−1) becomes x+1 with x≠1; contradictory x>0 and x<0 is rejected; unknown propositions remain unknown. Complex log/power identities are not applied blindly.
- **Exit:** Symbolic rules can explicitly declare required assumptions.

### MK-A06 — feat(math): safe parser, formatter and LaTeX export

- **Purpose:** Build the portable mathematical input/output layer.
- **Dependencies:** A02–A05.
- **Implementation:** Define grammar, precedence and associativity; support literals, symbols, functions, equations, parentheses, supported implicit multiplication and standard mathematical syntax. Implement canonical pretty-printer, LaTeX output and source spans. Avoid eval/new Function and never trust raw backend strings. LaTeX import, if offered, supports only an explicitly documented subset.
- **Deliverables:** Parser, formatter, diagnostics, public grammar and parser compatibility fixtures.
- **Acceptance:** -x² means −(x²); powers are right-associative; sin(x), 2x where documented, nested fractions and equations produce expected ASTs. parse(print(AST)) preserves semantic structure; invalid syntax identifies span; injection strings, unknown functions and excessively nested expressions rejected.
- **Exit:** Shared parser ready for incremental adoption; unsupported old syntax is explicitly reported, not silently changed.

### MK-A07 — refactor(graph,surface): bridge existing expressions to shared AST

- **Purpose:** Prove native foundation in actual workbenches without risky wholesale migration.
- **Dependencies:** A06; use existing numerical preview adapter until C01.
- **Implementation:** Add compatibility translators to Graph and Surface expressions, keeping legacy stored text and IDs. Compare old/new grammar and preview behavior; preserve fallback to the legacy path for explicitly unsupported syntax, visibly labeled. Add opt-in flag and inspector AST view. Domain adapter continues to own document commands.
- **Deliverables:** Compatibility bridge, migration/rollback documentation, fixtures and workbench smoke tests.
- **Acceptance:** Existing saved graph and parametric torus open and render equivalently; editing a parameter creates one structural revision; undo/redo and save/reopen preserve original expression and object IDs. Unsupported syntax does not corrupt files; feature flag restores legacy path.
- **Exit:** Foundation integration proven, no scientific or installed-app regression.

## 4. Phase MK-B — Native symbolic mathematics (2.1)

### MK-B01 — feat(symbolic): bounded expression rewriting

- **Purpose:** Provide deterministic, composable symbolic transformations.
- **Dependencies:** A05, A06.
- **Implementation:** Implement pattern matching, rule registry with IDs and preconditions, bottom-up traversal, bounded fixed-point rewriting and cycle/size protection. Separate structural normal form from mathematical simplification. Emit rule application metadata; never rewrite through an unknown assumption.
- **Deliverables:** Rewrite engine, rule registration interface, configurable work budget.
- **Acceptance:** Neutral-element rules terminate; repeat rewriting is idempotent on supported normal forms; cyclic rules hit a deterministic bound; prevent 0·undefined collapsing to zero and x/x collapsing without appropriate domain constraints.
- **Exit:** Reusable safe rewriting infrastructure.

### MK-B02 — feat(symbolic): exact simplification and substitution

- **Purpose:** Provide common native CAS operations.
- **Dependencies:** B01, A04.
- **Implementation:** Add exact folding, collecting terms, flattening associative operations, safe rational normalization, capture-avoiding substitution and selected trigonometric identities. Retain exclusions and conditional metadata; avoid treating all noncommutative values as commutative scalars.
- **Deliverables:** simplify/substitute APIs, operation capabilities and examples.
- **Acceptance:** 2x+3x=5x; x²+1 at x=3 gives 10; sin²(x)+cos²(x)=1 in supported semantics; substitute without variable capture; preserve original x≠1 restriction after cancellation; unsupported terms stay unresolved.
- **Exit:** Native symbolic console can operate on common expressions.

### MK-B03 — feat(symbolic): symbolic differentiation

- **Purpose:** Make native differentiation available for function and geometry analysis.
- **Dependencies:** B02.
- **Implementation:** Implement constants, symbols, sums, products, quotients, integer powers, chain rule, selected elementary functions; support partial and higher derivatives with a work limit. Represent non-differentiability and unsupported derivative nodes explicitly.
- **Deliverables:** differentiate and partialDerivative APIs, rule IDs and analytical fixture suite.
- **Acceptance:** d(x² sin x)/dx=2x sin x+x² cos x; d(sin x/x)/dx=(x cos x−sin x)/x² for x≠0; gradient of x²y+sin(xy) matches analytical components; absolute-value derivative at zero is not reported as regular.
- **Exit:** Enables Graph derivative tools and native parametric differentiation.

### MK-B04 — feat(algebra): exact polynomial arithmetic

- **Purpose:** Support foundational algebra and future number theory.
- **Dependencies:** A04, B02.
- **Implementation:** Sparse univariate polynomials over Z/Q with explicit variable/domain, normalization, addition, multiplication, expansion, division over Q, derivative and monic gcd. Validate supported coefficient domains; impose degree/term limits.
- **Deliverables:** Polynomial type, conversions to/from AST, arithmetic and exact identity tests.
- **Acceptance:** Expand (x+1)³; verify dividend=quotient×divisor+remainder and degree bound; gcd(x²−1,x−1)=x−1; division by zero polynomial rejected; multivariate/unsupported coefficients return unsupported.
- **Exit:** Polynomial-specific exact operations available without Sage.

### MK-B05 — feat(algebra): basic factorization, equation solving and integration

- **Purpose:** Expose practical bounded CAS capabilities.
- **Dependencies:** B03, B04.
- **Implementation:** Rational root search with explicit limits; linear/quadratic exact solver, repeated roots and root multiplicity; bounded factorization over supported domains; simple polynomial antiderivatives, explicitly scoped. Distinguish no solutions, all solutions, partial solution and unsupported. Include constants of integration and restrictions.
- **Deliverables:** solve/factor/integrate APIs and declared capability subset.
- **Acceptance:** x²−5x+6=0 yields {2,3}; x²−1 factors and reconstructs exactly; repeated root multiplicity preserved; x²+1 behaves differently over R/C; integral x³ dx=x⁴/4+C; verify differentiation of result. Unresolved higher-degree cases not presented as complete.
- **Exit:** Basic algebra workbench operations native; advanced CAS delegated explicitly.

### MK-B06 — feat(algebra): exact linear algebra

- **Purpose:** Enable inspectable matrix and vector computations.
- **Dependencies:** A03, A04, B02.
- **Implementation:** Typed matrix operations, exact row reduction, rational determinants, rank, inverse, linear systems, nullspace, and row-operation traces. Use exact arithmetic and defined shape limits; symbolic entries outside supported classes remain unresolved.
- **Deliverables:** Matrix library, RREF trace and integration contract.
- **Acceptance:** For [[1,2],[3,4]], determinant −2 and inverse product I exactly; singular inverse rejected; inconsistent and underdetermined systems correctly classified; verify rank/nullspace and exact residual. Reject nonrectangular arrays.
- **Exit:** Linear Algebra and Topology fixtures can reuse exact primitives without changing existing topology authorities.

### MK-B07 — feat(math): replayable mathematical derivations

- **Purpose:** Expose how native mathematical results were produced.
- **Dependencies:** B01–B06.
- **Implementation:** Define step records (input/output hashes, rule ID/version, conditions, symbolic explanation, check status). Record only actual rule applications; cap trace size and distinguish truncated from complete traces. Store derivation artifacts through existing provenance mechanisms.
- **Deliverables:** Trace serializer, replay checker and compact derivation inspector.
- **Acceptance:** Product-rule derivation of x²sin x and rational RREF replay to exact final results; tampered step fails validation; conditional rule retains condition; truncated trace is labeled; save/reopen preserves trace provenance.
- **Exit:** Derivations can support education and research without fabricated intermediate steps.

## 5. Phase MK-C — Native numerical mathematics (2.2)

### MK-C01 — feat(numeric): portable bounded numerical evaluator

- **Purpose:** Provide a shared evaluator usable by graphing, surface sampling and numerical solvers.
- **Dependencies:** A07, B02; no dependence on external runtimes.
- **Implementation:** Evaluate supported ASTs over real/complex numeric domains with defined NaN/Inf, branch and singularity handling. Compile safe internal evaluation plans, cache by immutable expression/assumption identity, and bound work. Bridge existing Graph/Surface preview with parity tests. Distinguish precision and tolerances from exact mode.
- **Deliverables:** Native evaluator, documented function table, optional worker execution, benchmark fixtures.
- **Acceptance:** Evaluate sin(π/2)≈1, 1/x at x=0 produces explicit invalid sample, negative sqrt in real mode invalid but supported complex result in complex mode. Compare seeded existing graph and surface samples; valid discontinuities create gaps, not spurious lines; no arbitrary code evaluation.
- **Exit:** Shared native preview available behind tested rollout flag.

### MK-C02 — feat(numeric): root finding and convergence explorer

- **Purpose:** Enable interactive solving with inspectable numerical evidence.
- **Dependencies:** C01, B03 optional derivative path.
- **Implementation:** Bisection, Newton, secant and safeguarded hybrid strategy; specify stopping criteria using residual, interval width, iteration count and scale. Record iterates, bracket, method, failure reason. Handle stagnation, zero derivative, invalid brackets and non-finite values.
- **Deliverables:** Root solver, convergence trace, Graph integration prototype.
- **Acceptance:** sqrt(2) from x0=3 converges with residual ≤1e−10 in test fixture; bisection preserves valid bracket; no sign-change brackets rejected when required; iteration budget termination labeled; cancellation stops long runs.
- **Exit:** Root results distinguish converged approximation from certified bracket and failure.

### MK-C03 — feat(numeric): quadrature and integration diagnostics

- **Purpose:** Add transparent numerical integration.
- **Dependencies:** C01.
- **Implementation:** Composite trapezoid/Simpson and adaptive quadrature; error estimate, subdivisions, evaluation budget. Detect invalid samples; initially finite intervals only, with explicit policy for singularities and improper intervals.
- **Deliverables:** Integration library, method settings, Graph area/trace data.
- **Acceptance:** integral 0..1 x² =1/3 and integral 0..π sin x=2 within fixture tolerance 1e−8; reversed bounds negate result; discontinuity/invalid sample returns diagnostic; insufficient budget reports unconverged estimate rather than certified value.
- **Exit:** Native numerical integral connected to graph area and future surface integration.

### MK-C04 — feat(numeric): stable linear algebra and interpolation

- **Purpose:** Add practical numerical matrix and approximation operations.
- **Dependencies:** C01, B06 for reference comparisons.
- **Implementation:** LU with pivoting, QR for supported least squares, residual norms, conditioning warnings, symmetric eigenvalue baseline, linear and cubic spline interpolation with explicit boundary conditions. Reuse vetted compatible routines where appropriate; avoid unnecessary reinvention.
- **Deliverables:** Matrix/fit/interpolation API, fixtures and performance baseline.
- **Acceptance:** Known well-conditioned systems have relative residual ≤1e−10; pivot-required system solves; singular and near-singular matrices labeled; symmetric eigenpair residual meets configured tolerance; interpolation hits knots, duplicate knots rejected.
- **Exit:** Scientific numeric primitives ready for geometry and other modules.

### MK-C05 — feat(numeric): automatic differentiation

- **Purpose:** Compute derivatives efficiently through native expression evaluation graphs.
- **Dependencies:** C01, B03.
- **Implementation:** Forward-mode dual numbers, first derivatives, gradients and Jacobians; second-order/Hessian support for defined operations. Trace undefined derivatives and branch points. Establish API for future reverse mode if workloads justify it.
- **Deliverables:** AD evaluation, derivative result metadata, benchmark/accuracy comparisons.
- **Acceptance:** Gradient of f(x,y)=x²y+sin(xy) matches analytical gradient at seeded regular points; Jacobian of parametric torus matches B03; Hessian symmetric on smooth fixture within tolerance; abs at zero flagged; finite-difference comparison used as diagnostic, not proof.
- **Exit:** AD available for curvature, optimization and vector field analysis.

### MK-C06 — feat(numeric): ODE and optimization foundations

- **Purpose:** Provide bounded portable scientific solvers.
- **Dependencies:** C02, C04, C05.
- **Implementation:** Euler/RK4 and adaptive RK for nonstiff initial value problems; gradient descent and basic safeguarded Newton optimization; diagnostics for convergence, residual, step budget and invalid evaluations. Preserve trajectory, method, tolerances and initial conditions.
- **Deliverables:** ODE/optimization APIs and trace visualization data.
- **Acceptance:** y'=y, y(0)=1 agrees with e^t at tested points within declared tolerance; harmonic oscillator shows convergence when step decreases; quadratic minimization converges; unsupported stiff or constrained problem clearly labeled; deterministic cancellation/deadline tested.
- **Exit:** Native algorithms ready for geodesic integration and scientific workflows.

## 6. Phase MK-D — Native differential and computational geometry (2.2)

### MK-D01 — feat(geometry): shared parametric derivatives and regularity

- **Purpose:** Build a native mathematical foundation for Curve and Surface.
- **Dependencies:** B03, C01, C05.
- **Implementation:** Typed parametric maps, parameter domains, derivatives through symbolic/AD/numeric policies, tangent vectors, Jacobians, regularity classification, singularity mask and provenance. Bridge existing Surface/Curve objects by adapters, preserving identity.
- **Deliverables:** Parametric differential API and linked inspector.
- **Acceptance:** Circle tangent orthogonal to radius; torus derivatives match analytical formulas; sphere poles flagged as degenerate chart positions; singular tangent never normalized silently; finite-difference mode explicitly marked approximate.
- **Exit:** Native derivative operators usable on existing scene objects.

### MK-D02 — feat(geometry): metric and fundamental forms

- **Purpose:** Compute exact and numerical geometric invariants from derivatives.
- **Dependencies:** D01, B06, C04.
- **Implementation:** First and second fundamental forms, oriented unit normal, metric determinant and inverse where regular, area element, tangent/normal frame. Define orientation convention and numerical degeneracy policy; compute e,f,g using selected normal.
- **Deliverables:** Metric result type, inspector formulas, analytical fixture corpus.
- **Acceptance:** Torus E=(R+r cos v)², F=0, G=r² for R>r>0; plane second form zero; unit normal norm≈1 and orthogonality at regular points; reversed orientation flips second form, not first; singular inverse rejected.
- **Exit:** Fundamental forms exposed as reusable mathematical results.

### MK-D03 — feat(surface): exact and discrete curvature comparison

- **Purpose:** Make geometry-specific computation a flagship native capability.
- **Dependencies:** D02, C04; existing Mesh/Surface adapters.
- **Implementation:** Compute Gaussian curvature K=(eg−f²)/(EG−F²), mean curvature H, shape operator and principal curvatures; tangent principal directions with umbilic handling. Compare analytic curvature to existing discrete mesh estimates using aligned samples, documented estimator and error maps. Preserve color-scale semantics and singular masks.
- **Deliverables:** Curvature operator registry, result relations, comparison view and reference fixtures.
- **Acceptance:** Sphere radius a yields K=1/a² and |H|=1/a; plane K=H=0; torus K=cos(v)/(r(R+r cos v)); normal reversal keeps K and flips H; umbilic directions indeterminate; refinement study reports estimator error without asserting universal monotone convergence.
- **Exit:** Linked exact/discrete curvature result usable in Surface, Mesh and Atlas.

### MK-D04 — feat(graph): gradient, divergence, curl and field analysis

- **Purpose:** Extend Graph Field Explorer using reusable native derivatives.
- **Dependencies:** B03, C05, D01.
- **Implementation:** Scalar gradient, Hessian, Jacobian, divergence, curl and Laplacian in Cartesian coordinates; vector samples, contours, glyphs and linked inspector. Record coordinate frame and visualization scaling. Keep surface intrinsic operators separate from ambient Cartesian ones.
- **Deliverables:** Field operation registry and Graph integration.
- **Acceptance:** grad(x²+y²+z²)=(2x,2y,2z); div(x,y,z)=3; curl(−y,x,0)=(0,0,2); curl(grad f)=0 for supported smooth fixture; singular/undefined vectors hidden or flagged rather than zeroed.
- **Exit:** Graph vector/scalar fields share the kernel and document lifecycle.

### MK-D05 — feat(geometry): geodesics and intrinsic differential operators

- **Purpose:** Add intrinsic surface mathematics beyond curvature.
- **Dependencies:** D02, C05, C06.
- **Implementation:** Christoffel symbols from metric derivatives, geodesic ODE integration, surface length and area, Laplace–Beltrami for supported scalar fields. Explicit chart domain, event handling for boundaries and singularities; no general automatic atlas continuation until separately qualified.
- **Deliverables:** Geodesic result/trajectory artifact and metric operator API.
- **Acceptance:** Flat-plane geodesics straight; unit sphere great-circle trajectory agrees in regular chart within tolerance and approximately preserves speed; sphere area 4π via valid integration domain; Laplace–Beltrami of unit-sphere height equals −2z under stated convention. Chart exit terminates with reason.
- **Exit:** Geometry explorations include intrinsic curves, not only ambient visualization.

### MK-D06 — feat(atlas): link surface theory, native computation and mesh evidence

- **Purpose:** Deliver a complete scientific journey rather than isolated functions.
- **Dependencies:** D03–D05; existing Atlas integration roadmap.
- **Implementation:** Resolve Atlas routing/404 where still applicable; versioned Open in Math3D import of parameterized torus, linked mathematical source, mesh generation, curvature results, legends and singularity status. Theory links open matching formulas and derivation; create project/workbook evidence through existing document relations. No implicit external engine requirement.
- **Deliverables:** Torus journey fixture and integration tests.
- **Acceptance:** Open torus from Atlas → inspect symbolic formulas → compute exact/numeric curvature → generate mesh → compare → adjust R/r and invalidate only affected artifacts → undo → save/cold-reopen with IDs, assumptions, provenance, legend and relationships intact. Atlas link verified on actual deployment. Native journey runs offline after resources are locally available.
- **Exit:** Flagship 2.2 use case passes through real workbenches.

### MK-D07 — feat(geometry,mesh): shared native study and provenance

See [D07 geometry mesh integration](MK-D07-geometry-mesh-differential-integration.md): same-UV curvature refinement, principal directions, geodesics, source-bound Mesh promotion and replay.

### MK-D08 — feat(topology): native boundary, orientation and Gauss–Bonnet

Analyze indexed triangulated manifolds and read-only matched Atlas periodic quotients. Keep the piecewise-flat topology and original open Mesh artifact distinct.

### MK-D09 — feat(geometry,ui): native geometry field and topology visualization

Expose signed UV fields, sample probes, topology, configurable geodesic IVPs and principal direction controls in the shared study.

### MK-D10 — feat(geometry): scientific qualification and reproducible reports

Verify analytical references, exact replay, same-UV refinement and independent smooth sphere/torus curvature integrals. Record qualification checks and separate elapsed-time observations. See [D08–D10 native geometry completion](MK-D08-D10-native-geometry-completion.md). Full CI and installed application qualification remain gates.

## 7. Phase MK-E — Multi-backend interoperability (2.1–2.2, parallel track)

This phase uses F08 rather than creates another broker. Start external adapter development immediately after the AST and operation contract stabilize (A02 plus relevant type and assumption subsets). E03 can be developed on a parallel branch before the native symbolic algorithms are complete; merge only when its explicit dependencies pass. E01 can initially advertise exact arithmetic/evaluation/differentiation and expand capability-by-capability as algorithms become qualified. E01 does not imply the complete Native engine exists.

### MK-E01 — feat(backend): register Native operations with existing F08 broker

- **Purpose:** Make native mathematics a real scientific backend, not a bypass around lifecycle management.
- **Dependencies:** A02–A05; first operation implementations A04/B02/B03; F08. Add capabilities only after their individual algorithms pass.
- **Implementation:** Adapter with stable backend ID/version and per-operation capability declarations, work/input/output limits and cancellation behavior. Use existing F05 job/result contract and F08 in-process or worker transport; implement pure operation dispatch without host imports into core/kernel. Register results through existing artifact and provenance paths. Use workers for long calculations and don't advertise cooperative cancellation where unavailable.
- **Deliverables:** Native capability registry, job adapter, F08 conformance and negative fixtures.
- **Acceptance:** Submit differentiate via broker and obtain same typed result as direct native call; verify supported limits before execution; unknown operation reports capability-unavailable; cancelled, timed-out or stale result cannot attach; malformed outputs rejected; one source generation/one authoritative result path.
- **Exit:** Native engine visible consistently to all domain adapters.

### MK-E02 — refactor(backend): extend SageMath adapter to shared mathematical operations

- **Purpose:** Reuse existing Sage integration while broadening portable exact computation.
- **Dependencies:** A02–A05, F08, existing Sage adapter inventory. B04/B06 and E01 useful for comparisons but not prerequisites for early adapter work.
- **Implementation:** Map typed expressions and assumptions to allowlisted Sage operations; normalize rational/polynomial/matrix outputs, domain and conditional metadata. Probe installed/WSL availability and version, reuse existing privileged transport where proven. Stage migration of existing Sage APIs; keep compatibility facade until parity verified. Expand later into factorization, Gröbner bases, group theory, number fields and Galois groups via typed operations.
- **Deliverables:** Sage capability snapshot, translators, fixture-based contract tests and installed-engine smoke procedure.
- **Acceptance:** Exact polynomial factorization reconstructs; rational matrix rank and derivative agree with independently checked references; field/domain differences represented explicitly; malformed/unsupported expressions rejected before transport. Missing Sage leaves native workflows working; cancellation/worker crash observable. Mark real Sage test not-run when unavailable.
- **Exit:** First qualified Sage operation set with legacy parity evidence; advanced operations added only through registry entries and fixtures.

### MK-E03 — feat(backend): integrate Wolfram Engine development adapter

- **Purpose:** Access sophisticated CAS functionality without making it mandatory or granting raw execution privileges.
- **Dependencies:** A02–A05 (minimum required AST, type and assumption subset); F08, then E01 for Native differential comparisons. May commence in parallel after A02.
- **Implementation:** Detect installed licensed engine and version, use host-owned local process with bounded requests, validated structured input and allowlisted functions. Implement deterministic AST-to-Wolfram translation, structured output normalization and explicit unsupported cases. Initial operations: D, Simplify/Factor/Expand under assumptions, Solve and selected Integrate/Limit operations; extend later to Reduce, Gröbner bases, linear algebra, differential equations and scientific analysis only with qualification. Begin with controlled short-lived process; persistent process is a measured follow-up only, with isolation/reset. Never expose raw shell execution or unrestricted Wolfram Language evaluation.
- **Deliverables:** Adapter, capability probe, failure codes (not installed/not activated/license unavailable/unsupported), fixture corpus, local developer setup instructions and license-status record.
- **Acceptance:** Live licensed developer installation runs known derivative, factorization, conditional simplify and integral fixtures; compare normalized exact outputs and domains. Invalid activation detected, Math3D still launches offline, malicious input rejected, deadline/cancellation and malformed output fail safely. If engine unavailable, fixture-only tests are not live-engine acceptance. No installer redistribution or user-facing production integration until permission reviewed and documented.
- **Exit:** Development adapter qualifies separately from distribution; no automatic license claims.

### MK-E04 — feat(backend): Python scientific adapter (SymPy / NumPy / SciPy)

- **Purpose:** Supply an additional open scientific route for symbolic and numerical operations.
- **Dependencies:** A02–A05, F08, existing Python worker architecture; independent of Wolfram licensing.
- **Implementation:** Typed request dispatch into pinned Python environment; SymPy for symbolic operations; NumPy/SciPy for qualified numerical operations. Preserve rational exactness and precision metadata. Use structured bounded transport, process isolation, dependency probe and explicit cancellation. Avoid shipping arbitrary scripts through IPC or using an untrusted expression parser.
- **Deliverables:** Python backend registration, pinned optional environment manifest, capability and translator tests.
- **Acceptance:** SymPy derivative and rational operation match independent references; SciPy root/integration fixture satisfies stated error tolerances; data types and matrix dimensions checked; missing dependency produces unavailable; worker exception, invalid replies, cancellation and restart do not damage saved project.
- **Exit:** Optional Python route can be selected independently of Sage and Wolfram.

### MK-E05 — feat(kernel,ui): capability-aware backend policies and runtime manager

- **Purpose:** Give users predictable, inspectable control of execution.
- **Dependencies:** E01; E02/E03/E04 as enabled; F08 policy contract.
- **Implementation:** Operation-level Auto, Native only, manual pinned backend, verification, offline, open-source-only, exact and high-precision policies. Filter by actual capability, platform, exactness, resource limits and approved license; route deterministically with existing priority/tie-break semantics. Display requested and actual backend, version, method, fallback reason and diagnostics. Integrate with existing Services and DevShell runtime discovery, avoiding duplicate process managers. Manual pin disables fallback unless user opts in; cross-verification is explicit multiple independent jobs, not hidden retry.
- **Deliverables:** Policy configuration schema, backend selector in scientific Inspector, Runtime Manager capability matrix, route test fixtures.
- **Acceptance:** Native differentiation works offline; manual Sage pin either executes Sage or reports unavailable; exact mode cannot silently return float; high precision not claimed unless supported; unavailable optional engine discovery cannot crash app; transient idempotent transport errors retry only within policy; mathematical failure, cancellation, deadline, stale source and protocol errors do not fall back. Record actual backend in saved provenance.
- **Exit:** One selection model shared across workbenches, no contradictory per-module backend state.

## 8. Phase MK-F — Scientific verification, Kernel Lab and workflows (2.2–2.3)

### MK-F01 — feat(verification): independent scientific result verification

- **Purpose:** Make result checking a first-class capability, not a green icon based solely on successful execution.
- **Dependencies:** B04/B06, C01–C04, E01; E02/E03/E04 optional.
- **Implementation:** Register checkers for exact reconstruction, polynomial substitution, symbolic equivalence with conditions, residuals, invariant checks and numeric tolerance comparisons. Distinguish proven within supported conditions, certified numerical enclosure (only if actual rigorous method exists), numerical agreement, discrepant, inconclusive and not checked. Cross-backend orchestration uses independent broker requests with shared semantic inputs, not merely two labels for the same implementation. Persist check evidence and discrepancies independently of primary outputs.
- **Deliverables:** Verification schema, checked-result inspector and fixture corpus.
- **Acceptance:** Reject intentionally wrong factorization, wrong derivative and bad eigenvector; verify exact matrix inverse by product; check topology boundary composition ∂k∂(k+1)=0 using compatible exact matrices; matching numeric samples do not imply proof. Compare torus analytic curvature vs mesh with documented estimate; discrepancies stay visible; missing second engine marked unavailable rather than passed.
- **Exit:** Verification evidence robust enough for research workflows.

### MK-F02 — feat(ui): Math3D Kernel Lab workbench

- **Purpose:** Offer a coherent scientific workspace for mathematical evaluation, learning and development.
- **Dependencies:** B07, E01, E05, F01; use qualified numeric and geometry capabilities as available.
- **Implementation:** Add Expression Explorer (input/AST/types/assumptions), symbolic console, result/derivation inspector, backend comparison, dependency view, verification and benchmark views. Include Runtime Manager link, operation documentation, copy/export LaTeX/JSON and send result to Graph/Surface/Algebra/Workbook. Responsive compact panel for mobile where support exists; heavy debugging views desktop-first. Preserve existing project selection, command and artifact ownership.
- **Deliverables:** Integrated workbench, testable UI state specifications and accessibility/keyboard flow.
- **Acceptance:** Create expression → select operation → show native derivative and domain → optionally compare with Sage/Wolfram → inspect derivation/verification → plot → save/cold-reopen. Test loading, queued/running, cancel, success, conditional, unsupported, unavailable, stale, discrepancy, error; disabled unavailable choices explain reason. No engine needed to open Lab; no fabricated execution result.
- **Exit:** End-to-end scientific workspace not just a collection of backend settings.

### MK-F03 — test(benchmark): reproducible mathematical benchmark and conformance suite

- **Purpose:** Collect defensible scientific evidence about correctness, latency and resource use.
- **Dependencies:** E01, F01; representative qualified native and external operations.
- **Implementation:** Versioned corpus and runner with fixture IDs, seed, exact references and tolerances, backend/method/version, cold vs warm start, input size, run count, wall time, supported memory metrics and result status. Include arithmetic, algebra, derivatives, integration, roots, matrix, topology and geometry (sphere/torus/catenoid), plus unsupported and cancellation tests. Report platform/hardware and whether comparisons share algorithm/dependency. Export JSON/CSV and human-readable summary; never benchmark invalid output as success.
- **Deliverables:** Benchmark runner and evidence schema, CI smoke suite and manual full experiment instructions.
- **Acceptance:** Re-run pinned corpus and obtain stable exact answers and numeric values within tolerance; report median/p95 and sample counts (not single-run percentiles); separate startup from warm computation; record skips/unavailable distinctly; intentionally corrupted fixture detected. At least one real host measured; actual measurements required before performance claims.
- **Exit:** Reproducible research-grade baseline (not a claim of superiority over other CAS).

### MK-F04 — feat(workflow): mathematical CLI, API and reproducible journeys

- **Purpose:** Connect interactive use to automated research and the 2.1+ journeys program.
- **Dependencies:** F01–F03, existing project/workbook and mixed workspace contracts.
- **Implementation:** Introduce typed operation CLI/API with same broker, validation, policy and provenance as UI. Versioned mathematical workflow JSON with input objects, dependencies, operations, assumptions, policy, output refs and checks. Add minimal safe DSL for let/define/evaluate/differentiate/solve/plot/verify/show; translate into typed commands rather than arbitrary JS/Python/Wolfram code. Validate acyclic flows or explicit bounded loops, deterministic execution, cancellation, stale-source rejection and replay. Integrate workbook notes and artifact exports via existing mechanisms.
- **Deliverables:** CLI, workflow schema, safe DSL subset, example torus and algebra journeys, reproducibility manifest.
- **Acceptance:** Execute same derivative and torus journey via UI, CLI and workflow JSON; canonical exact result and compatible numeric output agree; source-generation/provenance retained; replay with pinned backend detects missing capability or version mismatch rather than silently switching; invalid flow, injection, cycles or stale references fail safely. Workflow save/reopen preserves dependency identity and result links.
- **Exit:** A complete reproducible mathematical environment on supported hosts.

## 9. Architecture and planned capability ownership

The following is target responsibility, not a claim of installed feature parity.

| Operation family | Native initial scope | Optional specialist |
|---|---|---|
| Expressions/exact arithmetic | AST; Z/Q; assumptions; evaluation | Sage, Wolfram, SymPy |
| Symbolic CAS | Rewrite, simplify, differentiate, polynomials, bounded solving/integration | Wolfram, Sage, SymPy for advanced operations |
| Linear algebra | Exact Q matrices; numerical LU/QR and symmetric eigen baseline | Sage, Wolfram, NumPy/SciPy |
| Graph and calculus | Native evaluation, roots, quadrature, AD, fields | Wolfram, Python |
| Differential geometry | Parametric derivatives, metric, curvature, geodesics | Sage, Wolfram, Python for comparison |
| Discrete mesh/geometry | Reuse qualified existing algorithms and native mathematical checks | CGAL/VTK, specialized workers |
| Number theory | Exact arithmetic, polynomial primitives; later modular rings and finite fields | Sage, Wolfram |
| Algebraic geometry/groups | Initial typed operations; advanced algorithms optional | Sage, Wolfram |
| Topology | Existing topology domain remains owner; native invariant checks | Sage, specialized workers |
| ODE/optimization | Bounded nonstiff solvers, basic optimization | SciPy, Wolfram |
| Certified numerics | Future outward-rounded interval arithmetic and certificates | Independently qualified specialized tooling |

### Backend protocol example (conceptual, not existing schema)

Use an existing F05 request envelope; the operation-specific payload should carry an AST version, expression, variable ID, exactness, assumptions and domain. For example operation `math.symbolic.differentiate` on x²sin(x) under x real. The response has canonical typed result 2x sin(x)+x²cos(x), validity constraints, diagnostics and optional derivation artifact. The existing broker/job metadata carries source revision/hash, backend ID/version, attempts and limits; do not duplicate or replace that authority in the payload.

Wolfram translation uses an allowlisted D operation on a constructed AST, Sage a typed symbolic differentiation operation, SymPy a typed differentiation call. Each adapter validates its returned result independently. No arbitrary backend syntax gets passed through untrusted user input.

### UI placement and product design

- Add a compact backend selector to scientific operation panels rather than make users open Runtime Manager for every operation: Auto, Native, specific available backend and Compare.
- Keep Services/DevShell authoritative for setup and diagnostics; Kernel Lab provides mathematical inspection rather than a duplicate installation manager.
- Expression Explorer: human-readable expression, AST tree, types, assumptions, original domain and inferred conditions.
- Symbolic Console: input, requested operation, engine, result with exact/approximate status, domain and output actions. Distinguish user-defined symbolic variables from shared project parameters.
- Result inspector: expression, derivation steps, numerical error/residual, backend/version, method, verification status, dependencies; expandable technical metadata.
- Backend Comparison: aligned results, semantic difference, assumptions/precision, elapsed time and verdict with inconclusive/discrepancy options.
- Graph and Surface: linked plot/scene, formulas, color scales and singular masks; compare exact vs sampled/discrete methods without overwriting source.
- Workflows and Workbook: retain one durable project, publish notes and derived artifacts as relations; no second history store.
- Mobile: focused expression/results and scene views, compact backend selector; platform-aware unsupported operations. No mandatory external runtime.

### Platform policy

| Capability | Desktop | Web | Android |
|---|---|---|---|
| Native AST, exact arithmetic, scoped CAS and numerics | Target | Target | Target, actual JS support tested |
| Native worker acceleration | Supported host-dependent | Web worker | Host-dependent |
| WASM acceleration | Future | Future | Host-dependent future |
| Local Sage/Wolfram/Python | Optional qualified/authorized setup | Not local by default | Not local by default |
| Remote engine | Optional separate service and permission | Optional | Optional |
| CGAL/VTK | Existing supported routes | Capability-dependent | Capability-dependent |

Use TypeScript first. Consider Rust/C++/WASM only after measured bottlenecks and platform tests. Offline target means the app and advertised Native operations work without optional engines or network, not that every advanced CAS operation becomes native.

## 10. Scientific flagship journey — torus

Let r(u,v)=((R+r cos v)cos u,(R+r cos v)sin u,r sin v), with R>r>0 and u,v in [0,2π). The parameter r is the minor radius and the bold position vector is the surface map.

Analytical references:
- E=(R+r cos v)², F=0, G=r².
- K=cos(v)/(r(R+r cos v)).
- With the outward normal and shape operator S=−dN, H=−(R+2r cos v)/(2r(R+r cos v)); a reversed normal flips H but not K.
- Area=4π²Rr.

For R=3 and r=1, K at v=0 is 1/4, v=π/2 is 0, v=π is −1/2. These are exact reference values, not benchmark measurements.

1. Open a torus from the Surface Atlas, preserving typed input and assumptions.
2. Inspect r, derivatives, metric, normal and symbolic curvature via Math3D Native.
3. Generate mesh and evaluate exact K on samples; compare to the discrete curvature estimator with refinement and error diagnostics.
4. Use diverging curvature legend centered around zero, with invalid/degenerate samples separately masked. Show principal/mean curvature as separate selectable quantities.
5. Optionally compare exact formula with Sage/Wolfram (licensed where applicable), showing actual engine/method and domain.
6. Change R or r; only dependent results, mesh and color map become stale/recompute. Undo and redo.
7. Save project, close application, reopen installed application; locate original source, result linkage, provenance, legend and verification.
8. Export Workbook and machine-readable workflow; reproduce via CLI without opening UI.

This is the primary integration demonstration and should become a stable regression fixture and scientific publication example.

## 11. Dependency and merge order

| Track | Logical ordering |
|---|---|
| Foundation | A01 → A02 → A03 → A04/A05 → A06 → A07 |
| Symbolic | A05/A06 → B01 → B02 → B03/B04 → B05/B06 → B07 |
| Numerical | A07/B02 → C01 → C02/C03/C04/C05 → C06 |
| Geometry | B03/C05 → D01 → D02 → D03; D04 parallel; D05 after C06; D06 after D03–D05 |
| Backends (early parallel) | A02 operation contract → type/domain subsets → E01/E02/E03/E04 independently → E05 |
| Verification and research | F01 after required core operations; F02 after E05/F01; F03 may parallel F02; F04 after F01–F03 |

Phase numbering describes the work breakdown, not a requirement to execute each phase serially. For a first vertical slice, implement A01–A06, B01–B03, initial E01 and the minimal E03 developer operation in parallel, then E05/F01/F02 minimal integration. Expand rather than wait for all 35 commits. Do not mark the full commit done until all its exit criteria are satisfied. If split across PRs, maintain the parent work item and record child SHAs.

## 12. Release gates

| Gate | Objective evidence |
|---|---|
| MK-AC01 Offline | Fresh launch and advertised Native operations with optional engines disabled and no network |
| MK-AC02 Portability | Same canonical expression fixture across supported JS runtimes |
| MK-AC03 Exact/domain | Exact arithmetic and conditional simplification fixtures |
| MK-AC04 Symbolic | Analytical and reconstruction fixtures; unsupported cases labeled |
| MK-AC05 Numerics | Residuals, error bounds/estimates and algorithm status visible |
| MK-AC06 Routing | Deterministic F08 capability/policy tests with attempts and actual backend |
| MK-AC07 Unsupported | Capability-unavailable vs scientific failure tests; no silent degradation |
| MK-AC08 Isolation | Untrusted input, malformed responses, allowlist and process privileges tested |
| MK-AC09 Staleness | Changed source cannot receive late result; cancellation and deadline |
| MK-AC10 Persistence | Save/cold-reopen preserves expressions, assumptions, results, provenance and links |
| MK-AC11 Compatibility | Existing v1 document fixtures, regression checks and migrations |
| MK-AC12 Cross-host | Desktop, browser, supported Android tests; explicit skipped/unsupported evidence |
| MK-AC13 Licensing | Written authorization or applicable reviewed license before production Wolfram distribution/use; optional development route remains separate |
| MK-AC14 Reproducibility | Pinned workflow, fixtures, evidence and CLI replay |

Existing Math3D 2.0 scientific acceptance and installed application E8 qualification are independent; re-run applicable tests for changed release candidates. Source-built success alone is not installed-app qualification.

## 13. Release allocations and priority

| Release | Proposed outcome |
|---|---|
| 2.0 | Close current E8 and retain existing kernel boundaries; no dependency on new roadmap |
| 2.1 | A and B foundations; initial Native adapter, Sage/Wolfram/Python development integration as qualified, backend selector, first symbolic Kernel Lab slice |
| 2.2 | C and D native numerical/geometry, full torus journey, scientific verification, broader backend and Kernel Lab integration |
| 2.3 | F scientific benchmarks, CLI/API/workflows, publishable reproducible experiments |
| 3.0+ | Advanced native math, discrete algebra/number theory, certified numerics, extensible language and mature multi-engine ecosystem |

These allocations are proposed, not dates or release commitments.

Immediate priority:
1. MK-A01 — actual repository audit and ADR.
2. MK-A02 — portable AST and typed operation boundary.
3. MK-A03–A05 — types, arithmetic and assumptions.
4. MK-A06 — supported syntax and migration strategy.
5. Early Native differentiator and Wolfram/Sage development adapter vertical slice; do not wait for the full native kernel.
6. Demonstrate derivative in Kernel Lab with Native and an optional independent backend, verify and save/reopen.
7. Continue toward torus journey and scientific benchmark.

## 14. Future extension backlog (not included in the 35 commits)

After qualification, define additional individually tested commits for multivariate polynomial rings, modular arithmetic, finite fields, algebraic numbers and number fields, Gröbner bases, group theory and permutation actions, graph algorithms, combinatorics, tensors/differential forms, certified interval arithmetic with outward rounding, arbitrary precision, PDE discretization and GPU/WASM acceleration. Extend the mathematical operation registry without pretending optional backend features have native implementations. Prioritize user journeys and independent verification rather than a checklist aiming to reproduce a complete existing CAS.

## 15. Tracking template

Use this template for each planned commit as it is implemented:

| Field | Value |
|---|---|
| Roadmap ID | MK-... |
| Commit SHA / PR | Pending |
| Baseline / merge SHA | Pending |
| New/changed operation IDs | Pending |
| Host/backend/version | Pending |
| Test commands / fixture counts | Pending |
| Positive/negative outcomes | Pending |
| Evidence paths / CI URLs | Pending |
| Gate status | Not run |
| Known limitations / follow-up | Pending |

## 16. Review limitations

This roadmap derives from the previously inspected GK20, F08 and GK03 documentation and the mathematical kernel proposal. The complete current repository code and current CI status were not audited for this document. Package paths, script names, operation identifiers, commit order and release allocations are proposed. All 35 commits are planned work items, not actual Git objects; no code was changed, pushed or tested. MK-A01 must reconcile proposed structure, operation coverage and tests against the live repository before implementation.


