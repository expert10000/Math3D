# Mathematical execution

[Math3D Language 1 preview and compatibility results](language/README.md)

After root and renderer npm ci, run `npm run build:math` and `npm run math:bench -- 100` on an idle host. Archive mk-benchmark.json and mk-benchmark.csv alongside the Git SHA. Repeat in fresh processes for independent first-call observations. CI uses five warm trials per fixture.

Schema math3d.benchmark/1 records a fixed corpus (seed 0, no random sampling), analytic references, absolute tolerances, backend version, input bytes, host process peak RSS and per-fixture wall time in ms. firstMs includes first invocation in this process, excludes Node startup and can share earlier initialization. Warm trials include routing and validation for F08 operations. Median uses midpoint, p95 uses nearest rank. Failures withhold timing summaries. Negative tests time expected rejection. Geometry and topology call Native directly. The benchmark API accepts an explicitly selected provider, inventory and bridge for external experiments. Worker launch is included per call and worker RSS is excluded. Shared normalization means agreement alone cannot establish independence.

## Journeys v1

Run these commands from the repository root after building.

```sh
node output/math/journey.cjs differentiate "x^3 - 3*x + 1"
node output/math/journey.cjs run tools/math/algebra.math > receipt.json
node output/math/journey.cjs replay receipt.json
node output/math/journey.cjs run tools/math/torus.json
```

The CLI discovers local runtimes from the same bounded workers as Electron. The typed API in renderer/src/kernel/mathJourney.ts accepts discovered inventory, a MathBridge for external jobs, AbortSignal, current source hash callback and optional replay manifest. The same validator accepts the JSON examples in this directory. A revision, real or positive x domain, explicit pinned policy without fallback, ordered steps and named outputs form a journey. A step takes one input. Only earlier identifiers are legal. Work is capped at 32 steps and cancellation is cooperative between synchronous calls.

Use `let f = x^2-1` or `define f = x^2-1` for Q[x]. Write `id = command source` for differentiate, evaluate (exact polynomial normalization), integrate (zero constant), solve (distinct rational roots), quadrature ([0,1]), plot, verify and show. The command `K = atlas 3,1` runs the full Surface Atlas study with editable R,r, three mesh levels and independent qualification. The original command `K = curvature torus` calls the Native two-jet geometry kernel at (0,0) with R=4 and r=2. Verify requires a successful independent check. Plot exports an SVG path. No scripts or dynamic calls are accepted.

Receipts retain the definition, result links, checks, F08 jobs and a replay manifest. Replay recomputes and compares source, engine version, comparison provider and per-step result hashes including verdict. Exact hash matching can flag floating-point differences between hosts even when the analytic tolerance passes. Hashes detect changes and do not authenticate authors.

## Interactive use

Open Architecture Explorer and choose **Theorem graph** to navigate five mathematical justifications and their prerequisites. Use **Journey builder** to start with Algebra or Torus, enter DSL or paste a JSON definition. Select an engine, apply the current runtime restrictions, and add named outputs using earlier steps. Structured edits switch the editor to JSON. Run, inspect job evidence and export the definition or complete receipt. Save stores one local definition with its last manifest. Reopen and replay regenerate the results. Editing invalidates prior evidence. Creating a Workbook copies the definition, named outputs and manifest into the existing stages.

## Local conformance evidence

[native-linux-smoke.json](native-linux-smoke.json) captures one Linux x64 host using Node 24, TypeScript CommonJS output and the benchmark source introduced in 2e16ac6. All 13 fixtures passed one initial call and 20 warm trials each. These measurements cover the source implementation on this host. Desktop packaging, startup and comparisons against other engines require separate experiments.

## Local providers

Run `node output/math/journey.cjs discover` to probe Python and Sage (WSL by default on Windows). Use `operation operation.json` with an API explorer download. For journeys set policy.provider to native, python, sage or wolfram in a JSON definition. Enable policy.verify for an independent second provider. Replay rejects changed versions and result hashes. Wolfram development runs require explicit MATH3D_ALLOW_WOLFRAM=1, an activated local installation and policy.offline and policy.openSource both false. Bundled CLI files stay in output/math so the worker paths resolve against the repository. Never supply executable paths in mathematical documents.

## MK-ARCH-19–20 and MK-F05–F10 qualification

- Open **API & CLI** from Kernel Lab. Select the method, provider and input to inspect the typed request, run it or download operation.json.
- In **Journey builder**, run the torus example. The syntax `K = atlas 3,1` uses major and minor radii in that order. The 17 × 17 map shows K, H and principal curvatures. Inspect the metric and derivatives, then compare the exact inner and outer curvature equations using discovered providers. This optional comparison covers those equations only. Geometry, mesh curvature and the area calculation use Native.
- Use **Export Surface and Mesh project** for a portable project with linked source, mesh bytes, study provenance, selected field and replay inputs. Reopen using **Open torus project**, then replay. Proven real scalar results can be sent to Graph, Algebra or Surface as reviewable drafts.
- Save a completed run to add a receipt to **Reproducibility**. A local integrity check is separate from replay. The dashboard compares discovered versions and runs a fresh replay on request.
- Export a Markdown report, CSV and receipt. CLI equivalents are `node output/math/journey.cjs report receipt.json` and `node output/math/journey.cjs csv receipt.json`. Both rerun the pinned definition first.

The mk-execution workflow builds three independent evidence sets for one commit. Source Windows checks include live Python, CLI replay, the Native benchmark corpus and Electron. Chromium tests the built web app. The installed Windows job builds and installs an unsigned Dev package on a temporary runner and records hashes for both installer and executable. Its isolated-profile test reopens the project after a cold restart.

The acceptance job consumes only artifacts from the same workflow run and SHA. It requires successful jobs, the complete benchmark corpus, live Python versus Native, matching replay manifests, and named Playwright tests with a single passing attempt. Run `node --test tools/math/acceptance.test.mjs` to test rejection behavior. To audit downloaded artifacts in their original named directories, run `node tools/math/acceptance.mjs evidence FULL_COMMIT_SHA`. The output is mk-acceptance.json. A blocked or missing receipt leaves acceptance open. Live Sage and Wolfram, upgrades, installer signing and release distribution remain separate qualifications.

## D-02 · Local Wolfram development qualification

On the activated development machine, use a checkout with the usual renderer dependencies installed. From the repository root in PowerShell, run

```powershell
npm run math:wolfram -- --allow-wolfram
```

This opt-in applies to one run. Discovery honors the absolute `MATH3D_WOLFRAMSCRIPT` override first. Without an override, it checks PATH and then the standard Windows program folders under Wolfram Research, including versioned Wolfram Engine installations. For a custom drive, use a session override in PowerShell, replacing the example path with your installation.

```powershell
$env:MATH3D_WOLFRAMSCRIPT = 'D:\Wolfram Research\Wolfram Engine\15.0\wolframscript.exe'
npm run math:wolfram -- --allow-wolfram
```

A stale override disables automatic discovery. To resume it, run `Remove-Item Env:MATH3D_WOLFRAMSCRIPT -ErrorAction SilentlyContinue`. The client launches the local kernel. No credentials, installation commands or activation changes are involved.

The qualification command uses the adjacent `WolframKernel.exe` when available. Set `MATH3D_WOLFRAM_KERNEL` to an absolute path for another local kernel. Each diagnostic starts a new process with a 90-second WolframScript timeout and a 100-second host deadline. Individual mathematical scripts retain their own evaluation limits. The probe expects exactly 4 from 2 + 2. If a probe stalls, use an interactive PowerShell window to check the selected kernel directly.

```powershell
$ws = $env:MATH3D_WOLFRAMSCRIPT
$kernel = Join-Path (Split-Path $ws) 'WolframKernel.exe'
& $ws -local $kernel -code '2+2'
```

The command builds the CLI and writes a new private directory under `output/wolfram-d02/<run-id>/`. The five JSON receipts cover the kernel probe, exact arithmetic and calculus, two torus studies with 24 rings each, and a portable polynomial request. The exact checks include 2 + 2, 2^80 + 1, the derivative of a primitive of sin²(x) and the definite integral over [0, π]. The portable worker must return x³/3 for x². Each study uses the standard torus validator. The reports include the Git revision, script and bundle hashes, elapsed times, executable paths, WolframScript version and kernel version. Keep machine paths private.

Only a successful run writes `complete.json`. Treat partial runs as incomplete. Successful local computation demonstrates technical availability for this development experiment. It does not establish redistribution rights or packaged-app qualification.

## D-03 and D-04 · Compare Native with a local kernel

Run the development check with the same environment as D-02. Allow several cold kernel starts.

```powershell
npm run math:wolfram -- --allow-wolfram --extended
```

The five D-02 stages run first. The additional receipts in the same private run directory are

- `exact-values.json` compares eight fixed results. They cover 1/3 + 1/6, (2^80 + 1)/7, the negative and positive roots of x² − 2, the inverse of [[2,1],[1,2]], √(x²) over the reals, cancellation of (x² − 1)/(x − 1) with x ≠ 1, and the derivative of 1 − 4x + x³. Math3D checks the typed data, serializes it, reopens it and compares against Native. The two roots must pass signed interval checks. The fixed script accepts no user expression.
- `isolation.json` records a deliberate cancellation. A disposable kernel changes a sentinel, assumptions and precision and writes a readiness file. The supervisor stops the owned process tree and checks that the reported kernel PID has exited. A new kernel must start clean. A machine with nonstandard startup assumptions can fail this check. Investigate before accepting the result.
- `portable-recovery.json` requires the ordinary worker to return [−4, 0, 3] after cancellation.

Only accept the extended run when `complete.json` lists all eight stages for the expected commit. The shared fingerprint hashes platform, architecture, executable paths, file sizes and modification times. An automatically selected kernel is recorded as auto in the fingerprint. Review the real kernel path and version in the exact receipt separately. Neither the fingerprint nor importing a file authenticates its origin.

In Kernel Lab, open **API & CLI** and choose **Check Wolfram exact-values.json against Native** to repeat the eight comparisons offline. The file is treated as data. Unknown heads, invalid bindings, conflicting conditions and malformed matrices fail closed. The separate v1 value envelope leaves the existing portable request and scene formats unchanged. General symbolic solving, packaged Wolfram execution and automatic provider selection remain outside this check.

## Native studies and operation coverage

- Under **Exact rational functions**, reduce a quotient of univariate polynomials over Q, up to degree 32. The original denominator remains a domain constraint. Export the study and reopen it in Kernel Lab to recheck the reduction and see the open circle at x = 1. Graph2D also offers the preview for quotient expressions. A preview is withheld when the exclusions cannot all be located as rational points.
- The algebraic real API accepts a degree 1–12 polynomial and an open rational interval containing one distinct root. The checker verifies the given interval and polynomial. Value equality can also compare different polynomial presentations. Unsupported proofs remain inconclusive.
- **Export operation coverage** in **API & CLI** generates the scientific, portable and specialist inventory from the registries. It describes declared capabilities independently of installed runtimes. Only the integer polynomial derivative profiles cross the workflow boundary. The portable coefficient row trims trailing zeroes. The CAS workflow preserves its original output width. The Graph2D adapter returns the value and derivative at a safe integer point when both results are safe integers. Existing wider numeric workflows retain their previous behavior.

## D-05 and D-06 · Policy and reviewed surface patches

From a development checkout with an activated engine, run

```powershell
npm run math:wolfram -- --allow-wolfram --patches
```

This includes the eight extended stages and adds `surface-forms`. The default radius is 3 and the tube radius is 1. Add `--patch-radius=4 --patch-tube=2` to change them. Use integers with 1 ≤ tube < radius ≤ 10. Only these two numeric parameters reach the fixed Wolfram script.

The script computes the derivatives of a skew plane, a sphere, a cylinder, the saddle z = uv and a ring torus. It checks symbolic identities for both fundamental forms, using the ordered normal Xu × Xv and the existing torus convention II = −n · Xij. The sphere uses latitude strictly between −π/2 and π/2. All five patches require real parameters. The script emits the checked expressions in the order uu, uv, vv. The Native metric uses +n · Xij, so the comparison negates those three entries exactly once.

