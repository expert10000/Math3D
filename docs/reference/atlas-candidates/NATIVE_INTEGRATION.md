# Curve and Surface Atlas native integration

## Delivered implementation

- **CA-01 / SA-01:** versioned candidate records, generated immutable registry, bounded lexical input and native AST parsing, allowlisted typed parameter constraints, related IDs, source-index records, explicit native v1 compatibility mappings.
- **CA-02 / SA-02:** Graph Gallery → Curve Atlas and Surface workspace → Extended Surface Atlas; category/search, alphabetical lists, full source inventories, rendered LaTeX and executable expressions, parameter defaults/presets, domains and source provenance.
- **CA-03 / SA-03:** native Graph and Surface editable copies. Graph explicit, parametric, polar and equivalent implicit representations use the existing document/preset validators; known conic denominator roots are split before creation. Open endpoints remain excluded; Surface editor gets a bounded open rectangular chart with original seam/endpoint information in its source metadata. Native Surface Atlas v1 remains unchanged, including its seven IDs, parameter rules, URLs and normal conventions.
- Candidate edits are independent of qualified original v1 recipes. Parameter values are validated before launch and bound as a mathematical formula snapshot. Changing the native editor expression afterwards is a user edit, not an automatically requalified Atlas recipe.

## CA-04 / SA-04 (cumulative)

| Measure | Curve | Surface |
|---|---:|---:|
| Mathematical definitions | 108 | 91 |
| Representations | 158 | 128 |
| Added since initial seed | 56 | 37 |
| Offline scenarios passed | 140/140 | 101/101 |
| Offline sampled points | 3,404 | 2,200 |
| Implicit residual checks | 2,013 | 1,177 |
| Curvature comparisons | — | 1,354 |
| Closure/seam comparisons | 54 | 315 |

Batch 03 advances the 73-curve/67-surface baseline by 17 curves and 13 surfaces (44 representations). The folia, bicorn, bullet-nose, Ceva trisectrix, Dürer folium, elliptic/duplicatrix cubics and teardrop are joined by independently normalized inversion, radial, median, pursuit and linkage examples. The surfaces include Cartan umbrella, Catalan, Cross-cap, Boy, Kummer, Bouligand pillow, sine surface, second tractroid, elliptic constant-slope and molding patches, equidistance, normal-surface and Zindler conoid constructions. Additional formula-reference links are exposed in both the generated formula manual and the native catalogue. Construction examples are classified as related examples, not as implementations of general operators.

CA-04 / SA-04 advances the 90-curve/80-surface baseline by 18 curves and 11 surfaces (39 representations). The batch adds algebraic quartics and cubics, the three-sector Humbert cubic and Longchamps trisectrix, explicit ODE families and independently derived projection, cissoid and reflection constructions. Surfaces include regular patches of the conocuneus, cyclotomic surface, cornucopia, milk carton, sine torus, Tannery pear and Sievert surface, together with Darboux, rotoid, pedal and polar-developable examples. All 29 new canonical formula records are accepted by the native Graph or Surface editor at their defaults and every named preset. Equivalent implicit curve representations may launch; algebraic consequences with extra points and implicit surfaces remain reference-only.

Every surveyed alphabetical source link is retained in the generated registry and visible through Source index; these are link counts, not counts of distinct mathematical objects.

| Index | Source links | Linked candidates or examples | Pending review |
|---|---:|---:|---:|
| English curves | 226 | 154 | 72 |
| English surfaces | 201 | 132 | 69 |
| French surfaces | 209 | 131 | 78 |

The source inventories distinguish candidate definitions, duplicates, related examples, theory/family review, construction/operator review and unresolved formula review. Related examples do not assert mathematical equivalence. There are 199 definitions overall; some sources are aliases or theory, and many still need independent mathematical review. No source artwork or equation-image transcription was imported.

## Acceptance evidence and remaining limits

Run (pinned offline-verifier versions are in verification-requirements.txt):

