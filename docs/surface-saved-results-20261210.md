# Surface saved-result recovery — 2026-12-10

Scope: Surface workspace references and Inspector recovery. Isolated branch
`codex/surface-correctness-20261209`; shared checkout and unrelated work preserved.

## Persistence correction

Malformed saved identities and presentation fields previously passed the version-1
parser. Nineteen new regression cases failed before the correction. The parser now
requires safe nonnegative integer revisions, matching revision strings, supported
representations, string identity/presentation fields and boolean visibility.
Canonical definitions must agree with their identity's representation. Structural
key suffixes, future result kinds and references whose definitions are absent are
still supported; saved references do not imply persisted numerical payloads.

Validation: `vitest run` for persistence, Surface kernel integration and workspace
Surface binding: **43 passed**, including the new rejection and compatibility
cases. Tests used `--maxWorkers=1 --no-cache --configLoader runner`.

This is a scoped persistence check, not whole-application or release qualification.

## Saved-result recovery

The Surface Inspector now lists workspace references with recorded source/revision,
kind and variant, an availability status, and inspect/recompute/forget actions.
The former ambiguous global "Saved" label now explicitly counts workspace references.
Forgetting removes only the reference; it keeps definitions and computed results.

New curvature/chart references and saved probes/layers record a compact computation
receipt (result version, update time, parameter hash); probes and layers also record
their exact target ID. Qualification checks the active Surface generation, result key,
receipt, payload identity, dependency freshness, and target membership. A newer result
in the same default slot cannot stand in for an older saved probe/layer/computation.

Cold reloads retain metadata. Legacy references without receipts remain metadata.
Recompute is supported for default curvature/chart results on the exact active Surface
generation and uses current settings; the user saves again to replace the reference.
Historical/different-Surface references cannot activate or overwrite another source.
Report reconstruction, persisted numerical payloads and exact cold-reload probe/layer
replay are outside this batch; their references can still be reviewed and forgotten.

## Torus source-selection regression

The first native recovery run exposed an existing issue: selecting Torus first
published sampling 160, then its performance guard reduced it to 40 in a later effect.
Repeating the selection after reload advanced source revision 2 to 4 despite ending
with the same sampling. The guard now sets the existing resolution cap in the same
state update as `handlePickParamSurface`. The actual App handler and canonical memo
are exercised by a focused regression, including reopening the recorded fingerprint.
The native recovery test also records source-generation metadata as an attachment.

Post-integration unit checks: **212 passed in 33 files** for Surface analysis,
Inspector withholding, and workspace Surface binding. The focused recovery/selection
checks and E2E TypeScript check passed.

Native production acceptance: **3/3 passed** on source `324b9a2ff132839a8132a941dabf6b6751b581e4`
(clean production source), using `surface-functional.spec.ts` filtered to
`saved Surface references recover|Test 6 —|Test 11 —`, one worker, zero retries.
This covers chart recovery, saved-reference/derived-mesh reload, exact-generation
curvature recovery after reload, explicit re-save, and non-destructive forgetting.
The failing reload case passed after the atomic selection correction. Main and
renderer production builds passed. Scoped recovery and E2E typechecks passed. The
full renderer typecheck passed on the initial recovery candidate and its repeat
also passed after the final Surface source-selection correction.

Publication: persistence correction `8efa3efb1` was pushed and verified immediately
after its focused checks; recovery correction `c6a354ced` and acceptance receipt
`a32e7fcf6` were pushed normally through merge `e776eef10`. Fresh-fetch ancestry
checks confirmed both corrections on remote main. Later Geometry/Topology changes
were integrated without changing Surface production files; 46 focused checks and
the scoped recovery typecheck passed after that integration.

Build receipt: [build-identity.json](evidence/surface-saved-results-20261210/build-identity.json).
Local native evidence is retained under `output/surface-saved-results/native-final`.
These are source-built native checks, not installed-app or whole-project release approval.