Math3D independently differentiates the original coordinates at 27 regular points and compares 162 entries with tolerance 1e-10 scaled by max(1, |reference|). These binary64 checks include an inner and a parabolic torus ring. They are numerical evidence. The symbolic identity checks run in Wolfram. Require all nine stage names and the intended commit in `complete.json`. To inspect the comparative results offline, open `surface-forms.json` in Kernel Lab under **API & CLI**. Keep the receipt directory private.

On desktop, the portable worker and Scientific Computation share the execution policy. Offline mode is enabled by default. To use the activated development engine, disable Offline in Runtime Manager and allow proprietary providers. A different pinned provider excludes the torus operation. The host records capability, owner and limits before dispatch in a bounded in-memory history. A blocked or failed invocation produces no new accepted result. Prior verified records remain inspectable.

## Native studies and saved runs

**Native exact studies** in Kernel Lab supports sparse polynomials over Q, complete real root isolation to degree 12, and one-sided limits and series. Try (x+y)^3, (x-1)^2*(x^2-2), sin(x)/x, 1/x and cos(x). The series API supports rational functions at rational points and sine or cosine, optionally divided by x, at zero. An exhausted budget or unsupported function is reported explicitly.

Kernel Lab previews **Auto**, **Prefer** and **Pinned**. Selecting a provider with fallback enabled expresses a preference. Disabling fallback pins that provider. Independent comparison is a separate request. A failed pin cannot select another primary provider.

In **API & CLI**, run a supported operation and choose **Export kernel study**. The project package contains three linked resources for the definition, run record and output. **Inspect saved study or operation** reads them offline. Older operation.json files open as definitions. Import never launches a computation or restores user preferences. The content hash checks recorded bytes. The reuse hash includes the source generation, mathematical context, input and resolved plan and excludes timing and display colour. Neither hash authenticates the file's author.

## D-07 and D-08 · periodic rings and portable investigation

Use the isolated development checkout with its installed dependencies. In PowerShell 5.1, adjust the executable path for the activated machine.

```powershell
$env:MATH3D_WOLFRAMSCRIPT = 'D:\Wolfram Research\Wolfram Engine\15.0\wolframscript.exe'
npm run math:wolfram -- --allow-wolfram --study
if ($LASTEXITCODE -ne 0) { throw "Wolfram qualification failed" }
```

The study includes the nine earlier stages and adds `ring-alignment` and `linked-project`. Check the 11 names in `complete.json` and compare its commit to `git rev-parse HEAD`. A successful run saves `torus.math3d.json` beside the receipts. Keep receipts private because they contain machine paths.

Both inputs use R = 3, with r = 1 and r = 2. At u = 0 and v = 2πi/24 for i = 0…23, Native differentiates the parametric map by automatic differentiation. It converts the second form to −n·Xij for the ordered Xu × Xv normal. All 24 samples must be valid in each field. Gaussian curvature uses inverse squared model length and mean curvature uses inverse model length. Both comparisons use an absolute tolerance of 10⁻¹⁰.

In **Scientific Computation → Record**, choose **Export linked Project** with a current Wolfram result. The ordinary library snapshot remains available. The linked export includes retained exact records and their Surface revisions, the current Native comparison, a periodic 48 × 24 Mesh and a Workbook citing the exact result and Mesh. After a radius edit a stale result cannot be exported as current. **Undo radius edit** restores the preceding investigation.

Use **Inspect linked Project offline** to check the file without replacing the open investigation. The check validates the saved values, source revisions, Mesh bytes and Workbook links without calling the external engine. Missing or changed provider versions block strict replay. Version eligibility alone never counts as a replay.

## Native primitives, systems and typed cells

In **Kernel Lab → Native exact studies**, try `2*x*cos(x^2)` or `1/x`. The real primitive has a separate constant on each connected component. Rational partial fractions cover distinct simple rational poles. Repeated poles and unresolved factors return an unsupported result. For a triangular system try `x*(x^2-2)` and `x*y-1`. The second residual must be affine in y. A nonzero guard is evaluated at each isolated real root before division.

Open **Notebook → Typed cells** to edit the version 2 JSON example. The example solves a named integer matrix equation and checks a primitive over a closed interval. References must point to earlier cells. Assumptions annotate subsequent outputs and never waive an exclusion. **Check cells** evaluates the input. **Open in Workbook** transfers the checked values, interval and conditions together as text blocks. The v1 polynomial study reader remains available.

## Precision and numerical integration

In **Kernel Lab → Studies → Precision, root enclosures and quadrature**, compare `(x+1)-x` at the exact decimal input `10000000000000000`. Exact arithmetic and fixed-scale decimal arithmetic return 1. Binary64 loses the increment and returns 0. Decimal mode rounds to nearest with ties to even after each operation, with 1–64 decimal places. Its rational output encodes the rounded value. No claim is made about verified digits. Approximate AST literals and binary64 bindings cannot be promoted. Use integer or rational constants inside the expression.

**Root enclosure** supports rational arithmetic with positive integer powers up to 16. For `x^2-2` on [1,2], inspect the exact endpoint signs and outward-rounded residual. The certificate establishes existence in the bracket. It makes no uniqueness claim. An unresolved denominator anywhere on the initial interval blocks certification, including a sign change across a pole.

The independent **Gauss–Kronrod 7/15** method records local estimates, estimated errors and work counts. Try `sin(400*x)` on [0,1], `abs(x-1)` on [−1,3] with breakpoint 1, and `1/sqrt(x)` on [0,1]. Affine trigonometric phases seed the partition. Excess work returns an unconverged result. Embedded error differences are heuristic. The original adaptive Simpson method remains available.

## Catenoid study

Open **Kernel Lab → Catenoid · Native and Mesh curvature**. The chart uses radius a in metres, azimuth u in [0,2π), and height v in [−a,a]. Its radial coordinate is a cosh(v/a). The normal follows Xu × Xv. The reference is K = −1/(a² cosh⁴(v/a)), H = 0. Native automatic differentiation checks one point per ring using rotational symmetry. Mesh errors compare every interior vertex with the analytical curvature at its stored Float32 height.

The export reports vertex locators, the Mesh checksum, valid and boundary masks, barycentric dual areas, signed errors and both unweighted and area-weighted RMSE. The comparisons use the existing unweighted thresholds. Each of the three radii 0.5, 1 and 2 m gave the following dimensionless errors in the local reference run.

| Grid | Interior vertices | RMSE of a²K | Maximum error in a²K | RMSE of aH | Maximum error in aH |
|---|---:|---:|---:|---:|---:|
| 16 × 8 | 112 | 0.012476 | 0.020274 | 0.011610 | 0.016105 |
| 32 × 16 | 480 | 0.003070 | 0.005177 | 0.002869 | 0.004135 |
| 64 × 32 | 1,984 | 0.000759 | 0.001319 | 0.000710 | 0.001051 |

## D-09 and D-10 · Wolfram operation families

**API & CLI → Wolfram · exact operations** lists each typed method, input constraints, domain, cost class, example and availability. Examples only fill the form. A run still requires an eligible development runtime and an explicit request.

Run the expanded check from the development branch with the local engine activated.

```powershell
git rev-parse HEAD
npm run math:wolfram -- --allow-wolfram --families
if ($LASTEXITCODE -ne 0) { throw "Wolfram family qualification failed" }
```

The previous `--study` command still runs 11 stages. The new `--families` command includes those stages and seven further checks, for 18 total. Inspect the final manifest for the intended commit and all stage names.

| Stage | Independent check |
|---|---|
| real-roots | Both roots of x² − 2 are represented by rational open isolators |
| positive-roots | Only the positive root is selected |
| repeated-root | Zero has multiplicity two for x² |
| linear-cases | The fixed real family ax = b retains the unique, free and inconsistent branches |
| exact-integral | The polynomial x² integrates to 1/3 on [0,1] |
| row-reduction | The rational reduced row echelon form matches Native |
| inverse-product | Exact multiplication gives the identity |

The solution record retains ascending polynomial coefficients, every real isolator, multiplicities and zero-based selected indices. Native checks completeness using Sturm counts and square-free factorization. The positive-domain filter keeps the original real isolators as evidence. Older rational-list responses retain their previous verification semantics. No user-supplied Wolfram code crosses the worker boundary.

Run the focused tests after installing the repository and renderer dependencies.

```sh
npm --prefix renderer test -- src/math/exactPrecision.test.ts src/math/exactEmbedded.test.ts src/kernel/catenoidStudy.test.ts src/kernel/wolframCatalog.test.ts src/kernel/wolframSolutions.test.ts src/kernel/operationCoverage.test.ts src/mesh/meshCurvatureResolutionReport.test.ts
```

## Numerical diagnostics and linked curvature studies

- MK-N16 exposes `numericSvd` for real matrices with at most 32 rows and columns combined. The retained thin factors are arrays of singular vectors. Rank uses a relative threshold (default 1e-10, minimum 1e-13) against the largest singular value. The report includes the absolute cutoff, relative Frobenius reconstruction error, orthogonality error and full-rank condition estimate. Exact rank remains a separate operation.
- MK-N17 adds `denseOutput`, `terminalEvent` and `unitOscillatorEnergy` settings. Adaptive RK4 brackets component crossings on accepted endpoints and bisects a cubic Hermite interpolant. Direction follows integration order. Initial equality stops immediately. Tangencies and multiple crossings inside one step can be missed. Reduce the maximum step to resolve closely spaced events. The time tolerance bounds interpolation bracket width. Stiff inputs require an implicit solver.
- MK-N18 accepts finite `bounds.lower` and `bounds.upper` arrays with a feasible initial point. History includes active sides, feasibility and the norm of the gradient projected onto feasible descent directions. The original gradient is retained. General constraints remain unsupported.

In the Catenoid panel, select a vertex in the chart, projected Mesh or residual plot. The slider reaches every sample, including boundary vertices. Open the selection in Workbook or export the whole Project. **Open offline Project** reads the bound resources without evaluating curvature. The explicit review command recomputes the study.

```powershell
npm run build:scientific-cli
if ($LASTEXITCODE -ne 0) { throw "Scientific CLI build failed" }
$file = Join-Path $env:TEMP ("catenoid-" + [guid]::NewGuid() + ".math3d.json")
npm run science -- catenoid --request tools/scientific-cli/fixtures/catenoid.json --project $file
if ($LASTEXITCODE -ne 0) { throw "Catenoid export failed" }
npm run science -- review-curvature $file
if ($LASTEXITCODE -ne 0) { throw "Curvature review failed" }
```

The example saves vertex 67. Copy the file to another profile and open it offline. Identity, coordinates and masks must match exactly. Measured values allow 1e-10 absolute plus 1e-8 relative error. The C5 review is scoped to the saved execution, the matching 9 × 7 unit-cylinder fixture and the declared periodic Catenoid in metres. It compares normalized K and H on a separate 9 × 7 grid within 0.001 and requires all three proofs for the same run. The general registry rating stays unchanged.

## Wolfram field and volume checks

```powershell
git rev-parse HEAD
npm run math:wolfram -- --allow-wolfram --geometry
if ($LASTEXITCODE -ne 0) { throw "Wolfram geometry qualification failed" }
```

This opt-in development command runs 23 stages, including the 18 family checks. The remaining five are field-transfer, graph-domain, field-explorer, solid-measures and mesh-volumes. Match the commit and all receipt names in complete.json. Keep the receipt folder local because it contains machine paths.

Open **Kernel Lab → Wolfram · Graph and Field Explorer** and load field-transfer.json. Native automatic differentiation checks the fixed input profile before transfer. Review the derivative of 1/x on [−4,0) and (0,4], or plot the zero divergence of (−y,x,0). Open the gradient of x²+y²+z² or the curl (0,0,2) as a Field Explorer document with dimensionless coordinates and reciprocal-second rates. The import accepts only this mathematical profile. It does not authenticate the origin of a file.

