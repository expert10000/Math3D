# Native Journey contracts

See [authoring, command history, Project recovery and paired reports](lifecycle.md) for JN-10–13.

**Proposed API.** Source locations refer to the [pinned roadmap](../ASTRA_NATIVE_JOURNEYS_ROADMAP.md). App means `renderer/src/App.tsx`. A run coordinates existing documents. Native adapters retain control over their rendering, computation and undo. One App host owns visible activation. No module imports the coordinator into a numerical kernel.

## JN-03 / JN-04 · State and commands

```ts
type Mode = "guided" | "native" | "split"
type Ref = { id: string, revision: number, generation: number, fingerprint: string }
type Source = Ref & { project: string, module: Module, entity?: string, resources: Ref[] }
type Pose = { position: Vec3, target: Vec3, up: Vec3, fov: number, zoom: number,
              projection: "perspective" | "orthographic", frame: string, lengthUnit: string }
type PlotView = { xMin:number, xMax:number, yMin:number, yMax:number,
                  aspect:string, axes:AxisPair, scale:["linear"|"log","linear"|"log"] }
type Frame = { step:Id, mode:Mode, source:Source, view:Pose|PlotView|null,
               tab:Id, inspector:Id, focus:Id, pick:Pick|null }
type Run = { id:Id, project:Id, definition:{id:Id,version:number,digest:string},
             branch:Id, head:Id, step:Id, frame:Frame, stack:Frame[],
             inputs:Record<Id,Value>, outputs:Record<Id,VerifiedArtifact>,
             sources:Source[], evidence:Id[], views:Record<ViewKey,Pose|PlotView>,
             completed:Id[], pending:Draft|null, epoch:number }
type Request = { run:Id, epoch:number, branch:Id, step:Id, mode:Mode,
                 task:TaskId, source:Source, dependencies:Source[],
                 selection:Pick|null, view:Pose|PlotView|null }
interface Port {
  resolve(request:Request, signal:AbortSignal):Promise<Plan>
  capture():Lease                       // opaque in-memory handles and view snapshot
  mount(plan:Plan, token:number):void
  ready(token:number, signal:AbortSignal):Promise<Acknowledgement>
  read():Frame
  release(lease:Lease):void
}
```

IDs are persistent within their namespace. Use stable document IDs, entity and run IDs, never display text, current tab index or object labels. A Ref binds immutable bytes or canonical authored state, including units, placement, sampling and dependencies that affect the result. Use adapter sourceGeneration where available. For legacy Geometry pair its object revision and fingerprint with a persisted generation counter, advanced on replacement. Distinguish this from the volatile request epoch. Separate selection and viewport changes from scientific mutations. If a native schema revises on navigation, require proof of unchanged content and explicitly rebind the displayed generation.

| Intent | Preconditions | Effect after successful activation |
|---|---|---|
| Start / Resume | Resolve pinned definition, branch and required members. | Establish launch lease and visible frame. Resume never applies a draft. |
| Mode / Open | Step valid for capability. | Keep step ID, inputs, output refs, evidence and pick. Set presentation on acknowledgement. Legacy Full maps to Native. Split retains controls on the same native owner. |
| Next / Go to | All required typed inputs current, manual decision recorded, no unresolved dirty guard. | Advance to chosen eligible ID. Only a successful task records completion. First unsatisfied dependency is the disabled reason. |
| Back | Prior visited step on branch still resolves. | Move visit cursor without undo. A new visit truncates forward navigation only. Changed inputs invalidate descendants. |
| Inspect / Return | Target available, maximum eight detours. | Push captured frame and show target, keeping logical run.step. Return validates then pops, restores view and translates active pick. On failure keep stack and offer snapshot or cancel. |
| Suspend / Close | Save, discard or keep dirty native copy. | Invalidate job tokens, remember last frame, restore launch context. Suspend keeps the resume chip. Finish seals a receipt after all required outputs qualify. |

