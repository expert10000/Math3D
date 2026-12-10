# Diagram and Algebra preview workers

Topology computes quotient construction, visualization data, exact integral/mod-2
previews, sparse boundary authority, and surface qualification in a module worker
through the existing scientific job service. Rendering and editing never invoke
the exact preview pipeline. The Sage action and replayable save reuse the current
worker authority instead of deriving it again on the UI thread.

Each source revision supersedes its pending preview. Pending, cancelled, failed,
and timed-out jobs withhold derived views and evidence rather than relabel an old
answer as current. Users can cancel and retry; workspace unmount terminates active
preview workers and aborts imported-document rebuilds. Worker startup failure has
no synchronous fallback. Preset comparison and legacy/v3 file rebuilds use workers
too; restored source and replay history remain authoritative.

The existing exact-algebra ceiling remains 256 cells per chain dimension and 4096
attachment occurrences. Worker construction additionally admits at most 4096 source
cells per dimension and 16384 boundary occurrences before refinement. Jobs have a
20-second deadline, 1 MiB input and 16 MiB output bounds. These limits can refuse a
large preview without modifying its source. Exact integer matrices cross the job
boundary as decimal strings; optional absent legacy properties are omitted.

Validation covers every preset's full build and Algebra parity, shared lifecycle
cancellation/source changes/deadlines, and a production Electron journey that
delays real worker responses to verify cancellation, retry, and stale-result rejection.
