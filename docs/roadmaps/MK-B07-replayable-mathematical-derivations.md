# MK-B07 — Replayable mathematical derivations

Native Phase B closes with a common, versioned derivation record, deterministic replay, portable Project evidence and a compact Project Results inspector. No external CAS dependency and no broker registration or new execution authority.

## Public contracts

- `createMathematicalDerivation(request, budget?)`: runs a supported native recipe; never accepts a caller's claimed output or custom executable rules.
- `verifyMathematicalDerivation(trace)`: validates bounded data, checks the trace checksum and regenerates the record from the request and its recorded limits. Returns `verified`, `verified-prefix` or `invalid`.
- `serializeMathematicalDerivation` / `parseMathematicalDerivation`: checked canonical JSON v1 format.
- `createMathematicalDerivationArtifact`, `attachMathematicalDerivationToProject`, `mathematicalDerivationArtifactReference`, `readMathematicalDerivationArtifact`: conventional Project result, artifact and checked resource contracts. The capability declaration `NATIVE_MATHEMATICAL_SYMBOLIC_CAPABILITIES.derivation` is local core support, not runtime dispatch.

The request retains its canonical input and operation options; assumptions/branch policy are explicit for rewrite, simplify and differentiation where supported. The envelope contains format and engine version, original input hash, native operation status, result hash, trace coverage, optional result/condition payloads, and trace hash. Each ordered step contains the actual input/output (whole value or subtree), their hashes, rule ID/version, a description, domain conditions, operation-specific detail and a check status. Native engine completeness and trace storage coverage are separate concepts: a fully recorded unsupported or partial native result does not become a completed mathematical solution.

## Trace granularity

| Recipe | Actual recorded evidence |
| --- | --- |
| Rewrite and simplify | B01/B02 rule applications, exact before/after subtrees, paths and guards. An unresolved A05 conditional candidate remains a candidate in the native result with its conditions, not an applied rewrite. |
| Differentiate | Each actual B03 derivative stage, raw derivative and recursive rule-call list for that order; then the actual simplification rule applications. Unknown derivative conditions remain conditional. |
| Substitute | Actual simultaneous free-symbol replacement and bindings from B02. |
| Polynomial expand | Exact normalized sparse polynomial from B04. |
| Factor, solve, integrate | B05 operation-level result and its native certificates, with explicit native complete/partial/unsupported/limit distinctions. |
| Row reduction | Each elementary B06 swap, scale and addition, exact matrix states reconstructed by row replay, plus final matrix, pivots, rank and form. |

B03 does not record an output tree for each recursive call; B04/B05 do not expose elementary algebraic logs. Those operations are recorded at their real granularity rather than inventing intermediate steps. This initial recipe set does not include determinant, inverse, nullspace or linear-system solve traces directly; B06 retains its own computation and residual evidence APIs.

The replay verifier reruns the same versioned native recipe and compares all canonical record fields, not just hashes. A changed step with recomputed hashes fails replay. Hashes provide integrity, not authentication. Deterministic agreement is evidence of how the native engine produced a result, not an independent proof of mathematical validity. A future change that affects replay should introduce a new engine version or a version-specific replay implementation.

## Bounds

Default: 128 retained steps and 1 MiB canonical UTF-8 bytes; hard maximum 256 steps and 2 MiB. The request is capped at 512 KiB, and defensive input checks reject excessive structure, cyclic data, custom prototypes, accessors and nonfinite numbers. Native A/B operation limits still apply independently; the trace budget does not increase native work budgets. These are storage and algorithmic limits, not real-time guarantees.

The record preserves a prefix and prioritizes domain conditions, then actual steps, then the optional result payload. Any omitted payload or unfinished/cyclic native trace is marked explicitly; hashes of the complete recorded native result are retained even when the payload cannot fit. A too-small request envelope is rejected. Replay returns `verified-prefix` for truncated records, never silently upgrades to a complete trace.

## Portable Project provenance and UI

`attachMathematicalDerivationToProject(project, trace, source)` validates the selected source document ID, revision and structural hash, verifies the trace, and returns a revised Project with a standard `AnalysisResultEnvelope`, artifact manifest and the external UTF-8 bytes. The deterministic artifact ID binds source generation and trace hash; repeating the attachment is idempotent. The caller must supply the actual document-associated request. This validates the selected generation, not independent automatic extraction of the AST from that document.

Store the returned bytes through the existing artifact registry/resource reader. The role and resource kind are `mathematical-derivation`, encoding `math3d.mathematical-derivation.v1.json.utf8`. Project JSON stores only result and artifact metadata; the portable Project package stores the bytes through its standard checked resource sidecar. The derivation is optional evidence: a missing sidecar must not prevent opening the original scientific document, and cannot be reported as verified. Corrupt bytes, mismatched provenance or a replay mismatch are rejected. The result authority is `recognized`, not a theorem proof.

Project Results displays the evidence inspector for attached derivation results. Replay is user-triggered: the inspector checks bytes against the manifest and replays the operation before showing step navigation, inputs/outputs, rule details, domain conditions and hashes. Truncated and missing traces have explicit labels. The Project dependency view can recognize the recovered portable sidecar independently of the live job registry. There is no new interactive CAS operation/trace-creation command in this milestone; callers attach native records via the public API.

## Acceptance

- Product differentiation of x² sin(x) records the actual product rule and exact raw/simplified derivatives.
- Rational RREF trace reconstructs exact row operations and the same final matrix.
- Conditions remain visible and unproved transformations are not applied.
- Truncated traces verify only their retained coverage; altered steps (including rehashed edits) are rejected.
- Project attachment checks source revision and artifact integrity; portable export/cold reopen recovers the same validated derivation bytes.
- Project Results renders the Replay action and step inspector. Missing evidence is reported without substituting a trace.

Next: MK-C01 — portable bounded numerical evaluator, with real/complex evaluation, explicit invalid samples and reusable safe evaluation plans for Graph/Surface previews.

## Local validation

- 23 focused MK-B07 tests; 419 cumulative mathematical-kernel tests across 15 files.
- 36 additional Project Results, compatibility, dependency, resource and mobile-transfer regression tests across five files.
- Scoped strict TypeScript check of the new tests, inspector, Project Results and workspace/transfer integration passed.
- Dependency-boundary check passed. Full installed-app qualification and GitHub CI are separate gates; the inspector was covered by static-render tests, not an interactive desktop session.
