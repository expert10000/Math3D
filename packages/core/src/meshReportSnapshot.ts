import { canonicalJsonStringify, structuralHash, type CanonicalJsonValue } from "./documentIdentity";

export const MAX_MESH_REPORT_SNAPSHOTS = 8;
export const MAX_MESH_REPORT_BYTES = 4 * 1024 * 1024;
export const MESH_SELF_CROSSING_METHOD = "proper-triangle-interior/v1";
type CrossingPoint = Readonly<{ x: number; y: number; z: number }>;
export type MeshSelfCrossingEvidence = Readonly<{
  method: typeof MESH_SELF_CROSSING_METHOD;
  source: Readonly<{ id: string; revision: number; structuralHash: string; resourceChecksum: string }>;
  component: Readonly<{ firstFace: number; faceCount: number }>;
  count: number;
  checkedPairs: number;
  resolvedPairs: number;
  totalPairs: number;
  complete: boolean;
  examples: readonly Readonly<{ firstFace: number; secondFace: number; segment: readonly [CrossingPoint, CrossingPoint] }>[];
}>;

export type ProjectMeshReportSnapshot = Readonly<{
  schema: "math3d.mesh-report-snapshot/v1"; id: string; name: string; createdAt: number;
  source: Readonly<{ meshId: string; revision: string; key: string; label: string }>;
  evidence: CanonicalJsonValue; checksum: string;
}>;
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const nonnegativeInteger = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
const resourceChecksum = (value: unknown): value is string => typeof value === "string" && /^sha256:[a-f0-9]{64}$/.test(value);

function validSelfCrossingEvidence(value: unknown, documentSource: unknown, sourceFaceCount: number): boolean {
  if (!record(value) || value.method !== MESH_SELF_CROSSING_METHOD || !record(value.source) ||
      !record(documentSource) || !record(value.component)) return false;
  const { source, component, count, checkedPairs, resolvedPairs, totalPairs, complete, examples } = value;
  if (source.id !== documentSource.id || source.revision !== documentSource.revision ||
      source.structuralHash !== documentSource.structuralHash ||
      !resourceChecksum(source.resourceChecksum) || source.resourceChecksum !== documentSource.resourceChecksum) return false;
  const { firstFace, faceCount } = component;
  if (!nonnegativeInteger(firstFace) || !nonnegativeInteger(faceCount) || faceCount < 2 || firstFace + faceCount > sourceFaceCount ||
      !nonnegativeInteger(count) || !nonnegativeInteger(checkedPairs) || !nonnegativeInteger(resolvedPairs) ||
      !nonnegativeInteger(totalPairs) || totalPairs !== faceCount * (faceCount - 1) / 2 ||
      count > checkedPairs || checkedPairs > resolvedPairs || resolvedPairs > totalPairs ||
      complete !== (resolvedPairs === totalPairs) || !Array.isArray(examples) || examples.length !== Math.min(count, 32)) return false;
  const pairs = new Set<string>();
  const point = (p: unknown) => record(p) && [p.x, p.y, p.z].every(n => typeof n === "number" && Number.isFinite(n));
  for (const pair of examples) {
    if (!record(pair) || !nonnegativeInteger(pair.firstFace) || !nonnegativeInteger(pair.secondFace) ||
        pair.firstFace < firstFace || pair.firstFace >= pair.secondFace || pair.secondFace >= sourceFaceCount ||
        !Array.isArray(pair.segment) || pair.segment.length !== 2 || !pair.segment.every(point)) return false;
    const key = `${pair.firstFace}:${pair.secondFace}`;
    if (pairs.has(key)) return false;
    pairs.add(key);
  }
  return true;
}

