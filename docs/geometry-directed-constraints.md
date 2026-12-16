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

The fixed absolute tolerances are 10^-6 scene units and 10^-6 degrees. The original directed engine does not perform general rank analysis or nonlinear solving; use the coupled mode described below. Sliding parameters remain outside the scope. Legacy derived drivers and new drivers are kept separate to avoid cross-system cycles.

## Persistence and acceptance

Definitions use the Geometry source extension math3d.geometry.directedConstraints.v1 and the workbook Geometry state. The definition contains stable IDs, relationship, input parameters, drive/check mode and enabled status. Values and residuals are recomputed from actual source geometry after reopening.

A representative journey creates a plane and sphere, drives the sphere tangent to the plane, sets its radius, moves the plane, inspects the sphere position and residual, adds a conflicting radius, removes that conflict, saves and reopens the project. The sphere should follow the plane without an external backend, and the saved constraint definitions should be present after reopening.

## GEO-C02–C08 — coupled numerical geometry

The original Drive workflow remains available for directed analytic recipes. The new **Solve together** behaviour solves all connected enabled coupled equations at once. An object is movable if it is the target of an enabled coupled constraint and is not locked. Objects appearing only as sources or mirrors remain reference frames. This makes the choice of movable objects explicit rather than arbitrarily moving both sides.

| Milestone | Implemented capability | Main verification |
| --- | --- | --- |
| GEO-C02 | Persistent vertex, edge and triangular-face references; point on line/plane | Anchor topology check, world-space edge/face evaluation |
| GEO-C03 | Multiple equations per movable target and connected sets across targets | Two independent distances, connected coincidence |
| GEO-C04 | Central-difference Jacobian, pivoted numerical rank and projected frame DOF | Independent/dependent equations; rank-seven frame |
| GEO-C05 | Bounded damped Gauss–Newton/Levenberg–Marquardt solver | Singular-start distance, tangency, independent distances |
| GEO-C06 | Explicit fixed-value conflicts, local redundancy, nonconvergence and rollback | Conflicting radii, inconsistent distances, locked target |
| GEO-C07 | Scene symbols, outlines, status colours and per-constraint visibility | Marker geometry/visibility; shared viewport overlay |
| GEO-C08 | Named native mathematical expressions and measurement-driven scalar constraints | Parameter dependencies, measurement updates, cycle detection, project round-trip |

### Subentity workflow

Select a constraint and choose **Pick vertex**, **Pick edge** or **Pick face** under the target/source reference, then pick the appropriate procedural object in the viewport. Capture with **Use target selection** or **Use source selection**. The allowed kinds depend on the relation. The selection stores the object ID, topology fingerprint and local mesh index or index pair. The solver transforms the referenced local geometry on every candidate pose; the anchor follows translations, rotations and scales. A changed mesh topology makes the anchor unavailable until repicked. This is a fixed mesh-subentity reference, not persistent CAD B-rep feature naming. An edge denotes a supporting line when used for line relations; a selected triangle denotes a supporting plane for plane relations.

### Solver and diagnostics

The coupled solver uses seven pose variables per unlocked target: normalized position, a local rotation-vector increment and log proportional scale. The residual contains separate linear and angular equations, with translation normalization to improve conditioning. A finite-difference Jacobian and pivoted row-rank estimate show the component rank, remaining DOF, and each object's projected local freedom. A constraint is redundant if it adds no independent rank at the solved configuration in definition order. Rank and redundancy are local, numerical and tolerance-dependent, not a symbolic proof. Plane normals and edge directions can express parallel, perpendicular and angle equations. The solver accepts only if every physical residual is within 10^-6 scene units and 10^-6 degrees; failed components retain their original pose. It attempts a deterministic perturbed initialization if needed. Explicit incompatible values on the same relation are marked Conflicting; other failures are Unsatisfied, Blocked or Unavailable as appropriate (not an infeasibility proof).

A directed source can feed a coupled target if the upstream directed relation is resolved. A coupled target must not also be a directed/legacy target, and a directed dependency cannot depend on a coupled target. Each connected system is limited to 12 movable targets and 64 constraints. Solver scope is procedural object frames, not independently editable mesh vertices, variable curve/surface parameters, or full CAD sketch/boundary representation.

### Parametric dimensions

Add parameters in the Constraints inspector, e.g. `a = 2` and `r = 2*a`. A fixed radius, distance or angle can use `r`, a native mathematical formula, or a named independent scalar measurement such as `d`. Expressions use the native Math3D parser and real numeric evaluator, not script execution. A parameter change or source measurement update recomputes the constraint. Directly referenced measurements must have length (scene units) or angle (degrees) appropriate to the relation; parameters themselves are numeric and interpreted in the receiving quantity's units. Full dimensional algebra is not implemented. Measurement dependencies on any active driven/coupled target are rejected to prevent a feedback loop. Cycles, missing symbols, duplicate names and nonfinite/out-of-domain values are diagnosed.

Both parameter definitions and constraint definitions persist in workbook state and in Geometry native source extensions (`math3d.geometry.constraintParameters.v1`, `math3d.geometry.directedConstraints.v1`). The marker visibility setting also persists; solve diagnostics are recomputed from saved geometry and definitions. Old directed definitions retain their original meaning.

### Qualification journey

Create a sphere and a plane, add `radius = 2`, solve fixed radius from that expression and tangency to the plane. Move the plane, verify the sphere follows and inspect the rank and residual. Create a second fixed radius with a different value and verify the whole component stays at its last accepted pose. Remove the conflicting relation. Create a separate point-on-plane constraint from a picked vertex and face and verify the world-space residual goes to zero. Save, cold reopen, change the parameter and verify the recomputation and marker visibility.
