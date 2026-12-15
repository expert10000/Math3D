import type { MeshSelfCrossingEvidence } from "@math3d/core";
import type { MeshAnalysisMeshIdentity, MeshAnalysisResult, MeshAnalysisResultStore } from "./analysisResultStore";
import { createMeshScientificReport, type MeshScientificReport, type MeshReportRow } from "./meshScientificReport";
import type { SurfaceMeshData } from "./surfaceMesh";
import type { MeshNumericalVerification } from "./meshReportVerification";
import { computeMeshFaceComponents } from "./meshFaceComponents";
import { measureMeshShellVolumes } from "./meshShellVolumes";
export type MeshReportFigure = { id: string; title: string; caption: string; dataUrl: string; sourceKey: string;
  kind: "mesh" | "curvature" | "defects" | "viewport"; resultVersion: number | null };
export type MeshReportBundle = { schema: "math3d.mesh-report-bundle/v1"; source: MeshAnalysisMeshIdentity;
  documentSource?: { id: string; revision: number; structuralHash: string; resourceChecksum?: string };
  selfCrossingEvidence?: MeshSelfCrossingEvidence;
  generatedAt: number; geometry: MeshReportRow[]; topology: MeshReportRow[]; reports: MeshScientificReport[];
  coverage: { kind: string; status: string; reason: string }[]; figures: MeshReportFigure[];
  verification: MeshNumericalVerification | null; limitations: string[] };

export function matchesMeshSelfCrossingSource(
  source: MeshSelfCrossingEvidence["source"], documentSource: MeshReportBundle["documentSource"], checksum?: string,
): boolean {
  return !!documentSource && documentSource.id === source.id && documentSource.revision === source.revision &&
    documentSource.structuralHash === source.structuralHash && checksum === source.resourceChecksum;
}

export function attachMeshSelfCrossingEvidence(
  bundle: MeshReportBundle, documentSource: MeshReportBundle["documentSource"], checksum?: string,
  evidence?: MeshSelfCrossingEvidence,
): MeshReportBundle {
  const source = evidence?.source;
  if (!source || !bundle.documentSource || !matchesMeshSelfCrossingSource(source, documentSource, checksum) ||
      !matchesMeshSelfCrossingSource(source, bundle.documentSource, checksum)) return bundle;
  return { ...bundle, documentSource: { ...bundle.documentSource, resourceChecksum: checksum }, selfCrossingEvidence: evidence };
}
export const MESH_REPORT_KINDS = ["diagnostics", "quality", "curvature", "normals", "principal-directions",
  "geodesic", "field-calculus", "surface-features", "ridges-valleys"];