### Atomic activation

```text
focus/strip ── request(run,branch,step,epoch) ──► coordinator
 previous frame still active                      │ preflight / resolve dependencies
                                                   ▼
       old owner ─── capture ───► lease ───► module mount ──► ready(token,refs,tab)
          ▲                         │                 │
          └── release in reverse ◄──┴── fail/cancel ──┤
                                                      └── revalidate → publish frame
```

1. Serialize requests per window. Guard dirty state first. Increment epoch, abort prior token and drain any partial installation. Cancel workers and drop completions even if abort is ignored. Freeze edits during installation. Use a cancellable preparing state for expensive work. A proposed 10 s mount watchdog starts **after** worker preparation and offers retry. Detect context loss and unmount.
2. Resolve by project and ID, including inactive documents via App `navigateRestoredDocument` (85478) only after preflight. Verify dependency vector, resource bytes, provider capability, exact active dataset, supported tool and pick range. Stage detached data away from the displayed document. Reject proxy geometry and missing bindings. Recheck before first write.
3. Capture live handles by reference to adapters, active document and histories. Copy mutable view values for module/submode, dataset, main/additional targets, auto-browse flags, tabs, dock sizes, focus, filters, selection sets, tool state, overlays, visibility, probes, camera and Graph bounds. Record each compensator **before** its write. Reuse `workspaceScope` where already owned. Wrap releases so one failed restore cannot skip later compensators. On incomplete rollback stop navigation, retain draft and display recovery with the failed owner.
4. Borrow in order → suppress default activation, install verified document or copy, set module and dataset, reveal tools, bind active entity and inspector, mount native viewer, restore view on first valid size, set selection and overlays. Fence listeners by run and token. Until ready, suppress picks, background auto-fit, delayed default presets and writes to persistent history. No arbitrary timeout as a readiness signal.
5. Require acknowledgement of current token, adapter identity, revision, active object, tool, rendered bounds and pick. Verify source vector again. Update frame, strip and focus together. Keep one root return lease plus per-owner temporary leases. On changing owner, restore outgoing borrowed slots after target preparation and retain enough to reinstall the last good frame if mounting fails. Do not nest two Mesh slots. Native ↔ Split is layout-only on the same binding.
6. On cancel, supersession, mismatch or failure, release staged resources and replay compensators in reverse exactly once. A superseded callback cannot restore over its successor. On Guided return, retain data and read latest camera **before** releasing the slot. Geometry returns to focus on the same scene. Other modules resume the existing overlay. On exit restore prior handles, visibility, docks and focus. Preserve intentionally applied commands, re-resolve any changed root selection or clear it with notice. Never overwrite another owner's newer document.

**View policy.** Key by branch, step, module, source fingerprint and coordinate frame. Prefer explicit restore, then same-key view, then compatible transferred world camera (`meshHandoff.ts:77 compatibleCamera`), then Fit once after bounds. Never fit on pick, tab change or resize. Validate finite vectors, nonzero eye distance, nonparallel up, 0 < FOV < 180, positive zoom and supported projection. Retain projection/zoom in adapter view metadata where CameraSyncState lacks them. Drop invalid legacy view with warning. For Graph require ordered finite bounds, positive log domains and matching axes. Restore view without authoring or viewport undo. Only user changes call `commitGraph2DViewport` (24590). Use a fresh override token per mount and ignore callbacks from earlier tokens.

## Native adapter recipes

### JN-05 · Geometry

