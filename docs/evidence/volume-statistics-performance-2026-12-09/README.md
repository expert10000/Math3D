# Observed Volume statistics performance, 2026-12-09

These local CPU measurements exercise production statistics on actual canonical grids. The [runbook](../../volume-performance.md) defines the command, gates and measurement limits.

| Implementation | Actual grid | Warm samples | Warm p95 | Process peak RSS | Result |
| --- | --- | ---: | ---: | ---: | --- |
| Earlier statistics | 128³ | 3 | 774.9 ms | 466.9 MiB | Fail: 256 MiB memory gate |
| Compact statistics | 128³ | 5 | 242.5 ms | 67.6 MiB | Pass |
| Compact statistics | 256³ | 5 | 2,090.6 ms | 180.5 MiB | Pass |

- [Baseline evidence](baseline-128.json): statistics from `73ee25178c6f08da328e1466da69d485d39b64c8`, with uncommitted profiling tools and the fixture finite-range repair. The repair was necessary to construct the real grid without an argument-count exception; the statistics implementation was still unchanged. The dirty marker is intentional. No 256³ baseline was measured.
- [Measured current evidence](measured-128-256.json): clean tracked sources at `d13c9e44b548b981743ac28fdb90f6021c47e5de`, containing implementation commit `db5839dd`. Both sizes pass time, measured-memory and correctness gates. Reports record raw source-file byte hashes, which can vary with checkout line endings.

The host was Windows x64, an Intel i9-12900K with 24 logical CPUs and about 128 GiB RAM, using Node v24.19.0 / V8 13.6.233.17-node.51. Each grid ran in a fresh child with a 512 MiB V8 old-space limit, one first-call measurement, then the recorded warm samples. GC preceded each timed call and was excluded from timing. RSS is the OS process-lifetime high-water mark, including startup, fixture construction and all passes; it is not incremental statistics allocation.

These are observations on the same machine, with different sample counts and uncontrolled external load. They demonstrate the local allocation reduction and passing gates, rather than a controlled cross-machine speedup claim. They do not measure browser responsiveness, workers, rendering or GPU memory. Numerical regressions are covered separately by the Volume unit suite; the profile checks finite/missing counts, bounds, finite moments, histogram totals, diagonal correlation and unchanged source probes.
