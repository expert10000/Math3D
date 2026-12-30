# RH Laboratory implementation and qualification

Branch `feature/rh-complex-analysis`. Starting revision `a3660dd822ce67e42d3764c565a960b80b4b8882`.

Local environment uses Windows, Node 24.19.0, TypeScript 5.9.3, Vitest 4.1.0 and Playwright 1.58.2. The root and renderer dependencies were installed from the local npm cache with scripts disabled. The sandbox denied the initial install, and a scoped elevated retry succeeded. The two Yarn lockfiles rewritten by npm were restored from the starting revision.

The local MCP diagnostic reported `C:\Math3D-Astra`. Source discovery used Git and ripgrep against this worktree. One `analyze_locally` call received only a bounded RH power excerpt. Its advice did not change the mathematical contract. Model usage and GPU placement for that call are NOT_AVAILABLE. No Astra semantic search, indexing, remote publication or hosted CI was used.

## RH-B01 · Foundations

| Study | Status | Implementation and evidence |
|---|---|---|
| RH-S01 | IMPLEMENTED | `rhPowers.ts` reduces exact decimal and rational inputs before classifying negative bases. Positive-base derivatives use binary64. Graph Studies exposes both slices, a preset family, a logarithmic base scale and gaps at undefined samples. The positive-base 3D surface opens through Math3D’s native surface command. |
| RH-S02 | IMPLEMENTED | `rhPowers.ts` implements Arg in (−π, π], an upper negative-axis boundary and explicit logarithm sheets. The viewer can sweep the exponent at a fixed base or sample a base loop. The principal view masks cut crossings and the continuous view explicitly tracks the argument. |
| RH-S03 | PARTIAL | `rhDirichlet.ts` evaluates one record per integer with bounded phase. `rhStudy.ts` addresses rows by exact n and detects out-of-range selection. The viewer shares the table selection with the profile and Argand views, and sends exact data to Graph and recorded Curves. The separate viewers return to the original RH selection. Live bidirectional updates between native viewers remain open. |
| RH-S04 | PARTIAL | `rhDirichlet.ts` performs independent Neumaier accumulation for Re, Im and summed magnitudes. The selected term, predecessor and cancellation ratio are reported, including S₀. Finite sums are labeled separately from ζ. The worker discards superseded replies. Portable reports and native Projects preserve the exact state. The native Graph and Curves handoffs preserve the original probe. Live bidirectional updates between native viewers remain open. |

`packages/core/src/languageRHStudy.ts` registers the commands with the native session used by Kernel Lab. `renderer/src/studies/RHStudy.tsx` uses the common Studies dialog, profile plot and cancellable worker hook. Desktop and web share the renderer. The state and source hash retain exact literals, method, selected index, branch and phase settings. Browser storage, report replay and the native Project attachment preserve these fields.

`npm --prefix renderer test -- src/math/rhStudy.test.ts src/studies/studyGalleryModel.test.ts src/math/complexPlatformBaseline.test.ts` exited 0 with 24 tests passing across 3 files. Fixtures include real derivatives, cut boundaries, continued angles, conjugation, exact indices, compensated recurrence, the analytic ζ(2) tail comparison, cancellation and native command parity. The default complex tolerance is 1e-10. Recurrence and conjugation use 1e-14 and 1e-13 respectively. Additional application qualification is tracked below.

The foundations commit is `37a60f492`. `npm run test:projects:contracts` exited 0 with 566 named project tests and 105 additional regression tests, plus the portable mobile fixture type check. `npm run build:web` exited 0. The regular Playwright Graph config could not claim port 8787, so the RH browser run uses worktree-local preview port 4186.

## RH-B02 · Series and continuation

Started at `37a60f492`. `packages/core/src/rhZeta.ts` provides the three numerical methods. The shared viewer and native registry use them through `rhStudy.ts` and `languageRHStudy.ts`.

