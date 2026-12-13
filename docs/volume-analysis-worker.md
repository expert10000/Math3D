# Full Volume analysis responsiveness

Threshold-region volume and boundary area use the sampled grid's full spatial
transform. Region volume sums the volumes of the selected voxel cells.
Boundary area sums their exposed grid faces, including faces at the edge of
the sampled grid. Analysis withholds results when cell measures are singular
or the physical volume or area cannot be represented.

The Analysis inspector's **Layer presets** apply settings to the current
Volume. **Linked contours** opens linked slices with contours and automatic
contrast. **Iso-aligned regions** opens Quad and copies the current iso level
to the region threshold. Use the existing analysis buttons to compute results.

Run analysis computes derivatives, threshold regions, exact statistics, critical candidates and iso crossings in a dedicated module worker. The inspector shows progress and a Cancel analysis button. Cancellation, source/settings changes, a timeout, and worker errors terminate the worker; its synchronous numerical kernels cannot keep running after cancellation. A cancelled or stale computation publishes no partial results or history records. Worker startup failure is reported without a synchronous UI fallback.

The renderer yields before preparation and between 4 MiB copy chunks. The worker receives a transferable copy of the scalar field, preserving the live Float32/Float64 source buffer. Completed dense fields transfer back once and are installed in managed storage only after validating the packet and checking the current source/settings token. The worker terminates on success too. Arrays superseded in result entries are released; retained historical entries continue to own their fields.

## Memory admission and limits

Full analysis allocates substantially more memory than statistics alone. Before making a source copy, admission estimates both input buffers, 46 bytes/voxel for derivative arrays, 5 for masks/labels, 4 for the region queue, exact percentile scratch at source precision, and 64 MiB for bounded metadata and runtime overhead. The per-operation allocation budget is 512 MiB. This is a conservative estimate, not a measured process RSS limit, and excludes other renderer data, retained historical fields and GPU memory.

A 128³ scalar grid fits this budget. For a 256³ grid, the full job suggests
**Statistics + Iso Counts** or reduced sampling. Region components and critical
candidates each have a 25,000-entry limit in the full worker. Exceeding either
withholds the entire result and explains the limit.

## Statistics + Iso Counts

In the Analysis inspector, **Statistics + Iso Counts** runs the statistics and
iso counting kernels from Full Analysis on the active scalar grid and current
iso level. The result includes finite and missing sample counts, exact
percentiles, and the counts below, equal to, and above the level and across
grid edges. The result and its JSON export record the source grid, component
when available, and iso level. For a file-backed source the scope is the loaded
region. The iso level is set in the Isosurface controls.

The summary uses the same cancellable worker and source checks. Source or iso
edits invalidate the summary and export, while region threshold edits affect
Full Analysis. Summary results have their own display, export format, and
performance entry. Full Analysis reports and history continue to represent the
five-result workflow.

The summary admission estimate includes the live source, one transferable copy,
and one exact percentile scratch array at the input precision, plus 64 MiB of
overhead. A 256³ Float32 or Float64 grid is estimated at 256 or 448 MiB,
respectively. Results return zero dense array bytes. These figures describe
analysis allocations and exclude rendering and other workspace data.

In a Windows Electron 39.8.10 JITless run on a Core i9-12900K, two runs of each
mode were interleaved on the same 128³ Float32 sphere. From request start to
renderer result scheduling, Full Analysis took 10.65 and 12.24 s. Statistics +
Iso Counts took 5.72 and 5.69 s, a 2.01× speedup by mean time. The exports'
statistics and iso counts matched exactly. Host load was uncontrolled.

The desktop import fixture also accounted for all 16,777,216 samples of a
256³ Float32 RAW grid. Its two constant halves produced 65,536 crossing edges.
The summary returned zero dense array bytes and added no Full Analysis history.
Cancellation and an iso edit both stopped the active worker before publication.

## Validation

`analysisWorker.test.ts` compares worker results with the synchronous numerical implementation, preserves Float64 input, checks transfer ownership, cancellation during preparation and execution, supersession, stale admission, timeouts, worker failures, metadata limits, allocation rejection and managed-array cleanup.

