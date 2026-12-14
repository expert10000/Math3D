import { structuralHash, type CanonicalJsonValue } from "@math3d/core";
import type { CanonicalCurveDefinition } from "./contracts";
import type { CurveReportEntry } from "./curveReport";
import type { CurveReportAnalysis, CurveReportReliability, ReportQuantity } from "./curveReportAnalysis";
import { qualifyCurveResult } from "./resultQualification";
import { parseWorkflowEvidence, type CurveWorkflowEvidence } from "./curveWorkflowEvidence";

export type CurvePublication = { title: string; author: string; notes: string; landscape: boolean;
  chartAxis?: "parameter" | "arc-length"; chartQuantity?: ReportQuantity; extrema?: boolean; probeIndex?: number };
export type CurveReportSnapshot = { schema: "math3d.curve-report/v1"; id: string; name: string; createdAt: number;
  definition: CanonicalCurveDefinition; analysis: CurveReportAnalysis; results: CurveReportEntry[];
  reliability: CurveReportReliability | null; viewerImage: string | null; publication: CurvePublication; checksum: string;
  comparison?: CurveReportComparison | null; workflows?: CurveWorkflowEvidence[] };
const json = (value: unknown) => JSON.parse(JSON.stringify(value)) as CanonicalJsonValue;
const record = (value: unknown): value is Record<string, any> => !!value && typeof value === "object" && !Array.isArray(value);
const finite = (value: unknown) => typeof value === "number" && Number.isFinite(value);
const nullable = (value: unknown) => value === null || finite(value);
const vec = (value: unknown) => value === null || record(value) && [value.x, value.y, value.z].every(finite);
export const MAX_CURVE_REPORT_SNAPSHOTS = 12;
export function parseCurveReportSnapshot(value: unknown): CurveReportSnapshot {
  if (!record(value) || value.schema !== "math3d.curve-report/v1" || typeof value.id !== "string" || !/^[\w:-]{1,160}$/.test(value.id)
    || typeof value.name !== "string" || !value.name.trim() || value.name.length > 160 || !finite(value.createdAt)
    || !record(value.definition) || !record(value.definition.identity) || !record(value.analysis) || !record(value.publication))
    throw new TypeError("Invalid Curve report snapshot.");
  if (new TextEncoder().encode(JSON.stringify(value)).length > 2 * 1024 * 1024) throw new RangeError("A Curve snapshot must fit in 2 MiB. Reduce the sample count or omit the viewer image.");
  const { checksum, ...body } = value;
  if (typeof checksum !== "string" || checksum !== structuralHash(json(body))) throw new TypeError("Curve report checksum mismatch.");
  if(value.workflows!==undefined){if(!Array.isArray(value.workflows)||value.workflows.length>64)throw new TypeError("Invalid retained workflow studies.");value.workflows.forEach(parseWorkflowEvidence);}
  const d = value.definition, a = value.analysis;
  if (d.version !== 1 || typeof d.fingerprint !== "string" || ![d.identity.curveId, d.identity.label, d.identity.key].every(v => typeof v === "string")
    || !Number.isSafeInteger(d.identity.curveRevision) || !record(d.domain) || ![d.domain.min, d.domain.max].every(finite) || d.domain.max <= d.domain.min
    || ![2, 3].includes(d.dimension) || !record(d.source) || !record(d.units) || ![d.units.position,d.units.parameter].every(v => typeof v === "string")
    || !Array.isArray(d.warnings) || !d.warnings.every(v => typeof v === "string") || !Array.isArray(d.dependencies)
    || !record(d.derivatives) || !record(d.orientation) || !record(d.sampling)
    || d.dependencies.some((v: unknown) => !record(v) || ![v.module,v.objectId,v.revision,v.relation].every(s => typeof s === "string"))) throw new TypeError("Invalid Curve snapshot source.");
  if (!Array.isArray(a.samples) || a.samples.length > 8192 || !record(a.settings) || ![a.settings.samples,a.settings.tolerance,a.settings.regularityTolerance,a.settings.curvatureTolerance].every(finite)
    || a.settings.derivatives !== undefined && !["auto","numerical"].includes(a.settings.derivatives)
    || typeof a.method !== "string" || !Array.isArray(a.distributions) || a.distributions.length > 4 || !Array.isArray(a.warnings)
    || ![a.length,a.chordLength,a.lengthCoverage].every(nullable) || !record(a.closure) || !record(a.frames)
    || !Array.isArray(a.singularities) || !Array.isArray(a.inflections) || !record(a.continuity)
    || !a.warnings.every((w: unknown) => typeof w === "string") || !a.inflections.every(finite)
    || ![a.closure.gap,a.closure.tangentAngle,a.totalTurningAngle,a.turningNumber].every(nullable)
    || ![a.closure.declaredClosed,a.closure.periodic].every(v => typeof v === "boolean")
    || ![a.frames.frenet,a.frames.bishop,a.frames.fallback].every(n => Number.isSafeInteger(n) && n >= 0)
    || a.singularities.some((s:unknown) => !record(s) || !finite(s.t) || typeof s.kind !== "string")
    || typeof a.continuity.basis !== "string" || !Array.isArray(a.continuity.knots) || !Array.isArray(a.continuity.tangentJumpCandidates)
    || !a.continuity.tangentJumpCandidates.every(finite) || a.continuity.knots.some((k:unknown) => !record(k) || ![k.t,k.multiplicity,k.order].every(finite))) throw new TypeError("Invalid Curve snapshot analysis.");
  if (a.joinGap !== undefined && (!record(a.joinGap) || !nullable(a.joinGap.gap) || !finite(a.joinGap.tolerance)
    || typeof a.joinGap.message !== "string" || a.length !== null || a.chordLength !== null || a.lengthCoverage !== 0))
    throw new TypeError("Invalid retained Curve join-gap evidence.");
  if (a.samples.some((s: unknown) => !record(s) || ![s.t,s.u].every(finite) || ![s.s,s.speed,s.curvature,s.signedCurvature,s.torsion].every(nullable)
    || ![s.position,s.tangent,s.normal,s.binormal,s.bishopNormal,s.bishopBinormal].every(vec) || typeof s.regularity !== "string" || typeof s.frenetDefined !== "boolean")
    || a.joinGap !== undefined && a.samples.some((s: { s: number | null }) => s.s !== null)
    || a.distributions.some((s: unknown) => !record(s) || !["speed","curvature","signedCurvature","torsion"].includes(s.quantity)
      || ![s.min,s.max,s.mean,s.minAt,s.maxAt].every(nullable) || ![s.valid,s.total].every(finite) || typeof s.label !== "string" || typeof s.unit !== "string"))
    throw new TypeError("Invalid Curve snapshot samples.");
  if (a.samples.some((s: { t: number; u: number }, i: number) => s.u < 0 || s.u > 1 || i > 0 && s.t <= a.samples[i - 1].t)) throw new TypeError("Curve snapshot samples must be ordered in parameter space.");
  if (!Array.isArray(value.results) || value.results.length > 128 || value.results.some((e: unknown) => !record(e) || typeof e.key !== "string"
    || typeof e.label !== "string" || !record(e.identity) || e.identity.curveId !== d.identity.curveId || (e.card !== null && (!record(e.card)
      || !Array.isArray(e.card.dependencies) || !Array.isArray(e.card.warnings) || typeof e.card.method !== "string" || !record(e.card.identity)))))
    throw new TypeError("Invalid retained Curve results.");
  for (const entry of value.results) {
    const c=entry.card;if(!c)continue;
    if (![c.label,c.kind,c.variant,c.backend,c.method,c.valueUnit,c.state,c.resultKey].every(s=>typeof s==="string")
      || ![c.updatedAt,c.createdAt,c.resultVersion].every(finite) || !c.warnings.every((s:unknown)=>typeof s==="string")
      || c.dependencies.some((v:unknown)=>!record(v)||typeof v.state!=="string"||typeof v.kind!=="string")
      || c.statistics!==null&&(!record(c.statistics)||![c.statistics.minimum,c.statistics.maximum,c.statistics.mean].every(nullable)||![c.statistics.validCount,c.statistics.sampleCount].every(finite))
      || c.series!==null&&(!record(c.series)||!Array.isArray(c.series.parameter)||c.series.parameter.length>8192||!c.series.parameter.every(finite)
        ||!Array.isArray(c.series.value)||c.series.value.length!==c.series.parameter.length||!c.series.value.every(finite)
        ||!Array.isArray(c.series.valid)||c.series.valid.length!==c.series.parameter.length||!c.series.valid.every((v:unknown)=>typeof v==="boolean")))
      throw new TypeError("Invalid retained Curve result values.");
  }
  if (value.viewerImage !== null && (typeof value.viewerImage !== "string" || !/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]*$/.test(value.viewerImage)))
    throw new TypeError("The Curve report image must be a PNG capture.");
  if (![value.publication.title,value.publication.author,value.publication.notes].every(v => typeof v === "string") || typeof value.publication.landscape !== "boolean")
    throw new TypeError("Invalid Curve publication settings.");
  if (value.publication.chartAxis!==undefined&&!['parameter','arc-length'].includes(value.publication.chartAxis)
    || value.publication.chartQuantity!==undefined&&!['speed','curvature','signedCurvature','torsion'].includes(value.publication.chartQuantity)
    || value.publication.extrema!==undefined&&typeof value.publication.extrema!=="boolean"
    || value.publication.probeIndex!==undefined&&(!Number.isSafeInteger(value.publication.probeIndex)||value.publication.probeIndex<0||value.publication.probeIndex>=Math.max(1,a.samples.length)))
    throw new TypeError("Invalid Curve chart settings.");
  if (value.reliability !== null && (!record(value.reliability) || value.reliability.sourceFingerprint !== d.fingerprint
    || !Array.isArray(value.reliability.convergence) || value.reliability.convergence.length > 3 || !Array.isArray(value.reliability.tolerance)
    || value.reliability.tolerance.length > 3 || typeof value.reliability.note !== "string")) throw new TypeError("Invalid Curve reliability evidence.");
  if(value.reliability && (value.reliability.convergence.some((r:unknown)=>!record(r)||![r.samples,r.coverage].every(finite)||![r.length,r.delta,r.curvatureMean].every(nullable))
    ||value.reliability.tolerance.some((r:unknown)=>!record(r)||![r.tolerance,r.samples,r.length,r.valid].every(finite)||!Array.isArray(r.warnings)||!r.warnings.every((w:unknown)=>typeof w==="string"))))
    throw new TypeError("Invalid Curve reliability measurements.");
  if(value.comparison!=null&&(!record(value.comparison)||typeof value.comparison.compatible!=="boolean"||![value.comparison.before,value.comparison.after,value.comparison.reason].every(v=>typeof v==="string")
    ||!Array.isArray(value.comparison.rows)||value.comparison.rows.length>64||value.comparison.rows.some((r:unknown)=>!record(r)||typeof r.quantity!=="string"||typeof r.unit!=="string"||![r.before,r.after,r.delta].every(nullable))
    ||!Array.isArray(value.comparison.series)||value.comparison.series.length>4||value.comparison.series.some((s:unknown)=>!record(s)||typeof s.quantity!=="string"||![s.rms,s.maxAbsolute].every(nullable)
      ||!Array.isArray(s.samples)||s.samples.length>129||s.samples.some((r:unknown)=>!record(r)||![r.t,r.before,r.after,r.delta].every(finite)))))
    throw new TypeError("Invalid Curve comparison evidence.");
  return json(value) as unknown as CurveReportSnapshot;
}
export function createCurveReportSnapshot(input: Omit<CurveReportSnapshot, "schema" | "checksum">): CurveReportSnapshot {
  const results = input.results.map(entry => {
    const card = entry.card;
    if (!card) return entry;
    const canPublish = qualifyCurveResult(card, input.definition).canPublish;
    return { ...entry, card: { ...card, statistics: canPublish ? card.statistics : null, uncertainty: canPublish ? card.uncertainty : null,
      series: canPublish && card.series ? { parameter: card.series.parameter.map(t => Number.isFinite(t) ? t : 0),
        value: card.series.value.map(v => Number.isFinite(v) ? v : 0), valid: card.series.value.map((v, i) =>
          Number.isFinite(v) && Number.isFinite(card.series!.parameter[i]) && (card.series!.valid?.[i] ?? true)) } : null } };
  });
  const { checksum: _checksum, schema: _schema, ...fields } = input as CurveReportSnapshot;
  const body = json({ ...fields, results, schema: "math3d.curve-report/v1" }) as Record<string, CanonicalJsonValue>;
  return parseCurveReportSnapshot({ ...body, checksum: structuralHash(body) });
}

