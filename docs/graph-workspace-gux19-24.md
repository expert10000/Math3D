# Graph scientific experiments

In Graph, choose **Actions → Panel → Study · Experiments**. In Kernel Lab, use **Notebook → Scientific experiments**. The command editor and experiment forms use the same native registry.

## Reproduction recipes

| Command | Inspect | Acceptance |
| --- | --- | --- |
| `M3DRingProfile[3,1,32]` | Curvature, first and second fundamental forms along a meridian | K at 0 is 1/4 and K at π is −1/2. Increasing the segment count decreases the measured maximum error on this example. |
| `M3DRotationStudy[2,-1,64]` | Signed circulation, cursor position and chord quadrature | Divergence is zero, curl is (0,0,2) and clockwise circulation approaches −8π. The positive direction gives the opposite sign. |
| `M3DCubicStudy[-1,0,1,0]` | Real branches and the supplied integer witness | Discriminant 64, residual zero. Setting both coefficients to zero gives a singular curve. |

### Surface and mesh

Run the ring study, add its profile and rerun on the new Graph revision. Choose a linked target or save the linked revolution project. Rotation about Y uses a negative sweep to align the native mesh with Graph coordinates. The measured mesh is a periodic n by n grid. Project generation uses its own tessellation. The returned comparison plots analytical and measured Gaussian curvature against the same parameter. Undo removes both series together.

Edit the profile in Graph, update the command and rerun before saving another generation. A mismatch disables linked promotion and preserves independent edits. New generated surfaces and meshes retain prior generations in the linked project.

### Fields and algebra

The XY view starts at (r,0) for radii up to 2 and can retain edits in its own local recipe. The preview uses unitless coordinates. The integral uses metres and seconds. Reversal changes traversal only. The separate scalar mesh example uses the magnitude of (x,y,z) at 1 m/s and checks completeness, clipping and topology.

The real cubic view omits negative radicands. The slider probes sampled values. The native integer witness is checked by substitution. The Algebra action stages the right-hand polynomial. The optional Docker Sage action examines singular points of the implicit equation and requires an available service.

### Notebook and evidence

Save experiment records locally, reload, open Saved experiments and rerun a cell. Up to 24 summaries and commands are kept per browser origin. A rerun uses the current source. Failed runs leave existing cells intact. Open **Project · Report** in Graph and export the current experiment as HTML for a standalone figure, method, units, samples and source identity. This export is separate from the Project archive.

## Qualification gates

| Scope | Evidence |
| --- | --- |
| Native and replay | Run the renderer Vitest suites matching journeyStudies, experiment, graphRevolutionStudy and scientificIsosurfaceMesh. |
| Browser | Run tests/kernel-web/scientific-experiments.spec.ts against the production web build. Include portrait and landscape, reload and keyboard dismissal. |
| Dependencies | Confirm the current PR heads and all required CI before merging. Rerun on the final main revision. |
| Live providers | Keep service availability, imported evidence and local numerical checks distinct. |
| Hardware | Measure installed Windows, physical Android, touch and screen reader behavior separately. Browser viewport emulation cannot qualify these gates. |
