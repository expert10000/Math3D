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