/** Geometry and incidence describe the represented triangles. Volume requires the full indexed source. */
export function meshReportGeometry(mesh: Pick<SurfaceMeshData, "positions" | "indices">, preview = false) {
  const vertices = Math.floor(mesh.positions.length / 3), faces = Math.floor((mesh.indices?.length ?? vertices) / 3);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  let validVertices = 0, invalidFaces = 0, degenerateFaces = 0, area = 0;
  let invalidIndices = false;
  for (let i = 0; i < vertices; i++) {
    const xyz = [mesh.positions[i * 3], mesh.positions[i * 3 + 1], mesh.positions[i * 3 + 2]];
    if (!xyz.every(Number.isFinite)) continue;
    validVertices++; xyz.forEach((v, axis) => { min[axis] = Math.min(min[axis], v); max[axis] = Math.max(max[axis], v); });
  }
  const parents = Int32Array.from({ length: vertices }, (_, i) => i), referenced = new Uint8Array(vertices);
  const find = (x: number): number => { while (parents[x] !== x) { parents[x] = parents[parents[x]]; x = parents[x]; } return x; };
  const edges = new Map<string, { count: number; direction: number }>();
  for (let f = 0; f < faces; f++) {
    const tri = [0, 1, 2].map(j => Number(mesh.indices ? mesh.indices[f * 3 + j] : f * 3 + j));
    if (tri.some(i => !Number.isInteger(i) || i < 0 || i >= vertices)) { invalidIndices = true; invalidFaces++; continue; }
    if (tri[0] === tri[1] || tri[0] === tri[2] || tri[1] === tri[2]) invalidIndices = true;
    if (tri.some(i => ![0, 1, 2].every(j => Number.isFinite(mesh.positions[i * 3 + j])))) { invalidFaces++; continue; }
    const [a, b, c] = tri.map(i => [mesh.positions[i * 3], mesh.positions[i * 3 + 1], mesh.positions[i * 3 + 2]]);
    const u = b.map((v, j) => v - a[j]), v = c.map((w, j) => w - a[j]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const triangleArea = Math.hypot(...n) / 2;
    if (triangleArea === 0) { degenerateFaces++; continue; }
    area += triangleArea;
    for (let j = 0; j < 3; j++) {
      const p = tri[j], q = tri[(j + 1) % 3], key = p < q ? `${p}:${q}` : `${q}:${p}`;
      const prior = edges.get(key) ?? { count: 0, direction: 0 };
      prior.count++; prior.direction += p < q ? 1 : -1; edges.set(key, prior);
      referenced[p] = 1; parents[find(q)] = find(p);
    }
  }
  let boundary = 0, nonManifold = 0, inconsistent = 0;
  for (const edge of edges.values()) { if (edge.count === 1) boundary++; if (edge.count > 2) nonManifold++;
    if (edge.count === 2 && edge.direction !== 0) inconsistent++; }
  const referencedCount = referenced.reduce((a, b) => a + b, 0);
  const closed = faces > 0 && !invalidFaces && !degenerateFaces && !boundary && !nonManifold;
  const components = new Set(Array.from({ length: vertices }, (_, i) => referenced[i] ? find(i) : -1).filter(i => i >= 0)).size;
  const row = (quantity: string, value: MeshReportRow["value"], unit: string): MeshReportRow => ({ quantity, value, unit });
  const indices = mesh.indices;
  const volumes = !preview && !invalidIndices && indices?.length && indices.length % 3 === 0
    ? measureMeshShellVolumes(mesh.positions, indices, computeMeshFaceComponents(indices, vertices))
    : [];
  const qualified = volumes.flatMap(volume => volume.signedVolume === null ? [] : [volume.signedVolume]);
  const allQualified = qualified.length === volumes.length;
  const mixedSigns = qualified.some(value => value > 0) && qualified.some(value => value < 0);
  const volumeRows = volumes.length > 1
    ? [
      row("Net signed shell contribution", allQualified ? qualified.reduce((sum, value) => sum + value, 0) : null, "mesh units³"),
      row("Qualified shell volumes", `${qualified.length} of ${volumes.length}`, "count"),
      ...(mixedSigns ? [row("Winding cancellation", "Opposite signed shell contributions can cancel.", "—")] : []),
    ]
    : [row("Absolute signed-volume estimate", qualified.length ? Math.abs(qualified[0]) : null, "mesh units³")];
  return {
    geometry: [row("Vertices", vertices, "count"), row("Faces", faces, "count"), row("Finite vertices", validVertices, "count"),
      ...["X", "Y", "Z"].map((axis, i) => row(`${axis} extent`, validVertices ? max[i] - min[i] : null, "mesh units")),
      row("Surface area", validVertices ? area : null, "mesh units²"),
      ...volumeRows],
    topology: [row("Edges", edges.size, "count"), row("Vertex-connected components", components, "count"),
      ...(volumes.length ? [row("Edge-connected shells", volumes.length, "count")] : []),
      row("Isolated or unsupported vertices", vertices - referencedCount, "count"), row("Boundary edges", boundary, "count"),
      row("Non-manifold edges", nonManifold, "count"), row("Inconsistent interior edges", inconsistent, "count"),
      row("Invalid faces", invalidFaces, "count"), row("Degenerate faces", degenerateFaces, "count"),
      row("Euler characteristic (supported complex)", referencedCount - edges.size + faces - invalidFaces - degenerateFaces, "dimensionless"),
      row("Closed by edge incidence", closed, "boolean")],
  };
}
export function createMeshReportBundle(mesh: SurfaceMeshData, identity: MeshAnalysisMeshIdentity,
  store: MeshAnalysisResultStore, results: Record<string, MeshAnalysisResult>, now = Date.now(), preview = false): MeshReportBundle {
  const reports = Object.entries(results).filter(([, result]) => result.identity.key === identity.key)
    .map(([key, result]) => createMeshScientificReport(store, identity, result, key));
  return { schema: "math3d.mesh-report-bundle/v1", source: identity, generatedAt: now,
    ...meshReportGeometry(mesh, preview), reports, coverage: MESH_REPORT_KINDS.map(kind => {
      const matches = reports.filter(r => r.result.kind === kind);
      const current = matches.find(r => r.qualification.canUseCurrentValues);
      return { kind, status: current ? "current" : matches[0]?.qualification.status ?? "not computed",
        reason: current?.qualification.reason ?? matches[0]?.qualification.reason ?? "No result recorded for this generation." };
    }), figures: [], verification: null,
    limitations: [preview
      ? "Geometry describes the fast preview. Open the full editable mesh to measure shell volume."
      : "Geometry is measured on the represented triangles in mesh units. No physical unit is inferred.",
      "Edge incidence and winding checks do not establish absence of self intersections or vertex non-manifoldness.",
      "Shell volume requires closed, consistently wound indexed triangles. A net signed contribution sums shell integrals. Overlaps and cavities require separate geometric validation."] };
}
export type MeshReportComparison = { before: string; after: string; sameLineage: boolean; rows: {
  quantity: string; unit: string; before: number; after: number; delta: number; percent: number | null }[] };
export function compareMeshReportBundles(before: MeshReportBundle, after: MeshReportBundle): MeshReportComparison {
  const metrics = (bundle: MeshReportBundle) => [
    ...bundle.geometry, ...bundle.topology,
    ...bundle.reports.filter(r => r.qualification.canUseCurrentValues).flatMap(r => r.distributions.flatMap(d =>
      (["min", "mean", "max", "std"] as const).map(stat => ({ quantity: `${r.result.kind}/${r.result.variant}: ${d.quantity} ${stat}`, value: d[stat], unit: d.unit })))),
  ];
  const old = new Map(metrics(before).map(r => [`${r.quantity}:${r.unit}`, r]));
  return { before: before.source.key, after: after.source.key, sameLineage: before.documentSource && after.documentSource
    ? before.documentSource.id === after.documentSource.id : before.source.meshId === after.source.meshId,
    rows: metrics(after).flatMap(row => {
      const prior = old.get(`${row.quantity}:${row.unit}`);
      if (typeof prior?.value !== "number" || typeof row.value !== "number" || !Number.isFinite(row.value) || !Number.isFinite(prior.value)) return [];
      const delta = row.value - prior.value;
      return [{ quantity: row.quantity, unit: row.unit, before: prior.value, after: row.value, delta,
        percent: prior.value !== 0 ? 100 * delta / Math.abs(prior.value) : null }];
    }) };
}
