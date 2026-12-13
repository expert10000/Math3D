import {
  createMixedWorkspaceDocument, replayMixedWorkspaceDocument,
  type MixedWorkspaceDocument, type MixedWorkspaceEntry, type MixedWorkspaceReplayAdapters,
} from "@math3d/core";
import { CurveDocumentAdapter, type CurveReplayBundle } from "../curveAnalysis/curveDocumentAdapter";
import { SurfaceDocumentAdapter, type SurfaceReplayBundle } from "../surfaceAnalysis/surfaceDocumentAdapter";
import { VolumeDocumentAdapter, type VolumeReplayBundle } from "../volume/volumeDocumentAdapter";
import { TopologyDiagramCommandAdapter } from "../topology/topologyCommandAdapter";
import { ComplexAnalysisCommandAdapter } from "../math/complexCommandAdapter";
import { GeometryDocumentAdapter, type GeometryReplayBundle } from "../geometry/geometryDocumentAdapter";
import type { TopologyReplayBundle, ComplexReplayBundle } from "@math3d/core";

import { meshReplayState, type MeshReplayBundle } from "../mesh/meshReplay";
import { Graph2DCommandAdapter, type Graph2DReplayBundle } from "@math3d/kernel";

export const MIXED_REPLAY_FORMATS = {
  graph2d: "math3d.graph2d-replay.v1",
  geometry: "math3d.geometry-replay.v1", mesh: "math3d.mesh-replay.v1",
  curve: "math3d.curve-replay.v1", surface: "math3d.surface-replay.v1", volume: "math3d.volume-replay.v1",
  topology: "math3d.topology-replay.v1", complex: "math3d.complex-replay.v1",
} as const;

const requireFormat = (entry: MixedWorkspaceEntry, expected: string): void => {
  if (entry.replay?.format !== expected) throw new TypeError(`Unsupported ${entry.module} replay format.`);
};

export const restoreMixedGraphReplay = (entry: MixedWorkspaceEntry): Graph2DCommandAdapter => {
  requireFormat(entry, MIXED_REPLAY_FORMATS.graph2d);
  return Graph2DCommandAdapter.restore(entry.replay!.payload as unknown as Graph2DReplayBundle);
};

export const restoreMixedCurveReplay = (entry: MixedWorkspaceEntry): CurveDocumentAdapter => {
  requireFormat(entry, MIXED_REPLAY_FORMATS.curve);
  return CurveDocumentAdapter.fromReplayBundle(entry.replay!.payload as CurveReplayBundle);
};

export const mixedWorkspaceReplayAdapters: MixedWorkspaceReplayAdapters = {
  graph2d: (entry) => restoreMixedGraphReplay(entry).document(),
  mesh: (entry) => { requireFormat(entry, MIXED_REPLAY_FORMATS.mesh); return meshReplayState(entry.replay!.payload as unknown as MeshReplayBundle).document; },
  geometry: (entry) => { requireFormat(entry, MIXED_REPLAY_FORMATS.geometry); return GeometryDocumentAdapter.restore(entry.replay!.payload as GeometryReplayBundle).document(); },
  curve: (entry) => restoreMixedCurveReplay(entry).document(),
  surface: (entry) => { requireFormat(entry, MIXED_REPLAY_FORMATS.surface); return SurfaceDocumentAdapter.fromReplayBundle(entry.replay!.payload as SurfaceReplayBundle).document(); },
  volume: (entry) => { requireFormat(entry, MIXED_REPLAY_FORMATS.volume); return VolumeDocumentAdapter.fromReplayBundle(entry.replay!.payload as VolumeReplayBundle).document(); },
  topology: (entry) => { requireFormat(entry, MIXED_REPLAY_FORMATS.topology); return TopologyDiagramCommandAdapter.restore(entry.replay!.payload as TopologyReplayBundle).document(); },
  complex: (entry) => { requireFormat(entry, MIXED_REPLAY_FORMATS.complex); return ComplexAnalysisCommandAdapter.restore(entry.replay!.payload as ComplexReplayBundle).document(); },
};

export const verifyMixedWorkspaceReplay = (document: MixedWorkspaceDocument) =>
  replayMixedWorkspaceDocument(document, mixedWorkspaceReplayAdapters);

export const checkpointMixedWorkspace = (workspace: MixedWorkspaceDocument, resolved = verifyMixedWorkspaceReplay(workspace)) =>
  createMixedWorkspaceDocument({ ...workspace, entries: workspace.entries.map((entry) => {
    const document = resolved.get(entry.expected.id)!;
    return { ...entry, checkpoint: document, expected: document.identity, replay: null };
  }) });
