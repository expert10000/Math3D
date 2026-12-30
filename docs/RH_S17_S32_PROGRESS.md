# RH Laboratory S17–S32 progress

Local development on `feature/rh-complex-analysis-s17-s32` in `C:\Math3D-RH` started from `5fe800332`, the merge of PR #294. The [S01–S16 ledger](RH_COMPLEX_ANALYSIS_PROGRESS.md) retains the original qualifications and evidence. This branch does not modify the external research repository or the shared Journey host.

## Milestones

| Commit | Scope |
|---|---|
| `38e320fbc` | Python-FLINT rectangle verifier and four reproducible bounded counts. |
| `3cb0f819c` | Exact declaration locator and per-track archived axiom metadata. |
| `d0dc7357a` | Local mpmath probe with 24, 50, 80 or 120 output digits. |
| `83fc21727` | Native scenes and surfaces, exact probe links, Project view state, contour and evidence panels, and regressions. |

## Acceptance matrix

| Study | Implemented | Remaining |
|---|---|---|
| RH-S17 | Three prepared scenes start in the RH Laboratory with exact presets for a complex power sheet, the first critical-line neighborhood and compensated sums. Guided, Full and Native surface modes use the existing study dialog and Mesh viewport. | Registration in HC's shared Native Journey host is open. The RH entry points are local to the Laboratory. |
| RH-S18 | Graph and Curves each expose a live exact index control. Native selections feed the same control and transfer back with source table or station identity checked. The native Dirichlet family mesh uses original integer stations and exact family inputs. Field, profile and native surface share complex sample coordinates. | The three native peer viewers still lack a single concurrent session that broadcasts every pick across all viewers. |
| RH-S19 | Surface pose travels through RH and Fields and survives native Project serialization. Pose and display mode do not change the numerical revision. | Arbitrary pane arrangement and camera poses for independent Graph and Curves workspaces are open. |
| RH-S20 | Local mpmath evaluates exact rational or decimal ζ points at an adjustable precision. The RH panel imports the numerical artifact, selects the exact coordinate and compares it after binary64 conversion. | Interactive arbitrary-precision evaluation of a full grid and an in-app provider runner are open. Imported files supply declared provenance. |
| RH-S21 | The same bounded RH grid drives both Field Explorer and the Laboratory. Midpoint picks show an empirical complex interpolation deviation, masked corners and budget exhaustion. | The existing refinement remains a single midpoint pass with at most 512 additional points. It does not bound approximation or floating-point error. Full scientific scalar-field document packaging remains open. |
| RH-S22 | The native Complex workspace returns the edited, bounded polyline and function to the Contour Inspector. The RH Project retains the path and expression. | General source refresh across independent contour documents and direct reverse transfer from other contour producers are open. |
| RH-S23 | Composite midpoint approximations for accepted functions and polylines. The square presets compare an entire polynomial with a pole example and explain the applicable Cauchy hypotheses. | Observed quadrature differences provide no error enclosure. General analytic-domain verification remains open. |
| RH-S24 | The local Arb tool covers the rectangular boundary by convex complex image boxes avoiding zero. A rational polygon homotopic to the image contour gives the exact winding. Adding the known pole count gives zeros with multiplicity. | Runtime certification uses the local CLI. The viewer displays the bundled receipts only. |
| RH-S25 | Arb establishes one zero with multiplicity in each of two selected rectangles, one near the first positive critical-line zero and one around the first trivial zero. | Automatic subdivision of arbitrary regions into isolating rectangles remains open. |
| RH-S26 | Arb establishes zero zeros in a small pole-free rectangle below the first enclosure, and zero zeros with one pole in a different rectangle around 1. | Regions not covered by a reproduced count have no zero-free guarantee from this study. |
| RH-S27 | Bounded candidate JSON preserves exact literals and a declared source. Duplicate locations and malformed rows are rejected. Numerical residuals and strip markers are derived independently of the import. | Dataset-specific adapters and independent authentication of candidate provenance are open. |
| RH-S28 | A bounded positive-ordinate Gram-point solver reports numerical θ residual, Hardy Z and leakage. Its selected point drives the existing Hardy study. | Certified Gram intervals and a systematic Gram-law counterexample survey remain open. |
| RH-S29 | The existing prime profile compares half-jump ψ with a finite explicit-formula sum of up to six conjugate pairs and reports their difference. | No explicit-formula tail bound or extended zero catalog is used. |
| RH-S30 | The ξ inspector exposes its factors, reflection coordinates, both completed values and a residual when paths are independent. | The factor routines retain the documented binary64 domains and do not supply general Gamma continuation or interval error bounds. |
| RH-S31 | A read-only pinned exporter can bind a named declaration after checking archive hashes, compile and kernel replay receipts and exact per-track axioms. The Project preserves the locator. | Local Lean stays `NOT_RUN`. The external declaration option was exercised with a synthetic archive. Experiment-level formal status stays unverified. |
| RH-S32 | Local software and mathematical evidence are tracked below. | Installed devices, fresh Lean replay and integration acceptance for the shared Native Journey host remain open. |

## Verification

