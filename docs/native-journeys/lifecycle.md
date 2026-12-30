# Authoring, commands and evidence · JN-10–13

Companion to the [workspace contracts](contracts.md). These are proposed wire formats. Existing readers remain the authority for their own schemas.

## JN-11 · Authoring model

Keep three namespaces separate. A catalog task names a trusted operation. A definition pins versions, port connections, guards and presentation. A run supplies document identities, exact inputs, decisions and outputs. Never encode a callback, evaluator string, module import path or credentials in a task. Compile against a platform capability registry. Use v1 Journey routes as links where supported, v2 tree paths for discovery, and `JourneyDefinitionDesigner.tsx` for editing. Add an explicit adapter for legacy steps with no executable mapping so they remain readable.

```json
{
  "format": "math3d.native-journey-definition/v1",
  "id": "bend", "version": 1, "entry": "body",
  "steps": [
    {"id":"body","op":"geometry.construct@1","inputs":{"source":"$project.elbow"},"decision":"approval","next":["wall"]},
    {"id":"wall","op":"mesh.analyze@1","inputs":{"body":"body.body"},"decision":"manual","next":["plot"]},
    {"id":"plot","op":"graph.profile@1","inputs":{"mesh":"wall.mesh","field":"wall.mean"},"decision":"manual","next":["axis"]},
    {"id":"axis","op":"curve.centerline@1","inputs":{"route":"body.route","probe":"plot.probe"},"decision":"manual","next":[]}
  ]
}
```

| Trusted operation family | Required inputs | Outputs and checks |
|---|---|---|
| Geometry construct, measure, repair | Project object or typed construction, length, transform, optional ordered ports and obstacle set | BodyRef, RouteRef, measurements, before/after IDs. Positive lengths, finite invertible transform, confirmed unlocked targets. |
| Mesh analyze, refine | BodyRef or indexed MeshRef, face or edge, ring flag, requested field | MeshRef, parent map, typed face field, coverage and issue list. Check exact bytes and selection domain. |
| Graph profile | MeshRef and field or station series with domain, axis units and missing mask | TableRefs, origin, exact RowProbe or gap. Align live series by row IDs and x. |
| Curve sweep, centerline | CurveRef or RouteRef, sample domain and settings or exact RowProbe with correspondence | SweepRef with runs, StationRef, frames and regularity. Enforce bounds and capability. |
| Surface patch, grid | SurfaceRef, chart, units, bounds, resolution and seam policy | Verified tessellation, corner correspondence and parameter probe. Reject unavailable source charts. |
| Pair and publish | Two immutable report refs, compatible quantities and coordinate frames | Comparison manifest and files, explicit publish approval. |

- Author inputs as port references or schema-checked literals, including dimension and explicit unit. Resolve project slots by exact stable ID on binding. Forbid implicit unit conversion. A named conversion task records scale and offset. Require finite values, declared ranges, positive integral counts and closed enum sets.
- Validate exact fields, IDs, allowed task versions, port existence, cardinality, required capabilities, unique producers and acyclic dependencies. Require one entry, reachable terminals and ordered edges with no implicit loops. Permit only typed guards such as `status == complete` or `decision == keep`. Require mutually exclusive automatic guards with a fallback. Ask on multiple manual choices. A skipped branch cannot supply a required input. Reject paths missing required producers.
- Proposed bounds are 64 steps, 16 branches, eight inspection frames and 256 KiB for metadata per run. Reject excess before execution. Sort independent tasks by authored order. Auto steps can resolve read-only inputs. Stop at manual choice or approval in headless replay. Disable only affected paths for absent platform capabilities.
- Version definitions immutably. Reorder freely before publication if dependencies pass. A saved run pins digest and task versions. Upgrading creates a new branch with explicit old→new IDs, unit mappings and output invalidation. Show a diff, require confirmation and retain the old run.

The [prototype compiler](../../prototypes/native-journeys/builder.mjs) uses a smaller grammar with ordered positional inputs and one primary output per task. Its four route fixtures carry typed dependencies. Topological order is required. It does not execute the native operations.

## JN-10 · Reversible work

```text
ready → previewing → review ── apply(expected head, approval) → applied
   ↑         │          │                                         │
   └─────────┴─ cancel ─┘                     undo ◄───────────────┘
                       source change → stale → review or fork and rebuild
```

