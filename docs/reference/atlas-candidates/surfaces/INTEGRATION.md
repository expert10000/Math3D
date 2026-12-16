# Surface Atlas extension — proposed implementation commits

The candidate catalogue supplements existing native Surface Atlas recipes, not replaces them. Existing application contract: `packages/core/src/mathematicalSurfaceAtlas.ts`, seven allowlisted recipe IDs, version 1 reference URL and parameter schemas. Existing handbook: `docs/surface-handbook/surfaces/catalogue/index.md`. This contribution is offline candidate data and evidence only.


**Implementation status:** SA-01–03 native registry, parameter validation, formula view and eligible editor copy paths implemented. Full acceptance of every special capability is not implied; see [native integration evidence](../NATIVE_INTEGRATION.md) for what remains gated.

## SA-01 — candidate schema, catalogue and mapping
- Introduce the validated seed and versioned IDs as reviewed data. Merge existing native records by explicit mapping; preserve version 1 URLs and saved project semantics. Keep external source links informational; never import external expressions from a URL.
- Adapt trusted symbolic infix to the Math3D AST; exponent conversion from ** to ^ must be AST-based (do not blindly rewrite strings). Parameter constraints are descriptive in this seed: compile them to typed validation rules before UI activation.
- Acceptance: schema checks, unique IDs, stable aliases, allowlisted operators, no arbitrary code evaluation or implicit mutable provider fallback.

## SA-02 — charts, domains, seams and regularity
- Add typed chart intervals with endpoints, display bounds vs analytic domains, periodic identification, collapsed poles, twisted seams, rank-deficient parameter regions, isolated singular points and explicit implicit-locus constraints.
- Preserve chart geometry separately from image topology; avoid welding coincident points on immersed surfaces. Enable regularity masks before curvature.
- Acceptance: sphere poles are chart-only degeneracies, cone apex is geometric singularity, horn-torus pinch masked, Möbius seam maps v to -v, Klein immersion retains distinct sheets, Scherk singular boundaries do not become false bridges.

## SA-03 — parameter regimes and exact formula registry
- Add the low-risk explicit and parametric quadrics, cylinders, revolution examples and minimal graphs that the native parser supports. Preserve all prior defaults for native entries; candidate variants use separate IDs or explicit migration.
- Add constraints and branch selectors for ring/horn/spindle tori, hyperboloid sheets, immersed and superellipsoid surfaces.
- Acceptance: native parameter validation, exact formulas, unit consistency, pointwise implicit residual test, seam and chart invariance; new records only become usable after actual native kernel tests.

## SA-04 — differential geometry and reference verification
- Reuse MK-D01–D07 metric/differential and geometry pipeline, with first/second fundamental forms, Gaussian and mean curvature, principal directions, gradient, slope, area element, curvature lines, intrinsic operators and geodesics.
- Use analytical reference K,H only as independent comparison; account for native normal conventions (sphere/torus outward H<0; cone native orientation reverses candidate chart normal). Do not fill unavailable points with analytic values.
- Acceptance: K,H comparisons on sphere/cylinder/plane/torus/saddle/catenoid, Scherk and Enneper H≈0, helicoid H≈0, Dini and Kuen K constant negative; exclude singularities and report residual tolerances and numerical uncertainty.

## SA-05 — implicit, algebraic and periodic level-set renderer
- Connect implicit candidate records to contouring with validated bounds/constraints, gradient/Hessian geometry and singularity-aware refinement. Introduce periodic cell seam management.
- Distinguish exact minimal surfaces from trigonometric nodal approximations explicitly in all displays. Do not equate topology of finite display box with full periodic manifold.
- Acceptance: Cassini component transition at b=a, Cayley node gradients vanish, Whitney negative-axis exclusion, Plücker axis constraints, Barth degree six and independent references; gyroid/Schwarz/Neovius approximations are never labelled exactly minimal.

## SA-06 — topology, immersion and parametric design
- Integrate with Topology and Geometry workspaces: seam metadata, orientability, boundary components, Euler characteristic from appropriate cell identifications, independently validated mesh topology. Distinguish projective-plane image from abstract surface.
- Surface design controls for Bézier and Coons patches; export native parametric source with provenance.
- Acceptance: Möbius one boundary, Klein nonorientable without falsely welding self-intersections, sphere and torus topology checks, Bézier control endpoints and Coons boundary reproduction.

## SA-07 — public atlas + handbook integration
- Generate local preview meshes and visualizations with independently authored assets. Add A–Z and category search, aliases and capability badges, parameter values, representations, K/H visual comparisons and Open in Math3D link only for qualified recipe IDs.
- Expose formula reference and source URL; update handbook catalogue and public atlas links once native recipes are deployed. Do not publish unqualified candidates as working App links.
- Acceptance: native URL round-trip, German/English/French aliases where validated, source-link independence, responsive/accessible visuals; desktop/web/mobile capability-specific degradation.

## SA-08 — scientific reports, verification backlog and release
- Extend the A–Z coverage backlog gradually: formula-derived surfaces, construction operators, theoretical entries, special functions, exact minimal surfaces, projective charts and singular algebraic meshes. Some index items are concepts, not plottable surfaces; handle as theory navigation or operators.
- Record independent derivation/source, domain, assumptions, tests and reproducibility receipts for every promoted item. Integrate with Project persistence and scientific export.
- Acceptance: lint/schema/offline fixture checks, native differential and mesh convergence tests, saved project cold reopen, platform parity, no regression of existing Atlas v1. Keep installed-app qualification separate.
