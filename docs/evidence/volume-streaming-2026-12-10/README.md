# Volume file-backed regions: 10 December 2026

Implementation: provider `615552421c1eaf11ea42e466b06c0f23ae30050b`, desktop workflow `0aa225816`. Both are reachable from the verified remote main integration `3c4b31dd0052bfc92c9f5c54f4035bcc007c3c43`.

The [runbook](../../volume-streaming.md) describes the supported formats, operation scope and limitations. The workflow loads a selected region from an open native file handle; it never materializes the complete input payload. Existing analysis and scientific export operate on the loaded region only. Full-analysis numerical kernels were not accelerated in this batch.

## Validation

- 196 Volume and related restoration/cache unit tests passed (42 files).
- All 40 native provider checks passed, including all eight scalar types in both byte orders, precision, bounds, malformed inputs, cancellation/retry, source changes and window ownership. The 8 GiB sparse-file case ran successfully rather than being skipped; see [provider-check.json](provider-check.json).
- Both Electron scenarios passed: component selection and file-backed streaming. The streaming scenario checks native metadata-only opening, rotated/signed spatial placement, component selection, cancellation, active-source replacement, region-only analysis/export, source changes and closing the session.
- Repository type checking, the scoped Volume type check, E2E type checking, main build and production renderer build passed.
- After integrating concurrent main changes at `38885bd0f`, the renderer build, scoped type check, all 40 provider checks, 28 focused unit tests and both Electron scenarios passed again. The final integration added unrelated Geometry, Topology and Curves changes without changing Volume sources; scoped type checking, 28 focused unit tests and all 40 provider checks passed after that merge.

## Bounded-read observation

[bounded-read.json](bounded-read.json) comes from the integrated Electron run. It records an actual sparse 8 GiB RAW source containing two Float64 components. Loading a 4 x 4 x 4 region of component 2 read 1,024 payload bytes in rows of at most 64 bytes and retained a 512-byte scalar array. Main-process RSS was 155,033,600 bytes before the read and 157,241,344 after it (an observed increase of 2,207,744 bytes).

These are correctness and bounded-allocation fixtures, not a disk-throughput benchmark. RSS snapshots do not measure a universal peak and exclude renderer/GPU memory. Region buffers, IPC, rendering, history and analysis have additional allocations. The native provider has a 128-sample limit per region axis and at most 64 KiB row scratch; the whole-file size does not determine the resident scalar allocation. No huge fixture is checked into this evidence directory.

Remaining work: full-analysis numerical speed, followed by automatic brick scheduling/cache and algorithms that combine results across regions. Whole-file statistics, cross-region contours and GPU paging are not delivered by this batch.
