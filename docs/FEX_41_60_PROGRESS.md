# Field Explorer FEX-41–60 progress

The local branch `astra/field-explorer-fex41-60` started from the clean
FEX-29–40 integration branch and fast-forwarded to main `5fe800332`.
That baseline includes PR #293 and the RH Laboratory from PR #294.

The audit used the [professional roadmap](field-explorer-professional.md),
the [SCI roadmap](scientific-field-explorer-roadmap.md), the
[GF convergence roadmap](graph-field-explorer-convergence-roadmap-2026-11-03.md),
the [independent FE-ST catalogue](field-explorer-scientific-studies.md) and
the [RH delivery record](RH_COMPLEX_ANALYSIS_PROGRESS.md). Existing SCI and
GF implementations supply the numerical backends and Project contracts.

| Milestone | Baseline capability and continuation |
| --- | --- |
| FEX-41 | Field-only receiving adapter stages a physical probe. The host can recheck the document and exact baseline before publishing. The HC integration branch owns asynchronous activation. |
| FEX-42 | Guided, Full and Native change presentation. Live mode switching preserves the scientific document and local panel preferences. |
| FEX-43 | The Project already stores the orbit, clip box and slice viewport. Same-preset camera updates now apply in the mounted viewer. |
| FEX-44 | Split and quad use independent slice cameras and a shared physical probe. The optional camera link retains the independent 3D orbit. The mode round-trip regression checks the exact map viewports. |
| FEX-45 | The native canvas picks a physical point on a named slice plane. Verified fields snap to the bounded lattice inside the clip. Compatible axis units support probe-to-probe distance. |
| FEX-46 | SCI-05 already provides adaptive RK45 and RK4 step doubling, normalized field lines, time trajectories, local error estimates, work caps and cancellation. Reuse the solver and test against a manufactured orbit. |
| FEX-47 | SCI-08 already provides bounded critical-point search, residuals, numerical Jacobians, eigenvalues, classification and Project publication. Retain the solver and test the phase-space study. |
| FEX-48 | SCI-06 already provides divergence, curl, Jacobian and gradient and Laplacian of speed. Verified finite-difference stencils expose their source and unavailable samples. |
| FEX-49 | GF-10–12 already handle physical circulation and flux. Direct evaluation now rejects a changed selection generation before sampling. Scientific-bundle flux remains unavailable in this specific integral tool. |
| FEX-50 | The divergence and Stokes study now reports paired coarse/fine residuals and numerical spread, with masked coarse samples making the comparison inconclusive. |
| FEX-51 | The analytic solid-body vortex supplies an independent orbit, period and vorticity reference alongside the existing measured and synthetic bundles. |
| FEX-52 | Analytic electric drift and magnetic direction studies use explicit maps between EM quantities and the viewer's velocity contract. |
| FEX-53 | The native Lorenz document and trajectory/equilibrium tools use independent divergence and equilibrium references. |
| FEX-54 | Gaussian temperature snapshots show the physical transport velocity associated with diffusion, with separate temperature and flux readings at the probe. |
| FEX-55 | GF-27–29 supply verified frames, interpolation, pathlines and streaklines. The receiver restores stored RK4 vertices at the original times and carries the viewport across frame selection. |
| FEX-56 | SCI-09 and GF-36 support indexed isosurfaces, Mesh promotion and verified source reopen. The handoff checks the actual promoted buffers and recalculates boundary and topology evidence. |
| FEX-57 | The receiving boundary now checks the RH manifest, geometry and mask counts, then restores exact input literals. RH owns evaluation and grid generation. |
| FEX-58 | Graph profiles, Curves, Mesh and the scientific Volume viewer use typed sources. Scalar and complex Volume views can reverify in place and withhold a failed transfer. |
| FEX-59 | Existing evidence includes Workbook, result cards and portable replay. Add the refinement and coverage evidence to exports and verify stale-result withholding. |
| FEX-60 | Consolidate local numerical, browser and native acceptance and report resource measurements and untested environments. |

## Local record

- The local work and qualification ran from approximately 23:11 to 23:50
  CET on 30 December 2026, about 39 minutes.
