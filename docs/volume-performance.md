# Volume statistics performance evidence

`npm run profile:volume:v1` measures the production `computeVolumeStatistics` function with actual canonical **128³ and 256³** scalar grids. It builds the current TypeScript sources in a temporary directory; no application build or dependency installation is required.

```text
npm run typecheck:volume:profile
npm run test:volume:profile-cli
npm run profile:volume:v1
npm run profile:volume:v1 -- --dimension 128 --samples 3 --output output/volume-performance/128.json
```

The default JSON report is `output/volume-performance/latest.json`. It records the source revision, tracked dirty state, source SHA-256 hashes, OS/CPU/RAM, Node/V8 versions, dimensions, input bytes, fixture construction time, first-call time, individual warm samples, median/p95, budgets, measured memory, correctness checks and final pass/fail.

## Gates and measurement scope

| Actual grid | Warm statistics p95 budget | Child process peak RSS budget |
| --- | ---: | ---: |
| 128³ | 2,000 ms | 256 MiB |
| 256³ | 12,000 ms | 512 MiB |

Each dimension runs in a separate fresh Node child, sequentially. Five warm samples follow one first-call sample. GC runs before each timed call and is excluded from its elapsed time. p95 is the nearest-rank percentile; with five samples it is the slowest sample. First-call timing is recorded separately and is not the warm latency gate. It does not represent disk or GPU cold-cache latency.

Memory is the OS process-lifetime high-water RSS reported by `process.resourceUsage().maxRSS` in KiB, converted to bytes. It includes runtime startup, fixture construction, statistics scratch storage and every pass. It is **not** an incremental operation allocation, sampled heap estimate, renderer working set, or GPU measurement. A missing/zero measurement fails. Each child has a 512 MiB V8 old-space limit, which is not a whole-process RSS limit, and a 180-second timeout.

The command returns nonzero for a child failure, timeout or failed time/memory gate and saves failed-case evidence when a child fails. JSON is written through a staged file before replacing the destination. A positive `--budget-ms` explicitly overrides the warm time budget for every selected case; the override is recorded. The CLI regression test uses this to prove that measured failures produce a failing exit status and a failed report.

These are local CPU regression budgets, not certification of every machine. Other applications are not controlled. The fast unit suite retains a clearly labeled 48³ proxy and synthetic gate tests; it does not claim measured 128³/256³ qualification. Browser responsiveness, worker cancellation, direct rendering and true out-of-core streaming need their own measurements.

## Implementation

Fixture bounds use a streaming finite-range scan, so real grids no longer exceed JavaScript's argument-count limit. Statistics use compact typed scratch storage for exact percentiles, centered online moments and pairwise finite correlations without per-voxel JavaScript pair objects. Constant fields need no percentile scratch buffer and keep valid histogram ranges. Input samples are preserved, including Float64 distinctions; unrepresentable variance is withheld instead of reported as zero.
