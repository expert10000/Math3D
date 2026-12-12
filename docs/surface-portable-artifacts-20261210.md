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
real IndexedDB and application cold-restart acceptance are recorded below.

## Application integration and acceptance

New probe, layer and report saves now capture their exact data synchronously, then
await a durable artifact transaction before publishing the small workspace reference.
Opening a sidecar verifies its bytes and binding before rendering; a missing or corrupt
artifact reports an error instead of opening a live default result. Closing an Inspector
cancels a delayed selection, and late saves cannot publish into another active source.
Only the selected artifact is hydrated in memory; workspace serialization omits it.

Saved results now accepts portable packages and previous exact-snapshot exports.
Portable export retains the existing exact export unchanged. Imports are bounded to
192 MiB files, validate UTF-8/shape/identity/receipt, preserve existing labels when
deduplicating, and allocate separate IDs for distinct content. Importing the same
backup can repair a missing artifact. The active source and live results are unchanged.
Serialization also rejects oversized typed arrays before allocating their base64 data.

Source-built local validation on `9e6ab5667` plus this frozen integration:

- **230 tests in 34 files passed**: `node node_modules/vitest/vitest.mjs run
  src/surfaceAnalysis src/components/SurfaceAnalysisInspectorPanel.test.tsx
  src/workspace/surfaceDocumentBinding.test.ts --maxWorkers=1 --no-cache
  --configLoader runner --reporter=dot` (renderer directory).
- Scoped recovery, full renderer and E2E TypeScript no-emit checks passed. Full/E2E
  incremental state was written only beneath `output/surface-portable-artifacts`.
- `npm run build:core` passed. Its dirty-tree build identity is committed beside this
  receipt; it describes the tested frozen source, not a clean release qualification.
- **4 native Electron scenarios passed** in 50.6 s: `node
  node_modules/@playwright/test/cli.js test tests/e2e/surface-portable-snapshots.spec.ts
  tests/e2e/surface-snapshot-recovery.spec.ts --workers=1 --retries=0 --reporter=list
  --output output/surface-portable-artifacts/native`.

The native scenarios export from one profile and import into a fresh profile on a
different active source, exercise legacy import, duplicate/colliding IDs, malformed
metadata, missing-artifact repair and close-during-read cancellation. An 80,000-point
synthetic feature snapshot exceeds the old 4 MiB limit, retains its independently
computed SHA-256 and exact UTF-8 byte length after export and cold restart, and leaves
workspace JSON below 250,000 characters with no inline payload. The synthetic fixture
tests storage, not a mathematical feature classification. The full probe/layer/report
cold-restart scenario retains exact original bytes and report display settings.
It also exports and imports all four result families into a separate fresh profile,
compares every durable snapshot byte, and checks the imported complete report's
selected field, mean value and disabled live-save action. The expanded four-scenario
run passed again (7.6 min under concurrent local validation); E2E types passed first.

A real IndexedDB request is forced to succeed and then abort its transaction: no new
reference or success acknowledgment is published, and the previous probe still opens.
A separate forced metadata quota failure likewise retains the previous saved probe.
Both native screenshots were inspected; the saved large-layer Inspector remains
readable. Local screenshots/profiles remain under the untracked output directory.

After integrating main `86970d7e1` at `7e63fde76`, the 230 tests and scoped/E2E types
passed again. Incoming changes did not overlap the frozen Surface production code;
the expanded native run used the same recorded production build. Main CI is still
running, so UI publication remains held under the user's feature-push instruction.

## Large typed-array decoder correction

A focused V8 check found that the existing repeated-group base64 regex overflowed
its backtracking stack at 8 MiB of base64 text (and at 16/32/64 MiB). A real report
regression with an 8 MiB `Float64Array` failed in `captureSavedSurfaceSnapshot` at
that regex. The validator now scans the alphabet and terminal padding in constant
auxiliary space. Valid wire bytes are unchanged. Empty and all three padding cases
remain covered by actual feature-confidence array round trips.

