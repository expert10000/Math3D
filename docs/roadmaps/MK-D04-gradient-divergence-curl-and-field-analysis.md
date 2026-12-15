# MK-D04 — Gradient, divergence, curl and field analysis

## Shared native Cartesian service

- Prepare immutable 2D or 3D real fields from portable mathematical expressions and coordinate-domain metadata. Preserve source identity, revision and structural hash.
- Reuse the C01 compiled numerical plans and C05 forward automatic differentiation, using order two for scalar fields and order one for vector fields. No silent finite-difference or backend fallback.
- Scalar: gradient, normalized directional derivative, Hessian, gradient magnitude, Laplacian (trace of Hessian), and curl of gradient (mixed-derivative consistency).
- Vector: value, Jacobian (row = component, column = coordinate), normalized directional derivative, divergence (trace), and right-handed curl (out-of-plane scalar in 2D).
- Local conservative diagnostic compares the norm of curl with explicit absolute and relative tolerances. Sampling can detect nonzero curl or report consistency at all sampled points. Neither a single point nor a finite grid establishes global conservativity, a potential, or simply connected topology.
- Residual-qualified critical-point candidate: scalar gradient and Hessian definiteness; vector equilibrium and local Jacobian spectrum. Reuse C04 symmetric eigenanalysis and the existing 3D spectral diagnostic; nonhyperbolic/nonqualified spectra are not claims of nonlinear stability. No root search, boundary-extremum classification or certification.
- Real coordinate labels, domains (including excluded endpoints) and component units are preserved. Incompatible coordinate/component labels withhold relevant aggregates; this is a conservative label check, not symbolic dimensional analysis or unit conversion.
- Deterministic bounded Cartesian grid/plane slice; explicit valid, partial, undefined and not-evaluated masks. Work/evaluation limits, cancellation and deadlines are supported by the native API. No replacement of undefined values with zero.
- Preview: normalized-grid projected gradient/vector glyphs, piecewise-linear zero contours only on fully valid cells, selectable sample diagnostics. The preview is not a physical-scale rendering or a verified contour solver; zeros on complete plateaus are omitted.

## Workspace integration

- Graph: opt-in inspector for committed implicit scalar and autonomous phase-portrait vector fields. Committed parameter bindings are used; disable during parameter preview. The selected object and matching Graph probe are retained. The existing Graph evaluator and rendering remain unchanged.
- Vector Field Explorer: opt-in inspector for committed expression-backed fields; analyze the current workspace probe or a manual coordinate and sample a selectable Cartesian plane. Scientific bundles remain on the existing verified dataset calculus path, not translated into native expressions.
- Both use Graph-dialect portable bridging (log means base ten). Unsupported formulas explicitly report unavailable rather than misinterpreting them. Results are transient, keyed by source identity/revision/hash and not yet persisted as Project artifacts.
- D04 does not implement intrinsic surface operators, general-coordinate tensor calculus, arbitrary-dimensional or complex fields, vector-field Laplacians, global potential reconstruction, or adaptive critical-point discovery.

## Acceptance

Analytical fixtures cover the quadratic scalar, independently supplied gradient field, rigid rotation, identity vector field, scalar extrema/saddles/degeneracy, linearized equilibria, mixed units, branch/domain failures, bounded masked sampling, zero-contour and slice projections, parameter binding, Graph dialect and committed-document identity/nonmutation. Existing surface and ODE/optimization fixtures should remain green. Full renderer build, UI interaction, and branch CI remain qualification steps.