Use immutable nodes `{id,parent,branch,task,inputRefs,canonicalParams,provider,outputRefs,evidenceRefs,commandId}`, branch head pointers and separate visit history. A fork shares verified immutable resources and copies mutable controls. Keep branch names distinct from stable IDs. Retain referenced data until branches, pending edits, evidence and undo references are released.

| Command | Required behavior |
|---|---|
| Preview | Pin branch head, epoch, source generations, settings and provider. Stage detached output. Show changed counts, qualification and broken links. Replace prior preview only after success. No source history write. |
| Cancel | Abort work, increment epoch, release staged refs, restore baseline selection and tools. Ignore late worker or GPU callbacks. A canceled preview never clears existing redo. |
| Apply | Require approval bound to head, full input vector, parameter and result digests. Revalidate, allocate result IDs once and stage one owner command. Atomically install result, mapping and new head. Deduplicate retries by command ID. If persistence fails keep review and compensate writes. |
| Change input | Invalidate descendants by typed edges, including linked evidence and pick mappings. Keep historical outputs visible. Rebuild automatically only after explicit Refresh for deterministic read-only tasks. Topology changes require new selection or reviewed remap. |
| Fork / switch | Resolve dirty guard. Fork stores parent head and copies the current frame. Keep sibling parameters, outputs and evidence unchanged. Never overwrite another branch's live object. Allocate a detached copy on write. |
| Undo / Redo | Only the owning native command history mutates a document. Require expected head and matching result bytes. Reconcile run metadata with the same command token. Unrelated edit blocks destructive undo. New Apply truncates forward history on that branch. Never reuse a generation after undo. |
| Replay | Validate journal, fold decisions and resolve verified snapshots offline. No provider calls or auto-apply. Recompute is explicit on a fresh branch with new result IDs. Compare methods, settings, tolerances and coverage. Retain divergence. |

Use Geometry `commitViewerEdit` and `restoreStudyRef` (App 83490–99) for linked edits. Preserve the detached-copy decision on undo. Graph publishing uses its own `commitScene` transaction. Treat publishing across modules as separate approved steps until a shared transaction can compensate each owner. Native undo stacks remain in memory. Cold replay restores only validated recoverable operations such as `checkedLinkedStudy`, never a simulated native undo chain.

## JN-12 · Project recovery

`packages/core/src/math3dProject.ts:58–84` defines v1 members and content identity. A run needs a coordinated schema change. Propose Project v2 with optional `journeyRuns` references included in canonical content, normalization, project remapping, export/import and resource inventory. Keep v1 read support. Do not append ignored keys to StudyRecordV1 or store JSON in a note. Older readers must reject unsupported versions. Offer explicit export of a legacy project copy with an omitted-run warning.

| Persisted member | Validation and ownership |
|---|---|
| `{runId,projectId,studyId?,definitionRef,checkpointRef,resourceRefs}` | Stable project-owned IDs. Verify member ownership and definition digest. Project transfer remaps all IDs and rebuilds bindings or leaves them historical. |
| Checkpoint | Run fields from the contracts, branch heads, validated journal tail, completion states, typed parameter values, decisions, frame stack, per-key poses and plot bounds, tool enums, pinned picks, view preference, pending draft and evidence refs. Omit focus DOM nodes, epoch, listeners, workers, URLs, callbacks, adapter handles and command stack. |
| Resource index | Entry per role with owner, immutable ID, media type, byte length, codec, digest and dependency refs. Store verified indexed buffers, attributes, mapping, chart, station runs, point tables, before/after reports and definition as separate resources. Validate decoded size, dimensions and finite values before mounting. |
| Pending | Kind, step, base head, input fingerprint, dependency vector, settings, output digest, verified bytes or deterministic recipe and review pose. Save a running worker as interrupted inputs only. No false “computed” receipt. |