The solid checks compare the exact sphere volume 32π/3 m³ (radius 2 m) and torus volume π² m³ (major radius 2 m, minor radius 0.5 m) with independent Native quadrature of cross sections. Each mesh-volumes receipt reports face and vertex counts, signed shell volume and errors at three refinement levels. Only a single closed outward shell qualifies. Relative error must fall below 1% at the finest level.

## Native explorers and geometry

Open **Kernel Lab**. The Native studies below work offline. Changing an input clears the current result. The history keeps the earlier calculation with its own inputs.

| Study | Try it | What to check |
| --- | --- | --- |
| Matrix and SVD Explorer (MK-UI01–02) | Enter `1 0` and `0 0.00000001` on separate lines. Change the relative threshold from 1e-7 to 1e-10 and decompose after each edit. | Exact rank stays 2. Numerical rank changes from 1 to 2. Inspect the retained vectors, condition estimate and reconstruction residual. |
| ODE solver (MK-UI03–04) | Integrate exponential growth with the default rising event. Move the accepted-sample slider. | The trajectory stops at y = 2 near t = 0.693147. The bracket refers to the interpolant. The oscillator example also reports energy drift. |
| Optimization Explorer (MK-UI05–06) | Minimize (x − 3)² with the example bounds, then clear **Apply box bounds** and run again. | The constrained minimizer is x = 2 with zero projected norm and gradient norm 2. The unconstrained minimizer is x = 3. |
| Precision, root enclosures and quadrature (MK-UI11) | Evaluate (x + 1) − x at x = 10000000000000000. | The exact result is 1. Binary64 loses the increment. Relative error is undefined for a zero reference. |
| Computation history (MK-UI12) | Filter by operation or engine, then export filtered JSON. | The tab retains at most 50 recent records within its storage budget. Large inputs and results are truncated. Clearing session history leaves saved Lab runs intact. |

In **Graph → Function Inspector → Native calculus**, choose an explicit function of x and an interval inside the saved domain (MK-UI07–09). Integrate x² on [−1, 1] for a signed area of 2/3. Inspect the Gauss–Kronrod panels and estimated error. The shading is sampled and does not prove continuity. Isolate the roots of (x + 2)(x − 1)² using `(x+2)*(x-1)^2` on [−2, 2]. Opening the left endpoint excludes −2. The double root at 1 remains. The listed rational isolators carry the certificate and the plot approximates their positions.

In **Kernel Lab → Studies → Geometry studies**, compute a ring torus, change R and compute again. Undo restores the previous parameters, signed maps and mesh measurements. Compare area and volume separately. Save the Project and use **Replay offline** (MK-I07). For the moving plane z = c, try c = 1, 5 and 6 to obtain a circle of radius 2, a point and an empty section. Save and reopen each (MK-I08). Rotate the world view while inspecting a circle sample. The selected XYZ and XY coordinates remain linked and the saved probe survives replay. This extends the moving section as MK-I09, which was unassigned in the audit.

MK-N19 compares differential quantities at matched chart points with an explicit transition. A singular chart is masked. MK-N20 enables opt-in continuation across checked periodic seams in the surface inspector. This solves an initial-value problem without claiming shortest distance. MK-N21 adds a local quadratic curvature fit in the Catenoid inspection. Compare common interior vertices and inspect the reason when a neighbourhood is rejected.

## Topology, factor domains and numerical comparison

Use an updated development checkout with dependencies installed. Record the revision before running the live comparisons. The full command uses Wolfram Engine and Sage. On Windows the default Sage command runs in the default WSL distribution and expects the checkout under a mounted drive. MATH3D_SAGE can instead point to a native Sage executable that accepts -python.

```powershell
git rev-parse HEAD
$env:MATH3D_WOLFRAMSCRIPT = 'D:\Wolfram Research\Wolfram Engine\15.0\wolframscript.exe'
npm run math:wolfram -- --allow-wolfram --algebra --allow-sage --numerics
if ($LASTEXITCODE -ne 0) { throw "Provider qualification incomplete" }
```

Expect 26 passing stages. With Wolfram alone use `npm run math:wolfram -- --allow-wolfram --topology --numerics` for 25 stages through D-13 including the numerical reference. D-14 remains pending in that case. Match the commit, receipt names and count in complete.json against this run. Keep receipts local because they include machine paths.

- D-13 checks the oriented torus chain over the rationals. Native verifies the boundary composition is zero before computing exact ranks and Betti numbers (1, 2, 1). Integer torsion claims are out of scope.
- D-14 checks both providers on x⁴ − 1 over the rationals and the prime field with five elements. Native reconstructs each product and checks the coefficient order, embedding and field arithmetic.
- MK-UI10 compares the current supported operation in **Kernel Lab → Calculate → Native and Wolfram** when both providers are available and permitted. Fallback is disabled. For offline comparison, import numerical-reference.json from the receipt directory. Native recomputes two singular values, rank, event time, minimizer and minimum for the fixed examples. Imported values support comparison only and cannot establish the origin of a file.

## Kernel Lab workspace

Choose **Kernel Lab** in the main Math3D navigation. The module has its own toolbar. Use Left and Right, Home or End on the toolbar to change views. Workspace back and forward return to the last view and keep the open notebook in memory. Save a notebook before restarting Math3D. Choose **Architecture Explorer** on the main bar for its full workspace. Its Kernel Lab and Notebook buttons use the same live calculator and notebook as the main entry. The compact panel is still available.

| Tool | Example |
| --- | --- |
| Calculate | Differentiate x³ − 3x + 1 and move the plot probe to x = 3. Check that the derivative is 24 there. Choose **Add calculation to notebook** to append the original polynomial and operation to the current notebook. |
| Studies | Explore singular values, rounding error, trajectories, box constraints and moving sections. |
| Quantum | Choose Pauli X, evolve and move to sample 64. The probability of state 1 reaches one at π/2. |
| Spectral | Resolve a 3 × 3 spectrum and inspect the time evolution of its initial state. |
| Fields | Solve either Poisson example, inspect the row through a selected point and compare quadrature with discrete integrals. |
| Notebook | Edit named cells, inspect dependencies, move a or b, run all cells and save or export a Project. A manual run also records the formulas in History. |
| History | Search recent results and saved calculations, then export filtered JSON. |

### Fields, mesh probes and offline replay

The square example solves −Δf = 2π² sin(πu) sin(πv) with zero boundary data. The unit cylinder uses arc length u, height v, a shared periodic seam and zero values at both rims. Its reference is cos(u) sin(πv). The sparse solver eliminates zero boundary nodes and checks the true relative residual against 1e-9 before accepting a field.

1. Choose **Fields → Solve field**. Drag over the map or step through the row and column sliders. The same index selects the mesh vertex, profile marker and signed error (MK-I10).
2. Choose **Refine at probe**. The resolution doubles up to 256 subdivisions. Check the chart coordinates and the observed order in the convergence table (MK-I11). On the square, maximum errors at 16, 32 and 64 subdivisions were approximately 0.003219, 0.000804 and 0.000201. Relative residuals measure the linear solve separately from discretization error.
3. Reverse the integral orientation and solve again. The unit sphere flux changes from 4π to −4π. The rim circulation and disk curl flux change from 2π to −2π. Total torus curvature remains near zero.
4. Choose **Export field Project** and **Replay field Project** (MK-I12). The worker recomputes the mesh and field, compares the solution checksum, measurements and selected vertex, and rejects a mismatch. This is strict replay. Different floating-point implementations may give different hashes. Performance timings are excluded.

The solver and Project workers stop on cancellation, input change or navigation away. The cache holds two solves. The performance panel reports parsing, compilation, sparse solves including coarser grids, expression checks, integrals, mesh construction and transfer. Canvas update time measures JavaScript drawing work. Browser compositing time is outside this measurement.

### Wolfram D-15 and D-16

From the same development checkout as above, one full run covers 32 stages including Sage.

```powershell
git rev-parse HEAD
npm run math:wolfram -- --allow-wolfram --algebra --allow-sage --numerics --profiles
if ($LASTEXITCODE -ne 0) { throw "Provider qualification incomplete" }
```

With Wolfram alone use `npm run math:wolfram -- --allow-wolfram --topology --numerics --profiles` for 31 stages excluding D-14. For a shorter D-15–16 run use `npm run math:wolfram -- --allow-wolfram --profiles` for the five baseline stages plus the six new checks. Each of the flags below also works independently with the baseline.

| Selection | Fixed reference and Native check |
| --- | --- |
| --evolution | oscillator.json compares y″ = −y, y(0) = 1 and y′(0) = 0 with adaptive RK4 and Hermite interpolation. heat.json checks the heat equation on [0, π] with sin(x) initial data, unit diffusivity and zero endpoints. Native uses explicit time stepping with 128 intervals and Δt = 1/4096. |
| --contour | contour.json checks the integral of 1/z around the unit circle in each direction using chord midpoints. |
| --transform | transform.json compares the shifted Gaussian at angular frequencies −1, 0, 1 and 2. The convention is the integral against exp(−iωx) without a prefactor. Native uses composite Simpson integration on [−11, 13]. |
| --optimum | optimum.json compares the constrained minimum of (x−3)² + 2(y+1)² on [0, 2] × [−2, 2]. The minimizer (2, −1) gives 1. |
| --statistics | statistics.json checks 16 ordered samples from seed 17 using (37s+11) mod 101, the mean, unbiased sample variance and median. |

Wolfram evaluates the references at machine precision. The receipts report the integer part of the decimal precision and the comparison uses binary64. In **Calculate → Native and Wolfram**, import each JSON receipt individually. The UI reruns the Native comparison and ignores the saved verdict. These fixed cases qualify only their declared inputs and conventions.

### Two-state quantum studies and pinned journeys

The following Native and integration IDs extend the previous roadmap. They cover constant two-state Hamiltonians in the ordered basis |0⟩, |1⟩ with dimensionless ℏ = 1.

- MK-N25 validates a Hermitian matrix and a normalized initial state, then computes the energies and gap. MK-N26 propagates the complex amplitudes including global phase and reports occupations, Bloch coordinates and conservation errors. MK-N27 checks the amplitudes independently with RK4 on the original matrix.
- MK-I13 exposes the traceless family x σₓ + y σᵧ + z σz and three initial states in **Kernel Lab → Quantum**. MK-I14 links a time slider and draggable probability plot to the Bloch trajectory, both amplitudes and the independent check. MK-I15 exports a Project and recomputes 257 samples and the selected time when reopening it.
- D-17 checks the Pauli X fixture against Wolfram Eigenvalues and MatrixExp at 17 times. The absolute tolerance is 1e-11 for the energies, real and imaginary components and P(1). In **Calculate → Native and Wolfram**, load quantum.json to recompute the comparison. This receipt covers the fixed fixture only.
- D-18 stores a pinned definition, ordered output hashes, provider versions and checked run records in a Project. In **Architecture Explorer → Journey builder**, run the algebra example and export the pinned Project. Opening it verifies links without executing the definition. Replay requires the original source generation, provider versions and matching results. Run creates a fresh child with the loaded Project ID as parent. The existing receipt replay format remains supported.

From PowerShell 5.1 after building, use UTF-8 output for portable Projects.

```powershell
node output/math/journey.cjs pin tools/math/algebra.math | Set-Content -Encoding UTF8 first.json
node output/math/journey.cjs inspect-project first.json
node output/math/journey.cjs replay-project first.json | Set-Content -Encoding UTF8 child.json
node output/math/journey.cjs rerun-project child.json | Set-Content -Encoding UTF8 fresh.json
```

With a licensed local Wolfram Engine, run the two new checks plus the five baseline stages. The second check writes journey.math3d.project.json and journey-replay.math3d.project.json alongside the receipts. It integrates x² twice with separate job IDs and verifies the parent link.

```powershell
npm run math:wolfram -- --allow-wolfram --quantum --pinned-journey
```

Add `--topology --numerics --profiles` for all stages except the Sage comparison. With both providers configured, use `--algebra --allow-sage --numerics --profiles --quantum --pinned-journey` alongside `--allow-wolfram` for all 34 stages. A simulated provider run checks the protocol only. Keep the final complete.json and the matching Git revision for live verification.

### Spectral studies and multi-state evolution

