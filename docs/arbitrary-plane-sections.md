# Arbitrary plane sections

Open **Kernel Lab → Notebook → Sections and continuation → Arbitrary plane sections**. In **Graph → Study → Sections**, expand the same inspector under the ring controls. The two inspectors use the same native computation. A plane recipe is independent of the surrounding horizontal ring controls.

## A first experiment

1. Select the default torus and choose **Vertical cut**. The plane passes through the axis. The two paths bound separate disks. Select Path 2 and move **Linked sample** to follow a vertex in both views.
2. **Pin plane**, then drag vertically in the spatial view or set **Plane distance** to 0.5. The pinned paths appear dashed. Use **Recall** to restore the original selection, resolution and plane. Pin up to eight views of the same source. Switching surfaces clears the pins.
3. Choose **Equator**. The inner path is now a hole. For major radius 3 and tube radius 1 the analytic area is π (4² − 2²) = 12π. The two polygon lengths both contribute to the perimeter.
4. Expand **Section sweep** and choose **Scan offsets**. A changed row indicates a change in sampled status, component count or nesting. Choose its offset to inspect that section. Narrow intervals can contain undetected changes.
5. In Graph use **Plot selected path in Graph** to make a snapshot in plane coordinates. The line uses the ordinary Graph point-table store. Use **Export selected 3D Curve** for the original ordered coordinates.
6. **Export Surface and Curves** saves a separate native project containing the source Surface, one sampled Curve per component, derivation relations and a plane history note. **Reopen plane project** recomputes and checks its workspace before replacing the displayed study. The reader does not activate or overwrite a project. Reopening offline requires an already loaded web client.

## Commands

```text
section=M3DPlaneSection[Sphere[3],{1,1,1},2]
M3DSectionArea[section]
M3DSectionLength[section]
M3DSectionContours[section]
M3DPlaneSection[Torus[3,1],{1,0,1},0]
M3DSectionSweep[Sphere[2],{0,0,1},{-3,3,0.1}]
M3DPlaneSection[ParametricPlot3D[{u,v,u*v},{u,-1,1},{v,-1,1}],{1,0,0},0]
```

Run these lines in the same session. For a standalone command, put the plane expression directly inside the measurement command. The equation is **unit(normal) · position = distance**. Rescaling the normal by a positive factor leaves the plane unchanged. Negate both normal and offset to reverse orientation while keeping the same plane. The right-handed basis is returned with the result.

Commands use 32 segments per parameter. The inspector also offers 16 and 64. The sphere reference uses π (R² − d²) inside the sphere. The numerical section intersects flat mesh triangles. Near tangency a coarser mesh can miss a real intersection. A closed contour omits the duplicate final vertex in the command result. Exported polylines explicitly repeat it.

## Source and interpretation limits

- Geometry uses the local definition of a sphere or full ring torus before scene transforms. In Surface studies use the displayed sampled grid. In Mesh Reports, use Overview on a live indexed mesh of at most 50,000 triangles. Raw mesh inspection supports local Curve export. Portable recipe replay is available for parameterized sources.
- The spatial view shows a subset of edges on dense models. All triangles contribute to the measurements. Cylinders have open ends at z = ±1.25. Arbitrary charts retain their boundaries, even if two edge positions coincide.
- Area assumes simple, nonintersecting, nested or disjoint paths. The inspector is unsuitable for self-intersecting meshes. Open or ambiguous sections withhold the total area. Coplanar triangles and branched intersections also withhold length. Avoid inferring smooth tangency from an empty or isolated mesh contact.
- A sweep is limited to 129 samples and 3.2 million triangle visits. UI sweeps use at most 33 samples. Projects support at most 24 contours and must fit the existing compact project limits. Plane files are limited to 2 MB on replay. Replay requires the regenerated workspace to match the saved one, so a changed algorithm or differing floating-point output can prevent replay.
