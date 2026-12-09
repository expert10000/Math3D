# Surface worker and pipeline profile

Follow-up to `surface-correctness-20261209.md`, based on remote main `73ee2517`.

## Runtime change

The Surface curvature client copies viewer-owned arrays once, then transfers those dedicated backing stores to the production worker. The worker transfers its result arrays back. Viewer arrays remain attached; no display data is moved out from under the renderer. Boolean masks use byte arrays, all validity/singularity/degeneracy masks and parameter coordinates survive transport, and duplicate buffer references appear only once in a transfer list.

Every success, worker error, decoding error, startup/posting failure and cancellation removes handlers and the abort listener and terminates the worker. Request and source-revision checks reject unrelated messages; a captured callback from an aborted worker cannot publish. Mathematical methods, units, scalar values and result ownership remain unchanged.

## Reproducible diagnostic

```powershell
npm run typecheck:surface-analysis:pipeline
npm run profile:surface-analysis:pipeline -- --iterations=32 --enforce-budgets --output=output/surface-pipeline/profile.json
```

Defaults are 10,000 and 100,000 samples and 12 repeated cache generations. `--samples=10000,100000` selects counts, `--iterations=1..128` controls retention stress, and `--enforce-budgets` makes an observed total-latency budget violation fail the command. Invalid input is rejected before creating the diagnostic app. This command uses existing esbuild/Playwright/Electron dependencies; no production App build, package installation or external service is required. It bundles the actual current sources in memory, serves them on localhost, and uses a disposable hidden Electron profile. The output records commit/dirty state and bundle hashes, so development measurements cannot appear as a clean release receipt.

The controlled unit-cylinder fixture runs:

1. The production numerical differential engine, including boundary/seam samples, into aligned scalar/direction arrays.
2. The production Surface worker client and worker entry, with native transferable buffers and independent cylinder curvature truth checks.
3. Three.js point-field attribute construction and a completed WebGL draw (`finish`), with event-loop yields.
4. Repeated native worker requests through the production bounded scheduler, checking retention after every generation and clearing the cache afterward.

Each scenario records derivative time, preparation time, worker round trip, worker compute time, publication time, total time and the corresponding 500 ms / 4 s diagnostic budget. Worker round trip includes startup, compute and transport; it is not a pure transport measurement. Data ownership checks fail if source arrays are detached, results lose valid samples, or cylinder `K=0`, `H=0.5` truth fails.

The report includes source/result/renderer attribute backing-store counts, cache peak/current/cleared counts, worker creation/termination counts and Playwright's actual remaining native worker count. CDP heap snapshots before and after requested garbage collection add engine observations, including backing-storage size when supported. Unit stress covers 128 generations; the native diagnostic can run the same length.

## Evidence boundary

This is an actual derivative/worker/GPU-draw pipeline on a controlled fixture, not a complete App UI, pointer-latency, monitor-presentation, arbitrary-surface or installed-release qualification. Backing-store counts do not include JavaScript objects, process RSS, GPU or driver allocation overhead. Heap readings and timings depend on runtime and hardware. The existing fast `profile:surface-analysis:v1` command remains a field-packaging check; it is not relabeled as this pipeline profile.

Development validation on the dirty implementation measured 10k / 100k totals of 122.5 / 592.2 ms with 32 native retention generations, all numerical truth and budget checks passing. The cache peaked at 57,600,000 bytes (four 100k fields) under its 67,108,864-byte limit, cleared to zero, and left zero native workers. Browser backing storage after requested GC returned from 1,315,097 to 1,315,063 bytes; this is a fixture observation, not a general no-leak claim. Clean committed-source results and final integration validation are recorded below when available.