```bash
python docs/reference/atlas-candidates/curves/verify_catalog.py
python docs/reference/atlas-candidates/surfaces/verify_surface_catalog.py
python docs/reference/atlas-candidates/verify_batch03_invariants.py
python docs/reference/atlas-candidates/verify_batch04_invariants.py
python docs/reference/atlas-candidates/validate_catalogues.py
python docs/reference/atlas-candidates/generate_atlas_registry.py --check
python docs/reference/atlas-candidates/generate_reference_docs.py --check
npm run test:atlas:catalogue
```

The native adapter corpus checks all defaults and named presets across the available representations: 184 Graph and 66 Surface launch scenarios, 103 gated representation/scenario combinations. Graph tests exercise independent project IDs, signed-radius rendering, pole splitting and actual native Graph sampling. Surface tests validate native legacy expressions, finite interior points, serialized document restoration and preservation of original periodic reference data. Existing seven-ID Surface Atlas regression checks are separate.

Batch 03 invariant checks cover inversion, ellipse radial vectors, pursuit ODE, slider-crank and Watt rod lengths, projective seams, constant slope, equidistance and helicoid normal rulings. Batch 04 adds 14 construction/metric invariant families and 891 sampled rank checks across 11 finite surface charts, including the displayed chart boundary. The native test requires all new canonical formulas to be available, not just silently classified as reference-only. These checks do not replace a global regularity, embedding, or scientific acceptance proof.

**Scope gates:** exact implicit branch filters and special functions without native support remain reference-only. Implicit Surface definitions, twisted seams, rank/singularity and immersion-dependent meshes stay gated. Ordinary periodic Surface charts can be viewed as open charts; this does not establish a welded mesh or global topology. Curvature reference tests are offline and on regular samples. A native launch is not a full scientific qualification; installed application, full UI/cold-reopen, scientific singularity and topology verification remain follow-up acceptance work. Public Atlas web recipes and URLs were not expanded.

Next: promote further A–Z reference families in independent, reproducible batches, connect operators to the native mathematical kernel (rather than duplicating examples as new families), qualify implicit filtering and seam/rank handling, and extend the public Atlas only after release verification.


## CA-05 / SA-05 — additional alphabetical definitions

| Measure | Curve | Surface |
|---|---:|---:|
| Mathematical definitions | 116 | 95 |
| Representations | 167 | 133 |
| Offline scenarios passed | 150/150 | 105/105 |
| Sampled points | 3,611 | 2,300 |
| Implicit checks | 2,042 | 1,183 |
| Curvature comparisons | — | 1,404 |
| Closure/seam comparisons | 56 | 315 |

New curves: Abdank quadratrix, Cayley oval, pseudoelliptic radioid, tangentoid (three separate open branches), cyclic harmonic, translated-astroid pedal, ophiuroid, and bounded Si–Ci series approximation. New surfaces: Gaudí sinusoidal conoid, degree-five generalized Enneper example related to Jeener's flower, regular central Jorge–Meeks trinoid patch, and Fresnel's wave quartic (singularity-dependent reference only). The trinoid is an independent real partial-fraction primitive of the Weierstrass differential, not an image transcription. The Si–Ci formula is not exact special-function support.

| Source inventory | Links | Linked | Unlinked (still reviewed incrementally) |
|---|---:|---:|---:|
| Curves (English) | 226 | 164 | 62 |
| Surfaces (English) | 201 | 138 | 63 |
| Surfaces (French) | 209 | 137 | 72 |

## CA-06 / SA-06 — bounded native construction APIs

