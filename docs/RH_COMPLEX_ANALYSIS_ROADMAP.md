# Math3D — RH Laboratory and Complex Analysis

**Roadmap RH-S01–RH-S16 · 29 December 2026**  
**Implementation repository:** `expert10000/Math3D`  
**Research repository:** `expert10000/riemann-hypothesis-reconstruction`  
**Second local worktree:** `C:\Math3D-RH`  
**Proposed feature branch:** `feature/rh-complex-analysis`  
**Status:** implementation specification, not completed functionality or a claim that RH has been proved.

## 1. Mission

Build a reusable Complex Analysis workspace inside Math3D, starting with real exponentiation and progressing mathematically to complex powers, discrete Dirichlet terms, series, analytic continuation, and zeta-function analysis. Integrate with the RH research repository without mixing computational evidence with formal proof.

Mathematical progression:

```text
Real powers a^b
  → complex powers a^z and z^w
  → Dirichlet terms n^(-s), s = sigma + i t
  → partial sums S_N(s)
  → convergence and remainder analysis
  → eta and analytic continuation
  → complex domain, critical strip and critical line
  → zeros, Euler products, functional equation and prime functions
  → cross-verification and RH Proof Explorer handoff
```

The first release is intentionally useful for general complex analysis, not restricted to RH. Scientific correctness, interaction, reproducibility, and graceful failure take precedence over feature count.

### 1.1 Constraints

- Native Math3D kernel and existing Project contracts remain primary. Reuse Graph, Curves, Field Explorer, Notebook, mathematical command registry, inspector/report components, and guided/full viewer conventions wherever they already support the needed capability.
- Add a dedicated Complex Analysis work area within Graph/Studies first; promote it to a first-class module only if the existing navigation and architecture justify it. Avoid a disconnected app or redundant rendering stack.
- Preserve existing scene scripting, mathematical command syntax, saved projects, and module workflows. Do not silently change a shared contract.
- Optional Wolfram, Sage and Python adapters are useful independently labeled reference providers. No mandatory external/commercial provider, no automatic paid API use.
- Do not silently approximate missing or singular values by zero. Every sample has domain, validity, precision, coverage and provenance information.
- Numerical evidence is not a proof of RH. An observed small residual is not an exact root. A verified finite interval is not a universal result. All theorem and proof statuses require actual evidence.
- Work only in the second worktree; preserve the first development session, main and other branches. No auto-merge or automatic push. Use scoped local tests, meaningful local commits, and a final integration review; do not generate unnecessary hosted CI.
- Existing code and package scripts are authoritative. Audit targeted code before creating abstractions, and classify existing vs missing functionality. Do not replace working features to satisfy a proposed file name.

## 2. Architecture and responsibilities

| Area | Responsibility |
|---|---|
| Graph / Studies | Real slices, complex components, plot overlays, intervals and parameter sweeps, guided study launcher |
| Complex Analysis workspace | Complex-domain input, domain coloring, grid/critical strip, zeros/poles, linked selection, complex inspector |
| Curves | Discrete trajectories, cumulative partial sums, continuous interpolation explicitly labeled, 3D embeddings |
| Field Explorer | Scalar fields Re, Im, modulus, log modulus, phase, masks; linked probes; compatible resolution and difference views |
| Kernel | Complex number representation, principal/selected branch semantics, expressions, series, numerical algorithms and precision metadata |
| Kernel Lab / Notebook | Executable expressions, scientific reports, numerical provider parity, reproducible computation |
| Projects | Original expression, parameter values, algorithm/version, precision, selection, layout, source identifiers, history, portable export/import |
| RH Proof Explorer | Versioned research evidence links, theorem/dependency identifiers, unresolved proof obligations; no claim of formal proof from a chart |

### 2.1 Contract design (proposed; adapt to current code)

Use existing boundaries and schemas when possible. A typed complex study request should express:

- study/version ID; mathematical expression or AST; exact input decimals or rational values where supported; variables and real/complex domain; branch convention; selected reference provider.
- parameter grid or discrete range; sampling strategy; precision requested and achieved; absolute/relative error goals; computational budget; method/version; source revision; job ID.
- result records with typed complex pair (Re, Im), modulus, phase (principal vs unwrapped), validity mask and explicit reason, error estimate or certified bound (distinguish them), exact indices/coordinates, evaluated expression, branch ID, method and provenance.
- stable source and selection identity: a term n or grid coordinate is not a display-pixel identifier. Persistent selections must resolve exactly or be marked invalid/stale, not silently mapped to a nearby point.
- versioned serialization: do not serialize NaN/Infinity as ordinary numbers; use explicit statuses such as pole, branch_cut, undefined, overflow, not_computed, cancelled, stale, unsupported and unresolved.

Proposed commands, not assertions about today's registry: `M3DComplexPower`, `M3DDirichletTerm`, `M3DDirichletPartialSum`, `M3DDirichletEta`, `M3DZeta`, `M3DZetaZeroCandidate`, `M3DPrimeChebyshev`. Confirm naming conventions; support same mathematical operation through guided UI, full viewer, native command and Notebook. Do not create two numerical implementations for two viewers.

### 2.2 User experience

