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
