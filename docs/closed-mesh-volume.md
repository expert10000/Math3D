# Closed indexed meshes: native shell checks and section profiles

Open Kernel Lab → Notebook → Sections and continuation → Closed mesh volume check,
or Graph → Study · Sections. Live indexed mesh inputs are available through the
arbitrary plane section inspector in Mesh reports and Surface studies.

Start with the 2 × 3 × 4 box. Both methods return 24 cubic model units for axial
planes. Select a different normal and sample count; inspect a slab, plot a
snapshot of its quantity in Graph, and download the measured table. Try the
open and inward-wound versions: the volume comparison is withheld.
A custom mesh JSON contains flat finite `positions` and zero-based `indices`.
An archive contains a bounded little-endian byte resource (Float64 positions and
Uint32 indices), its SHA-256, measurements, normal, slab count, selected row and
displayed metric. Reopen recomputes from bytes and refuses altered measurement
data or an archive for another live mesh. The loaded client may be disconnected.
It is not a signed/authenticated artifact; someone can replace both bytes and
checksum and recompute a different valid report.

The native command is
`M3DClosedMeshVolume[{0,0,0,1,0,0,0,1,0,0,0,1},{0,2,1,0,1,3,1,2,3,2,0,3},{0,0,1},32]`.
The first volume is the oriented sum of tetrahedra, translated to a mesh vertex;
the second is a midpoint integration of plane contour areas using the original
triangles, not a smoothed model. Offset coordinates are relative to that vertex.
Boundary edges, non-manifold edges, inconsistent orientation, degenerate/duplicate
faces, pinched vertex fans, multiple index-disconnected shells and inward winding
are rejected rather than silently repaired. The numerical comparison is not a
rigorous error bound. Geometric self-intersections, overlaps and nested solids are
not certified by this test. Units are model units.

Limits: 10,000 indexed vertices and triangles, coordinates within ±1e9, 16/32/64
slabs and an explicit triangle evaluation budget. JSON files are bounded to 2.5 MB.
Local shell computations do not require Sage, Wolfram, or a worker server.
