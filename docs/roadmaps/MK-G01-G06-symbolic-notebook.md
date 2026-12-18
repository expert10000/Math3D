# Symbolic notebook · MK-G01–G06

Open **Kernel workspace → Kernel Lab → Notebook** in the desktop or web application.
The notebook uses Math3D Native offline. It has its own fixed exact policy so that reopening
a file cannot select a third-party runtime. Kernel Lab retains its provider selection.

## Follow one investigation

1. **G01.** Select part of a formula and press Square or Halve. Expand its preview for LaTeX
   and the portable expression tree. Locate error selects the parser span when available.
   Symbol buttons replace the selection. The same editor appears in Kernel Lab, Algorithm steps
   and the Runtime Manager under Formula in x. Matrix input keeps its row syntax.
2. **G02.** Start with `f = x^3 - a*x + b` and differentiate `f` in cell `d`.
   With a = 3 and b = 1 the result is `3*x^2-3`. Add a cell, select integrate and enter `d`.
   The primitive is `x^3-3*x` because its integration constant is zero.
3. **G03.** Enter `d` into the first cell to see the cycle. Restore the formula to resume.
   Each reference uses a parsed symbol span. A cell can refer to a later cell. Edits invalidate
   displayed results and cancel pending publication. Unchanged dependencies reuse their jobs.
   **Run all** or Ctrl+Enter requests fresh jobs. Native work checks cancellation between calls.
4. **G04.** Move a to 4. The derivative becomes `3*x^2-4`. Choose a plot cell.
   The Graph covers x from −3 to 3. Its Surface extrusion follows the positive z direction for
   a units. The Geometry sphere has radius a and centre (b, 0, 0). The scaled previews follow
   the sliders. The three standard documents and the Graph → Surface relation are in the export.
5. **G05.** Expand the derivative proof and enter `3*x^2-4`, then try `3*x^2+4`.
   The second answer differs at the constant coefficient. Examine the native rule applications
   and replay the recorded trace. A matching trace checks reproducibility. The separate exact
   coefficient check proves polynomial equality. Product reconstruction does not prove irreducibility.
6. **G06.** Save the local snapshot, restart and choose **Reopen notebook**. Use **Export Math3D project**
   for additional copies. **Open notebook project** replays a file using fresh local jobs and compares
   the saved evidence, selection, parameters and workspace. Use Projects to open the exported documents
   for ordinary editing. Changes in those workbenches do not propagate back into the notebook.
   A changed project fails strict notebook replay. Preserve the original export for reproduction.

## Bounds and verification

One local save slot per profile. Up to 16 cells, 2048 characters per expanded input and integer sliders
a = 1…10 and b = −10…10. The five operations accept polynomials over the rationals within the native
request budget (degree at most 12 and rational coefficient parts up to 12 digits). Named cells refer to
their checked outputs. No arbitrary scripts, external calls or implicit overwrites of an active project.
Project notes store the recipe, backend version, hashes and mathematical checks. The integrity checks
detect changes and provide no author authentication.

Focused tests live in `renderer/src/kernel/mathNotebook.test.ts`. The kernel workflow separately
checks browser interaction, source desktop and an unsigned installed Dev build. All three are required
for the combined acceptance record. Release signing, upgrade and E8 remain separate.