Main journey: **Studies → Complex Analysis → RH Laboratory → select study → Guided → Full workspace → Inspect → Report / Notebook → Save Project**.

- Guided: prominent equation, concise mathematical assumption, parameter presets/sliders with exact numeric inputs, interactive viewer, interpretation, step navigation.
- Full: reusable toolstrip; configurable split layout (complex plane, graph, 3D surface/curve, numerical table, inspector); linked probe; zoom/pan, fit, reset, grid, overlays, export, settings.
- Toolstrip: View modes, expression/parameters, components and branch mask, probes, region/interval, compare, algorithm/precision, report, Notebook. Preserve standard keyboard navigation and existing responsive patterns. Collapsible side inspector; avoid giant panels that consume the plot.
- Visual semantics: Re/Im use signed scale; modulus nonnegative; cyclic phase palette with legend; near-zero phase explicitly unreliable; discontinuities not connected; poles/missing cells masked, not interpolated through.
- All controls affect the same underlying study state. Persist equivalent state across Guided/Full, web/desktop and cold reopen as supported. Permit cancel/restart of bounded calculations; discard stale late results.
- Source/derived relationship is visible. Open exact source selection in another viewer; preserve IDs and revision. Comparison only on compatible domain/grid or with explicit, documented transformation.

## 3. Implementations and acceptance criteria

Each milestone below is a coherent, independently testable vertical slice. Commit after actual scoped acceptance. Use deterministic fixtures and record source paths, test names, method and tolerance in the progress ledger. Suggested tolerances are for well-conditioned double-precision reference cases; tighten or document alternatives using actual algorithms and backends. Exact checks should use exact arithmetic where available.

### RH-S01 — Real power foundations (P0)

**Theory:** For real a > 0 and real b, a^b = exp(b log a). Partial derivatives: d/da = b a^(b-1), d/db = a^b log a. Real-domain rules for zero, negative bases and rational/integer exponents must be explicit, not inferred from floating-point closeness. Define a product policy for 0^0 (undefined by default unless an explicit combinatorial convention is chosen).

**Kernel and UI:** Add/qualify parameterized real power evaluation, domain classification, logarithm and derivative inspection. Show a ↦ a^b, b ↦ a^b, family of exponent curves, and surface (a,b,a^b) through existing 3D capability if supported. Link the selected coordinate across sections and table. Presets b = -2, -1, 0, 1/2, 1, 2, 3; positive-base log scale; separate singular axis.

**Acceptance:**
- 2^3 = 8, 2^-3 = 1/8, 4^(1/2) = 2, 1^b = 1 for finite real b; 0^(-1) rejected; exact integer (-2)^3 = -8; nonreal result (-2)^(1/2) not returned as a real value.
- At (a,b)=(2,3), derivative in a = 12 and in b = 8 log 2; compare within 1e-10 relative or absolute tolerance.
- Sweep across a=0 without connecting invalid samples. Changing one slider updates viewer, table and inspector; exact selected parameters persist after cold reopen.
- Guided/Full viewer and native expression return consistent results; original Graph studies remain intact.

**Deliverable:** real exponentiation study, kernel tests, viewer/persistence tests and report. Suggested commit: `feat(rh): real-power study and domain contract (RH-S01)`.

### RH-S02 — Complex powers and branch semantics (P0)

**Theory:** For positive real a, a^(x+iy) = exp(x log a) exp(i y log a), modulus a^x, argument y log a modulo 2π. For complex z ≠ 0, z^w = exp(w Log_k(z)) where Log_k(z)=log|z|+i(Arg(z)+2πk). Specify Arg interval and branch-cut behavior; include boundary and branch choice explicitly. For a>0, a^s remains the single canonical Dirichlet convention.

**Kernel and UI:** Add/qualify complex arithmetic, exp/log/power, branch ID and phase. View Argand plane, circle/spiral trajectories as x and y vary, branch cut and selected k for complex base. Link modulus, real/imaginary component plots and optional 3D surface. Inspector includes principal/unwrapped phase, source expression and method.

**Acceptance:**
- 2^(1+iπ/log 2) = -2 + 0i; 2^(i2π/log 2) = 1 + 0i (within 1e-10).
- With Arg convention (-π,π], sqrt(-1)=i on principal boundary and -i on k=1; branch-cut crossing changes continuously on an explicitly tracked sheet only, not across unmarked principal-cut gaps.
- z=0 with nonpositive real exponent or ambiguous complex exponent handled by domain contract rather than fabricated values. Integer powers agree across logarithm branches.
- Selected branch, phase convention, complex coordinate and view persist; tooltip reports undefined phase at zero; test real-to-complex handoff.

**Deliverable:** Complex Power Explorer and reusable complex result type. Commit: `feat(rh): branch-aware complex power explorer (RH-S02)`.

### RH-S03 — Dirichlet Term Explorer (P0)

**Theory:** For n positive integer and s=σ+it, n^(-s)=n^(-σ)[cos(t log n)-i sin(t log n)]. Modulus n^(-σ), unwrapped phase -t log n. For σ>0, terms approach zero; for σ=0 modulus is one; for σ<0 modulus grows. Term decay alone does not establish series convergence.

