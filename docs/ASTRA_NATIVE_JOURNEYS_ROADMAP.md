# Native workspace Journeys · JN-01–JN-14

Design baseline **expert10000/Math3D** · `astra/journey-native-workspaces` · `e8363c7e4376aca533507167892ff9a314d9474c`. Proposed for review after HC-60. This slice adds documentation and isolated models only.

**User outcome.** From a wall-curvature row, open the exact triangle in the real Mesh Analyze tab, inspect its centerline in Curves, then return to the same row, plot window and step. On exit, a previously open mesh still has its original undo history. A changed source takes the user to recovery before any stale pick can land.

[Interaction design](native-journeys/views.md) · [Contracts](native-journeys/contracts.md) · [Qualification](native-journeys/acceptance.md) · [Isolated models](../prototypes/native-journeys/)

## Production integration candidate

The local candidate integrates recovered commit `557e71946` with main at `1c0a92dc5`. The original design and proposed gates below refer to the earlier pin. The [acceptance ledger](native-journeys/acceptance.md#local-production-integration) distinguishes observed production results from prototype coverage.

## JN-01 · What already works

Read `docs/ROADMAP.md` lines 11–71, 109–119, 197–241, 274–279 and 644–650 alongside `docs/ASTRA_PROFESSIONAL_PROGRESS.md` lines 57–96, 219–230, 334–374, 437–459 and 549–588. These are historical checkpoints. In particular the “Next batch” label predates several actual Graph return paths. HC-50 evidence cannot qualify a new integration.

Source coordinates below use `renderer/src/` unless prefixed `core/` for `packages/core/src/`. The symbol after each coordinate is an anchor at the pin. The last column describes the proposed change.

| Owner at the pin | Current boundary | Extension |
|---|---|---|
| `journeys/journeyDefinition.ts:75 loadJourneyDefinition`, `journeys/journeyTreeDefinition.ts:39 loadJourneyTreeDefinition`, `components/JourneyBuilder.tsx:39 JourneyBuilder` | v1 validates declarative routes, capabilities and decisions. v2 is a navigation tree with tasks and recipes. The computation builder has its own text, receipts and workbook. | Author typed dataflow separately, resolve trusted task IDs, keep both existing readers and computation receipts. Never treat a tree index as a run. |
| `components/SurfaceMeshReviewJourney.tsx:11 SurfaceMeshReviewJourney`, `core/studyRecord.ts:14 StudyRecordV1`, `core/math3dProject.ts:259 normalizeMath3DProject` | Saved review checks Study member status and verified buffers. Study v1 assembles document references and links with a 24 KiB limit. | Reference its members from a separately versioned run. Split is a layout of one step within one workspace, distinct from multi-document Study panes. |
| `studies/ViewerStudies.jsx:26 useViewer`, `studies/ViewerStudies.jsx:240 Bar`, `studies/StudyStrip.tsx:9 GeometryViewerChoice`, `App.tsx:83309 setStudyLayout` | B29–43 catalog, construction, port checks, bank and applied results. B53 focus changes layout around the same Geometry viewer. | Lift current step and working inputs into a run. Keep the existing strip actions and focus behavior. |
| `App.tsx:83343 launchGalleryStudy`, `studies/StudyDialog.tsx:9 StudyDialog`, `App.tsx:92360 transferGraphStudy`, `App.tsx:92395 commitGuidedCurveProbe` | AP opens module-specific dialogs. Tool transfers can close the modal. A pending Curve probe is checked against its incoming value and fingerprint. | Persist the strip outside modal lifetimes. Transfer control only on ready. |
| `studies/MeshFlow.tsx:36 useMeshFlow`, `studies/flowAnalysis.ts:6 flowSteps`, `studies/meshHandoff.ts:30 handoff`, `studies/studyWorkspace.ts:31 workspaceScope` | B44–55 owns Geometry, Mesh, Analysis stages, working copy, refinement, borrowed native slot and independent viewer choices. | Generalize ownership and rollback across modules. Keep the existing full Mesh slot as the sole swapper. |
| `App.tsx:83426 publishStudyProfile`, `studies/studyProfile.ts:58 linkedProfileScene`, `studies/studyProfile.ts:134 profileCursor`, `App.tsx:92402 ProfileReturn` | B56–58/AP profile authoring commits real tables. Exact return resolves Curve, Mesh and tube cases. A historical companion has no live link. | Add reversible inspection without duplicate series and explicit multivalued station mappings. |
| `studies/meshFlowProject.ts:52 readFlow`, `studies/studyDraft.ts:15 readDraft`, `App.tsx:83731 viewerStudies`, `App.tsx:85688 meshFlow.restore` | Geometry display study saves a v1/v2 flow, draft and related edit recovery. Native stacks remain process-local. | Checkpoint all modules through a Project-owned run and verified resources. |
| `studies/guidedStudyEvidence.ts:28 encodeGuidedStudyReport`, `studies/profileEvidenceArchive.ts:9 readProfileEvidence` | HC-21/24/27/36 verify Guided reports and profile tables separately. HC-48 retains independent clearance records and camera FOV. | Pair original artifacts with a verifiable run manifest. Preserve offline reading even without workspace access. |

## Four routes to implement

Each row is an ordered walkthrough. Identifiers in bold are stable task IDs within the definition. Navigation and selection remain separate. All adapters below bind into the App composition root.

| Route | Entry and preparation | Next and reverse path | Failure oracle |
|---|---|---|---|
| **bend** | **body** uses `App.tsx:82679 openBodyPlan` and `studies/ViewerStudies.jsx:53 connectionForMesh` to review a single straight–arc–straight bend. Apply once with `App.tsx:82655 commitViewerEdit`. **wall** resolves that body with `App.tsx:83301 resolveMeshFlowSource` and previews a conforming split. | **plot** uses `studies/flowAnalysis.ts:18 analyzePreview` and `studies/studyProfile.ts:213 tubeWallProfile`. Select a peak then **axis** opens a proposed route centerline adapter at the wall interval midpoint via `App.tsx:83422 setLinkedCurveProbe`. Return through wall to body section. | Cap or unresolved wall disables station. Distinguish analytic 1/R from sampled wall mean curvature. |
| **sweep** | **spine** uses `studies/curveStudy.ts:6 buildGuidedCurveSweep` and `App.tsx:92390 setMeshDataset` under the borrowed slot. **shell** validates indexed triangles via `studies/meshStudyModel.ts:306 runMeshStudy`. | **samples** links exact point rows through `studies/studyProfile.ts:34 profileAction`. **station** offers the distinct vertex parameters from `core/curveMeshFaceStations.ts:6 createCurveMeshFaceStationLookup` and opens `studies/curveStudy.ts:73 curveStudyProbe` on the original curve. | Require an explicit branch at a welded seam. A derived section polyline cannot stand in for the original curve. |
| **surface** | **patch** uses `App.tsx:52923 canonicalSurfaceProbe`. **grid** opens verified tessellation via `App.tsx:53808 openDerivedSurfaceMesh`. | **field** publishes a proposed sampled curvature profile with chart mapping through the Graph adapter. Return from its captured vertex via `App.tsx:53941 handleReturnToSurfaceSource`. | Missing chart or stale payload disables return. Never infer UV by position. |
| **repair** | **baseline** freezes applied connected parts and `studies/routeRepairComparison.ts:13 routeRepairReading`. **move** previews the part translation and replacement in useViewer. | **compare** checks both sources with `studies/routeRepairComparison.ts:43 readRouteRepairComparison` and publishes separate grids using linkedProfileScene. **inspect** opens the repaired section using `studies/studyProfile.ts:91 selectLinkedTubeStation`. | Changing an obstacle invalidates its clearance. `studies/flowAnalysis.ts:151 remapStation` is a proposed match for review only. Undo restores the before branch. |

## Delivery sequence after HC-60

Review HC-60's actual diff, schemas, migrations, adapter signatures and gate receipts against the pin before writing shared code. Record renamed owners, new generation rules and any overlapping behavior. Re-run affected controls at the reconciled head. HC-51–60 contents are unknown here. Keep the legacy Full choice and default entry intact behind an opt-in until all routes qualify.

| Proposed commit | File ownership and dependency | Exit tests from the matrix |
|---|---|---|
| 1 · JN-01/04/11 | New `packages/core/src/nativeJourney.ts` and renderer `journeys/nativeRegistry.ts`. Adapt existing definition designer after reviewing route registries. | A01, A02, A11 |
| 2 · JN-02/03 | New `studies/JourneyHost.tsx`, `studies/nativeScope.ts`. App mounts one host and lends handles. StudyStrip and StudyDialog share commands. Confirm dock and camera hooks first. | A02–A04, A15 |
| 3 · JN-05/06 | `studies/ViewerStudies.jsx`, `MeshFlow.tsx` and App Geometry/Mesh bridge. Reconcile topology edits and worker cancellation. | A05, A06, A10 |
| 4 · JN-07/08/09 | `studies/studyProfile.ts`, `ProfilePlot.tsx`, `curveStudy.ts`, `curveAnalysis/curveMesh.ts` and App Surface/Graph hooks. Verify post-HC table and station schemas. | A07–A09, R1–R3 |
| 5 · JN-10/12 | `studies/meshFlowProject.ts`, new `projects/nativeJourneyRestore.ts`, `packages/core/src/math3dProject.ts` and Project resource codecs. Coordinate schema rollout and command boundaries first. | A10, A12, R4 |
| 6 · JN-13 | `studies/guidedStudyEvidence.ts`, `GuidedReportArchive.tsx` and new `studies/journeyPair.ts`. Check current envelope readers. | A13 |
| 7 · JN-14 | New `tests/e2e/native-journeys.spec.ts` and web counterpart. Run existing regression packs unchanged. | A14–A16 and all four routes |

Run the isolated checks from the repository root with `node --test prototypes/native-journeys/*.test.mjs`. No build, account or installed npm package is required.
