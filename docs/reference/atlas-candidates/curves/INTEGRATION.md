# Math3D Curve Atlas — integration roadmap

The catalogue is an import candidate, not an already tested Math3D feature. The following commit sequence should be adapted to the current repository schema and native expression API before editing main.


**Implementation status:** CA-01–03 native registry, parameter validation, formula view and eligible editor copy paths implemented. Full acceptance of every special capability is not implied; see [native integration evidence](../NATIVE_INTEGRATION.md) for what remains gated.

## CA-01 — catalogue schema and registry
- Add versioned CurveDefinition, CurveRepresentation, ParameterSpec, DomainSpec, SourceReference and VerificationEvidence interfaces.
- Port the candidate interchange syntax to the native AST through an allowlisted parser, not eval or Function.
- Enforce unique stable curve IDs, valid cross-references, valid defaults, resolvable canonical representation and strict capability gating.
- Acceptance: schema checks; invalid AST/operator tests; reject unknown symbols; import/export round-trip with exact formula/dialect preservation; no network access at runtime.

## CA-02 — built-in catalogue and equation view
- Import the 52 reviewed candidates in batches by category; identify existing curves in Graph and reuse records rather than duplicating.
- Add native Formula / Parametric / Polar / Implicit tabs, symbolic equations, parameter controls and source/verification display.
- Acceptance: all entries index/search; no orphan representation; equation text generated from the same semantic AST used by the renderer; no image dependencies; keyboard-accessible controls.

## CA-03 — parameter presets and branch-safe plotting
- Convert domain notes to typed constraints, including excluded poles, endpoint inclusion, integer families, finite display ranges, sign selector and dynamic breaks.
- Apply exact/interval or tolerance-aware endpoint logic; don't interpolate across asymptotes. Handle signed radii and sinc removable limit.
- Acceptance: folium at t=-1, conchoid at cos(t)=0, focus conic at dynamic denominator zeros, rose n=3 vs 4, hyperbola both branches, crosscurve isolated origin exclusion. Test Cassini topology on both sides of b=a.

## CA-04 — mathematical analysis and singularity integration
- Reuse the native Math3D parametric singularity engine (intersection, tangency, cusp, retrace and loop classification). Compute velocity, tangent/normal, curvature on regular points, local limiting tangents at singularities, arclength and signed area.
- Distinguish invalid coordinates, regular points, stationary parameterizations and true geometric singularities.
- Acceptance: circle constant curvature; semicubic cusp; folium node; Bernoulli node; astroid four ordinary cusps; cycloid cusp and known length/area; validate odd rose minimal traversal; confirm branch-specific curvature at crossings.

## CA-05 — verified invariants and backend broker
- Associate independently derived analytical invariants by formula/parameter convention; compare native symbolic and numerical outputs. Expose error tolerance, samples, backend and version provenance.
- Add branch-aware implicit contouring, robust root solving, and special function support. Fresnel C/S through native implementation or optional scientific backend; no mandatory Wolfram/Sage dependency.
- Acceptance: analytic/numeric comparison across parameter samples; absolute/relative errors, degeneracies and failure modes recorded; Math3D never labels untested candidate entries as verified.

## CA-06 — atlas-to-Graph workflow
- Integrate category filters, search by formula/alias/feature, thumbnail previews generated locally and an Open in Graph command that imports all necessary formulas and parameters into the document.
- Compare multiple curves and parameter regimes side by side. Link related definitions (circle/ellipse, Cassini/Bernoulli, cardioid/limacon, hypo-/epicycloids) and mathematical theory.
- Acceptance: users can open, edit parameters, switch representations, analyze, save and cold-reopen projects; Atlas and Graph share mathematical semantics.

## CA-07 — expand the backlog
- Work through the source coverage CSV by mathematical family, not alphabetically. Merge aliases; verify definitions, orientation, ranges, and special cases against suitable references. Use source links without copying artwork or prose.
- Priority 2: remaining algebraic cubics/quartics; polar flowers and trisectrices; remaining spiral families.
- Priority 3: roulette, pedal, inverse, evolute/involute and envelope operators; source definitions should be constructed from inputs, not merely static examples.
- Priority 4: piecewise curves, splines, differential equations, pursuit curves, intrinsic equations, elliptic integrals and special-function curves.
- Acceptance: each new record includes derivation or authoritative formula reference, domain, at least one test invariant and an integration gate. No "verified" designation without evidence.

## CA-08 — scientific reports and release qualification
- Export LaTeX formulas, numeric/analytic results, parameter regimes, singularity diagrams, source links, backend version and reproducible document artifact.
- Desktop/web parity; project save and cold reopen; deterministic plotting tolerances, accessibility and performance budget; installed-app qualification separate from source checks.
- Acceptance: reports reproduce mathematical inputs/results, no dependence on the external website during execution, no regressions in existing Graph/Surface workflows.
