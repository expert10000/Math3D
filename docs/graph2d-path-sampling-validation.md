# Parametric and polar plot validation

The shared path sampler validates candidate screen-space chords at their midpoint,
quarter points and a deterministic nonuniform parameter fraction `(3 - sqrt(5))/2`.
Checks include nearly coincident endpoints: a closed chord can hide repeated loops.
Every discovered observation is retained during refinement; an undefined off-grid
observation becomes a split boundary rather than disappearing at the next level.

This remains a finite, approximate plot sampler, not a proof of topology or coverage.
It does not replace authored-interval traversal-length or signed-area integration.
The existing evaluation, depth, time, segment and byte budgets remain in force.
Cells that cannot be validated within those limits are omitted as gaps. Resolved
prefixes remain visible; unresolved cells are never replaced with an unchecked chord.

Graphs → Workspace shows **Sampling incomplete** and expandable per-curve diagnostics
for current incomplete parametric/polar geometry. Retained/preview/error states keep
their existing priority. Narrowing the authored interval is one recovery option.
Export uses its own bounded sampling policy and shows its own incomplete state;
HTML/CSV and metadata retain per-object convergence, diagnostics and gaps. Live and
export quality may differ, so their geometry is not assumed to be identical.

Regression coverage includes 128-turn unit circles under both 12,000 and 4,096 sample
budgets, 512-turn dyadic aliasing, ordinary/narrowed circles, undefined off-grid
points, depth/sample/deadline limits, deterministic export evidence and native
authoring → warning → export → narrowing → hover/pin for both path types.
