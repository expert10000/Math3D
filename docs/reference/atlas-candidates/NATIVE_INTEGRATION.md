# Curve and Surface Atlas native integration

## Delivered implementation

- **CA-01 / SA-01:** versioned candidate records, generated immutable registry, bounded lexical input and native AST parsing, allowlisted typed parameter constraints, related IDs, source-index records, explicit native v1 compatibility mappings.
- **CA-02 / SA-02:** Graph Gallery → Curve Atlas and Surface workspace → Extended Surface Atlas; category/search, alphabetical lists, full source inventories, rendered LaTeX and executable expressions, parameter defaults/presets, domains and source provenance.
- **CA-03 / SA-03:** native Graph and Surface editable copies. Graph explicit, parametric, polar and equivalent implicit representations use the existing document/preset validators; known conic denominator roots are split before creation. Open endpoints remain excluded; Surface editor gets a bounded open rectangular chart with original seam/endpoint information in its source metadata. Native Surface Atlas v1 remains unchanged, including its seven IDs, parameter rules, URLs and normal conventions.
- Candidate edits are independent of qualified original v1 recipes. Parameter values are validated before launch and bound as a mathematical formula snapshot. Changing the native editor expression afterwards is a user edit, not an automatically requalified Atlas recipe.

## Backlog batch

| Measure | Curve | Surface |
|---|---:|---:|
| Mathematical definitions | 73 | 67 |
| Representations | 106 | 97 |
| Added since initial seed | 21 | 13 |
| Offline scenarios passed | 98/98 | 77/77 |
| Offline sampled points | 2,484 | 1,650 |
| Implicit residual checks | 1,417 | 981 |
| Curvature comparisons | — | 1,204 |
| Closure/seam comparisons | 34 | 235 |

Every surveyed alphabetical source link is retained in the generated registry and visible through Source index; these are link counts, not counts of distinct mathematical objects.

| Index | Source links | Linked candidates or examples | Pending review |
|---|---:|---:|---:|
| English curves | 226 | 89 | 137 |
| English surfaces | 201 | 87 | 114 |
| French surfaces | 209 | 86 | 123 |

The source inventories distinguish candidate definitions, duplicates, related examples, theory/family review, construction/operator review and unresolved formula review. Related examples do not assert mathematical equivalence. There are 140 definitions overall; some sources are aliases or theory, and many still need independent mathematical review. No source artwork or equation-image transcription was imported.

## Acceptance evidence and remaining limits

Run:

```bash
python docs/reference/atlas-candidates/curves/verify_catalog.py
python docs/reference/atlas-candidates/surfaces/verify_surface_catalog.py
python docs/reference/atlas-candidates/validate_catalogues.py
python docs/reference/atlas-candidates/generate_atlas_registry.py --check
python docs/reference/atlas-candidates/generate_reference_docs.py --check
npm run test:atlas:catalogue
```

The native adapter corpus checks all defaults and named presets across the available representations: 126 Graph and 47 Surface launch scenarios, 87 gated representation/scenario combinations. Graph tests exercise independent project IDs, signed-radius rendering, pole splitting and actual native Graph sampling. Surface tests validate native legacy expressions, finite interior points, serialized document restoration and preservation of original periodic reference data. Existing seven-ID Surface Atlas regression checks are separate.

**Scope gates:** exact implicit branch filters and special functions without native support remain reference-only. Implicit Surface definitions, twisted seams, rank/singularity and immersion-dependent meshes stay gated. Ordinary periodic Surface charts can be viewed as open charts; this does not establish a welded mesh or global topology. Curvature reference tests are offline and on regular samples. A native launch is not a full scientific qualification; installed application, full UI/cold-reopen, scientific singularity and topology verification remain follow-up acceptance work. Public Atlas web recipes and URLs were not expanded.

Next: promote further A–Z reference families in independent, reproducible batches, connect operators to the native mathematical kernel (rather than duplicating examples as new families), qualify implicit filtering and seam/rank handling, and extend the public Atlas only after release verification.
