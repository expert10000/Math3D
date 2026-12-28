# Astra independent implementation roadmap — AP-01 handoff

24 December 2026. **Source audit accepted; AP-01 runtime qualification remains NOT_RUN.**
Direct Responses API audit on `e20b4f5345f7f79d578a45465ef6a2f9fcff9c12` returned GPT-6.3 Astra, xhigh, completed; input 14,300 tokens, output 4,240 (1,807 reasoning), total 18,540. The original receipt estimated USD 0.284 without cache pricing; with 14,144 short-TTL cache-write tokens at the published rate, estimated standard cost is USD 0.312288. Actual organization billing is unverified. No request IDs or credentials retained here. The original audit reviewed excerpts, not a running app.

## Revised priorities (Astra's findings)
1. AP-03a / AP-04 Mesh qualification boundary: inspect the real health consumer chain. `cleanMesh` treats Unverified as usable, which may be legitimate; it cannot alone prove a closed solid. Missing completeness semantics must be checked against the provider contract.
2. AP-16 Curve dispatch integrity: compare representation selection, actual computation and evidence for pair/self/closest requests and missing recorded paths. Confirm hypotheses in source before changing.
3. AP-09 Graph discontinuity: test connected-segment geometry across known poles and retain valid samples/cusps; expose unresolved intervals on exhausted budgets.
4. AP-10 / AP-15 Differential validity: excluded endpoints, stationary/cusp/inflection handling; analytic reference derivatives, circle and helix.
5. AP-02 Scientific benchmarks: deterministic fixtures, error/coverage/evaluation counts and repeated p50/p95 with environment.
6. AP-03 / AP-20 Stale-result and offline integration: same-count changed mesh coordinates, late Graph/Curve job, provenance and unrelated authored data.

These supersede the **ordering**, not original acceptance obligations. Avoid duplicating existing algorithms or creating parallel viewers.

## User-approved full professional program — all three modules

The primary assignment is now **professional review, enhancement, extension, end-to-end flows and studies, and UI polish of Mesh, Graph and Curves**, not a single health fix. Use the existing AP-01–AP-24 brief in [ASTRA_PROFESSIONAL_MODULES.md](ASTRA_PROFESSIONAL_MODULES.md), inspect the actual source and running application where available, supersede the ordering with the agent's own prioritized roadmap, and implement meaningful vertical slices across all three modules. Preserve existing Native Kernel, command language, optional providers, Guided/Full workspaces, document/evidence model and B-series navigation.

Deliver scientific capability plus usable study/workflow and polished UI in **each** module:
- Mesh: topology, diagnostics/repair/refinement, curvature/geodesic/quality fields, linked issue selection and before/after study.
- Graph: adaptive/dependency-aware plotting, discontinuities, Function Inspector, parameters/ODE/vector fields, linked plots/tables/selection, numerical study.
- Curves: arc length, differential fields and frames, contact/continuity/editing, linked parameter plots and 3D overlays, circle/helix/cusp study.
- Integration: Geometry→Mesh→Analysis→Graph and Curve→Mesh→Analysis→Graph, source-linked selection, native commands, provider provenance, persistence, reproducibility, responsive UI/performance.

Aim for 12–24 meaningful implementation commits where warranted, not a mechanical commit quota. Each slice must have actual code, relevant numerical/reference fixtures, targeted tests and reviewed evidence; document already implemented features instead of duplicating them. Save cumulative commit patches and progress after every stage. Do not spend the whole session planning. Mark unavailable GUI or installed-platform checks NOT_RUN. The session can exhaust budget before all tasks are complete; prefer useful complete increments in all three modules.

One command starts the broad autonomous program after confirming current promotional credit balance and expiry:

```powershell
cd C:\Math3D-Astra
git pull --ff-only
python scripts/astra_managed_agent.py plan --phase professional --budget-usd 60
python scripts/astra_managed_agent.py start --phase professional --budget-usd 60
```

The $60 is a proposed server-side session spending limit, not a guaranteed cost or completion promise. Keep the remaining credit for follow-up qualification and monitor live Usage. If a managed session already exists, do not create a duplicate; after the current turn finishes, use `budget --budget-usd 60` and `next --phase professional` in the same session.

## AP-03a execution
Read agent.md/nearest AGENTS.md, current roadmap, and actual meshHealth producers, `meshQualityReport`, `meshAnalysisKernelBridge`, health state/blocker and consumer usages. Classify decisions as surface operations, repair/refinement, solid-specific computation, or positive verified claim. Use a valid indexed tetrahedron as positive control. Regression cases: unchecked, incomplete, truncated, undocumented missing completeness, suspected intersections, open/nonmanifold. Keep supported surface inspection; never imply closed-solid qualification without evidence. If no unsafe consumer exists, record that and test applicable contracts rather than manufacturing a production fix.