- Resolve actual procedural object or dataset by ID via `resolveGeometrySceneMeshById` (83302). Set `mode=geometry`, procedural scene, selected object, visible outliner entry and open docks via `setStudyLayout`. Native viewer is `GeometryViewer` (115277). Snapshot isolate/hide state. Respect locks. Require Apply to materialize an uncommitted construction as a body before a downstream handoff.
- For construction use `openBodyPlan("study", id)`, `useViewer.choose/change/back` and its preview overrides. Restore typed dimensions, sketch plane, side, ordered port face IDs, world transform and tool stage after preset initialization. Reject incompatible active placement or uncommitted sketch with Stay. Keep construction nodes distinct from triangles.
- For editable objects select `geometryRightPanelTab="transform"` and `GeometryInspectorTransform` (116084–90), local/world space, numeric fields and gizmo. Preview on staged object. Apply through a single owner command, with transform updates grouped at drag end. For Measure use `focusBodyTools` and `setGeometryViewportOperation("measure")` (88536), endpoints in scene units and native analysis. Leave unsupported transforms disabled on datasets. Revalidate before `commitViewerEdit`.
- World-space `handoff` (studies/meshHandoff.ts:30) already includes the pose. Never bake a second transform. Record object, construction inputs, parent faces and obstacle revisions for route repairs.

### JN-06 · Mesh

- Validate finite triangles, attributes, topology, exact positions/indices and source revision. Use `studyInput` and `studySelection` for original versus refined output. Preserve UV seams, parent map and working fingerprint separately. Geometry interactive limit is 50,000 input triangles. Enforce draft limits independently. Full-resolution bytes required even for an identically named display proxy.
- Follow App 83461–83638. Set skip-auto-browse, dataset and viewer kind `mesh` under `mode=surfaces`. Borrow the existing study slot. `cloneSurfaceMeshData` → `MeshDocumentAdapter.fromMesh` → active mesh document. Use main `SurfaceViewer` (98457), work panel and `workspace:active`. Operations for editing, Analyze with differential geometry, quality summary, mean-curvature field and inspector for findings. Preserve independent mesh and analysis cameras (98564–68).
- Select zero-based face with `setSurfaceMeshTopologyFaceIndex`. An edge is an ordered pair of distinct in-range vertex indices verified against an actual triangle, with sorted key for undirected lookup and incident face IDs for ambiguity. Set EdgeA/B (44503–04), pick mode and native selection highlight. Handle `onInspectPick` (98605–10) only for the bound mesh key. Keep face zero valid. Match topology and coordinates before adopting native fields. Tag quality, normals and curvature with settings as well as fingerprint. Exclude singular/boundary values per method. Withhold unqualified volume.
- A native edit changing bytes severs correspondence until revalidated. Persist a bounded draft or offer Discard and Keep as independent Geometry copy. Compare keeps parent and child outlines distinct. Never transfer old face numbers to rebuilt topology.

### JN-07 · Graph

- Use the actual `GraphsWorkspace` (100745). Resolve target Graph2DDocument and point-table store. Select an existing verified series when possible. Otherwise stage `linkedProfileScene` on an isolated Graph adapter and temporary tables. Publish only on explicit command via `publishStudyProfile` and `commitScene` (83426–37), creating one undo entry. Preserve all other plots, annotations, view and selection. A second Open must not append.
- Pin axes by quantity, unit, domain, scale and axis direction. A single plot accepts at most two compatible series. Use s (u) versus peak |H| and κ (u⁻¹), a separate clearance plot (u) or K (u⁻²). Keep before/after x grids independent. Store nulls and breaks. Never bridge an unresolved interval. Historical comparison has no live source return.
- `selectedProfile` → `profileCursor` verifies object binding, revision key and rows. Require selected graph ID, series ID, original rowId, exact x and y, valid location and table resource digest. Call `commitGraph2DSelection` for valid rows. Display may round, data never rounds. Use `ProfileReturn` (92402–26) for the current source. No nearest-x navigation, including a duplicated x.

### JN-08 · Curves and Surfaces

