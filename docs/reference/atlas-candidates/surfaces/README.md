# Math3D Surface Atlas — candidate integration pack v0.4

**Date:** 2026-12-16. **Scope:** independently normalized mathematical definitions, source coverage and offline evidence. Existing native Atlas v1 recipes stay unchanged.

## Contents

- `surface-catalog.json`: 91 surface definitions, 128 representations (parametric, explicit height, implicit).
- `surface-catalog.schema.json`: candidate structural schema.
- `FORMULAS.md`: mathematical formula reference with domains, curvature notes, topology and source references.
- `ALPHABETICAL_INDEX.md`: A–Z candidate, English and French reference inventories.
- `source-coverage.csv`, `source-coverage-fr.csv`: linked-page audit from both alphabetical indices.
- `verify_surface_catalog.py`, `verification-report.json`: actual offline numerical evaluations and analytical curvature comparisons.
- `INTEGRATION.md`: staged integration into existing native Math3D kernel and public Atlas.

## Source and coverage

Primary French index: https://mathcurve.com/surfaces/surfaces.shtml
English counterpart: https://mathcurve.com/surfaces.gb/surfaces.shtml

French A–Z index: 209 linked reference IDs (24–232) resolved, including external references. English A–Z index: 201 linked reference IDs (24–224) resolved. These are source links, not a count of distinct mathematical surface families. Many entries concern theory, construction operators, invariants, aliases or external sources. The English inventory maps 132 links to candidate definitions or related examples; the remaining 69 links need mathematical or editorial review. French links are matched to candidate entries when normalized translated page paths agree, without assuming title equivalence. Source images containing mathematical formulas were not fully transcribed. No artwork or descriptive prose from the site is reproduced. Standard definitions use independently chosen parameterizations; subfamilies or geometric approximations are clearly labeled.

## Existing native mappings

| Candidate ID | Native ID | Notes |
|---|---|---|
| plane | plane | Native inclination uses c=0. |
| sphere | sphere | Same parameterization and normal, different selectable default radius. |
| torus | torus | Existing ring torus contract R>r preserved. |
| hyperbolic-paraboloid | saddle | Native special case a=b; do not change v1 parameter schema. |
| catenoid | catenoid | Same canonical angular/axial chart; H=0. |
| cylinder | cylinder | Same chart; native default radius may differ. |
| cone | cone | Same chart; native orientation sign -1 flips candidate parameter-cross H. |

Mapping is documentation, not a declaration that all new definitions have passed native runtime tests. The native Atlas validates only the seven existing allowlisted recipe IDs. Candidates must be adapted and individually qualified.

## Reproducible verification

```bash
python -m pip install sympy numpy jsonschema
python verify_surface_catalog.py
```

Actual run: **101/101 PASS**, 2200 finite chart samples, 1177 implicit residual checks, 1354 curvature comparisons, and 315 seam checks. See `verification-report.json` for actual counts, cases, scaled residuals and curvature errors. Checks include interior coordinate samples, implicit witnesses, independent first/second fundamental form calculations and periodic/twisted seam matches. Implicit-only entries mostly have limited witnesses, not exhaustive contour tests. Implicit-only Scherk has regular nontrivial curvature witnesses. No proof of global regularity, complete contour recovery, topology, or native runtime qualification is claimed.

Curvature convention for parametrized charts: normal X_u × X_v, second fundamental form from the normal component of X_uu, X_uv, X_vv; normal reversal negates H but not K. Height graphs use an upward normal. The normal of an implicit field uses its gradient direction if needed. Surface and mesh analysis must distinguish analytic topology, parameter domain topology, and self-intersecting image topology.

Use only a validated AST for production evaluation. The symbolic strings are trusted data solely for this offline verifier; never pass arbitrary user strings to sympify/eval. Convert descriptive parameter/implicit constraints to typed predicates before runtime use. Chart intervals are visualization bounds, not necessarily full analytic domains. Periodic parameter seams must not be confused with periodic height translations. For special surfaces, gate the corresponding capabilities until implemented.

The gyroid, Schwarz P/D and Neovius trigonometric entries are **nodal approximations** and must not be labeled exact minimal surfaces.
