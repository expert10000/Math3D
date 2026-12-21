# Native runtime 1

MK-L45–48, MK-N87–90 and MK-I70–73 extend the shared session evaluator. The profile covers the signatures returned by discovery, subject to each signature's domain and the plan for the actual arguments. It does not import Wolfram packages or invoke external engines.

## Evaluate a program

Run `npm run build:math`. Pass a versioned JSON request as one argument to `node output/math/languageCli.cjs --api`, or pass `-` and send JSON on stdin. The original CLI modes remain available.

```json
{"version":1,"op":"evaluate","source":"a=1/3;a+1/6"}
```

The embedded API uses the same protocol. It needs no UI, browser, Electron or provider.

```ts
import { createNativeRuntime } from "@math3d/core";
const runtime = createNativeRuntime();
const source = "a=1/3;a+1/6";
const request = {version:1, op:"evaluate", source} as const;
const first = runtime.execute(request);
if (first.evidence) {
  const replay = runtime.execute({...request, op:"replay", expected:first.evidence});
  console.log(replay.status, replay.result);
}
```

Each request starts a private session. Include earlier definitions in the program for deterministic results. The program and package definitions together must fit 1024 characters and 256 tokens. Requests are limited to 16384 JSON characters.

| Operation | Input | Result |
|---|---|---|
| discover | Optional prefix such as GCD | Matching signatures, effects, domains, examples and help |
| plan | source and optional packages | Native plan without execution |
| evaluate | Same as plan | Result snapshot, precision status, package pins and evidence |
| replay | Same as evaluate plus expected evidence | Fresh execution and comparison, including the original source and package bodies |
| batch | sources containing 1–8 programs | Independent outcomes in order. A failure or output cap yields partial status |

Exit 0 covers ready, exact, approximate and model outputs. Exit 1 covers invalid, unsupported and mismatched requests. Exit 3 means partial. Exit 130 means cancelled. Use an AbortSignal with execute. The CLI flag `--cancel` tests cancellation before dispatch. To interrupt an active browser job use **Cancel calculation**. A synchronous host needs its own worker for mid-call interruption.

The JSON interface has no document authority. Frontend commands such as NotebookPut return LANG007. Hosts with a scene use stageProgram and commitProjectProgram in the project adapter, passing their current SceneOwner, expected revision and explicit permission. The existing CLI previews scene edits and requires `--apply` to commit. The same transaction guard checks the session and prevents duplicate commits.

## Package example

In Kernel Lab open Commands, then **Native runtime · isolated session** and **Local command packages**. Paste an array of declarations and activate explicitly. Moving the slider runs the function in the isolated worker. Unloading clears its definitions and pending results. No project data changes.

```json
[{"namespace":"curves","version":"1.0.0","profile":"native/1","requires":[],"exports":[{"name":"height","body":"x^2+1"}],"views":[{"name":"height","min":-5,"max":5,"initial":2}]}]
```

An API caller supplies this array as packages. To call height from another package, include both packages and list `curves@1.0.0` in the second declaration's requires. Exports have distinct lowercase-leading names. Up to eight packages may each define one to four functions and up to four integer sliders. Bodies allow x, small integers, arithmetic, literal powers through eight and at most one call to a direct dependency. Cycles, missing pins, conflicting names, free symbols, hidden assignments, scene edits and host actions are rejected.

## Qualification

The worker uses the scientific execution broker with one active job per inspector, a 15-second deadline and generation checks. Editing the command, unloading packages or cancelling invalidates pending delivery. Only pure requests are cached, up to eight entries and 32768 serialized characters per result. Replay bypasses the cache. Native profile, algorithm version, tokens, source and declarations are part of the key. Numeric precision and domains follow the source and pinned profile.

Run these from the repository root with Chromium installed.

```sh
npm run build:math
node --test tools/math/languageCli.test.mjs
node tools/math/language/inventory.mjs --check
node tools/math/language/profile.mjs --browser --check
node tools/math/language/runtime.mjs
npm --prefix renderer test -- src/math/languageRuntime src/kernel/languageEvidence src/kernel/commandProject
```

The original 89 fixtures are unchanged. WL090–099 compare CLI, API and Chromium results, check scientific invariants and replay the recorded result. Architecture Explorer exposes the additional examples for inspection. The generated runtime-profile.json includes platform, CPU, process peak RSS and p50/p95 for 40 parse, lowering including parsing, cold and warm runs. These are local observations for one arithmetic input. Browser tests also exercise package activation, cancellation and replay in the production application. Installed Windows, Android, Sage, Wolfram and cross-device performance need separate evidence.
