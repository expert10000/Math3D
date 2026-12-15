# MK-C05 — Native automatic differentiation

## Implementation

- C01's **same validated scalar instruction stream** is reused. Each compiled
  `MathematicalNumericPlan` exposes
  `differentiate(bindings, variableIds, { order: 1 | 2, maxWork, deadlineMs, signal })`.
  No second parser, expression source evaluation, finite-difference fallback,
  or symbolic expansion is needed to evaluate a jet.
- `mathematicalAutomaticDifferentiation.ts` implements forward-mode dual
  coefficients: primal value, gradient, and optional full symmetric Hessian.
  Coefficients propagate by chain/product/quotient/power rules. Hessian entries
  are second partial derivatives (not Taylor coefficients), with mirrored
  mixed partials. Variable order is explicit and independent of scope order.
  Independent variables/parameters have zero derivatives. Reusable scalar
  plans preserve C01's real primal operations, including signed zero.
- Arithmetic, constant and variable powers on regular real branches, sin,
  cos, tan, asin, acos, atan, sinh, cosh, tanh, sqrt, abs, exp, ln, log2 and
  log10 are supported. Domain and singularity failures retain C01 diagnostics.
  Assumptions restrict sample points; AD differentiates the ambient real
  expression, as B03 does (not a discrete-grid derivative).
- At active abs/sqrt zero, inverse trigonometric endpoints, and real powers
  lacking a regular open branch, return no qualified gradient or Hessian.
  `undefined` means the derivative is not established by this local rule,
  not a proof of nondifferentiability for the composite expression. Structural
  dependence is deliberately conservative, e.g. abs(x²) at x=0 is flagged
  even though it can be simplified. Fixed parameters and constant
  subexpressions are treated independently. Primal invalid samples,
  nonfinite derivative intermediates, unsupported complex plans, invalid
  bindings, limits and cancellation are separately reported; diagnostics
  identify the opcode index and operation where applicable.
- `differentiateMathematicalNumericVector` accepts a bounded array of genuine
  C01 plans using a common declared coordinate scope. Each row of the
  Jacobian is one component gradient; order 2 returns an array of component
  Hessians. Aggregate work accounting, failing component index, and no
  partial Jacobians upon failure. The convenience scalar function
  `differentiateMathematicalNumericExpression` compiles then differentiates.
- `compareMathematicalADWithSymbolic` computes an optional independent B03
  gradient reference, only when each derivative is complete and unconditional;
  evaluates the symbolic derivatives via C01. B03 work/trace bounded separately.
  The result describes binary64 agreement, not exact equality.
- `verifyMathematicalNumericDerivative` compares centered finite differences
  of independent primal C01 evaluations. Uses representable left/right step
  sizes (including unequal rounding), diagonal and mixed second differences;
  records sample count, actual steps and absolute deviations. Branch or
  assumption violations at perturbed samples make the diagnostic unavailable.
  Finite differences are diagnostic, never used to qualify, substitute or
  prove an AD derivative. Default relative step is eps^(1/3) for first order
  and eps^(1/4) for second order.

## Limits and integration

Real binary64 only, up to 16 selected variables, 32 vector components, 2M
coefficient-slot work units; C01 compilation remains bounded at 4,096
instructions with a 32-plan cache. AD preflights its work (one unit per
binding or assumption check, plus 1 + n + n² coefficient slots per second
order opcode, 1 + n for first order); deadline and AbortSignal checked
between operations. The 513-sample finite-difference cap bounds additional
primal evaluations, each with C01's normal operation cap, and is separate
from the AD work budget. B03 reference work capped at 100k and per derivative
at 20k; deadline/cancellation between independently bounded symbolic calls.
Binary64 underflow, overflow and round-off limitations apply; no certified
derivative error bounds, complex AD, reverse-mode AD, or higher-order jets
are claimed.

Existing native Graph and Surface preview plans expose the API without
changing existing legacy/native value evaluation authority. Tests confirm
the Graph log10 dialect and Surface gradient/Hessian reuse, and torus
Jacobian comparison. No new UI or automatic replacement of existing
curvature, root-finding, vector-field or geometry derivative paths; these
remain separate migration/qualification tasks. No new package dependency.
No document schema changes.

## Acceptance

- Analytic gradient and Hessian of x²y + sin(xy) checked at 64 seeded
  regular points, Hessian symmetry verified.
- Parametric torus Jacobian compared to B03 and analytic reference at
  multiple regular points; B03 second derivative also compared independently.
- All supported elementary functions tested against analytic first/second
  derivatives; constant/independent symbols, power and quotient rules.
- Branch, singularity, invalid assumption, work/deadline/cancellation and
  unsupported complex cases tested. Graph and Surface reusable preview
  plans checked. Finite-difference gradient/Hessian comparison and rejected
  near-domain-boundary samples checked.

Local verification: 560/560 cumulative kernel tests (27 new), 40/40 targeted
Graph, Surface, Curve and vector-field regression tests, scoped strict
TypeScript and architecture checks (2758 modules, 6914 dependencies) PASS.
Remote CI and installed application qualification remain separate.

## Seeded warm benchmark

Run `npm run benchmark:math:ad`. Node v24.24.0, Linux x64, seed 0x4d4b4335,
512 points, 7 runs per method, function x²y + sin(xy).

| Method | Median per 512 points | Max absolute gradient error | Max absolute Hessian error |
| --- | ---: | ---: | ---: |
| Order-2 forward AD | 12.94 ms | 0 | 8.88e-16 |
| Centered finite-difference diagnostic (includes AD) | 28.78 ms | 5.63e-8 | 1.58e-7 |

AD made one traversal per evaluation (36,864 coefficient-work units for
512 points); finite-difference diagnostic used 4,608 additional primal
evaluations. The second timing includes AD, so is not an isolated-method
speedup comparison. Analytic reference and errors are binary64; a zero
observed difference is not an exactness guarantee.

Next: MK-C06 — ODE and optimization foundations.