Open **Kernel Lab → Spectral**. Select **Complex coupling**, then **Resolve spectrum**. Select a level to inspect each complex component of its eigenvector. The horizontal axis represents its real part and the vertical axis its imaginary part.

- MK-N28 and MK-I16 use scaled cyclic Jacobi rotations for real symmetric or complex Hermitian matrices of orders 1–16. Enter JSON numbers or pairs such as `[0,-1]` for −i. The input must equal its conjugate transpose. The solver checks the relative Frobenius residual of HV − VΛ and the orthogonality error of V†V against 1e-12. Repeated eigenvalues do not determine individual eigenvectors uniquely.
- MK-N29 and MK-I17 reconstruct exp(tH) or exp(−itH) from the spectrum. Click any heatmap cell to inspect the complex value. The comparison uses an independent scaling and squaring algorithm with an 18th-degree Taylor expansion on the scaled matrix. The Core function `complexMatrixExponential` also accepts general square matrices. The UI shares the Hermitian input with the eigensolver.
- MK-N30 and MK-I18 evolve a normalized complex vector under constant H, using dimensionless time and ℏ = 1. For the three-site example use `[1,0,0]` with duration `2.221441469079183` (π/√2). Click **Evolve amplitudes** and move the linked sample slider to the end. State 2 reaches probability one. Clicking a probability emphasizes that curve. The linked time drives the matrix exponential and phase display. Inspect the norm, energy and independently computed endpoint errors in the same view.

The matrix exponentials require |t| ≤ 128 and |t| times the maximum absolute row sum ≤ 64. Time evolution accepts 2–513 samples in Core and uses 129 in the explorer. These calculations use binary64. Residuals are numerical checks. The time limit on the generator magnitude also limits conditioning and accumulated error.

### Architecture Explorer and provider diagnostics

Choose **Architecture Explorer → Engine diagnostics** to inspect Native, Python, Sage and Wolfram. Opening the view starts no external process. **Discover runtimes** probes available desktop routes under the current Runtime Manager policy. The matrix lists portable worker operations. The separate Native spectral path opens directly in Kernel Lab.

Choose differentiation, integration or determinant to see the translated request, routing order, fallback eligibility and expected result. **Compare available engines** runs the example once per eligible provider without fallback, displaying elapsed time, the result, reference agreement and job evidence. **Open example in Kernel Lab** loads the same input without running it. The calculator then follows the shared policy.

D-20 reports installation, activation, policy, probe availability and the latest tested example independently. The torus kernel probe and portable operation probe are separate routes shown together. A successful torus probe alone cannot enable portable operations. Activation refers to an operational local kernel, with no assertion about distribution rights. Runtime and test evidence is session-only. A new scan invalidates old tests. Offline and open-source-only mode suppress Wolfram discovery.

### D-19 provider benchmarks

After `npm run build:math`, run the same exact fixtures on explicitly selected engines.

```powershell
npm run math:bench -- --providers native,python 3
npm run math:bench -- --providers native,python,sage,wolfram 3 --allow-wolfram
```

Each timestamped mk-engines JSON file contains host and version information, inputs, references, individual timings and all encountered failures. A requested unavailable engine or a failed check produces a nonzero exit. The original Native benchmark still accepts a count without provider flags.

The cold probe includes process startup and the version request. Each external trial launches a fresh worker. The report separates request translation, worker computation including provider conversions, normalization and verification. Startup and transport are estimated together from the worker round trip minus its internal computation time. Native runs in-process. Use the same host and versions for comparisons.

To collect the two new live checks with the normal baseline, run the following from the development checkout.

```powershell
npm run math:wolfram -- --allow-wolfram --engines
```

For the complete 36-stage sequence with Sage available, use the following command and keep the resulting complete.json with the revision.

```powershell
npm run math:wolfram -- --allow-wolfram --algebra --allow-sage --numerics --profiles --quantum --pinned-journey --engines
```

### Density, subsystems and entanglement

In **Kernel Lab → Density**, compare **Bell pair** with **Classical mixture**. Both give probabilities 1/2 for 00 and 11. The Bell pair has imaginary corner coherences and negativity 1/2. The classical mixture has zero negativity and one bit of mutual information. Move **White noise** to mix the selected state with I/d. The Bell mixture reaches zero negativity at p = 2/3. Use the slider to compare 66.6% and 66.7%.

- MK-N31 / MK-I19 accept 1–16 normalized amplitudes or a Hermitian density matrix. Use numbers or [real, imaginary] pairs. Trace and positive semidefiniteness use 1e-12 tolerance. The map shows complex entries. Use **Spectral → Evolve amplitudes → Inspect snapshot in Density** to copy the current sample. Save a summary explicitly with **Save to history**.
- MK-N32 / MK-I20 support all nontrivial factorizations of a composite dimension. The index of |a,b⟩ is a·dB + b. Choose which subsystem to keep. Entropies and mutual information use base two.
- MK-N33 / MK-I21 transpose the B indices, plot the spectrum and report negativity and log negativity. Eigenvalues below −1e-12 are a numerical entanglement witness. A positive partial transpose is inconclusive in general. Only 2 × 2 and 2 × 3 (or reversed) have the corresponding sufficiency guarantee in exact arithmetic.

### Independent quantum checks

**Architecture Explorer → Quantum checks** computes the selected experiment locally and opens the corresponding example in Kernel Lab. For the independent reference, run in a development checkout with a licensed local Wolfram Engine.

```powershell
npm run math:wolfram -- --allow-wolfram --spectral --density
```

This runs the five baseline stages plus D-21 and D-22. Use either flag individually or add both to the longer sequence above. Both Wolfram scripts use fixed exact inputs and emit numeric JSON. No user expressions are evaluated.

| Stage | Independent reference | Values |
| --- | --- | ---: |
| D-21 | X ⊗ X on 00 at 0, π/8, π/4, 3π/8, π/2. Energies, propagators, amplitudes and probabilities | 224 |
| D-22 | Five Bell mixtures and an asymmetric product state. Joint and reduced matrices, purity, entropy, mutual information, partial transpose spectra and negativity | 336 |

Select **Load spectral.json** or **Load density.json** from the printed run folder. The browser recomputes Native values and ignores the stored verdict. The comparison uses absolute error at most 1e-10 per real component. Rows are in sample order, then row-major order, with complex components paired real then imaginary. Use **Mismatches only** and **Inspect largest difference** to isolate a discrepancy. Imported provenance labels are unverified. Keep complete.json alongside the original receipts and commit for live qualification. A failed comparison saves a separate mismatch report and stops the run.

Direct web links **?lab=density**, **?lab=spectral** and **?lab=architecture** open the mathematical workspaces without the 3D viewer. In browsers where WebGL 2 cannot start, the app offers the same two workspaces and a full-app retry. The full desktop startup path is unchanged.

### Local channels and measurement in Density

Open Kernel Lab → Density with a Bell pair. Choose amplitude damping, qubit 1 and
strength 1. The selected qubit now has Z expectation 1. Measure X to see two
equally probable outcomes, then expand the conditional basis probabilities.
Setting strength to zero gives trace distance zero and success probability 1/2.
Save the study to session history to retain the selected settings and results.

MK-N34–36 and MK-I22–24 support one through four qubits with the most significant
bit numbered zero. The channel acts on the prepared density matrix after the
optional white noise step. Measurement reports the two conditional joint states
and the state after discarding the outcome. At probabilities at or below 10⁻¹²
conditional normalization is suppressed. The Helstrom comparison assumes equal
prior probabilities for one copy of the input or output, before measurement.

### D-23 and D-24 in Architecture Explorer

In Engine diagnostics, discover the local runtimes and compare the selected
example three times. Run new route uses the lowest median only in Auto mode
when every eligible provider has three distinct verified jobs on that example
and version in the last ten minutes. Otherwise policy order applies. A failed
diagnostic excludes that engine for the example until a successful retest or
new discovery. Discovery and policy changes invalidate timings. The browser
has Native only. These choices apply to the three fixed diagnostic examples.
Ordinary calculations retain the saved routing policy.

Replay pinned requires the previous actual engine and version, an intact record,
the same request and permission under the current policy. It never falls back.
A new run can use the existing optional busy-worker retry. Both modes show job
IDs and attempts. Changing the demonstration clears the replay target.

For local development with an activated Wolfram Engine, run

```powershell
npm run math:wolfram -- --allow-wolfram --routing
```

This runs the baseline, records three checked Native and three checked Wolfram
derivatives in validated-routing.json, replays a pinned Wolfram job and starts
a fresh Auto job in strict-replay.json. Either engine may win the timing test.
The receipts cover routing for the fixed derivative. They do not compare the
channel algorithms against Wolfram.

### Inspect a one-qubit process

In Density, select amplitude damping at strength 1 and choose Inspect channel.
Every point in the Bloch ball moves to the north pole. In the X–Z projection,
the −Y probe now reads (0, 0, 1). Add full depolarization as the second step.
The output moves to the origin. Reversing the steps would give the north pole,
so the largest trace distance across the six tested inputs is 0.5.

MK-N37–39 and MK-I25–27 inspect the selected local channel independently of
the prepared state. The second step applies only to the process study. Choi
rank uses a 10⁻¹² cutoff on the normalized spectrum. The reference marginal
must stay maximally mixed. The six signed Pauli probes reconstruct the affine
map and independently check the identity fidelity formula (2F + 1)/3, where
F is overlap with the original Bell pair. The order comparison is a maximum
over these six probes. It gives no bound on arbitrary entangled inputs.

### D-25 deployment controls

| Host | Current Math3D behavior |
| --- | --- |
| Local source development | Existing policy and explicit local qualification controls apply |
| Installed desktop with user-installed engine | Execution disabled before discovery |
| Bundled engine | Disabled |
| Hosted service | Disabled |

The current source receipts establish computation results only. There is no
approved distribution route recorded here. Before enabling a particular
release route, retain the applicable authorization and its scope, the exact
signed candidate and digest, and its installation, upgrade and recovery test
results. Recheck the packaged denial tests when changing the host controls.

### Single-qubit tomography in Density

Open a Bell pair and choose Qubit tomography. The target qubit alone is
maximally mixed. Its three observed Pauli means fluctuate around zero.
Try 128 and 2048 shots per axis at the same confidence. The conservative
trace distance bound drops by a factor of four. The realized error can
fluctuate between samples. Returning to the original seed and budget
reproduces the same counts for the same state.

MK-N40–42 and MK-I28–30 use the target after the first noise channel.
Simulations draw from the reduced state on independent copies using a
seeded Mulberry32 stream in X, Y, Z order. Manual entry starts from a copy
of the counts and supports different totals from 1 to 100000 per axis.
Manual results omit comparisons with the simulated reference. The second
channel in process inspection has no effect on tomography.

For each axis the raw mean is (plus − minus) / (plus + minus). Equal-weight
least squares projects the resulting vector onto the closed unit ball.
Enter 100 positive and 0 negative counts on every axis to see the raw
length √3 and projection correction √3 − 1. This is a statistical estimate.
The joint state and entanglement cannot be recovered from one marginal.

For confidence 1 − α, the half-width for n shots is √(2 log(6/α)/n).
Hoeffding's inequality and a union bound give simultaneous intervals for
the three means at a fixed budget. The trace distance bound is half the
Euclidean norm of the three half-widths, capped at one, because projection
cannot increase distance to the true physical vector. Coverage assumes
independent measurements of identically prepared copies, with no drift,
readout bias or adaptive stopping. History retains counts and confidence
plus the simulation inputs when applicable.

### Two-qubit tomography in Density

Open a Bell pair, leave the dephasing strength at 0.5 and expand Two-qubit
tomography. At 4096 shots per setting, seed 42 and 95% confidence, the upper
bound is negative. At 16 shots per setting the verdict is inconclusive.
Select XY to see how fitting a physical matrix changes its correlation.
Use Enter joint counts to explore a copy of the table independently of the
prepared state. Save pair study retains the observed counts, fitted matrix
and confidence calculation in session history.

