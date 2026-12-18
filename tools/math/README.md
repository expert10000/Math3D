# Mathematical execution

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

Open Kernel Lab and choose **Theorem graph** to navigate five mathematical justifications and their prerequisites. Use **Journey builder** to start with Algebra or Torus, enter DSL or paste a JSON definition. Select an engine, apply the current runtime restrictions, and add named outputs using earlier steps. Structured edits switch the editor to JSON. Run, inspect job evidence and export the definition or complete receipt. Save stores one local definition with its last manifest. Reopen and replay regenerate the results. Editing invalidates prior evidence. Creating a Workbook copies the definition, named outputs and manifest into the existing stages.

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