The new report regression passed after the fix; **231 Surface tests** and scoped
types passed, followed by all 17 snapshot tests after expanding padding coverage.
The previously recorded full renderer typecheck also passed on the integrated main.
`npm run build:core` passed again on `86c8af66f` plus this decoder correction; its
separate dirty-tree identity is `large-array-build-identity.json`. Native acceptance
also imports, exports and cold reloads the actual 8 MiB typed array through IndexedDB,
verifying an independent SHA-256 and a working saved report preview.

One initial native restart attempt, which asserted localStorage reference presence
without asserting the save-completion UI, restored only two of four references.
Instrumented repeats did not reproduce the loss; their metadata writes were monotonic.
Ten direct localStorage shutdown-control iterations also retained their last writes.
The cold-restart acceptance test now explicitly waits for the visible save acknowledgment
and no pending storage operation; **five consecutive complete-report transfer/restart
repetitions passed**. No production persistence fix or root cause is claimed for that
unclassified attempt. Shutdown during an uncompleted save is not qualified by these tests.
The final combined native run, including the 8 MiB typed-array case and the explicit
save-completion boundary, passed **all five scenarios** in 1.0 min. E2E types passed
immediately before that run. No retry or arbitrary sleep was used.

## Pending-save feedback

The storage indicator now remains visible when the Saved results disclosure is
collapsed, and starting save/open/import/forget clears previous feedback. A delayed
hash in the real transaction-abort native scenario proves that an in-progress save
is visible while the disclosure is closed and the preceding success message is gone.
The original saved reference remains intact when the subsequent transaction aborts.
After this correction, all **231 tests**, scoped/E2E types, `build:core`, and all **five
native scenarios** passed again. Its source-built receipt is
`pending-status-build-identity.json` (`4eb742a92` plus the frozen feedback correction).

## Limits and follow-up

The 64 MiB limit applies to each encoded UTF-8 snapshot, not an unlimited storage quota;
browser quota and available memory still apply. Legacy metadata-only references have
no recoverable numerical payload. Project archives do not yet bundle this dedicated
artifact database: use explicit portable snapshot exports for transfer/backups. Forget
removes the reference; automatic artifact garbage collection remains separate work.
These are scoped source-built checks, not installed-app or broad CI qualification.

## Recovery after an interrupted save or damaged artifact

On main `a0519cea`, removing the localStorage saved-results list after a successful
save left the artifact bytes in IndexedDB but removed the only path to reopen them.
The native test reproduced the missing row on a cold launch. This reproduces one
way to lose the index; the cause of the earlier intermittent loss remains unknown.

IndexedDB schema v2 adds a small durable save index. It seeds existing artifact
references from the workspace cache. Each new save acknowledges success after both
the artifact and the index transactions commit. A newer durable index overrides
older workspace cache entries, and durable forget markers prevent deleted rows
from returning. Inline and metadata-only legacy references still load from the
workspace. The portable file format is unchanged.

A replacement retains one verified previous snapshot. If the latest artifact is
missing or fails its integrity check, the Inspector opens the previous save and
identifies it as such. The latest pointer remains available for portable repair.
If neither version passes verification, opening the row reports an error. Orphaned
bytes from interrupted saves do not appear in the index. This cannot recover an
older artifact whose index was already lost before upgrade.

The source build used `a0519cea3cf7236fa4ee05188a00115b4489821a` plus this change.
Its renderer hash was `b34b2fb8b537b5b191690b6d05cd8a81d9ecda07596871fed8b05908ff7fab4e`.
`npm run build:core`, scoped recovery types and the E2E typecheck passed. The focused
Vitest invocation above passed **231 tests in 34 files**. The two native specs above
passed **all seven scenarios** with one worker and no retries. The interrupted-index
scenario independently observed the new artifact transaction complete, aborted the
subsequent index transaction and recovered the older probe after a cold launch with
no workspace cache. The corruption scenario flipped one byte without changing the
artifact length, checked the exact fallback export and repaired the newer artifact
from a portable file.
Both restart scenarios also passed three consecutive repetitions each without retries.

## Repairing a damaged latest save and its fallback

On main `5a598dfe`, corrupting both artifacts at the same byte length and restarting
left an error with no way to select the saved version to repair. The native test
reproduced the missing controls on that baseline.

Inspecting the damaged row now identifies each repairable version by its recorded
time and backup ID. New snapshot exports include that ID in the filename.
The per-version file picker accepts a portable package or an older exact JSON
export. The entire SHA-256 and byte length must match the retained descriptor.
The snapshot must also match the retained source and result receipt.