export type CurveReportComparison = { compatible: boolean; reason: string; before: string; after: string;
  rows: { quantity: string; before: number | null; after: number | null; delta: number | null; unit: string }[];
  series: { quantity: ReportQuantity; samples: { t: number; before: number; after: number; delta: number }[]; rms: number | null; maxAbsolute: number | null }[] };
export function compareCurveReportSnapshots(before: CurveReportSnapshot, after: CurveReportSnapshot): CurveReportComparison {
  const a = before.definition, b = after.definition;
  const compatible = a.identity.curveId === b.identity.curveId && a.dimension === b.dimension && a.units.position === b.units.position
    && a.units.parameter === b.units.parameter && a.domain.parameter === b.domain.parameter && a.coordinateSystem === b.coordinateSystem;
  const min = Math.max(a.domain.min, b.domain.min), max = Math.min(a.domain.max, b.domain.max);
  const result: CurveReportComparison = { compatible: compatible && max > min,
    reason: !compatible ? "Comparisons require the same Curve lineage, dimension, coordinate system and units. No implicit unit conversion is performed."
      : max <= min ? "The parameter domains do not overlap." : "Series are aligned on the shared parameter domain using linear interpolation between adjacent valid samples; invalid gaps are excluded.",
    before: before.name, after: after.name, rows: [], series: [] };
  if (!result.compatible) return result;
  const add = (quantity: string, x: number | null, y: number | null, unit: string) => result.rows.push({ quantity, before: x, after: y, delta: x != null && y != null ? y - x : null, unit });
  if (a.domain.min === b.domain.min && a.domain.max === b.domain.max && before.analysis.lengthCoverage >= .999999 && after.analysis.lengthCoverage >= .999999)
    add("Length", before.analysis.length, after.analysis.length, b.units.position);
  const interpolate = (snapshot: CurveReportSnapshot, quantity: ReportQuantity, t: number): number | null => {
    const rows = snapshot.analysis.samples;
    let lo = 0, hi = rows.length - 1;
    while (lo < hi) { const mid = Math.floor((lo + hi) / 2); if (rows[mid].t < t) lo = mid + 1; else hi = mid; }
    const right = rows[lo]; if (!right) return null;
    if (Math.abs(right.t - t) < 1e-12) return right[quantity];
    const left = rows[lo - 1];
    return left && left[quantity] != null && right[quantity] != null && t >= left.t && t <= right.t
      ? left[quantity]! + (right[quantity]! - left[quantity]!) * (t - left.t) / (right.t - left.t) : null;
  };
  for (const distribution of after.analysis.distributions) {
    const quantity = distribution.quantity, samples = Array.from({ length: 129 }, (_, i) => min + (max - min) * i / 128).flatMap(t => {
      const x = interpolate(before, quantity, t), y = interpolate(after, quantity, t);
      return x != null && y != null ? [{ t, before: x, after: y, delta: y - x }] : [];
    });
    result.series.push({ quantity, samples, rms: samples.length ? Math.sqrt(samples.reduce((sum, r) => sum + r.delta ** 2, 0) / samples.length) : null,
      maxAbsolute: samples.length ? Math.max(...samples.map(r => Math.abs(r.delta))) : null });
    add(`${distribution.label} mean on overlap`, samples.length ? samples.reduce((s, r) => s + r.before, 0) / samples.length : null,
      samples.length ? samples.reduce((s, r) => s + r.after, 0) / samples.length : null, distribution.unit);
  }
  return result;
}