MK-N43–45 and MK-I31–33 use the output after the first noise channel.
Select two different qubits in a two-, three- or four-qubit state. The first
selected bit is A. The other qubits are traced out. Each row gives the counts
for ++, +−, −+ and −− in the named Pauli bases. Each setting uses 1 to 100000
fresh copies. For the default Bell phase, XY and YX are anticorrelated before
noise and ZZ is correlated. A single-qubit marginal cannot reveal this.

The reconstruction pools local means by shot count across compatible rows
and uses the nine parity means for joint correlations. Linear inversion
expands all 15 means in the Pauli basis with identity coefficient one and
overall scale 1/4. The eigenvalues are projected onto the probability
simplex, yielding a positive semidefinite trace-one estimate nearest in
Frobenius distance. Raw values and the projection distance remain visible.

For confidence 1 − α, each coefficient with n observations has a Hoeffding
half-width √(2 log(30/α)/n). A union bound covers all 15 coefficients
simultaneously. Pauli orthogonality gives a Frobenius error radius equal to
half the Euclidean norm of those widths. Projection cannot increase the error,
and partial transposition on B preserves that norm. Adding the radius to
the smallest fitted partial-transpose eigenvalue gives a conservative upper
bound on the true minimum. A bound below −10⁻¹² supports entanglement under
the sampling model. Otherwise the result is inconclusive, even when the
fitted negativity is positive.

This statement applies to one fixed experiment on independent identically
prepared copies with ideal Pauli measurements. Manual counts require these
same assumptions. Drift, calibration bias, adaptive stopping and selecting
among repeated samples are outside the confidence guarantee.

### MK-N46–48 and MK-I34–36 · Bell inequalities and quantum correlations

Open **Kernel Lab → Density → Bell inequality explorer**. The first example is
(|00⟩ − i|11⟩)/√2. The explorer uses the prepared four-dimensional state before
local channels. For a state after a channel or a selected pair in a larger system,
use **Two-qubit tomography → Bell predictions from physical fit**. This path also
accepts manual joint counts. The fitted state is a model. Optimizing on it cannot
establish an experimental Bell violation or replace a separate statistical test.

- The tensor uses X, Y, Z on A as rows and on B as columns. For unit axes u and v,
  E = uᵀ T v. The sign order is ++, +−, −+, −−. Nonzero directions are normalized.
- The four settings are A, A′, B, B′. Adjust polar angle from +Z and azimuth from
  +X toward +Y. The local bound applies to the absolute signed sum with the last
  term subtracted. The optimal value is twice the Euclidean norm of the two largest
  singular values. Different settings can attain the same maximum.
- Additional global white noise mixes the chosen state with I/4. The dashed
  thresholds refer to this additional fraction. For the pure Bell example, CHSH
  violation ends at 1 − 1/√2, entanglement ends at 2/3 and concurrence at 50%
  noise is 1/4. For a general pair, the separability threshold comes from the
  partial transpose. The numerical decision tolerance is 1e-12. Concurrence uses
  the spin-flip overlap on the numerical support (eigenvalues above 16 machine
  epsilons). Tiny populations close to this cutoff may affect the last digits.

#### Math3D Language · Bell numeric v1

The editable cell evaluates a bounded, machine-precision subset of Wolfram input
on the Native Kernel. The read-only bindings are the current density matrix
`rho`, real tensor `t` and unit axes `a`, `ap`, `b`, `bp`. Try these separately.

```wolfram
Tr[rho . KroneckerProduct[PauliMatrix[1], PauliMatrix[2]]]
a . t . b + a . t . bp + ap . t . b - ap . t . bp
2 Sqrt[Total[Eigenvalues[Transpose[t] . t, 2]]]
```

Math3D-specific heads use the M3D prefix.

```wolfram
M3DCorrelationTensor[rho]
M3DCorrelation[rho, {1,0,0}, {Cos[Pi/4],0,Sin[Pi/4]}]
M3DCHSH[rho, a, ap, b, bp]
M3DCHSHMaximum[rho]
M3DConcurrence[rho]
```

Each successful run records its source, inputs and result in session history.
Limits are 1024 characters, 256 tokens, 32 nesting levels and matrix order 16.
Eigenvalues accepts Hermitian matrices. This cell does not implement a general
symbolic evaluator, assignments, file operations or backend fallback. Geometry
Scene Script and Kernel Journey retain their own execution paths.

#### D-26 and D-27 · Local Wolfram references

From a source checkout with both sets of dependencies installed, run

```powershell
npm run math:wolfram -- --allow-wolfram --channels --bell
```

D-26 compares 828 real components for three local noise channels, normalized
Choi matrices, affine Bloch maps and fixed single and pair tomography tables.
D-27 compares 264 components for eight states, including all joint outcomes,
the signed expression, optimum and attained score, the numerical command,
concurrence, negativity and both thresholds. The Wolfram scripts have fixed
inputs. User expressions never reach WolframScript.

In **Architecture Explorer → Quantum checks**, select D-26 or D-27 and load
`channels.json` or `bell.json` from the printed run folder. The comparator
recomputes Native and checks every component at absolute tolerance 1e-10.
Keep the receipts and `complete.json` with the commit ID. A local Native run
or a passing CI test does not qualify a live Wolfram installation.

### MK-N49–51 and MK-I37–39 · Circuits, fidelity and teleportation

Open **Kernel Lab → Density → Quantum teleportation** with a four-dimensional
state. Start with **Ideal Φ+**. Change the message angle and phase, step through
the circuit and select outcome 11. Compare Bob's state before and after the
conditional X and Z gates. **Prepared pair** uses the matrix from Density before
the local channel controls. **Product |00⟩** demonstrates inaccessible outcomes
and why testing a single message does not measure average performance.

- MK-N49 applies H, X, Y, Z, S and CNOT to one to four qubits. Qubit zero is the
  most significant bit. The circuit returns the initial density and a snapshot
  after each of at most 32 gates.
- MK-N50 computes squared qubit fidelity Tr(ρσ) + 2√(det ρ det σ). The numerical
  purity cutoff is eight machine epsilons on the smaller eigenvalue.
- MK-N51 uses wires message, Alice, Bob. Alice measures after CNOT and H. Bit 1
  of the displayed pair controls Z and bit 2 controls X. Bob applies X first.
  Branches with probability at most 1e-12 have no displayed conditional density.
  Their subnormalized blocks still contribute to the output.
- MK-I37 shows the circuit and register probabilities. MK-I38 compares the input
  and Bob's conditional Bloch coordinates. MK-I39 plots the pure-input mean
  against extra global white noise on the resource. The fixed Φ+ protocol uses
  (1 + 2 ⟨Φ+|ρ|Φ+⟩)/3. A phase mismatch can matter. No local basis optimization
  is applied. The comparison with 2/3 is for uniform pure inputs.

### Native numeric v2

**Kernel Lab → Commands** opens a standalone editor. Bell and teleportation use
the same read-only evaluator with context-specific inputs. Each successful run
saves its source, bindings and result to session history. Scene Script, Journey
and notebook programs keep their own interpreters.

The native tests exercise the numerical values of catalog examples WL046–052.
This profile uses binary64 numbers, including integer and rational literals.
It makes no claim of symbolic equivalence or arbitrary precision. Try each
expression in its own run.

```wolfram
N[Pi]
Dot[{1,2},{3,4}]
Det[{{1,2},{3,4}}]
Transpose[{{1,2},{3,4}}]
LinearSolve[{{2,0},{0,3}},{4,9}]
Inverse[{{2,0},{0,4}}]
IdentityMatrix[2]
MatrixPower[HadamardMatrix[2], 2]
M3DCNOT[] . KroneckerProduct[HadamardMatrix[2],IdentityMatrix[2]] . UnitVector[4,1]
```

UnitVector uses one-based positions. HadamardMatrix supports order 2.
MatrixPower accepts integer exponents from −64 through 64. Det, Inverse,
negative powers and LinearSolve use the existing real LU implementation.
Ill-conditioned solves are rejected. The input limits from Bell numeric v1
remain in force. M3D-prefixed heads are Math3D extensions. In the teleportation
panel, message and resource are the live density matrices.

```wolfram
M3DTeleport[message,resource]
M3DQubitFidelity[message,M3DTeleport[message,resource]]
M3DTeleportationAverage[resource]
```

### D-28 and D-29 · Development-only Wolfram checks

```powershell
npm run math:wolfram -- --allow-wolfram --gates --teleportation
```

D-28 compares 158 entries from ket evolution, five fidelities and nine fixed
command examples. Wolfram uses a fixed CNOT permutation for the M3D extension.
D-29 compares 1,127 entries using Bell projections and a separate six-state
average across seven resources. The three individual messages are
(3|0⟩ + 4i|1⟩)/5, |0⟩ and |+⟩. The order of outcomes is 00, 01, 10, 11.
Both scripts are fixed and have no input from the editor.

Use **Architecture Explorer → Quantum checks** to replay gates.json and
teleportation.json. The comparison uses the same componentwise 1e-10 limit and
provenance checks as D-26–27. Keep complete.json from the same commit and run.
Live qualification requires the actual local engine.

### MK-N52–54 · Two-parameter surface commands

Open **Kernel Lab → Commands**. Run one of these numerical expressions at a time.

```wolfram
ParametricPlot3D[{(3+Cos[v]) Cos[u],(3+Cos[v]) Sin[u],Sin[v]},{u,0,2 Pi},{v,0,2 Pi}]
ParametricPlot3D[{Cosh[v] Cos[u],Cosh[v] Sin[u],v},{u,0,2 Pi},{v,-1.25,1.25}]
ParametricPlot3D[{u,v,u*v},{u,0,1},{v,0,1}]
Plot3D[Sin[x] Cos[y],{x,-Pi,Pi},{y,-Pi,Pi}]
```

MK-N52 holds the coordinates until it knows the two local iterator names.
Each bound must be a finite real constant and each interval must increase.
This profile accepts real arithmetic, Pi, Sin, Cos, Tan, Sinh, Cosh, Tanh,
Exp, Log, Sqrt and Abs in coordinate formulas supported by the native real
expression bridge. The command limit is 1024 characters and 256 tokens.
Only single rectangular charts are supported. Graphics options, assignments,
one-parameter space curves and arbitrary Wolfram programs are outside this profile.

MK-N53 creates a Graphics3D result containing an editable Surface document.
Plot3D becomes a graph chart with the two iterators mapped to u and v. The
Surface editor uses radians and the ordered parameter cross product. Coordinate
expressions survive serialization. The preview grid is independent of the
document identity. A face touching an undefined grid vertex is omitted.
This rule cannot detect every discontinuity between samples. Charts keep open
boundaries and do not infer seam welding or topology.

MK-N54 uses the same differential, metric and curvature routines as Surface
Atlas. These Math3D extensions return the position, Gaussian curvature K and
signed mean curvature H at a parameter pair. A degenerate chart has no regular
curvature value. The commands below give {0.5, 0.5, 0.25}, −0.5 and 0.

```wolfram
M3DSurfacePoint[ParametricPlot3D[{u,v,u*v},{u,0,1},{v,0,1}],{1/2,1/2}]
M3DCurvature[ParametricPlot3D[{(3+Cos[v]) Cos[u],(3+Cos[v]) Sin[u],Sin[v]},{u,0,2 Pi},{v,0,2 Pi}],{0,Pi}]
M3DMeanCurvature[ParametricPlot3D[{Cosh[v] Cos[u],Cosh[v] Sin[u],v},{u,0,2 Pi},{v,-1,1}],{Pi,0}]
```

### MK-I40–42 · From a command to an editable Surface

1. Run **ParametricPlot3D · Torus**. Rotate or tilt the preview. Change the
   grid density and observe that the analytic probe at fixed u, v is unchanged.
2. Drag v to 0, π/2 and π. For R = 3 and r = 1, the corresponding values of K
   are 1/4, 0 and −1/2. Use **Atlas torus controls** for live R and r sliders.
   The controls use the Surface Atlas constructor and show equivalent command
   text. Editing the text switches back to manual entry and clears old output.
