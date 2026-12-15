# MK-C06 — ODE and optimization foundations

## Native ODE service

`solveMathematicalOde(request, control)` compiles the RHS components once
using the C01 real numerical evaluator. A common time/state scope, finite
initial state, finite time interval, optional fixed parameter bindings and
assumptions are supplied explicitly. Supports one or multiple state
components (up to 16), forward and backward integration, and a zero-width
interval with no RHS calls.

- Euler: first-order explicit fixed-step integration.
- Classical RK4: four-stage explicit fourth-order fixed-step integration.
- Adaptive RK4: compare a whole RK4 step with two half-steps; retain the
  two-half-step state and estimate local component error by the absolute
  difference divided by 15. Use the maximum component error divided by
  `absoluteTolerance + relativeTolerance * max(abs(old), abs(new))`.
  Accept when this scaled estimate is <= 1. Adjust step by a bounded safety
  factor with exponent -1/5; reject and retry within minimum/maximum step and
  attempt limits. No extrapolation correction or global error certificate.
- The accepted trajectory contains time/state points only; separate bounded
  attempt records contain actual step, acceptance flag and local estimates.
  The result distinguishes completed endpoint, invalid RHS, unsupported
  problem, unconverged step/attempt/resolution condition, computation limit
  and cancellation. A rejected or incomplete step is never published in
  the accepted trajectory. Fixed-step methods have null error estimates.
  Terminal step rounding permits a negligible extension to reach the
  requested endpoint without a spurious binary64 sliver.
- Optional initial C05 Jacobian infinity-norm diagnostic (default on):
  initial step magnitude times the norm. Large values (above 2 for Euler
  or 2.785 for RK4) trigger an advisory warning, not a spectral stability
  test or a proof of stiffness. Rejection count and smallest accepted step
  are recorded. Exhaustion at the minimum step is explicitly unresolved,
  with possible stiffness; a declared stiff problem is unsupported.
  No implicit/stiff integrator, event detection, dense output or automatic
  stiffness classification.

## Native optimization service

`optimizeMathematicalExpression(request, control)` compiles a real scalar
objective into a reusable C01 plan. Supports unconstrained minimization
with up to 16 variables and optional fixed parameters/assumptions.

- Gradient descent uses the C05 gradient and Armijo backtracking.
- Safeguarded Newton obtains the C05 Hessian and solves H d = -g via C04
  scaled pivoted LU. Accept the Newton proposal only for a usable,
  sufficiently descending direction; fall back to a gradient direction
  on singular/near-singular Hessian, unavailable Hessian or non-descent.
  Every accepted point must strictly reduce the objective and meet the
  Armijo sufficient-decrease test. Invalid candidate samples are rejected;
  the most recent rejected diagnostic is separate from terminal failure.
- Trace records initial point, accepted points, objective, gradient/norm,
  step size/norm, direction, backtracks and fallback reason. Failure to
  qualify a new derivative leaves the last accepted point intact.
- A small gradient is not proof of a minimum: after reaching the gradient
  tolerance, estimate local curvature with C04 symmetric eigenanalysis.
  Positive curvature plus the gradient criterion gives "converged";
  negative, degenerate or unavailable curvature gives "stationary", not
  a minimum claim. No global optimum certificate, constrained solver,
  or saddle-escape guarantee. Step stagnation and exhausted search/
  iteration limits return unconverged.

## Bounded execution and shared contracts

Both services return schema-versioned real binary64 evidence with normalized
settings, explicit initial point/interval and work counts. Hard limits:
16 state/optimization coordinates, 4096 accepted ODE steps, 8192 ODE attempts,
512 optimizer iterations, 48 backtracking reductions per iteration,
65536 evaluations and 4M work units per request. Defaults are smaller where
appropriate. ODE evaluation count means a vector RHS call; optimizer count
means a primal/AD objective call. Work counts C01 instructions, C05
coefficient-slot work and C04 work, not hardware FLOPs. The optional initial
ODE Jacobian diagnostic consumes its reported AD work, not an RHS call.
Check deadline, AbortSignal and trusted cooperative cancel callback between
bounded calls/steps. No user source evaluation beyond validated C01 ASTs.

Native APIs exported through @math3d/core. No additional dependencies,
document schema change or automatic migration of existing graph, geometry,
surface or scientific solvers. Trajectory/attempt records are ready for a
future inspector/plot; no new renderer UI is claimed.

## Reference tests

Measured on Node v24.24.0, retrieved C05 kernel baseline:

| Reference y'=y, y(0)=1, t=1 | Absolute endpoint error | Accepted | Rejected |
| --- | ---: | ---: | ---: |
| Euler h=0.1 | 0.1245393684 | 10 | 0 |
| RK4 h=0.1 | 2.084323879e-6 | 10 | 0 |
| Adaptive RK4 initial h=1, atol=rtol=1e-10 | 5.932271563e-9 | 23 | 2 |

The adaptive criterion concerns estimated **local** error, not global
endpoint accuracy. The harmonic oscillator fixture checks trajectory and
energy convergence as fixed step decreases. Reverse and zero-width
intervals, fixed parameters, invalid samples, limits, resolution and
cancellation are tested.

Quadratic f=(x-3)^2+2(y+1)^2, starting (0,0): both algorithms reach
(3,-1), observed objective and gradient norm zero. Gradient descent
takes two accepted iterations and three rejected trials; safeguarded
Newton takes one accepted iteration and zero rejected trials. Fixtures
also cover indefinite/singular Hessians, stationary maxima/saddles,
domain backtracking, unsupported constraints, budgets and cancellation.

Local validation: 17/17 new fixtures passed against the retrieved C05
source files using Node's test runner (a local loader mapped Vitest's
describe/it to node:test; tests use Node strict assertions). Scoped strict
TypeScript validation of the retrieved and new core files passed. The
previous full checkout and its installed renderer dependencies are no
longer available; full Vitest, architecture, end-user and CI qualification
are separate gates. The two test files are registered in test:math:kernel.

Next: MK-D01 — shared parametric derivatives and regularity.