- `constructNativeCurve`: arbitrary native real parametric expressions in t, one to six explicit intervals; translation, rotation, scaling, inversion about a pole, pedal, orthotomic, oriented normal offset and evolute. Native AST parsing/differentiation, denominator and finite-value guards at 65 points per interval, preservation of open endpoints. `createConstructedCurveAtlasPreset` also converts selected explicit and polar definitions into parametric snapshots and opens a fresh Graph copy; implicit inputs require an explicit branch parametrization.
- `constructNativeSurface`: arbitrary validated native rectangular parametric Surface document, translation, scale, inversion, oriented normal offset and tangent-plane pedal. Native AST derivatives and cross products, 13×13 preflight, new identity and retained original source formulas/domain/hash and operator. `constructNativeRuledSurface` and `constructNativeRevolutionSurface` generate chart documents from arbitrary bounded real generating curves/profile. Open edges are inset for the closed editor grid. Resulting chart need not be regular or embedded globally.
- Atlas entry Native constructions controls expose editable operator inputs and fresh-copy actions. Analytically degenerate or unsupported formulas rejected at sampled points or parser limits are reported, not silently approximated. General ruled/revolution APIs are code-level, not a new interactive two-source composer.
- `createAtlasImplicitSurfaceDocument` and `extractAtlasImplicitMesh`: validated equivalent or both-branch level set, native real AST evaluation on an exact bounded box, and existing marching cubes (8–48 cells per axis). Undefined field samples or empty contours fail clearly. The Atlas UI displays a rotatable mesh projection, triangle/sample counts and unscaled field residual; optional legacy native implicit editor launch is restricted to identical centered cubes. This legacy editor copy is not a provenance-preserving parametric Project adapter. Algebraic-consequence, constraint-filtered, singularity-dependent, twisted/periodic-cell or topology-dependent records remain gated; horn torus explicitly excluded.
- Curve construction provenance is in the preset description/hash and structural source. Editable Graph copies do not promise a full persisted construction-history graph. Surface source provenance is structural. Edits are not automatically requalified.

## CA-07 / SA-07 — scientific and visualization qualification increment

Re-run original commands above plus:

```bash
python docs/reference/atlas-candidates/verify_batch05_invariants.py
npm run test:atlas:catalogue
npx playwright install chromium
npx playwright test --config playwright.atlas.config.ts --reporter=list
```

The added independent invariants cover Abdank integration, astroid pedal, bounded Si–Ci truncation (101 high-precision probes), 162 conformal regular minimal-surface samples including chart boundaries, Gaudí rulings/rank, and 198 Fresnel branch witnesses computed using the restricted ellipsoid eigenproblem. Runtime regression covers all new canonical non-gated formulas, transformed curve invariants, signed polar/explicit launch, independent Graph IDs, derived Surface document serialization and editor restoration, singularity rejection, exact implicit bounds and sphere/torus mesh residual convergence. The targeted suite contains 31 tests. Two headless Chromium interaction tests exercise the real Atlas panel in a dedicated fixture: operator selection and invalid argument feedback, fresh Graph copy with real sampled segments, parametric Surface editor seed, implicit mesh preview/projection rotation, exact cube editor seed and gated Fresnel geometry. This is component-level browser interaction, not full application integration. The CI workflow runs the expanded qualification.

Still outstanding: unlinked alphabetical references, exact special-function and higher-dimensional surfaces, complete trinoid ends, source equation-image audit, topology proof, adaptive singularity masks, full 3D implicit document Project persistence, full native/desktop/web interactive end-to-end and installed-app acceptance. The preview is a mesh projection; it is not a proof of topology or complete contour enumeration. No Sage/Wolfram dependency added.

## CA-08 / SA-08 — additional A–Z entries, special functions and adaptive implicit preview

This increment retains the original alphabetical inventories and records partial/related examples explicitly rather than counting them as exact source transcriptions.

| Measure | Curve | Surface |
|---|---:|---:|
| Mathematical definitions | 126 | 101 |
| Offline scenarios passed | 160/160 | 111/111 |
| Sampled points | 3,841 | 2,425 |
| Implicit checks | 2,072 | 1,187 |
| Curvature comparisons | — | 1,454 |
| Closure/seam comparisons | 60 | 330 |

| Source inventory | Linked | Still unlinked |
|---|---:|---:|
| Curves (English) | 181/226 | 45 |
| Surfaces (English) | 149/201 | 52 |
| Surfaces (French) | 148/209 | 61 |

Added ten curve definitions (including a native Si–Ci counterpart to the earlier series) and six surface definitions. Oloid, focal and reflected-ray surfaces are bounded regular patches; the Guimard-related roof is an independent example, not the original historical roof. Existing Cornu spiral is now a native numerical Fresnel chart. The batch generator and independent geometric checks are `extend_catalogues_batch08.py` and `verify_batch08_invariants.py`.