`tests/e2e/volume-analysis-worker.spec.ts` uses an actual 128³ grid. It samples renderer timer responsiveness while derivatives run, requires the Cancel action within two seconds, observes real worker termination, edits settings during a second request, completes a fresh 128³ analysis, and then publishes a smaller grid. Per-run timing observations are attached to the Playwright results; the renderer timer guard allows up to one second of external scheduling delay. Existing report tests cover exports and snapshots after asynchronous publication.

```text
npm run typecheck:volume:profile
npm --prefix renderer test -- src/volume/analysisWorker.test.ts
npx playwright test tests/e2e/volume-analysis-worker.spec.ts tests/e2e/volume-reports.spec.ts tests/e2e/volume-report-workspace.spec.ts --reporter=list
```

Field sampling, import, segmentation, and rendering have separate execution paths. Their responsiveness and true out-of-core streaming are further work; this change moves full Run analysis off the UI thread.

## Numerical-kernel profiling

The derivative kernel reuses nine axis stencils and four small work arrays instead of creating coordinate, stencil and transform arrays for every voxel. Indexed reads preserve the previous arithmetic and summation order, second-order boundary stencils, missing-value masks, signed spacing, direction transforms and analytic callback semantics. No output fields are omitted or approximated; allocation admission is unchanged.

`npm run profile:volume:analysis` profiles production `runVolumeAnalysis` on an actual 128³ sampled sphere, including derivatives, region measurements, exact statistics, critical candidates and iso crossings. It records individual phases, all eight field hashes, summary values and lifetime process RSS. The first call is cold; later calls share the same child process with GC before each timing. Input generation, hashing and publication are outside the measured interval. This synchronous Node measurement isolates numerical work; desktop tests separately exercise worker copies, cancellation and publication.

```text
npm run profile:volume:analysis -- --reference f62f1fede --samples 3 --output output/volume-performance/full-analysis-before.json
npm run profile:volume:analysis -- --samples 3 --compare output/volume-performance/full-analysis-before.json --output output/volume-performance/full-analysis-after.json
```

`--reference` loads only `analysis.ts` from the specified commit into the otherwise current module graph without modifying the checkout. The report hashes the analysis source with line endings normalized to LF. `--compare` requires matching input and output field hashes, statistics, region measurements, critical points and iso results, and reports cold and median warm speed ratios. Run comparisons sequentially under similar system load; sparse streaming fixture timings are not substitutes for this full-analysis profile. `derivativeKernel.test.ts` additionally checks byte compatibility with the earlier implementation on deterministic noisy, missing, thin and transformed grids, alongside independent polynomial expectations in `analysis.test.ts`.

The iso pass visits the positive x, y and z neighbors by flat-array stride,
counting each grid edge once. A crossing requires two finite endpoints on
strictly opposite sides of the level. Direct comparisons preserve crossings
for tiny Float64 inputs even when the product of their offsets underflows.
The coordinate-based tests in `isoStatistics.test.ts` cover thin grids,
missing values, exact-level plateaus, and extreme Float64 values.

On Windows with Node 24.19.0 in JITless mode on a Core i9-12900K, four
interleaved runs per revision measured the iso kernel alone on the same
128³ Float32 sphere. Compared with `461eefd2`, median thread CPU time fell
from 3,016 ms to 195 ms (15.5×), and all runs returned 33,264 crossing edges
with identical sample classifications. Other workloads were active during
the benchmark. These timings cover the iso pass only.

Computing the full set of fields on 256³ grids still requires a bounded-brick
workflow. The summary path admits that grid size while Full Analysis uses
the dense field budget.

The renderer's latest successful analysis is available in DevTools via
`performance.getEntriesByName("volume-analysis:ready-to-render", "measure").at(-1)`.
The entry detail measures preparation and worker creation, the worker round trip,
execution inside the worker by phase, and renderer installation and state scheduling.
Dispatch and return time is the round trip minus worker execution and includes worker
startup, transfer and event queue time. Input and output array byte counts describe
the dense buffers. Timings are kept out of saved reports and history.

