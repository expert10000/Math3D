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

## AP-03a execution
Read agent.md/nearest AGENTS.md, current roadmap, and actual meshHealth producers, `meshQualityReport`, `meshAnalysisKernelBridge`, health state/blocker and consumer usages. Classify decisions as surface operations, repair/refinement, solid-specific computation, or positive verified claim. Use a valid indexed tetrahedron as positive control. Regression cases: unchecked, incomplete, truncated, undocumented missing completeness, suspected intersections, open/nonmanifold. Keep supported surface inspection; never imply closed-solid qualification without evidence. If no unsafe consumer exists, record that and test applicable contracts rather than manufacturing a production fix.

## Direct Responses API local agent (first live multi-turn pilot)
Prerequisites: actual promotional grant deduction verified in credited organization, dedicated clean local branch, Node version pinned by .node-version, locked dependencies (root and renderer). No Codex API-key authentication; that grant excludes Codex. The runner uses direct Responses API function calling, not Codex. It must not be treated as an operating-system sandbox: fixed npm gates run repository code locally; use an isolated non-admin checkout with no unrelated data or credentials. Read-only dry run first:
```powershell
git pull --ff-only
node --version
npm ci
npm --prefix renderer ci
python scripts/astra_ap03a_agent.py
python scripts/astra_ap03a_agent.py --execute --budget-usd 5
```
Only run installs if this isolated checkout is not already prepared. The runner performs the existing Mesh unit baseline before the first billable request; stop on baseline failure. Requires a valid project API key (hidden input or OPENAI_API_KEY, never source). It reads tracked source, literal search, exact scoped TS/TSX edits (max six files), new test creation, fixed npm gates, and diff inspection. All tool results are returned in a bounded stateless function-calling loop. Max 18 API requests, 45 tool calls, 6,000 output tokens per call; 200 KB serialized request limit and conservative next-request spending reservation. Budget is a planning stop, not a provider-enforced charge cap. Recheck Usage after timeout or interrupted outcome before retrying. No automatic retries. If budget/tool limit interrupts work, keep changes and review with the coordinator; no automatic restart on dirty checkout.

Results: adjacent `Math3D-Astra-AP03a-evidence` folder, model report, receipt, full local gate logs, changes.diff, git-status.txt. Untracked tests are listed in Git status but not in changes.diff. No auto-commit or push. User reviews and stages exact scoped changes after qualification. Run GUI and installed qualification separately (NOT_RUN in runner). Build commands do not equal interactive UI testing. All five gates should pass after last edit for scoped qualification. Never merge into main until reviewed.

## Pilot validation
Python compilation, dry run without network, blocked path traversal/out-of-scope write, mock Responses tool-call loop and exactly scoped edit, cost calculation with cache writes, and local receipt verified on synthetic repository. No paid call, real Math3D edit or runtime test was made by the harness author. Initial live tool-call run remains unverified.