| Study | Status | Implementation and evidence |
|---|---|---|
| RH-S05 | IMPLEMENTED | For σ > 1, integrate x⁻σ from N to infinity for the absolute tail bound. A bounded integer search finds the first N meeting the requested absolute tolerance. The inspector separates that bound, a measured difference from native continuation and cancellation. The bound is NOT_APPLICABLE at σ ≤ 1 and its binary64 evaluation is not an interval enclosure. |
| RH-S06 | IMPLEMENTED | The viewer compares ordinary and alternating finite sums and reports the selected odd/even pair and its complex contribution. The accelerated profile applies the Euler transform to positive-base terms and compares 48 with 64 levels. The result is empirical. It supports 0.1 ≤ σ ≤ 16 and \|t\| ≤ 24. The stable prefactor uses expm1 and a half-angle identity. Division is refused when its magnitude is below 1e-8. |
| RH-S07 | IMPLEMENTED | Euler–Maclaurin uses the finite series to N−1, the integrated tail N^(1−s)/(s−1), the half-endpoint term and ten Bernoulli corrections. The periodic Bernoulli Fourier majorant integrated against the derivative gives an analytic truncation bound. Binary64 rounding and cancellation are outside that bound. The supported input box is −8 ≤ σ ≤ 16 and \|t\| ≤ 200, with magnitude-dependent work and an explicit budget. The box is an evaluation limit. The recorded fixture tolerance applies to the tested well-conditioned points. |