**Kernel and UI:** Discrete n controls, range, parameter sweep, signed components, modulus, phase, term table and complex trajectory with optional connecting lines (display-only). Plot term index n or log n; support linked 3D embedding (n, Re, Im). For huge phase arguments, enforce precision and sampling limits rather than implying resolved rotation. Use one term record per true n.

**Acceptance:**
- n=1 gives 1+0i for finite s; n=4, s=1/2 gives 1/2; n=2, s=1+iπ/log 2 gives -1/2; n=2, s=iπ/(2 log 2) gives -i.
- Conjugation term(n, conjugate(s)) = conjugate(term(n,s)); for σ=0, modulus 1; for σ=-1, modulus n.
- Compare n^(−s) computed with positive-base complex power and explicit trigonometric formula. Validate tolerance, reject n≤0/noninteger input.
- Selected n directly links complex plane, table, Graph and Curves, preserves identity through changing sample display and save/reopen; missing term invalidates selection.
- Curves connection is explicitly discrete, not an asserted continuous mathematical trajectory.

**Deliverable:** term explorer and numerical references, reusable for general Dirichlet series. Commit: `feat(rh): discrete Dirichlet term studies (RH-S03)`.

### RH-S04 — Partial sums and vector trajectories (P0)

**Theory:** S_N(s)=Σ_{n=1}^N n^(-s), S_0=0, increments S_n−S_(n−1)=n^(-s). Partial sums are finite for every finite admissible s; they are not automatically ζ(s). The unmodified infinite Dirichlet series converges for Re(s)>1.

**Kernel and UI:** Accumulate complex values using suitable stable/compensated summation, retain terms and cumulative points; selectable start/end index and vector arrows; linked real/imaginary cumulative charts, magnitude, phase and cancellation diagnostic (e.g. |S_N| / Σ|terms| when defined). Display exact selected term and predecessor. Animated step replay optional with accessible manual stepping; cancellation-safe bounded batches.

**Acceptance:**
- S_0=0, S_1=1; S_3(1)=11/6; S_3(2)=49/36. Check incremental recurrence against independently calculated terms and conjugation symmetry.
- At s=2 and sufficient N, partial sums tend to π²/6 within documented tail bound; at s=1 demonstrate harmonic growth, not convergence. At s=1/2 show finite sums with no ζ-equality claim.
- Distinguish cancellation diagnostic from error bound; select nth vector and exact cumulative point in table and both viewers.
- Export term sequence with exact n, s, method and source revision; replay cold and during pending calculation without stale cross-selection.

**Deliverable:** cumulative vector study, native/Guided/Full parity, report. Commit: `feat(rh): stable complex partial-sum trajectories (RH-S04)`.

### RH-S05 — Convergence, truncation and accuracy (P1)

**Theory:** Absolute convergence of Σ n^(-s) for σ>1 follows from Σ n^(-σ). For N≥1, |ζ(s)−S_N(s)| ≤ N^(1−σ)/(σ−1) in this domain. Relative error needs a justified nonzero reference or lower bound; a successive difference alone is not a certificate. In σ≤1 an ordinary series remainder bound above is not applicable.

**Kernel and UI:** Show absolute tail bounds and measured/reference differences separately, adaptive N selection based on tolerances and computation budgets, convergence and cancellation plots, method/precision controls. Error metadata distinguishes mathematical truncation bound, rounding error estimate and rigorously enclosed numerical result. Flag budget exhaustion and ill conditioning; avoid global claim for a finite window.

**Acceptance:**
- s=2, N=100: absolute tail bound 0.01; observed π²/6 difference ≤0.01 and nonnegative. Check σ approaching 1 from above increases bound.
- Complex s=2+3i: compare against independently evaluated reference, include rounding margin, check conjugation.
- At σ≤1 with ordinary series, show NOT_APPLICABLE for this tail bound, no fake convergence certificate or ζ label.
- Verify extreme N, cancellation, stale worker outputs, precision and method metadata, export/replay.

**Deliverable:** convergence inspector and verified tail analysis. Commit: `feat(rh): convergence and truncation evidence (RH-S05)`.

### RH-S06 — Dirichlet eta and alternating sums (P1)

**Theory:** η(s)=Σ_{n≥1}(-1)^(n−1)n^(-s) converges for Re(s)>0, and η(s)=(1−2^(1−s))ζ(s) where defined. Dividing by the prefactor is unsafe at zeros of the denominator, s=1+2πik/log 2 (k∈Z); at k=0 ζ has a pole; the other denominator zeros require a separately valid continuation/limit, not direct quotient. A real alternating-series bound cannot be applied automatically to all complex inputs.

**Kernel and UI:** Add alternating terms and pair/group view. Compare ordinary and eta partial sums, denominator magnitude, alternative continuation availability and cancellation. Support an explicitly justified accelerated summation method only if reference fixtures and error semantics are documented.

**Acceptance:**
- η(1)=log 2 via its convergent series, η(2)=π²/12, ζ(2)=η(2)/(1−2^-1); no direct η quotient at s=1.
- Complex s=1/2+it: finite eta and ordinary sums displayed independently. At denominator-near-zero warn/refuse unsafe quotient or switch to verified method with provenance; test exact k=±1 and nearby inputs.
- Validate a complex convergence bound if supplied; otherwise label accuracy empirical/unverified. Test conjugation and stable alternating sums.

