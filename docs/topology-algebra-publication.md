# Topology Algebra publication

T09 turns the existing Topology **Algebra View** into the publication surface for
the exact finite-complex pipeline delivered by T03 through T08. It keeps Diagram,
Complex, and Realization views intact and never treats an R3 rendering as formal
topological evidence.

## Authority and displayed provenance

The view derives its authority from the current kernel-owned Topology document. It
canonicalizes that document with T03, validates and constructs the T06 exact sparse
boundary artifact, and computes the T07 local finite-field result from that same
artifact. The Algebra provenance card displays:

- document ID;
- source revision, generation, and structural hash;
- canonical-complex hash;
- exact boundary-matrix artifact ID; and
- the explicit rule that formal answers do not come from the displayed R3
  realization.

Every formal result section repeats the current source stamp. Matrix and homology
controls retain canonical cell IDs and authored source references.

## Repeated analysis and job freshness

Algebra preparation canonicalizes the source once and shares one exact sparse
boundary artifact with local mod-2 feedback. The view and save path reuse a
per-workspace reader built on the shared content cache: one entry, at most 4 Mi
characters for its key plus serialized output. The complete document content is
the key; a claimed identity or hash cannot hide source edits. Reads return detached
snapshots, and oversized results bypass retention. Changes, undo/redo, imports,
and returned-object mutation are covered by `analysisReuse.test.ts`.

Sage freshness checks query only the kernel-owned document identity through
`TopologyDiagramCommandAdapter.sourceGeneration()`. They do not clone the source
model or recalculate Algebra. Revision/hash checks and cancellation still reject
late outputs, including after undo. This is separate from the session cache;
cached Algebra never authorizes publication for a different source revision.

Legacy realization normalization now uses `analyzeCanonicalTopologyObject`, the
same analysis stack as normal builds and handoffs. All shipped presets have
normalization-parity coverage. Full worker-based local analysis remains future
work; the existing synchronous computation limits still apply.

## Published integer homology

**Run exact Z homology (Sage)** submits the already-reviewed T08 allowlisted job. A
successful F06 publication displays `H0` through `H2`, free ranks, torsion invariant
factors, boundary Smith diagonals, coefficient ring `Z`, SageMath version, algorithm,
elapsed time, diagnostics, source generation/hash, and the T06 artifact ID.

The UI has distinct states for idle, running, exact, cancelled, timed out, stale,
unavailable, and failed work. Cancellation and source edits cannot publish late
results. If SageMath is absent or times out, the T07 result remains visible only as
`Z/2Z` feedback; it is never relabeled as an integral or torsion answer.

The pre-existing renderer integral calculation remains visible as a clearly labeled
compatibility preview. It does not replace the external publication state.

## Matrix and cycle locate-back

**Check a 1-chain** accepts signed integer coefficients on canonical edges. It
reports the signed vertex boundary of a noncycle. For a cycle it shows a verified
filling if the cycle bounds, the least positive multiple that bounds with its
filling for a torsion class, or an integral cocycle that certifies infinite order.
The checker uses the current local exact matrices and integral reduction and
links witness cells to the Complex inspector. Changing the source or using Undo
clears the draft and result.

Every coefficient in `d1` and `d2` is selectable. The evidence panel reports its
exact integer value, row and column basis cells, atomic signed incidence
contributions (including cancellation to zero), and buttons that locate authored
vertices, edges, or faces in Diagram View. Homology representatives expose both
canonical-cell inspection and direct source-location controls.

This preserves the distinction between:

- editable authored cells;
- canonical quotient cells;
- exact algebra artifacts and results; and
- illustrative display realizations.

## Mod-2 cup products

**Cup products over F₂** in Algebra View shows H¹ × H¹ → H² for a finite
abstract simplicial complex. The calculation uses the canonical vertex order
on each triangle and the basis dual to the displayed mod-2 homology cycles.
The table supports up to eight basis classes in each degree. The panel checks
the quotient incidence before computing and clears the table on source changes.

## Verification boundary

The T09 unit contract covers exact coefficient/source locate-back, integral group and
torsion publication, Smith data, engine/source/artifact provenance, stale rejection,
and coefficient-safe unavailable/timeout fallback. The semantic-safety E2E check
covers the provenance card, job controls, exact matrix selection, and authored-source
location affordance.

A live SageMath execution remains an environment-specific integration check on a
desktop or CI runner that has the optional Sage backend installed. The absence of
that backend does not weaken or silently change local `Z/2Z` semantics.