3. **Save surface probe** records the source, document, sample and resolution in
   session history. **Open editable Surface copy** validates the formulas, creates
   a fresh instance, and sends the selected probe to the existing Surface editor.
   This action is available in full Math3D. A direct, graphics-less Lab link
   supports the preview without mounting the full editor. Running an expression
   never edits a scene. Geometry Scene Script keeps its own interpreter.

### D-30 and D-31 · Independent Surface checks

In a development checkout with an activated local Wolfram Engine, run

```powershell
npm run math:wolfram -- --allow-wolfram --surfaceplots --surfaceatlas
```

D-30 differentiates four fixed parameterizations symbolically and compares 252
position, normal, area element, K and H components. D-31 checks 280 components
against closed forms for three torus radius pairs and one catenoid, separately
for typed commands and Atlas inputs. The last two fields of each D-31 sample
are k₁ and k₂ in descending order. These checks cover geometric values, not
Wolfram notebook rendering or arbitrary user input. Neither script evaluates
editor text. Use **Architecture Explorer → Surface checks** to load
surfaceplots.json and surfaceatlas.json. Each component must agree within
1e-10. Keep complete.json and the commit ID with both live receipts.

### MK-N55–57 and MK-I43–45 · Native 2D commands

In **Kernel Lab → Commands**, choose an example or paste a single expression,
then select **Run native command**. Try these individually.

```wl
Plot[{Sin[x],Cos[x]},{x,0,2 Pi}]
ParametricPlot[{Cos[t],Sin[2 t]},{t,0,2 Pi}]
ListPlot[{{1,2},{2,1},{3,4}}]
ListLinePlot[{1,4,9}]
Graphics[{Circle[],Point[{0,0}],Line[{{0,0},{1,1}}]}]
Show[Graphics[Circle[]],Graphics[{RGBColor[1,0,0],Opacity[1/2],Polygon[{{0,1},{-1,0},{1,0}}]}]]
Manipulate[Plot[a x,{x,0,1}],{a,1,4}]
```

- MK-N55 holds local iterators, resolves implicit products and Pi, and compiles
  real coordinates through the native expression evaluator. Log means natural
  log. The probe differentiates in the original parameter.
- MK-N56 supports point pairs, one-based y data, connected lines, polygons,
  circles with positive scalar radii and scoped RGBColor and Opacity directives
  in Graphics. ListPlot leaves points unconnected.
- MK-N57 preserves layer order in Show. One outer Manipulate can bind a real
  parameter in curve coordinates. Bounds remain constant.
- MK-I43 draws an equal-scale SVG. MK-I44 lets you toggle layers, select a
  curve, move the probe or slider and save the input, setting and probe in
  session history. A missing derivative can coexist with a valid point.
- MK-I45 uses **Review curve in Graph** to stage the selected explicit Plot
  formula with its current parameter and original interval. Review it in
  Graph before adding it. Parametric curves and primitives stay in the preview.

This bounded subset uses machine precision and accepts up to 1024 characters,
256 tokens and 12 layers. The preview samples 160 intervals and checks
midpoints for suspected gaps. Small features or discontinuities can escape
sampling. Options, assignments and general Wolfram evaluation are unsupported.
Geometry Scene Script remains separate.

### D-32 and D-33 · Independent Graph checks

Run in a development checkout with an activated local Wolfram Engine.

```powershell
npm run math:wolfram -- --allow-wolfram --graphplots --graphcontrols
```

D-32 checks 144 position and tangent components across four curves at nine
fractions. D-33 compares 120 position and tangent components at five control
settings and 17 ordered geometry components. Fixed scripts calculate their own
reference values. No editor text is passed to Wolfram. These checks cover
the numeric results, excluding pixel rendering and slider behavior.

Keep graphplots.json, graphcontrols.json and complete.json with the tested
commit. In **Architecture Explorer → Graph checks**, choose the corresponding
experiment and load its receipt. The comparison reconstructs native values
and checks every component against an absolute tolerance of 1e-10.

### MK-N58–60 and MK-I46–48 · Native 3D commands

Open **Kernel Lab → Commands**, choose a 3D example or run one expression.

```wl
Graphics3D[{Sphere[],Cuboid[{2,0,0},{3,1,2}]}]
Graphics3D[{Cylinder[{{0,0,0},{0,0,3}},.5],Cone[{{0,0,3},{0,0,5}},1]}]
Graphics3D[{RGBColor[.2,.5,.8],Tube[{{0,0,0},{1,0,0},{1,1,2}},.1]}]
Graphics3D[{Point[{0,0,1}],Line[{{0,0,0},{1,1,1}}],Polygon[{{0,0,0},{1,0,0},{0,1,0}}]}]
Show[Graphics3D[Rotate[Cuboid[],Pi/4,{0,0,1}]],Graphics3D[Translate[Sphere[],{2,0,0}]]]
Scale[Sphere[{2,0,0},1],2,{0,0,0}]
Manipulate[Graphics3D[Sphere[{0,0,0},r]],{r,.5,5}]
```

- MK-N58–59 resolve native solids, points and paths. A cylinder or cone takes
  two endpoints and an optional radius. The first cone endpoint is its base.
  For each closed solid the cell reports enclosed volume, total area and
  volume centroid. Overlapping objects remain separate.
- MK-N60 applies inner transforms first. Rotate takes a radian angle, a
  nonzero axis and an optional pivot. Scale accepts a positive uniform factor
  and an optional pivot. Both default to the center of the group bounds.
  One outer Manipulate binds a real parameter. Show combines Graphics3D values.
- MK-I46 renders an orthographic preview with orbit, elevation and zoom.
  Running a command leaves the project unchanged. Save 3D study records the
  source, current control and camera settings with the measures in history.
- MK-I47 **Add to Geometry** creates new objects at the current setting.
  Spheres, boxes, circular cylinders and cones use the gallery factory.
  Other primitives enter as editable mesh objects. **Open Mesh snapshot**
  opens the entire batch in Mesh as detached indexed triangles. Points and
  lines have display thickness. Tubes use flat caps and a polygonal sweep.
- MK-I48 **Geometry → Properties → Native 3D command** reconstructs a
  supported primitive from its applied dimensions and world transform.
  **Apply to object** updates one same-type object and keeps its identity,
  name, material and tessellation parameters. The canonical command folds
  supported scales into dimensions. Locked objects and pending parameter
  drafts block command edits. Frusta, noncircular profiles and open
  cylinders or cones cannot round-trip here.

The supported subset accepts up to 1024 characters, 256 tokens and 16
primitives. Use strictly convex planar polygons. The preview sorts triangles
by depth, so transparency and intersecting objects may show overlap artifacts.
Scene Script and the Surface document workflow remain separate.

### D-34 and D-35 · Independent solid checks

In an unpackaged checkout with an activated local Wolfram Engine, run

```powershell
npm run math:wolfram -- --allow-wolfram --solids3d --transforms3d
```

D-34 checks 80 measurements across four region types at four sizes.
D-35 transforms 165 landmark coordinates at five angles with distinct scale
and rotation pivots. The fixed scripts receive no editor input. Preserve
solids3d.json, transforms3d.json and complete.json with the tested commit.
Use **Architecture Explorer → Solid checks** to recompute the native values
and compare the raw entries at an absolute tolerance of 1e-10.

## Math3D Language · MK-L01–03, MK-N61–63, MK-I49–51

Open **Kernel Lab → Commands → Command Explorer**. Search by prefix, inspect a signature and insert its example. Insertion edits the buffer. **Run native command** performs the calculation. Compatibility is bounded by the signature and domain. Syntax-only entries have no execution route. Scene Script and Journey keep their host-selected parsers.

| Input | Result or interaction |
| --- | --- |
| `D[Sin[x],x]` | `Cos[x]`. Inspect the chain rule, native operation and result AST. |
| `D[x^4,{x,2}]` | `12*x^2`. Move the probe to 5 to read 300. Change the order to 1 to edit the source and recompute. |
| `Expand[(x+1)^3]` | `x^3+3*x^2+3*x+1` |
| `Integrate[x^2,x]` | `1/3*x^3` with zero constant |
| `Integrate[x^2,{x,1,-1/2}]` | `-3/8` with oriented rational bounds |
| `Total[Range[5]]` | 15 in the machine-number evaluator |

The symbolic subset uses real x, integer or rational coefficients, orders 1–4 and the existing native AST limits. A conditional derivative is refused. Expansion and integration require rational polynomials in x. Numerical probes are approximations. Numeric heads include binary Plus, Times and Power, unary Abs, Log and Exp, Length on real vectors and Range for positive integers through 16. There is no assignment, automatic external evaluation or implicit conversion between project grammars.

Use **Add command to notebook** to append a first derivative, expansion or indefinite integral accepted by the polynomial notebook. Or choose **Notebook → Insert Math3D command**. The cell stores an editable operation and normalized mathematical input and reuses the existing proof and replay path. Higher orders, definite bounds, transcendental formulas and inputs outside the notebook budget stay in Commands.

### Registry and acceptance

See [the pinned baseline](language/baseline.md) and [the generated inventory](language/inventory.md). Run from the repository root after installing both dependency sets.

```sh
node tools/math/language/inventory.mjs --check
npm --prefix renderer test -- src/math/language src/math/native src/kernel/commandNotebook src/kernel/wolframSpectral
npm run test:geometry:scene-script:unit
```

Omit `--check` to refresh the inventory. Both modes produce `output/math/commands.json`. Every executable entry must run its standalone example. The example check only establishes callability. The 89 catalog expectations remain proposed until individually qualified.

### Wolfram D-36 and D-37

In **Architecture → Symbolic checks**, D-36 samples five derivative expressions and D-37 samples polynomial expansion, a primitive and oriented integrals. Each series has nine abscissae from −2 to 2. Compare 45 and 27 real entries at absolute tolerance 1e-10. These finite samples do not certify general symbolic equivalence.

```sh
npm run math:wolfram -- --allow-wolfram --derivatives --polynomials
```

Requires a configured local Engine. Retain derivatives.json, polynomials.json and complete.json for the same commit and run. The scripts use only fixed expressions. Importing the two receipts recomputes native values and differences. Formula tests and local replay alone cannot establish live Engine agreement.

### MK-L04–06 · source, types and plan preview

In **Kernel Lab → Commands**, select **Preview plan**. The preview lists nested calls, bound variables and effects. Select a step or diagnostic to highlight its source. Editing clears the old preview. Preview never opens a provider or writes a document. The single-command Run button remains separate. Semicolon-separated programs are available for inspection only.

| Source | Expected behavior |
| --- | --- |
| `1/3 + 1/6` | Exact 1/2, plus a separate numerical approximation |
| `Rational[-12,18]` | Exact −2/3 |
| `1.0/2` | Machine value 0.5 |
| `Factor[3/2*(x-1)^2*(x+2)]` | Retain the unit and repeated factors over the rationals |
| `Simplify[Sin[x]^2+Cos[x]^2]` | 1 in the real-x symbolic profile |
| `Simplify[Sqrt[x^2]]` | Abs[x]. Change the assumption to x > 0 to obtain x. Probes outside that assumption are unavailable. |
| `D[x^2,x]; M3DSceneAdd["ball",Sphere[]]` | The preview identifies a document write. Missing expected revision produces LANG008. No object is created. |
| `Button["Go",Run["x"]]` | The planner inspects held actions and rejects external execution. |

Notebook accepts editable polynomial Factor and Simplify commands within its existing coefficient and degree limits. Conditional simplifications are ineligible because the current Notebook schema cannot preserve an extra assumption. Partial factorizations remain unsupported.

The core exports `parseLanguage`, `lowerLanguage`, `planLanguage` and `runLanguageCommand`. The latter preserves exact closed integer arithmetic and rational constants. Existing numerical callers can continue using `runNativeCommand`. An accepted plan describes the operation and its effects. Algebraic solvability, resource checks and domain restrictions can still fail during calculation.