**Deliverable:** η study, method-selection boundary and inspector. Commit: `feat(rh): eta and safe alternating-series analysis (RH-S06)`.

### RH-S07 — Analytic continuation of zeta (P0 foundational)

**Theory:** ζ(s) extends meromorphically to the complex plane with a simple pole at s=1, residue 1. Ordinary series is only the absolute-convergence representation. Use an actual continuation algorithm (e.g. Euler–Maclaurin with supported remainder analysis, eta quotient away from ill-conditioned denominator, or optional verified provider). Treat pole and method transitions explicitly. Derive and document all implemented formulas and valid regions; do not label floating-point routines as rigorous without verified enclosures.

**Kernel and UI:** Zeta evaluation contract with domain, algorithm dispatch, error status, precision requested/achieved, budget and unsupported regions. Compare methods in their overlaps; report discrepancy. Build zeta expression study and Notebook command with parameter plane and slice.

**Acceptance:**
- ζ(2)=π²/6; ζ(4)=π⁴/90; ζ(0)=−1/2; ζ(−1)=−1/12; ζ(−2)=0. For well-conditioned values use independent reference and documented tolerance (target 1e-10 if method supports it). Pole at 1 is classified distinctly. Evaluate ζ(1+ε)ε near real pole and demonstrate limit 1 without mistaking finite approximation for exact identity.
- Conjugation and cross-method overlap. Test k≠0 eta-denominator roots with valid alternative or honest unavailable status.
- At σ=1/2 never substitute ordinary sums for ζ. Test near-pole, large-|t| and budget exhaustion, fallback, cancellation and reproducible export.

**Deliverable:** native zeta capability with documented domain/limitations and provider parity hooks. Commit: `feat(rh): qualified zeta continuation (RH-S07)`.

### RH-S08 — Complex function domain workspace (P1)

**Theory:** f: C→C maps two real variables to a complex value. Domain coloring encodes phase cyclically and magnitude independently; branch cuts and poles are not numeric zeros. Phase is undefined at zeros, and unwrapping requires path/dependency assumptions.

**Kernel and UI:** General expression/domain grid with real/imaginary components, modulus/log-modulus and phase fields; complex probe; contours and optional 3D modulus or Re/Im surface; Field Explorer handoff. Support split view and overlay critical lines without changing raw data. Adaptive sampling near sharp variation, with mask and resolution metadata. Avoid claiming all features found by pixels.

**Acceptance:**
- f(z)=z: origin zero and expected quadrant phases; f(z)=1/z: origin pole; principal log/sqrt cut explicitly represented. f(z)=z²: phase degree 2 around a nonsingular loop (sampled display; winding proof separate).
- Probe at 1+i gives f(z)=z²=2i. Linked Graph section and domain probe use true source coordinate. Compare identical source grids → zero where valid; incompatible grids rejected or explicitly resampled without pretending exact equality.
- Test narrow and wide layouts, zoom, precision change, cancellation, invalidation and Project cold reopen.

**Deliverable:** reusable Complex Analysis workspace, not RH-only renderer. Commit: `feat(rh): complex domain coloring and linked fields (RH-S08)`.

### RH-S09 — Critical-strip explorer (P1)

**Theory:** ζ's nontrivial zeros lie in 0<Re(s)<1; the RH asserts they all have Re(s)=1/2. A finite numerically sampled strip cannot establish RH. The pole s=1 and negative even trivial zeros are distinct from nontrivial zeros.

**Kernel and UI:** Viewport presets for critical strip, boundaries and critical line; domain field magnitude/phase; probe and region selection, supplied t range and resolution. Slice at fixed t or σ, linked 3D surface, inspector showing method, accuracy and candidate markers. Region reports list coverage and unresolved cells; never label unsearched areas zero-free.

**Acceptance:**
- At s=2, known nonzero; negative even trivial zero marked outside strip; at the pole mask; sample near first positive zero ordinate t≈14.1347251417, compare independent complex reference. No exact-zero claim from rounded ordinate.
- Toggle critical line and boundaries without changing data; zoom into a region and track new sample grid/provenance; test t sign and conjugation.
- Saved viewport/region, precision, method, selected coordinate and source revision survive reopen. Unresolved cells are visible, and near-zero color scale is explained.

**Deliverable:** RH critical strip viewer and research presets. Commit: `feat(rh): critical-strip scientific workspace (RH-S09)`.

### RH-S10 — Critical line and Hardy Z-function (P1)

**Theory:** Let θ(t)=Im log Γ(1/4+it/2)−(t/2)log π using a continuous branch along t (θ(0)=0), Z(t)=exp(iθ(t)) ζ(1/2+it), real for real t. Numerical leakage of Im Z is diagnostic; phase discontinuities must not become false roots. Use actual qualified log-gamma; mark unavailable if absent.

**Kernel and UI:** Linked graphs Re ζ, Im ζ, |ζ|, continuous θ, Z and imaginary leakage; t interval, cursor, bracket candidate selection, compare methods/precision. Show exact source t not merely pixel coordinate.

