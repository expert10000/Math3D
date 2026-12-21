# From a ring section to a measured mesh

## Native and notebook calculations

Enter `M3DMeshSection[3,1,0.6]` in the native command language. It constructs periodic triangle meshes at 8, 16, 32 and 64 segments per axis. Each row gives measured loop lengths, maximum radial deviations along the segments, and the area between the polygons. The smooth reference has radii 2.2 and 3.8. Its area is 9.6π. The displayed order is log₂ of successive absolute area error ratios. A zero error or an unresolved match leaves that order undefined.

In Kernel Lab → Notebook → Sections and continuation, expand **Triangle mesh sections** and choose **Measure contours**. Inspect the overlay at 8² and 64². The dashed circles are analytic references. Change h to 1.2. The export preserves the previous run until the next measurement. Remeasure for an empty section. At h = 1 the two branches meet in one circle with zero annular area.

## A transferable project

1. In Graph open Study → Sections. Add the default cut at h = 0.6. Set h = 0 and add the second cut. Keep the source and both circles current.
2. Expand **Ring study with Surface and Mesh**. Select **Prepare mesh package**. Check the two area rows. The new snapshot contains the Graph, three Curves including the meridian, one Surface and one Mesh. It also carries the curvature result, section history and a Project Note with measurements. The temporary meridian is hidden in the snapshot. The original Graph stays unchanged.
3. **Export mesh package** downloads the native Project with its resource buffers. **Save package in Projects** saves a separate copy locally. An existing project with the same ID is protected.
4. On another browser choose **Review mesh package** in the same panel. Review the areas and save explicitly. Reload and open **Section mesh** from Projects Gallery. Return to Graph → Sections. Choose **Recheck stored mesh**. The archive is read from local storage and IndexedDB. A missing mesh cannot be replaced silently with a newly generated one.

## Interpretation and limits

- The command uses Z up. The saved Graph revolution uses Y up and maps (x, y, z) to (x, z, −y). The in-plane coordinates are (x, −z). Area is unsigned and independent of triangle winding. The sampled Surface has its own tessellation. Compare each approximation against the analytic area.
- Axis tangencies on a finite mesh can be ambiguous. Open paths, branching, isolated contacts or coplanar triangles can prevent a match. Inspect the reported status before using any area. A branch label uses the radial order of a single ring torus.
- Use one linked ring with self-contained Graph objects. Resolve stale or edited targets first. The separate **Portable study and report** workflow still handles height fields and optional loop reports. Neither workflow starts an external comparison on import.
- Local Chromium tests can simulate a disconnected browser after the application has loaded. Installed desktop cold starts, physical mobile behavior, and live provider runs need their own evidence.