## Managed Agents API — preferred implementation route

The first custom Responses pilot incurred an estimated USD 0.4387 over eight requests and stopped on its tool limit without edits. Do not restart that obsolete AP-03a runner. The existing Mesh baseline passed 55/55 on the user's Windows checkout after installing dependencies.

Use `scripts/astra_managed_agent.py`, a thin client of the official OpenAI managed Agents API, not a local agent/tool loop. The service supplies the coding harness, shell, file editing, context compaction and session continuity. The script creates an isolated large Linux sandbox, shallow-clones the **public** Math3D Astra branch at the exact local HEAD, verifies the roadmap, prohibits authenticated Git pushing, verifies the returned `gpt-6.3-astra` and `reasoning.effort=xhigh`, and requires the server to confirm a finite session spend limit. There is no custom per-request tool quota. The hosted sandbox executes repository code, is restricted to package/source domains, and receives no project API key or GitHub token. The user controls transfer of reviewed code to their local repository.

Use an API key from the linked credited project. Ensure it has `api.agents.read`, `api.agents.write`, and `api.responses.write`. The subscription promotion covers Agents API usage and OpenAI-hosted sandboxes; API-key Codex usage is excluded. Confirm live balance and expiry, and account for charges including provisioning. Session spending control is best effort, may lag, and can be exceeded; monitor Usage. No credit balance or permission has been checked by the author.

Optional narrow diagnostic phase (not the default professional program): PowerShell from the dedicated clean checkout:

```powershell
cd C:\Math3D-Astra
git pull --ff-only
python scripts/astra_managed_agent.py plan --budget-usd 10
python scripts/astra_managed_agent.py start --phase mesh --budget-usd 10
```

The plan performs no API calls. Start opens a managed sandbox and submits the Mesh implementation task only after the configured model, budget and cloned workspace are confirmed. If a valid key is not already exported, the client prompts for it without echo. Keep keys out of Git and chat. No automatic retry of session creation. Session ID and request metadata are saved next to the repository in `Math3D-Astra-Managed-Astra-evidence/session.json`. Closing the terminal does not cancel the cloud agent.

Once the first stage has delivered an actual patch, review `report.md`, `base.txt`, `changes.patch`, gate logs, and any separate unqualified `wip.diff` in the turn evidence directory. Reuse the same session for Graph and Curve; do not launch a new one per phase:

```powershell
python scripts/astra_managed_agent.py status
python scripts/astra_managed_agent.py watch
python scripts/astra_managed_agent.py collect
python scripts/astra_managed_agent.py next --phase graph
python scripts/astra_managed_agent.py next --phase curve
```

If the server pauses on budget, inspect status and increase the **total cumulative** limit only with user approval, e.g. `python scripts/astra_managed_agent.py budget --budget-usd 30`, then watch for resumed work before sending input. `cancel` explicitly requests cancellation; it may abandon unpublished output. `recover` locates an uncertain initial session using saved request metadata without starting a duplicate. `close` deletes the cloud session only after confirmation and artifact collection. Do not delete the session before saving usage and required artifacts.

Each qualified stage uses local sandbox commits and writes a cumulative `git format-patch --binary --stdout BASE..HEAD` to `/workspace/outputs/changes.patch`; artifacts publish after completed turns. Transfer only after checking pinned base, exact changes, new tests and actual gates. Apply the latest cumulative patch once, not every cumulative patch in sequence. Do not push main. Windows installed-app and interactive GUI qualification remain separate; Linux builds alone do not establish them.

Official references: [Agents API](https://developers.openai.com/api/docs/guides/agents-api/overview), [hosted sandboxes](https://developers.openai.com/api/docs/guides/agents-api/environments/openai-hosted), [session spending control](https://developers.openai.com/api/docs/guides/agents-api/sessions/manage#set-a-session-budget), [credit coverage](https://developers.openai.com/api/docs/guides/chatgpt-api-credits#what-the-credits-cover).

## Validation status

The managed client compiles and passed synthetic, no-network tests for the exact configured model/effort, finite server budget, pinned clone, no-API plan, single session creation, idempotent task submission, completed-turn artifact transfer and duplicate-session/unsupported-budget guards. The real Agents API sandbox has not been started yet; project permissions, clone, dependency installation, Linux tests and actual billing remain unverified. No paid Agents API request was made by the coordinator. 
