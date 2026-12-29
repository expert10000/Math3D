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
