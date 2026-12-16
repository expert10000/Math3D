# Live measurements in Geometry

Open Geometry → Procedural → Scene or Analyze → Live measurements. Select a tool, capture A and, where needed, B, then save. An object dropdown supplies its world origin for a point input. To use a mesh vertex, edge or triangle instead, press Pick, click in the viewport and choose Use selection. Reverse changes the direction of an edge vector.

## Try a dependent construction

1. Place two objects at (0, 0, 0) and (3, 0, 0).
2. Save Point distance between their origins as d. Choose Use as radius, select the first origin and construct the circle.
3. Move the second object to (5, 0, 0). Both d and the circle radius should read 5 u.
4. Save the project, close it and reopen it. Move either source again. Hide the distance to keep the circle alone. Remove the circle before deleting its driver.

The circle is a linked XY overlay. Measurements and their dependents use ordered definitions in the Geometry source extension `math3d.geometry.dimensions.v1` and in workbook Geometry state. The saved definition contains source IDs and any picked indices. Values are recomputed. Missing inputs or changed index topology produce an unavailable result. Recreate a measurement if a mesh is replaced with unrelated geometry using the same index layout.

## Interpreting results

- The unit u is one scene length unit. Mass uses an arbitrary mass unit m. Density is uniform within each solid. Centre of mass therefore equals the solid centroid. Inertia gives the three moments about world-parallel axes through that centre.
- Line and plane measurements use infinite supporting lines and planes. Dihedral values are unsigned between 0 and 90 degrees. Relation markers test the edge directions or lengths and impose no constraints.
- Boundary distance can be positive inside another solid. Clearance includes containment. The mesh containment test assumes connected, watertight, consistently oriented solids without self-intersections. It uses ray parity and can be ambiguous near degeneracies.
- Uniform spheres use analytic radius, diameter, area, volume, centroid and inertia. Sphere pairs use analytic separation. Other surfaces use display triangles. Faces are individual triangles. Perimeter sums all boundary loops. Open meshes cannot supply volume or inertia.
- Constructed curve length samples the centreline at 1,024 intervals. Oriented boxes follow the object frame. The displayed box values are side lengths. Large mesh comparisons run on the renderer thread and can slow continuous dragging.