Repair verifies the requested slot and writes its bytes in one strict IndexedDB
transaction. The latest and previous pointers stay in place. This lets the
previous version become readable while the latest still awaits its own backup.
An invalid or wrong-version backup never reaches the write. A transaction abort
rolls back the artifact replacement, and a stale repair cannot restore a slot
that changed in another window. Recovery still requires the matching backup for
each damaged version.

The source build used `5a598dfefa3e852555e31a7974323a6e79037e12` plus this repair.
Its renderer hash was `b5cbb664988ed9369b6ac7e44b2bf7c87331ed787d71b849eb06e624ff25f040`.
The new native scenario restored the previous exact-JSON backup, aborted a subsequent
latest-version repair after its IndexedDB put request succeeded, and reopened the
intact previous save after restart. It then restored the latest portable package.
It compares raw artifact hashes and the unchanged checkpoint after failed and
successful attempts. The local `both-versions-damaged.png` screenshot shows separate
repair controls and matching backup IDs at the Inspector width used in the scenario.
The focused Vitest run passed all 231 tests across 34 files. Both native specs
passed all eight scenarios with one worker and no retries. The scoped and E2E
TypeScript checks and `npm run build:core` passed.

## Downloading backups of retained versions

**Back up versions** on a saved result shows the latest and any retained previous
version, with their recorded times and backup IDs. Each **Verify and download**
action reads only the selected artifact, checks its content and saved result
binding, and starts a portable JSON download. The filename contains the displayed
ID. A damaged version reports its own error and any readable version remains
available to download. These reads leave the saved references and live source
alone. Surface retains one previous version, so download copies before another
save replaces the predecessor you want to keep.

On a source build from `3718984b6c6aa478120cec1b0576ae5777a92a6e` plus this
change, the native scenario captured completed Electron downloads for a 31° probe
and its 63° replacement. Each backup ID matched its filename and the exact snapshot
matched the independent SHA-256 check. After same-length corruption of the latest
artifact, the previous one still downloaded and the damaged one produced an error.
The test compared the workspace references, durable checkpoint and artifact hashes
before and after the export attempts, then imported both healthy exports in a fresh
profile. The local screenshot is `back-up-versions-with-damage.png`. The build's
renderer hash is `05f56e85ece18a0aba7a1bbed59f1219761be14289c90561e23d19e23a42a31d`.
All 231 focused unit tests, the scoped and E2E typechecks, and `npm run build:core`
passed. The two native snapshot specs passed all nine scenarios with one worker
and no retries (6.0 min during concurrent module validation).

## Reading convergence studies in saved reports

The saved Inspector now has a keyboard-accessible **Recorded convergence**
disclosure. It shares the live report's table and labels and reads the stored
scope, footprint count, method, resolutions, quantities, units, coverage,
reference values and notes. It includes recorded section warnings and shows
**No convergence study recorded** for snapshots without a study. The table
scrolls inside the Inspector when space is tight.

The saved view receives no compute controls. Snapshot schema and download
formats stay the same. A comparison between two separate studies remains a
separate feature.

On clean `2ca2a506`, the native check ran a selected-region Torus study and
confirmed that the saved snapshot contained its convergence evidence. The check
failed at cold inspection because the recorded disclosure was absent. The
regression compares the full displayed table and scope with the live report,
then checks the recorded notes and warnings after cold restart and portable
import. A worker-constructor counter is checked against the live study and used
to detect convergence work during both recovery paths.

The rebuilt app passed the comparison for the stored 16/32/64 study of 225
original Torus samples. The live run started one convergence worker. Cold
inspection and portable import each started zero. The snapshot bytes and
active source identity were checked in both recovery paths. The local
`recorded-convergence.png` screenshot shows the narrow Inspector and the
scrolling table.

All 232 focused unit tests, the scoped and E2E TypeScript checks, and
`npm run build:core` passed. The two native snapshot specs passed all nine
scenarios with one worker and no retries in 3.6 min. The source build used
`2ca2a506986ada2d27cfc355a60fb77b05dc8838` plus this change. Its renderer hash
was `c26490605d895d45db8689850924c38376665535d78dbc2a738eecd2d70c8836`.