### Native real numerical special-function contract

| Function | Real argument window | Convention |
|---|---|---|
| `si` | [-64, 64] | integral of sin(t)/t, removable value at zero |
| `ci` | (0, 64] | Euler constant plus log(x) plus integral of (cos(t)-1)/t |
| `fresnelc`, `fresnels` | [-8, 8] | normalized phase pi*t²/2 |
| `erf`, `erfc` | [-8, 8] | standard Gaussian integral and complementary upper tail |

Shared bounded binary64 implementation uses composite 16-point Gauss–Legendre quadrature, compensated accumulation, cancellation-safe cosine integrand and direct positive erfc tail. Native Graph AST, legacy real expressions and portable real numerical plans use identical functions; AD provides first and second derivatives. Exact symbolic calculus, arbitrary higher-order Taylor series, complex evaluation and values outside the documented window are not qualified. The real-domain bounds are implementation limits, not the full mathematical domains. Unit tests compare 43 values and corresponding derivatives with independent 70-decimal mpmath references, including the small complementary tail. Graph-level analytic first derivative rules are available; downstream derivative analysis still depends on source validity.

### Adaptive bounded singularity-aware implicit rendering

- `supportsAdaptiveImplicitAst` and `encloseAtlasImplicit`: bounded arithmetic AST with numeric constants, x/y/z, +, −, ×, ÷ and integer powers −16 through 16; binary64 interval value bounds and forward interval-gradient propagation. Exact certified directed rounding is not claimed.
- `extractAdaptiveAtlasImplicitMesh`: octree pruning for boxes whose interval excludes F=0, subdivision at uncertain boxes, cached field samples on a conforming finest grid (16, 32 or 64 cells per axis), and marching cubes only on finite, sign-bracketed cells. Shared finest-cell lattice prevents mixed-resolution cracks; ordinary marching-cubes ambiguities and holes at deliberately masked cells remain. The implementation uses bounded dense storage and sparse field evaluation, not a fully sparse mesh.
- Candidate boxes with all gradient components containing zero and value interval containing zero are **possible critical cells**; domain risks are separate. Omit those cells from geometry, count unbracketed candidates, display a capped marker set (1024) and provide source hash, counts, depth and mesh residual. Empty output is distinguishable from undefined or unresolved geometry. Interval dependency can produce false positives; neither a marker nor its absence certifies a singularity or global topology.
- Bounded preview enabled for horn torus, Cassini, Cayley nodal cubic, Kummer quartic, Fresnel wave surface and kiss surface. These references cannot be launched into the legacy uniform editor; the ordinary uniform estimator explicitly rejects them. Constraint-filtered and algebraic-consequence loci (e.g. Whitney umbrella), topology-dependent references, and unsupported adaptive expressions remain gated. Regular arithmetic loci can select the adaptive method; existing regular transcendental references retain the earlier uniform preview.
- Interactive viewport remains a rotatable projected mesh with amber critical and red domain-risk markers, not a certified live 3D topology solver. Retained exact bounded source, no new Project export or installed-app acceptance claim.

Qualification includes the offline formula/invariant gates, native unit tests and Chromium fixture interaction. Browser CI is pinned to Ubuntu 24.04 because Playwright's installed Chromium version is not supported on the newer Ubuntu 26.04 runner image.

## CA-09 / SA-09 — remaining families, verified subexamples

| Measure | Curve | Surface |
|---|---:|---:|
| Mathematical definitions | 137 | 106 |
| Offline scenarios passed | 171/171 | 116/116 |
| Sampled points | 4,117 | 2,525 |
| Implicit checks | 2,121 | 1,192 |
| Curvature comparisons | — | 1,479 |
| Closure/seam comparisons | 67 | 350 |

| Source inventory | Linked | Still unlinked |
|---|---:|---:|
| Curves (English) | 209/226 | 17 |
| Surfaces (English) | 171/201 | 30 |
| Surfaces (French) | 170/209 | 39 |

