# Full Volume analysis responsiveness

Run analysis computes derivatives, threshold regions, exact statistics, critical candidates and iso crossings in a dedicated module worker. The inspector shows progress and a Cancel analysis button. Cancellation, source/settings changes, a timeout, and worker errors terminate the worker; its synchronous numerical kernels cannot keep running after cancellation. A cancelled or stale computation publishes no partial results or history records. Worker startup failure is reported without a synchronous UI fallback.

The renderer yields before preparation and between 4 MiB copy chunks. The worker receives a transferable copy of the scalar field, preserving the live Float32/Float64 source buffer. Completed dense fields transfer back once and are installed in managed storage only after validating the packet and checking the current source/settings token. The worker terminates on success too. Arrays superseded in result entries are released; retained historical entries continue to own their fields.

## Memory admission and limits

Full analysis allocates substantially more memory than statistics alone. Before making a source copy, admission estimates both input buffers, 46 bytes/voxel for derivative arrays, 5 for masks/labels, 4 for the region queue, exact percentile scratch at source precision, and 64 MiB for bounded metadata and runtime overhead. The per-operation allocation budget is 512 MiB. This is a conservative estimate, not a measured process RSS limit, and excludes other renderer data, retained historical fields and GPU memory.

A 128³ scalar grid fits this budget. Full 256³ analysis is refused with a request to reduce applied sampling; the standalone 256³ statistics profile remains supported. This limitation is explicit until analysis can compute selected outputs or stream bounded bricks. Region components and critical candidates each have a 25,000-entry limit in the worker. Exceeding either withholds the entire result with an explanation, rather than silently truncating scientific output.

## Validation

`analysisWorker.test.ts` compares worker results with the synchronous numerical implementation, preserves Float64 input, checks transfer ownership, cancellation during preparation and execution, supersession, stale admission, timeouts, worker failures, metadata limits, allocation rejection and managed-array cleanup.

`tests/e2e/volume-analysis-worker.spec.ts` uses an actual 128³ grid. It samples renderer timer responsiveness while derivatives run, requires the Cancel action within two seconds, observes real worker termination, edits settings during a second request, completes a fresh 128³ analysis, and then publishes a smaller grid. Per-run timing observations are attached to the Playwright results; the renderer timer guard allows up to one second of external scheduling delay. Existing report tests cover exports and snapshots after asynchronous publication.

```text
npm run typecheck:volume:profile
npm --prefix renderer test -- src/volume/analysisWorker.test.ts
npx playwright test tests/e2e/volume-analysis-worker.spec.ts tests/e2e/volume-reports.spec.ts tests/e2e/volume-report-workspace.spec.ts --reporter=list
```

Field sampling, import, segmentation, and rendering have separate execution paths. Their responsiveness and true out-of-core streaming are further work; this change moves full Run analysis off the UI thread.
