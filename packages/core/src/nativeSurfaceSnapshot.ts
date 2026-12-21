import {
  nativeStudyMeshMatches,
  runNativeGeometryStudy,
  type NativeGeometryStudy,
  type NativeGeometryLevel,
} from "./nativeGeometryStudy";
import type { SurfaceDocument } from "./surfaceDocument";

/** Retain open endpoints and the exact source generation. No project mutation. */
export function surfaceSnapshot(
  document: SurfaceDocument,
  side: NativeGeometryLevel = 17,
  study: NativeGeometryStudy = runNativeGeometryStudy(document, { levels: [side] }),
) {
  const artifact = study.artifacts.find((a) => a.side === side);
  const level = study.report.levels.find((l) => l.side === side);
  if (!artifact || !level?.meshChecksum || !nativeStudyMeshMatches(study, document, side, level.meshChecksum))
    throw Error("Missing, changed or stale surface artifact");
  const { positions, indices, vertexToCell } = artifact.mesh;
  if (
    positions.length !== 3 * side * side ||
    indices.length !== 6 * (side - 1) ** 2 ||
    vertexToCell.some((cell, i) => cell !== i) ||
    level.cells.some((c) => c.nativeK === null || c.nativeH === null)
  )
    throw Error("Only complete regular charts can be transferred");
  const winding = indices.slice();
  if (study.report.orientationSign === -1)
    for (let i = 0; i < winding.length; i += 3)
      [winding[i + 1], winding[i + 2]] = [winding[i + 2], winding[i + 1]];
  const { id, revision, structuralHash } = document.identity;
  return {
    label: document.metadata.title + " · " + side + " × " + side + " · open chart",
    positions: positions.slice(),
    indices: winding,
    source: {
      kind: "bakedFromParam" as const,
      sourceSurfaceId: id,
      sourceSurfaceRevision: revision,
      structuralHash,
      command: document.metadata.analysisSettings,
      chartPolicy: study.report.chartPolicy,
      orientation: study.report.orientationSign,
      studyHash: study.reportHash,
      studyMeshChecksum: level.meshChecksum,
    },
  };
}
