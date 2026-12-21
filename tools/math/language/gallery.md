# Gallery and command workflows

MK-L49–56 / MK-N91–94 / MK-I74–77

Open **Kernel Lab → Commands → Command gallery**. Choosing an example displays its command and explains which information it preserves. **Edit gallery snapshot** replaces the editor draft without running it. **Open gallery surface** creates a fresh editable Atlas document through the Surface owner.

## What travels with a command

| Source | Portable representation | Limits |
| --- | --- | --- |
| Atlas v1 torus, sphere, saddle, plane, cylinder, cone and catenoid | Ordered parametric coordinates and bounds | Open charts. The cone's outward normals require an orientation reversal. Periodic identifications stay in the document. |
| Generic native surface | Retained command when reevaluation reconstructs the source hash | No preset recognition from samples. |
| Primitive sphere and cuboid | Centers and dimensions | No scene IDs or materials. |
| Graph pole and planar curve | Analytic expressions and interval | View settings stay in Graph. The pole at zero remains undefined. |
| Graph samples | Ordered points | No inferred formula. |
| Density matrix, topology and exact roots | Native typed queries for the supplied fixtures | No device measurements, metric on the complex or implicit session definitions. |
| Imported mesh or edited formula without a qualified projection | Reason the command cannot be given | No analytic reconstruction. |

## Inspect and edit a torus

1. Open the gallery torus with major radius 3 and tube radius 1. In Surface analysis use **Show surface command** and copy the current chart.
2. Open **Surface Atlas**, change R to 4 and apply it to the current surface. The source ID stays the same and a new revision replaces the previous one. The copied command stays unchanged.
3. Compare the committed chart with the generated command. Four regular interior landmarks compare position, area element, Gaussian curvature and orientation-aligned mean curvature. Each difference is scaled by the maximum of 1 and both absolute values. The tolerance is 1e-10. This finite check cannot establish identity everywhere.
4. Paste the original snapshot, preview the radius change and apply. The selected ID and generation, all occurrences of both radii, coordinates and ordered parameter bounds must agree. Only the exported ring template accepts a bound edit. Other expressions can be run separately as generic charts.
5. Undo to R = 4, export history and reload. Open a surface and review the exported file. Explicitly open the verified history, then redo to recover R = 3. A saved reference will fail against another document or a later revision.

For r = 1 and R = 4, outer and inner Gaussian curvatures are 1/5 and −1/3. Area is 16π² and enclosed volume is 8π². These analytic expectations are separate from the sampled comparison. A changed revision invalidates existing mesh correspondence.

## Persistence and evidence

The snapshot carries the final chart and loss information. The reference checks an existing revision. The history contains the Surface adapter checkpoint, inverse and forward transactions and undo cursor. Files use `math3d.surface-workflow/1` and are bounded to one million bytes in the file picker. Checksums detect inconsistent content and do not authenticate a file's author. Reviewing a file does not run remote providers or commit a change.

Study history distinguishes projection, comparison, numeric study status and artifact checksums. The operation fingerprint omits document identity and origin but retains precision, axes, units, orientation sign and normalized command. Replaying a Surface history restores the analytic edits. Mesh promotion belongs to the project, and other workspaces keep their own histories. A Surface export cannot undo a separate project promotion.

## Acceptance

- Run `npm run build:math`, `node --test tools/math/languageCli.test.mjs`, `node tools/math/language/inventory.mjs --check`, `node tools/math/language/profile.mjs --browser --check` and `node tools/math/language/runtime.mjs`.
- From the renderer, run `node node_modules/vitest/vitest.mjs run --maxWorkers=1 src/math/galleryCommands src/kernel/commandProject src/kernel/parameterTools src/kernel/projectTools src/geometry/scripting src/math/native src/math/language src/components/NativeSurfaceAtlasPanel src/components/NativeGeometryStudyPanel src/projects/nativeGeometryStudyMesh`.
- After building the web app, run `npx playwright test --config playwright.kernel.config.ts --grep "MK-L56|MK-I77|Grouped command|Geometry inspector|Surface commands|Keyboard apply"`.
- The box fixture starts in Scene Script, derives width 9 at x = 2 and changes the effective width to 24 by binding scale. It checks undo, redo, stable ID, both source buffers and cold project restore.
- Local web results cover Chromium only. Installed Windows, Android, external engines, integrated main and distribution qualification require independent evidence. This batch does not grant release approval.

## Compare two samples and recover the comparison

MK-I78–81 builds on the MK-N95–98 study functions. Open **Scientific studies → Ring torus**, then run `M3DTorusSweep[1,4,1,7]`.

1. Choose sample 5 as the reference and sample 7 as the selected radius. The first sample remains visible in the table but is excluded because R = r. The volume change is 2π². Inner Gaussian curvature changes by +1/6.
2. Expand **Profile convergence**. Each polygon is inscribed in the generating circle. Revolving its perimeter and interior gives two estimates via the centroid theorem. The displayed errors are relative to the analytic area and volume. This comparison measures meridian refinement only.
3. **Save comparison** captures the sweep and selection in a versioned JSON file. Use **Replay torus comparison** under Scientific studies to recompute the data for review, even after running a different command. The reader accepts the original canonical export up to 128 KiB. It checks consistency without authenticating authorship. Imported files never run commands.
4. **Edit selected surface command** places a fresh open chart in the editor. Run it explicitly to inspect the surface. The Atlas has stricter radius limits than the numeric sweep. A rejected chart leaves the numeric comparison available.

Run the kernel browser tests matching `MK-I78|Scientific studies` to check the original table, selection, file round trip, draft replacement and rejection of an invalid comparison.

## Measure a closed triangle mesh

MK-N99–102 and MK-I82–85 extend the ring comparison with a periodic triangular grid.

1. Choose **Scientific studies → Ring mesh** or run `M3DTorusMeshStudy[3,1,16]`. From a sweep comparison, choose **Segments per axis** and **Edit mesh study command** to prepare the same operation for the selected radii. Run it explicitly.
2. **Mesh refinement** selects a measured level up to the requested maximum. Every axis wraps, so n = 16 gives 256 vertices, 768 edges and 512 triangles. Use **Mesh tilt** to inspect the transparent wireframe. Both front and back edges are drawn.
3. Compare triangle area and oriented volume with the smooth values 12π² and 6π² for this example. The profile comparison above approximates only the generating circle. Here both directions are discretized. The measured volume divided by smooth volume should agree with (sin(2π/n)/(2π/n))² up to coordinate rounding.
4. The curvature values are angle defects divided by barycentric areas. The integrated value is withheld for incomplete coverage. A small Gauss–Bonnet residual checks the global sum and does not guarantee local accuracy.
5. **Download selected OBJ** writes the displayed level, with outward triangles and one-based indices. **Download mesh study** records all computed levels, the source command, references and selected resolution. It does not import a document or modify the project.

The grid uses Float32 coordinates with numeric accumulation in binary64. The Atlas radius limits, maximum ratio R/r = 100 and n ∈ {8,16,32,64} bound this preview. Run the kernel Playwright test matching `MK-I82` for the sweep-to-command path, coarse export and invalid input handling.