export function parseMeshReportSnapshot(value: unknown): ProjectMeshReportSnapshot {
  if (!record(value) || value.schema !== "math3d.mesh-report-snapshot/v1" ||
    Object.keys(value).sort().join() !== ["schema", "id", "name", "createdAt", "source", "evidence", "checksum"].sort().join() ||
    typeof value.id !== "string" || !/^[\w:-]{1,160}$/.test(value.id) ||
    typeof value.name !== "string" || !value.name.trim() || value.name.length > 160 ||
    !Number.isFinite(value.createdAt) || Number(value.createdAt) < 0 || !record(value.source) ||
    Object.keys(value.source).sort().join() !== ["meshId", "revision", "key", "label"].sort().join() ||
    ![value.source.meshId, value.source.revision, value.source.key, value.source.label].every(v => typeof v === "string" && v.length > 0 && v.length <= 2048) ||
    !record(value.evidence) || value.evidence.schema !== "math3d.mesh-report-bundle/v1")
    throw new TypeError("Invalid Mesh report snapshot.");
  const json = canonicalJsonStringify(value);
  const source = value.source;
  if (new TextEncoder().encode(json).length > 1024 * 1024) throw new RangeError("A Mesh report snapshot must fit in 1 MiB. Remove figures or export it instead.");
  if (value.checksum !== structuralHash({ source: value.source, evidence: value.evidence }))
    throw new TypeError("Mesh report snapshot checksum mismatch.");
  const evidence = value.evidence;
  if (!record(evidence.source) || evidence.source.key !== value.source.key ||
    ![evidence.source.meshId,evidence.source.revision,evidence.source.label].every(v => typeof v === "string") ||
    ![evidence.source.vertexCount,evidence.source.faceCount].every(v => Number.isSafeInteger(v) && Number(v) >= 0))
    throw new TypeError("Mesh report evidence belongs to another source generation.");
  if (evidence.documentSource !== undefined && (!record(evidence.documentSource) || typeof evidence.documentSource.id !== "string" ||
    !Number.isSafeInteger(evidence.documentSource.revision) || typeof evidence.documentSource.structuralHash !== "string" ||
    (evidence.documentSource.resourceChecksum !== undefined && !resourceChecksum(evidence.documentSource.resourceChecksum))))
    throw new TypeError("Invalid Mesh document provenance.");
  if (evidence.selfCrossingEvidence !== undefined &&
      !validSelfCrossingEvidence(evidence.selfCrossingEvidence, evidence.documentSource, Number(evidence.source.faceCount)))
    throw new TypeError("Invalid Mesh self-crossing evidence or source generation.");
  const rows = (items: unknown): items is Record<string, unknown>[] => Array.isArray(items) && items.length <= 256 && items.every(r => record(r) &&
    typeof r.quantity === "string" && typeof r.unit === "string" && (r.value === null || ["number", "boolean", "string"].includes(typeof r.value)));
  if (!rows(evidence.geometry) || !rows(evidence.topology) || !Array.isArray(evidence.reports) || evidence.reports.length > 32 ||
    !Array.isArray(evidence.coverage) || evidence.coverage.some(c => !record(c) || typeof c.kind !== "string" || typeof c.status !== "string" || typeof c.reason !== "string") ||
    !Array.isArray(evidence.limitations) || !evidence.limitations.every(s => typeof s === "string") || !Number.isFinite(evidence.generatedAt))
    throw new TypeError("Invalid Mesh report evidence structure.");
  for (const r of evidence.reports) {
    if (!record(r) || !record(r.source) || r.source.key !== value.source.key || !record(r.result) || !record(r.result.parameters) ||
      typeof r.title !== "string" || typeof r.result.kind !== "string" || typeof r.result.variant !== "string" || typeof r.result.backend !== "string" ||
      !Number.isFinite(r.result.updatedAt) || !Number.isSafeInteger(r.result.version) ||
      !Array.isArray(r.result.dependencies) || !record(r.qualification) || typeof r.qualification.status !== "string" ||
      typeof r.qualification.canUseCurrentValues !== "boolean" || !rows(r.measurements) || !rows(r.conventions) ||
      !Array.isArray(r.warnings) || !r.warnings.every(s => typeof s === "string") || !Array.isArray(r.distributions) || r.distributions.length > 32)
      throw new TypeError("Invalid recorded Mesh result summary.");
    if (!r.qualification.canUseCurrentValues && (r.measurements.length || r.distributions.length)) throw new TypeError("Noncurrent Mesh snapshot results cannot contain numerical claims.");
    for (const d of r.distributions) if (!record(d) || typeof d.quantity !== "string" || typeof d.unit !== "string" ||
      ![d.count,d.excluded].every(n => Number.isSafeInteger(n) && Number(n) >= 0) ||
      ![d.min,d.mean,d.max,d.std].every(n => n === null || typeof n === "number") || !Array.isArray(d.histogram) || d.histogram.length > 32 ||
      d.histogram.some(b => !record(b) || ![b.min,b.max,b.count].every(n => typeof n === "number"))) throw new TypeError("Invalid Mesh histogram summary.");
  }
  const validVerification = (v: unknown): v is Record<string, unknown> => record(v) && typeof v.sourceKey === "string" && typeof v.note === "string" &&
    typeof v.status === "string" && record(v.reference) && ["sphere","torus","plane"].includes(String(v.reference.kind)) &&
    Array.isArray(v.reference.center) && v.reference.center.length === 3 && v.reference.center.every(n => typeof n === "number") &&
    [v.reference.radius,v.reference.majorRadius,v.reference.minorRadius,v.reference.fitTolerance,v.reference.absoluteTolerance,v.reference.relativeTolerance,v.reference.refinements].every(n => typeof n === "number") &&
    Array.isArray(v.levels) && v.levels.length <= 3 && v.levels.every(l => record(l) &&
      [l.faces,l.vertices,l.valid,l.excluded].every(n => Number.isSafeInteger(n) && Number(n) >= 0) && typeof l.h === "number" &&
      [l.K,l.H].every(s => s === null || record(s) && [s.meanAbsoluteError,s.maxAbsoluteError,s.rmse].every(n => typeof n === "number") && typeof s.withinTolerance === "boolean"));
  if (evidence.verification !== null && (!validVerification(evidence.verification) || evidence.verification.sourceKey !== value.source.key))
    throw new TypeError("Invalid Mesh numerical verification.");
  if (evidence.benchmarks !== undefined && (!Array.isArray(evidence.benchmarks) || evidence.benchmarks.length > 2 || evidence.benchmarks.some(v => !validVerification(v))))
    throw new TypeError("Invalid Mesh benchmark evidence.");
  if (evidence.publication !== undefined && (!record(evidence.publication) || ![evidence.publication.title,evidence.publication.author,evidence.publication.notes].every(s => typeof s === "string") ||
    typeof evidence.publication.landscape !== "boolean" || !Array.isArray(evidence.publication.sections) || evidence.publication.sections.some(s => !["overview","figures","analysis","comparison","verification"].includes(String(s)))))
    throw new TypeError("Invalid Mesh publication settings.");
  if (evidence.comparison != null && (!record(evidence.comparison) || typeof evidence.comparison.before !== "string" || typeof evidence.comparison.after !== "string" ||
    typeof evidence.comparison.sameLineage !== "boolean" || !Array.isArray(evidence.comparison.rows) || evidence.comparison.rows.length > 512 ||
    evidence.comparison.rows.some(r => !record(r) || typeof r.quantity !== "string" || typeof r.unit !== "string" || ![r.before,r.after,r.delta].every(n => typeof n === "number") || !(r.percent === null || typeof r.percent === "number"))))
    throw new TypeError("Invalid Mesh comparison evidence.");
  const figures = value.evidence.figures;
  if (!Array.isArray(figures) || figures.length > 8 || figures.some(f => !record(f) ||
    typeof f.title !== "string" || typeof f.caption !== "string" || typeof f.id !== "string" || f.sourceKey !== source.key ||
    !["mesh","curvature","defects","viewport"].includes(String(f.kind)) ||
    typeof f.dataUrl !== "string" || !/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(f.dataUrl) ||
    !(f.dataUrl.startsWith("data:image/png;base64,iVBORw0KGgo") || f.dataUrl.startsWith("data:image/jpeg;base64,/9j/"))))
    throw new TypeError("Mesh report figures must be bounded PNG or JPEG images.");
  if (!record(value.evidence.source) || value.evidence.source.key !== value.source.key)
    throw new TypeError("Mesh report evidence belongs to another source generation.");
  return JSON.parse(json) as ProjectMeshReportSnapshot;
}
export function createMeshReportSnapshot(input: Omit<ProjectMeshReportSnapshot, "schema" | "checksum">): ProjectMeshReportSnapshot {
  return parseMeshReportSnapshot({ ...input, schema: "math3d.mesh-report-snapshot/v1",
    checksum: structuralHash({ source: input.source, evidence: input.evidence }) });
}
