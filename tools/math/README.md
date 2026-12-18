# Mathematical execution

After root and renderer npm ci, run `npm run build:math` and `npm run math:bench -- 100` on an idle host. Archive mk-benchmark.json and mk-benchmark.csv alongside the Git SHA. Repeat in fresh processes for independent first-call observations. CI uses five warm trials per fixture.

Schema math3d.benchmark/1 records a fixed corpus (seed 0, no random sampling), analytic references, absolute tolerances, backend version, input bytes, host process peak RSS and per-fixture wall time in ms. firstMs includes first invocation in this process, excludes Node startup and can share earlier initialization. Warm trials include routing and validation for F08 operations. Median uses midpoint, p95 uses nearest rank. Failures withhold timing summaries. Negative tests time expected rejection. Geometry and topology call Native directly. The benchmark API accepts an explicitly selected provider, inventory and bridge for external experiments. Worker launch is included per call and worker RSS is excluded. Shared normalization means agreement alone cannot establish independence.

## Journeys v1

Run these commands from the repository root after building.

```sh
node output/math/journey.cjs differentiate "x^3 - 3*x + 1"
node output/math/journey.cjs run tools/math/algebra.math > receipt.json
node output/math/journey.cjs replay receipt.json
node output/math/journey.cjs run tools/math/torus.json
```

The CLI has a Native inventory. The typed API in renderer/src/kernel/mathJourney.ts accepts discovered inventory, a MathBridge for external jobs, AbortSignal, current source hash callback and optional replay manifest. The same validator accepts the JSON examples in this directory. A revision, real or positive x domain, explicit pinned policy without fallback, ordered steps and named outputs form a journey. A step takes one input. Only earlier identifiers are legal. Work is capped at 32 steps and cancellation is cooperative between synchronous calls.

Use `let f = x^2-1` or `define f = x^2-1` for Q[x]. Write `id = command source` for differentiate, evaluate (exact polynomial normalization), integrate (zero constant), solve (distinct rational roots), quadrature ([0,1]), plot, verify and show. The special command `K = curvature torus` calls the Native two-jet geometry kernel at (0,0) with R=4 and r=2. Verify requires a successful independent check. Plot exports an SVG path. No scripts or dynamic calls are accepted.

Receipts retain the definition, result links, checks, F08 jobs and a replay manifest. Replay recomputes and compares source, engine version, comparison provider and per-step result hashes including verdict. Exact hash matching can flag floating-point differences between hosts even when the analytic tolerance passes. Hashes detect changes and do not authenticate authors.
