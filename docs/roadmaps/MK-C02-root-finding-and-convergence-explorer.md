# MK-C02 — Root finding and convergence explorer

Status: native bounded one-dimensional real root finding, inspectable convergence history, optional exact polynomial enclosure verification and a Graph Calculus Explorer prototype. Builds on C01 evaluation plans and optionally B03 derivatives and B04 exact polynomial arithmetic.

## Native APIs

- `solveMathematicalRoot(request, control?)`: request includes a portable scalar AST, selected variable ID, finite free-symbol bindings, optional A05 assumptions, and method settings. The real C01 plan is compiled once and used for every function sample.
- `solveGraph2DNativeRoot(document, objectId, settings, control?)`: uses the explicit Cartesian source AST, current parameter values and authored domain (including open endpoints). A07/C01 conversion preserves Graph log=log10 and does not widen syntax; unsupported expressions fail explicitly instead of dispatching to a legacy or remote solver.
- `MathematicalRootResult`: method, resolved policy, status/reason, binary64 precision, residual-qualified root or null, best observed sample, numerical sign bracket or null, optional exact certified bracket, counts and immutable convergence trace.

| Method | Strategy |
| --- | --- |
| Bisection | Requires finite increasing bounds and opposite nonzero endpoint signs, or an endpoint already meeting residual tolerance. Each accepted midpoint retains the sampled sign bracket. |
| Newton | Initial point; uses a fully qualified symbolic B03 derivative when available, otherwise explicit finite differences on the regular real domain. Zero/invalid derivative, nonfinite/out-of-domain step and stagnation stop explicitly. |
| Secant | Two distinct initial points, scaled residual difference; equal residuals/degenerate step report failure. |
| Safeguarded hybrid | Requires a sign-changing bracket; tries Newton then secant within the central half of the interval, otherwise bisects. Accepted steps preserve the sign bracket and force interval contraction. |

Finite differences use a scale-dependent step (cube root of binary64 epsilon times max(1, abs(x))), central when both probes are available and one-sided when only one is valid. An unresolved B03 condition is not promoted to an unconditional derivative. The function itself is always evaluated through C01, including assumptions and domain checks. The solver seeks one scalar root, not an exhaustive root set, and does not imply uniqueness.

## Stopping and evidence

Defaults: absolute residual <= 1e-10, absolute x tolerance 1e-12, relative x tolerance 1e-10. Width tolerance is max(absolute x tolerance, relative x tolerance times max(abs(left), abs(right))). The corresponding step threshold for open Newton/secant methods detects stagnation, **not convergence**. Bounded representable endpoints can stop further interval contraction. No numeric sample or small step alone establishes a mathematical root.

- `converged`: observed absolute residual meets the requested tolerance. The result is a binary64 approximation, not an exact root or a distance-to-root guarantee.
- `bracketed`: sampled sign change retained to width tolerance or the representable interval limit; residual requirement not necessarily satisfied. Root field stays null.
- `certifiedBracket`: a separate optional proof for exact rational univariate polynomial recipes with no explicit assumptions. B04 conversion proves a globally defined polynomial form and hence continuity; exact binary64 endpoint rationals are evaluated by exact Horner arithmetic, and endpoint signs must strictly oppose and agree with sampled signs. The record contains the exact endpoints and exact function values proving existence inside the interval. This does not certify uniqueness, the numerical root approximation, or general transcendental expressions. Conversion is separately bounded to 1024 polynomial work units and B04/A04 degree/coefficient caps; exact verification can fail or be omitted without falsely certifying anything. It checks deadline/cancellation while evaluating endpoints.
- `failed`, `unsupported`, `limit`, `cancelled`: explicit reasons, no falsely converged root. A sign change over a pole can remain observed sign evidence but cannot yield a polynomial certificate. No sign-change bracket is rejected even when an even-multiplicity root might exist.

Each trace row records the actual evaluated x, f(x), absolute residual, iteration number, applied method, step size (null if unavailable/overflowed), derivative value and source where used, and retained bracket endpoints. Initial samples are recorded separately from iteration counts. Failed sample attempts are reflected in evaluation counts/reason, not fabricated numeric rows. The trace is an immutable prefix; aborted/invalid computations cannot publish a residual-qualified root.

Defaults: 80 iterations, 512 numerical evaluations, 200000 C01 work operations. Hard limits 256/1024/500000. C01 per-sample limits and source AST constraints still apply. The optional B03 derivative preparation is bounded to 20000 symbolic work units; optional polynomial certification has the separate cap above. Deadline and cooperative cancellation are checked before evaluations and between iterations; these are algorithmic limits, not strict real-time guarantees.

## Graph integration

Open Graph → Calculus Explorer → Roots. Choose the selected explicit function, a method, starting points or bracket, residual tolerance and iteration limit. Run native search, inspect status, residual, sampled/certified bracket, derivative source and work counts; the convergence chart shows log absolute residual and the sample slider highlights its actual point and bracket in the Graph plot. Export JSON through the existing calculus export mechanism (source identity, expression, parameters and result). No saved document changes, new construction authority, external backend or implicit fallback.

The dedicated renderer worker executes bounded root search, supports cancellation via termination, and times out after three seconds including startup. Stale source/settings results and overlays are discarded. Hosts without worker construction support use a short bounded synchronous fallback; that fallback has no interactive cancellation button. The Graph bridge deliberately retains rounded decimal leaves, so native exact-polynomial certification may be unavailable even for a visually polynomial legacy expression; do not promote rounded leaves to exact values solely to obtain a certificate.

## Qualification

- sqrt(2), starting Newton from 3, bisection, secant and hybrid converge within residual 1e-10.
- Strictly nested sign brackets, tested exact polynomial endpoint certificates, finite difference fallback, endpoint root, no-sign-change rejection, open bounds, degeneracy and stagnation, poles/invalid samples, huge endpoints, assumption/parameter binding, cancellation and work budgets.
- Graph root adapter retains parameterized source/domain and log dialect; unsupported conversion explicit; Graph lab and Roots entry covered by static-render tests.
- 21 new tests, 498 cumulative native math tests in 19 files; 29 additional Graph regressions in six files. Scoped strict TypeScript and dependency-boundary check passed. Worker termination is implemented but interactive desktop/mobile qualification and remote CI remain separate gates.

Next: MK-C03 — quadrature and integration diagnostics (composite trapezoid, Simpson, adaptive quadrature, error and subdivision evidence, finite interval domain and budget policy).
