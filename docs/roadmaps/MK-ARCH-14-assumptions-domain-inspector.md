# MK-ARCH-14 — Assumptions & domain inspector

## Scope and dependencies

Extend the existing [Architecture Capability Explorer roadmap](Math3D_Architecture_Capability_Explorer_Roadmap.md)
after [MK-ARCH-13](MK-ARCH-13-interactive-ast-explorer.md). Use MK-A02's portable AST,
MK-A06's parser/formatter and the actual MK-A05 scoped mathematical assumptions
API. This is a read-only, offline, transient inspection lens, **not a new solver,
general domain proof, native broker operation, or external provider adapter.**

- Open **Assumptions & domain** from the Architecture panel. Enter the expression
  and explicit portable symbol scope (same validated declarations as AST explorer).
  Edit scoped domain-membership or exact integer/rational comparison facts using
  structured fields; select unspecified or principal branch policy.
- On explicit inspection, create the context using MK-A05's validation and
  contradiction checks. Domain membership comes from the real API, including its
  integer ⊆ rational ⊆ real ⊆ complex inclusion and true / false / unknown
  outcomes, not inference by the UI. Exact bounds remain string literals.
- An optional, separate predicate query never enters the fact list. Show its
  actual three-valued result. There is no default assumption that a symbol is real,
  nonzero, or positive.
- Show canonical source, applied rule (if any), status (value in context,
  conditional candidate, unchanged, undefined), branch policy and all returned
  required-assumption and source-domain conditions with truth values. Keep a
  proved source restriction visible. Never present an undefined/unchanged
  expression as a newly computed value or a conditional candidate as an
  unconditional identity.
- Use only the bounded root-level A05 rules. This milestone does not extend
  the theorem prover, establish complex branch identities, or certify every
  operation's domain. No provider dispatch, URL expression change, Workbook or
  Project persistence/attachment, storage mutation or schema change.
- Any edit invalidates displayed evidence immediately, including query changes.
  Malformed scope, expression, bounds, unknown symbols and contradictory
  facts fail closed, with no stale result. Switching views preserves transient
  input/result until the enclosing panel closes. Labels follow the Architecture
  panel's English UI with explicit control association and responsive layout.

## Acceptance

- Core-backed unit tests use the actual parser and A05 API: real/nonnegative
  square root, unknown domain, conditional/proved/undefined cancellation,
  retained domain obligations, exact rational/large integer comparisons,
  independent tri-state query, scoped domain inclusions, invalid/contradictory
  inputs and diagnostic stages.
- Real offline browser: root square root, query separate from facts, nonnegative
  rewrite, exact rational query and all three cancellation outcomes; verify
  stale invalidation on edits, contradiction, associated labels, narrow viewport
  and unchanged URL/Workbook storage.
- Source-built Electron: precise scoped memberships, conditional cancellation,
  proved obligation, undefined cancellation, contradictory facts and stale
  clearing; no Workbook mutation, ordinary close.
- Include the new tests in Architecture qualification, retain the previous
  AST and all other native/browser/Electron tests and applicable broader gates.
  Qualify exact PR and actual main separately.
