# Exact Surface cold-reload recovery — 2026-12-10

Base: origin/main `2cccf9d67`; isolated Surface checkout/branch. Shared checkout,
unrelated changes and existing artifacts are preserved.

## Snapshot storage

Saved references can carry an immutable version-1 snapshot of their canonical
definition, exact result receipt/payload and probe/layer target. Reports additionally
retain the complete qualified report model and its omissions, not just section counts.
A saved layer captures that target only, without mutable sibling layers.

The codec preserves typed-array bytes (including subviews and NaNs), scalar nonfinite
values and signed zero. It records array byte order, detects accidental corruption,
checks source/receipt/target consistency, and bounds encoded snapshots to 4 MiB each.
The checksum is not a signature or independent mathematical verification. Invalid or
unreadable snapshots remain isolated from live analysis and other saved references.
Legacy metadata-only references continue to load.

The persistence helper writes the updated workspace before acknowledging success;
storage/quota errors propagate and leave the prior document/reference unchanged.
There is no silent truncation or eviction of saved numerical data.

Storage validation: **41 tests passed** across snapshot, persistence and report suites;
focused recovery TypeScript check passed. Tests include original probe angle/coordinates,
independent curve targets, feature confidence and empty geometry, complete report array
bytes/omissions, malformed data/source/target, size limits and simulated quota failure.
Commands use Vitest `--maxWorkers=1 --no-cache --configLoader runner` and
`tsc -p renderer/tsconfig.surface-saved-results.json --noEmit`.

This first correction supplies storage primitives. Application save/recovery wiring
and native cold-restart acceptance follow in the next correction in this batch.