**Acceptance:**
- At t=0, θ=0 and Z(0)=ζ(1/2)≈−1.4603545088. At real sample t, verify small imaginary residual of Z at appropriate tolerance and report method.
- t≈14.1347251417, 21.0220396388, 25.0108575801: expected near-root candidates; verify actual bracket sign changes where available and independent reference. Check t→−t symmetry and continuous θ across sampled intervals.
- Do not certify absence of even-multiplicity zeros from sign changes. If algorithm has only bracket search, report exact limitation.
- Full/Guided/Notebook and saved probe use same t and algorithm ID.

**Deliverable:** Hardy Z and line explorer. Commit: `feat(rh): Hardy Z and critical-line probes (RH-S10)`.

### RH-S11 — Zero candidates, refinement and verification (P1)

**Theory:** Distinguish a sampled minimum, numerical root candidate, sign-change bracket, verified enclosure and mathematically certified root count. Candidate residual is not a root-location bound without additional hypotheses. Argument principle may count zeros minus poles if contour avoids zeros/poles and winding/error computation is validated. Do not claim completeness from grid scans or sign changes alone.

**Kernel and UI:** Start with bounded 1D bracket refinement for Hardy Z and explicit unresolved intervals; optional complex root finder using validated derivative and initial point. Root candidate table shows coordinate, bracket, residual, precision, iterations, termination, provider and status; select marker opens exact local region. Separate finite interval from global question. Add certified interval and contour counting only if actual rigorous implementation verified.

**Acceptance:**
- Synthetic polynomial (z−1)(z+i) with known simple zeros; repeated root z² (sign changes alone fail); 1/z pole separated; unresolved contour crossing reported.
- Critical-line known first three positive zero estimates, use independent reference and documented absolute ordinate/root residual tolerances if supported, otherwise report unavailable. Explicit rounding/precision.
- Bad initial guess, budget exhaustion, near singular derivative, duplicate candidate and stale response handled without false verified badge. Save and reopen candidate with exact provenance and interval.

**Deliverable:** Root Candidate Inspector and future rigorous-enclosure contract. Commit: `feat(rh): zero search and qualification semantics (RH-S11)`.

### RH-S12 — Euler products and prime contributions (P2)

**Theory:** For σ>1, ζ(s)=Π_p (1−p^(-s))^(-1), over primes. For a finite prime cutoff P, partial product is not an infinite-product identity outside absolute-convergence domain. Prefer log-domain accumulation with explicitly tracked phase/branch, validate near denominator zeros. Prime factorization/prime lists require deterministic fixtures and bounds.

**Kernel and UI:** Sieve or existing prime primitive, finite prime product, log partial products, per-prime terms and comparison with finite Dirichlet sum and qualified ζ. Prime index vs prime value controls, table, vector/phase trajectory. Report tail bound if mathematically justified, otherwise discrepancy and method status only.

**Acceptance:**
- P=2, s=2 product 4/3; P=3 product 3/2; prime list ≤10 = 2,3,5,7. Compare direct multiplication vs log-domain method on well-conditioned samples.
- For s=2 convergence toward π²/6, show finite error with reference and increasing cutoff; for σ≤1 label exploratory finite product, no infinite-product identity or convergence claim.
- Handle factors near zero, selected exact prime identity, repeatable export and optional provider reference.

**Deliverable:** Euler Product Explorer. Commit: `feat(rh): prime-product and contribution studies (RH-S12)`.

### RH-S13 — Functional equation and symmetry (P2)

**Theory:** ζ(s)=2^s π^(s−1) sin(πs/2) Γ(1−s) ζ(1−s) at regular points, with singular/removable products treated by continuation. Completed ξ(s)=½s(s−1)π^(−s/2)Γ(s/2)ζ(s) is entire and ξ(s)=ξ(1−s). Computational products may be ill conditioned; use a stable log-gamma/combined method, not naive 0·∞. Also ζ(conjugate(s))=conjugate(ζ(s)).

**Kernel and UI:** Paired s and 1−s, conjugate and 1−conjugate(s) samples; ξ, functional-equation residual, paired fields with consistent grid/provenance, reflection and symmetry overlays. Distinguish approximate numerical residual from identity proof. Exclude ill-conditioned/unsupported points or use valid limit formulas.

**Acceptance:**
- Check ζ(−1)=−1/12 from ζ(2) via regular functional-equation factors; ξ(0)=ξ(1)=1/2 via limit (only if implemented); ξ(s)≈ξ(1−s) at several well-conditioned complex fixtures and conjugate symmetry.
- Near poles/zeros, avoid false pass from NaN/Infinity. Separate absolute and scaled residual, report precision and method. Paired probes preserve mirrored coordinates; identical field comparison behaves as expected.

**Deliverable:** functional equation and symmetry laboratory. Commit: `feat(rh): functional equation and completed xi study (RH-S13)`.

### RH-S14 — Prime-counting functions and explicit-formula experiments (P2)

