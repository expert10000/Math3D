# MK-L01 · native language baseline

Audited 19 December 2026. Main was 5f038640cc2231868af29b53abf38f23df29433e. The combined source under test was 8b6b9543586d4c3867db38c68a287eb670d2f69d.

| PR | Head | State at audit | Shared work |
| --- | --- | --- | --- |
| 178 | c385fe5 | merged 7ddbfe8 | Bell commands, references and evidence |
| 179 | 0edca17 | merged 9894982 | NativeCommandCell and matrix parser |
| 180 | 1193197 | merged 5f03864 | Surface adapter and Lab integration |
| 181 | 38120be | pending Graph2D | shared plot syntax, graph adapter |
| 182 | 8b6b954 | passed on 181 | shared syntax, solid adapter and Geometry transfer |

The heads form one ancestry chain. The tree at 1193197 equals that at 5f03864. All five touch the core barrel, reference UI, kernel workflow and evidence CLI. From 179 they also share the numeric dispatcher and editor. Retain the chain without cherry-picks and preserve D-26 through D-35.

## Reproduction on Linux, Node 24, optional engines absent

- `npm run test:geometry:scene-script:unit` passed 18 tests across three files. Preserve add, set, hide, show, select, delete and serializer semantics.
- `npm --prefix renderer test -- src/math/native src/math/mathematical src/kernel/mathJourney src/kernel/mathNotebook` passed 715 tests across 41 files. Includes numeric, graph, solid and surface examples, exact algebra Journey replay, notebook and torus manifests.
- The full `npm run test:geometry:scene-script:acceptance` requires a desktop display. The default Node heap was exhausted during type checking. With a 7150 MiB heap, type checking and build:main passed, then the runner killed the renderer build. Xorg also failed to open local sockets. Desktop acceptance remains unqualified.

## Ownership and entry points

| Host | Contract and boundary | Reachability at audit |
| --- | --- | --- |
| Web | KernelLabWorkspace → NativeCommandCell → runNativeCommand. GraphCommandView, SurfaceCommandView and SolidCommandView own explicit handoff. | Existing PR kernel web workflow passed. No proof for proposed syntax. |
| Desktop | Same React entry. Geometry scripting owns parseSceneScript and its executor. MathNotebook owns typed polynomial cells. | Source workflow separate from installed evidence. Installed build unverified here. |
| Android | Shared portable core. No assumption of Commands navigation or Electron services. | Unverified |
| CLI | tools/math/journey.ts consumes the Journey grammar via parseJourney. tools/math/wolframEvidence.ts uses fixed fixtures only. | No general language REPL claimed |
| Providers | mathRuntime and mathProviders own local and optional routes. Scientific discovery uses SCIENTIFIC_CAPABILITY_REGISTRY. | Native commands stay local, independent of provider preferences. |

The generated inventory separates broker contracts from direct exports and command adapters. Fixture keys, inputs and text oracles come from the supplied v2 proposal. Never execute oracle strings. Run the generator from the repository root after installing renderer dependencies.

## MK-L02 · document boundary

Use UTF-8 bytes and optional sidecar metadata. Preserve the host extension and bytes on an unchanged save. A Math3D v1 document declares WL-Core and any additional profiles. Unknown required extensions or future versions prevent evaluation. Unknown advisory metadata survives. A paste needs a selected grammar. The host keeps one draft and undo stack per source ID and a separate session ID. Changing the active tab only selects a buffer.

Store portable finite JSON values with typed AST and graphics tags. Encode exact integers and fractions as decimal strings in the existing mathematical AST. A snapshot holds values and a source hash, never executable callbacks. Keep source revisions and display snapshots separate. No history replay, provider calls or project changes on load.