Eleven curve charts include the crossed antiparallelogram, mixed cubic, ellipse offset toroid, torpedo, Brocard transformation, swimming dog, cyclic envelope, glissette, circular mirror reflection, Bessel hanging-chain mode and Hookean catenary. Five surfaces: composed-rotation axoid, algebraic double torus, maximal-attraction dipole boundary, Hopf-link Seifert annulus and a paraboloidal orthogonal coordinate sheet. Construction families and theory pages may be linked to relevant mathematical examples without asserting exact equivalence or complete implementation. The mixed cubic's algebraic consequence includes an isolated point and is not launched as an equivalent parametric chart. Remaining image-only formulas, higher dimensional manifolds, Costa/Riemann surfaces, general topology operations and unverified immersions remain backlog items.

Repeatable source batch: `extend_catalogues_batch09.py`; independent geometry/ODE checks: `verify_batch09_invariants.py`.

## CA-10 — native special functions

The bounded unary native expression registry now provides:

| Names | Admitted real argument | Method |
|---|---|---|
| elliptick, elliptice | parameter m in [-4, 0.98] | quadrature of complete Legendre integrals |
| besselj0, besselj1, besseli0, besseli1 | [-24,24] | integer-order real integral identities |
| airyai, airybi | [-5,4] | Airy ODE power-series recurrence |
| gamma, loggamma | [0.125,32] | differentiated Lanczos approximation + recurrence |

All sixteen registered unary special functions share native real evaluation and first/second AD across Graph, portable numerical plans and legacy real expressions. Independent 70+ digit mpmath references qualify values and derivatives on the bounded domains, including the first-mode hanging-chain chart. `evaluateNativeLegendreIncomplete(kind,phi,m)` additionally evaluates F/E for |phi| ≤ 2π and -4 ≤ m ≤ .98 in the native API; the expression grammar has not been extended to two-argument elliptic calls. No complex functions, arbitrary Bessel order, Gamma reflection/poles, or exact symbolic integration rule are claimed.

## SA-10 — adaptive refinement and branch diagnostics

The existing interval-pruned octree continues to refine candidate boxes to a common finest lattice (16/32/64 cells). Shared contour edges use a canonical endpoint key and 14 bounded bisection steps; exact endpoint roots are retained. The final edge bracket width is a local root localization estimate before Float32 storage, conditional on continuity, not an all-roots or global Hausdorff certificate. Interior triangle centroids (up to 1024) are sampled using the field/gradient distance proxy |F| / |grad F|. Domain-risk, possible stationary and checkerboard-face cells are omitted and explicitly counted; same-sign candidates remain unresolved. Interior ambiguity and multiple roots may still occur.

Connectivity is computed using exact shared Float32 triangle edges (not arbitrary tolerance welding or vertex-only joining). Report connected triangle patches, boundary/nonmanifold edges and degenerate triangles; branch analysis is capped at 160,000 triangles. The full set of mathematical branches, topology and singularities is not certified. Local bisection does not imply a globally variable-resolution watertight mesh.

## SA-11 — interactive 3D and local differential geometry

The opt-in native Three.js viewport uses the existing renderer pool, orbit controls, branch colors and marker overlay (amber possible stationary; red domain risk; purple checkerboard ambiguity). Clicking a marker probes the cell center; clicking the mesh probes the intersection point. An accessible candidate selector and mesh sample button work in the projected view too. The native portable real derivative plan computes gradient/Hessian and the restriction of Hessian/|grad F| to the tangent plane. Normal, principal curvature, mean and Gaussian curvature use Dn (outward sphere positive). These are curvatures of the regular level through the sample; the residual and distance proxy distinguish it from the exact zero set. Near-stationary or undefined samples withhold normal/curvature. Markers are not confirmed singularities.

## CA-11 / SA-12 — reproducibility/export qualification increment