`npm --prefix renderer test -- src/math/rhStudy.test.ts src/math/rhZeta.test.ts` exited 0 with 8 tests across 2 files. The absolute tolerance is 1e-10 for ordinary eta and zeta fixtures. mpmath 1.3.0 at 50 decimal digits supplied independent complex reference values. A direct mpmath call at the eta denominator zero gave unstable digits, so that fixture uses the average of values at tₖ ± 1e-12 at 75 decimal digits. The test also checks conjugation, η/ζ overlap, the real-axis pole limit, cancellation before execution and work exhaustion. [DLMF §25.2](https://dlmf.nist.gov/25.2)

## RH-B03 · Complex domain and numerical zero candidates

Started at `bc9db2c71`. `packages/core/src/rhDomain.ts` reuses the controlled complex AST and arithmetic. `packages/core/src/rhHardy.ts` implements shifted right-half-plane Stirling log-gamma, Hardy Z and numerical bracket refinement. The renderer reuses the existing cyclic phase palette and profile plot through `RHDomainPlot.tsx` and `RHStudy.tsx`.

| Study | Status | Implementation and evidence |
|---|---|---|
| RH-S08 | PARTIAL | Controlled expressions, 33²/65²/129² grids, independent signed and magnitude scales, masking, keyboard grid selection, linked slices, zoom, exact-grid comparison and up to 512 additional samples in cells flagged for variation. Contour tools, linked 3D surfaces and Field Explorer handoff remain open. |
| RH-S09 | PARTIAL | Critical strip and line overlays, viewport presets, exact probes, coverage counts, ζ classifications, masked poles and optional numerical Hardy Z candidate markers at exact ordinates. The standard view offers center, width and height controls. Linked 3D surfaces and imported external candidates remain open. |
| RH-S10 | IMPLEMENTED | Log Γ uses eight Stirling corrections after shifting Re upward to at least 12, then recurrence through the right half-plane. The resulting continuous θ and the paired ζ, Z and leakage share exact t. Fixtures check t = 0, 3, 14 and 30 and conjugate symmetry. The native command is `M3DHardyZ`. [DLMF §5.11](https://dlmf.nist.gov/5.11) |
| RH-S11 | IMPLEMENTED | Bounded numerical sign-change scans report candidates, residual, bracket width, iterations and unavailable intervals. Explicitly no certified count. Tests cover two synthetic complex roots, a repeated real root, a pole, a singular derivative, exhausted budget and the first three positive Hardy Z candidates. Sign-change ordinates are within 1e-10 of mpmath references. A rigorous contour workflow was outside the delivered scope. [DLMF §25.10](https://dlmf.nist.gov/25.10) |

`npm --prefix renderer test -- src/math/rhStudy.test.ts src/math/rhZeta.test.ts src/math/rhDomain.test.ts` exited 0 with 12 tests passing across 3 files. An S08 fixture initially caught a mistaken AST property in the pole mask. It was corrected and the suite passed. `npm run typecheck:noemit` exited 0 on the foundations snapshot.

The first RH-B01 browser run reached the laboratory but timed out on a form locator. The test now uses the accessible combobox role. Chromium passed the rerun in 6.0 seconds on the B01 build, including the Guided and Full views, invalid selection, narrow display, exact literal persistence and report replay. The checked-in `playwright.rh.config.ts` uses preview port 4189 without the shared worker proxy.

## RH-B04 · Prime functions and functional equation

Started at `d9b117abe`. The native calculations are in `rhPrimes.ts` and `rhSymmetry.ts`. Graph and Notebook use them through the shared study and command modules.

| Study | Status | Implementation and evidence |
|---|---|---|
| RH-S12 | IMPLEMENTED | Bounded deterministic sieve, per-prime denominator checks and separate Neumaier sums of log factors. The viewer reports the exact prime and ordinal, finite product status, direct/log comparison and difference from the native ζ value where σ > 1. No exterior convergence or truncation certificate is assigned. |
| RH-S13 | IMPLEMENTED | Regular reflection combines factors in logarithmic form. ξ uses right-half-plane log-gamma and analytic values ½ at 0 and 1. Shared reflection paths are identified and excluded from the independent ξ residual. Tests include numerical conjugation, normalized and absolute residuals, and exclusions near singular factors. [DLMF §25.4](https://dlmf.nist.gov/25.4) |
| RH-S14 | IMPLEMENTED | Exact sieve counts and integer prime-power events feed right-continuous π, θ and ψ plots. Each event preserves its exact prime and exponent with left and right limits. The export retains these rows. The optional explicit-formula approximation remains outside this implementation. |

`npm --prefix renderer test -- src/math/rhStudy.test.ts src/math/rhZeta.test.ts src/math/rhDomain.test.ts src/math/rhPrimes.test.ts` exited 0 with 15 tests passing across 4 files. Euler-product fixtures compare direct and log methods to 13 decimal places. The independently evaluated ξ(0.4+3i) uses mpmath 1.3.0 at 50 decimal digits with an absolute tolerance of 1e-12. Prime-power events through 10 are independently enumerated in the fixture.

## RH-B05 · Evidence and Project handoff

Started at `0e6cf1b22`.

| Study | Status | Implementation and evidence |
|---|---|---|
| RH-S15 | IMPLEMENTED | Versioned report envelope with native provider/version, binary64 precision, source text, method, structural revision, build revision when available, elapsed worker time, evidence class and SHA-256 integrity check. Import recomputes from the retained exact inputs. Native command receipts identify the shared method. Vitest checks analytic and independent mpmath fixtures, excluding optional providers that were never run. |
| RH-S16 | PARTIAL | `rhManifest.ts` and `rhProject.ts` provide source-pinned local manifests, preset links, portable native Project packages, and attachment to a named Project. The common Project importer accepts a validated RH-only Project. Formal statuses describe the supplied fixture and Lean stays NOT_RUN. The external research repository is unavailable under the worktree-only scope, so a repository-backed theorem link and real Lean output remain blocked. |

Foundation follow-up adds the real exponent family, a positive-base surface command, fixed-sheet versus tracked cut crossing, step controls, exact Graph row and recorded Curves handoffs, and an arrow for the selected increment. Graph uses its standard row IDs and stores exact n in x. Curves receives (n, Re, Im) with the selected station. The return action restores the original RH probe. Graph limits transfers to 10,000 rows as required by its existing table contract. The unit test initially exposed that contract’s required row ID convention. The handoff now uses that convention, and the fixture passes.

`npm --prefix renderer test -- src/math/rhStudy.test.ts src/math/rhZeta.test.ts src/math/rhDomain.test.ts src/math/rhPrimes.test.ts src/projects/rhProject.test.ts src/core/mixedWorkspace.test.ts src/studies/studyProfile.test.ts` exited 0 with 30 tests passing across 7 files. `npm run test:graph2d:desktop:unit` exited 0 with 980 tests across 155 files. `npm run test:curves:v1:unit` exited 0 with 358 tests across 51 files. The Graph suite rewrote line endings in one snapshot, which was restored. The first combined browser run passed the foundational and domain/candidate journeys. It exposed a Project compatibility guard for an RH-only package, corrected in the Project import and navigation path.

### Local performance sample

`node scripts/rh-lab-qualification.mjs` exited 0 on Windows build 26200, Node 24.19.0, Intel i9-12900K with 24 logical CPUs and 137,167,683,584 bytes of system memory. Every row uses five warmups and 20 measurements on the native binary64 implementation. Serialized size is the UTF-8 output size and the heap column is the largest observed heap delta during an individual call under ordinary garbage collection. It is not a process memory limit. Pre-execution cancellation returned `cancelled`.

| Profile | p50 ms | p95 ms | Serialized bytes | Largest heap delta, bytes |
|---|---:|---:|---:|---:|
| Dirichlet 100 terms | 0.040 | 0.082 | 39,016 | 112,272 |
| Dirichlet 1,000 terms | 0.148 | 0.468 | 394,733 | 883,040 |
| Dirichlet 10,000 terms | 1.600 | 2.893 | 3,897,635 | 5,504,896 |
| ζ field 33 × 33 | 3.765 | 4.505 | 234,117 | 16,603,984 |
| ζ field 65 × 65 | 13.563 | 13.982 | 907,367 | 62,587,616 |
| ζ field 129 × 129 | 51.190 | 52.876 | 3,594,478 | 48,889,448 |

### Provider and formal evidence matrix

| Source | Status | Scope |
|---|---|---|
| Math3D native binary64 | PASS | Exercised S01–S14 with analytic fixtures, independent numerical references and explicit singular or unresolved statuses. |
| Python mpmath 1.3.0 | PASS, live fixed corpus | `node scripts/rh-lab-qualification.mjs --reference` ran all 14 studies locally against 200-bit mpmath or independent prime enumeration. Largest absolute difference 1.7341e-11, tolerance 1e-10. Additional η, Hardy θ and Z fixtures use 50 digits. The eta denominator root fixture uses the 75-digit side probes recorded above. |
| Wolfram and Sage | NOT_RUN | No real reference sessions were used. |
| Verified interval arithmetic | NOT_RUN | No provider supplied directed enclosures. |
| Lean | NOT_RUN | Local fixture statuses have no Lean build receipt. |
| Installed Windows, mobile devices, hosted CI | NOT_RUN | Separate acceptance categories. |

### Integration follow-up

The RH Laboratory now seeds an editable native command in Kernel Lab’s existing Notebook session, with a return link to the same selected study. The grid viewer can pin a comparison grid and rejects mismatched coordinates or resolution. The second Chromium run passed the Graph/Curves handoffs and the critical-domain journey. The RH-only Project reached the importer’s later document-choice path and exposed a second document-only check. That path now skips document selection when the Project has only an RH manifest.

## Final local qualification

| Revision | Scope |
|---|---|
| `37a60f492` | RH-S01–RH-S04 power and Dirichlet foundations |
| `bc9db2c71` | RH-S05–RH-S07 tails, eta and zeta continuation |
| `d9b117abe` | RH-S08–RH-S11 complex fields and critical-line candidates |
| `0e6cf1b22` | RH-S12–RH-S14 prime products, ξ symmetry and prime functions |
| `8bc22ca01` | RH-S15–RH-S16 evidence, Projects, and the local research handoff |
| `3016c709b` | Notebook parity, bounded field refinement, live reference corpus and RH-only Project reopening |

| Check | Result |
|---|---|
| Focused RH, mixed-workspace and profile Vitest suite | PASS, 30 tests in 7 files. |
| `npm run test:projects:contracts` | PASS, 568 named-project tests in 122 files and 105 regression tests in 18 files, plus the portable mobile fixture TypeScript check. |
| `npm run test:graph2d:desktop:unit` and `npm run test:curves:v1:unit` | PASS, 980 Graph tests and 358 Curves tests. |
| `npm run typecheck:noemit` | PASS, exit 0. |
| `npm run check:kernel:boundaries` | PASS, exit 0. The dependency check inspected 3,736 modules and 11,177 links in the earlier integration snapshot. |
| `npm run build:web` and `npm run build:core` | PASS, both exit 0. Vite emitted chunk-size and mixed-import notices. The exported filename suffix was then aligned to the standard Projects JSON picker. |
| `node node_modules/@playwright/test/cli.js test --config playwright.rh.config.ts` | PASS, 3 Chromium tests in 18.6 seconds. Verified narrow and full views, report replay, exact Graph/Curves and Notebook handoffs, grid comparison, cancellation, numerical candidates, and native Project import and cold reopen. |
| `node node_modules/@playwright/test/cli.js test --config playwright.config.ts tests/e2e/rhLaboratory.spec.ts --reporter=list --timeout 45000 --output test-results/rh-electron-pw` | PASS, 1 repo-built Electron 39.2.6 test in 9.0 seconds. A separate direct two-launch check also passed. The command sandbox blocked the renderer with exit code 49. The passing tests used an isolated worktree profile outside the command sandbox. |
| `node scripts/rh-lab-qualification.mjs --reference` | PASS, 14/14 selected probes with maximum absolute error 1.7341e-11 against the 200-bit reference. The script also records 53-bit timings at the same probe parameters for the native study workload and the reference point workload. |

Screenshots are local test artifacts. See `test-results/rh-laboratory/**/rh-laboratory-compact.png`, `test-results/rh-laboratory/**/rh-complex-domain.png` and `test-results/rh-electron-pw/**/rh-electron-reopen.png`. No generated logs or screenshots are committed.

The local integration is suitable for feature-branch review. Remaining scope includes live bidirectional links across separate Graph and Curves viewers, contour and Field Explorer handoffs, linked 3D views of the ζ domain, and wiring to an authorized external Proof Explorer source. Certified root enclosures, zero counts, installed-device acceptance, external Lean checks and optional Wolfram/Sage runs were not qualified. The feature branch remains based on the recorded starting revision. No push, merge, or Astra index changes were performed.

## Continuation from `d594b36ae`

The read-only MCP diagnostic confirmed `C:\Math3D-RH`, worktree `rh`, dedicated `rh.sqlite`, 5,887 files and exactly 20,003 chunks. A bounded call to Qwen Coder 1.5B responded, and `ollama ps` reported that model at 100% GPU. Its explanation incorrectly assigned certification to a numerical result. Executed tests and provider receipts supply the qualification evidence. Neither index was modified.

### RH-S11 and RH-S15 · Verified critical-line segments

`scripts/rh-certify-zeros.py` reproduces the six bundled intervals using Python-FLINT 0.8.0 and FLINT 3.3.1 at 128-bit working precision. It checks each indexed Arb zero against the exact decimal segment, then independently evaluates opposite Hardy Z signs and a strict derivative sign over the entire segment with ball arithmetic. Continuity and strict monotonicity certify existence and uniqueness on that critical-line segment. The receipt includes rational bounds and outward dyadic bounds for the endpoint values and derivative. It certifies neither the total count in an arbitrary scan interval nor a Lean theorem.

With the optional wheel on `PYTHONPATH`, `python scripts/rh-certify-zeros.py --check` exited 0 for all six receipts. The off-root test `--bounds 14 14.0001` exited 1. The focused zero, domain and Project suite passed 8 tests in 3 files. Notebook and the laboratory expose the checks alongside the binary64 candidate scan, and the report reader rejects forged enclosure claims even when the report checksum has been recalculated. [FLINT Dirichlet documentation](https://flintlib.org/doc/acb_dirichlet/index.html)

The authorized GitHub connection can read the external research repository. The pinned head's existing workflow runs returned failure, and the connector did not supply their job logs. Formal verification stays unverified. No private contents or identifiers from that repository are embedded in this branch.

## Integration review after the Arb continuation

The following matrix supersedes earlier open-item summaries. The earlier entries retain the results at their respective revisions.

| Study | Qualified scope | Remaining boundary |
|---|---|---|
| RH-S01 | Exact exponent literals across up to seven simultaneous curves. The native Mesh viewport displays the positive-base surface and maps picked vertices back to the original parameters. | The surface covers a bounded positive-base rectangle. Negative-base rational powers remain available in the discrete evaluations. |
| RH-S02 | Native exponent-plane height surface at a fixed complex base and logarithm sheet. The sheet-aware complex calculation also drives the original curves. | Zero, singularities and undefined phase retain the existing explicit domain rules. |
| RH-S03 | Term-modulus families at distinct exact σ values and common t. Both Graph series resolve the selected n from their bound source table and the recorded Curves path resolves exact source stations. | Links operate on transfer and return. Concurrently open viewers do not synchronize continuously. |
| RH-S04 | The same selection contract and σ controls apply to compensated partial sums. An interpolated or ambiguous Curves selection only offers restoration of the original probe. | The recorded polyline is discrete. Graph's existing transfer limit is 10,000 rows. |
| RH-S05 | Integral tail bound, finite sum, measured residual and cancellation diagnostics have separate meanings. | The bound applies at σ > 1 and excludes binary64 rounding. |
| RH-S06 | Ordinary and alternating sums, accelerated η, prefactor exclusion and independent complex fixtures. | The accelerated accuracy estimate is empirical within the documented input box. |
| RH-S07 | Native Euler–Maclaurin continuation, pole classification, analytic truncation bound, budget and reference fixtures. | General point evaluation uses binary64 within the documented input box. |
| RH-S08 | Linked scalar or phase grid, row profile, 3D surface and exact returned coordinates in Kernel Lab Fields. The Complex workspace accepts a controlled expression and unit-circle contour. | A saved RH Project regenerates the grid. The separate scientific scalar-field document importer has no RH dataset adapter. The contour handoff is one-way. Interactive changes of arithmetic precision are unavailable. |
| RH-S09 | The ζ grid drives the same surface and Fields views. Slices at fixed σ or fixed t share the original grid and exact probe. The region, slice direction, scalar component, overlay settings and surface visibility are in the study state. | Native candidate markers come from the numerical scan. Import of external candidate lists and storing the orbit camera pose remain open. |
| RH-S10 | Continuous θ, Hardy Z and leakage at the selected ordinate, with independent checks and symmetry fixtures. | Sampled signs cannot exclude an even-multiplicity zero. |
| RH-S11 | Binary64 sign-change candidates and six separate Arb enclosures. Exact rational bounds determine which complete receipts are shown. | No arbitrary region count, general rectangle zero isolation or certified zero-free region. Synthetic complex refinement fixtures and rigorous line enclosures have different scopes. |
| RH-S12 | Exact prime selection and finite direct/log products checked independently. | The infinite product identity is restricted to σ > 1. |
| RH-S13 | Paired coordinates, ξ limits, scaled and absolute numerical residuals, and exclusion of circular cross-checks. | Ill-conditioned and shared-reflection evaluations retain their qualifications. |
| RH-S14 | Exact prime and prime-power events, right-continuous step profiles, small independent sieve and export. | The optional finite explicit-formula approximation is unimplemented. |
| RH-S15 | Native commands, worker output, Project replay, independent mpmath samples and pinned FLINT receipts. Receipt export and import check the bundled evidence. | General native rounding-error enclosures are unavailable. Optional Wolfram and Sage sessions are NOT_RUN. |
| RH-S16 | Versioned reference imports bind a registry chapter, volume, commit, Lean file and chapter-certificate hashes. Project and Notebook handoffs retain this locator. Existing preset links reopen the corresponding Math3D study. | An imported locator supplies no formal verification of the experiment. No external-site change, per-declaration theorem binding, or fresh Lean execution was made. |

### External Proof Explorer evidence

`scripts/rh-proof-reference.py` reads pinned Git blobs from an authorized checkout. It checks the registry's source and certificate paths, the source SHA-256, two archived compilation logs, two archived kernel replay logs, exit statuses and per-declaration axiom lists. Its JSON output contains only the locator and hashes. Use **Open study file** to bind that JSON to the current experiment and **Export handoff** or **Save Project** to retain it.

The read-only connector supplied the pinned zero-symmetry chapter from volume II. Both archived tracks reported successful compilation and module kernel replay. The source and four logs matched their recorded SHA-256 digests. Both compile logs matched all 16 declaration axiom lists. The union was `Classical.choice`, `Quot.sound` and `propext`. The two replay logs were empty, as recorded with exit status 0. Passing the actual bytes and the selected registry entry to the exporter reproduced the locator, and changing one compile log was rejected. The locator is held locally in `test-results/rh-verification/proof-explorer-reference.json`. Only the locator and hashes are retained locally.

These are archival results for the chapter's implemented scope. The pinned head's existing failed workflows are a separate observation. Local Lean execution remains NOT_RUN and the RH experiment remains formally unverified. The dedicated MCP diagnostic again reported 20,003 chunks in the RH index. Local Qwen Coder 1.5B reviewed a 28-line viewport excerpt and Ollama reported 100% GPU for the loaded model. No model output supplies mathematical evidence.

### Local qualification of the continuation

| Command or fixture | Observed result |
|---|---|
| Focused renderer Vitest covering RH math, enclosures, surface transfer, Project, mixed workspace and profiles | 37 passed in 9 files. Tests include original source-vertex coordinates, a ζ pole between lattice points, phase discontinuities, fixed-real and fixed-imaginary slices, changed Graph and Curves selections, and enclosure tampering. |
| `npm run test:projects:contracts` | 569 named-project tests and 105 regression tests passed. Portable mobile fixture typecheck passed. |
| `npm run test:graph2d:desktop:unit` and `npm run test:curves:v1:unit` | 980 Graph tests and 358 Curves tests passed. |
| `node scripts/rh-lab-qualification.mjs --reference` | All 14 reference probes passed. Maximum absolute difference 1.73407954662252e-11 against 200-bit mpmath or exact prime enumeration, tolerance 1e-10. |
| `node scripts/rh-lab-qualification.mjs` | Six 20-run native profiles and pre-execution cancellation passed on the hardware recorded above. The 129 × 129 ζ field took 57.300 ms p50 and 61.387 ms p95, produced 3,594,543 serialized bytes and had a maximum observed heap change of 48,709,200 bytes. Full output is in `test-results/rh-reviewed-performance.log`. |
| `python scripts/rh-certify-zeros.py --check` and `--bounds 14 14.0001` | Six verified receipts reproduced with pinned FLINT. The off-root segment exited 1. Mutating a returned receipt leaves the trusted catalog intact. Export refuses a changed receipt, and import still recognizes the original numerical S11 report schema. |
| `npm run typecheck:noemit` | All four project configurations passed. A focused renderer typecheck also passed for the final surface color and lighting changes. |
| `npm run check:kernel:boundaries` | Passed on 3,744 modules and 11,204 dependencies. |
| `npm run build:web` and `npm run build:core` | Both production builds passed. Vite emitted chunk-size and mixed-import notices. |
| `node node_modules/@playwright/test/cli.js test --config playwright.rh.config.ts` | Six Chromium journeys passed in 28.5 seconds. The reviewed run used `RH_PROOF_REFERENCE` pointing to the actual verified chapter locator. It exercised the saved chapter link, original Graph/Curves and Notebook handoffs, the separate candidate and enclosure tables, exact picking in the orbiting viewport, Fields round-trip, native contour launch and critical-strip Project cold reopen with its zoom and fixed-real slice. |
| `node node_modules/@playwright/test/cli.js test --config playwright.config.ts tests/e2e/rhLaboratory.spec.ts --reporter=list --timeout 45000 --output test-results/rh-electron-pw` | One repo-built Electron journey passed in 8.9 seconds. Two launches with an isolated profile retained n = 11, σ = 1/2 and the simultaneous family 1/2, 7/4. |

The first Chromium run exposed the 3D toggle resetting on return from Fields. Surface visibility now travels with the exact source selection and persists in a saved Project. The shaded surface is captured in `rh-native-surface.png`. Screenshots from the passing runs are under `test-results/rh-laboratory` and `test-results/rh-electron-pw`.

| Local revision | Change |
|---|---|
| `4df87caaf` | Reproducible Arb receipts and their separate critical-line evidence table. |
| `196595804` | Proof Explorer archive reader and Project chapter reference contract. |
| `9e58a3aaa` | Exact families, returned native selections, both slice directions and enclosure replay checks. |
| `6b7a857ec` | Native height surfaces, Field Explorer UI, contour handoff, external source links and browser/desktop acceptance. |
| `60dcd5f6f` | Signed scalar colors, cyclic phase colors, directional lighting and a rendered surface screenshot. |

**Integration recommendation.** Review the local branch for the qualified native and archival workflows above. All seven original commits through `d594b36ae` remain in its ancestry. The separate scientific-field document adapter, continuous cross-view synchronization, independent adjustable-precision grid evaluation and per-declaration Lean integration remain open. Guided and Full layouts are tested at desktop and narrow browser widths. Arbitrary pane arrangement and camera-pose persistence have no acceptance receipt. Installed Windows, physical mobile devices and new hosted CI runs remain NOT_RUN.