**Theory:** π(x)=# primes ≤ x; θ(x)=Σ_{p≤x} log p; ψ(x)=Σ_{p^k≤x} log p. Distinguish Chebyshev θ from Hardy θ. Study ψ(x)−x, normalized differences and prime powers. An explicit-formula approximation sums nontrivial zeros with finite cutoff and needs correction terms, a precise convention at jumps, and known/unknown truncation error (e.g. ψ_0 at prime powers uses the midpoint convention). Do not use a finite zero sum to infer an unproved bound or RH.

**Kernel and UI:** Deterministic bounded prime sieve, exact counts, prime-power enumeration, linked step Graph and numerical table, compare ψ and x; optional explicit-formula study only with stated formula and correction/rounding/range. Display input x, selected prime or prime power, cutoff T, referenced zero list provenance and residual. Research-facing export supports finite experiments about prime error, not claims about eventual majorants.

**Acceptance:**
- π(10)=4, π(100)=25, θ(10)=log(2·3·5·7); ψ(10)=log(2³·3²·5·7)=log 2520; at a prime power compare left/right limits and chosen jump convention.
- Check independent small sieve/count/prime-power enumeration; test input below 2 and exact threshold. Graph step must jump at the actual integer.
- If explicit formula delivered, test away from jumps and at an explicitly adjusted jump; disclose zero list bounds and truncation error or NOT_CERTIFIED. Do not label finite error as global asymptotic evidence.
- Export underlying exact events and numerical method/provenance.

**Deliverable:** prime function explorer and optional qualified finite explicit-formula experiment. Commit: `feat(rh): prime-counting and explicit-formula experiments (RH-S14)`.

### RH-S15 — Kernel cross-verification and evidence quality (P1)

**Theory and contract:** Distinguish an analytic theorem, exact algebraic check, independent numerical agreement, numerical estimate, verified enclosure and a Lean-checked formal theorem. Higher displayed digits are not guaranteed accuracy. Arbitrary precision requires actual backend support; a double routine must never claim arbitrary precision.

**Kernel and UI:** Reference providers (native first; optional Wolfram/Sage/Python or other already integrated backend); explicit precision capabilities, method dispatch and independent reference fixtures. Design report/evidence envelope containing input serialization, algorithm/version, provider and versions, tolerance, actual precision, residual/bound type, verification status, artifact hash/source commit. For verified bounds use only justified interval/error arithmetic, otherwise record NOT_CERTIFIED. Capture comparative timing on same input and precision.

**Acceptance:**
- Run deterministic fixture matrix from S01–S14 with exact or independent reference results; record PASS/FAIL/NOT_RUN by available provider and domain. Never substitute mocks for optional real providers.
- Verify native command vs UI/Notebook same source, selected row, result status and method. Cross-check near-pole/branch/zero cases, failure isolation and unknown provider capabilities.
- Portable export/import and tamper/stale-source rejection where supported; preserve version and provenance. Distinguish certified numeric checks from tolerance checks.
- Record hardware, sample size, algorithm, actual precision, timing p50/p95, memory and cancellation; no invented performance targets or proof claims.

**Deliverable:** scientific verification reports, fixture matrix, optional reference-provider adapters and precision contract. Commit: `feat(rh): numerical cross-verification and evidence reports (RH-S15)`.

### RH-S16 — RH Proof Explorer integration and final qualification (P1)

**Theory and workflow:** A research theory obligation and a numerical experiment are different objects. A Lean declaration may be checked but conditional on hypotheses; the evidence card must show statement, assumptions, source commit, verification status and unresolved obligations. Do not mark the Riemann Hypothesis proved from conditional lemmas or experiments.

**Integration:** Create a versioned manifest/handoff for study IDs, theorem/chapter/volume identifiers, research repository revision, reproducible parameter sets, artifact URLs/hashes where authorized, and formal proof status. Study → report → Notebook → export → RH Proof Explorer link; and reverse link to open Math3D preset. Use existing research project integration only after verifying actual schema and authorization; no public publication/private-source exposure or mutation of the RH repository without explicit review. If the second repo is unavailable, ship a local manifest fixture and document integration blocker.

**Acceptance:**
- Local round-trip: launch a study from a manifest with exact s/N/method settings, reproduce report, reopen Project and resolve corresponding study/theorem ID. Reject malformed, tampered, unknown version or missing referenced source; preserve unrelated Project data.
- Display conditional/verified/unverified/unsupported statuses correctly; mock fixtures not misrepresented as actual Lean results. Read real Lean build/check output for any claimed formal status, and record theorem assumptions/axioms policy.
- End-to-end guided/full and relevant native command parity, browser/desktop cold reopen, keyboard/narrow layout, source invalidation, export and reports. Installed Windows, mobile, real optional providers or hosted CI remain separate acceptance categories; mark NOT_RUN if not tested.
- Produce final traceability matrix, qualification report, list actual commits, screenshots if available, test commands/output, blockers and integration PR recommendation. No automatic push/merge.

**Deliverable:** RH Laboratory manifest contract, integration journey, documented evidence and final local qualification. Commit: `feat(rh): proof explorer handoff and qualification (RH-S16)`.

## 4. Batch order and checkpoints

