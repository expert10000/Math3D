# Mesh Analyze v1 workflow freeze

Freeze date: 2026-09-10

Mesh Analyze v1 keeps one shared document scene and one scientific workflow:

| Region | v1 responsibility |
| --- | --- |
| Left | Choose the target, analysis family, parameters, and selection scope. |
| Center | Display the mesh, scalar/vector layers, diagnostics, and independent probe. |
| Right | Interpret the active scientific result, selection, diagnostics, and computation history. |

VTK and CGAL remain implementation backends behind the shared workflow. They do not receive separate primary panels. VTK supplies independent curvature and triangle-quality references plus supported mesh operations. CGAL supplies authoritative integrity operations and triangulated-surface shortest paths. The renderer owns interactive scalar/vector analysis and presents backend provenance in the shared Inspector.

The frozen v1 acceptance scenarios are:

1. **Clean sphere:** zero boundary and coincident defects, an explicit approximate self-intersection warning, finite curvature, and the left/center/right workflow.
2. **Fandisk:** real-mesh curvature and reusable surface-feature classification.
3. **Stanford Bunny:** worker-backed curvature and feature publication with computation history.
4. **Problem mesh:** canonical invalid state and actionable boundary diagnostics.
5. **Graph versus surface:** distinct approximate edge-graph and CGAL triangle-interior paths, with the surface path shorter on the reference open cube.

After preparing the CGAL worker with `npm run setup:cgal-worker`, run the complete acceptance gate from the repository root:

```powershell
npm run test:mesh-analyze:v1:acceptance
```

That command runs the focused numerical/unit contract, the existing scientific UI suite, the five v1 scenarios, independent VTK references, CGAL geodesic and boolean verification, and current-build Bunny/Armadillo/Dragon worker profiling.

Changes after this freeze must preserve result semantics, layout responsibilities, backend provenance, revision-safe publication, and the five acceptance scenarios. New analysis families belong in the shared taxonomy and Inspector rather than engine-specific primary workflows.

## Integrity and export behavior

- Topology interpretation and discrete-curvature validity include vertex-link checks. Closed sheets touching at one indexed vertex are non-manifold even when every edge has two incident faces.
- The Python compatibility validator uses NumPy incidence and sampled segment-triangle tests. Its response records `selfIntersection.complete = false` and the actual method; even an untruncated sample does not certify coplanar or boundary contacts. Such evidence cannot promote an otherwise clean mesh to Healthy.
- Compatibility remeshing applies edge splits to every incident triangle, preserving conforming connectivity. Zero remesh and smoothing iterations are honored. Sharp-edge preservation includes dihedral creases of at least 30 degrees, as well as boundary and non-manifold edges. This remains a conservative split-and-smooth method, not exact CGAL isotropic remeshing.
- Mesh export defaults to the retained full source. The Save options overlay offers an explicit display-preview export and shows exported vertex/triangle counts. OBJ, PLY and GLB use the same source selection.
- Desktop imports validate coordinate finiteness, representable position values and triangle indices after decoding. Invalid numeric data is rejected before replacing the active mesh; inspectable topology defects remain importable. Subdivision interpolates valid per-vertex UVs and discards malformed UV buffers.
- Active-mesh Validate, Repair, Repair + validate, Remesh, Clean, Decimate, Smooth, and Smooth + validate capture source authority before awaiting worker work. Switching or editing the source discards late values and errors before they can replace geometry or publish active result/validation history. Native documents use exact source generations; sampled meshes without a document use the dataset publication counter. Smooth + validate captures the newly published smoothed generation before its validation stage. A discarded run clears its busy state and reports that the source changed so the operation can be rerun.

Focused worker regression command: `python -B -m unittest python.tests.test_mesh_integrity -v`.

Latest-result Validate and Repair also capture the exact result object. A replaced
or cleared result, or a changed active source, discards late values and failures
before history, validation, or repaired Geometry objects are published. Geometry's
validation action reports a recorded result only when the validator actually
completed and retained a validation payload.

Mesh Boolean operations capture both the active Mesh source and the selected
Geometry operand B. Edits, moves, removal, or reselection invalidate late results
and failures after input/output fingerprinting and every worker stage, including
all three Split stages. Auto Union checks source authority after validation and
tracks its newly created offset copy while React publishes it. Cancellation stops
publication in both workflows; stale runs clear busy state without adding a
result or overwriting the review. Unrelated Geometry edits retain operand identity
and do not invalidate the run.
