import { canonicalJsonStringify, createAnalysisResultEnvelope, matchesScientificSourceGeneration, structuralHash,
  type AnalysisResultEnvelope, type Math3DProject } from "@math3d/core";
import { createNotebookReference, inspectNotebookReference, WORKBOOK_STAGE_ORDER, type Workbook } from "@math3d/workbook";
import type { ProjectCursorDraft } from "../components/scientificCursor";

export const PROJECT_POINT_MEASUREMENT = "project.point-measurement";
export type PointMeasurementKind = "distance" | "angle" | "path-length" | "bounds";
export type MeasurementPoint = { id: string; cursor: ProjectCursorDraft };

const measurementFormula: Readonly<Record<PointMeasurementKind, string>> = {
  distance: "Distance = ‖P₂ − P₁‖₂",
  angle: "Angle = 2 atan2(‖û − v̂‖₂, ‖û + v̂‖₂) × 180/π, with unit legs based at the second point.",
  "path-length": "Polyline length = Σᵢ ‖Pᵢ₊₁ − Pᵢ‖₂",
  bounds: "Dimension along axis j = maxᵢ Pᵢⱼ − minᵢ Pᵢⱼ",
};

export function createPointMeasurementWorkbook(project: Math3DProject, result: AnalysisResultEnvelope,
  workbookId: string, evidenceId: string, formulaId: string): Workbook {
  const reference = createNotebookReference(project, "result", result.resultId);
  const inspected = inspectNotebookReference(project, reference);
  const { kind, title, anchors } = result.provenance.operation.parameters;
  if (result.provenance.operation.type !== PROJECT_POINT_MEASUREMENT || inspected.status !== "current" ||
      typeof kind !== "string" || !Object.hasOwn(measurementFormula, kind) || typeof title !== "string" ||
      !inspected.result || structuralHash(inspected.result) !== structuralHash(result))
    throw Error("The recorded measurement or its source revision changed.");
  const { value, unit } = result.summary;
  return { id: workbookId, title: `Measurement · ${title}`, updatedAt: Date.now(),
    stages: WORKBOOK_STAGE_ORDER.map(stage => ({ ...stage, blocks: stage.id === "compute" ? [
      { id: evidenceId, type: "reference", title: "Source-linked measurement", notebookReference: reference },
      { id: formulaId, type: "text", title: "Method and result", text: [
        measurementFormula[kind as PointMeasurementKind], `Ordered points: ${JSON.stringify(anchors)}`,
        `Result: ${Array.isArray(value) ? value.join(" × ") : String(value)} ${String(unit)}`,
        "Precision: IEEE 754 binary64. To replay, open Projects → Scientific cursor → Point measurements and choose Recompute from source.",
      ].join("\n\n") },
    ] : [] })) };
}

/** Operates on checked, locked source points. Coordinates from other frames are withheld. */
export function createProjectPointMeasurement(kind: PointMeasurementKind, title: string,
  points: readonly MeasurementPoint[], elapsedMs: number): AnalysisResultEnvelope {
  const first = points[0]?.cursor;
  const name = title.trim();
  const required = kind === "angle" ? 3 : kind === "distance" ? 2 : null;
  if (!name || name.length > 80 || /[\u0000-\u001f]/.test(name) ||
      !first || points.length < 2 || points.length > 8 || required !== null && points.length !== required ||
      new Set(points.map(point => point.id)).size !== points.length) throw Error("Choose distinct source points and a measurement name.");
  const { frame, source } = first;
  const unit = frame.axes[0]?.unit;
  const shape = canonicalJsonStringify(frame);
  if (frame.kind !== "cartesian" || !unit || ![2, 3].includes(frame.axes.length) ||
      frame.axes.some(axis => axis.unit !== unit || axis.dimension !== frame.axes[0]!.dimension) ||
      points.some(({ cursor }) => cursor.mode !== "locked" ||
        canonicalJsonStringify(cursor.frame) !== shape || !matchesScientificSourceGeneration(cursor.source, source) ||
        cursor.resourceSha256 !== first.resourceSha256 || cursor.position.length !== frame.axes.length ||
        cursor.position.some(value => !Number.isFinite(value))))
    throw Error("All points must share a current Cartesian source, coordinate frame, and compatible axis units.");

  const coordinates = points.map(({ cursor }) => [...cursor.position]);
  const subtract = (a: number[], b: number[]) => a.map((value, i) => value - b[i]!);
  const span = (a: number[], b: number[]) => Math.hypot(...subtract(a, b));
  const measurements: Record<string, number | number[] | string> = { title: name, unit };
  if (kind === "distance") measurements.value = span(coordinates[0]!, coordinates[1]!);
  else if (kind === "path-length") {
    measurements.value = coordinates.slice(1).reduce((total, point, i) => total + span(point, coordinates[i]!), 0);
    measurements.method = "Selected polyline";
  } else if (kind === "bounds") {
    measurements.value = frame.axes.map((_, i) => {
      const axis = coordinates.map(point => point[i]!);
      return Math.max(...axis) - Math.min(...axis);
    });
  } else {
    const vector = (point: number[]) => subtract(point, coordinates[1]!);
    const u = vector(coordinates[0]!), v = vector(coordinates[2]!);
    const up = Math.hypot(...u), vp = Math.hypot(...v);
    if (!up || !vp) throw Error("Angle legs must have nonzero length.");
    const ua = u.map(value => value / up), va = v.map(value => value / vp);
    measurements.value = 2 * Math.atan2(Math.hypot(...ua.map((value, i) => value - va[i]!)),
      Math.hypot(...ua.map((value, i) => value + va[i]!))) * 180 / Math.PI;
    measurements.unit = "°";
  }
  const parameters = { kind, title: name, selectedPointIds: points.map(point => point.id), anchors: coordinates, frame };
  const operation = { type: PROJECT_POINT_MEASUREMENT, algorithm: "cartesian-saved-points", algorithmVersion: "1", parameters };
  return createAnalysisResultEnvelope({
    resultId: `project-points:${structuralHash({ source, operation }).slice(7)}`,
    status: "numerical", provenance: { source, operation, engine: { name: "Math3D Cartesian measurements", version: "1" },
      numericContext: { precision: { binaryBits: 53 } }, elapsedMs },
    summary: measurements, warnings: [], diagnostics: [], artifacts: [],
  });
}