- Source retains the original UTF-16 offsets. End offsets are exclusive. Lines and columns start at one. Syntax limits are 4096 characters, 768 tokens and depth 48. A command cell accepts 1024 characters and 256 tokens.
- Lowering preserves decimal provenance, uses the v1 validator and keeps local symbols separate from outer assumptions and unit annotations. The first graphics payload supports Point, Line and Polygon. Graph, Surface and Geometry keep their specialized adapters.
- Planning checks nested actions, source generation, cancellation, work and estimated storage. These are cooperative planning limits. A persistent intent requires matching current and expected revisions, and the returned plan cannot commit it.
- Optional routes are disabled by default. An explicit domain, provider permission and availability are required. The only external candidate is a validated polynomial coefficient vector for a supported operation. A missing pinned provider blocks the request. No source, command action or session crosses IPC.
- Scene Script and Journey keep their host-selected parsers and existing documents. See [the batch evidence](language/batch-a.md).

### Wolfram D-38 and D-39

Run `npm run math:wolfram -- --allow-wolfram --rationals --reductions` with an activated local WolframScript installation. Open **Architecture → Symbolic checks** and load the corresponding local receipt. D-38 compares reduced numerators, denominators and sums. D-39 samples factored polynomials, a trigonometric identity and the real square root of a square. Each fixture covers 27 numbers. Replay validates the input structure and recomputes the comparison using an absolute tolerance of 1e-10. Finite samples cannot certify general equivalence.

### Kernel Lab session, Graph and Geometry (MK-L07–09, MK-N67–69, MK-I55–57)

In **Kernel Lab → Commands**, choose **Create box1** and run the program. Inspect the ordered edits and the procedural Scene Script snapshot. **Apply to Geometry** creates the box. **Discard preview** leaves both the scene and the current definitions unchanged.

```wolfram
M3DSceneAdd["box1", M3DBox[{1,2,3}, "Color" -> "#ff0000"]];
M3DSceneSet["box1", "Width" -> 4, "Opacity" -> 0.5];
M3DSceneHide["box1"];
M3DSceneShow["box1"];
M3DSelect["box1"]
```

Return to Commands and choose **Update box1 and plot**. Run the program and inspect the graph and pending width before applying it.

```wolfram
f = x^3 - 3*x + 1;
d = D[f,x];
w = d /. x -> 2;
M3DSceneSet["box1", "Width" -> w];
Plot[d,{x,-3,3}]
```

The stored derivative is 3x² − 3. Its zeros are −1 and 1. Substitution gives the exact integer 9, which becomes the new box width on apply. Running the graph alone creates no scene object. Graph receives a copy of the active formula and its domain through **Review curve in Graph**. The formula stays editable. Changes to definitions, sample counts and viewport limits do not follow the copy.

| Command | Scope |
|---|---|
| `a=3;` or `Set[a,3]` | Immediate exact scalar or expression in x. A final semicolon suppresses ordinary output. Up to 64 names starting with a lowercase letter. Clear definitions or reload to reset. |
| `D[f,x]` or `D[f,{x,2}]` | Existing native differentiator, orders 1–4. A changed input definition requires re-evaluating the derivative. |
| `d /. x -> -1/2` or `ReplaceAll[d,Rule[x,-1/2]]` | One structural replacement of x. The inserted expression is not recursively rewritten. |
| `Plot[d,{x,-3,3},PlotPoints->121,PlotRange->{-4,25}]` | Local iterator, 5–513 sample points and optional vertical range. Missing samples and suspected gaps break the plotted line. |
| `M3DBox[{1,2,3}]` | Pure descriptor with the legacy box position and procedural defaults. Width, Height and Depth accept 0.1–10, Opacity accepts 0–1 and Color accepts a quoted six-digit hex color. |
| `M3DSceneAdd`, `M3DSceneSet`, `M3DSceneHide`, `M3DSceneShow`, `M3DSelect` | Quoted stable IDs within the current scene. Add and property edits support procedural boxes. Duplicate IDs, unknown targets, locked edits and stale previews are rejected. |

For a persistent editor call `createLanguageSession()` once per owner, then `.run(source)` for each submission. Programs containing writes need matching `expectedRevision` and `currentRevision`. The Commands UI evaluates on a fork and submits the typed intents to the procedural executor for validation. Only explicit apply publishes the fork and the scene. The low-level session engine has no document access. Scene Script continues to use its original parser. Cross-workspace grouped undo and persistent live bindings are outside this batch.

### Wolfram D-40 and D-41

Run `npm run math:wolfram -- --allow-wolfram --definitions --sessionplots` with an activated local WolframScript installation. In **Architecture → Symbolic checks**, open the matching experiment and load its local receipt.

- D-40 compares 27 original, differentiated and reassigned polynomial values over a nine-point half-integer grid.
- D-41 compares 21 values covering ordinates, slopes, domain endpoints and the proposed width. Wolfram supplies mathematical reference values. The native tests separately verify rendering gaps, box placement, selection and Scene Script equivalence.

The replay recomputes native values and checks a tolerance of 1e-10. Passing native fixture tests alone does not establish a live Wolfram comparison.

### GC-19–24 · Graph and Curves qualification

Run `node tools/math/curveAcceptance.mjs` after installing the root and renderer dependencies.
Use `npm run build:web` and add `--web` for Chromium. Each candidate gets a manifest and
logs in `output/curve-acceptance/<commit>`. Repeat on the integrated revision.
The Atlas comparison retains 169 object rows across 149 entries. The 154 explicit,
parametric and polar promotions retain endpoint flags. The remaining 15 implicit cases
require component selection and use their own snapshots.

Try `ParametricPlot[{Cos[t],Sin[t]},{t,0,2 Pi}]`, review the layer in Graph, then
open Linked trace study in the inspector. Preview and keep a trace, freeze it, export
history and undo. Reopen validates each record against its stored document offline.
These archives are separate from the main project file. Refresh follows the original
document and tracked ID. Fork creates a new study ID. Detach keeps source provenance.
The trace is a sampled chord sum. Refinement differences are diagnostics and sampled
gaps cannot exclude every hidden discontinuity. The envelope helper covers the bounded
parabola tangent family only.

For a separate activated-kernel comparison run
`npm run math:wolfram -- --allow-wolfram --curveinvariants`. Keep the receipt and
complete manifest together. Imported comparisons are numerical observations.
For an implicit integer polynomial, use Exact plane curve to request Docker Sage.
The operation returns real algebraic points, tangent multiplicities and slopes over AA.
The whole-equation result does not certify membership in a particular sampled walk.
No optional service is invoked by a slider or preview. Installed apps, physical touch,
locale coverage, live providers and machine-specific interaction limits require separate runs.

Use `node tools/math/curvePreview.cjs` to benchmark the Graph sampling hook, its
worker and a minimal SVG plot in headless Chromium. The script runs one cold and
100 sequential warm radius edits. It records frame timings, sample counts, cached
samples and requests. It excludes the full application shell. Run on the same
hardware and load for comparisons. The measurements have no CI time threshold.

### MK-L10–12 · Shared commands and grouped Geometry edits

This developer preview links the **ƒx** button, **Kernel Lab → Commands** and **Notebook → Session command cells**. Each editor keeps its own draft and shares the current native definitions. Notebook cells run individually. Editing source marks the previous result stale. Command history keeps the last 24 receipts with the submitted source, origin, typed result and hashes.

Choose **Derivative → box → plot** with a free `box1` ID. Review the plot and changes, then choose **Apply to Geometry**. In the editor, Ctrl or Cmd + Enter runs or previews. Add Shift to apply an existing preview. The same revision checks cover both shortcuts and buttons. A changed scene or session requires a fresh preview.

```wolfram
f=x^3-3*x+1; d=D[f,x]; w=d /. x->2;
M3DSceneAdd["box1",M3DBox[{1,2,3}]];
M3DSceneSet["box1","Width"->w]; M3DSelect["box1"];
Plot[d,{x,-3,3}]
```

The position is (1, 2, 3) and the committed width is 9. Undo and redo act on the whole Geometry edit and restore selection. Historical receipts stay available and the session retains its definitions. A transaction cannot combine writes to different document owners. Existing Scene Script remains a separate input format.

In Geometry, **Copy as commands** generates an add command for a free ID. **Edit as commands** targets the existing box. Copy includes the anchor, dimensions, color, opacity, visibility and selection when applicable. It omits rotation, scale, subdivisions, labels, groups and surface finish.

**Local command project** saves one draft, receipts and referenced or selected procedural boxes on this device. Review before restoring. Matching boxes are updated by stable ID and unrelated objects remain in place. A locked ID or collision with a different object type blocks the restore. Reopen clears live definitions and evaluates no source. This focused project format limits snapshots to 128 boxes and two million JSON characters.

#### Native CLI

Build once with `npm run build:math`. The CLI emits JSON and exits nonzero for invalid or blocked input. Pass a quoted program or `-` for standard input. The following commands work without optional providers.

```sh
node output/math/languageCli.cjs --plan --example
node output/math/languageCli.cjs --evaluate --example
node output/math/languageCli.cjs --evaluate --example --apply --save study.json
node output/math/languageCli.cjs --open study.json
node --test tools/math/languageCli.test.mjs
```

Evaluation previews writes unless explicitly applied. Saving requires a new file. An open project can supply Geometry for a subsequent evaluation in the same invocation. The CLI uses the shared native registry and blocks frontend actions.

#### Wolfram D-42 and D-43

On a host with an activated Engine, run `npm run math:wolfram -- --allow-wolfram --boxmetrics --programplots`. Open **Architecture → Symbolic checks** and load the matching reference files.

- D-42 compares volume, surface area and space diagonal for nine boxes of width 1 + 2x², height 2 and depth 3. The native side measures dimensions after a commit to an isolated scene.
- D-43 differentiates x⁴/4 − x² + 5x. The nine tangent lines give 27 ordinates, slopes and intercepts. The final three values are the box dimensions (9, 2, 3).

The native suite tests analytic expectations, altered values and incomplete input. A live comparison additionally requires fresh Engine output.

### MK-L13–15 · Scene Script and Journey migration

In **Geometry → Procedural → Scene Script** or **Architecture → Journey builder**, choose **Preview translation**. Both text areas are independent working copies. Choose a line in the report to locate its original text, or **Locate command** for the mapped command. Changing either copy invalidates the mapping. **Refresh translation** rebuilds the command copy. Cancel leaves the editor, history, selection and project unchanged.

The scene adapter parses the existing grammar and checks the proposed program against the legacy result, including stable IDs and selection. It supports add, set, visibility, selection, delete and clear. Box dimensions, anchor at creation, color, opacity and visibility have command equivalents. The report lists omitted fields and unsupported shapes. Strict export requires matching scene hashes, no losses and an unchanged scene. The preview accepts up to 128 operations within its bounded snapshot budget.

- `M3DSceneDelete["box1"]` and `M3DSceneClear[]` list the affected procedural IDs before commit. Locks and tracked dependent constructions block removal. Imported datasets stay attached. Apply and undo use the existing grouped history.
- Scene Script `show a` changes visibility. Journey `out = show a` reports a value. Graphics `Show[…]` composes layers.
- Journey v1 retains its original validator and 32-step ceiling. The migration plan preserves step IDs, output labels, dependencies, revision, policy and hashes. Local aliases such as `j1` avoid conflicts with the plot variable. **Check native plan** runs in isolation. Verification and rational roots remain typed plan steps. Strict plain-text export is disabled when it would drop evidence, intermediate outputs or unsupported operations. Use **Run journey** for the original workflow.

After `npm run build:math`, inspect a file or pipe UTF-8 input to `-`. Preview writes no files. The explicit export flag requires an unused destination.

```sh
node output/math/languageCli.cjs --translate-scene input.txt
node output/math/languageCli.cjs --translate-scene input.txt --export draft.m3dlang
node output/math/languageCli.cjs --translate-journey journey.json --check
```

D-44 compares 54 lower and upper mesh coordinates for nine translated box scenes. D-45 compares 23 Journey values covering derivative samples, slopes, exact roots and coefficients. Run `npm run math:wolfram -- --allow-wolfram --scenebounds --journeyroots` on an activated host and import the receipts under **Architecture → Symbolic checks**. The fixed Wolfram programs receive no user source.

### MK-L16–18 · Construction identity and replay

