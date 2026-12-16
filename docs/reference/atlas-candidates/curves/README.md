# Math3D Curve Atlas — integration pack v0.1

**Date:** 2026-12-16
**Target:** Math3D Graph + Mathematical Kernel; standalone candidate data, no repository changes.

## Contents

| File | Purpose |
|---|---|
| curve-catalog.json | Machine-readable candidate definitions, normalized in an explicit restricted infix dialect. |
| curve-catalog.schema.json | Structural JSON Schema. |
| FORMULAS.md | Human-readable mathematical formulas (LaTeX and executable expressions), domains, notes, defaults, provenance. |
| source-coverage.csv | Reference-link discovery audit: resolved links and candidate coverage/backlog. |
| verify_catalog.py | Offline reproducible SymPy/NumPy mathematical smoke tests for the shipped catalogue. |
| verification-report.json | Actual saved output, per curve and preset. |
| INTEGRATION.md | Proposed adaptation and acceptance milestones for Math3D. |

## Source and coverage

Primary reference: https://mathcurve.com/courbes2d/courbes2d.shtml
English counterpart: https://mathcurve.com/courbes2d.gb/courbes2d.shtml

The English index link identifiers 30–255 were surveyed: 226 links, 225 distinct resolved URLs (two links address the same rectangular hyperbola page). The catalogue contains 52 independently defined seed entries, not a bulk transcription. The coverage CSV records which references have candidates and which remain backlog. The French index also offers classifications by equation form and geometric construction; the English link inventory is not proof of total coverage of the entire French site.

Many source equations are images. The source pages were resolved, but their formula graphics were not comprehensively read or transcribed. Mathematical definitions use independent standard conventions, sometimes a specific subfamily, rotation, scaling or parameter normalization. Treat each source link as a reference to the named curve, not evidence that the site uses exactly our parameters. No external images, site layout or narrative descriptions are copied.

## Verification

Run the supplied verifier in a Python environment with SymPy and NumPy:

```bash
python -m pip install sympy numpy jsonschema
python verify_catalog.py
```

Actual run: 52 curves; 77 default/preset scenarios passed; 2,001 sampled points; 1,227 implicit-equation checks; 29 endpoint closure checks. The report includes all cases. For the implicit-only Cassini family, checks use explicit axis witnesses, not full contour verification. Numerical sample checks do not prove global equality of curve sets, completeness of branches, singularity classification, topology, or acceptance in the actual Math3D runtime. Open endpoints and singular limits require separate tests.

The verifier uses SymPy on this shipped trusted data. Production code MUST parse an allowlisted expression language or validated AST; never execute arbitrary catalogue strings. The dialect is deliberately backend-neutral and needs an adapter to the current native parser. Entries with special capability requirements remain gated until implemented. Parameter constraints in this seed are descriptive strings, not executable predicates; compile/validate them explicitly before enabling interactive editing.

### Important convention decisions

- Use radians; use `**` for exponentiation and explicit `*` multiplication in the data interchange form, not JavaScript evaluation.
- Separate analytic domain from finite display intervals, including endpoint inclusion.
- Negative polar radius is meaningful; convert using x=r cos(theta), y=r sin(theta).
- Some algebraic equations are consequences rather than equal real loci; retain constraints and canonical parameterization.
- Closure is not the same as a simple Jordan curve: loops, cusps, multiple traversals and self-crossings are possible.
- Some standard families are restricted to positive integer radius or frequency ratios; future phases can add rational ratios and nonclosed traces.
- Do not silently substitute visually similar curves or infer missing formulas from names alone.
