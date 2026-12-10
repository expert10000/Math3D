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

Portable/validation correction `d2a1859e9` was pushed and verified on remote main after
integration. A concurrent main fix to the same fieldset test was retained during merge.

## Artifact store primitives

Surface sidecars use a dedicated IndexedDB database with strict write durability and
content-addressed SHA-256 keys. Up to **64 MiB of UTF-8 encoded snapshot data** can be
stored per artifact, independently of localStorage's smaller quota. Reads verify the
stored byte count, SHA-256 and UTF-8 encoding before decoding numerical data.

Artifacts become durable before workspace references are linked. A failed data write
never links a pointer; a failed metadata write keeps the prior reference and artifact.
Immutable, unlinked data may remain after a metadata failure and can be reused by retry;
automatic deletion/garbage collection is deliberately separate from forgetting a
reference, so shared references and backups are not broken.

Import planning preserves distinct content, deduplicates matching artifacts, can move
matching legacy inline data to sidecars, and allocates another ID if an unrelated one
is occupied. A serial commit queue prevents overlapping asynchronous operations from
overtaking one another and remains usable after a failed operation.

Artifact-helper validation: **41 tests passed** across snapshot/artifact and persistence
suites, plus the scoped typecheck. Tests exercise UTF-8/checksum corruption, missing
data, durability-before-link ordering, data/metadata failures, collision/deduplication
planning and queue recovery. Unit tests use an injected store for orchestration;
real IndexedDB and application cold-restart acceptance follow with the UI integration.