In **Geometry → Procedural → Scene Script**, choose **Construction exports**. Check the selected ID, dimensions and visibility before downloading either file.

| File | Reproduces | Limitations |
| --- | --- | --- |
| `scene.snapshot.json` | Current representable objects, stable IDs and selection | Frozen state only. It cannot recover the order of earlier actions. |
| `scene.history.json` | A baseline and up to 32 retained edit groups, including the original sources and resolved Scene Script operations | Includes applied edits since the latest restore. Undo excludes a group and redo restores it. Unrecorded state changes block export. |

Use **Check exported file in isolation** to reconstruct either file in a temporary scene. The reader checks the version, digest, selection and per-step scene hashes. It uses resolved procedural operations. Saved native source and provider requests stay inert. Both files report omitted datasets, locks and tracked dependencies. Check the original sources in history before sharing.

In **Scratch**, open **Inspect construction graph** in the script editor. Scene paths identify nodes by ID while labels can change. Diagnostics identify missing references, duplicate names, cycles and unsupported nodes. The export checks a graph round trip through the existing single `scratch_scene` object.

#### Acceptance exercise

1. Run `clear` and `add box as linked width=4` on separate lines in Scene Script.
2. Open the command bar. Preview `M3DSceneSet["linked","Width"->9]` with Ctrl+Enter and apply with Ctrl+Shift+Enter.
3. Run `set linked width=6` in Scene Script. Undo twice to recover 9 and 4. Redo twice to recover 9 and 6. The active object stays `linked`.
4. In **Local command project**, save both drafts and the referenced or selected boxes. Review and restore after a reload. Matching IDs update in place. Restoring executes neither draft. Older command projects remain readable.
5. Turn on **Scene Script only** in the procedural editor to hide the Geometry command shortcuts and translation controls for this session. The legacy script editor, capture and execution remain available.

In the browser, open the object inspector and set the width of `linked` to 8. Check that the recorded edits include `set linked width=8`. Undo restores width 6 and the selection.

The shared browser and Electron test compares canonical object state and fits the camera before each frame. The selected box must cover over 4% of the WebGL frame, with less than 2% relative variation between the two renderings. The desktop suite also runs against the installed candidate when its job is enabled.

#### Wolfram D-46 and D-47

On an activated machine, run `npm run math:wolfram -- --allow-wolfram --graphidentity --editreplay`. Check the receipts in **Architecture → Symbolic checks**.

- D-46 checks three midpoint coordinates and the half-length for nine segments after Scratch export and reimport.
- D-47 checks width and volume after each of three edits and two undos at nine exact inputs. The final input gives widths 4, 9, 6, 9, 4.

### MK-L19–24 · Interactive controls and reusable tools

Open the **Math3D command bar** or **Kernel Lab → Commands**. Run each example separately with Ctrl+Enter. A command cell owns its local controls. Moving a plot slider leaves the project and shared definitions unchanged.

```wolfram
Manipulate[Plot[Sin[a*x],{x,-Pi,Pi}],{{a,2},1,5,1}]
```

```wolfram
DynamicModule[{x=2,enabled=True},
 Panel[Column[{Row[{"Input",InputField[Dynamic[x],Number]}],
   Slider[Dynamic[x],{1,5,1}], Dynamic[x^2],
   Button["Reset x",x=2],Checkbox[Dynamic[enabled]],Dynamic[enabled]}]]]
```

The native subset accepts a single bounded real parameter in a scalar expression or supported 2D plot. Use a step for discrete values. The control language also admits Row, Column, Grid, Panel, local numeric and Boolean values, and inert text Cell and Notebook descriptions. Numeric expressions support arithmetic, Pi, Sin, Cos, Tan, Abs, Sqrt, Log and Exp. Prefix assignments in a control program initialize private values. A button can assign a declared local only. The CLI returns the view description and never invokes an action.

#### Bind an existing box

1. In Geometry → Procedural → Scene Script, run `add box as linked width=9` with a free ID.
2. Open **Project tools** and choose **Add derivative slider**. This inserts `Manipulate[3*a^2-3,{{a,2},1,5,1}]`, the derivative of `x^3-3*x+1` evaluated at `x=a`. You can also choose **Keep as project tool** after running your own scalar Manipulate.
3. Choose `linked` and **effective width**. **Apply snapshot** copies the current result once. **Bind live** links the source, private parameter and stable box ID. Expand **Binding** to inspect the references.
4. Drag from 2 to 3. The length preview changes from 9 to 24. Escape cancels the gesture. Release commits one scene operation. Undo restores 2 and 9, redo restores 3 and 24. At 1, the result is zero and the control rejects the invalid dimension.
5. The existing raw width, height and depth bounds are 0.1–10. Effective width is local width multiplied by X scale, before rotation. Its binding changes X scale and reserves both inputs. With raw width 9, the scale is 8/3 at 24. Choose **Detach** before editing an owned input directly.
6. **Pin to toolbar** places a shortcut. Save through **Local command project → Save command project**. Review and restore after a reload. Only explicitly kept tools and referenced or selected boxes are included. Unsupported tool versions and missing workspaces produce diagnostics while other content remains available.

#### Record and replay

Choose **Start recording**, then apply supported Geometry creation, parameter updates or selection commands. Reopen **Project tools** to add a selected target ID or an effective-width measurement. Choose a name and **Save recorded tool**. You can pin the recording. **Preview replay** runs on a separate scene and shows the changes and measurements. **Apply replay** checks the current revision and commits the group once. An add requires a free ID and an update requires an existing target.

The source list links each line to its action ID and origin. Measurements are annotations in that source and run during tool replay. Hover, camera motion and intermediate slider positions are excluded. Reported unsupported steps block saving and strict replay. The recorder covers only the selected operations above. A command project holds up to 24 tools with up to 64 actions per recording.

## Scientific commands (MK-L25–30)

Run the following examples in Kernel Lab → Commands, a notebook command cell, the shared command bar, or the native language CLI. The original Scene Script remains available in Geometry. These commands implement a bounded Wolfram-style subset.

```text
a=2; f[x_]:=a*x; g[x_]=a*x; a=4; {f[3],g[3]}
Map[f,Range[3]]
Module[{a=3},Table[a*i,{i,1,3}]]
{1,2} /. x_Integer :> x+1
Hold[2+3]
```

The first command returns `{12,6}`. The delayed body reads the current value of `a` on each call. The immediate definition captured 2. Run the second line in the same session, or include the definition in the same CLI invocation. A failed program discards every definition and pending edit in the group. Use `Clear[f]` to remove a definition.

- One named argument per function. Blank types include Integer, Rational, Symbol and List. Sequence patterns and arbitrary held actions are rejected.
- Use one-based `Part[list,index]` or `list[[index]]`. Map accepts Abs or a defined function. Table and Sum use one unit-step integer iterator. Range, Table and Sum admit up to 128 elements per iterator, subject to the shared work and output bounds.
- Definitions are session-local. A saved receipt contains the submitted program and result. Opening the history does not execute saved definitions.

### Exact results and numerical estimates

| Example | Supported result |
| --- | --- |
| `Solve[x^2==2,x,Reals]` | Exact rules with multiplicity and substitution checks. Degree at most two in x over rational coefficients. The default domain includes complex roots. |
| `FullSimplify[Sqrt[x^2],x>0]` | Uses the same guarded real rules as Simplify. Without the sign assumption the answer is Abs[x]. |
| `Cancel[(x^2-1)/(x-1)]` | Reduced quotient and the original nonzero-denominator condition. Together combines sums of polynomial quotients. |
| `Integrate[x^2,{x,0,1}]` | Exact rational result. Unsupported symbolic integrands remain errors. |
| `NIntegrate[Exp[-x^2],{x,-1,1}]` | Adaptive Simpson estimate on a finite interval, with evaluation count, estimated error and orientation. The estimator assumes a smooth real integrand. |
| `Limit[Sin[x]/x,x->0]` | The two-sided real sine limit. General symbolic limits are outside this profile. |
| `LinearSolve[{{2,1},{1,2}},{1,0}]` | Exact rational solution with residual. Decimal systems use binary64 LU with a reciprocal condition estimate and a warning for near-singularity. |
| `Inverse[{{2,1},{1,2}}].{{2,1},{1,2}}` | Exact identity. Dot, Transpose and MatrixRank also accept rectangular rational matrices where defined. |

Select **Calculation evidence** for the method and diagnostics. `N[expr]` requests binary64. Arbitrary precision is unavailable. The context-specific quantum evaluator and the existing machine-number API keep their previous semantics.

### Chart and mesh studies

```text
M3DMetricTensor[Plot3D[x*y,{x,0,1},{y,0,1}],{1/2,1/2}]
M3DGeodesic[Plot3D[x*y,{x,0,1},{y,0,1}],{1/2,1/2},{1/10,0},1]
M3DReport[ParametricPlot3D[{Cosh[v] Cos[u],Cosh[v] Sin[u],v},{u,0,2 Pi},{v,-1.25,1.25}]]
```

Use the same surface and parameter pair with M3DFundamentalForms, M3DPrincipalDirections, M3DPrincipalCurvatures and M3DGaussianCurvature. At an umbilic, individual principal directions are unavailable. Geodesics stop at chart boundaries or singularities.

M3DMeshFrom and M3DMeshQuality take an analytic plot and a side length of 9, 17 or 33. M3DRefine takes 17 or 33 and returns the refined mesh with comparison data from the coarser levels. M3DReport compares all three levels at the same qualified interior parameter pairs. Curvatures use automatic differentiation and binary64 arithmetic. The independent mesh estimate uses float32 positions and the triangle estimator shared with Mesh. Every level records its source and buffer checksum.

A pure preview leaves the document unchanged. **Open editable Surface copy** preserves the analytic definition. The separate Geometry and Mesh actions create a frozen 17 × 17 open chart, with source identity and revision. Endpoints remain separate even if their positions coincide. A snapshot cannot follow later source edits. Missing, stale, changed or degenerate samples block transfer.

## Scientific studies · MK-L37–44, MK-N79–86 and MK-I67–69

Open **Scientific studies** in the native editor or command bar. Each control inserts
source. Run explicitly to calculate. Command Explorer lists the exact accepted arities.
The Language 1 preview fixture set remains unchanged.

| Area | Example | Admitted scope |
| --- | --- | --- |
| Spectrum | `Eigensystem[{{2,1},{1,2}}]` | Hermitian, descending absolute eigenvalue, vectors in rows with complex pairs |
| Density | `M3DPartialTrace[M3DDensityMatrix[{1/Sqrt[2],0,0,1/Sqrt[2]}],2,1]` | Keep A (1) or B (2) in computational order A then B |
| Channel | `M3DQubitChannel[M3DDensityMatrix[{1,0}],3,1/2,0]` | Relaxation (1), dephasing (2), depolarization (3), target 0 first |
| Measurement | `M3DMeasure[M3DDensityMatrix[{1,0}],1,0,100,42]` | X, Y, Z indexed 1–3. Simulated counts separate from Born probabilities |
| Tomography | `M3DPairTomography[M3DDensityMatrix[{1,0,0,0}],256,42]` | Nine settings, 15 raw and fitted moments, 95% confidence |
| Arithmetic | `LCM[84,30]` | Signed integer literals up to 64 digits. No extension-field operations |
| Topology | `M3DBettiNumbers[{{0,1,2},{0,1,3},{0,2,3},{1,2,3}}]` | Closed triangle lists, two incidences per edge over Z/2Z. No integer torsion claim |
| Cartesian fields | `Curl[{-y,x,0},{x,y,z}]` | Real Cartesian integer polynomials with explicit x, y, z order |
| Dataset | `M3DTorusSweep[1,4,1,7]` | Uniform inclusive major radii, fixed tube radius, validity mask for R > r |

The bounded sweep uses analytic ring-torus area and Gaussian curvature at the
inner and outer equators. Save CSV for values and study JSON for settings and
evidence. The editor runs at most 256 rows synchronously. The core API also
accepts a progress callback and an abort signal. Persistent project jobs,
full algebra object exchange and live external comparisons remain separate.