## Exporting the recorded convergence worksheet

The saved Inspector offers **Download convergence CSV** when the report has
recorded resolution rows. The worksheet has one row per recorded resolution.
It carries the saved source ID and revision, report and study receipts, scope,
method, length unit, coverage counts, measurements, signed changes, and optional
analytic reference. Mesh and chart area use the square of the length unit, the
Gaussian integral is dimensionless, and the mean integral uses the length unit.
Coverage counts parameter cells or implicit grid points according to the method.

The CSV uses unrounded numeric cells. Unavailable or non-finite quantities are
blank, and measured zero stays numeric. The serializer uses the saved report
timestamp and evidence, so a cold reopen or portable import produces the same
bytes. The export starts no convergence job. Exact snapshot JSON remains the
backup for restoring the full report and selection footprint.

The native recovery scenario compared the three CSV rows against the saved
Torus measurements, deltas, coverage and source identifiers. Both completed
Electron downloads had SHA-256
`3f328b5bda99a06a04855dd81114db88899e6d34d06c6d33ac9cba73d7bc70be`
for that run. The worker counter remained zero after both exports. The build used
`7821e8707550afc0b5c50c8b5b26a19cae768b6c` plus this change, with renderer hash
`0fffa763fb04479052d0c698b6aeece9aecdccaa84689701a669f592bda243fb`.

Validation passed 233 focused Vitest tests, both TypeScript checks, and
`npm run build:core`. Native Electron passed both recovery scenarios and all
seven portable snapshot scenarios. The first portable run encountered an
exhausted `C:` drive. The passing rerun kept its temporary profiles and test
output on `D:` using the same build.

## Inspecting retained versions

Under **Saved results → Back up versions**, choose **Inspect this version**
on the latest or previous row. The read-only Inspector shows the selected
version, its recorded time and its backup ID. Reports with recorded convergence
offer the same convergence CSV as the standard saved Inspector.

Each action verifies the selected bytes and rechecks the retained slot before
opening it. An unreadable or replaced version reports an error on its own row.
The standard **Inspect saved result** action can still recover a healthy
predecessor when the latest snapshot is damaged. Inspection creates no saved
result and starts no analysis work.

The native test reopened the retained 31° and 63° probes after restart and
checked both versions' recorded times and IDs. It advanced the checkpoint
while verification of the previous artifact was paused and confirmed the
stale selection never opened. After another restart with a damaged latest
artifact, that version reported an error and the healthy previous version
opened. Inspection started zero workers and wrote neither the saved
workspace nor its artifacts.

All 233 focused tests, the renderer and E2E TypeScript checks, and
`npm run build:core` passed. All ten native snapshot scenarios passed
without retries. Opening the saved Torus report through its latest-version
row produced a convergence CSV identical to the download after portable
import. The native build used `461eefd209b901510ff3d84d01d8fd573d948258`
plus this change.

## Checking the recorded convergence region

Open **Recorded region** in a selected-region convergence study to see the
original selected sample locations against the study's domain. Parametric
surfaces use u/v and explicit graphs use x/y. The sample bounds below the
plot give the minimum and maximum recorded coordinates in each direction.
The axis labels have exact domain bounds in their tooltips.
The same preview is available in the live report and in saved reports after
restart or import.

The preview draws on demand from the stored footprint into a fixed
128 × 128 raster. Nearby samples can share a pixel. Whole-domain and implicit
studies have no selected-region preview. Opening the plot starts no convergence
work. The recorded CSV has the same contents with the plot open or closed.

The unit fixture distinguished equal-count patches on opposite sides and
checked axis direction and domain edges. The native Torus check matched the
live raster, axis bounds and sample bounds after cold restart and portable
import. Both recovery paths started zero convergence workers. The three
downloads (closed, open, and imported) had the same SHA-256 in the final run,
`379c15e7b2699ae1fab18bce113b886fa0f11ce6b9cbe686d1951f3be0cacd5b`.

All 236 focused tests, the scoped renderer and E2E type checks, and
`npm run build:core` passed. The two native snapshot specs passed all ten
scenarios with no retries on `22be76562006d5e5c36257742d76c3d403a40243`
plus this change.
