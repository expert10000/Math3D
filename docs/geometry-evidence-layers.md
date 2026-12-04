# Geometry Evidence Layers

Open Geometry → Analysis → Geometry Report. Compute surface curvature on an object, then click K, H, k1 or k2 in the result. The linked viewer colours the actual display mesh. Evidence Layers controls remain available in Geometry Analysis when the report is closed.

## Object views and report figures

Analysis starts with images of the actual scene objects. Views opens a larger object preview with Isometric, Front (+Z), Right (+X), and Top (+Y) cameras, using the viewer's Y-up convention. Standard images are orthographic, isolated opaque display geometry with source colours and world transforms. Opening a view sets the live viewer's direction and frames the object; the live viewer retains its perspective projection. Hidden objects can be imaged without changing scene visibility.

The gallery pages eight objects at a time and uses one reusable renderer. Current page previews are included automatically in Save, JSON and Print. Add view retains an image when navigating pages or changing orientation. Capture current viewer records the current rendered geometry and evidence overlays, with a caption describing the active layer; HTML legends and controls are not captured in that raster. Up to 24 figures and 2 MiB of image data fit in one report. Each isolated render is limited to 250,000 vertices / 300,000 triangles; larger objects can use viewer capture. Missing or unsupported geometry has a visible placeholder, with no preset-image substitution.

Figures retain source revision, geometry fingerprint, camera, capture time and encoded pixels. Changed/missing sources are marked while the recorded image stays unchanged. Saved reports embed their figures in JSON; CSV includes image metadata. Added figures and camera choice also persist in Project study state. Historical saved figures can be expanded from Saved. Print uses a flowing report layout so figure cards continue across pages.

## Fields and probes

Choose a quantity, automatic/symmetric/manual range, and optional principal directions. A legend shows the recorded source and revision. Active evidence uses the full display mesh because Fast preview suppresses ordinary scene overlays. Field computation is limited to 150,000 display vertices, and direction glyphs are budgeted to approximately 70 per direction.

While a layer is active its colours replace the object's visible material. Ordinary selection fills are suppressed so they cannot obscure the evidence; the source remains pickable and vertex markers remain available. Disabling the layer restores the material. White glyphs mark k1 directions and dark glyphs mark k2 directions.

Click the object to inspect its nearest display vertex, or enter a probe vertex number. The panel reports K, H, k1, k2, method, quality and withholding reasons. This is a nearest-vertex probe, not interpolation or a certified point picked on the analytic surface. Umbilic directions are hidden. Source revision and display-mesh fingerprints must still match; a changed source suppresses the layer and probe until refreshed.

Analysis quality colours have five exclusive classes: valid (green), uncertain (amber), boundary (blue), sharp edge (orange), unsupported (grey). Percentages refer to display vertices and sum to 100%. Boundary/sharp values are withheld. Uncertain values, including sampled construction derivatives, remain explicit estimates. Topology masks identify coincident seam positions without welding or changing the object. Large facet angles on a matched smooth source chart are treated as sampling uncertainty, rather than asserting a true source crease.

Boxes use exact piecewise planar source regions: K, H, k1 and k2 are zero inside their six faces. There is no globally smooth Box chart. Values at edges/corners are withheld, and flat-face principal directions are not unique. The default coarse Box has only edge/corner display vertices; refining tessellation exposes face-interior layer samples. Explicit Mesh means exclude boundary, sharp and unsupported samples and retain their coverage qualification.

Readiness and topology reports distinguish display indices from incidence at exact coincident positions. Hard-normal/UV seams are preserved; nearby gaps are never silently closed. Bounding-box and support-plane sampling only produces unverified intersection candidates, not a proof of self-intersection or its absence. Recompute existing reports to replace diagnostics recorded by an older implementation.

## Construction sources

Constructed Bézier, interpolated, polyline, composite and helix curves use the same evaluator as their displayed centerline. Curvature and torsion use numerical derivatives, quadrature and recorded piecewise breakpoints. The default object basis refuses to silently substitute a curve preset.

Extruded, ruled, revolved, lofted, Coons and spline-named patch templates reuse the display builder evaluator. Sweep charts reuse the actual path and its sampled Frenet frames. Their derivatives are finite differences; boundary stencils and unsupported/singular regions do not receive qualified values. The existing spline-named templates are procedural evaluators, not certified arbitrary NURBS control nets. Solid caps and sharp edges remain outside a smooth source chart.

## Resolving failures

Failed report results offer quality inspection, a finer-tessellation preview, explicit basis selection and the existing Geometry → Mesh diagnostics handoff. The preview shows parameter changes and affected records before Apply. It rechecks source revision, parameters and lock state. Applying refinement does not regenerate frozen derived results; compute again to obtain fresh evidence. Imported meshes require Mesh diagnostics/remeshing rather than fabricated procedural tessellation controls.

## Project study state

Project Save captures Geometry report snapshots, analysis records, queue selections/workload, comparison pair identities, compute options, and the active evidence field/layer settings. Save the Project, then reopen its Geometry document to restore the investigation. Running workers and transient picks are not resumed.

Reopening frames the restored active field when its recorded source revision is current.

Study state is an optional Geometry display field. It does not change the Geometry source hash or mathematical revision. Capture is deferred until Save to avoid a full study checkpoint for every interactive update. Report snapshots retain qualified scalar/table evidence; dense fields live with the analysis and active layer rather than being duplicated into every report snapshot. Old Geometry documents without study state remain readable.
