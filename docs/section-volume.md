# Volume from parallel sections

Open **Graph → Study → Sections** or **Kernel Lab → Notebook → Sections and continuation**. Expand **Arbitrary plane sections**, choose a sphere or ring torus, and expand **Volume from parallel sections**. Choose the grid and the number of slabs separately. **Estimate volume** runs in a local worker. Cancel stops the worker. A new plane direction, grid or source invalidates the run.

## Reproduce the experiment

1. Choose Torus[3,1], Equator, grid 32 and 16 slabs. The signed offsets span the midpoint samples from −0.9375 to +0.9375. The smooth reference is 6π². Both the fine and coarse estimates use the same triangulation.
2. Select the area or perimeter profile. Click the chart or move the **Selected slab** slider with Home, End and the arrow keys. The highlighted plane follows its midpoint. **Largest sampled area** picks one maximum among the measured rows. It cannot certify the continuous maximum.
3. Switch to cumulative volume. Each x value is now the upper boundary of a slab. The selected plane still shows its midpoint. **Plot profile in Graph** snapshots the series in a separate point table. **Export profile CSV** preserves all quantities. Empty cells stand for missing measurements.
4. Save the volume profile. In a second loaded browser expand the same controls and disconnect. **Reopen volume profile** recomputes the original grid, direction, rows and totals before restoring the selected metric and slab. It leaves the Graph and existing projects alone. Editing a stored area or total prevents replay. Different floating-point implementations or a changed serialization can also prevent replay.
5. For a sphere of radius 3 compare an oblique cut with the equator. Refine the slab count at a fixed grid, then the grid at a fixed slab count. Compare the resulting values with 36π.

## Native calls

```text
M3DSectionProfile[Torus[3,1],{0,0,1},16]
M3DSectionVolume[Sphere[3],{1,1,1},32]
```

The commands use grid 32. The profile accepts 8, 16, 32 or 64 slabs. Volume accepts 16, 32 or 64 and repeats the midpoint rule at half that count. For a unit normal n the torus half-span is R hypot(nx, ny) + r. The sphere half-span is its radius. Multiply each mesh section area by the uniform slab width and sum. Area uses nested polygon parity. Perimeter includes both boundaries of an annulus.

Missing areas invalidate the total and later cumulative entries. A run with no positive contribution withholds the volume. A refinement difference measures sensitivity to sampling. Thin features may be missed even when two estimates agree. Use the analytic comparison to assess combined mesh and sampling error. Raw meshes and open charts have no volume mode. The profile file is limited to 100,000 bytes and stores a versioned measurement recipe separately from the native Surface and Curve project.

## Reproduce the convergence check

Run `node tools/math/curveAcceptance.mjs`. The volume regression uses Sphere[3] and Torus[3,1] with normals (0,0,1), (1,0,0) and (1,1,1). Each grid is tested at 16, 32 and 64 slabs. The following maxima are observations from 18 cases per grid. The thresholds apply to these fixtures only.

| Segments per axis | Largest observed relative error | Regression threshold |
|---|---|---|
| 16 | 5.066% | 5.5% |
| 32 | 1.266% | 1.4% |
| 64 | 0.356% | 0.4% |

In each sequence the next run's coarse estimate must reproduce the preceding full estimate. The two sources of numerical error can partly cancel, so a finer slab spacing need not reduce the error against the smooth reference.
