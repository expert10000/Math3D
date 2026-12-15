# MK-D05 — Intrinsic differential operators

## Shared native operators

- D01 two-jet and D02 qualified regular metric/inverse supply the surface Levi-Civita connection. Project the ambient second partials onto the tangent basis: Gamma^k_ij = g^{kl} <r_l,r_ij>. Record the first metric partials, scaled metric-compatibility and torsion residuals. Withhold an unqualified connection. No dependence on normal orientation.
- Compile real scalar and contravariant tangent-vector recipes in the chart's exact parameter scope. Use the same C01/C05 forward AD services used by D04 (order two scalar, order one vector), not Cartesian trace formulas or an implicit backend.
- Scalar gradient: grad^i = g^{ij} partial_j f; map to the ambient tangent plane. Covariant Hessian: H_ij = partial_i partial_j f - Gamma^k_ij partial_k f. Laplace–Beltrami uses the positive-second-derivative convention Delta f = g^{ij} H_ij.
- Vector covariant derivative: nabla_j V^i = partial_j V^i + Gamma^i_jk V^k. Its trace is intrinsic divergence. Vector input is contravariant chart components, not ambient vector components. The result also includes the ambient tangent vector.
- Pointwise coordinate-invariance evidence: caller supplies matching old/new chart field results and transition Jacobian and Hessians (old coordinates expressed in new). Compare position, tangent transformation, pullback metric, inhomogeneous connection transformation, physical vectors, covariant tensors and Laplace–Beltrami/divergence. Explicit consistent/inconsistent/unavailable status with residuals; not a global chart proof or transition discovery.
- All numerical evidence is binary64. Domain, singularity, regularity, inverse, cancellation and work limitations are explicit. Scope is regular two-parameter surfaces embedded in 3D; no general tensor-index algebra, intrinsic vector Laplacian, arbitrary atlas transition, or general-dimensional manifold implementation.

## Geodesic initial-value problems

- Integrate q''^k = -Gamma^k_ij q'^i q'^j using the same C06 Euler / RK4 / adaptive-RK4 stepping engine, via a trusted budgeted native RHS callback. AST ODE requests retain their existing code path and diagnostics.
- Check every stage and actual accepted endpoint, including the initial point, against the chart and qualified metric. A failed stage terminates explicitly; no wrap, extrapolation or automatic chart switching (even on charts marked periodic). Do not publish a rejected point.
- Report affine time, chart parameters, parameter velocity, ambient position and speed at each accepted point, solver history, residual speed drift, work, cancellation and limits. Callback stability-Jacobian evidence is not computed; a geodesic is an IVP, not a certified shortest path. Speed drift is diagnostic, not an absolute error bound.
- The D01 smaller singular-value estimate is constrained to be no larger than the larger estimate: near exactly isotropic charts the independently recovered small singular value could otherwise exceed the large one by an ulp, invalidating a regular sphere equator.

## Surface workspace

The existing D02 inspector contains an opt-in D05 panel: connection from the inspected D01 jet; scalar/vector formula analysis and bounded geodesic integration using native automatic differentiation of the committed parametric plan. Inspect a trajectory point, coordinates, speed drift, status and work. No mutation of source or orientation, no new persistence schema, no automatic path/mesh publication, and no global coordinate-transition editor. Existing D01–D04 paths remain unchanged except the singular-value ordering correction.

## Acceptance

Analytical reference fixtures for skew planes, sphere coordinate symbols and eigenfunction, cylinder, torus, nonlinear polar/cartesian changes, invalid transitions and singularities. Test geodesics on planes (all C06 methods), cylinder helix, sphere equator/meridian/non-coordinate great circle and torus equator. Validate failed actual endpoints, singular initial state, limits and cancellation. Register UI lazy inspector fixture and rerun D01/D02/D04/C06 tests. Full renderer build, interaction and branch CI remain qualification steps.
