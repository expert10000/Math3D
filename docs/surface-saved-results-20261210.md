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
