# Math3D Language 1 preview

See [Native runtime 1](runtime.md) for the versioned API, package declarations, worker controls and WL090–099 qualification.

Use the [89 example results](profile.md) to check one input on one platform. The [inventory](./) also includes proposed signatures. A parser entry, a catalog label or a checked example does not qualify every expression with the same head. This preview covers a bounded Wolfram-style subset.

## Try it in Math3D

1. Keep existing projects in their current format. The Geometry Scene Script editor and the mathematical Commands editor remain separate. Existing scene scripts, Journey documents and kernel notebooks need no conversion.
2. Open Commands and run `D[x^3,x]`. Open Kernel Lab’s API and CLI explorer, choose a baseline fixture, then inspect its source, spans, plan, handler trace and result. The recorded example status is separate from the current run.
3. For an independent check choose the derivative, rational roots or determinant comparison. Only typed coefficient or matrix rows in the real domain are sent. Local runtime policy and discovery determine provider availability. Replay requires the original fixture and versions. Review each route and check separately.
4. To transfer a program, use **Portable source and manifest**. A standard arithmetic or plot program such as `a=2;Plot[a*x,{x,0,1}]` can be copied into an empty session. The source preserves expressions, without prior bindings or execution history. A manifest records original text, omitted effects and required IDs. Math3D actions and dependent statements are withheld from plain source. Resolve missing project IDs before import. Opening a file stages text for review. Copying it to the editor still requires an explicit run.
5. In Commands, run `nb=NotebookPut[Notebook[{Cell["Radius study","Title"]}]]`, then `NotebookWrite[nb,Cell["Note","Text"]]`. Select a cell to replace it, or insert after a row. The viewer keeps up to 64 receipts in local browser storage, limited to 1 MiB of serialized characters. Reopening validates the saved data. **Verify replay** runs the selected receipt against its recorded input and compares the new checksum without changing the current document.

## Evidence scope

| Platform | Evidence for this preview | Boundary |
|---|---|---|
| Linux x64 CLI, Node 24 | 72 matches, 14 control models, 3 frontend-required diagnostics | Isolated process for each example, offline native execution |
| Chromium kernel, Linux x64 | 72 matches, 14 control models, 3 notebook action models | Browser bundle, no platform-specific integration implied |
| Production web app | Selected Playwright journeys including title, edit, reload, replay, inert file import, Geometry and Mesh | Only the journeys exercised |
| Desktop from source | Unverified | Requires an Electron run |
| Installed Windows | Unverified | Requires installed application evidence |
| Packaged Linux | Unverified | Requires a package run |
| Android | Unverified | Requires device or emulator evidence |
| Sage and Wolfram | Unavailable locally | No live provider result or D-series receipt claimed |

Core examples WL001–052 use normalized results, including three specified equivalent forms and absolute tolerance 1e-10 for WL043 and WL046. Integer comparisons here use infix unsigned literals. Graphics WL053–070 use explicit object, layer and sample invariants. UI WL071–084 checks the initial model. WL085–086 check inert cell/document data. WL087–089 check frontend actions in the browser model and require LANG007 on the CLI.

A **match** covers only the tested value or structural invariant. **Model only** covers the checked state, without qualifying the full interaction. **Frontend required** is the expected refusal in a headless environment. **Blocked** indicates refusal by policy or limits. **Unsupported** indicates that execution could not produce an admitted result. **Mismatch** means execution produced a different result. **Unavailable** and **unverified** provide no positive evidence. An unexpected status fails the check and prevents regeneration of the published table.

The in-process evaluator checks bounded syntax, work, elapsed time, output and estimated memory. Abort and generation checks run at cooperative checkpoints before committing. These checks do not preempt a synchronous native call or provide OS isolation. Checksums detect changes relative to a saved receipt and do not authenticate its origin. Imported code never authorizes external execution.

## Reproduce from the repository root

After installing the root and renderer dependencies, run the following commands.

```sh
npm run build:math
node tools/math/language/inventory.mjs --check
node --test tools/math/languageCli.test.mjs
npx playwright install chromium
node tools/math/language/profile.mjs --browser --check
```

The last command compares the generated table and explorer data against the checked-in copies. Omit `--check` to regenerate both after reviewing a deliberate change. Omit `--browser` for CLI-only diagnostics. The run writes `output/math/platform-evidence.json` with example IDs, owners, observed statuses, host platform, Node version, elapsed time and the controller process peak RSS. This measurement excludes child process memory. To check interactions separately, build the web application and run the kernel Playwright suite.

Full release qualification remains open until the platform runs, independent providers, SC01–08 and both flagship workflows have current evidence.
