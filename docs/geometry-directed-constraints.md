# Geometry directed constraints

## Workflow

Open Geometry in procedural mode and expand **Constraints** in Scene, Construct or Analyze. Select a target, a source (and a mirror plane where applicable), choose the relationship and its parameters, and add it. Drive mode updates the target whenever its source transforms or size changes. Check only evaluates the same relationship and leaves all objects unchanged.

The right-side Dependencies inspector lists constraints involving the selected object. Successful directed relations also appear in Scene Explorer dependency links. Rows in the constraint panel show state and linear/angular residuals in scene units and degrees. Edit, disable, enable, select or remove a row. Disabling or removing a driver releases the affected controls at their last computed values.

## Supported relations

| Relationship | Geometric meaning |
| --- | --- |
| Coincident | Match object origins |
| Parallel / perpendicular | Relate local X axes |
| Collinear | Align local X axes and project target origin onto source line |
| Coplanar | Align supporting planes and project target origin onto the source plane |
| Equal length | Match box or plane width via proportional scaling |
| Equal radius / fixed radius | World radii of uniformly scaled spheres |
| Concentric | Match sphere centres |
| Tangent | Sphere to supporting plane (chosen normal side) or external sphere tangency |
| Symmetric | Reflect source origin in the selected mirror plane |
| Fixed distance | Distance between origins |
| Fixed angle | Angle from 0 to 180 degrees between directed local X axes |
| Point on curve | Place target origin at parameter t on a constructed centreline |
| Point on surface | Place origin at (u,v) on a sphere, plane or supported constructed patch |
| Point on Z axis | Target origin projected onto source local Z axis |
| Match orientation | Copy all three orientation degrees, including twist |

For a zone of freedom, projection preserves the target's current admissible coordinate where possible. If a direction is undefined, a deterministic perpendicular/radial direction is used. Plane primitives respect their configured XY, XZ or YZ support plane. Generic frame planes use local XY. Point-on-curve and surface parameters are fixed values in [0,1].

## Degrees of freedom

The inspector accounts for a seven-degree-of-freedom object frame (three translations, three rotations and one proportional scale). For instance, coincidence removes three position degrees and sphere-plane tangency removes one. Match orientation removes three rotation degrees. A coincident sphere with fixed radius and matched orientation therefore has zero remaining frame degrees. Shape parameters, nonuniform scaling ratios, and independent mesh edits lie outside this count. Check-only relations do not consume degrees of freedom in the directed editor.

The directed engine permits one active driver per transform channel. Identical driver definitions are redundant and counted once. Contradictory fixed values for the same source and target are conflicting. Other overlapping channels are blocked pending a general solver. The engine does not classify such equations as mathematically inconsistent. A missing, unsupported or degenerate source is unavailable. Cycles, locked targets and unresolved upstream drivers are blocked, with the last geometry retained. Residuals are evaluated against the current geometry for blocked rows whenever possible. A blocked target has unresolved DOF.

The fixed absolute tolerances are 10^-6 scene units and 10^-6 degrees. General rank analysis, arbitrary vertex/edge/face constraints, sliding parameters and coupled nonlinear solving are future extensions. Legacy derived drivers and new drivers are kept separate to avoid cross-system cycles.

## Persistence and acceptance

Definitions use the Geometry source extension math3d.geometry.directedConstraints.v1 and the workbook Geometry state. The definition contains stable IDs, relationship, input parameters, drive/check mode and enabled status. Values and residuals are recomputed from actual source geometry after reopening.

A representative journey creates a plane and sphere, drives the sphere tangent to the plane, sets its radius, moves the plane, inspects the sphere position and residual, adds a conflicting radius, removes that conflict, saves and reopens the project. The sphere should follow the plane without an external backend, and the saved constraint definitions should be present after reopening.
