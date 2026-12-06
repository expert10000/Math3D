import type { VolumeScientificReport } from "./volumeScientificReport";

/** Promote recorded values only; withheld reports have no presentation values. */
export function volumeReportHighlights(report: VolumeScientificReport) {
  const labels: Record<string, string> = { surfaceArea: "Surface area", enclosedVolume: "Enclosed volume",
    vertexCount: "Vertices", faceCount: "Faces", connectedComponents: "Connected components",
    boundaryEdgeCount: "Boundary edges", nonManifoldEdgeCount: "Non-manifold edges" };
  const priority = ["Mean", "Minimum", "Maximum", "Finite samples", "Gradient magnitude mean", "Laplacian mean",
    "Valid derivative samples", "Physical volume", "Selected voxels", "Components", "Candidates", "surfaceArea", "enclosedVolume"];
  return report.measurements.filter(row => typeof row.value === "number" && Number.isFinite(row.value))
    .map((row, index) => ({ row, order: priority.includes(row.quantity) ? priority.indexOf(row.quantity) : priority.length + index }))
    .sort((a, b) => a.order - b.order).slice(0, 4).map(({ row }) => ({ ...row,
      quantity: labels[row.quantity] ?? row.quantity,
      unit: row.unit || (["vertexCount", "faceCount", "connectedComponents", "boundaryEdgeCount", "nonManifoldEdgeCount"].includes(row.quantity) ? "count" : ""),
    }));
}

export function volumeReportHistogram(report: VolumeScientificReport) {
  const value = report.measurements.find(row => row.quantity === "Histogram bins")?.value;
  if (!Array.isArray(value)) return [];
  return value.filter((bin): bin is { min: number; max: number; count: number } => !!bin &&
    typeof bin.min === "number" && Number.isFinite(bin.min) && typeof bin.max === "number" && Number.isFinite(bin.max) &&
    typeof bin.count === "number" && Number.isFinite(bin.count) && bin.count >= 0);
}

export function volumeReportTransferPoints(report: VolumeScientificReport) {
  const value = report.measurements.find(row => row.quantity === "Color points")?.value;
  if (!Array.isArray(value)) return [];
  return value.filter((point): point is { value: number; color: [number, number, number] } => !!point &&
    typeof point.value === "number" && Number.isFinite(point.value) && point.value >= 0 && point.value <= 1 &&
    Array.isArray(point.color) && point.color.length === 3 && point.color.every((component: unknown) =>
      typeof component === "number" && Number.isFinite(component) && component >= 0 && component <= 1))
    .slice().sort((a, b) => a.value - b.value);
}