- The dedicated MCP reported `C:\Math3D-FieldExplorer`, worktree
  `field-explorer` and database `C:\Math3D-Hybrid\data\field-explorer.sqlite`.
  Following the main update, the incremental refresh processed 84 files with
  zero errors and reported 5,923 files and 20,095 chunks. Semantic search and
  bounded Qwen 7B review informed the lifecycle audit. The original workspace
  spread already preserved camera values, while its mode effect overwrote
  layout and comparison. Current source inspection resolved that distinction.
  Two later incremental refreshes processed 28 and six files without errors,
  yielding 5,931 files and 20,106 chunks. Two semantic searches and two bounded
  Qwen 7B reviews were advisory. Token counters were unavailable.
- The initial FEX-41–45 unit gate passed 15 tests across four files. The
  integrals, evidence, trajectories, differential and stability gate passed
  43 tests across seven files, including cubic midpoint references and a
  deliberately singular coarse stencil.
- The integrated scientific unit run passed 202 tests across 39 files.
  The handoff run passed 22 tests across seven files and included source-linked
  indexed Mesh recovery, temporal Curves, RH masking and vector-to-Volume probes.
- An independent local SymPy evaluation confirmed the Gaussian heat equation
  and conservative transport identity, vortex curl, Lorenz divergence and the
  exact centered-difference correction for the cubic test field.
- Chromium passed both RH receiving and cold Project restore scenarios.
  The HC activation harness passed its Field Explorer case against the new
  adapter, covering physical coordinates, cancellation and source revalidation.
  The final adapter also typechecked against HC's actual interface.
- Desktop and mobile no-emit checks passed. The consolidated renderer and
  scientific regression run passed 211 tests in 42 files after the legacy
  probe fix. The committed production build at `e814cd88a` passed. Vite retained
  its bundle-size and browser-data notices.
- All four Polish-locale Field Explorer browser cases passed on the committed
  build. The 32 MiB browser fixture took 3.16 seconds to open and interact with
  quad views, with a sampled JS heap peak of 60.3 MB excluding separate buffers.
  The Electron temporal reduction took 0.72 seconds against the CPU reference
  with 32 MiB retained and a renderer peak working set of 601,204 KiB.
- The final Windows Electron run passed all seven cases in 1.9 minutes. It
  covered fresh-profile Project imports, indexed Mesh recovery, temporal
  Curves, scalar Volume reverification, exact Graph return and Workbook
  transfer, a 3D ray probe and persistent clip and camera state. Earlier
  failures exposed an absent optional key in legacy checkpoints and a hidden
  Workspace tools menu in the test. The consolidated rerun used both fixes.
- Acceptance logs and Playwright artifacts are under `output/fex41-60-*` and
  `test-results/fex41-60-*` in the local worktree.

| Commit | Scope |
| --- | --- |
| `3889d0022`, `f706019ac` | Exact generation guards and two-resolution theorem and report evidence. |
| `448e609bc` | Exact saved pathline vertices and viewport transfer across frames. |
| `33742d4cb` | RH field receiver and invalid-mask and exact-literal regressions. |
| `d6dc0ee27` | Mesh buffer quality and in-place scientific Volume reverification. |
| `409f45647` | Analytic studies and independent reference tests. |
| `69b67824e` | Native workspace presentation, legacy checkpoint-safe picking, measured 3D probes and study controls. |
| `e814cd88a` | HC-compatible staging, stale study-reference withholding and fixed-RK4 selection guard. |
| `557698837` | Current Workspace menu and compact Inspector acceptance for the native Field-to-Graph Workbook journey. |

## Release boundaries

- HC owns application-wide Journey host mounting. The Field Explorer adapter
  exposes a staging and key contract exercised against that host.
- RH grids are received inside the existing native Fields route. The separate
  finite-only scientific bundle format still has no portable masked-RH adapter.
- Heat snapshots display a temperature reference at the exact probe and the
  corresponding velocity field. A rendered scalar-temperature volume is a
  separate capability.
- Local platform acceptance used Windows Electron and Chromium. ADB reported
  no attached physical device. This milestone records no new Linux or
  physical-device measurements.
