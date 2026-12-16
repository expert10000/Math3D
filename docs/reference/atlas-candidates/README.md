# Mathematical Atlas candidate catalogues

Independent mathematical reference data and the source of the generated native registry. The Graph Gallery and Surface workspace expose eligible representations as editable native copies; public Atlas v1 remains unchanged.

| Catalogue | Entries | Representations | Offline scenarios |
|---|---:|---:|---:|
| [2D curves](curves/README.md) | 108 | 158 | 140/140 |
| [Surfaces](surfaces/README.md) | 91 | 128 | 101/101 |
| Total | 199 | 286 | 241/241 |

CA-04 / SA-04 adds 18 curve and 11 surface definitions; every new canonical formula is accepted by the current native adapter at defaults and named presets. See [native integration and acceptance evidence](NATIVE_INTEGRATION.md).

## Use the alphabetical indexes

- [2D curves A–Z](curves/ALPHABETICAL_INDEX.md): 226 source links from the English index (225 distinct URLs).
- [Surfaces A–Z](surfaces/ALPHABETICAL_INDEX.md): 209 French and 201 English index links; translations and aliases are not distinct surface counts.
- [Curve formulas](curves/FORMULAS.md) and [surface formulas](surfaces/FORMULAS.md).
- [Curve candidate data](curves/curve-catalog.json) and [surface candidate data](surfaces/surface-catalog.json).

## Verify offline

```bash
python -m pip install -r docs/reference/atlas-candidates/verification-requirements.txt
python docs/reference/atlas-candidates/curves/verify_catalog.py
python docs/reference/atlas-candidates/surfaces/verify_surface_catalog.py
python docs/reference/atlas-candidates/verify_batch03_invariants.py
python docs/reference/atlas-candidates/verify_batch04_invariants.py
python docs/reference/atlas-candidates/validate_catalogues.py
python docs/reference/atlas-candidates/generate_atlas_registry.py --check
python docs/reference/atlas-candidates/generate_reference_docs.py --check
```

Actual saved evidence is in the two verification reports. These checks are independent of the Math3D runtime. They do not prove global topology, singularity classification, or source-image transcription. Surface Atlas v1 remains the existing seven allowlisted native recipes. Candidate data should be parsed into a validated AST through an allowlisted adapter; never evaluate arbitrary source strings.

The [curve integration roadmap](curves/INTEGRATION.md) and [surface integration roadmap](surfaces/INTEGRATION.md) describe staged native implementation and acceptance criteria. The named source is a reference for the mathematical family, not a copied formula image or site design.
