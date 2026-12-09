# Complex numerical results (C06)

C06 keeps the existing Residue/Path Lab calculations as immediate previews and adds
an explicit publication step for scientific numerical evidence.

## UI location

Open **Complex Analysis -> Residue Lab**, choose the **Residue** inspector tab, and
select **Publish numerical analysis**. The blue F06 inspector reports:

- numerical status and the explicit “not proof” evidence boundary;
- exact source revision, method, engine, tolerance, and error estimate;
- valid/attempted function evaluation counts;
- branch-cut crossings and near-pole diagnostics;
- F07 artifact availability.

The older inline integral, residue, winding, and Laurent displays remain visible.
They are labelled as legacy numerical previews until published because they do not
carry a complete F06 result envelope.

## Scientific contract

`publishComplexNumericalAnalysis` accepts only a validated
`ComplexAnalysisDocument`. It compiles its normalized AST through the safe preview
compiler, computes centered finite-difference agreement, rational pole candidates,
bounded adaptive Simpson contour quadrature, coarse/fine winding, branch-cut crossings, and pole
proximity. It publishes compact metadata through `AnalysisResultEnvelope`; sampled
arrays are never embedded in the result.

The status is always `numerical`. Agreement within tolerance never promotes this
record to `exact` or `certified`.

## Qualification (algorithm version 2)

Only contours explicitly marked closed receive a closing edge. Open paths retain
an ordinary path integral and have no winding. Integrals have a shared 20,000
function-evaluation budget and maximum subdivision depth 12. Missing samples,
exhausted budgets, known pole encounters, and principal branch-cut crossings leave
`contour.qualified` false and both `integral` and `errorEstimate` null; partial sums
are never published as complete integrals. Error estimates are numerical estimates,
not certified bounds. A missing contour also has a null integral.

Cut checks follow the actual expression AST, including shifted log/root arguments;
an entire function such as `exp(z)` does not acquire a cut merely because the lab's
branch controls have a default principal policy. The direct evaluator uses principal
values; custom continuation cuts do not redefine that evaluator. Source winding is
reported only when every contour is closed and its coarse/fine phase samples agree.
Result IDs and provenance distinguish the probe and tolerance.