**Save.** Lock a consistent generation vector. Resolve any unsupported dirty native edit before replacing the Project. Validate via `captureDraft` and `readDraft`. For Geometry Mesh drafts enforce at most 450,000 position scalars and 150,000 indices, with triangle alignment, bounded indices, UV/normal lengths and float32-finite coordinates. Verify attribute resources separately since `meshFingerprint` covers positions and indices. Write resources first then atomically publish a new manifest after checking generations again. Use the native storage transaction or web IndexedDB transaction. On quota failure, abort and retain the last committed checkpoint and current unsaved state. Garbage collect unreachable staged resources after successful publication.

**Migration ladder.**

1. No Journey → leave existing Project and gallery behavior unchanged. A legacy catalog task without a stable step map opens as review.
2. Geometry `geometryStudy.ts:62` retains viewerStudies. Pass through `meshFlowProject.readFlow` and `checkSource` first. v1 Geometry/Mesh defaults to Guided when viewer is absent and validates fingerprint and patch range. v2 also checks revision, rebuilt preview ID, parent and station. Preserve separate geometryView and viewer, analysis camera, repair pair, overlay, wireframe and draft. Translate full → native, never infer split. Preserve original recipe. Keep legacy step IDs in a legacy flow definition. Validate draft only for supported full v2. Do not synthesize missing Graph or Curve state.
3. For known current schemas, validate exact fields, finite values, bounds, journal references and resource digests. For unknown major version, corrupted mapping or ambiguous ID, quarantine that run with the original bytes and diagnostic path. Never replace a good checkpoint with a partial migration. Save upgrades only after acceptance.

**Cold offline open.** Start a fresh App with no prior handles. Verify Project and resource inventory first, then resolve saved members including inactive documents and their canonical identities. Validate independent table/curve/mesh/obstacle generations. Recreate no live session until Resume. Rehydrate verified frames and decisions. Current → offer Resume at saved mode. Pending → review working bytes with Keep/Discard/Stay. Missing bytes → block affected steps and offer Locate or explicit deterministic rebuild. Stale → read-only evidence and rebind or branch. No exact source → no live pick. Restore independently valid views and present an explained Fit fallback. Network remains unnecessary. Recompute missing fields only on request and bind them to the same verified input.

## JN-13 · Paired evidence

Use a new `math3d.journey-pair/v1` manifest. Its before and after members each name a run, branch, node, source vector, pose, settings, output, captured selection, original artifacts and resource checksums. Include explicit basis (physical s or relative s/L), axis definitions, units, orientation, declared conversion, comparison policy and any unpaired samples. Bind both ordered members and their role names into the manifest digest.

- Preserve original `math3d.study-report/v1` JSON for Mesh, Graph and Curves and the normalized AnalysisResultEnvelope. Record algorithm/version, native engine or external provider/version, input generation, precision, tolerance, numeric frame, coverage and resolution, elapsed time, residuals, warnings, exclusions and result IDs. Keep Geometry/Surface native evidence in its own schema. Never invent a Guided envelope for an unsupported module.
- Use `linkedProfileEvidence` and `linkedProfileEvidenceCsv` (studyProfile.ts:153,194) to retain full precision row IDs, grids, explicit nulls, locations and original table checksums. CSV is a presentation export. JSON is authoritative. Link original resource bytes by digest. Preserve independent grids including the historical table. Limit the existing historical Graph comparison to 2,048 rows.
- At import verify manifest, inventory sizes and ownership, then dispatch original artifacts to `readGuidedStudyReport` or `readProfileEvidence` (6 MiB limit). Verify every source, binding, table and selected sample. Reject altered checksums even when count matches. Missing provider allows snapshot inspection. A failed member disables comparison, while an independently verified sibling can open alone in `GuidedReportArchive`. Never infer authenticity from a checksum.
- Compare only compatible dimensions, frames, methods, sign conventions and sampled locations. Display two values at equal **relative** station with both physical coordinates clearly identified. Compute Δ = after − before only on the declared basis with matching valid samples. Any interpolation requires an explicit policy and separate derived evidence. Preserve withheld, unresolved and gap statuses. A historical side has no live return. Verify current references again before activating After.

[Journal model](../../prototypes/native-journeys/journal.mjs) uses a bounded event fold, a single source, a positive length parameter, fixture bytes, explicit approval by preview digest and branch-local metadata history. The legacy projection assumes existing validators already succeeded. Pair fixtures use simplified records with external expected digests. They exercise invariants independently of production Project or report codecs.
