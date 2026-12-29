# RH Laboratory implementation and qualification

Branch `feature/rh-complex-analysis`. Starting revision `a3660dd822ce67e42d3764c565a960b80b4b8882`.

Local environment uses Windows, Node 24.19.0, TypeScript 5.9.3, Vitest 4.1.0 and Playwright 1.58.2. The root and renderer dependencies were installed from the local npm cache with scripts disabled. The sandbox denied the initial install, and a scoped elevated retry succeeded. The two Yarn lockfiles rewritten by npm were restored from the starting revision.

The local MCP diagnostic reported `C:\Math3D-Astra`. Source discovery used Git and ripgrep against this worktree. One `analyze_locally` call received only a bounded RH power excerpt. Its advice did not change the mathematical contract. Model usage and GPU placement for that call are NOT_AVAILABLE. No Astra semantic search, indexing, remote publication or hosted CI was used.

## RH-B01 · Foundations

| Study | Status | Implementation and evidence |
|---|---|---|
| RH-S01 | PARTIAL | `rhPowers.ts` reduces exact decimal and rational inputs before classifying negative bases. Positive-base derivatives use binary64. Graph Studies exposes both slices, presets, a logarithmic base scale and a gap at undefined samples. The preset family currently uses individual sweeps. The 3D surface and simultaneous family view remain open. |
| RH-S02 | PARTIAL | `rhPowers.ts` implements Arg in (−π, π], an upper negative-axis boundary and explicit logarithm sheets. The kernel supports explicitly tracked arguments. The viewer sweeps the exponent at a fixed base and includes plane, phase and component probes. Interactive base-path continuation remains open. |
| RH-S03 | PARTIAL | `rhDirichlet.ts` evaluates one record per integer with bounded phase. `rhStudy.ts` addresses rows by exact n and detects out-of-range selection. The viewer shares the table selection with the profile and Argand views. Separate Curves handoff remains open. |
| RH-S04 | PARTIAL | `rhDirichlet.ts` performs independent Neumaier accumulation for Re, Im and summed magnitudes. The selected term, predecessor and cancellation ratio are reported, including S₀. Finite sums are labeled separately from ζ. The worker discards superseded replies. A native Project checkpoint and separate Curves handoff remain open. |

`packages/core/src/languageRHStudy.ts` registers four commands with the native session used by Kernel Lab. `renderer/src/studies/RHStudy.tsx` uses the common Studies dialog, profile plot and cancellable worker hook. Desktop and web share the renderer. The state and source hash retain exact literals, method, selected index, branch and phase settings. Browser storage and portable report replay are implemented separately from the native Project checkpoint.

`npm --prefix renderer test -- src/math/rhStudy.test.ts src/studies/studyGalleryModel.test.ts src/math/complexPlatformBaseline.test.ts` exited 0 with 24 tests passing across 3 files. Fixtures include real derivatives, cut boundaries, continued angles, conjugation, exact indices, compensated recurrence, the analytic ζ(2) tail comparison, cancellation and native command parity. The default complex tolerance is 1e-10. Recurrence and conjugation use 1e-14 and 1e-13 respectively. Additional application qualification is tracked below.

The foundations commit is `37a60f492`. `npm run test:projects:contracts` exited 0 with 566 named project tests and 105 additional regression tests, plus the portable mobile fixture type check. `npm run build:web` exited 0. The regular Playwright Graph config could not claim port 8787, so the RH browser run uses worktree-local preview port 4186.

## RH-B02 · Series and continuation

Started at `37a60f492`. `packages/core/src/rhZeta.ts` provides the three numerical methods. The shared viewer and native registry use them through `rhStudy.ts` and `languageRHStudy.ts`.

| Study | Status | Implementation and evidence |
|---|---|---|
| RH-S05 | IMPLEMENTED | For σ > 1, integrate x⁻σ from N to infinity for the absolute tail bound. A bounded integer search finds the first N meeting the requested absolute tolerance. The inspector separates that bound, a measured difference from native continuation and cancellation. The bound is NOT_APPLICABLE at σ ≤ 1 and its binary64 evaluation is not an interval enclosure. |
| RH-S06 | PARTIAL | The viewer compares ordinary and alternating finite sums. The accelerated profile applies the Euler transform to positive-base terms and compares 48 with 64 levels. The result is empirical. It supports 0.1 ≤ σ ≤ 16 and \|t\| ≤ 24. The stable prefactor uses expm1 and a half-angle identity. Division is refused when its magnitude is below 1e-8. Interactive grouped-pair inspection remains open. |
| RH-S07 | IMPLEMENTED | Euler–Maclaurin uses the finite series to N−1, the integrated tail N^(1−s)/(s−1), the half-endpoint term and ten Bernoulli corrections. The periodic Bernoulli Fourier majorant integrated against the derivative gives an analytic truncation bound. Binary64 rounding and cancellation are outside that bound. The supported input box is −8 ≤ σ ≤ 16 and \|t\| ≤ 200, with magnitude-dependent work and an explicit budget. The box is an evaluation limit. The recorded fixture tolerance applies to the tested well-conditioned points. |

`npm --prefix renderer test -- src/math/rhStudy.test.ts src/math/rhZeta.test.ts` exited 0 with 8 tests across 2 files. The absolute tolerance is 1e-10 for ordinary eta and zeta fixtures. mpmath 1.3.0 at 50 decimal digits supplied independent complex reference values. A direct mpmath call at the eta denominator zero gave unstable digits, so that fixture uses the average of values at tₖ ± 1e-12 at 75 decimal digits. The test also checks conjugation, η/ζ overlap, the real-axis pole limit, cancellation before execution and work exhaustion. [DLMF §25.2](https://dlmf.nist.gov/25.2)
