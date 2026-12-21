# Math3D · From a plotted section to a reproducible scientific study

**MATH3D-2026 · Roadmap and engineering handoff · 21 December 2026**

**Start with GC-21 / GC-83 and GC-22 / GUX-30.** Preserve the parameter range when exporting an envelope, then make a section portable with its Graph document. These two changes protect the mathematical result and the user's work. Continue the kernel, inspector and Graph work in parallel as their interfaces settle.

| Decision | Recommendation |
|---|---|
| First user outcome | A saved section opens offline on a second machine with the correct branch, probe, bounds, 3D curve and original evidence. |
| New work | **MK-N127–130**, **MK-I110–113**, **GC-85–90**, **GUX-31–36**. Four proposed PRs and 20 proposed commits. |
| Existing work | Keep old IDs for fixes, incomplete requirements and missing qualification. Keep the current language registry, Scene Script, Graph, Curves and Project identities. |
| Release decision | Require the same demonstration on the integrated revision. Local passes, live external verification, GitHub checks and installed-app qualification each have their own status. |

### Navigation

[Current baseline](#baseline) · [Carry-forward register](#carry) · [New commits](#commits) · [Acceptance journeys](#journeys) · [Integration and handoff](#handoff) · [PR ledger](#ledger) · [Preserved specifications and fixtures](#archive)

<a id="baseline"></a>

## 1. What exists today

At this review, [main](https://github.com/expert10000/Math3D/commit/71ab85714a0667f18bf98635abfa07dab8e25ead) is at `71ab85714a06`. Of #190–228, **20 are merged and 19 are open**. The four subsequent PRs [#229](https://github.com/expert10000/Math3D/pull/229), [#230](https://github.com/expert10000/Math3D/pull/230), [#231](https://github.com/expert10000/Math3D/pull/231) and [#232](https://github.com/expert10000/Math3D/pull/232) are also open. Each open head still had pending checks at review. The ledger below records bases and heads. Refresh those before making changes.

| Scope | Evidence and current boundary |
|---|---|
| PS-01–12, GC-01–12 | Recovery #191 and changes #192–193 merged. Preserve branch identities, domain flags, singularity evidence, bounded previews and command dispatch. Do not replay the original #152. |
| GC-13–18 | #197 merged. There is a visit inspector, interval history, event reconciliation, loop measurement, spline quality and surface-frame work. The PR records outstanding interaction and qualification work. |
| GC-19–24 | #198 open. Reviewed provider routes, trace tools, a separate replay archive, preview coalescing and a qualification runner exist. Full live and platform coverage remains open. |
| GC-25–48 | #200, #202, #206 and #209 open. Local algebra, line intersections, signed lengths and bounded region areas have different mathematical guarantees. Keep enclosure widths visible. |
| GC-49–66 | #212, #214 and #219 open. Grid moments, Boolean regions, holes, extrusion, density and Green identities use bounded windows. #219 is a sibling of #216 and needs explicit inclusion in combined tests. |
| GC-67–78 | #223 and #227 open. Verified projections, factor loci, curve and mesh transfers exist. Exact factor membership has limited scope. A sampled zero set can contain further factors. |
| GUX-01–24 | #216, #220, #224 and #228 open. Preserve 2D without WebGL, field and surface links, compute controls, notebook experiments, provenance and exports. |
| MK-N through 122 and MK-I through 105 | See individual PRs below. #217 contains geodesic and transport computation. #218 adds its inspector on a separate branch. #221–228 connect native commands, backend selection and experiments. |
| MK-N123–126 and MK-I106–109 | #229–230 open. XY jets, a single implicit branch, regular height-field crossings, ring sections and the evidence view exist. Singular candidates require investigation. The independent ring check covers the discriminant only. |
| GC-79–84 and GUX-25–30 | #231–232 open. A regular component can become a 3D Curve. The editor saves one last link and up to 60 parameter states in browser storage. The Graph project must still be saved separately. |

### Reproduce the current candidate

On the #232 branch, open **Graph → Graph toolstrip → Panel → Study · Sections**. In **Kernel Lab → Notebook → Sections and continuation**, compare the same cuts. Start with a ring of major radius 3 and tube radius 1. At height 0.6, the two radii are 2.2 and 3.8. At height 1 the branches meet. At 1.2 the cut is empty.

| Existing native command | What it currently checks |
|---|---|
| `M3DJacobian[x*y,x^2+y^2,2,1]` | Jacobian rows (1,2) and (4,2). |
| `M3DHessian[x^2-y^2,0,0]` | Saddle with Hessian diagonal 2 and −2. |
| `M3DDirectionalDerivative[x*y,2,1,3,4]` | Unit-direction derivative 11/5, evaluated numerically. |
| `M3DContinuation[y-x^2,-1,1,0.05,60]` | A single branch through a fold. Inspect step limits and residuals. |
| `M3DRingContinuation[3,1,64]` | The meridian has two sampled height extrema. |
| `M3DSurfaceIntersection[x^2+y^2,1+x,3,32]` | Crossing segments between two height graphs in a bounded square. |
| `M3DRingSection[3,1,0.6]` | Analytic formula evaluated in binary64. |
| `M3DConvergenceStudy[3,1,0.6]` | Polygon error and residual at five resolutions. |

### Evidence already recorded

The preceding implementation run produced the following results. These suites overlap. Keep their counts separate.

| Check | Observed | Scope |
|---|---|---|
| Integrated native acceptance | 388 passed in 49 files | Local integration with #218 and #219, tree `a6ec26a8370d56f6dd5da951a3e55306bca18b0a`. The subsequent portrait correction touched a browser spec. |
| Kernel and provider contracts | 265 passed in 64 files | Native workspace and adapter contracts. |
| Targeted regressions | 102 passed in 18 files | Includes the new section and history cases. |
| Production web build and changed-file TypeScript | Passed | Changed-file checks covered 21 production or unit files and two browser specs. |
| Chromium | 16 passed after the portrait test correction | The initial reload test attempted to click a hidden desktop button. The corrected check verifies that Graph restores directly. |
| CLI | All eight section examples evaluated and replayed | The CLI classified them as approximate. |
| Sage and Wolfram | Live comparison unverified | Fixtures exercised agreement, disagreement and absence. No live engine result for this batch. |

<a id="carry"></a>

## 2. Carry-forward register

**How to use this register.** Check each outstanding condition against the current code and retained evidence. If a later change already satisfies it, attach the proof and close the item under its original ID. Add a regression or implement the missing part when the proof fails. “Verify” means the handoff lacks sufficient evidence for the full condition.

### Earlier Graph and Curves commitments

| ID | Disposition | Remaining acceptance or repair |
|---|---|---|
| PS-01–12 | Merged, retain | Re-run F01–F22 and R01–R15. Compare the Graph freeze baseline with the candidate. Retain every unresolved and unsupported outcome. |
| GC-01–06 | Merged, retain | Check Atlas identity and domain round trips, open endpoints, one-sided derivatives, unavailable geometry, aliased previews and cancellation without an undo entry. |
| GC-07–12 | Merged, retain | Check expression semantics, polar repeat traversal, implicit component clipping, one- versus two-iterator dispatch, exact length and qualified frame signatures. |
| GC-13 | Complete interaction | Synchronize the selected parameter across Graph, table, plots and Curves. Pick both visits of a node by keyboard and return focus after closing. |
| GC-14 | Verify integration | Drag, type, undo and reopen an interval. Show requested and effective bounds. Preserve report revisions across edits and reject a pole. |
| GC-15 | Complete reconciliation | Ingest matching Curves observations automatically. Keep source identity, residuals and evidence level. Retain a failure-by-failure freeze comparison. |
| GC-16 | Verify scope | Restore oriented lobe selection and the signed measurement after reopening. The disk shortcut is limited to the supported unit-circle case. Keep geometric area separate. |
| GC-17 | Complete editing | Drag a weighted spline control, map the worst residual to an original row, compare G1/C1 and G2 diagnostics, then verify undo in 3D. |
| GC-18 | Complete transport | Scrub uniformly by distance, report restart gaps and closed-path rotation, regenerate a tube and undo. Repeat the signed sphere-equator check. |
| GC-19 | Live Wolfram required for closure | Run the fixed circle, reflected helices, cusp, node and repeated traversal. Save version, request digest, precision, signs and individual mismatches. Test timeout and stale replies. |
| GC-20 | Live Sage required for closure | Check the smooth circle, node, cusp, tacnode and irrational tangent directions. Record field, multiplicity and tangent cone. Verify malformed input rejection and missing worker behavior. |
| GC-21 | Partial interaction | Preserve driver bounds when exporting an envelope, keep gaps in a trace and test freeze, driver edit, refresh and undo. Retain the cycloid length check. |
| GC-22 | Partial persistence | Import a linked trace into a Project, remap dependencies atomically and reopen it offline. Preserve the separate archive reader and legacy v1. |
| GC-23 | Partial performance evidence | The #198 harness measured warm p95 72.5 ms over 100 edits in a minimal SVG view. Repeat in the full application, track peak memory and reversed completions and establish device baselines. |
| GC-24 | Release gate open | Run all four original journeys on identified builds, compare all 169 Atlas objects and record desktop, browser, physical Android, keyboard, touch, locale and offline outcomes separately. |

### Follow-ups discovered in later batches

| Existing IDs | Boundary to preserve | Next check |
|---|---|---|
| GC-25–42 | Algebraic and sampled conclusions have different scope. | Recheck irrational directions and root clusters. Preserve unassigned widths and the identically zero line case on reversal. |
| GC-43–60 | Area enclosures, midpoint estimates and grid connectivity answer different questions. | Keep uncertain cells in upper bounds. Test holes, clipping and corner contacts. Block ambiguous extrusion. |
| GC-61–66 | Green checks use oriented outer and hole boundaries of the grid region. | Run #219 with #232. Reverse orientation, change grid depth and reject a receipt from the old region. |
| MK-I94–97, GUX-01–12 | #218 is outside the Graph ancestry. | Combine it explicitly with the Graph stack. Check path replay, transport and 2D startup when WebGL is unavailable. |
| MK-N115–122, MK-I98–105, GC-67–78, GUX-13–24 | Shared commands and saved evidence already exist. | Verify the same input from the UI, notebook and CLI. Check exact-factor scope, axis mapping on revolution, stale receipts, historical results and source-preserving undo. |
| MK-N123–126, MK-I106–109 | A fold sample, a crossing segment and one exact scalar each support narrow claims. | Recheck singular starts, rejected poles, tangency, branch loss and unsupported quantities. Record provider results per quantity under GC-19/20. |
| GC-79–84, GUX-25–30 | A saved browser link can be missing, changed or stale. | Keep the current data readable. Verify two independent section targets, reverse radius edits, detachment and restoration without local storage. |

### First repair to make

[SectionFamily.tsx](https://github.com/expert10000/Math3D/blob/1a3981555d78aec2c6f2ba1ec8030ca7653cde2e/renderer/src/graph2d/SectionFamily.tsx) lets the user vary **a from −2 to 2**. The export creates `y-x^2=0` in a square of half-width 5. For the tangent family y = 2ax − a², the envelope requires a = x. The square can admit points beyond the allowed driver interval. For example, (2.1, 4.41) is inside the square but requires a = 2.1.

**GC-21 / GC-83 repair** — Carry the driver interval and its endpoint flags through projection, linked edits and Curve promotion. With a ∈ [−2,2], include (2,4) and reject (2.1,4.41). With a ∈ [−1,1], reject (1.5,2.25). Keep the same visible window for both tests. This is a source-review finding with a proposed regression case.

**GC-22 / GUX-30 repair** — Preserve the existing local recipe and make project save include the selected study by stable identity. Verify a cold restart with browser storage cleared. A missing Graph object must produce an explicit repair choice. Never attach by display name.

<a id="commits"></a>

## 3. Next batch · 20 proposed commits

**Goal** — Select one mathematical branch, follow it through a parameter change, inspect its accuracy and reopen the same experiment on another machine. Use the existing native registry and typed result paths. Preserve the original expression, bindings, domain, branch, units, coordinate frame, algorithm revision and evaluation policy. Each commit includes its tests, command help where relevant and a short record of supported inputs.

### PR A · MK-N127–130 · Native analysis and verification

Build from #232 or its integrated successor. Extend [sectionAnalysis.ts](https://github.com/expert10000/Math3D/blob/1a3981555d78aec2c6f2ba1ec8030ca7653cde2e/packages/core/src/sectionAnalysis.ts) and the existing scientific command dispatch. Keep current signatures and saved examples working. New names below are proposals pending a registry collision check.

| ID | Proposed commit | Acceptance gate |
|---|---|---|
| **MK-N127** | Add bounded adaptive predictor–corrector steps to implicit continuation. Retain accepted and rejected steps, scaled residual, orientation, correction count and stop reason. | Track y = x² in both directions. On the unit circle compare two starting step sizes and a closed traversal. Rejected steps do not enter the accepted path. Cancellation stops all correction work. |
| **MK-N128** | Refine fold locations and distinguish singular candidates from regular turning points. Expose the test and its conditioning. | For F = y − x² locate the fold at (0,0). For F = xy report a singular candidate at the origin. For F = y − x³ distinguish a flat inflection from an extremum. Never infer a branch switch from a gradient reversal alone. |
| **MK-N129** | Trace connected components of two bounded height surfaces with local refinement. Return ordered samples, domain edges, unresolved cells, residuals for both surfaces and gaps. | Intersect z = x² + y² with z = 1 + x. Recover the projected circle centered at (1/2,0) with radius √5/2. A plane tangent to z = x² + y² at zero gives an isolated contact or an explicit unresolved result. Preserve poles, coincident patches and separate concentric components. |
| **MK-N130** | Unify the per-quantity verification record across native analytic, numerical, Sage and Wolfram evaluations. Include precision, domain, tolerance, versions, job identity and coverage. | At r = 1 and h = 3/5 obtain exact discriminant 16/25. Validate the two radii separately. Alter one radius while keeping the determinant correct. The radius check must fail or remain unverified. A matched determinant cannot verify a mesh, curvature or complete intersection. |

**Suggested native interface** — Review overloads for `M3DContinuation` and `M3DSurfaceIntersection` before adding new heads. Keep named controls for tolerance, step limits and component selection in a typed request. The existing Scene Script continues to own scene operations. Keep preview side effects out of command evaluation.

### PR B · MK-I110–113 · Kernel Lab

Depend on A for the native contracts. Use the current [SectionLab](https://github.com/expert10000/Math3D/blob/1a3981555d78aec2c6f2ba1ec8030ca7653cde2e/renderer/src/components/SectionLab.tsx), Notebook and engine preferences.

| ID | Proposed commit | Acceptance gate |
|---|---|---|
| **MK-I110** | Add a branch table with parameter, arc length, residual, tangent and current sample. Share one selection across the plot, table and inspector. | Moving a cursor by keyboard selects the identical row and parameter. The two visits at a figure-eight crossing stay distinct at every zoom. |
| **MK-I111** | Add an event inspector showing the sample bracket, refined point, local derivatives, uncertainty and reason for stopping. | Re-run a parabola fold with half the step. A singular start remains a candidate. Cancelling a run preserves the last accepted result and marks its revision. |
| **MK-I112** | Coordinate the XY contour, 3D path and residual plot. Show component, orientation, clipping and excluded intervals. | Pick the inner component of two circles. Adjust view and sampling density. Preserve the selection when correspondence is reliable. Ask for a new selection if two components merge or cannot be matched. |
| **MK-I113** | Add an evidence table with a separate outcome for each measured quantity and engine. Save and export comparisons with the source. | Demonstrate agreement, mismatch, unavailable, excluded by policy, timeout and stale. A local replay retains the original provider and timestamp. It cannot issue a fresh live badge. |

### PR C · GC-85–90 · Graph and Curves

Depend on A and the existing #231 promotion code. Coordinate event IDs with B. Work on the native data model can proceed independently of the inspector layout.

| ID | Proposed commit | Acceptance gate |
|---|---|---|
| **GC-85** | Track stable component and visit identity across changes in sampling density. Include orientation, source domain and endpoint flags. | Reorder the returned walks on a two-circle fixture. Preserve the selected component without using its array position. A split, merge or ambiguous match must be visible. |
| **GC-86** | Promote the selected corrected 3D path to Curve with sample correspondence, bounds and source references. Keep analytic formulas where available. | Compare every promoted point against both height fields. A clipped path remains open. Reversal and a second reversal restore the traversal, including endpoint membership. |
| **GC-87** | Link Graph, Curves and Report to the same visit, arc-length interval and event. Complete the outstanding GC-13–16 interaction checks. | On the figure eight choose either lobe, reopen and reverse it. Signed areas have opposite signs and magnitude 4/3. The complete traversal has signed area zero. |
| **GC-88** | Persist a dependency graph for multiple sections, curves and reports in one Project. Reuse project IDs and relation records. | Two cuts of one ring share a source. Editing one plane invalidates its descendants only. Changing R invalidates both. Reject a cyclic import atomically and keep legacy v1 readable. |
| **GC-89** | Preview regeneration in dependency order with explicit update, fork, detach and cancel actions. Preserve independently edited targets and historical evidence. | Edit one child Curve by hand, then change R. The preview identifies the conflict. Fork preserves the manual edit, undo restores the previous graph and cancel writes nothing. |
| **GC-90** | Qualify bidirectional Graph → Curve → Surface → Mesh → Report workflows using one reproducible project fixture. | Save, terminate the process, reopen offline and return to the same branch. Compare against a direct native command and Gallery creation. Verify units, normal sign, axis mapping, previous generations and zero unsolicited provider requests. |

### PR D · GUX-31–36 · Graph workspace

Integrate B and C on a verified combined base. Keep the current Graph entry and hidden, inline and panel conventions. Show one selected object across the workspace.

| ID | Proposed commit | Acceptance gate |
|---|---|---|
| **GUX-31** | Extend the object list into an expandable dependency tree. Show source, transformations, generated targets and evidence with current, stale, edited, missing and detached states. | Selecting a report reveals its Curve, plane and source surface. Objects with identical labels resolve by ID. Missing links offer recovery. |
| **GUX-32** | Add linked 2D, projected 3D and plot layouts with a shared crosshair. Keep Graph as the source of selection. | Selecting a visit highlights the same probe in every view. The 2D workflow remains usable without WebGL. A phone can display the active sample and switch views without losing it. |
| **GUX-33** | Make branch, interval and plane handles keyboard and touch accessible, with exact numeric entry. | Drag and type the same target. One completed gesture creates one undo step. Escape restores the prior state. Preview jobs cannot publish after a newer edit. |
| **GUX-34** | Show a regeneration preview listing affected objects, conflicts, retained historical results and the proposed command. | Update two linked targets with one confirmed action. A failed child leaves the previous project intact. An independent edit can be forked. |
| **GUX-35** | Add Save study in Project, portable export and import of the previous local section format. Keep recipe history distinct from Project history. | Open on a second browser with empty storage and both engines offline. Restore the chosen component, cursor, bounds, formulas, result and source revision. Invalid input leaves the open project untouched. |
| **GUX-36** | Deliver the end-to-end demonstration with a reproducible report, keyboard path, mobile layout and timing evidence. | Exercise all five journeys below. Report the build, device, input mode, provider availability and test logs. Record unrun platforms as unverified. |

### Dependency and review order

1. Reproduce the envelope issue and validate existing project readers. Submit targeted follow-ups against the branches that own those changes.
2. Land A's data contracts and tests. B and C can proceed in parallel using those contracts. Keep shared model changes in a single owner PR.
3. Test the combined B and C source before D. If a temporary integration branch is needed, document its parents and keep its commits out of unrelated reviews.
4. For each PR, compare the actual head with its immediate parent. Refresh after an upstream change, rerun affected checks and verify the final integrated source. Keep new PRs separate from the existing merge scope.

<a id="journeys"></a>

## 4. Scientific release demonstrations

Run the four inherited demonstrations and the new linked-section case. Use both direct UI creation and native command creation where supported. Verify equivalence by mathematics, domains, units and orientation. Independent creations keep distinct IDs.

| Journey | Procedure and reference result |
|---|---|
| **1 · Editable circle** | Create from Gallery, Graph and command. Pick t = π/2 on a counterclockwise unit circle. Expect position (0,1), tangent (−1,0), signed curvature +1. Set R = 2. Expect length 4π and curvature +1/2. Reverse orientation, undo, save and restart. A detached snapshot stays unchanged. |
| **2 · Singular curve** | Compare a node, cusp, stationary regular image and double traversal. Check the two nodal slopes −1 and +1. The repeated unit circle has traversal length 4π, signed swept area 2π and disk area π. Show Sage's algebraic conclusion separately from sampled visits. |
| **3 · Space curve** | Create (cos t, sin t, t) on [0,2π]. Verify length 2π√2, curvature 1/2 and torsion 1/2. Reflect z and check torsion −1/2. Verify the tube, transported frame, offline reopen and optional Wolfram result. |
| **4 · Revolved surface** | Revolve (3 + cos v, sin v) about the vertical axis. Map the Graph Y-axis convention to the command coordinates. Check area 12π², volume 6π², outer Gaussian curvature 1/4 and inner −1/2. Compare the same latitude and normal convention across meshes. |
| **5 · Linked sections** | Keep two heights, h = 0 and 0.6, on the same ring. Select the outer branch at 0.6 and promote it. With increasing h observe two circles, one tangent circle, then no intersection. An empty cut must leave prior evidence available as history. Undo, edit a child, preview a fork, save, clear browser storage and reopen offline. |

### Numerical and provider rules

- Use exact equality for supported rational quantities. For measured values record the chosen absolute and relative tolerances, units, scale and conditioning before running the comparison. Preserve the earlier class-specific singularity thresholds in the appendix.
- A small residual measures equation agreement at the evaluated point. Record separate evidence for path completeness, mesh convergence, branch identity and clipping. Never join across missing cells or unsupported domains.
- Preserve the configured backend policy. An explicit independent run must identify the engine that actually answered. If the chosen engine is absent, show the reason and retain the native result. Avoid network or CAS work during dragging.
- Record the full input digest, source and algorithm revisions, coordinate frame, normal and orientation, provider version, job ID, error bounds, elapsed time and evidence location. Distinguish current calculations, imported receipts and replayed history.
- Keep the 149-entry Atlas baseline keyed by entry ID plus object ID. It contains **154 direct plans** (87 parametric, 24 explicit and 43 polar) and **15 implicit objects** requiring walk selection. Accept zero new silent losses, endpoint changes or stale substitutions. An unresolved cell count is a diagnostic to investigate.

### Qualification checklist

| Gate | Evidence needed before closure |
|---|---|
| Numerical | Unit and property tests, scaled and reversed fixtures, cancellation, poles, degeneracy, branch ambiguity, F01–F22 and R01–R15. |
| Project | Legacy import, cold restart, ID remapping, no unintended CAS dispatch, history, undo, checksum of the exported artifact and a failed import with no mutations. |
| UI | Chromium desktop and portrait, no-WebGL 2D, keyboard only, touch, two locales and a physical Android run. Browser emulation and physical testing get separate rows. |
| Installed | Identify the Windows source-built and installed binaries separately. Record Linux package behavior if in the release target. Test offline with optional engines unavailable. |
| Performance | Cold and warm runs, 100 rapid edits, out-of-order completion, evaluation count, cancelled and outstanding jobs, memory, paint p50/p95 and zero external requests. The inherited desktop warm p95 target is below 100 ms on a named machine. |
| Independent verification | Run the GC-19 Wolfram and GC-20 Sage fixtures on real installations. Retain failures and unsupported cases. Missing live coverage leaves the corresponding verification claim open. |

<a id="handoff"></a>

## 5. Handoff for the next implementation session

Use a clean checkout. The reproducible subsets below are starting points. Verify current scripts before running them.

```bash
git status --short --branch
git rev-parse HEAD
git rev-parse 'HEAD^{tree}'
npm run build:math
node --test tools/math/languageCli.test.mjs
node tools/math/language/inventory.mjs --check
node tools/math/curveAcceptance.mjs
npm run build:web
node tools/math/curveAcceptance.mjs --web
npx playwright test --config playwright.kernel.config.ts --grep 'GC-|GUX-|MK-I106'
```

The native runner produces a revision-specific manifest in `output/curve-acceptance/<commit>/`. Inspect the test counts and statuses in its logs. Use the full application for performance qualification alongside the separate `node tools/math/curvePreview.cjs` harness.

**Suggested continuation prompt**

> Reconcile this handoff with the current Math3D main branch and open PRs. Preserve the PS, GC, MK and GUX IDs. Address the bounded-envelope and project-persistence gaps first. Continue MK-N127–130, MK-I110–113, GC-85–90 and GUX-31–36 in four separately reviewable PRs. Reuse existing branches for any unfinished prior work. Run numerical, native, browser, project and available live-provider checks. Keep developing independent work while CI runs. Merge only PRs within the explicitly authorized range after current checks pass in dependency order. Record exact revisions, test results and outstanding evidence. Leave new PRs open for review.

**Later candidates after the first portable study** — General oblique-plane and parametric surface intersections, adaptive mesh cross-checks, geodesic overlays and multi-parameter continuation. Establish the branch identity and replay foundation first. These are unnumbered proposals.

<a id="ledger"></a>

## 6. GitHub ledger at the review date

**Merged PRs in the reviewed range** — [#190](https://github.com/expert10000/Math3D/pull/190), [#191](https://github.com/expert10000/Math3D/pull/191), [#192](https://github.com/expert10000/Math3D/pull/192), [#193](https://github.com/expert10000/Math3D/pull/193), [#194](https://github.com/expert10000/Math3D/pull/194), [#195](https://github.com/expert10000/Math3D/pull/195), [#196](https://github.com/expert10000/Math3D/pull/196), [#197](https://github.com/expert10000/Math3D/pull/197), [#199](https://github.com/expert10000/Math3D/pull/199), [#201](https://github.com/expert10000/Math3D/pull/201), [#203](https://github.com/expert10000/Math3D/pull/203), [#204](https://github.com/expert10000/Math3D/pull/204), [#205](https://github.com/expert10000/Math3D/pull/205), [#207](https://github.com/expert10000/Math3D/pull/207), [#208](https://github.com/expert10000/Math3D/pull/208), [#210](https://github.com/expert10000/Math3D/pull/210), [#211](https://github.com/expert10000/Math3D/pull/211), [#213](https://github.com/expert10000/Math3D/pull/213), [#215](https://github.com/expert10000/Math3D/pull/215), [#217](https://github.com/expert10000/Math3D/pull/217).

**Open dependencies** — #198 → #200 → #202 → #206 → #209 → #212 → #214. From #214, #219 can proceed independently of #216 → #220 → #221 → #222 → #223 → #224 → #225 → #226 → #227 → #228. Separately, #218 targets main after #217. The newer reviews follow #228 → #229 → #230 → #231 → #232.

The hourly merge task covers through #228. The numbered rows link to review pages, exact commits and check lists. All open PRs had queued or running workflows at the review. Review the current head and parent before relying on this snapshot. Retarget a child to main only after its parent has landed. Keep the approved merge boundary.

| PR | Scope | Immediate base and revision | Head | Checks |
|---|---|---|---|---|
| [#198](https://github.com/expert10000/Math3D/pull/198) | GC-19–24 | `main` [`71ab85714a`](https://github.com/expert10000/Math3D/commit/71ab85714a0667f18bf98635abfa07dab8e25ead) | [`327ab6cf38`](https://github.com/expert10000/Math3D/commit/327ab6cf38e2661216c2ba6fd648a9babb350d43) | [CI](https://github.com/expert10000/Math3D/pull/198/checks) |
| [#200](https://github.com/expert10000/Math3D/pull/200) | GC-25–30 | `codex/gc-19-24` [`327ab6cf38`](https://github.com/expert10000/Math3D/commit/327ab6cf38e2661216c2ba6fd648a9babb350d43) | [`5ba6f31218`](https://github.com/expert10000/Math3D/commit/5ba6f312184ea5ba850f10d104fb8485c27afb4f) | [CI](https://github.com/expert10000/Math3D/pull/200/checks) |
| [#202](https://github.com/expert10000/Math3D/pull/202) | GC-31–36 | `codex/gc-25-30` [`5ba6f31218`](https://github.com/expert10000/Math3D/commit/5ba6f312184ea5ba850f10d104fb8485c27afb4f) | [`b28926735b`](https://github.com/expert10000/Math3D/commit/b28926735bdca01ecf372b212f87b2c2b6f0a4a4) | [CI](https://github.com/expert10000/Math3D/pull/202/checks) |
| [#206](https://github.com/expert10000/Math3D/pull/206) | GC-37–42 | `codex/gc-31-36` [`b28926735b`](https://github.com/expert10000/Math3D/commit/b28926735bdca01ecf372b212f87b2c2b6f0a4a4) | [`009d01f479`](https://github.com/expert10000/Math3D/commit/009d01f4792015fed61435b6563ae41598b8a9fa) | [CI](https://github.com/expert10000/Math3D/pull/206/checks) |
| [#209](https://github.com/expert10000/Math3D/pull/209) | GC-43–48 | `codex/gc-37-42-study` [`009d01f479`](https://github.com/expert10000/Math3D/commit/009d01f4792015fed61435b6563ae41598b8a9fa) | [`475dd4af7e`](https://github.com/expert10000/Math3D/commit/475dd4af7e05f440f930c5d345f543bfe8d584a3) | [CI](https://github.com/expert10000/Math3D/pull/209/checks) |
| [#212](https://github.com/expert10000/Math3D/pull/212) | GC-49–54 | `codex/implicit-area-gc43-48` [`475dd4af7e`](https://github.com/expert10000/Math3D/commit/475dd4af7e05f440f930c5d345f543bfe8d584a3) | [`be6b544d2d`](https://github.com/expert10000/Math3D/commit/be6b544d2da6cfc64c993f418052db8fe8eed63e) | [CI](https://github.com/expert10000/Math3D/pull/212/checks) |
| [#214](https://github.com/expert10000/Math3D/pull/214) | GC-55–60 | `codex/region-extrusion-gc49-54` [`be6b544d2d`](https://github.com/expert10000/Math3D/commit/be6b544d2da6cfc64c993f418052db8fe8eed63e) | [`89f848b26f`](https://github.com/expert10000/Math3D/commit/89f848b26f5ef0bb4c4d8c797efc271eefcc75ec) | [CI](https://github.com/expert10000/Math3D/pull/214/checks) |
| [#216](https://github.com/expert10000/Math3D/pull/216) | GUX-01–06 | `codex/region-topology-gc55-60` [`89f848b26f`](https://github.com/expert10000/Math3D/commit/89f848b26f5ef0bb4c4d8c797efc271eefcc75ec) | [`c2348d24f8`](https://github.com/expert10000/Math3D/commit/c2348d24f8c564981b84e1b546afd58c52d8dd30) | [CI](https://github.com/expert10000/Math3D/pull/216/checks) |
| [#218](https://github.com/expert10000/Math3D/pull/218) | MK-I94–97 | `main` [`71ab85714a`](https://github.com/expert10000/Math3D/commit/71ab85714a0667f18bf98635abfa07dab8e25ead) | [`d2bd747566`](https://github.com/expert10000/Math3D/commit/d2bd747566948daced161706e227540660093388) | [CI](https://github.com/expert10000/Math3D/pull/218/checks) |
| [#219](https://github.com/expert10000/Math3D/pull/219) | GC-61–66 | `codex/region-topology-gc55-60` [`89f848b26f`](https://github.com/expert10000/Math3D/commit/89f848b26f5ef0bb4c4d8c797efc271eefcc75ec) | [`6ffc274331`](https://github.com/expert10000/Math3D/commit/6ffc2743318c0e0da103ee26916824c1457ff5a7) | [CI](https://github.com/expert10000/Math3D/pull/219/checks) |
| [#220](https://github.com/expert10000/Math3D/pull/220) | GUX-07–12 | `codex/graph-workspace-gux01-06` [`c2348d24f8`](https://github.com/expert10000/Math3D/commit/c2348d24f8c564981b84e1b546afd58c52d8dd30) | [`576edc8c3b`](https://github.com/expert10000/Math3D/commit/576edc8c3b2e95a8e39ba4d9ff641175dfeb68f1) | [CI](https://github.com/expert10000/Math3D/pull/220/checks) |
| [#221](https://github.com/expert10000/Math3D/pull/221) | MK-N115–118 | `codex/linked-graph-gux07-12` [`576edc8c3b`](https://github.com/expert10000/Math3D/commit/576edc8c3b2e95a8e39ba4d9ff641175dfeb68f1) | [`391fdfb76d`](https://github.com/expert10000/Math3D/commit/391fdfb76d61d6829e78f6540613ce8b72d00dd3) | [CI](https://github.com/expert10000/Math3D/pull/221/checks) |
| [#222](https://github.com/expert10000/Math3D/pull/222) | MK-I98–101 | `codex/graph-commands-n115-118` [`391fdfb76d`](https://github.com/expert10000/Math3D/commit/391fdfb76d61d6829e78f6540613ce8b72d00dd3) | [`04cda61f3f`](https://github.com/expert10000/Math3D/commit/04cda61f3f6d0d61863887257d6751d2201414f5) | [CI](https://github.com/expert10000/Math3D/pull/222/checks) |
| [#223](https://github.com/expert10000/Math3D/pull/223) | GC-67–72 | `codex/graph-compute-i98-101` [`04cda61f3f`](https://github.com/expert10000/Math3D/commit/04cda61f3f6d0d61863887257d6751d2201414f5) | [`536117f1da`](https://github.com/expert10000/Math3D/commit/536117f1da2d955d19bc1b02a865eb03905f0b42) | [CI](https://github.com/expert10000/Math3D/pull/223/checks) |
| [#224](https://github.com/expert10000/Math3D/pull/224) | GUX-13–18 | `codex/scientific-projection-gc67-72` [`536117f1da`](https://github.com/expert10000/Math3D/commit/536117f1da2d955d19bc1b02a865eb03905f0b42) | [`3a613b1d0f`](https://github.com/expert10000/Math3D/commit/3a613b1d0f8415cdf43550d94da9b28ae287363c) | [CI](https://github.com/expert10000/Math3D/pull/224/checks) |
| [#225](https://github.com/expert10000/Math3D/pull/225) | MK-N119–122 | `codex/graph-backends-gux13-18` [`3a613b1d0f`](https://github.com/expert10000/Math3D/commit/3a613b1d0f8415cdf43550d94da9b28ae287363c) | [`0d5d95c30f`](https://github.com/expert10000/Math3D/commit/0d5d95c30f27aed76cb9a23f172b0f990c7843da) | [CI](https://github.com/expert10000/Math3D/pull/225/checks) |
| [#226](https://github.com/expert10000/Math3D/pull/226) | MK-I102–105 | `codex/native-journeys-n119-122` [`0d5d95c30f`](https://github.com/expert10000/Math3D/commit/0d5d95c30f27aed76cb9a23f172b0f990c7843da) | [`3dc0ff4031`](https://github.com/expert10000/Math3D/commit/3dc0ff4031eedd3f619176c7bd466f669d216399) | [CI](https://github.com/expert10000/Math3D/pull/226/checks) |
| [#227](https://github.com/expert10000/Math3D/pull/227) | GC-73–78 | `codex/linked-experiments-i102-105` [`3dc0ff4031`](https://github.com/expert10000/Math3D/commit/3dc0ff4031eedd3f619176c7bd466f669d216399) | [`fc81fdcc48`](https://github.com/expert10000/Math3D/commit/fc81fdcc48a116d30de624887c0074f806117bab) | [CI](https://github.com/expert10000/Math3D/pull/227/checks) |
| [#228](https://github.com/expert10000/Math3D/pull/228) | GUX-19–24 | `codex/study-projections-gc73-78` [`fc81fdcc48`](https://github.com/expert10000/Math3D/commit/fc81fdcc48a116d30de624887c0074f806117bab) | [`ea3a8545a3`](https://github.com/expert10000/Math3D/commit/ea3a8545a39bae590a4fb8fc9e1ef69bea6e8edf) | [CI](https://github.com/expert10000/Math3D/pull/228/checks) |
| [#229](https://github.com/expert10000/Math3D/pull/229) | MK-N123–126 | `codex/scientific-workflows-gux19-24` [`ea3a8545a3`](https://github.com/expert10000/Math3D/commit/ea3a8545a39bae590a4fb8fc9e1ef69bea6e8edf) | [`fbff7e9f55`](https://github.com/expert10000/Math3D/commit/fbff7e9f552bfb184f688fd6223df2a0ec99758b) | [CI](https://github.com/expert10000/Math3D/pull/229/checks) |
| [#230](https://github.com/expert10000/Math3D/pull/230) | MK-I106–109 | `codex/section-analysis-n123-126` [`fbff7e9f55`](https://github.com/expert10000/Math3D/commit/fbff7e9f552bfb184f688fd6223df2a0ec99758b) | [`8c6f391d74`](https://github.com/expert10000/Math3D/commit/8c6f391d74b5ea2178aa2e01b360d3d5e479a90c) | [CI](https://github.com/expert10000/Math3D/pull/230/checks) |
| [#231](https://github.com/expert10000/Math3D/pull/231) | GC-79–84 | `codex/continuation-i106-109` [`8c6f391d74`](https://github.com/expert10000/Math3D/commit/8c6f391d74b5ea2178aa2e01b360d3d5e479a90c) | [`2d2bf1547e`](https://github.com/expert10000/Math3D/commit/2d2bf1547e4bf1b02d0472c142d82c41a74b17e9) | [CI](https://github.com/expert10000/Math3D/pull/231/checks) |
| [#232](https://github.com/expert10000/Math3D/pull/232) | GUX-25–30 | `codex/linked-sections-gc79-84` [`2d2bf1547e`](https://github.com/expert10000/Math3D/commit/2d2bf1547e4bf1b02d0472c142d82c41a74b17e9) | [`1a3981555d`](https://github.com/expert10000/Math3D/commit/1a3981555d78aec2c6f2ba1ec8030ca7653cde2e) | [CI](https://github.com/expert10000/Math3D/pull/232/checks) |

### GC implementation ledger

These subjects come from the available Git history. Some commits implement a range together. Each row links to the PR's commit list so the published commits can be inspected even where local integration hashes differ. The original handoff retains the full early commit ledger and PS recovery mapping.

| Work | Recorded subject | PR commits |
|---|---|---|
| GC-01 | Track Atlas transfers by branch and pin five numerical regressions | [#192](https://github.com/expert10000/Math3D/pull/192/commits) |
| GC-02 | Guard derived open-curve operations and cover both surface axes | [#192](https://github.com/expert10000/Math3D/pull/192/commits) |
| GC-02 | Preserve open bounds through differential preparation, sampling and reversal | [#192](https://github.com/expert10000/Math3D/pull/192/commits) |
| GC-03 | Differentiate on distinct in-domain nodes and check step refinement | [#192](https://github.com/expert10000/Math3D/pull/192/commits) |
| GC-04 | Guard unavailable tangents and curvature in the desktop Curve viewer | [#192](https://github.com/expert10000/Math3D/pull/192/commits) |
| GC-04 | Share regularity and nullable Frenet quantities across curve APIs | [#192](https://github.com/expert10000/Math3D/pull/192/commits) |
| GC-04 | Skip unresolved desktop probe frames without aborting project restore | [#192](https://github.com/expert10000/Math3D/pull/192/commits) |
| GC-05 | Refine aliased command plots, bound evaluations and show unresolved spans | [#192](https://github.com/expert10000/Math3D/pull/192/commits) |
| GC-06 | Review editable ParametricPlot snapshots in Graph and retain replay provenance | [#192](https://github.com/expert10000/Math3D/pull/192/commits) |
| GC-07 | Lower explicit Graph coordinates and qualify real functions and derivatives | [#193](https://github.com/expert10000/Math3D/pull/193/commits) |
| GC-07 | Withhold uncertified symbolic rules before constant folding numerical Graph functions | [#193](https://github.com/expert10000/Math3D/pull/193/commits) |
| GC-08 | Preserve radius, angular domain and repeated polar visits in Curve promotion | [#193](https://github.com/expert10000/Math3D/pull/193/commits) |
| GC-08 | Restore exact polar visits through Project and update promotion diagnostics | [#193](https://github.com/expert10000/Math3D/pull/193/commits) |
| GC-09 | Isolate all 15 implicit Atlas cases under the normal per-test timeout | [#193](https://github.com/expert10000/Math3D/pull/193/commits) |
| GC-09 | Trace, correct and promote a selected implicit walk with coverage evidence | [#193](https://github.com/expert10000/Math3D/pull/193/commits) |
| GC-10 | Dispatch one-iterator ParametricPlot3D to an editable 3D Curve and preserve surface calls | [#193](https://github.com/expert10000/Math3D/pull/193/commits) |
| GC-11 | Route PolarPlot and bounded ContourPlot through editable Graph drafts and previews | [#193](https://github.com/expert10000/Math3D/pull/193/commits) |
| GC-12 | Expose qualified exact length and Frenet results with budgeted traversal studies | [#193](https://github.com/expert10000/Math3D/pull/193/commits) |
| GC-12 | Regenerate the command inventory for five curve signatures and ParametricPlot3D | [#193](https://github.com/expert10000/Math3D/pull/193/commits) |
| GC-12 | Show speed and frame evidence in the inspector and cross-check repeated traversals | [#193](https://github.com/expert10000/Math3D/pull/193/commits) |
| GC-13 | Inspect parameter, angle and sampled-walk visits in the Graph inspector worker | [#197](https://github.com/expert10000/Math3D/pull/197/commits) |
| GC-14 | Share signed and absolute comparisons, sampled splits and common bounds with Graph Report | [#197](https://github.com/expert10000/Math3D/pull/197/commits) |
| GC-15 | Reconcile native events and current contact pairs without promoting numerical evidence | [#197](https://github.com/expert10000/Math3D/pull/197/commits) |
| GC-16 | Replay oriented visit pairs, include seam traversals and distinguish unit disk area | [#197](https://github.com/expert10000/Math3D/pull/197/commits) |
| GC-17 | Compare chord and centripetal spline residual vectors and curvature at shared observation IDs | [#197](https://github.com/expert10000/Math3D/pull/197/commits) |
| GC-18 | Transport frames across regular spans and project signed curvature on linked surface charts | [#197](https://github.com/expert10000/Math3D/pull/197/commits) |
| GC-19 | Compare signed helix torsion, singular visits and repeated length on the reviewed Wolfram route | [#198](https://github.com/expert10000/Math3D/pull/198/commits) |
| GC-20 | Check sparse implicit curves and real tangent cones through the Sage job broker | [#198](https://github.com/expert10000/Math3D/pull/198/commits) |
| GC-21 | Trace point-on-curve drivers across sampled breaks and check bounded parabola envelopes | [#198](https://github.com/expert10000/Math3D/pull/198/commits) |
| GC-22 | Preview and replay linked trace snapshots with remapped history and dependencies | [#198](https://github.com/expert10000/Math3D/pull/198/commits) |
| GC-23 | Coalesce interactive Graph requests per frame and bound complete viewport previews | [#198](https://github.com/expert10000/Math3D/pull/198/commits) |
| GC-23 | Reuse one successful preview worker for five seconds and measure 100 Chromium edits | [#198](https://github.com/expert10000/Math3D/pull/198/commits) |
| GC-24 | Record per-revision qualification and exercise trace save, undo and replay in the Graph journey | [#198](https://github.com/expert10000/Math3D/pull/198/commits) |
| GC-24 | Require the live Sage worker to verify smooth, nodal, cuspidal and irrational tangent fixtures | [#198](https://github.com/expert10000/Math3D/pull/198/commits) |
| GC-24 | Scope the replay journey to the visible Graph inspector on responsive layouts | [#198](https://github.com/expert10000/Math3D/pull/198/commits) |
| GC-25–27 | Compute exact translated cones, real directions, contact and osculating centers | [#200](https://github.com/expert10000/Math3D/pull/200/commits) |
| GC-28–30 | Inspect tangent directions, save and replay point evidence and exercise the Graph handoff | [#200](https://github.com/expert10000/Math3D/pull/200/commits) |
| GC-31–33 | Restrict bounded plane curves and isolate intersections with exact Sturm signs and multiplicities | [#202](https://github.com/expert10000/Math3D/pull/202/commits) |
| GC-34–36 | Review oriented line intersections, verify replay and qualify the contour journey | [#202](https://github.com/expert10000/Math3D/pull/202/commits) |
| GC-37–42 | Bound sign intervals and lengths on implicit curve sections and verify saved evidence | [#206](https://github.com/expert10000/Math3D/pull/206/commits) |
| GC-43–48 | Enclose implicit region areas on adaptive grids and verify exported bounds | [#209](https://github.com/expert10000/Math3D/pull/209/commits) |
| GC-49–54 | Integrate adaptive region moments, inspect boundaries and replay indexed extrusions in Mesh | [#212](https://github.com/expert10000/Math3D/pull/212/commits) |
| GC-55 | Combine signed polynomial sets on one grid with conservative bounds and replayable operands | [#214](https://github.com/expert10000/Math3D/pull/214/commits) |
| GC-56 | Separate enclosed voids from exterior cells and mark corner ambiguity | [#214](https://github.com/expert10000/Math3D/pull/214/commits) |
| GC-57 | Label four-connected components and map each exposed wall to its incident component | [#214](https://github.com/expert10000/Math3D/pull/214/commits) |
| GC-58 | Trace oriented rings and compute signed area, staircase perimeter and clipping | [#214](https://github.com/expert10000/Math3D/pull/214/commits) |
| GC-59 | Inspect Boolean bounds, selectable loops and component measures alongside the sampled contour | [#214](https://github.com/expert10000/Math3D/pull/214/commits) |
| GC-60 | Preserve set operands on Mesh handoff and verify saved hole selection after regeneration | [#214](https://github.com/expert10000/Math3D/pull/214/commits) |
| GC-61 | Integrate polynomial densities and first moments on sampled implicit cells | [#219](https://github.com/expert10000/Math3D/pull/219/commits) |
| GC-62 | Accumulate oriented circulation over outer walls and clockwise holes | [#219](https://github.com/expert10000/Math3D/pull/219/commits) |
| GC-63 | Compute outward flux with the right normal of the directed boundary | [#219](https://github.com/expert10000/Math3D/pull/219/commits) |
| GC-64 | Independently integrate curl and divergence and compare both Green identities | [#219](https://github.com/expert10000/Math3D/pull/219/commits) |
| GC-65 | Compare resolutions and revalidate field integrals against the active region | [#219](https://github.com/expert10000/Math3D/pull/219/commits) |
| GC-66 | Inspect two Green identities, individual loops and verified recipes in Region study | [#219](https://github.com/expert10000/Math3D/pull/219/commits) |
| GC-67 | Project revalidated exact outputs as editable replayable Graph snapshots | [#223](https://github.com/expert10000/Math3D/pull/223/commits) |
| GC-68 | Promote factor products to bounded loci with exact membership certificates | [#223](https://github.com/expert10000/Math3D/pull/223/commits) |
| GC-69 | Bind portable exact receipts to operation, coordinates, domain and generation | [#223](https://github.com/expert10000/Math3D/pull/223/commits) |
| GC-70 | Distinguish independent exact agreement from missing or imported engines | [#223](https://github.com/expert10000/Math3D/pull/223/commits) |
| GC-71 | Qualify exact source revisions, undo, replay and import validation | [#223](https://github.com/expert10000/Math3D/pull/223/commits) |
| GC-72 | Qualify independent factor order, unit redistribution and invalid provider isolation | [#223](https://github.com/expert10000/Math3D/pull/223/commits) |
| GC-73 | Bind real curves, meridians and oriented streamline drafts to verified Graph sources | [#227](https://github.com/expert10000/Math3D/pull/227/commits) |
| GC-74 | Return matched analytic and discrete profiles as one undoable series pair | [#227](https://github.com/expert10000/Math3D/pull/227/commits) |
| GC-75 | Transfer the same periodic triangles to Mesh in Graph coordinates | [#227](https://github.com/expert10000/Math3D/pull/227/commits) |
| GC-76 | Verify the separate radial speed lattice before promoting its isosurface to Mesh | [#227](https://github.com/expert10000/Math3D/pull/227/commits) |
| GC-77 | Require matching parameters and domain for linked Curve, Geometry and Surface copies | [#227](https://github.com/expert10000/Math3D/pull/227/commits) |
| GC-78 | Qualify source links, matched Mesh probes, paired undo, replay and radial promotion | [#227](https://github.com/expert10000/Math3D/pull/227/commits) |
| GC-79 | Record stable Graph target identities and source recipes for linked sections | [#231](https://github.com/expert10000/Math3D/pull/231/commits) |
| GC-80 | Project arbitrary bounded height sections and exact ring branches to editable Graph objects | [#231](https://github.com/expert10000/Math3D/pull/231/commits) |
| GC-81 | Link interactive levels to bounded XY contours and lifted height-field previews | [#231](https://github.com/expert10000/Math3D/pull/231/commits) |
| GC-82 | Lift selected Graph components into 3D Curve documents and preserve height on regeneration | [#231](https://github.com/expert10000/Math3D/pull/231/commits) |
| GC-83 | Animate a tangent family and send its member or analytic envelope into the section editor | [#231](https://github.com/expert10000/Math3D/pull/231/commits) |
| GC-84 | Guard explicit recomputation and reverse-sync edited circles with replay tests | [#231](https://github.com/expert10000/Math3D/pull/231/commits) |

<a id="archive"></a>

## 7. Preserved specifications and fixtures

The following reference material is taken from the 20 December Graph and Curves handoff. Its branch notes, proposed subjects, example statuses and measurements describe the older snapshot. Sections 1–6 above govern current priorities and PR state. Keep the old requirements until they are satisfied or explicitly superseded.

- **A** · Interaction, language and provider contracts from the original sections 4–5.
- **B** · All 24 original GC specifications, dependency notes and acceptance cases.
- **C** · Scientific reference values, four release journeys and the original evidence template.
- **D** · PS-01–12, 22 singularity fixtures and 15 regression gates.
- **E** · Historical Atlas audit, 15 implicit tracing outcomes and 169 authored objects.

## Appendix A · Shared interaction and provider contracts

References to numbered sections inside the appendices follow the 20 December handoff. Its sections 4–5 appear in A, section 6 in B, section 7 in C, section 8 in D and section 9 in E. The original file remains unchanged.

This is the product target across the GC batches. The branch capabilities are listed separately in section 5.

### The proposed layout

Keep the two workspaces. Graph owns a plotted mathematical scene, relationships among objects, axes, interval selection and overlays. Curves owns a selected path, its parameter or arc-length coordinate, motion along the path, 3D differential geometry, spline edits and derived constructions. Both access the same selected source through document IDs and typed services.

| Surface in the UI | User action | Visible feedback |
|---|---|---|
| Left object list | Select a function, branch or dataset. Toggle visibility or lock a source. | Formula, type, color, current/stale state and a compact domain summary. |
| Main canvas | Pick a point, drag an interval, compare two objects, isolate a branch or scrub a curve. | One active probe, draggable handles, explicit gaps and temporary highlighted segments. |
| Right inspector | Switch among Point, Interval, Geometry, Events and Evidence when applicable. | Point value, tangent, speed, curvature, radius, length, area, validity, assumptions and method. |
| Bottom area | Expand linked plots or the command editor on demand. | Shared crosshair over parameter, arc length, curvature, torsion, speed and error plots. |
| Context actions | Show command, Copy snapshot, Edit as command, Open in Curves, Compare, Save study, Return to source. | Preview of losses, selected branch, new document vs linked study, and effect on existing results. |

Use the existing hidden/inline/panel convention for secondary tools. On phone screens move the inspector to a collapsible sheet with the selected branch and numerical value still visible. Keep keyboard navigation and a textual table as equivalents to pointer-only markers. Color should be accompanied by labels and units. Do not use screen slope as mathematical slope on unequal or logarithmic axes.

### How the same object travels

1. Select the circle in a Gallery or enter a parametric formula in Graph or Kernel Lab. Evaluation yields a preview. The UI can create the same typed object directly.
2. Select a layer and choose **Open in Graph**. Preserve both coordinate expressions, variable scope, domain and parameter bindings. Offer an editable snapshot and a linked source when each is supported.
3. At t=π/2, inspect position (0,1), unit tangent (−1,0) and signed curvature +1 for counterclockwise orientation. Save a probe and a corresponding osculating circle.
4. Choose **Open in Curves**. Keep the existing Graph identity in the promotion relation. Open the corresponding point by parameter and branch. Switching to arc-length display must preserve that point.
5. Increase the radius to two. The linked curve and reports become stale until refreshed under the chosen policy. A detached snapshot stays unchanged. After refresh, length is 4π and curvature magnitude is 1/2.
6. Reverse direction. The signed planar curvature changes sign, while length and unsigned curvature stay the same. Return to Graph, undo, save, close and reopen offline. Verify branch, bounds, parameter, units, source relation and saved evidence.

### Typed execution contract

Extend existing Graph2DDocument, CurveDocument, operation descriptors, result envelopes and adapters. For every operation carry source ID and revision, object and branch IDs, input parameter or length coordinate, endpoint flags, orientation and units, excluded intervals, numeric method, tolerances, work limit, cancellation generation, requested and actual provider, and evidence. Keep the original variable and source text available when formulas are normalized internally.

Use three levels of fidelity. An analytic or spline source retains its evaluator definition. A sampled branch retains ordered samples, correspondence, uncertainty and gaps. A rendered polyline is a display artifact. The UI must disclose a conversion between levels. An implicit contour normally needs a connected-component choice and a traced branch before it becomes a CurveDocument.

### Shared language and project ownership

- The native command registry validates signatures and produces typed requests. The UI, Gallery and notebook should use the same domain and evaluation services. Retain the existing scene script and its import behavior.
- Keep a command snapshot, a live dependency and an independent edit distinguishable in the UI. Review before insertion. A cancelled preview leaves no object or undo entry. A confirmed edit creates a single reversible transaction.
- Preserve the original expression and bindings. Compare normalized mathematics independently from display labels, UUIDs and mesh sampling. A Gallery torus, a manually constructed torus and a two-iterator command should agree after coordinate alignment. A one-iterator helix stays a 3D curve.
- Coordinate shared changes with MK-L in the language registry, command review flow, notebook, project persistence and replay. Avoid a second parser or a second object-identity store. The GC milestones cover Graph and Curves. They do not renumber the parallel MK-L roadmap.

### Kernel and provider boundaries · original section 5

### Working command guide at #193

The following guide is pinned to [graph-curves-gc07-12.md](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/docs/graph-curves-gc07-12.md). It documents the admitted subset.

Open **Kernel Lab → Commands**, enter one command, then choose **Run native command**.
These examples run locally. The command editor and the 3D curve scratch cell in
Notebook share the native command evaluator. Save a scratch result in Curves.
Polynomial notebook exports omit the scratch preview.

#### Which editor opens?

| Command | Destination | What to check |
| --- | --- | --- |
| `ParametricPlot3D[{Cos[t],Sin[t],t},{t,0,2 Pi}]` | Curves | Rotate, inspect a quarter turn, open the editor and change the pitch to `2*t`. The original point at a quarter turn is (0, 1, π/2). |
| `ParametricPlot3D[{(3+Cos[v]) Cos[u],(3+Cos[v]) Sin[u],Sin[v]},{u,0,2 Pi},{v,0,2 Pi}]` | Surfaces | The two independent parameters describe the existing torus patch. |
| `PolarPlot[1+Cos[q],{q,0,2 Pi}]` | Graph | Review the radius in the polar editor. At π the speed vanishes. |
| `ContourPlot[x^2+y^2==1,{x,-2,2},{y,-2,2}]` | Graph | Review the residual equation. Preview the unit circle, then create the graph. |

PolarPlot accepts one radius. ContourPlot accepts one equality with a constant on
the right and two distinct local variables. Both take finite increasing bounds.
Options, inequalities and multiple levels are outside these signatures.

#### From Graph to Curves

Choose **Promote to Curve** on the selected Graph object.

- An explicit graph retains x as its parameter. Graph `log` is base 10 and
  `ln` is natural. Named Graph parameters are captured at their current values.
- Polar promotion stores the signed radius and both Cartesian coordinates.
  On a double traversal, share the parameter 3π. A position alone cannot tell
  the first visit from the second. Project reopening preserves that distinction.
- For an implicit curve, choose a branch, optionally restrict the sample range
  and reverse the walk. The preview reports clipping, unresolved cells and
  the maximum residual at corrected samples. The saved Curve is a polyline.
  The residual does not bound the error between samples or certify that every
  component was found. Adjust the Graph viewport if a branch is unresolved.
  Regeneration requires a unique match to the saved walk. If the walk changes,
  review the new geometry and choose a branch again.

#### Exact results and measured traversal

| Command | Result |
| --- | --- |
| `ArcLength[{Cos[t],Sin[t]},{t,0,2 Pi}]` | 2π exactly |
| `ArcLength[{Cos[t],Sin[t],t},{t,0,2 Pi}]` | 2π√2 exactly |
| `M3DTraversalLength[{Cos[t],Sin[t]},{t,0,4 Pi}]` | Approximately 4π, counting both turns |
| `FrenetSerretSystem[{Cos[t],Sin[t],t},t]` | Curvature and torsion 1/2, followed by the ordered tangent, normal and binormal |

Exact length supports the two listed coordinate patterns between 0 and 2π in
either direction. The exact moving frame supports the unit helix. The numerical
study integrates speed using nested Simpson estimates and a second sample grid.
The displayed tolerance is an error estimate. Budget exhaustion or undefined
speed produces an incomplete result with no published distance.

Expand **Speed, distance and Frenet frame** to inspect a helix visit. The
numerical inspector uses automatic first and second derivatives. Interior torsion
uses a centered difference of acceleration. A straight line has zero curvature
and no Frenet normal. A stationary point has no unit tangent. The inspector
does not switch to a different frame.

#### Repeat the acceptance checks

From the repository root with dependencies installed, run

```sh
npm run typecheck:noemit
npm --prefix renderer test -- src/math/nativeCurveCommands.test.ts src/math/nativeSurfaceCommands.test.ts src/math/graphCurveContinuity.test.ts src/graph2d/implicitComponent.test.ts src/graph2d/graphCurveCursor.test.ts src/graph2d/graph2dInterop.test.ts
```

The Atlas snapshot tracks 111 original direct promotions and 43 polar lifts.
The implicit snapshot records 15 presets with the number of walks, correction
stops, unresolved cells and any reason for withholding a result. The browser
cases in `tests/kernel-web/lab-workspace.spec.ts` exercise the editor handoffs,
helix rotation and pitch editing, and exact versus numerical output.

### Responsibility matrix

| Task | Math3D Native | Wolfram Engine, optional | SageMath, optional |
|---|---|---|---|
| Drag, selection, zoom, dependent edits | Interactive authority with cancellation and caching | No call during ordinary dragging | No call during ordinary dragging |
| Derivatives, arc length and moving frame | Native analytic/AD paths plus qualified numerical fallback | Independent symbolic or high-precision reference for selected formulas | Exact polynomial and rational identities where supported |
| Singularities of a parametrization | Candidate visits, refinement, regularity, tangent and branch evidence | Independent elimination or local series on supported examples | Polynomial elimination, multiplicity and tangent cone on algebraic examples |
| Implicit curves | Bounded tracing, component selection, uncertainty and source correspondence | Reference identities, gradient, regular points and local derivative checks | Exact polynomial system F=Fx=Fy=0, with explicit coefficient field and point coverage |
| Graphics, scene identity, saving and undo | All user-visible operations and persistence | Reference data only | Reference data only |
| Discrete geometry | Native paths and current VTK/CGAL capabilities where qualified | Optional reference measures | Algebraic results do not certify a sampled mesh |

### Conformance targets and proposed extensions

Use the following calls as regression inputs. Section 5’s command guide limits the supported forms. Preserve capitalization, local binders, dimensions, shape and exactness.

```wolfram
ParametricPlot[{Cos[t],Sin[t]},{t,0,2 Pi}]
ParametricPlot3D[{Cos[t],Sin[t],t},{t,0,2 Pi}]
PolarPlot[1+Cos[t],{t,0,2 Pi}]
ContourPlot[x^2+y^2==1,{x,-2,2},{y,-2,2}]
ArcLength[{Cos[t],Sin[t]},{t,0,2 Pi}]
FrenetSerretSystem[{Cos[t],Sin[t],t},t]
```

The standard ArcLength form should return an exact result only where the qualified symbolic algorithm can deliver it. The numerical study needs separate controls for tolerance and work. A multiply traversed parametrization has a traversal length that may exceed the length of its geometric image. Likewise a paired sample of tangent and normal vectors is insufficient for a full FrenetSerretSystem compatibility claim. Match the complete supported result structure and sign convention before advertising that signature.

Use project-aware extensions where a document reference, uncertainty, linked object or effect must be represented. Candidate examples include M3DCurveProbe[curve,t], M3DCurveStudy[curve,interval], M3DSingularities[curve], a document-aware overload of M3DTraversalLength[curve,interval], M3DBranchArea[curve,visits] and M3DCompare[study,provider]. Check current names for collisions and preserve the existing surface-specific M3DCurvature behavior. Return a preview for any persistent change. These names are proposals.

### Wolfram verification

The checked-in graphplots.wls and graphcontrols.wls use fixed reviewed fixtures and have native counterparts in wolframGraphCommands.ts. Extend this pattern with independently authored references for the circle, helix, cusp, node, double traversal and open endpoint. Compare coordinate and derivative vectors, speed, curvature, torsion, arc length and singularity status where defined. Test a nonuniform grid including points close to boundaries and held-out locations. Compare exact results separately from high-precision numerical values. Never present a successful fixture run as a general interpreter for arbitrary user source.

Use the existing typed provider route for eligible requests. Wolfram remains optional under current routing policy. Record kernel version, fixture identifier, assumptions, precision, sampled parameters, raw normalized values and errors. Missing installation or activation results in unavailable. Mismatches retain both answers and block that signature's badge. A frontend screenshot alone cannot establish agreement.

### SageMath verification

The portable sage_worker.py covers limited polynomial and matrix methods. The separate scientific worker already implements sage.symbolic.singularities, including a bivariate expression route and a distinct constrained ideal route. Extend the relevant validated path for Graph through its typed operations. Start with a bounded polynomial over QQ in x and y, explicit coefficient data, maximum degree, operation and time budget. Preserve coefficient field and distinguish a search over rational points from all real or complex solutions.

For the node y²−x²(x+1)=0, check that the origin is singular, multiplicity two, with tangent cone y²−x² and two distinct real directions. For y²−x³=0, multiplicity is also two, with repeated tangent y=0. A repeated tangent by itself does not classify every singularity. For the tacnode y²−x⁴=0 test additional local branch or factor information before assigning a type. Keep numerical visits of a parametrization separate from algebraic singular points of its image. A circle traversed twice is smooth as an algebraic set.

For parametric elimination, retain excluded denominators and original parameter domain. Substitute candidate points back into the original expressions. Removing denominators or eliminating parameters can introduce extraneous components and lose traversal information. Only mark an exact statement as verified for the declared field, input and scope.

### External command references

## Appendix B · GC-01–24 original scope and acceptance

### Batch A — Make the first editable curve scientifically reliable

#### GC-01 · P0 · test(graph) — Record the Graph-to-Curves baseline

**Branch evidence** · [#192](https://github.com/expert10000/Math3D/pull/192) · [b906c9d5](https://github.com/expert10000/Math3D/commit/b906c9d511ad8a66e60d0fb6e73670ec8cc48bd1)

**Implementation.** Turn the direct probes into deterministic core and renderer fixtures. Generate one row per Atlas entry and authored object with promotion status, plan status, source bounds, resulting bounds and rejection reason. Compare individual object IDs so a regression cannot be hidden by a different branch becoming available. Track the four known defect families with five narrowly scoped regression cases and an owner commit below.

**Acceptance tests**

- Reproduce the pinned totals 149, 169, 111 and 81. Capture all ten changed endpoint policies individually. Sort by entry ID and local object ID before comparison.
- A deliberately changed flag, new unexpected rejection or wrong derivative vector is detected even if all totals remain unchanged.
- Enforce strict expected-failure semantics. Each fix converts its example to a passing assertion. No entire suite is skipped.

#### GC-02 · P0 · fix(curves) — Preserve domain membership through differential preparation

**Branch evidence** · [#192](https://github.com/expert10000/Math3D/pull/192) · [140315aa](https://github.com/expert10000/Math3D/commit/140315aa7ced9ec238ec60169a71be870a31e35b), [45ad6eef](https://github.com/expert10000/Math3D/commit/45ad6eefd6615a473d601b411285b0c9106a6ae5)

**Depends on GC-01.** Copy the authored open/closed flags through promotion, preparation, point queries and interval tools. Provide one domain-membership operation for consumers. Validate periodic wrapping separately from positional closure. Preserve existing defaults for legacy data that genuinely lacks endpoint flags.

**Acceptance tests**

- Check all four interval variants for the same arc. At each excluded endpoint the value is unavailable, an interior point evaluates and an explicitly requested one-sided limit has a distinct label.
- All ten affected Atlas branches retain both flags after preparation and serialization. A test evaluator that throws on excluded endpoints receives no such call.
- Reverse a half-open path twice. The included physical endpoint follows the orientation change and the initial domain is restored.

#### GC-03 · P0 · fix(curves) — Use valid derivative stencils at boundaries

**Branch evidence** · [#192](https://github.com/expert10000/Math3D/pull/192) · [15e3728e](https://github.com/expert10000/Math3D/commit/15e3728eeaadafef2a28424deae274abeafc0b46)

**Depends on GC-02.** Review the first, second and third numerical derivative fallbacks together. Derive weights for distinct admissible nodes and use one-sided stencils where required. Scale steps by derivative order, domain size and precision. Preserve analytic callbacks. Report the method and an instability diagnostic when refinement fails.

**Acceptance tests**

- For (t,t²) over [0,1] without callbacks, compare both components of the second derivative with (0,2) at 0, near 0, 0.5, near 1 and 1. Start with absolute tolerance 10⁻⁵ per component on this fixture.
- For (t,t²,t³), compare the third derivative with (0,0,6) at the endpoints and interior to 10⁻³. Exercise a scaled interval and an interval with too few representable points.
- Supply exact callbacks and count invocations. Verify no hidden fallback. An unqualified seam must never trigger periodic wrapping.

#### GC-04 · P0 · fix(curves) — Distinguish zero, undefined and unresolved geometry

**Branch evidence** · [#192](https://github.com/expert10000/Math3D/pull/192) · [b006c22d](https://github.com/expert10000/Math3D/commit/b006c22d948a7395ba0a757790aa26865e4b22fe), [89fa6349](https://github.com/expert10000/Math3D/commit/89fa63490290994895434030cb839a5e9fcd905c)

**Depends on GC-03.** Make the richer differential result the authority for scientific use. Include speed, rank or cross-product diagnostics and per-quantity availability. Migrate consumers of numeric-only helpers, keeping a compatibility wrapper only where a non-scientific rendering path requires it. Distinguish zero speed from a proven geometric cusp and numerical uncertainty from a mathematical singularity.

**Acceptance tests**

- A regular straight line has curvature zero, no finite osculating radius, no Frenet normal and undefined torsion. A regular planar circle embedded in 3D has defined torsion zero.
- For (t²,t³) at 0, show zero speed and unavailable ordinary curvature. For (t³,0), report the stationary parametrization without inventing a geometric cusp.
- Check table, overlay, command, report and export for the same status. Missing values cannot enter averages as zero. Repeat under a change of length units.

#### GC-05 · P0 · fix(graph) — Refine aliased command previews under a work budget

**Branch evidence** · [#192](https://github.com/expert10000/Math3D/pull/192) · [66c22f1e](https://github.com/expert10000/Math3D/commit/66c22f1ee2a53f8cb54c1fae072d9295a42b4b19)

**Depends on GC-01.** Reuse the Graph sampling policies where applicable to command layers. Keep inserted probes in ordered segments. Combine a chord error test with an independent shifted probe, finite-value checks and an explicit resolution cap. Do not equate rapid oscillation with a pole. Keep exact point probes independent of rendering.

**Acceptance tests**

- For cos(320πx) on [0,1], the qualified high-budget sample reaches below −0.99 and above 0.99. Test cos(640πx) as a case where midpoint and endpoints agree. Neither may silently appear as a resolved constant.
- At a deliberately tiny budget require explicit unresolved spans, a bounded evaluation count and a visible warning. The direct probe at 1/320 for the first example returns −1.
- A horizontal line remains inexpensive. A pole in 1/(x−0.3) is never bridged. A cancelled sampling generation cannot replace the next preview.

#### GC-06 · P0 · feat(graph) — Open an editable ParametricPlot from Kernel Lab

**Branch evidence** · [#192](https://github.com/expert10000/Math3D/pull/192) · [c916d87d](https://github.com/expert10000/Math3D/commit/c916d87dbe5d23e8d5a9bff61377ee54fc9e5c8b)

**Depends on GC-02, GC-04 and GC-05.** Extend the existing Lab draft and Graph review flow with a discriminated parametric variant. Carry the selected layer, two expressions, local iterator, interval, bindings and origin. Import through the existing Graph command adapter. Keep object creation explicit and reversible. Reconcile the draft shape with the active MK-L work before editing shared files.

**Acceptance tests**

- Create a circle by command, Gallery and Graph editor. Compare normalized maps, orientation, domain and probe answers. Three independent creations keep separate IDs. Each linked handoff preserves its own origin.
- Select the second layer of a composite preview, cancel, then confirm. Cancellation creates nothing. Confirmation creates one editable Graph object and one undo transaction. The first layer remains unchanged.
- Promote the result to Curves, select π/2 and reopen. Check position, tangent, curvature and source. Unsupported syntax gives a reason without partial insertion. Existing explicit Plot transfer still works.

### Batch B — Extend the native language and Curve adapters

#### GC-07 · P1 · feat(kernel) — Lower explicit graphs and missing function forms

**Branch evidence** · [#193](https://github.com/expert10000/Math3D/pull/193) · [a064b0d7](https://github.com/expert10000/Math3D/commit/a064b0d7a7480f03799568db6dbf4f23d864b8a7), [187f2f03](https://github.com/expert10000/Math3D/commit/187f2f0328c64e55e265d851230ad54a18acc52d)

**Depends on GC-02–04.** Map y=f(x) to (x,f(x)) for the differential plan while retaining x as the user coordinate. Add typed mappings or qualified evaluator support for ln, sinc, asinh, acosh and sign. Bind constants and local symbols by scope. Record unsupported derivative orders separately from unsupported evaluation.

**Acceptance tests**

- All 24 explicit objects receive either an equivalent direct plan with independent spot checks or a specific mathematical blocker. The delivery target is 24 ready plans. A generic source-kind refusal fails the gate.
- Exercise all six rejected parametric branches. Check ln at 1 and outside its real domain, sinc at zero and near zero, inverse hyperbolic compositions, acosh at 1 and sign across 0.
- Target 111 admitted plans for the original 111 promotions. Publish exceptions individually. At a nondifferentiable point an admitted plan must still withhold invalid derivatives. Confirm the original 81 have no domain regressions.

#### GC-08 · P1 · feat(curves) — Promote polar curves without losing traversal

**Branch evidence** · [#193](https://github.com/expert10000/Math3D/pull/193) · [c0aedc70](https://github.com/expert10000/Math3D/commit/c0aedc70a727a6f16579cf8b117e949a2387b1ab), [bd45d66e](https://github.com/expert10000/Math3D/commit/bd45d66eba08f7c8aa2377cbed55376418b01c08)

**Depends on GC-07.** Use the exact lift (r(θ) cos θ, r(θ) sin θ). Retain the radius expression, angular interval, original display convention and branch labels. Preserve negative radii and repeated turns. Distinguish zero radius from zero speed. Use the current polar measurement service for independent regression comparisons.

**Acceptance tests**

- All 43 baseline polar objects reach the promotion boundary with source and original angle recoverable. Compare position at interior and eligible boundary probes before and after transfer.
- At θ=π, r=cos θ is negative and gives (1,0). At θ=π/2 this curve crosses the origin at nonzero speed. For r=1+cos θ at π the speed vanishes.
- A two-turn unit circle has traversal length 4π. The adapter may not collapse it to one turn. Reopen and return to the same angular visit.

#### GC-09 · P1 · feat(graph) — Trace a selected implicit component into Curves

**Branch evidence** · [#193](https://github.com/expert10000/Math3D/pull/193) · [e95d1a50](https://github.com/expert10000/Math3D/commit/e95d1a50201b4f66c501d05eca2d883e37b61cc5), [1907d2ca](https://github.com/expert10000/Math3D/commit/1907d2ca4a658210d8aee7163b006efa0a669cd8)

**Depends on GC-02 and GC-05.** Extend the existing implicit extractor with component and segment selection, clipping flags, orientation and source correspondence. Use bounded gradient-based correction at regular points. Near critical cells stop, refine or request a branch choice. Store sampled geometry with residual and coverage evidence. Retain the implicit source for regeneration.

**Acceptance tests**

- On x²+y²=1 inside [−2,2]², recover a closed component. Require maximum sampled equation residual below 10⁻⁶ after correction and decreasing length error under a qualified refinement.
- On (x²+y²−1)(x²+y²−4)=0, select each circle independently. A smaller viewport that cuts the outer circle must produce clipped pieces.
- At xy=0, avoid an arbitrary join through the origin. Run each of the 15 implicit presets and record selected components, unresolved cells or an actionable reason. Do not require 15 analytic parametrizations.

#### GC-10 · P1 · feat(language) — Dispatch one-parameter ParametricPlot3D to Curves

**Branch evidence** · [#193](https://github.com/expert10000/Math3D/pull/193) · [07ff2b86](https://github.com/expert10000/Math3D/commit/07ff2b86a0c58460af9df482b1d4225c86339d42)

**Depends on GC-06 and GC-07.** Add a registry signature for three coordinates and one iterator, retaining the two-iterator surface signature. Use the same typed call from the editor, autocomplete, notebook and UI. Offer Open in Curves for the space curve and Open in Surfaces for a patch. A planar projection remains an explicit derived view.

**Acceptance tests**

- Evaluate the helix in section 5. At π/2 the 3D point is (0,1,π/2). Transfer, rotate the view, edit pitch, undo and reopen. The source remains three-dimensional.
- A two-parameter torus reaches the original surface handler with the same coordinate map as before. Existing surface tests remain green.
- Reject wrong coordinate counts, duplicate binders, unsupported options and invalid ranges with argument-specific spans. No command silently discards z.

#### GC-11 · P1 · feat(language) — Expose PolarPlot and bounded ContourPlot

**Branch evidence** · [#193](https://github.com/expert10000/Math3D/pull/193) · [75233f4f](https://github.com/expert10000/Math3D/commit/75233f4f669e3787b2d5c7c256163274850ca1d0)

**Depends on GC-08–09.** Route the single-radius form and a single implicit equality over a bounded rectangle into existing Graph operations. Preserve a typed implicit equation and contour level. Document the admitted forms in the registry and derive examples from it. Expand multi-level and option coverage only with corresponding tests.

**Acceptance tests**

- The cardioid and unit-circle examples in section 5 create editable native Graph objects. Their point queries or residuals match the same sources entered in Graph.
- An empty level set reports no component. A clipped contour records its boundary. Branch selection survives save/reopen when correspondence is unambiguous.
- Reject an unsupported region predicate or option with a clear diagnosis. Standard help, command preview and actual execution agree about support.

#### GC-12 · P1 · feat(kernel) — Expose length and moving-frame results

**Branch evidence** · [#193](https://github.com/expert10000/Math3D/pull/193) · [e6d03fbc](https://github.com/expert10000/Math3D/commit/e6d03fbc947fc1fa86501c43b4970c9e918d4ad5), [61eac09a](https://github.com/expert10000/Math3D/commit/61eac09a14688cfa7582d1fb07512f97ad164164)

**Depends on GC-04 and GC-10.** Start with typed native curve studies for speed, cumulative distance, curvature, torsion and frames. Admit standard ArcLength and FrenetSerretSystem forms only for verified domains and result structures. If a form cannot be evaluated exactly, offer an explicitly numerical study. Keep a traversal-specific operation for repeated visits.

**Acceptance tests**

- For the unit circle over one turn, return 2π exactly on the symbolic path and a tolerance-labelled estimate on the numerical path. A reverse traversal preserves length.
- For the helix, verify length 2π√2, curvature and torsion 1/2, a right-handed orthonormal frame and its derivative identities at multiple parameters.
- Straight lines and stationary points respect GC-04. A deliberately exhausted integration budget returns incomplete evidence. No frame method changes automatically without disclosure.

### Batch C — Make Graph and Curves work as a continuous study

#### GC-13 · P1 · feat(graph) — Inspect any supported curve at the selected visit

**Proposed commit** · `GC-13 feat(graph): inspect curve points by source, branch and visit`

Extend the request used by `inspectGraph2DFunctionPoint`. Keep the existing explicit x entry point as an adapter. Identify a visit by revision, object, branch, coordinate kind and source coordinate. For a sampled path retain the walk, segment and local position. Derive screen location from the selection. Never reconstruct the selected visit from screen coordinates after a zoom.

Route selection changes through the inspector hook and worker with a request generation. Propagate the same selection to the Curves cursor, table and plots. Cancel stale work on edit and prevent selection feedback loops. At a vertical tangent show a vector even when slope is unavailable. At a stationary point keep a limiting line separate from a unit tangent.

**Code to inspect** · [graph2dFunctionInspector.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/packages/core/src/graph2dFunctionInspector.ts), [graph2dInspector.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/packages/core/src/graph2dInspector.ts), [Graph2DFunctionInspector.tsx](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/renderer/src/graph2d/Graph2DFunctionInspector.tsx), [useGraph2DFunctionInspector.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/renderer/src/graph2d/useGraph2DFunctionInspector.ts), [graph2dFunctionInspectorWorker.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/renderer/src/graph2d/graph2dFunctionInspectorWorker.ts), [graphCurveCursor.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/renderer/src/graph2d/graphCurveCursor.ts)

**Depends on GC-06–09.** Extend the current inspector and worker hook with source-specific tabs. Display x, t, θ, local branch position or distance as appropriate. For implicit sources use the gradient and a declared orientation at regular points. Link crosshairs between Graph, Curves, numerical table and the derivative, speed and curvature plots. Provide keyboard entry of the coordinate.

**Acceptance tests**

- Inspect a vertical tangent on a circle. Its tangent vector is valid while a finite dy/dx is unavailable. Switching the viewport aspect ratio does not change mathematical measurements.
- Pick the same crossing twice by its two parameters. Selecting one visit displays the correct tangent and corresponding table row without changing the other.
- Change a parameter with the inspector open. Superseded jobs cannot publish. Verify keyboard-only operation, focus return and narrow-screen access to values and diagnostics.

#### GC-14 · P1 · feat(graph) — Share intervals between canvas, inspector and report

**Proposed commit** · `GC-14 feat(graph): share interval selection and signed comparisons across studies`

Extend `inspectGraph2DFunctionRange` around one interval record. Store both requested bounds and valid subintervals after intersection, with endpoint flags, orientation, function order and known holes. Have drag, typed input and report editing call one validator.

During pointer movement update the preview only. On commit calculate the signed integral of f−g and the integral of its absolute value on supported subintervals. Show the partition and any incomplete span. Save method and error with the result. Reuse the same interval for derivative, integral, approximation and quadrature views.

**Code to inspect** · [graph2dIntervals.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/packages/core/src/graph2dIntervals.ts), [graph2dAreaBetweenFunctions.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/packages/core/src/graph2dAreaBetweenFunctions.ts), [Graph2DIntervalResultsPanel.tsx](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/renderer/src/graph2d/Graph2DIntervalResultsPanel.tsx), [GraphsWorkspace.tsx](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/renderer/src/graph2d/GraphsWorkspace.tsx)

**Depends on GC-13.** Reuse the Graph Report area-between operation and existing interval controls. Support a second function, common-domain preview, visible split points and separate signed and absolute results. Reuse existing derivative, integral, Taylor and quadrature studies as linked views. Capture work limit, estimated error and gaps with the saved interval.

**Acceptance tests**

- For f=x and g=−x on [−1,1], show a crossing at 0, signed difference 0 and absolute area 2. On [0,1] swapping functions changes the signed result from 1 to −1 and preserves area 1.
- For x² on [0,2], the derivative at 2 is 4 and the accumulated integral at 2 is 8/3. Dragging, typing and restoring bounds produce equivalent studies.
- A pole or unsupported open endpoint prevents a spurious complete result. Expose requested and effective intervals. One completed drag makes one undo entry. Historical report results remain tied to their inputs.

#### GC-15 · P1 · fix(graph) — Reconcile PS-01–12 with current contact analysis

**Proposed commit** · `GC-15 fix(graph): reconcile singularity visits with self-crossings and Curves Contacts`

Start from #191. Match events by source revision, branch and parameter neighborhoods, then check spatial residuals. Use separate records for the cluster, visit and branch pair. Deduplicate observations of the same event while retaining each algorithm’s evidence. Preserve the existing transverse-crossing result and saved report schema.

Compare the PS, Graph and Curves outputs on the complete section 8 corpus. Invalidate overlays when the document changes and make historical reports read-only evidence. Keep candidates, refined numerical events and exact algebraic properties separately labelled. An unresolved finite scan cannot certify absence.

**Code to inspect** · [graph2dParametricSingularities.ts](https://github.com/expert10000/Math3D/blob/e1c0171d249d6a3bf79ee4c514372d179a6f32e2/packages/core/src/graph2dParametricSingularities.ts), [graph2dSingularityInspection.ts](https://github.com/expert10000/Math3D/blob/e1c0171d249d6a3bf79ee4c514372d179a6f32e2/packages/core/src/graph2dSingularityInspection.ts), [graph2dParametricSelfCrossings.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/packages/core/src/graph2dParametricSelfCrossings.ts), [curveContactInspection.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/renderer/src/curveAnalysis/curveContactInspection.ts)

**Depends on GC-04, GC-13 and the #191 recovery.** Use the PS recovery in #191 and compare its integrated behavior with Graph self-crossings and Curves Contacts. Consult #152 only for provenance. Preserve new singularity algorithms, tests and report integration that add coverage beyond Graph self-crossings and Curves Contacts. Share visit records and residuals. Record a candidate, a refined numerical event and a proved algebraic property separately. Regenerate preview artifacts only after reviewing their source changes.

**Acceptance tests**

- Distinguish a transverse node, a tangent contact, a semicubical cusp, an ordinary closed seam, an interval traversed twice and an unresolved close approach. A tolerance change must not silently upgrade evidence.
- Selecting a marker reveals all associated visits, residuals, available limiting tangents and an overlay of retraced spans. Stale markers disappear after editing the source.
- Run the Graph freeze and previously failing smoke groups against both the integration base and the candidate. Keep a failure-by-failure comparison and resolve introduced regressions before merge.

#### GC-16 · P1 · feat(curves) — Measure loops and repeated traversals by branch

**Proposed commit** · `GC-16 feat(curves): measure selected loops and repeated traversals by visit pair`

Consume the PS-11 linked traversal operation. Resolve start and end visits against the same source revision, validate inclusion and closure, then pass the oriented bounds to the existing signed-area and speed integrators. A seam can join the endpoints without discarding distinct interior visits.

Expose signed swept area, nonnegative traversal length and independently computed geometric area as distinct results. Save the selected pair, orientation, residual and multiplicity. Refuse missing visits after an edit and require reselection when the source becomes ambiguous.

**Code to inspect** · [graph2dSingularityLoop.ts](https://github.com/expert10000/Math3D/blob/e1c0171d249d6a3bf79ee4c514372d179a6f32e2/packages/core/src/graph2dSingularityLoop.ts), [graph2dParametricSignedArea.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/packages/core/src/graph2dParametricSignedArea.ts), [curveSelfContactLoop.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/renderer/src/curveAnalysis/curveSelfContactLoop.ts), [curveContactSplit.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/renderer/src/curveAnalysis/curveContactSplit.ts)

**Depends on GC-12 and GC-15.** Connect existing parametric signed-area, arc-length and loop extraction paths. Allow a user to select entry and exit visits, inspect orientation and measure either a chosen loop or the full traversal. Store the visit pair, closure residual, orientation and multiplicity. For geometric union area require an explicitly supported decomposition.

**Acceptance tests**

- For (sin t,sin 2t) over [0,2π], detect the origin visits at 0, π and 2π with the seam recognized. The two lobe areas have opposite signs and magnitude 4/3. The full signed area is zero.
- For the twice-traversed unit circle, signed swept area is 2π and traversal length is 4π. The geometric disk area is π when computed independently. Use distinct labels.
- Reversing the path flips signed area. An open arc receives no implicit closing chord unless requested. The report retains the branch selection after reopening.

#### GC-17 · P1 · feat(curves) — Link spline quality to the source data

**Proposed commit** · `GC-17 feat(curves): link spline residuals and continuity evidence to observations`

Store the input row ID, matched spline parameter, fitted position, residual vector, weight and units for each observation. Recompute summary statistics from these rows. Name the norm and weighting rule. Preserve repeated rows and explain rejected or missing values.

Compare both fits using identical points, weights and constraints. Link selections across the table, comb and viewport. Retain the full 3D vectors before projection. Test endpoint derivatives in a common parameter convention and explain how G1 differs from C1.

**Code to inspect** · [splineFit.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/packages/core/src/geometry/curve-core/spline/splineFit.ts), [splineFitArtifact.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/renderer/src/curveAnalysis/splineFitArtifact.ts), [splineFitScene.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/renderer/src/curveAnalysis/splineFitScene.ts), [splineFit.test.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/renderer/src/curveAnalysis/splineFit.test.ts)

**Depends on GC-04, GC-13 and the #191 recovery.** Build on the projected comb, C0/G1/G2/C1/C2 endpoint constraints, fit recheck and existing evidence. Add a linked comparison of original samples, residual vectors, curvature and join diagnostics. Distinguish projected and spatial curvature. Offer side-by-side results for chord-length and centripetal fits with identical input rows and declared constraints.

**Acceptance tests**

- Fit one unevenly sampled arc with both parameterizations. Selecting the worst recorded residual locates the original row and corresponding spline parameter. Recalculate RMS and maximum directly from those rows.
- A join with equal tangent direction and unequal derivative magnitudes passes G1 and fails C1. A positional gap fails C0. Verify the spatial curvature-vector jump against the recorded G2 tolerance.
- Drag a weighted control point, inspect changes, undo and restore the original evidence. A projection change cannot alter the recorded 3D fit. Clearly identify parameter-matched residuals.

#### GC-18 · P1 · feat(curves) — Link moving frames to surface geometry

**Proposed commit** · `GC-18 feat(curves): synchronize transported frames and surface curvature with the 3D view`

Use the curve-to-surface link to map an inspected parameter to the surface chart. For a unit tangent T and chosen surface normal n, project dT/ds on n and n × T. Display signed normal and geodesic curvature with the displayed convention. Check their squared sum against curvature squared.

Record the initial normal, transport direction and restart reason. Distinguish frame breakdown from a surface-link failure. For a closed sweep measure rotation around the tangent before applying any requested correction. Rebuild only affected tube dependencies and make the edit reversible.

**Code to inspect** · [nativeCurveStudy.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/packages/core/src/nativeCurveStudy.ts), [frenetFrame.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/packages/core/src/geometry/curve-core/eval/frenetFrame.ts), [curveSurfaceCursor.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/renderer/src/curveAnalysis/curveSurfaceCursor.ts), [studyCurveSurfaceLink.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/renderer/src/projects/studyCurveSurfaceLink.ts), [StudyCurveSurfaceControl.tsx](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/renderer/src/components/StudyCurveSurfaceControl.tsx)

**Depends on GC-10, GC-12 and GC-13.** Synchronize a moving triad, curvature, torsion and arc-length plots with the 3D viewport. Offer Frenet and Bishop frames explicitly. Keep the initial normal, transport method and any twist correction. For a curve on a surface, request the surface normal and curvature components through the existing surface connection.

**Acceptance tests**

- Scrub the helix uniformly by distance. Verify frame orthogonality and orientation. A frame restart after a gap is shown. At an inflection the Frenet frame can be unavailable while a qualified transported frame continues.
- On the unit sphere equator, geodesic curvature is zero and normal curvature has magnitude one. Reverse the surface normal and check the signed convention. Removing the surface link leaves intrinsic curve measurements available.
- On a closed path, display residual transport rotation before any correction. Regenerate a tube after a source edit and check seam, orientation, dependency revision and undo.

### Batch D — Verify independent answers and qualify the workflow

#### GC-19 · P1 · test(wolfram) — Compare reference quantities against Wolfram Engine

**Proposed commit** · `GC-19 test(wolfram): compare curve invariants and singular visits against reviewed fixtures`

Add independent examples to the existing reviewed script route. Use exact expressions where available and independent high-precision reference values otherwise. Normalize parameter units, orientation and coordinate order before comparing. Keep symbolic equality, numerical agreement and unavailable quantities distinct.

Include held-out parameters near endpoints. Record request digest, engine version, assumptions, precision, timing, result and discrepancy per quantity. A deliberate torsion sign change must identify only the affected comparison. Run missing-provider cases offline and live checks on an activated installation.

**Code to inspect** · [graphplots.wls](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/wolfram/graphplots.wls), [wolframGraphCommands.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/renderer/src/kernel/wolframGraphCommands.ts), [nativeCurveStudy.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/packages/core/src/nativeCurveStudy.ts)

**Depends on GC-12 and GC-16.** Add a reviewed fixture script beside graphplots.wls and a native comparison module. Start with exact constants and high-precision evaluations of the analytic fixtures in section 7. Normalize axis order, parameter direction, assumptions and frame convention. Compare mathematical values, independent of plotting meshes. Keep the reference request on the approved provider path.

**Acceptance tests**

- Run on an activated installation and retain the actual version, request digest, precision, values, discrepancies and status for each quantity. Check a circle, helix, cusp, node and double traversal. For repeated visits use an explicit speed integral as the traversal reference.
- Compare a left-handed helix and the original. Curvature is unchanged and torsion reverses. A deliberate sign error fails the affected comparison and displays both values.
- Test missing installation, activation failure, timeout, malformed response and changed document revision. Native offline work stays available. A mock response cannot earn a live verification badge.

#### GC-20 · P1 · feat(sage) — Verify exact algebraic curve properties

**Proposed commit** · `GC-20 feat(sage): attach exact plane-curve singularity evidence to Graph branches`

Reuse the validated polynomial request and the existing scientific worker. Bound degree, coefficient size, term count and elapsed time. Canonicalize coefficients by exponent pair. Include coefficient field and solution field in the response. Tie results to the equation revision and verified branch correspondence.

Check the gradient ideal and first nonzero homogeneous part. Preserve extension-field directions when supported and state any search restriction otherwise. Check elimination candidates against source denominators and parameter bounds. Reject a result for a changed equation without discarding its historical receipt.

**Code to inspect** · [sageAlgebraicSingularity.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/packages/core/src/sageAlgebraicSingularity.ts), [SageAlgebraicSingularityView.tsx](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/renderer/src/features/sageLab/SageAlgebraicSingularityView.tsx), [sageAlgebraicSingularity.test.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/tests/unit/sageAlgebraicSingularity.test.ts), [sage-algebraic-singularity-desktop.spec.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/tests/e2e/sage-algebraic-singularity-desktop.spec.ts)

**Depends on GC-09 and GC-15.** Extend the existing Sage polynomial path with validated sparse coefficients, a declared base field and scoped results for singular points, multiplicity, lowest-degree homogeneous terms and tangent directions. Route only supported operations. Use a typed bridge to attach evidence to the corresponding Graph object and local branch. Record the distinction between rational solutions, real points and complex extensions.

**Acceptance tests**

- For x²+y²−1, show no singular point over the tested characteristic-zero field. For the node, cusp and tacnode in section 5, verify the origin, gradient, multiplicity and tangent cone. A repeated tangent alone cannot label the last two.
- For y²−2x², retain the two irrational real directions even if the cone does not split over the rationals. A rational-only result must state its scope.
- Reject unsupported transcendental input, excessive degree and malformed coefficient data before dispatch. Test timeout and worker absence. A live Sage result and a native numerical candidate remain separately inspectable.

#### GC-21 · P2 · feat(geometry) — Turn constructions into traces, loci and envelopes

**Proposed commit** · `GC-21 feat(geometry): trace driven constructions and validate envelope candidates`

Record the driver domain, tracked object and topology of the dependency chain. Sample bounded intervals independently so gaps remain gaps. A trace stores parameter-to-sample correspondence. A frozen copy must stay independent of subsequent driver edits.

For a supported family F(x,y,t)=0 solve F=0 and ∂F/∂t=0, then substitute and check admissible t, domain and degeneracy. Distinguish a reachable envelope from an algebraic candidate. This P2 item can be deferred explicitly without claiming release coverage.

**Code to inspect** · [constructionDependencyTree.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/renderer/src/geometry/constructionDependencyTree.ts), [graph2dComponent.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/packages/core/src/graph2dComponent.ts), [graph2dSampling.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/packages/core/src/graph2dSampling.ts)

**Depends on GC-15–16. GC-20 is optional for exact corroboration.** Use the existing construction dependency graph to choose a driver and a tracked object. Store a parameterized trace with discontinuities, orientation and sample correspondence. For a supported family of lines or curves, expose an envelope candidate from the family equation and its parameter derivative. Check candidates against the original domain and branch conditions.

**Acceptance tests**

- Trace a point on a rolling unit circle to produce (t−sin t,1−cos t). Inspect the stationary visit at 0 and traversal length 8 for one arch. A sampled result carries an error estimate.
- For y=2tx−t² with −1≤t≤1, obtain the envelope y=x² on the valid x interval. Verify the parameter t=x and enforce both bounds after elimination.
- Freeze a trace, change the driver, refresh the linked version and undo. A path with gaps retains them in Curves. An algebraic closure without reachability evidence is labelled accordingly.

#### GC-22 · P1 · feat(project) — Save and replay a linked scientific study

**Proposed commit** · `GC-22 feat(project): persist and replay linked curve studies with stable identities`

Extend the existing snapshot and history paths. Store a source reference, transitive dependency revisions, method options, branch coordinate and evidence receipt separately. Validate proposed ID remapping before any mutation. Preserve original IDs for ordinary reopen and retain an explicit map for import.

Test refresh, freeze, detach and fork as separate transactions with preview and undo. Reopen offline after a full process restart. Preserve older graph-report.v1 and project v1 fixtures. A stale algorithm result remains readable with its method and revision.

**Code to inspect** · [nativeProjectRestore.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/renderer/src/projects/nativeProjectRestore.ts), [nativeProjectRestore.test.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/renderer/src/projects/nativeProjectRestore.test.ts), [commandNotebook.test.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/renderer/src/kernel/commandNotebook.test.ts), [graph2dPersistence.test.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/renderer/src/core/graph2dPersistence.test.ts)

**Depends on GC-06, GC-14, GC-16 and GC-18.** Connect existing recipe lifecycle and project attachment mechanisms to command origins. Reconcile with MK-L snapshot, history, reference and replay work. Track only actual transitive bindings when safe. Offer refresh, freeze, detach and fork with a preview of effects. Save method settings and evidence separately from current calculations.

**Acceptance tests**

- Create radius a, dependent b=2a and an unrelated c. A curve using b updates after an edit to a. Editing c leaves the mathematical dependency set unchanged. Duplicate display names do not retarget references.
- Export a snapshot and construction history separately. Replay into a new project with ID mapping. Compare the resulting definitions and studies. A cycle, missing source or invalid reference fails atomically.
- Open a legacy v1 project and a newly saved project offline. Verify branch, bounds, linked source, orientation and historical receipts. A changed provider or algorithm leaves the old evidence readable and marks recomputation as needed.

#### GC-23 · P1 · perf(graph) — Keep interaction responsive under analysis load

**Proposed commit** · `GC-23 perf(graph): coalesce interactive sampling and reject stale analysis results`

Instrument event receipt, worker queue, computation and paint separately. Use bounded caches keyed by all mathematical inputs and method settings. Give viewport tessellation a separate key. Count evaluations, cancellations, outstanding jobs, cache hits and peak memory.

Keep deterministic fixtures for rapid slider motion and reversed completion order. Record machine, browser, OS, data size, warm-up and cold timings. Compare p50 and p95 on identical hardware. Check that dragging sends no optional-provider requests.

**Code to inspect** · [graph2dSamplingJobs.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/packages/core/src/graph2dSamplingJobs.ts), [graph2dSamplingKey.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/renderer/src/graph2d/graph2dSamplingKey.ts), [graph2dSamplingWorker.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/renderer/src/graph2d/graph2dSamplingWorker.ts), [graph2dPerformance.test.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/renderer/src/graph2d/graph2dPerformance.test.ts)

**Depends on GC-05, GC-13 and GC-22.** Instrument sampling, worker scheduling and rendering independently. Cache prepared evaluators by expression, bindings, domain, assumptions and method. Separate viewport-dependent tessellation from mathematical analysis. Coalesce slider previews, cancel obsolete requests and reserve precise measurements for stable selections. Run stress tests before fixing product budgets.

**Acceptance tests**

- Replay 100 slider changes with deliberately out-of-order worker completion. The last generation wins. Inspect cancellation counts, live jobs, peak memory, sample count and event-to-paint p50/p95.
- On a named reference desktop, use an initial target of p95 below 100 ms for a warm circle preview across 100 edits. Report cold start separately. Establish separate web and mobile baselines before setting their thresholds.
- Zoom without changing the mathematical source. Plot detail may change while a saved length remains invariant. With optional providers configured, ordinary dragging produces zero external requests.

#### GC-24 · P1 · test(release) — Qualify the integrated scientific journeys

**Proposed commit** · `GC-24 test(release): qualify Graph and Curves journeys across supported runtimes`

Create a release manifest with exact source and build identity, command, fixture, environment, provider, result, artifact and limitation. Run the four journeys in section 7 on the candidate and repeat critical checks after integration. Compare the section 9 object pairs individually.

Publish examples matching the admitted command subset. Separate native offline, live verification, web, installed desktop and physical device evidence. A deferred P2 item, unavailable provider or unrun platform must have an explicit status. Attach failure logs and rerun evidence to the exact fixed revision.

**Code to inspect** · [graphCurveContinuity.test.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/renderer/src/math/graphCurveContinuity.test.ts), [lab-workspace.spec.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/tests/kernel-web/lab-workspace.spec.ts), [curve-scene-project.spec.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/tests/e2e/curve-scene-project.spec.ts), [project-study-curve-surface.spec.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/tests/e2e/project-study-curve-surface.spec.ts)

**Depends on the preceding release scope.** Collect a reproducible manifest for the exact candidate and merged revision. Separate core, renderer, browser, packaged desktop, real mobile and optional backend evidence. Refresh the Atlas coverage table and compare by source and branch. Label deferred P2 work explicitly. Publish command help and a worked example with the same tested formulas.

**Acceptance tests**

- Execute the circle, cusp, helix and torus journeys in section 7, with commands and direct UI creation. Verify undo, save, full process restart, reopen and return navigation. Confirm keyboard, touch and localized number entry.
- Compare baseline and candidate for every original Atlas object. Zero newly lost supported objects, zero silently changed endpoints and zero stale-result substitutions. Every unsupported operation has a visible reason.
- Attach the exact build identifier and logs per platform. Check native-only operation without either external kernel. Verify each optional capability independently and leave unexecuted combinations marked unverified.

## Appendix C · Reference quantities and release gates

### Reference quantities

Use exact expressions as oracles on the admitted symbolic subset. For numerical comparisons on smooth unit-scale examples start with |a−b| ≤ 10⁻⁹ + 10⁻⁸ max(|a|,|b|) for direct analytic or automatic differentiation results. Derivative stencils, adaptive integration and traced contours have their own error budgets. Report absolute errors near zero. Compare statuses before values. These tolerances are proposed acceptance thresholds. Record measured accuracy separately.

| Fixture | Interval or point | Expected evidence |
|---|---|---|
| Parabola (t,t²) | [0,1] | Second derivative (0,2) including both endpoints. Curvature 2/(1+4t²)^(3/2). |
| Circle (R cos t,R sin t) | One positive turn, R>0 | Speed R, length 2πR, signed curvature 1/R and signed area πR². |
| Helix (cos t,sin t,t) | [0,2π] | Speed √2, length 2π√2, curvature 1/2, torsion 1/2. Reflect z for torsion −1/2. |
| Stationary regular image (t³,0) | 0 | Zero speed of this parametrization. The underlying straight image has no geometric cusp. |
| Semicubical cusp (t²,t³) | 0 | Ordinary regular curvature unavailable. The limiting tangent line is the x-axis. |
| Nodal cubic (t²−1,t(t²−1)) | t=−1,+1 | Same point (0,0), distinct slopes −1 and +1. Preserve both visits. |
| Circle traced twice | [0,4π] | Two turns, traversal length 4π, geometric circle length 2π. |
| Implicit tacnode y²=x⁴ | (0,0) | Two real branches y=±x² with common tangent. |
| Hyperbola xy=1 | Window [−3,3]² | Disconnected pieces with no bridge across x=0. |
| Pole 1/(x−0.3) | [0,1] | Separated segments. Ordinary improper integral does not converge. A principal value requires a separate request. |
| Torus profile (3+cos v,sin v) | One turn around the vertical axis | Area 12π², enclosed volume 6π², Gaussian curvature 1/4 at the outside and −1/2 at the inside. |

### Four release demonstrations

1. **Editable circle.** Create independently from Gallery, Graph and ParametricPlot. Confirm mathematical equivalence and distinct project IDs. Choose a linked instance, vary radius, inspect a saved probe and reopen. A UI edit should expose the equivalent supported command.
2. **Singular curve.** Inspect the cusp, node and double traversal alongside one another. Show how a stationary visit differs from multiple visits to a point and from a singularity of an implicit polynomial. Compare selected results with Sage where applicable.
3. **Space curve.** Create the helix in Kernel Lab, open Curves, inspect local frames, sweep a tube and compare analytic values with Wolfram. Repeat offline with saved evidence and no attempted external evaluation.
4. **Graph to Surfaces to Geometry.** Revolve the profile in the table around its vertical axis. Compare it with the direct surface command below, a Gallery torus and a UI torus using the same radii, placement and orientation. Compare surface position and intrinsic measurements after documented coordinate alignment. Independently created objects need not share IDs, parameter origin or triangulation. Change the minor radius of the linked profile and confirm the linked surface and mesh become stale. Refresh, undo and reopen.

```wolfram
ParametricPlot3D[
  {(3+Cos[v]) Cos[u], (3+Cos[v]) Sin[u], Sin[v]},
  {u,0,2 Pi}, {v,0,2 Pi}
]
```

### Evidence format for the next thread

Keep one record per tested quantity or workflow. Use `passed`, `failed`, `blocked`, `deferred` or `unverified`. Capture the PR head, integration base and actual merged revision in separate fields. Include the affected object ID, domain, orientation, method and provider for scientific results.

| Gate | Candidate SHA | Base or merged SHA | Platform and provider | Command or journey | Expected | Observed | Status | Evidence link |
|---|---|---|---|---|---|---|---|---|
| GC-13 crossing | Pending | Pending | Native | Pick both nodal visits | Slopes −1 and +1 | Pending | Unverified | Pending |
| GC-14 region | Pending | Pending | Native | Compare x and −x on [−1,1] | Signed 0, absolute 2 | Pending | Unverified | Pending |
| GC-18 surface | Pending | Pending | Native | Unit sphere equator | Geodesic 0, normal magnitude 1 | Pending | Unverified | Pending |

After each batch, update the ledger with the new commits, show the candidate-to-main delta and record any intentionally deferred acceptance cases. Keep old evidence tied to its source revision.

## Appendix D · Parametric singularity qualification

Use the recovered [graph2d-parametric-singularity-analysis-roadmap.md](https://github.com/expert10000/Math3D/blob/e1c0171d249d6a3bf79ee4c514372d179a6f32e2/docs/graph2d-parametric-singularity-analysis-roadmap.md) as the original scientific contract for GC-15 and GC-16. The following PS table preserves its requested outcomes. The actual commit subjects and hashes are in section 2. A fixture target by itself is insufficient evidence of a passing run. Compare the implementation records for [graph2d-parametric-singularity-ps01-05-evidence.md](https://github.com/expert10000/Math3D/blob/e1c0171d249d6a3bf79ee4c514372d179a6f32e2/docs/graph2d-parametric-singularity-ps01-05-evidence.md), [graph2d-parametric-singularity-ps06-09-evidence.md](https://github.com/expert10000/Math3D/blob/e1c0171d249d6a3bf79ee4c514372d179a6f32e2/docs/graph2d-parametric-singularity-ps06-09-evidence.md) and [graph2d-parametric-singularity-ps10-12-evidence.md](https://github.com/expert10000/Math3D/blob/e1c0171d249d6a3bf79ee4c514372d179a6f32e2/docs/graph2d-parametric-singularity-ps10-12-evidence.md) with fresh results.

### Recovery scope and tests

| PS milestone and original subject | Intended change | Regression requirements |
|---|---|---|
| PS-01 `docs(graph): define parametric singularity contract and reference fixtures` | This specification. Native fixture manifest with expressions, domains, expected classifications, parameters, residual targets and mathematical derivations. Add a baseline legacy snapshot (old rows, statuses, IDs excluding elapsed time). | F01/F02/F03/F10 and original current self-crossing tests still pass. Baseline E2E and CI commands recorded with commit and environment. No algorithm changes. |
| PS-02 `feat(core): add bounded parametric jet evaluator` | New `graph2dParametricJets.ts`. Shared cache and raw evaluation accounting, source-domain checks, symbolic 1–3 jets with guarded AST size. Finite difference fallback has error estimates, handles cancellation and invalid domain. Document current MK-C05 capability differences. | F01 derivatives at ±1. F03 v and common normal second derivatives. F06/F07 third derivatives. F12 trig jet, F19 hole, F20 nonsmooth corner. Null for unreliable jets, finite-only serialization. Budget counts all probes. Old differential results unchanged. |
| PS-03 `feat(core): discover stationary parameters and ordinary cusps` | `graph2dParametricStationary.ts`. Speed² candidate search and bounded refinement including off-grid flat zero minima, local cusp jet test, stationary/extremal/constant diagnostics and endpoint policy. | F06/F07/F12 ordinary cusps at correct parameters. F09 not cusp, F08 not ordinary cusp, F10 reversal candidate, F18 regular, F20 constant/corner, F22 endpoint handling. Budget exhaustion incomplete. |
| PS-04 `feat(core): discover near-contact branch pairs` | `graph2dParametricBranchCandidates.ts`. Source-scaled AABB expansion and closest-chord seeds, adaptive phase shifts, diagonal/seam exclusions, domain gap handling and shared budget. Legacy crossing code untouched. | Includes F03 shifted tangent with no polygonal chord intersection as potential seed. F01/F02 recognized. F13 seam excluded. F19 missing value excluded. Large budget cap and fair split. No sampling-as-proof labels. |
| PS-05 `feat(core): refine and classify regular tangencies` | `graph2dParametricTangencies.ts`. Damped distance solve, common tangent-coordinate inversion, normal gap minima and signs, stable order-2 classifier, angular uncertainty and local residual verification. Integrate transverse evidence. | F03 order-2 touch at (-1,1). Shifted F03, residual and angle consistency across phases. F15 positive near-miss never promoted solely on residual. δ<0 resolvable case gives two crossings. F04/F05 not forced into quadratic or transverse. Uncertain angle near threshold unresolved. |
| PS-06 `feat(core): recognize supported higher-order contact and cusps` | Bounded order-4/5 symbolic/native jet plans, contact order verification using common-coordinate derivatives, restrict higher-cusp acceptance to qualified representation/branch evidence. Retain unresolved fallback for unsupported/high-order germs. | F04 order-3 tangential crossing, F05 order-4 touch, F08 order-(2,5) cusp. F09 not cusp. Case where higher derivative becomes noisy remains candidate. Complexity/precision guard tested. |
| PS-07 `feat(core): track retraced intervals and multibranch meetings` | `graph2dParametricRetracing.ts`. Aligned branch spans, same/opposite orientation, restricted exact symmetry checks where implemented, cluster pair/visit records, no duplicate seam crossing. Mixed stationary/regular handling. | F10/F11 opposite span, F14 same orientation, F13 none, F16 three pairs/one cluster, F17 cusp plus mixed meeting. No unbounded point explosion. Finite matches labeled candidate, proof claim requires checked identity. |
| PS-08 `feat(core): publish parametric singularity analysis envelope` | `graph2dParametricSingularities.ts`. Orchestration, typed events, work counters, deterministic IDs, source hash, options, precision, gap/jet evidence, incompleteness and diagnostics. Export in index. | Apply all supported fixture expectations at public entry. Old operation byte-stable for substantive fields. Budget/cancellation/no NaN, domain boundaries, deterministic sort, no unsupported proof claims. |
| PS-09 `feat(graph-report): expose parametric singularities operation` | Operation dispatch/settings validation, table/evidence mapping, compatibility, worker path, registry/inventory, version warnings, report serialization. Maintain `math3d.graph-report.v1`. | Graph Report outputs normalized publication and all shown values, preserves old saved reports. Unsupported object/type handled. Source currency independent of display. Size, column/row and target caps respected. |
| PS-10 `feat(graph): locate singularity branches and limiting tangents` | UI row selection, per-branch t probe, symbols, common and limiting tangent overlay, retrace ranges and directions, unresolved styling, accessible legends/labels, optional reference gallery. Integrate with local differential using separate evidence, not fake speed/curvature. | Locate relevant event on graph at zoom/log scales. Curve edits invalidate overlays. A saved result is historical only. F06 cusp limiting line and unavailable regular curvature. F03 branch probes ±1. Hidden object overlay suppressed. |
| PS-11 `feat(graph-report): connect singularities to signed loop area` | Explicit user action on suitable pair, closure validation, reuse signed-area v2 and arc-length operations, link parent event and source provenance, distinguish signed integral from area of faces. | F01 8/15, F03 −32/105, F10/F11 zero with positive length, F14 2π, F21 lobe ±4/3. Invalid, open or stale intervals blocked or unresolved. No closing chord. |
| PS-12 `test(graph): qualify singularity evidence and saved reports` | End-to-end desktop and relevant web/workers, export CSV/PDF, project save and cold reopen, stale-source and algorithm-version warning, deterministic no-view dependency, bounded stress and near-miss suite. Publish screenshots/test logs, CI SHA and limits. | All previous regression tests, new native and UI tests, release-supported CI. Repeatable evidence for all classes, explicit remaining uncertainty. Promote only qualified classes. |

### Analytical fixtures F01–F22

D denotes the absolute determinant of two velocity vectors divided by the product of their speeds, where both speeds are nonzero. A small value alone cannot distinguish a tangent contact from an unresolved close approach. At a stationary visit inspect independent derivatives and their reliability.

Use authored coordinates for every comparison. Fixtures should store expression strings, domain inclusion flags, expected parameters or spans, point, class, derivative/contact order evidence, permitted unresolved states and reference tolerances. The equalities in this section provide exact mathematical reference values.

#### F01 — Existing transverse nodal cubic

r(t)=(t²−1, t(t²−1)), t∈[-2,2]. Equal x implies s=±t. For s=-t≠t, equality in y requires t(t²−1)=0, thus {-1,1}. p=(0,0). v(-1)=(-2,2), v(1)=(2,2). Determinant -8, D=1. One crossing. Restricting to [0,2] leaves no distinct pair. Existing behavior and exact report row shape must remain.

#### F02 — Off-grid translated crossing

u=t−a, a=.137. r=(u²−1,u(u²−1)), t∈[-2,2]. Substitution into F01 yields a−1 and a+1, p=0, D=1. Seed grid phase must not change classification. Tests repeat a=.173 and negative shifts.

#### F03 — Ordinary quadratic tangency (legacy crossing operation unresolved)

r(t)=(t²−1,t(t²−1)²), t∈[-2,2]. Equal x=u again forces s=-t. Equal y with t≠0 forces u=0. Only pair (-1,1), p=0. Velocities (-2,0),(2,0). Branch graphs w±(u)=±sqrt(1+u)u², gap g=2sqrt(1+u)u²=2u²+u³+O(u⁴), g''(0)=4. Even second-order touch. Old operation MUST return no transverse rows and an unresolved diagnostic. New operation should report a tangential-touch, order 2, with numerical evidence or restricted exact validation.

#### F04 — Third-order tangential crossing

r=(t²−1,t(t²−1)³), domain [-2,2]. Same equality argument gives unique pair (-1,1), same tangent velocities. g(u)=2sqrt(1+u)u³=2u³+u⁴+O(u⁵). The branches cross with a common tangent, order 3. Do not mark transverse. Require signed gap evidence across scales, third-order analytic/jet evidence or keep higher order unresolved. Target after higher-order milestone.

#### F05 — Fourth-order osculating contact

r=(t²−1,t(t²−1)⁴), [-2,2]. Only pair (-1,1). Gap 2sqrt(1+u)u⁴, first nonzero gap derivative order 4 is 48. Both g'' and g''' vanish. No transverse row and no retrace claim. Order 4 if supported, otherwise higher-order candidate. Test an off-grid shift of F03–F05.

#### F06 — Ordinary semicubical cusp

r=(t²,t³), [-1,1]. v=(2t,3t²), zero only at 0. a=(2,0), b=(0,6), det=12. Equal x forces s=-t and equal y then forces t=0, so no distinct pair. p=0, cusp, limiting tangent y=0, regular curvature unavailable at 0. For t≠0, signed curvature 6t²/(4t²+9t⁴)^(3/2), diverging as 3/(4|t|). The single parameter must not be duplicated as a double point.

#### F07 — Off-grid transformed cusp

u=t−.137. r=(2+3u², -1+5u³), [-1,1]. v=0 at .137, p=(2,-1), a=(6,0), b=(0,30), det=180. Equal x/y again implies same parameter. Require translation, scale and seed-phase invariance where precision allows.

#### F08 — Higher-order cusp

r=(t²,t⁵), [-1,1]. v=(2t,5t⁴), zero only at 0. R''=(2,0), r'''=0, r^(5)=(0,120), independent determinant 240. The gap between normal values at x=u>0 is 2u^(5/2). No distinct self-pair. Ordinary cusp test must fail. Later classifier recognizes monomial (2,5) cusp with supported jets. Otherwise stationary/higher-order candidate.

#### F09 — Smooth image with stationary parameterization

r=(t³,t⁶), [-1,1]. v=(3t²,6t⁵), zero at 0. The map t↦t³ is bijective, image y=x². Regular parabola parameter u=x has derivative (1,2u). Do not label cusp or retrace. Native result may be stationary with regular-image evidence (from local symbolic graph or verified branch test). No ordinary differential curvature at t=0 from 0/0.

#### F10 — Stationary reversal and exact retraced line

r=(t²,0), [-1,1]. v=(2t,0) vanishes at 0. r(-t)=r(t) for 0<t≤1, phi(t)=-t, phi'=-1. Same arc [0,1] on x-axis traced twice in opposite directions, with stationary reversal at 0. Not an ordinary cusp. Signed area of whole closed traversal =0. Length=2. Represent the matching visits with an interval relation.

#### F11 — Curved retracing

r=(t²,t⁴), [-1,1]. y=x² and r(-t)=r(t). Opposite orientation, stationary reversal at origin. Signed area integrand 1/2(x y'−y x')=t⁵, integral over symmetric interval=0. Length positive. Check geometric overlap beyond chord collinearity. No isolated double points. Restricted exact equality or numerical retrace candidate with observed spans.

#### F12 — Cycloid cusp with transcendental coordinates

r=(t−sin t,1−cos t), [-π,π]. v=(1−cos t,sin t)=0 only at 0 on this interval. r''(0)=(0,1), r'''(0)=(1,0), det=-1. x(t) strictly increasing (its derivative nonnegative and not identically zero on any interval), so no distinct equal points. p=0, vertical limiting tangent x=0, ordinary cusp. Good test of trigonometric differentiation and derivative budgets.

#### F13 — One circle, closure seam only

r=(cos t,sin t), [0,2π]. Equality iff t−s∈2πZ. Only endpoints match, and all speeds=1. Do not report a double point. Record endpoint seam separately. Signed area π. An interval missing either endpoint is not a closed authored traversal.

#### F14 — Two traversals of a circle

Same expression on [0,4π]. r(t+2π)=r(t) for t∈[0,2π]. The parameter shift has derivative 1. Same-oriented repeated traversal. Represent the two matching spans as a retrace. Signed traversal area 2π, length 4π, union disk area π is a different quantity. The first-to-last closure is a seam but interior/endpoint visits also constitute the interval relation.

#### F15 — Near-miss / bifurcation family

rδ=(t²−1, t((t²−1)²+δ)), t∈[-2,2]. Off-diagonal equality requires u²+δ=0 where u=t²−1. For δ>0 no distinct equal points. δ=0 F03. For -1<δ<0, u=±sqrt(-δ), pairs ±sqrt(1+u), coordinates (u,0). At each pair y'=4t²u, x'=2t, so determinant for s=-t and t is -16t³u ≠0. D decreases as δ→0. Test ±1e-2, ±1e-6 and ±1e-12 using suitable tolerances. A gap clearly exceeding the numerical error/tolerance is separated. An indistinguishable tiny positive gap must be unresolved, never an exact asserted touch. Very small negative δ may be unresolved under existing angle or budget thresholds. Do not combine two true pairs into one without evidence. A symbolic polynomial check may distinguish these cases exactly when decimal parameters are interpreted according to declared semantics.

#### F16 — Three visits at one point

r(t)=(f(t), t f(t)), f=t(t²−1), [-2,2]. Equality with f≠0 implies s=t by y/x. At f=0, parameters -1,0,1 all map to origin. v(-1)=(2,-2), v(0)=(-1,0), v(1)=(2,2), each pair nonparallel. Three distinct pairs, one three-visit cluster. No stationary parameter because simultaneous v=0 would require f=f'=0, impossible for simple roots. Cluster by parameter pair first. Spatial grouping must not erase branches.

#### F17 — Mixed cusp and regular branch

r=(t²(t−1),t³(t−1)), [-.5,1.5]. If x≠0, y/x=t, so equal positions imply same parameter. x=0 at t=0,1. Both map to origin. At 0, v=0, r''=(-2,0), r'''=(6,-6), det=12. At 1, v=(1,1), regular. Report an ordinary cusp at t=0 and mixed branch meeting (0,1), never fabricate a normalized crossing angle with speed zero.

#### Additional negative and integration fixtures

- **F18** · r=(t,t³) on [-1,1]. v=(1,3t²) never zero. No distinct equal points. An inflection is not a cusp.
- **F19** · r=(t²−1,t(t²−1)²+0/(t−1)) on [-2,2]. t=1 is excluded even if simplification would erase its denominator. No contact at (-1,1). Retain `possible-domain-boundary`. Repeat with u=t−.137 and hole at 1.137.
- **F20** · r=(t,abs(t)) on [-1,1]. Corner is not an ordinary cusp. Derivative may be unavailable at 0. No stationary claim based on a central difference erasing the corner. r=(0,0) is a constant path and cannot yield infinitely many isolated singularities.
- **F21** · r=(sin t,sin(2t)), [0,2π]. Equality for distinct visits is at the origin t=0,π,2π. For sin s=sin t, the alternative is s+t=π modulo 2π. Equality in sin 2t then requires sin 2t=0, giving origin or identical extremal parameter. 0 and 2π are the same traversal seam. Retain origin cluster with three parameter visits / two effective regular branches. Closure pair itself excluded. Half integrand = -sin³t, lobe areas -4/3 and +4/3, total 0. Do not report geometric union area as 0.
- **F22** · endpoint cusp (t²,t³), [0,1] and (0,1]. First variant has one-sided stationary endpoint, no two-sided ordinary cusp assertion. Second excludes it. Quadratic contact clipped so either branch lacks one common projection side should be classified as endpoint contact with parity left unresolved.

### Regression matrix R01–R15

For standard high-budget fixtures use tolerance 1e-6 in raw graph coordinates, up to 12,000 raw evaluation units and deterministic fixed seeds. Propose |t−t_ref|≤1e-5 for standard isolated well-conditioned numerical fixtures, point distance ≤1e-6 and residual ≤1e-6. Higher-order contact is ill-conditioned, use documented class-specific parameter accuracy (initial 1e-4 for order 2, 1e-3 for higher order) plus independent gap/order evidence, or explicit unresolved. Do not lower existing crossing accuracy. For F01/F02 legacy tests retain original 7-decimal checks. Tolerances are acceptance proposals to validate on hardware. Do not broaden them silently merely to pass. Analytic checks use exact symbolic fixtures where supported. Verify scaled/translated and shifted references with tolerance adjusted to meaningful physical scale. Extreme scale with loss of representable precision must yield an unresolved classification.

| Gate | Fixture(s) | Expected |
|---|---|---|
| R01 Legacy parity | F01/F02/F03/F10/F13/F19 | Original crossing rows, warning/diagnostics and source IDs unchanged. Zoom invariance and saved reopen unchanged. |
| R02 Basic nodal pair | F01/F02 | Exactly one transverse pair in full interval. No candidate outside restricted domain. D≈1 for untransformed example. |
| R03 Touch | F03 and shifted F03 | One order-2 contact, both regular, t₁≈-1 and t₂≈1, p≈0, small residual and common normal gap even. |
| R04 Higher contact | F04/F05 | Distinguish order 3 vs 4 after PS-06. Unresolved earlier. Never transverse merely because sampled secants cross. |
| R05 Ordinary cusp | F06/F07/F12 | One event each with single t, reliable jets, nonzero determinant, limiting tangent, no division by speed zero. |
| R06 Degeneracy | F08/F09/F10/F18/F20/F22 | Distinct outcomes, no false cusp. Order 2,5 only supported after PS-06. Endpoint and non-smooth cases explicit. |
| R07 Near miss | F15 | For δ=0 contact. Positive wide gap no asserted contact. Tiny positive may be unresolved. Resolvable δ<0 has two distinct true pairs. Test many grid phases. |
| R08 Retracing | F10/F11/F13/F14 | Opposite/same orientation correctly distinguished. Repeated circle not a pile of isolated events. Seam alone excluded. |
| R09 Multiple branches | F16/F17/F21 | Three independent ordered pairs at triple point, separate cusp and mixed event, seam equivalence without erasing valid origin visits. |
| R10 Domain | F19/F20/F22 | No hole bridging, no open endpoint event, no invalid derivative claims. |
| R11 Numerical conditioning | apply large/small coordinate scales and t offsets. Anisotropic linear transform, parameter reversal | Stable class when resolvable. Residual in raw units. Signed orientation adjusted. Ambiguity diagnosed when precision/angle insufficient. |
| R12 Budget | 32, 40, 96, 512, 12000 eval limits. Dense oscillatory curve. Overlarge AST. Cancellation | Counters never exceed configured limits, deterministic bounds, incomplete on known skipped/refinement work, no unbounded memory or false completeness. |
| R13 Identity | same source, pan/zoom, log axis, change style / variable value / source expression | No dependence on viewport. Source edits/variables trigger new provenance. Deterministic event ordering and result IDs excluding elapsed runtime. |
| R14 Persistence | new + historic graph-report.v1 fixtures, save/cold reopen, CSV, PDF, algorithm mismatch | Parser accepts valid historic reports. Verifies bounded full evidence and stable identifiers. Exports label candidate vs supported and do not silently rewrite values. |
| R15 Integration | F01/F03/F10/F11/F13/F14/F21 | Signed area benchmarks within quadrature tolerance plus numeric closure allowance. No union-area claims, no fabricated chord. Differential singular values not misrepresented. |

Also test grid-aligned and off-grid contacts. Narrow loops. Small parameter separation above representable resolution. Nearly regular zero speed vs true stationarity. Tiny coordinate amplitude. Large translation causing subtractive cancellation. Piecewise/abs derivative discontinuity. Undefined values inside apparent chord. High-frequency repeated passes. Open boundary and clipped interval. Triple visits. Tangent curves with same and opposite velocities. Test no-result messages always retain finite-search disclaimer. For a finite budget, detection rate is an empirical result. Run unit/typecheck and existing Playwright harness from repository's actual scripts, then supported CI. Verify the package scripts and record commands and outcomes.

## Appendix E · Historical Atlas audit

### Historical baseline and measured change

Baseline [be455ec5](https://github.com/expert10000/Math3D/commit/be455ec54ed659117ee4eb54eb42726010eef63a) used the default Graph presets for 149 entries. The unit of comparison is the pair of entry ID and local object ID. Several presets contain multiple branches. The following comparison uses the committed #193 [graphCurveContinuity.test.ts.snap](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/renderer/src/math/__snapshots__/graphCurveContinuity.test.ts.snap) and its [graphCurveContinuity.test.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/renderer/src/math/graphCurveContinuity.test.ts).

| Source | Entries | Authored objects | Baseline direct promotions | Baseline plans | #193 direct plans after reopening | #193 sampled route |
|---|---:|---:|---:|---:|---:|---|
| Parametric | 80 | 87 | 87 | 81 | 87 | — |
| Explicit Cartesian | 19 | 24 | 24 | 0 | 24 | — |
| Polar | 35 | 43 | 0 | 0 | 43 | — |
| Implicit | 15 | 15 | 0 | 0 | 0 | 15 require selection |
| **Total** | **149** | **169** | **111** | **81** | **154** | **15** |

The 73 additional direct plans consist of six originally rejected parametric branches, 24 explicit graphs and 43 polar branches. Ten baseline plans changed endpoint inclusion. On #193 all 154 direct plans preserve their authored interval after Curve serialization and parsing. Preparation alone cannot establish pointwise differentiability, scientific accuracy or UI qualification. The implicit path requires a selected sampled walk.

### Historical defects that motivated GC-01–06

These observations were made at [be455ec5](https://github.com/expert10000/Math3D/commit/be455ec54ed659117ee4eb54eb42726010eef63a). Keep them as regression explanations. The implementation and repairs are recorded in section 2.

#### P0.1 — A wrong fallback derivative at an endpoint

For the unadorned numerical curve r(t) = (t, t²) on [0,1] with no supplied derivative, secondDerivative at t=0 returned (20000,4). The mathematical answer is (0,2). At t=1 it returned approximately (−20000,−39996). The interior control at t=0.5 returned approximately (0,2). These measurements concern the numerical fallback. Curves with supplied analytic derivatives take a different path.

The fallback clamps a centered stencil at the domain boundary. Two sample positions can coincide while the formula still assumes symmetric steps. Use an order-appropriate one-sided stencil at included endpoints and correct weights for actual distinct nodes near boundaries. Use a periodic stencil only for proven periodic inputs. Compare successive step sizes and report insufficient resolution if floating-point nodes coincide. Check the third derivative and torsion, which can inherit the error. A visually reasonable curvature can hide a wrong derivative vector.

#### P0.2 — Open endpoints become included

The Graph promotion preserves includeMin and includeMax in definition.settings. The shared differential-axis builder assigns true to both fields. I reproduced this with (cos t,sin t) on (0,1] and with ten Atlas branches across Bullet Nose, Conchoid of Nicomedes, Crosscurve and Folium of Descartes. The same axis helper also serves parametric surfaces. Test both surface axes when changing it. Preserve both flags at plan construction, evaluation, sampling, interval measurements and reopen. A requested one-sided limit has separate semantics from an actual point value.

#### P0.3 — Undefined differential values can appear as zero

The low-level curvature2D helper returned 0 for (t²,t³) at t=0 with exact derivative callbacks. The richer differential field marked zero speed and returned null curvature. For a straight 3D line the low-level torsion helper returned 0 and the richer field returned null. A regular line has zero curvature. Its Frenet normal and torsion are undefined. At a cusp, an ordinary regular curvature is unavailable even if a limiting tangent exists. Preserve the existing richer distinction at every scientific consumer. Record the legacy helper's call sites before altering its public return type.

#### P0.4 — The command preview can hide oscillations

For Plot[Cos[320 Pi x],{x,0,1}] the default native command sampler returned one continuous segment with minimum sampled y=1, zero missing samples and zero suspected breaks. A direct probe at x=1/320 returned −1. With 160 uniform intervals the curve completes one period in every interval. The midpoint check can observe a discrepancy without adding a displayed vertex. The result can resemble a horizontal line. This observation was specific to prepareNativeCurve.sample().

Use adaptive refinement driven by deviation from the chord and changes in local directions. Add independent off-grid probes, keep refined vertices, cap work and label under-resolved spans. Include a second family of functions where midpoints also alias. No finite sampling scheme can guarantee detection of all oscillations of arbitrary functions. Treat unresolved structure separately from suspected discontinuities and from actual invalid samples.

### Implicit trace coverage at #193

Read the [implicitComponent.test.ts.snap](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/renderer/src/graph2d/__snapshots__/implicitComponent.test.ts.snap) with [implicitComponent.test.ts](https://github.com/expert10000/Math3D/blob/1907d2ca4a658210d8aee7163b006efa0a669cd8/renderer/src/graph2d/implicitComponent.test.ts). Walk counts are bounded numerical observations within the tested window. A walk can be clipped or stop at a critical cell. Counts do not establish completeness, component topology or global error. A small residual at samples does not bound the curve between them.

| Entry | Object | Walks | Correction stops | Unresolved cells | Recorded reason |
|---|---|---:|---:|---:|---|
| atriphthaloid-sextic | atlas_1 | 4 | 0 | 1069 | — |
| bernoullian-quartic | atlas_1 | 1 | 0 | 1981 | — |
| cartesian-oval | atlas_1 | 1 | 0 | 2 | — |
| cassini-oval | atlas_1 | 1 | 0 | 0 | — |
| cayley-oval | atlas_1 | 3 | 4 | 180 | — |
| chasles-homogeneous-cubic | atlas_1 | 1 | 0 | 66 | — |
| circular-coil-flux-line | atlas_1 | 1 | 0 | 12 | — |
| conchal | atlas_1 | 4 | 4 | 82 | — |
| divergent-parabola | atlas_1 | 1 | 0 | 0 | — |
| durer-shell | atlas_1 | 7 | 4 | 23 | — |
| elliptic-cubic | atlas_1 | 2 | 0 | 42 | — |
| fermat-quartic | atlas_1 | 1 | 0 | 8 | — |
| klein-quartic-real-affine | atlas_1 | 2 | 0 | 7 | — |
| lemoine-concurrency-septic | atlas_1 | 1 | 0 | 1792 | — |
| right-focal-elliptic-example | atlas_1 | 1 | 0 | 0 | — |

### All 169 authored objects

**Guard** records a source-type refusal on the historical direct route. A dash means that the probe stopped before plan preparation. The #193 interval column reproduces the authored one-dimensional domain in the snapshot. For a direct plan it also equals the restored plan interval. For implicit objects it is only the recorded Graph domain, insufficient to describe the full tracing window. Square brackets include endpoints and parentheses exclude them.

#### Parametric · 87 objects

| Atlas entry | Object | Original promotion | Original plan | Follow-up | #193 domain | #193 result |
|---|---|---|---|---|---|---|
| abdank-quadratrix | atlas_1 | Yes | Ready | GC-01 regression | `[-1.5707963267948966,1.5707963267948966]` | Ready |
| alain-juhel-quartic | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| alysoid-parabolic-mannheim | atlas_1 | Yes | Unknown identifier 'ln' | GC-07 | `[-1.35,1.35]` | Ready |
| antiparallelogram-crossed-midpoint | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| astroid | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| atzema-inverse-caustic | atlas_1 | Yes | Ready | GC-01 regression | `[1,7.283185307179586]` | Ready |
| barycentric-circle | atlas_1 | Yes | Unknown identifier 'sinc' | GC-07 | `[0,6.283185307179586]` | Ready |
| beetle-astroid-pedal | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| lemniscate-bernoulli | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| besace-viviani | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| bicorn | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| bullet-nose | atlas_1 | Yes | Ready · changed endpoint | GC-02 | `(-1.5707963267948966,1.5707963267948966)` | Ready |
| bullet-nose | atlas_2 | Yes | Ready · changed endpoint | GC-02 | `(1.5707963267948966,4.71238898038469)` | Ready |
| circle | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| circular-mirror-anamorphosis | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| cissoid-diocles | atlas_1 | Yes | Ready | GC-01 regression | `[-5,5]` | Ready |
| sluze-conchoid | atlas_1 | Yes | Ready | GC-01 regression | `[-5,5]` | Ready |
| conchoid-nicomedes | atlas_1 | Yes | Ready · changed endpoint | GC-02 | `(-1.5707963267948966,1.5707963267948966)` | Ready |
| conchoid-nicomedes | atlas_2 | Yes | Ready · changed endpoint | GC-02 | `(1.5707963267948966,4.71238898038469)` | Ready |
| constant-width-harmonic | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| cornoid | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| crosscurve | atlas_1 | Yes | Ready · changed endpoint | GC-02 | `(0,1.5707963267948966)` | Ready |
| crosscurve | atlas_2 | Yes | Ready · changed endpoint | GC-02 | `(1.5707963267948966,3.141592653589793)` | Ready |
| crosscurve | atlas_3 | Yes | Ready · changed endpoint | GC-02 | `(3.141592653589793,4.71238898038469)` | Ready |
| crosscurve | atlas_4 | Yes | Ready · changed endpoint | GC-02 | `(4.71238898038469,6.283185307179586)` | Ready |
| bezier-cubic | atlas_1 | Yes | Ready | GC-01 regression | `[0,1]` | Ready |
| cyclic-concentric-envelope | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| cycloid | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| deltoid | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| dinostratus-quadratrix | atlas_1 | Yes | Ready | GC-01 regression | `[0.001,1.5707963267948966]` | Ready |
| double-heart-tangent-circles | atlas_1 | Yes | Ready | GC-01 regression | `[0.02,3.121592653589793]` | Ready |
| duplicatrix-cubic | atlas_1 | Yes | Ready | GC-01 regression | `[-3,3]` | Ready |
| elastic-catenary-hooke | atlas_1 | Yes | Unknown identifier 'asinh' | GC-07 | `[-3,3]` | Ready |
| ellipse | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| epicycloid | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| epitrochoid | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| cornu-spiral | atlas_1 | Yes | Ready | GC-01 regression | `[-3,3]` | Ready |
| elastica-jacobi-half | atlas_1 | Yes | Ready | GC-01 regression | `[-6,6]` | Ready |
| evolute-ellipse | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| fish-viviani-projection | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| folium-descartes | atlas_1 | Yes | Ready · changed endpoint | GC-02 | `[-8,-1)` | Ready |
| folium-descartes | atlas_2 | Yes | Ready · changed endpoint | GC-02 | `(-1,8]` | Ready |
| gaichenkov-translating-line | atlas_1 | Yes | Unknown identifier 'acosh' | GC-07 | `[1,4]` | Ready |
| lemniscate-gerono | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| glissette-ellipse-rod | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| hanging-chain-bessel-mode | atlas_1 | Yes | Ready | GC-01 regression | `[0,2.404825557695773]` | Ready |
| holditch-ellipse | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| hyperbola | atlas_1 | Yes | Ready | GC-01 regression | `[-3,3]` | Ready |
| hypocycloid | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| hypotrochoid | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| inverse-ellipse | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| circle-involute | atlas_1 | Yes | Ready | GC-01 regression | `[0,12.566370614359172]` | Ready |
| joukowski-circle | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| kiss-quintic | atlas_1 | Yes | Ready | GC-01 regression | `[-1.6,1.6]` | Ready |
| lhospital-reaction-quintic | atlas_1 | Yes | Ready | GC-01 regression | `[-2,2]` | Ready |
| lissajous | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| maclaurin-trisectrix | atlas_1 | Yes | Ready | GC-01 regression | `[-5,5]` | Ready |
| maltese-cross-sextic | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| mixed-cissoid-cubic | atlas_1 | Yes | Ready | GC-01 regression | `[-4,-0.25]` | Ready |
| mixed-cissoid-cubic | atlas_2 | Yes | Ready | GC-01 regression | `[0.25,4]` | Ready |
| negative-pedal-ellipse | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| nephroid | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| nodal-cubic | atlas_1 | Yes | Ready | GC-01 regression | `[-3,3]` | Ready |
| orthotomic-ellipse | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| parabola | atlas_1 | Yes | Ready | GC-01 regression | `[-5,5]` | Ready |
| pedal-ellipse | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| piriform-quartic | atlas_1 | Yes | Ready | GC-01 regression | `[0,3.141592653589793]` | Ready |
| radial-ellipse | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| rational-bezier-quadratic | atlas_1 | Yes | Ready | GC-01 regression | `[0,1]` | Ready |
| parabolic-folium | atlas_1 | Yes | Ready | GC-01 regression | `[-2.5,2.5]` | Ready |
| right-serpentine-one | atlas_1 | Yes | Ready | GC-01 regression | `[-5,5]` | Ready |
| right-strophoid | atlas_1 | Yes | Ready | GC-01 regression | `[-5,5]` | Ready |
| semicubical-parabola | atlas_1 | Yes | Ready | GC-01 regression | `[-2,2]` | Ready |
| sici-series | atlas_1 | Yes | Unknown identifier 'ln' | GC-07 | `[0.2,2]` | Ready |
| sici-native | atlas_1 | Yes | Ready | GC-01 regression | `[0.02,64]` | Ready |
| skipping-rope-jacobi | atlas_1 | Yes | Ready | GC-01 regression | `[0,3.7081493546027438]` | Ready |
| slider-crank-midpoint | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| superellipse | atlas_1 | Yes | Unknown identifier 'sign' | GC-07 | `[0,6.283185307179586]` | Ready |
| swimming-dog-equal-speed | atlas_1 | Yes | Ready | GC-01 regression | `[0.05,3]` | Ready |
| teardrop-sextic | atlas_1 | Yes | Ready | GC-01 regression | `[0,3.141592653589793]` | Ready |
| toroid-ellipse-outward | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| torpedo-three-motions | atlas_1 | Yes | Ready | GC-01 regression | `[0,6.283185307179586]` | Ready |
| tractrix | atlas_1 | Yes | Ready | GC-01 regression | `[-5,5]` | Ready |
| tractrix-spiral | atlas_1 | Yes | Ready | GC-01 regression | `[-1.43,1.43]` | Ready |
| trochoid | atlas_1 | Yes | Ready | GC-01 regression | `[-6.283185307179586,12.566370614359172]` | Ready |
| tschirnhausen-cubic | atlas_1 | Yes | Ready | GC-01 regression | `[-3,3]` | Ready |
| uniform-cubic-spline-segment | atlas_1 | Yes | Ready | GC-01 regression | `[0,1]` | Ready |

#### Explicit Cartesian · 24 objects

| Atlas entry | Object | Original promotion | Original plan | Follow-up | #193 domain | #193 result |
|---|---|---|---|---|---|---|
| anguinea | atlas_1 | Yes | Direct parametric guard | GC-07 | `[-8,8]` | Ready |
| takagi-finite | atlas_1 | Yes | Direct parametric guard | GC-07 | `[0,1]` | Ready |
| catenary | atlas_1 | Yes | Direct parametric guard | GC-07 | `[-3,3]` | Ready |
| catenary-equal-strength | atlas_1 | Yes | Direct parametric guard | GC-07 | `(-1.5707963267948966,1.5707963267948966)` | Ready |
| clinoid | atlas_1 | Yes | Direct parametric guard | GC-07 | `[-3,3]` | Ready |
| cubic-parabola | atlas_1 | Yes | Direct parametric guard | GC-07 | `[-5,5]` | Ready |
| cubical-hyperbola | atlas_1 | Yes | Direct parametric guard | GC-07 | `[-5,0)` | Ready |
| cubical-hyperbola | atlas_2 | Yes | Direct parametric guard | GC-07 | `(0,5]` | Ready |
| gaussian | atlas_1 | Yes | Direct parametric guard | GC-07 | `[-5,5]` | Ready |
| lame-cubic | atlas_1 | Yes | Direct parametric guard | GC-07 | `[-3,3]` | Ready |
| logarithmic-curve | atlas_1 | Yes | Direct parametric guard | GC-07 | `[0.02,6]` | Ready |
| median-wave-graphs | atlas_1 | Yes | Direct parametric guard | GC-07 | `[-6.283185307179586,6.283185307179586]` | Ready |
| newton-trident | atlas_1 | Yes | Direct parametric guard | GC-07 | `[-4,0)` | Ready |
| newton-trident | atlas_2 | Yes | Direct parametric guard | GC-07 | `(0,4]` | Ready |
| radioid-pseudoelliptic | atlas_1 | Yes | Direct parametric guard | GC-07 | `(-1.5707963267948966,1.5707963267948966)` | Ready |
| rectangular-hyperbola | atlas_1 | Yes | Direct parametric guard | GC-07 | `[-5,0)` | Ready |
| rectangular-hyperbola | atlas_2 | Yes | Direct parametric guard | GC-07 | `(0,5]` | Ready |
| sinusoid | atlas_1 | Yes | Direct parametric guard | GC-07 | `[-6.283185307179586,6.283185307179586]` | Ready |
| line | atlas_1 | Yes | Direct parametric guard | GC-07 | `[-5,5]` | Ready |
| equal-speed-pursuit | atlas_1 | Yes | Direct parametric guard | GC-07 | `[0.01,1]` | Ready |
| tangentoid | atlas_1 | Yes | Direct parametric guard | GC-07 | `(-4.71238898038469,-1.5707963267948966)` | Ready |
| tangentoid | atlas_2 | Yes | Direct parametric guard | GC-07 | `(-1.5707963267948966,1.5707963267948966)` | Ready |
| tangentoid | atlas_3 | Yes | Direct parametric guard | GC-07 | `(1.5707963267948966,4.71238898038469)` | Ready |
| witch-of-agnesi | atlas_1 | Yes | Direct parametric guard | GC-07 | `[-5,5]` | Ready |

#### Polar · 43 objects

| Atlas entry | Object | Original promotion | Original plan | Follow-up | #193 domain | #193 result |
|---|---|---|---|---|---|---|
| archimedean-spiral | atlas_1 | Guard | — | GC-08 | `[0,25.132741228718345]` | Ready |
| bifolium | atlas_1 | Guard | — | GC-08 | `[0,3.141592653589793]` | Ready |
| booth-oval | atlas_1 | Guard | — | GC-08 | `[0,6.283185307179586]` | Ready |
| brocard-conic-two | atlas_1 | Guard | — | GC-08 | `[0,6.283185307179586]` | Ready |
| capricornoid | atlas_1 | Guard | — | GC-08 | `[0,6.283185307179586]` | Ready |
| cardioid | atlas_1 | Guard | — | GC-08 | `[0,6.283185307179586]` | Ready |
| catalan-roulette | atlas_1 | Guard | — | GC-08 | `[-6,-1)` | Ready |
| catalan-roulette | atlas_2 | Guard | — | GC-08 | `(-1,1)` | Ready |
| catalan-roulette | atlas_3 | Guard | — | GC-08 | `(1,6]` | Ready |
| cayley-sextic | atlas_1 | Guard | — | GC-08 | `[-4.71238898038469,4.71238898038469]` | Ready |
| ceva-trisectrix | atlas_1 | Guard | — | GC-08 | `[0,6.283185307179586]` | Ready |
| cochleoid | atlas_1 | Guard | — | GC-08 | `[-25.132741228718345,25.132741228718345]` | Ready |
| cyclic-harmonic | atlas_1 | Guard | — | GC-08 | `[0,6.283185307179586]` | Ready |
| durer-folium | atlas_1 | Guard | — | GC-08 | `[0,12.566370614359172]` | Ready |
| epispiral-two | atlas_1 | Guard | — | GC-08 | `(-0.7853981633974483,0.7853981633974483)` | Ready |
| equilateral-trefoil | atlas_1 | Guard | — | GC-08 | `(-0.5235987755982988,0.5235987755982988)` | Ready |
| equilateral-trefoil | atlas_2 | Guard | — | GC-08 | `(1.5707963267948966,2.6179938779914944)` | Ready |
| equilateral-trefoil | atlas_3 | Guard | — | GC-08 | `(3.665191429188092,4.71238898038469)` | Ready |
| fermat-spiral | atlas_1 | Guard | — | GC-08 | `[0,25.132741228718345]` | Ready |
| focus-conic | atlas_1 | Guard | — | GC-08 | `[-3.141592653589793,3.141592653589793]` | Ready |
| freeth-nephroid | atlas_1 | Guard | — | GC-08 | `[0,12.566370614359172]` | Ready |
| galilean-spiral | atlas_1 | Guard | — | GC-08 | `[0,25.132741228718345]` | Ready |
| golden-spiral | atlas_1 | Guard | — | GC-08 | `[-12.566370614359172,12.566370614359172]` | Ready |
| humbert-cubic | atlas_1 | Guard | — | GC-08 | `(-0.5235987755982988,0.5235987755982988)` | Ready |
| humbert-cubic | atlas_2 | Guard | — | GC-08 | `(1.5707963267948966,2.6179938779914944)` | Ready |
| humbert-cubic | atlas_3 | Guard | — | GC-08 | `(3.665191429188092,4.71238898038469)` | Ready |
| hyperbolic-spiral | atlas_1 | Guard | — | GC-08 | `[0.15,25.132741228718345]` | Ready |
| jerabek-k2 | atlas_1 | Guard | — | GC-08 | `[0,6.283185307179586]` | Ready |
| kampyle | atlas_1 | Guard | — | GC-08 | `(-1.5707963267948966,1.5707963267948966)` | Ready |
| kampyle | atlas_2 | Guard | — | GC-08 | `(1.5707963267948966,4.71238898038469)` | Ready |
| kappa | atlas_1 | Guard | — | GC-08 | `(-1.5707963267948966,1.5707963267948966)` | Ready |
| kappa | atlas_2 | Guard | — | GC-08 | `(1.5707963267948966,4.71238898038469)` | Ready |
| folium-family | atlas_1 | Guard | — | GC-08 | `[0,3.141592653589793]` | Ready |
| limacon | atlas_1 | Guard | — | GC-08 | `[0,6.283185307179586]` | Ready |
| lituus | atlas_1 | Guard | — | GC-08 | `[0.1,25.132741228718345]` | Ready |
| logarithmic-spiral | atlas_1 | Guard | — | GC-08 | `[-12.566370614359172,12.566370614359172]` | Ready |
| ophiuroid | atlas_1 | Guard | — | GC-08 | `(-1.5707963267948966,1.5707963267948966)` | Ready |
| poinsot-sech | atlas_1 | Guard | — | GC-08 | `[-18.84955592153876,18.84955592153876]` | Ready |
| rose | atlas_1 | Guard | — | GC-08 | `[0,6.283185307179586]` | Ready |
| simple-folium | atlas_1 | Guard | — | GC-08 | `[-1.5707963267948966,1.5707963267948966]` | Ready |
| sinusoidal-spiral-three | atlas_1 | Guard | — | GC-08 | `[-0.5235987755982988,0.5235987755982988]` | Ready |
| watt-linkage-branch | atlas_1 | Guard | — | GC-08 | `[0,6.283185307179586]` | Ready |
| zahradnik-circle-line | atlas_1 | Guard | — | GC-08 | `(-1.5707963267948966,1.5707963267948966)` | Ready |

#### Implicit · 15 objects

| Atlas entry | Object | Original promotion | Original plan | Follow-up | #193 domain | #193 result |
|---|---|---|---|---|---|---|
| atriphthaloid-sextic | atlas_1 | Guard | — | GC-09 | `[-5,5]` | Choose walk |
| bernoullian-quartic | atlas_1 | Guard | — | GC-09 | `[-5,5]` | Choose walk |
| cartesian-oval | atlas_1 | Guard | — | GC-09 | `[-5,5]` | Choose walk |
| cassini-oval | atlas_1 | Guard | — | GC-09 | `[-4,4]` | Choose walk |
| cayley-oval | atlas_1 | Guard | — | GC-09 | `[-5,5]` | Choose walk |
| chasles-homogeneous-cubic | atlas_1 | Guard | — | GC-09 | `[-5,5]` | Choose walk |
| circular-coil-flux-line | atlas_1 | Guard | — | GC-09 | `[0.2,0.65]` | Choose walk |
| conchal | atlas_1 | Guard | — | GC-09 | `[-5,5]` | Choose walk |
| divergent-parabola | atlas_1 | Guard | — | GC-09 | `[-5,5]` | Choose walk |
| durer-shell | atlas_1 | Guard | — | GC-09 | `[-5,5]` | Choose walk |
| fermat-quartic | atlas_1 | Guard | — | GC-09 | `[-5,5]` | Choose walk |
| klein-quartic-real-affine | atlas_1 | Guard | — | GC-09 | `[-5,5]` | Choose walk |
| lemoine-concurrency-septic | atlas_1 | Guard | — | GC-09 | `[-2,3]` | Choose walk |
| elliptic-cubic | atlas_1 | Guard | — | GC-09 | `[-5,5]` | Choose walk |
| right-focal-elliptic-example | atlas_1 | Guard | — | GC-09 | `[-2,2]` | Choose walk |
