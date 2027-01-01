import { GRAPH2D_POINT_TABLE_MAX_ROWS } from "@math3d/core";
import type { analyzePreview } from "./flowAnalysis";
import type { LinkedProfile } from "./studyProfile";
import { encodeGuidedStudyReport, studySnapshotSource } from "./guidedStudyEvidence";
import type { FlowRecord } from "./meshFlowProject";

export type Field = "angle" | "curvature";
type Analysis = ReturnType<typeof analyzePreview>;

// Keep native face order, including ties in the abscissa. Nearest x is
// ambiguous even for a box. The Graph row ID determines the return face.
export function faceProfile(report: Analysis, field: Field, revisionKey: string, face: number): LinkedProfile {
  const { faceCount, fields } = report.quality;
  if (faceCount > GRAPH2D_POINT_TABLE_MAX_ROWS)
    throw Error("Choose a smaller preview for Graph (10,000 faces maximum).");
  if (!Number.isInteger(face) || face < 0 || face >= faceCount ||
      fields.faceCentroids.length !== 3 * faceCount || fields.faceValidMask.length !== faceCount ||
      fields.face.minimumAngleDeg.length !== faceCount || report.mean.length !== faceCount)
    throw Error("Field and preview faces no longer match.");
  const x = Array.from({ length: faceCount }, (_, i) => fields.faceCentroids[3 * i]);
  if (!x.every(Number.isFinite)) throw Error("A face has no finite world coordinate.");
  const angle = field === "angle";
  const values = x.map((_, i) => {
    const value = angle ? fields.face.minimumAngleDeg[i] : report.mean[i];
    return fields.faceValidMask[i] && value != null && Number.isFinite(value) ? value : null;
  });
  return {
    source: "Mesh analysis", revisionKey, initial: face, x, axis: "Face centroid x (u)",
    unit: angle ? "°" : "u⁻¹", locations: values.map((v, i) => v === null ? null : i),
    series: [{ label: angle ? "Minimum angle" : "Surface |H|", values, pointsOnly: true, color: "#087269" }],
  };
}

export function journeyReading(record: FlowRecord, report: Analysis, elapsedMs: number) {
  const { refs, mean, quality } = report;
  const pick = record.analysis;
  if (!record.journey || !pick || pick.probe === null || record.draft || record.step !== "analysis" ||
      refs.sourceId !== record.id || refs.revision !== record.revision ||
      refs.source !== record.fingerprint || refs.preview !== pick.previewId)
    throw Error("Reopen the current analysis before exporting.");
  const face = pick.probe;
  const angle = quality.fields.face.minimumAngleDeg[face];
  const curvature = mean[face] ?? null;
  const centroid = Array.from(quality.fields.faceCentroids.slice(3 * face, 3 * face + 3));
  if (centroid.length !== 3 || !centroid.every(Number.isFinite) || !quality.fields.faceValidMask[face] ||
      !Number.isFinite(angle)) throw Error("No qualified measurement on this face.");
  const valid = mean.filter(v => v != null).length;
  return encodeGuidedStudyReport("Mesh", "Journey face analysis", {
    refs, face, sourceFace: pick.parent, centroid, angle, curvature, station: pick.station,
    comparison: record.repairComparison ?? null, camera: pick.camera,
  }, {
    source: studySnapshotSource(record.id, refs.preview, Math.max(1, refs.revision)),
    settings: { definition: record.journey.definition, branch: record.journey.id, patch: record.face,
      ring: record.ring, face, preview: refs.preview, source: refs.source },
    status: "numerical", method: "Mesh quality and mean absolute vertex curvature",
    coordinateFrame: "Geometry world", units: { centroid: "u", angle: "°", curvature: "u⁻¹" },
    coverage: { faces: quality.faceCount, validCurvatureFaces: valid },
    elapsedMs, warnings: valid === mean.length ? [] : ["Curvature withheld on unsupported faces."],
  });
}
