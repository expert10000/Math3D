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