A JSON receipt stores the exact validated SurfaceDocument, structural hash, formula, reference box, method/resolution and evidence. Import is size-limited, verifies the same source/hash and supported settings, and recomputes rather than trusting serialized evidence. OBJ exports the bounded preview mesh and sampled patch groups (limit 160,000 triangles), not a certified mesh or general project document. Existing Project integration, whole-application installed flows, exact topology and exhaustive scientific acceptance remain open. Dedicated source, numerical, construction, ambiguity, curvature, cold receipt restore, OBJ and browser interaction tests extend the Atlas CI gate.

## CA-12 / SA-13 — alphabetical coverage increment

| Measure | Curves | Surfaces |
|---|---:|---:|
| Native catalogue definitions | 148 | 109 |
| Offline scenarios passed | 182/182 | 119/119 |
| Sampled points | 4,301 | 2,600 |
| Implicit residual comparisons | 2,176 | 1,192 |
| Curvature comparisons | — | 1,504 |
| Closure/seam comparisons | 68 | 355 |

English curve source links: 225/226 (one unresolved: Right serpentine 2).
English surface links: 182/201; French surface links: 181/209. A source
link identifies a verified definition or explicitly marked related subexample,
not necessarily an exact implementation of every object on that source page.
Remaining image-only equations, families and higher-dimensional references are
not silently treated as implemented.

Costa uses a square-period Weierstrass chart with the three punctures excluded,
not a globally stitched complete surface. Riemann includes an independent finite
circle-foliated minimal patch and a Jacobi-parametrized skew catenoid patch.
The new batch script and independent reaction, elastica, circle-foliation and Costa
conformality/harmonicity checks are reproducible through the Atlas CI job.

## CA-13 — bounded native binary numerical functions

| Names | Qualified arguments |
|---|---|
| besselj, besseli | real 0 ≤ order ≤ 16, 0 ≤ x ≤ 8 |
| ellipticf, ellipticeinc | real abs(phi) ≤ 2pi, -4 ≤ m ≤ .98 |
| jacobisn, jacobicn, jacobidn, jacobiam, jacobiepsilon | real abs(u) ≤ 32, 0 ≤ m ≤ .98 |
| costax, costay, costaz | square-period chart coordinates in [.05,.95], excluding singularities |

Legendre and Jacobi use parameter m, not modulus k. Graph and legacy Real
support the two-argument expression syntax, with arity and bounded-domain checks.
The portable expression schema v1 and its symbolic/AD rules remain unary-only;
binary special functions are not presented as supported portable symbolic calculus.
Native general-order Bessel means the restricted nonnegative real window above,
not all real or complex orders. Existing unary functions retain their windows.

## SA-14 — exact isolation and multiresolution evidence

The rational quadratic certificate solves an affine gradient exactly using BigInt
rational elimination; nonsingular Hessian proves uniqueness of its stationary
point and exact field value/box membership decides whether it is an isolated
stationary zero. Unsupported expressions, degenerate Hessians and non-integer
decimal AST literals withhold a certificate. Outward binary64 rounding replaces
heuristic interval padding for bounded arithmetic. Independent conforming meshes
at 16/32/64 cells per axis permit convergence comparisons; the UI compares
16 and 32. This is not a certified arbitrary-polynomial isolation solver or a
mixed-resolution stitched mesh. Masks and unresolved cells remain explicit.

## SA-15 / SA-16 — interactive mesh topology and differential study

Topology uses exact stored vertex-coordinate welding, edge incidences, vertex
links, component connectivity, orientation propagation and boundary loops.
Euler characteristic is reported on the sampled complex; genus/crosscaps are
withheld unless the requisite manifold/orientation checks pass. No conclusion
about the topology of the exact source surface follows solely from its mesh.
The 3D viewport can display sampled native mean/Gaussian curvature and principal
direction segments (withheld at umbilics). Dijkstra edge paths show length and
endpoint snapping; they are discrete path approximations, not solved continuous geodesics.

## CA-14 / SA-17 — scientific studies and persistence increment