The 128³ Electron test also observes when the completion status appears in the DOM.
Its attached `128-cubed-full-analysis.json` records this render and commit interval
separately from preparing, computing and transferring results. This measures a
visible status update in the DOM before paint. Use several runs under comparable
load when evaluating a speed change.

On one Windows Electron run, the 128³ result appeared in the DOM after 31.94 s
from the start of analysis. The worker spent 31.53 s executing, including 18.43 s
on derivatives, 10.15 s on threshold regions, and 2.07 s on iso crossings.
Preparation took 318 ms, worker dispatch and return took 60 ms, and the renderer
spent 33 ms committing the queued update. These local observations were made
under concurrent load.

Windows Electron defaults to V8's JITless mode to avoid a renderer memory spike.
The numerical profiler accepts `--jitless` to test this variable in isolated Node
children. On the same Node fixture, one cold and one subsequent call with the JIT
took 1.15 s and 1.00 s. With `--jitless`, they took 45.13 s and 35.13 s. The input,
all eight fields and the scientific summaries matched. This comparison suggests
where to look for further desktop improvements. The observations do not qualify
changes to Electron's memory or runtime policy.

### Centered derivative path

The sampled derivative kernel reuses the six axial neighbors at interior voxels
and evaluates each four-sample mixed stencil directly. Boundary voxels retain the
one-sided stencils. An identity direction needs no world-coordinate matrix
multiplication. Rotated and sheared grids still use their full transform.

On Windows with Electron 39.8.10 in JITless mode on a Core i9-12900K, two fresh
workers per version ran the same 128³ Float32 sphere in one session, ordered
baseline, optimized, optimized, baseline. Derivative-only times were 16.23 and
17.06 s at `a0519cea` and 4.87 and 4.88 s with the centered path. This is roughly
3.4× faster in the paired measurement. All six derivative field hashes matched.
Input transfer and hashing were outside the timed interval.

Two full desktop workflow runs per version also checked cancellation, stale
result refusal and publication. Local load varied across these runs. The
derivative phase took 10.44–11.19 s before and 3.45–11.94 s after, while the
threshold-region phase took 6.25–7.28 s before and 14.01–18.49 s after. The
full workflow timings are therefore a record of the tested conditions rather
than an end-to-end speed estimate.

The JITless Node comparison below checks the full numerical pipeline. Each
version is run in a separate process with the same fixture. All eight dense
field hashes and statistics, region, critical-point and iso summaries matched.

```text
npm run profile:volume:analysis -- --jitless --samples 2 --reference a0519cea --output output/volume-performance/jitless-derivatives-before.json
npm run profile:volume:analysis -- --jitless --samples 2 --compare output/volume-performance/jitless-derivatives-before.json --output output/volume-performance/jitless-derivatives-after.json
```

### Threshold-region measurement

The flood fill shares face occupancy work between contact-area measurement and
six-neighbor traversal. It computes physical coordinates with scalar arithmetic
and bounds the queue by the selected voxel count. Seed and neighbor order
preserve component labels and the floating-point accumulation order. The
analysis memory check still allows for a fully selected grid.

Two fresh workers per version and fixture ran in interleaved order in one
Windows Electron 39.8.10 JITless session on a Core i9-12900K. Each measurement
timed only the threshold-region pass on a 128³ Float32 volume with a sheared
direction, signed spacing, and missing samples. Transfer and hashing were
outside the interval. Other host load was uncontrolled.

| Fixture | Selected voxels | Before (`5a598dfe`) | After |
| --- | ---: | ---: | ---: |
| Three small regions, including one clipped by a volume face | 27,074 (1.3%) | 185, 442 ms | 87, 180 ms |
| Dense connected field surrounding a spherical cavity | 1,758,998 (83.9%) | 9.76, 16.17 s | 2.38, 2.47 s |

All runs matched the reference mask and label hashes and every region summary
field, including per-component bounds, centroid, contact area and volume. The
sparse test queue fell from 8 MiB to about 106 KiB. Independent fixtures match
the reference for 6-, 18-, and 26-neighbor connectivity. In the production
desktop worker test, cancellation and a settings change both withheld results.
The next request published all five result kinds, and its threshold-region
phase took 1.27 s in that run.
