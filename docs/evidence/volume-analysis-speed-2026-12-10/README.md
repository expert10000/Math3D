# Full Volume numerical analysis: 10 December 2026

Implementation `79b5f29fa` was pushed and verified on remote main through integration `90d5d0994626ceda99d8f039ec1a5353a0bd26b9`. The [runbook](../../volume-analysis-worker.md#numerical-kernel-profiling) contains reproducible commands. Evidence source SHA-256 hashes, normalized to LF, were checked against the committed files.

## Numerical comparison

The profile runs the production synchronous `runVolumeAnalysis` on an actual 128 x 128 x 128 Float32 sphere (2,097,152 samples). It includes all derivatives, threshold regions, exact statistics, critical candidates, iso crossings and storage binding. Input creation, output hashing, renderer publication and worker transfer are outside these numerical timings.

| Observation | Before (`f62f1fede`) | After (`79b5f29fa`) |
| --- | ---: | ---: |
| First full-analysis call | 6,721.7 ms | 927.4 ms |
| Next two full-analysis calls | 7,487.8 / 8,294.6 ms | 947.3 / 883.4 ms |
| Derivative phase, first call | 6,030.6 ms | 484.4 ms |
| Lifetime process peak RSS | 200,437,760 bytes | 188,674,048 bytes |

Raw [before](full-analysis-before.json) and [after](full-analysis-after.json) reports contain all phases and exact outputs. All eight dense field hashes, statistics, region measurements, critical points and iso results match across all six calls. The input hash also matches and the source array was unchanged. The observed cold ratio is 7.25 and the median warm ratio is 8.62. These are three-call local observations, with two warm samples, **not** portable speed guarantees or percentile qualification. Other applications and concurrent checks were not controlled; the load changed during the session. RSS includes runtime, source, fields and scratch, and is not an incremental allocation or GPU measurement.

The correction removes temporary coordinate, stencil, transform and spread arrays from each sampled voxel. It reuses nine axis stencils and four small work arrays with constant scratch storage. Arithmetic order, one-sided boundaries, Float64 source reads, nonfinite masking and world-coordinate transforms are preserved. No fields are dropped, approximated or downsampled.

## Desktop and regression checks

[desktop-observed.json](desktop-observed.json) records the production Electron workflow on a real 128³ grid: complete analysis took 21,530 ms including preparation, worker transfer, publication and test observation. Eight renderer timers requested at 20 ms had a maximum observed interval of 72.4 ms. Explicit cancellation and a settings edit each withheld publication; the next request completed all five result kinds and a subsequent 16³ request also completed. Worker creation and closure observations cover the full lifecycle. Asset URLs are reduced to filenames.

The earlier 72.7-second desktop observation used a different revision and uncontrolled load; it is not a matched before/after benchmark for this run.

Validation passed 205 unit tests across 43 files (Volume plus native restoration and slice-cache tests), repository no-emit type checking, scoped Volume type checking, the main build and production renderer build. All four desktop scenarios passed: cancellation/responsiveness, linked reports and snapshots, legend/image-export controls, and computation-report exports. Eight deterministic noisy/transformed/thin/missing-field cases additionally match pre-optimization derivative byte receipts; independent polynomial and analytic expectations also pass.

Concurrent main changes did not alter Volume sources. After integration, the scoped type check and 35 focused analysis/worker/kernel tests passed again before the normal push. Full repository type checking, production builds and desktop tests above were performed before that unrelated integration.

## Remaining work

Profile numerical phases inside the production browser worker to distinguish kernel time from preparation, transfer and publication overhead. Region and iso passes remain possible numerical follow-ups. The 512 MiB admission model is unchanged: full 256³ analysis is still refused and needs selected-output or brick processing. Faster 128³ derivatives do not resolve that allocation limit.