- The four fixed rectangle counts reproduced with Python-FLINT 0.8.0 and FLINT 3.3.1. The first enclosure also reproduced at 192 bits. The verifier withheld a count for a boundary through the pole and a boundary through the first critical-line zero. The six original Arb line receipts reproduced byte for byte.
- Local mpmath compared ζ(2) with π²/6 at 24, 50 and 80 output digits and independently located the first positive zero inside the rectangular enclosure. Its 60-digit Gram, Hardy Z, explicit-formula and ξ fixtures were compared to the corresponding Math3D values.
- The declaration exporter passed a synthetic test with both archive tracks and rejected a changed compile log. The previous chapter locator was used unchanged in Chromium.
- The final focused numerical, Project and transfer suite passed 28 tests across seven files in 15.07 seconds. The Project harness passed 570 named contracts and 105 regressions, plus the portable mobile fixture check.
- Both native profile regression suites passed on the committed application source, with 985 Graph tests and 358 Curves tests. The full four-configuration TypeScript check passed before the final Dirichlet surface increment, and the renderer TypeScript check passed on the committed application source.
- The committed source passed both production builds. All nine Chromium journeys passed in 42.9 seconds. They covered prepared scenes, saved camera, exact Graph and Curves selection, contour return, imported approximate evidence, and exact station transfer from Graph to the native Dirichlet surface. Both Electron workflows passed in 56.3 seconds on the same source, including native Field Explorer package transfer and exact Project reopening into the Dirichlet surface.
- The repository dependency boundary check passed on 3,775 modules and 11,306 dependencies.

The local providers can be rerun independently of the app.

```powershell
python scripts/rh-precision-probe.py --digits 80 1/2 141/10 > rh-point.json
python scripts/rh-rectangle-evidence.py --check
python scripts/rh-rectangle-evidence.py --bits 192 --bounds .499 .501 14.133 14.136
```

In the Zeta or Critical strip study, **Open study file** imports the point JSON. To inspect an archived declaration, give the existing `rh-proof-reference.py` exporter an authorized local checkout, a pinned revision and `--declaration` with the exact archived name. It reads Git blobs in the checkout.

### MCP and run measurements

The local MCP diagnostic confirmed `C:\Math3D-RH`, worktree `rh`, dedicated `rh.sqlite`, 5,887 files and 20,003 chunks. An initial incremental call processed 30 files and reused 135 embeddings. A five-result semantic search located related RH, Gallery and Project material. Qwen Coder 1.5B reviewed bounded RH excerpts about view-state compatibility and contour coverage. Independent checks and provider receipts supply the acceptance evidence. After the code commits, a second bounded pass processed 35 files with 303 reused and 30 new embeddings. The dedicated index then reported 5,903 files and 20,045 chunks. Tool responses did not include token counts.

The baseline and MCP work started at approximately 22:12 UTC on 2026-12-30. The final Electron workflows finished at about 22:44 UTC, approximately 32 minutes into the work. The local numerical runs targeted new fixtures and receipt reproduction.

## Dedicated RH workspace · RH-UI01 through RH-UI12

The Complex Analysis toolstrip opens RH Laboratory in the application's main viewer. Graph Studies keeps the original dialog. The topic tree contains all fourteen mathematical studies, with direct toolstrip entries for Zeta, Critical Strip, Hardy Z, Zeros, Euler Product, Xi and Prime Distribution. The resizable navigator, viewer and numerical inspector share one study state.

Single, split and quad layouts present the available landscape, domain, slice, source rows, comparison and evidence for the selected study. A surface vertex, domain point or profile sample updates the common probe. Guided opens the theory reader, Full exposes parameter editing, and Native returns to the viewer. The Project manifest retains exact mathematical literals, field viewport, camera, selected primary pane, pane count and both panel widths. Existing Projects without workspace layout data still open in the original guided workflow.

Three KaTeX lessons include definitions, derivations, worked examples and links into their native studies. The Research Library accepts user-authorized pinned chapter and declaration files and keeps a local shelf of imported locators. A chapter link continues to carry the experiment's unverified formal status and local Lean status `NOT_RUN`. The workspace exposes the existing S20–S32 numerical and evidence panels, including contour inspection, imported point and candidate evidence, Gram points, finite explicit sums and functional-equation factors.

**HC integration handoff.** The two shared insertion points are the Complex Analysis toolstrip and the existing `module-workspace` viewer switch in `renderer/src/App.tsx`. HC retains shared Journey-host ownership. Direct delivery to the HC integration thread returned “already has an active writer.” Cross-branch HC acceptance remains open. The synchronized panes in the RH workspace and selection handoffs to standalone workspaces have separate scope. Concurrent broadcasts across independently open Graph, Curves and Mesh sessions remain open.

**Visual qualification.** Review of the first captures led to a Z-up camera and reference grid for native landscapes, bounded quad rows, and a shorter three-panel layout at 900px height. The split capture shows the critical-strip landscape alongside phase coloring. The quad capture also shows the selected slice and sample table. Panels scroll independently to expose numerical detail.

[1920 × 1080 split workspace](evidence/rh-ui/workspace-1920x1080.png) · [1440 × 900 quad workspace](evidence/rh-ui/workspace-1440x900.png)

Application revision `f19c831d8` passed both production builds and the renderer TypeScript check. Ten Chromium journeys passed in 44.9 seconds, including the complete route from the Complex Analysis toolstrip through Project reopening, verified chapter import, keyboard resizing and the Field Explorer round-trip. Both Electron journeys passed in 13.3 seconds. The focused numerical, surface and Project suite passed 19 tests. The expanded Project suite separately passed all five tests, including malformed layout rejection. Both final screenshot files were opened for visual review and their native pixel dimensions were checked. The dedicated RH MCP and local Qwen reviewed a bounded pane-resizing excerpt. The MCP returned no token counts.
