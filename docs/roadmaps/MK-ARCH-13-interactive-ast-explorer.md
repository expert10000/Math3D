# MK-ARCH-13 — Interactive portable AST Explorer

## Scope and dependencies

This additive milestone extends the Architecture & capabilities explorer after
MK-ARCH-12 and the native operation broker MK-E01. The existing
[Architecture Capability Explorer roadmap](Math3D_Architecture_Capability_Explorer_Roadmap.md)
covers the first twelve stages; this document specifies the next interactive
structure-inspection stage. MK-A02's portable mathematical AST v1 and MK-A06's
bounded parser/formatter remain authoritative. No new AST format, parser grammar,
native calculation, service operation, adapter or persistence protocol is introduced.

- Open the **AST explorer** view from the existing Architecture panel. Enter an
  expression and explicit declared symbols, as comma-separated `id:name` or
  `name` (which uses the name as its ID). No inference of undeclared symbols.
- Parse on explicit submit, offline, using the existing core mathematical codec
  and parser. Display diagnostic field, code, message and available UTF-16 offsets.
- Display every node occurrence with its stable ordered-child traversal path and
  role. Expand or collapse branches; select a visible node by pointer or keyboard
  to inspect its exact JSON payload, node kind, source offsets and highlighted
  original source fragment. Collapse an ancestor to select that ancestor instead
  of an invisible descendant.
- Display original symbol identities, canonical expression and LaTeX source,
  canonical v1 JSON, structural SHA-256, and the occurrence count. Structural
  identity is **not** mathematical equivalence or evidence of computation.
- Respect the existing parser and codec limits. Validate the complete one-to-one
  path/span projection and child containment; an incomplete mapping fails closed.
  Exact integer/rational/decimal values remain strings rather than binary64
  conversions.
- Changing input or declarations invalidates the displayed result immediately;
  invalid input has no attachable result. View switching retains the transient
  inspection until the enclosing panel closes. No expression in the URL, no
  Workbook/Project or other storage mutation, no provider discovery or execution.
  Native navigation, backend matrix and existing evidence flows remain intact.

The assumptions/domain inspector (MK-ARCH-14), algorithm steps/execution and
native/external comparisons remain separate future milestones. An expression such
as `1/0` may have a valid structure but this view does not certify its domain.
The initial view language follows the existing Architecture panel's English
labels; no separate localization system is introduced.

## Acceptance

- Core-backed unit fixtures exercise the actual parser and canonical codec;
  all node kinds, complete source spans and ordered roles, large exact literals,
  scoped identity/hash, invalid scope/syntax/injection and existing limits.
- Browser acceptance uses the real built application while offline: explicit
  parse, keyboard selection, nested expansion and collapse, exact large integer,
  nested symbol identity, canonical JSON/hash, narrow viewport, invalidation and
  error recovery. Validate unchanged URL and Workbook storage.
- Source-built Electron acceptance verifies rational structure and source span,
  failed duplicate symbol declarations, no retained result or Workbook mutation,
  and ordinary panel close.
- Include the new fixtures in Architecture Explorer qualification. Preserve all
  existing Architecture unit/browser/Electron tests and applicable broader
  source-built scientific, persistence, platform and worker regressions. PR
  qualification is not final-main evidence; verify actual post-merge gates.
