# Observed full-analysis worker behavior

[Raw observations](observed.json) record the production Electron test of implementation `5dff2cd4` on 2026-12-09. The [worker runbook](../../volume-analysis-worker.md) describes the admission model, cancellation and remaining scope.

An actual 128³ Sphere grid stayed interactive while derivatives ran. Eight renderer timers requested at 20 ms had a maximum observed delay of **38.7 ms**. Explicit cancellation and a settings edit each stopped their worker and published zero history records. A subsequent complete 128³ request published all five result kinds for **2,097,152 finite samples**; a new 16³ grid then published 4,096 samples. The lifecycle trace records four created workers and four closures, including success cleanup. Worker asset URLs are reduced to filenames in the evidence.

Full 128³ analysis took **72.7 seconds** in this run, including startup, publication and test observation. This is responsiveness and cancellation evidence; numerical-kernel latency remains a performance priority. These observations are one local desktop run with uncontrolled system load, not a portable speed or process-memory qualification. The standalone statistics measurements cover a different operation. Full 256³ analysis remains explicitly withheld by the estimated allocation budget.

Validation also passed 183 Volume tests, the full repository no-emit type check, the production renderer build, and three Electron report/export/snapshot scenarios. The saved-project navigation repair was checked across five UTe2 restart scenarios; the topology import verifier and four topology unit tests passed. The worker scenario is included in `test:volume:v1:e2e` and can be run separately with `npm run test:volume:analysis-worker`.