| Batch | Scope | Gate before proceeding |
|---|---|---|
| RH-B01 | S01–S04 | Real/complex domains, term/sum semantics, Guided/Full, kernel parity, exact selections/persistence |
| RH-B02 | S05–S07 | Correct domains, convergence vs continuation, independent reference, pole/denominator failure handling |
| RH-B03 | S08–S11 | Linked complex fields and critical-strip/line analysis, candidate vs verified root distinction |
| RH-B04 | S12–S14 | Prime fixtures, finite product scope, symmetry residual and bounded explicit-formula experiment |
| RH-B05 | S15–S16 | Evidence envelope, provider/precision matrix, RH manifest, full local regression and review |

Execute autonomously through the batches without waiting idly for unrelated CI. A genuine scientific or dependency blocker may be isolated; continue other safe work and report it. Do not lower scientific acceptance to meet a milestone.

### 4.1 Commit/ledger discipline

Create `docs/RH_COMPLEX_ANALYSIS_ROADMAP.md` from this document and `docs/RH_COMPLEX_ANALYSIS_PROGRESS.md`. The roadmap IDs remain stable. For each S entry record:

- start/head commit, branch, exact scope and source paths;
- status: EXISTING-VERIFIED, IMPLEMENTED, PARTIAL, BLOCKED, NOT_RUN;
- mathematical formulas, representation/branch/precision constraints and numerical tolerances;
- actual test commands, counts, exit status, evidence paths, native/backend versions;
- user journey and persisted/exported fields, screenshot or browser test evidence if available;
- local MCP calls vs targeted fallback searches; actual available usage measurement (or NOT_AVAILABLE);
- outstanding limitations and next step. Do not commit generated temporary logs, credentials or large caches.

## 5. Test strategy

1. **Mathematical unit tests:** analytic fixtures listed above, deterministic seeded property tests (monotonicity where valid, conjugation, recurrence, symmetries), extreme/singular inputs, precision and budget metadata. Use independent reference rather than the same implementation for expected results.
2. **Contract tests:** validation, version compatibility, explicit masks, no NaN JSON, source revision checks, invalid/unsupported/stale cases, Project portable import/export.
3. **Interactive tests:** actual linked selection and parameter update in Guided/Full, toolstrip navigation, cancellation, keyboard and responsive layout, inspect exact selected values, report/Notebook parity. Cold reopen from disk and browser project store, where supported.
4. **Regression:** use existing relevant Graph, Curves, Field Explorer, kernel boundary and Project suites; inspect current package.json for exact scripts. Known prior scripts include `test:graph2d:desktop:unit`, `test:curves:v1:unit`, `test:projects:contracts`, `typecheck:noemit`, `check:kernel:boundaries`, `build:core`, `build:web`. Run only if actually present. Use targeted browser/Electron tests per slice; broader qualification at batch boundary/final.
5. **Performance:** measure representative 100/1,000/10,000 terms and grid sizes 64², 128², 256² where supported; record worker limits, p50/p95, memory, precision, cancellation and stale-response behavior. Start with small appropriate budgets, profile before optimizing, no fake GPU acceleration of math computation. High-precision and contour methods may require tighter limits.
6. **Formal distinction:** numerical PASS does not count as Lean PASS; tests of manifest import do not establish an analytic theorem.

## 6. Local Codex / RTX second-thread setup

The existing `scripts/start_hybrid_codex.ps1` is intentionally tied to the original Astra branch and its recovery commit/index. Do **not** run it unchanged for RH. The existing MCP registration is `local-repo-intelligence`, its local tools include `repository_status`, `search_repository` and `analyze_locally`. Thread 1 already uses `C:\Math3D-Hybrid\data\repository.sqlite` with the Astra repository. A different worktree must never be indexed into that database.

**Immediate safe mode:** use the existing Ollama/Qwen analysis tool with a per-session tool allowlist; do not expose semantic repository search or index mutation tools. The preflight probes verify ChatGPT authentication, registered MCP, model availability and RTX visibility. The MCP may still report the original repository; treat its status as diagnostic only. Supply bounded excerpts from the actual RH working tree to `analyze_locally`; source discovery uses local Git/rg. If the tool itself is repo-bound or cannot analyze supplied excerpts without touching its index, stop using it and report the blocker. Later, inspect the actual local MCP server configuration and create a separate dedicated RH index/database before enabling semantic search. Do not guess its environment variables, rebuild Thread 1's index or change global MCP settings.

**Model:** GPT-6.2 Sol with XHigh reasoning when available under ChatGPT authentication. Main model runs in OpenAI's service; local Qwen/Nomic run through Ollama on the RTX if GPU offload is available. Both local sessions share GPU memory and throughput; do not launch a second Ollama server on the same port. Use `ollama ps` to verify actual GPU offload after a Qwen request. Do not use `--oss`, API-key mode or managed Agents API.

### 6.1 Launch from second PowerShell (Windows PowerShell 5.1 compatible)

Save this roadmap from ChatGPT to the Downloads folder under the delivered filename, then exit any idle RH Codex console with Ctrl+C or /exit. Keep Thread 1 running. Run the following in a separate PowerShell. No branch switching, index rebuild, Git push, config-file edits, or new API spend.

