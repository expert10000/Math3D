# Complex map workspace

Open **Complex Analysis → Complex map**. Its dedicated left panel is available in
both gallery and work layouts. It edits the existing complex-map specification:
direct `f(z)` or Re/Im components, rectangular domain, sweep/height representation,
value scale, sampling, clipping, and the `w^k = p(z)` sheet model.

The linked Z/W planes use the last successfully built specification. Hover a plane
or the 3D surface to inspect a point; click to pin it. Coordinate inputs provide a
keyboard-accessible way to inspect and pin a domain point. Unpin resumes hover
inspection. W-plane hover previews a nearest sampled preimage; clicking refines
the target with a bounded multistart, damped real-Jacobian Newton search. **Find
preimages of w** also accepts a target by keyboard and lists converged alternatives
with sheet and residual. Search can use all visible sheets or just the active
sheet. It is numerical and not guaranteed exhaustive. When no candidate converges,
the nearest approximation is explicitly labelled and requires a separate action
to inspect. The automatically fitted W window can exclude extreme values; an
off-screen selected point is labelled.

The inspector distinguishes the mathematical value `w` from the scaled/clipped
value used for the 3D embedding. Surface picking reads interpolated domain UVs and
the indexed triangle's sheet block, including combined Re/Im surfaces. Both planes
and the 3D marker update from that same point. Plane grids show the active sheet;
the readout identifies the sheet actually picked on the surface.

Pinned source coordinates survive changes to value scale, clipping, sweep axis,
representation, sampling, and coloring. A rebuild reevaluates their display
positions and preserves inverse evidence. Function, domain, and branch changes
clear pins with an explanation; hiding the pinned sheet also clears it. Picking
is disabled while controls differ from the last successful build. With Live update
off, **Build surface** applies pending controls. Invalid expressions, degenerate
domains, or builds without finite faces keep the previous surface and show an error.

Phase coloring uses mathematical `arg(w)`, independently of display scale and
clipping. Zero is neutral gray because its argument is undefined. Optional
logarithmic magnitude bands have bright rings at `|w| = 2^k`. The same cyclic hue
legend is shown beside the controls and in the viewport. **Solid** disables phase
colors without rebuilding geometry or discarding a pin.

Zero, pole, branch-point, and cut overlays can each be toggled. Supported rational
zeros and poles use numerical polynomial root estimates and cancellation of
removable factors. Other zeros use a bounded numerical search; general pole
classification remains unavailable. Branch detection follows `log`, `sqrt`,
constant fractional powers, and the `w^k = p(z)` model through the controlled AST.
Branch-point classification uses supported rational arguments; other arguments
use numerical zero candidates and a local winding test. Cut preimages are
sampled in the displayed domain. Complex or unsupported branch structures may
remain unclassified; these overlays are not proofs or a complete singularity list.

Mesh faces touching detected principal cuts are conservatively omitted. Cut banks
are mapped separately, avoiding artificial bridges between sheets. Poles and
other undefined values have no invented finite image: the Z-plane marks their
source location and 3D rims show finite neighborhoods. Feature notes state their
scope and numerical evidence.

Entry fits the surface in an isometric view. Subsequent live edits preserve the
camera. **Fit surface**, **Isometric**, **Top**, and **Front** explicitly reframe
after the mesh bounds and orientation have committed.

Validation: `renderer/src/math/complexMapInspection.test.ts` checks mathematical
versus display values, all embeddings/axes, sheets, omitted samples, and framing
bounds. `complexMapImprovements.test.ts` additionally checks cyclic colors, pinned
source identity, multistart inverse alternatives, unreachable targets, cut rotation,
and seam geometry. `tests/e2e/complex-map-workspace.spec.ts` and
`complex-map-improvements.spec.ts` exercise the linked workspace and all four
presentation/inspection improvements in Electron.
