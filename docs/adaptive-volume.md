# Adaptive sections and volume

Open **Graph → Study → Sections → Arbitrary plane sections** or use **Kernel Lab → Notebook → Sections and continuation**. Start with a ring torus of radii 3 and 1. Choose **Vertical cut**, then expand **Volume from parallel sections**.

## A reproducible experiment

1. Keep the mesh grid at 32, choose 16 slabs and enable **Adaptive refinement**. Set the evaluation budget to 48 and the threshold to 12% of the sampled peak. Select **Estimate volume**.
2. Run `M3DAdaptiveVolume[Torus[3,1],{1,0,0},{16,48,0.12}]` in a native session. Both runs use 48 evaluations for 32 final slabs. The smooth comparison is 6π². Inspect the seed and refined estimates separately.
3. Select **Next transition**. Compare the seed contribution with the combined contributions of all its surviving descendants. Open **Remaining intervals** and enable **Transitions only**. Use both endpoint buttons to see how path counts change. These offsets are measured sample positions. The event between them remains unresolved.
4. Hollow circles mark the original samples. Amber bands mark possible changes or missing cuts on midpoint plots. Select **Plot seed in Graph** and **Plot profile in Graph** for two independent point tables. The cumulative plot uses upper slab boundaries. CSV includes the actual width, lower bound, seed and depth for each refined row.
5. Save the volume profile. Reopen it in a second loaded browser with networking disabled. Check the original grid, controls, selected slab and quantity. Altering a split in the file must leave the active run untouched on import. Uniform profiles still use the original file version.

## How to interpret a result

The initial count sets equal widths across the full solid. Each split discards one midpoint from the working sum, samples two new midpoints and preserves the initial grid for comparison. Thus each split costs two evaluations and increases the final count by one. The native command accepts 8, 16, 32 or 64 seeds, up to 128 evaluations and a threshold from 0.01 to 1. The inspector uses presets within those bounds. A worker can be cancelled.

The area trigger compares adjacent absolute area differences with a fraction of the current sampled peak. Changes in status, path count and hole count also trigger refinement. Candidates are weighted by width, with higher priority at equal width for topology changes and missing areas. Equal scores choose the first interval in signed offset order. A maximum depth of six limits concentration at a single change. The stop reason distinguishes threshold, depth and budget. An odd spare evaluation cannot pay for a complete split.

Each final area is multiplied by its own width. Missing final areas withhold the integral. Local refinement cannot correct a coarse triangle mesh, guarantee an error bound, or detect changes invisible to all samples. Compare results across mesh resolutions and preserve the original measurements. This workflow covers centered spheres and full ring tori. General closed-mesh volume remains future work.

## Acceptance

Run `node tools/math/curveAcceptance.mjs` and the production browser cases in `tests/kernel-web/adaptive-slab.spec.ts`. Preserve the command inventory, uniform midpoint tests and earlier transfer tests. Record the tree and runtime alongside measurements. Offline browser replay requires a client that has already loaded.

### Which volume is the reference?

The built-in sphere and ring fixtures have consistently oriented triangles. The regression test sums signed tetrahedron volumes over those triangles as an independent mesh reference. It also compares the estimates with the smooth formulas. The mesh reference assumes a closed, consistently wound primitive. It does not validate imported meshes.

The local experiment used Sphere[3] and Torus[3,1], axial, transverse and (1,1,1) normals, grids 16, 32 and 64, 16 seed slabs and a 12% threshold. For each of the 18 inputs the test compared budgets 48 and 128 with the seed estimate.

| Comparison | Observation over 36 runs |
|---|---|
| Mean absolute relative error against the triangulation | 0.360% before refinement and 0.111% after |
| Closer to the mesh volume | 33 runs |
| Closer to the smooth volume | 5 runs |

Coarse midpoint sampling can partly cancel the error of a polygonal approximation. When the smooth solid is the target, increase the mesh resolution as well. These observations apply only to the fixture matrix.
