# Portable Surface snapshots and artifacts — 2026-12-10

Base: origin/main `f62f1fede`; isolated Surface branch/checkout. Shared working tree,
unrelated changes and existing artifacts are preserved.

## Portable format and validation

The portable package `math3d.surface-snapshot-package` version 1 includes reference
metadata and the original exact snapshot string. The importer also accepts the prior
exact-snapshot JSON export. Source identities, target IDs, receipts, typed-array bytes,
labels and display settings are retained; no source is activated by decoding a file.

Runtime validation now checks renderable source/probe/layer/report fields and sampled
array dimensions before accepting externally supplied data. Checks reject malformed
presentation values, misbound identities/targets, corruption and unsupported versions.
They do not evaluate expressions or independently verify mathematical claims.

The codec supports explicit larger artifact limits while keeping the previous inline
limit. Artifact descriptors are SHA-256/size/encoding references; hydrated payloads
are omitted from workspace JSON and ignored when loading descriptor-bearing records.
They must be loaded and verified from artifact storage before use.

Validation: **66 tests passed** across snapshot, saved-result UI, persistence and report
suites, plus the scoped recovery typecheck. Tests cover legacy and portable imports,
metadata/byte preservation, malformed files, larger encoded snapshots, strict inline
limits and descriptor-only workspace serialization. The previous report-fieldset test
now checks its disabled attribute independently of HTML attribute order.

This first correction supplies the portable/validation primitives. Transactional
artifact storage and asynchronous application import/save/recovery follow in this batch.