- Resolve Curve with `studies/curveProfileSource.ts:8 resolveCurveStudySource`. Verify native canonical identity and domain including orientation, closed seam, representation and sampling. Bind active scene entry, saved section or matching preset, `mode=curves`, Analysis and Probe (App 92366–99), `CurveViewer` (101697). Definition and sweep controls own radius, sides, intervals and caps. Capture immutable settings for the sweep worker. On edit cancel the job and invalidate descendants.
- Record exact t, normalized fraction, physical s and traversal segment separately. Convert t to fraction with the original domain, never assume normalized arc length. Use `setLinkedCurveProbe`. Preserve explicit off-grid probes with `curveStudyProbe` without creating a table row. Display T,N,B, κ, τ and regularity. Undefined Frenet frame, torsion or singular samples stay null. Recorded polylines use `recordedStations` with chord lengths and discrete turns.
- Proposed bend centerline adapter evaluates saved straight and arc segments with the stored placement and physical station, records side at a junction and withholds discontinuous derivatives. Validate original route, wall, interval and port dependencies. Do not relabel a sampled section as a smooth centerline.
- For Surfaces use canonical surface identity, sourceViewerKind and saved session. Set `mode=surfaces` with surface dataset, Analysis and local probe. For a parametric patch pin chart ID, periodic branch, sample index, (u,v), orientation and units. For implicit data use verified sample and position, disable unavailable parameter controls. `canonicalSurfaceProbe` (52923) and `handleReplaySurfaceProbe` (53102) own differential evidence.
- `openDerivedSurfaceMesh` (53808–53909) verifies live state and payload. Borrow Mesh before its dataset write. Retain source camera and `mapSourceSelectionToDerivedMesh` correspondence. Return with `handleReturnToSurfaceSource` (53941). Preserve chart seams per corner. A vertex can have multiple chart coordinates. Request a choice. A face interior needs recorded barycentric/chart mapping or stays unlinked. Add an explicit Surface profile origin before enabling live Surface Graph return. The current LinkedProfile union accepts only Curves and Mesh analysis.

## JN-09 · Exact selection protocol

Build an immutable index per verified binding and discard it on any generation change. The binding key includes run, branch, project, graph document and series, table hashes, mesh and parent map, curve definition, station runs, route/repair and optional chart refs. Build linear-time maps row→entries, face→entries and (branch,t)→entries. Keep stable entry IDs, sorted for display. Costs are O(entries) storage and O(1 + candidates) expected lookup. Never rescan buffers per pointer move.

```text
committed pick {binding, epoch, seq, origin, pick, choice?}
      ↓ validate all refs, event ordering and exact native key
  zero candidates → unlinked        many → require explicit entry ID
      ↓ one verified entry
set canonical pick once → project to mounted owner → echo tagged with seq
                         → save pending keys for inactive modules
```

Use a single monotonic sequence per run, assigned centrally. Drop echo, older epoch, duplicate or out-of-order seq without writing. Check live generations again before applying delayed updates. Hover and camera stay local. Clear dependent highlights on unlink and keep the origin pick. Stale links disable all live return and prompt review. Choice is a new event against the same binding. Never auto-navigate on a projection.

**Tube example.** `tubeWallProfile` reduces valid children by wall and interval to the highest recorded value. Forward selects that exact child. For reverse lookup of a non-peak child follow `parents[child]` → `routeWallStation` → same wall/index → `selectLinkedTubeStation`. Retain the picked face alongside the representative peak and label both. Inner wall order comes from the route. Caps have no wall station. A remap after repair requires confirmation and a fresh binding.

**Sweep example.** Verify original indexed bytes and ordered station runs before `createCurveMeshFaceStationLookup`. Expand only actual corner parameters. Two distinct seam parameters must remain distinct even when positions coincide. Reverse selection can have multiple incident faces. Prefer an explicit previously chosen entry only when still exact. Never substitute the mean parameter. A gap, absent resource or historical row cannot move a live probe.

The [workspace model](../../prototypes/native-journeys/workspace.mjs) exercises a single opaque host with a token acknowledgement and simplified view shapes. The [link model](../../prototypes/native-journeys/links.mjs) consumes verified triples. Building correspondence, per-module readiness, default camera overrides, real workers and native commands are integration obligations.
