# MK-L01 · 19 December 2026

The pinned implementation source is 8b6b9543586d4c3867db38c68a287eb670d2f69d.
The main integration point during the audit was 5f038640cc2231868af29b53abf38f23df29433e.
These are historical source identifiers. Runtime capability inventory is generated separately.

| Candidate | Source | At audit | Ownership |
|---|---|---|---|
| #178 | c385fe5e | merged | Bell bindings and contextual commands |
| #179 | 0edca179 | merged | nativeCommands matrix and teleportation execution |
| #180 | 11931979 | merged | nativeSurfaceCommands, analytic chart probes and Surface editor |
| #181 | 38120be6 | Graph rerun | nativeGraphCommands, held formulas and Graph draft |
| #182 | 8b6b9543 | passed, depends on #181 | nativeSolidCommands, Geometry factory, inspector and Mesh |

Each head contains its predecessor. Keep one history and one copy of each adapter.
The first three merge parents were compared to the candidate trees with zero file differences.
The legacy Scene Script parser, Geometry object IDs and Kernel Journey validator retain their own grammars.
The tests in renderer/src/math/languageBaseline.test.ts pin the two examples and the 89 proposed
fixtures from Appendix B of MK-L01–56, revision 2.0. The proposed status is immutable.

| Surface | Execution owner | Evidence boundary |
|---|---|---|
| Native numeric and symbolic | packages/core/src mathematical modules | Direct named exports do not imply an execution broker route |
| Renderer broker | renderer/src/kernel/mathProviders.ts and mathRuntime.ts | Independently scoped request, policy, verification and provider eligibility |
| Web | KernelLabWorkspace and NativeCommandCell | Playwright in kernel-web, source qualification only |
| Desktop | Electron renderer with same workspace | Source and installed acceptance are separate |
| Android | Mobile packaging | Command reachability unverified |
| CLI | tools/math/journey.ts | Journey syntax only at baseline |
| External references | tools/math/wolframEvidence.ts | Local opt-in fixed scripts, no editor evaluation |

Run the native command, graph, solid and surface cases, languageBaseline, sceneScriptParser
and mathJourney in the renderer test suite with optional engines absent. Full desktop Scene
Script acceptance remains a CI check. No local installed-app qualification is claimed.