A downloadable JSON study includes the validated source/hash, quadratic
certificate, mesh topology, resolution/error evidence and selected probe/path
state. It is an evidence report, not a Project schema migration. Existing
portable preview receipt import still recomputes from validated source/settings;
normal Atlas copies continue through the existing Graph/Surface document launch
and restore contract. Full persistence of interactive overlay state in Project
packages, continuous geodesic solving and installed desktop acceptance remain
open. Browser and native qualification extend rather than replace broader CI.

## CA-15 / SA-18 — alphabetical inventory update

149 curve definitions and 112 surface definitions. All 226 English curve
references now have a candidate or related example; **Right Serpentine II is
not an exact transcription**. Its original defining image was inaccessible;
the linked right focal circular cubic is an independently specified family
example. The surface additions are the bounded Morin/Apéry halfway immersion,
Rembs constant positive curvature patch, and lemon inner spindle patch.
Family-level links for flippable, geoid and tight surfaces do not represent
complete definitions (a reference ellipsoid is not an observational geoid).
French-only and generalized definitions remain tracked separately.
Independent formula sampling: 183/183 curve and 122/122 surface scenarios.

## CA-16 — extended native functions and portable AST

The version-1 portable call grammar now admits the registered two-argument
functions above. Existing unary ASTs retain their representation; readers
from earlier versions will reject newly registered names/arity. Numerical
evaluation, round-trip parsing, formatting, legacy bridging and first/second
forward AD are qualified in the supported real domain. Integer Bessel orders
|n| ≤ 16 allow signed x through |x| ≤ 24; other real orders retain the previous
nonnegative domain. Incomplete Legendre amplitudes extend to ±64 radians,
Jacobi arguments to ±128. First/second derivatives are analytic in fixed-order
Bessel x (nonzero x, |order| ≤ 15), fixed-parameter Jacobi argument and Legendre
amplitude. Active order/parameter differentiation, symbolic binary-call
derivatives and Costa coordinate AD remain unsupported. Values outside
qualified domains are withheld; this is not general complex special-function
support.

## SA-19 — bounded polynomial certificates and mixed-resolution stitching

Exact rational interval exclusion and Hessian row-dominance isolation cover
degree ≤ 8 polynomials with integer literals and rational constant divisions.
The solver certifies exact rational stationary zeros discovered at dyadic
centers and explicitly retains unresolved boxes; it is not a complete solver
for arbitrary algebraic roots or degenerate singular loci. A separate adaptive
height-graph contourer requires strict interval monotonicity in z and
opposite face signs. Shared lattice vertex IDs and coarse-edge splitting
stitch mixed quadtree levels without hanging edge vertices. Midpoint local
height errors guide refinement, rather than proving a global Hausdorff bound.
General multivalued three-dimensional octree transitions remain open.

## SA-20 — continuous geodesic IVP

The native implicit solver projects the starting probe locally, uses the
surface gradient and Hessian in the ambient geodesic ODE, integrates with
adaptive RK4, and reports residual, unit-speed and tangency drift. It
withholds singular/unsupported starting states and stops at domain or
regularity limits. The trajectory is an initial-value solution, not a
global shortest-path or completeness claim.

## SA-21 — period-identified minimal surface studies

Costa: modulo square-period evaluation and shared-index torus triangulation
remove artificial outer-chart seams. Three truncated punctures give
χ = −3, three boundary loops and genus one in the sampled parameter complex.
Riemann: native regular band sampling and its verified skew translation
with a π angular shift; complete continuation through asymptotic planes
and exact global topology remain open. No unbounded global surface is
claimed to be fully meshed.

## CA-17 / SA-22 — Project persistence increment

A genuine Math3D Project package retains the exact Surface checkpoint,
source structural hash and bounded replay inputs: mesh settings, projection
angle, view, probe, field overlay, path or geodesic request, polynomial,
resolution and mixed-height study flags. Atlas import recomputes numerical
evidence rather than trusting cached results. The regular mixed-workspace
editor does not yet restore arbitrary implicit Surface documents: use the
Atlas study restore control on the matching source. Periodic minimal studies
have a separate report. Installed Windows desktop acceptance, complete
normal Project editor restoration of implicit studies, and full cross-host
qualification are still open.
