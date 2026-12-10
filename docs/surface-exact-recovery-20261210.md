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

Storage correction `47ee08e90` was pushed immediately after these checks and verified
on freshly fetched remote main through merge `bcd642263` (which also integrates the
concurrent Volume streaming work).

## Save and recovery workflow

Pin probe, Save layer and Save report now commit durable snapshots. Report snapshots
include all qualified fields, masks, chart/integral/convergence data, layers, omissions,
and the selected scalar, palette/range and any existing captured viewer image. Saving
uses the recorded computation; it does not approximate or recompute missing values.
Quota/size failures are visible and keep the previous save. Forgetting also writes
durably before removing a reference from the UI.

Saved rows distinguish snapshots from session-only and legacy metadata references.
Inspect opens a read-only snapshot even with a different Surface active. It never
publishes archived values into the mutable live result store. Probe values and layer
metadata are shown with a bounded, expandable complete-data inspector. Reports reuse
the existing report view with live actions disabled; statuses are explicitly labeled
as recorded at save time. Exact snapshot JSON export retains the same saved bytes.

Validation for this correction:

- **221 tests passed in 34 files**, including snapshot/persistence/report tests,
  source wiring, result qualification, Inspector withholding and workspace binding.
- **64 focused checks passed** for snapshots, saved-result UI, persistence, reports
  and Inspector qualification. Scoped recovery, full renderer and E2E typechecks passed.
- Plain **`npm run build:core` passed**, using the shared 8 GiB renderer build policy.
  [Build receipt](evidence/surface-exact-recovery-20261210/build-identity.json) records
  the frozen working source on `bcd642263` used by the native runs.
- Three source-built native scenarios passed across focused runs: existing curvature
  reference recovery; injected quota failure preserving the earlier probe; and a full
  Electron cold restart recovering probe, curve/feature and report snapshots on another
  active source, followed by byte-identical exports. The last scenario also verifies
  the original angle, full report field data/settings, disabled live actions and unchanged
  active source identity. Native fixture layers may be empty; their actual published
  geometry/statistics are compared, and nonempty geometry/confidence is covered by units.
  Earlier native failures were test assumptions (nonempty preset geometry and comparing
  `innerText` against `textContent`); these were corrected without changing production data.

Native artifacts remain under `output/surface-exact-recovery/native` and
`output/surface-exact-recovery/native-cold-final`. This is scoped source-built acceptance,
not an installed-app or whole-project release qualification.

Recovery correction `a69939dee` was pushed normally and verified as an ancestor of
freshly fetched remote main through `e46467a06`. After the concurrent Topology merge,
the 64 focused checks and scoped recovery/E2E typechecks passed again.

## Narrow report layout correction

Visual inspection found inherited three-column report cards clipping labels inside
the narrower saved-result Inspector. Saved reports now use their own responsive grid
and wrapping labels/values; global live-report styles are unchanged. The native cold
restart/export scenario passed again on the rebuilt renderer, with an added assertion
that every curvature card's scroll width fits its client width. The resulting screenshot
was inspected. Scoped recovery/E2E types and the renderer production build passed.

The final native run is retained under `output/surface-exact-recovery/native-layout-final`;
its [build receipt](evidence/surface-exact-recovery-20261210/build-identity-layout.json)
records the frozen layout correction on `2f5c21919` plus working changes. No numerical
payload or source-owner changes were made by the layout correction.

## Limits and next steps

Existing references without snapshots remain metadata-only; lost data is not invented.
Each new snapshot has a 4 MiB encoded-data limit and browser storage quota still applies;
failures are explicit. Snapshots are recovered for inspection/export, with live replay
disabled. Next priorities are portable snapshot import, larger durable artifact storage,
and optional application of archived geometry to a verified matching source.
