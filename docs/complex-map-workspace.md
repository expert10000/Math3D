# Complex map workspace

Open **Complex Analysis → Complex map**. Its dedicated left panel is available in
both gallery and work layouts. It edits the existing complex-map specification:
direct `f(z)` or Re/Im components, rectangular domain, sweep/height representation,
value scale, sampling, clipping, and the `w^k = p(z)` sheet model.

The linked Z/W planes use the last successfully built specification. Hover a plane
or the 3D surface to inspect a point; click to pin it. Coordinate inputs provide a
keyboard-accessible way to inspect and pin a domain point. Unpin resumes hover
inspection. W-plane picking returns one nearest sampled preimage on the active
sheet, not an exhaustive inverse-function solution. Its automatically fitted
window can exclude extreme values; an off-screen selected point is labelled.

The inspector distinguishes the mathematical value `w` from the scaled/clipped
value used for the 3D embedding. Surface picking reads interpolated domain UVs and
the indexed triangle's sheet block, including combined Re/Im surfaces. Both planes
and the 3D marker update from that same point. Plane grids show the active sheet;
the readout identifies the sheet actually picked on the surface.

Edits clear the point and disable picking until a successful rebuild. With Live
update off, **Build surface** applies the pending controls. Invalid expressions,
degenerate domains, or builds without finite faces keep the previous surface and
show an error.

Entry fits the surface in an isometric view. Subsequent live edits preserve the
camera. **Fit surface**, **Isometric**, **Top**, and **Front** explicitly reframe
after the mesh bounds and orientation have committed.

Validation: `renderer/src/math/complexMapInspection.test.ts` checks mathematical
versus display values, all embeddings/axes, sheets, omitted samples, and framing
bounds. `tests/e2e/complex-map-workspace.spec.ts` exercises controls, plane/surface
picking, pinning, camera preservation, stale edits, and invalid builds.
