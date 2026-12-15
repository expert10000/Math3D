# MK-A01 — ADR: extend the existing mathematical expression foundation

Status: proposed for review. Baseline: `a4c0fd581b66eba40bbdfef8f0fa3eff6b6d1aaa` (main, Math3D 2.0.1). This ADR reconciles the [35-commit native roadmap](MATH3D-NATIVE-MATHEMATICAL-KERNEL-AND-MULTI-BACKEND-ROADMAP.md) with the live implementation. The [Wolfram-first v4 roadmap](Math3D_Wolfram_First_Multi_Backend_Roadmap_v4.md) remains in force; these are complementary tracks, not competing plans.

## Existing implementation audit

| Area | Current source authority | Decision |
|---|---|---|
| Shared expressions | `packages/core/src/mathExpressionService.ts` (version 1), graph/real/complex profile, normalized number/symbol/unary/binary/call tree, source and parser provenance | Retain service and all public contracts. Its numeric literals are JS numbers; it cannot encode every exact integer/rational. Extend via a separately versioned portable mathematical AST. |
| Graph | `mathExpressionRealAst.ts`, `graph2dExpression.ts` re-export, `graph2dDerivatives.ts`, `graph2dIntegral.ts` | Reuse qualified parser and derivative/integral algorithms; do not relabel numeric estimates exact. Rule reuse needs domain checks (existing derivative helper simplifies zero products and zero powers). |
| Surface / Curve | `mathExpressionLegacyReal.ts`, `renderer/src/math/expression.ts` re-export, `renderer/src/math/surfaceExpressions.ts`, `packages/core/src/geometry/curve-core/eval/curvature.ts` | Preserve working expression and sampling paths; stage adapters after exact semantics/parity evidence. |
| Complex | `complexExpressionAst.ts`, `complexExpressionEvaluation.ts`, `complexArithmetic.ts` | Preserve parser versions and principal branch behavior; do not reinterpret historical source. |
| Algebra/number theory | `algebraOperationRegistry.ts`, `algebraObjects.ts`, `polynomialDossier.ts`, Sage operation contracts | Keep existing typed Sage operations and evidence. Add backend-neutral math operation payloads for common portable operations; never duplicate algebra registry or drop specialist capabilities. |
| Topology | `canonicalFinite2DBoundaryMatrices.ts`, `localZ2Homology.ts`, `sageIntegerHomology.ts` | Existing native invariants and exact/optional Sage paths stay authoritative. Native mathematical checking can reuse them later. |
| Wolfram | `wolframTorusContract.ts`, `src/main/wolfram/torusRunner.ts`, `src/main/ipc/wolframTorusIpc.ts`, `renderer/src/journeys/runWolframTorus.ts`, `wolfram/torus-curvature.wls` | Already has typed torus operation and broker-backed investigation. E03 must extend, not recreate, it. Existing torus uses outward/convex-positive convention; do not silently substitute the opposite mean-curvature sign in the native roadmap. |
| Scientific execution | `scientificJobs.ts`, `scientificCapabilityRegistry.ts`, `scientificCapabilityInventory.ts`, `packages/kernel/src/scientificExecutionBroker.ts` | Preserve F05/F08 and registry: operation semantics and provider qualification extend these contracts; no competing job, capability or workflow engine. |
| Hashing | `documentIdentity.ts` canonical JSON and portable SHA-256 | Reuse for structural expression identities. Not proof of mathematical equivalence. |
| Regression | `renderer/src/math/mathExpressionPipeline.test.ts`; root `test:kernel:gk19`, `check:kernel:boundaries`; `analysis/dependency/dependency-cruiser.cjs` | Preserve established gates; add focused MK tests without changing release acceptance. |

Critical dialect difference: Graph log(100)=2 (base 10), legacy Real log(e)=1 (natural), Complex has its own parser/branch semantics. A future adapter must translate functions explicitly (e.g. log10 versus ln). Never convert an already-rounded large JS number to an exact integer. The original source must be used for future exact parsing.

## Decision and package ownership

* First additive portable contracts live in `packages/core/src/mathematicalAst.ts`: immutable JSON-safe schema, validator, canonical encoding, hash and typed operation payload skeletons. This is contract code, not CAS algorithms. Use the existing core export barrel. No schema change to existing v1 documents; no automatic migration.
* Keep `mathExpressionService` as a compatibility facade; later explicitly bridge its dialects to the portable tree. A new exact parser is not part of A02.
* Implement future algorithms in cohesive host-neutral math library modules, extracting a separate package only with demonstrated dependency/packaging benefits. Domain adapters retain domain mathematics and integrate the shared library.
* Existing Application Kernel handles commands, identity, jobs, lifecycle and F08 routing; neither core nor kernel imports runtime/feature code. Hosts own worker/process/IPC facilities. No new store, scheduler, broker or engine selector in A01/A02.
* Initial namespace: `math.symbolic.differentiate`, `math.symbolic.simplify`, `math.numeric.evaluate`. These IDs are contract candidates only; no advertised backend qualification or implementation until algorithms and F08 adapters pass. Reuse F05 source, limits, and job/result metadata; do not include duplicates in operation payloads.
* Preserve native/offline and Wolfram-first advanced tracks. No public Wolfram redistribution or production permission is inferred from developer activation.

## Threat model and non-goals

Imported expressions, IPC/backend results and future adapters are untrusted. Strict versioned data, bounded text/depth/nodes/collection sizes, exact lexical literals, explicit scope, no accessor/custom prototype/cyclic trees, allowlisted function names, no shell or arbitrary evaluation. No mathematical simplification in the codec. Structure hash means identical encoding, not equality or proof. V1 portable AST has free symbols only; binder/scoping constructs, assumptions, domains, branch-aware rules and exact parsing are future extensions. A02 does not change application persistence or activate a backend.

## Migration and validation

1. A02: portable AST with tests, exact digits, stable local symbol IDs, explicit constants, no ambiguous log, strict unknown-version rejection.
2. A03–A05: type/domain, arithmetic and assumptions; define capability semantics before dispatch.
3. A06–A07: grammar + compatibility adapters against existing expression pipeline fixtures and saved documents. Preserve old source and parser provenance.
4. E01–E05: add qualified operations via existing F08 and scientific registry, reuse Wolfram torus integration and Sage contracts. No duplicate workflow/UI.
5. Subsequent D03/D06: compare analytic/discrete curvature under explicitly aligned orientation; retain old convex-positive convention for existing outputs.

Baseline evidence: static inspection of source at the SHA above and open PR inventory (including #147 Scientific Computation journey design). Full baseline GK19, dependency-cruiser and release acceptance require installed dependencies and appropriate hosts; status is not run until actual logs exist. This ADR alone does not qualify existing engine or installed-app behavior.
