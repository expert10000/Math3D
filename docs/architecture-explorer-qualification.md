# Math3D Architecture Explorer — MK-ARCH-11–12 acceptance

Scope: Architecture Explorer in the existing desktop/web renderer. The mathematical kernel, application kernel and broker remain separate. This does not introduce a new application schema or imply new provider availability.

Baseline: main `71e7a76177258c051ea1ce8bc3ab0141085f29e6`. The two implementation commits were developed against this baseline; CI records its own exact checked-out SHA and PR head SHA, so local test evidence must not be attributed to an untested later merge.

## Scientific acceptance and reproducibility

| Gate | Implementation / test | Observed local result or required evidence |
| --- | --- | --- |
| 11-A | Reviewed handbook routes and offline definitions; unknown topics have no arbitrary link | Unit PASS |
| 11-B | Versioned Atlas source, surface ID, validated parameters, probe, metric | Unit PASS; real browser launch gate added |
| 11-C | Original typed workflow result, native grid, source, comparison and immutable snapshot in a Workbook resource | Integration PASS; independent package reopen, hash mismatch and revision states |
| 11-D | Native computation with no external CAS; no discovery on inspection | Unit PASS; real offline browser gate added |
| 11-E | Torus, sphere, native intrinsic Laplace–Beltrami, retained exact roots example | Scientific comparison and Project-package integration PASS |
| 12-A | Full typecheck, source build, Playwright browser and Electron | Required pinned source CI; 80 local regression tests passed |
| 12-B | Windows installer, upgrade, cold reopen, runtime recovery | Deferred to installed-candidate E8; not covered by source-built acceptance |
| 12-C | Exact result, inputs, provider identity, revision and comparison embedded in Project resource | Integration PASS |
| 12-D | Explicit native-only fallback, offline Atlas and absent optional providers | Regression PASS; browser scenario added |
| 12-E | Keyboard, deep links, accessible targets and responsive layout | Tests authored; visual inspection at light/dark, wide/narrow and actual application runtime still required |
| 12-F | Revision-bound evidence, source/installed distinction and pending outcomes | Qualification workflow and matrix added; release gate open |

## Commands

The complete test selection is version-controlled in [Architecture Explorer Qualification](../.github/workflows/architecture-explorer-qualification.yml). Reproduce on a clean source checkout:

1. `npm ci`, `npm --prefix renderer ci`, `npm run ensure:electron`, `npx playwright install chromium`.
2. Run the workflow's 17-file renderer selection. Local result: 17 files, 80 tests, all passed.
3. `npm run typecheck:noemit` and `npm run build:core`.
4. `npx playwright test --config playwright.web.config.ts architecture-explorer-browser.spec.ts`.
5. `npx playwright test tests/e2e/architecture-explorer-desktop.spec.ts`.

Focused TypeScript checks of the changed renderer/core modules and both architecture E2E specs passed. The full local typecheck was stopped without a result while the browser tests were running; the full source-build and full-typecheck gates still require CI. Playwright test discovery lists six browser scenarios and one Electron scenario; discovery alone is not execution evidence. Review test outputs and the workflow artifact `architecture-source-evidence-<run-id>`: identity.json, vitest.json, browser.json, desktop-source.json, build identity and failure diagnostics. A missing report is not a pass. Review the build identity and checked-out SHA before approving the tested revision; rerun after merge.

## Platform and release boundaries

| Host | Intended support | Required qualification |
| --- | --- | --- |
| Windows source-built Electron | Architecture, Theory, Atlas sampler, Workbook | Windows qualification workflow; native result and cold relaunch |
| Web renderer preview | Same native capabilities where registered; no implied desktop-only providers | Full production build plus browser acceptance with offline native run |
| Deployed web application | Versioned Atlas links to public web host | Actual deployed revision and an end-to-end external-link smoke test |
| Installed Windows app | Same feature surface where packaged | E8: signed installer identity and actual install/upgrade/recovery; separate evidence |
| Linux desktop | Shared renderer; no installed evidence yet | Source build/Electron and actual packaging validation |
| Android, CLI, scientific API | Not newly exposed by this renderer integration | Deferred, host-specific contracts and qualification |
| Optional Sage/Wolfram/Python/CGAL/VTK | Only currently registered observed capabilities | Independent provider tests, actual availability and version; not implied by native pass |

## Manual installed-app acceptance (E8)

1. Record installer SHA-256, signing status, source SHA, build and Windows version. Install on a clean profile. Do not reuse the source Electron executable.
2. Open Kernel → Architecture → native surface capability; navigate to Theory & Atlas. Verify keyboard activation and focus; inspect 1440 × 900 and a narrow supported window in light and dark modes. Record screenshots rather than assuming CSS tests guarantee legibility.
3. Load a version-1 torus Atlas reference (R=2.4, r=0.6, u=1, v=2, H), explicitly compute a 9×9 map and capture Workbook. Run the sphere intrinsic example. Inspect actual comparison data and limitations; disable optional providers and repeat native-only.
4. Adopt each Workbook into a Project using the existing Projects action; save the project package. Exit the app, relaunch, and open the saved package from a fresh workspace. Confirm identical receipt, source, values and evidence; stale revision must not be promoted to a new pass.
5. Upgrade an older supported installed candidate with the saved project and repeat. Test recovery from missing optional provider and an unavailable public Atlas; the local native path must remain usable. Record application and installer outcomes independently.

## Local development-renderer browser observations

The initial six-scenario headless Chromium run passed navigation/URL recovery, narrow navigation, implementation/dependency/matrix inspection, and narrow Theory/native intrinsic execution (4/6). The roots example executed, compared and retained successfully but Chromium crashed during reload. Atlas parameter selectors were corrected (`R` versus `r`, and the option text in an implicit Grid label). The isolated rerun passed the Atlas handoff, parameter checks, offline native grid calculation, analytical comparison and assertion of the newly persisted Workbook receipt with its original parameter/probe/metric values, but Chromium again crashed during page reload. Thus neither scientific Workbook/Evidence browser recovery scenario is a completed E2E pass in this environment. No claim is made about the cause of the renderer-process crash. The native Project-package independent reopen tests remain PASS; they do not substitute for the browser recovery gate. Both failures must be retested using the pinned full production build on CI; investigate if they recur.

No installed, signed, deployed or cross-provider result is claimed by this checkpoint. The architecture qualification workflow is deliberately a source-built gate.