```powershell
$ErrorActionPreference = 'Stop'
$repo = 'C:\Math3D-RH'
$source = Join-Path $HOME 'Downloads\Math3D_RH_Complex_Analysis_Roadmap_RH-S01-S16.md'
$target = Join-Path $repo 'docs\RH_COMPLEX_ANALYSIS_ROADMAP.md'
Set-Location -LiteralPath $repo
$branch = (git branch --show-current | Out-String).Trim()
if ($LASTEXITCODE -ne 0 -or $branch -ne 'feature/rh-complex-analysis') {
    throw "Unexpected branch: $branch. Preserve existing work and check git worktree list."
}
git status --short
if (-not (Test-Path -LiteralPath $target)) {
    if (-not (Test-Path -LiteralPath $source)) {
        throw "Download the roadmap first or adjust the source path."
    }
    Copy-Item -LiteralPath $source -Destination $target
} else {
    Write-Host "Existing roadmap retained: $target"
}
$login = & cmd.exe /d /c 'codex login status 2>&1' | Out-String
if ($LASTEXITCODE -ne 0 -or $login -notmatch 'ChatGPT') {
    throw 'ChatGPT authentication not confirmed; do not switch to API-key billing.'
}
$mcp = & cmd.exe /d /c 'codex mcp list 2>&1' | Out-String
if ($LASTEXITCODE -ne 0 -or $mcp -notmatch '(?im)^local-repo-intelligence\s+.*\benabled\b') {
    throw 'Existing local-repo-intelligence MCP not enabled. Inspect codex mcp list.'
}
$models = Invoke-RestMethod 'http://127.0.0.1:11434/api/tags' -TimeoutSec 5
if (@($models.models.name) -notcontains 'qwen2.5-coder:7b') {
    throw 'Qwen Coder 7B is not installed in the running Ollama instance.'
}
nvidia-smi --query-gpu=name,memory.total,memory.used,utilization.gpu --format=csv
ollama ps
$prompt = @'
Read docs/RH_COMPLEX_ANALYSIS_ROADMAP.md. Start RH-B01 (RH-S01–RH-S04) now, then continue autonomously through RH-S16 in batch order. Work only in this worktree/branch. Use existing Math3D components and actual tests; preserve current changes. Use local-repo-intelligence repository_status only as a diagnostic and analyze_locally only with bounded excerpts from C:\Math3D-RH; do not search or modify the Astra index. If the server cannot analyze independent excerpts, use targeted Git/rg instead and report the limitation. Make local commits and update the progress ledger. No managed API, no automatic push/merge, no unnecessary hosted CI. Record actual model, reasoning level, test evidence, mathematical limitations and unfinished obligations. Numerical results are not RH proofs. Implement actual code, not just another plan.
'@
codex -m gpt-6.2-sol -c "model_reasoning_effort='xhigh'" `
  -c "mcp_servers.local-repo-intelligence.enabled_tools=['repository_status','analyze_locally']" `
  $prompt
```

Check the actual new console model/effort (e.g. status bar or /model) and available MCP tool list (/mcp where available). Do not proceed if the requested model or tool filter is rejected by the installed alpha client. Select Sol XHigh using /model if the CLI model identifier differs on your account, while keeping the per-session tool restriction. If the branch already differs deliberately, first confirm it is a separate RH branch before adapting the check. The launcher above is specified from the remote Math3D script and documented Codex configuration, but has not been executed on the user's Windows machine.

### 6.2 Verify local RTX execution

After the MCP has made a Qwen request, in a third terminal run:

```powershell
ollama ps
nvidia-smi --query-gpu=name,memory.total,memory.used,utilization.gpu --format=csv
```

The `PROCESSOR` column in `ollama ps` provides the actual placement (100% GPU, mixed CPU/GPU, or CPU). A list of installed models or visible GPU alone is not evidence that the current request ran on it. If two sessions saturate VRAM, use smaller bounded excerpts, serialize local calls, or use the existing 1.5B model if the server supports selecting it. Do not alter the first session's inference settings while it is running.

### 6.3 Reference documentation

- Existing Math3D launcher: https://github.com/expert10000/Math3D/blob/main/scripts/start_hybrid_codex.ps1
- Existing hybrid continuation contract: https://github.com/expert10000/Math3D/blob/main/docs/HYBRID_CODEX_CONTINUATION.md
- OpenAI Codex documentation: https://developers.openai.com/codex
- Ollama GPU execution check: https://docs.ollama.com/faq
- Mathematical reference (for implementation review, not proof evidence): NIST DLMF Chapter 25, Zeta and Related Functions: https://dlmf.nist.gov/25

## 7. Definition of completion

RH-S01–RH-S16 are complete only when their actual qualified scope has been implemented, the mathematical and user workflows are verified, and limitations are visible in both UI and reports. A blocked optional provider can remain NOT_RUN without invalidating independently qualified native work. Missing critical mathematics, unverified continuation, false proof statuses, broken Project persistence and incorrect source mapping remain real blockers.

Final delivery is a clean or explicitly documented local branch, reproducible tests and study presets, progress/acceptance ledger, concise integration review and known remaining obligations. No automatic publication or claim of RH proof.
