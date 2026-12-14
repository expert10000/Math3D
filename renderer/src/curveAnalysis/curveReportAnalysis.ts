import { analyzeCurveDifferentialGeometry, sampleCurveRobust, type AnyCurve } from "@math3d/core";
import type { CanonicalCurveDefinition } from "./contracts";
import { retainedCurveJoinGap } from "./curveScene";

export type ReportVector = { x: number; y: number; z: number };
export type ReportQuantity = "speed" | "curvature" | "signedCurvature" | "torsion";
export type ReportSettings = { samples: number; tolerance: number; regularityTolerance: number; curvatureTolerance: number; derivatives?: "auto" | "numerical" };
export type ReportSample = { t: number; u: number; s: number | null; position: ReportVector | null;
  speed: number | null; curvature: number | null; signedCurvature: number | null; torsion: number | null;
  regularity: string; tangent: ReportVector | null; normal: ReportVector | null; binormal: ReportVector | null;
  bishopNormal: ReportVector | null; bishopBinormal: ReportVector | null; frenetDefined: boolean };
export type ReportDistribution = { quantity: ReportQuantity; label: string; unit: string; valid: number; total: number;
  min: number | null; max: number | null; mean: number | null; minAt: number | null; maxAt: number | null };
export type CurveReportAnalysis = { method: string; settings: ReportSettings; samples: ReportSample[];
  distributions: ReportDistribution[]; length: number | null; chordLength: number | null; lengthCoverage: number;
  joinGap?: NonNullable<ReturnType<typeof retainedCurveJoinGap>>;
  closure: { declaredClosed: boolean; periodic: boolean; gap: number | null; tangentAngle: number | null };
  frames: { frenet: number; bishop: number; fallback: number }; singularities: { t: number; kind: string }[];
  continuity: { basis: string; knots: { t: number; multiplicity: number; order: number }[]; tangentJumpCandidates: number[] };
  inflections: number[]; totalTurningAngle: number | null; turningNumber: number | null; warnings: string[] };
export const DEFAULT_REPORT_SETTINGS: ReportSettings = { samples: 257, tolerance: 0.001, regularityTolerance: 1e-7, curvatureTolerance: 1e-8, derivatives: "auto" };
export const REPORT_QUANTITIES: ReportQuantity[] = ["speed", "curvature", "signedCurvature", "torsion"];
const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const number = (n: number | null | undefined) => finite(n) ? n : null;
const vector = (p: ReportVector | null | undefined) => p && [p.x, p.y, p.z].every(finite) ? { ...p } : null;
const distance = (a: ReportVector, b: ReportVector) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const angle = (a: ReportVector | null, b: ReportVector | null) => a && b
  ? Math.acos(Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y + a.z * b.z))) : null;
export function reportSettings(input: Partial<ReportSettings> = {}): ReportSettings {
  return { samples: Math.max(17, Math.min(2049, Math.round(finite(input.samples) ? input.samples : 257))),
    tolerance: Math.max(1e-10, Math.min(1, finite(input.tolerance) && input.tolerance > 0 ? input.tolerance : .001)),
    regularityTolerance: Math.max(1e-12, Math.min(1, finite(input.regularityTolerance) && input.regularityTolerance > 0 ? input.regularityTolerance : 1e-7)),
    curvatureTolerance: Math.max(1e-12, Math.min(1, finite(input.curvatureTolerance) && input.curvatureTolerance > 0 ? input.curvatureTolerance : 1e-8)), derivatives: input.derivatives === "numerical" ? "numerical" : "auto" };
}
export function analyzeCurveReport(definition: CanonicalCurveDefinition, curve: AnyCurve | null,
  input: Partial<ReportSettings> = {}, polyline: readonly ReportVector[] = []): CurveReportAnalysis {
  const settings = reportSettings(input), span = definition.domain.max - definition.domain.min;
  const joinGap = curve && retainedCurveJoinGap(definition, curve.domain);
  if (curve && settings.derivatives === "numerical") curve = { ...curve, derivative: undefined, secondDerivative: undefined, thirdDerivative: undefined };
  const vertices = [...polyline];
  const closingEdge = definition.domain.closed && vertices.length > 1 && vector(vertices[0]) && vector(vertices.at(-1))
    && distance(vertices[0], vertices.at(-1)!) > 1e-12;
  if (closingEdge) vertices.push({ ...vertices[0] });
  const parameters = Array.from({ length: settings.samples }, (_, i) => definition.domain.min + span * i / (settings.samples - 1));
  const geometric = curve && curve.kind !== "polyline" ? sampleCurveRobust(curve, { mode: "geometric", tolerance: settings.tolerance,
    minimumSamples: 17, maximumSamples: settings.samples, maximumEvaluations: 20000, maxDepth: 14 }) : null;
  parameters.push(...(geometric?.samples.map(s => s.t) ?? []));
  // Include knot locations so singularities and continuity joins are not skipped by a uniform grid.
  parameters.push(...(definition.source.knots ?? []).filter(t => t >= definition.domain.min && t <= definition.domain.max));
  const field = curve && curve.kind !== "polyline" ? analyzeCurveDifferentialGeometry(curve, { parameters,
    method: curve.derivative && curve.secondDerivative ? "analytic" : "numerical", units: definition.units,
    regularityTolerance: settings.regularityTolerance, curvatureTolerance: settings.curvatureTolerance }) : null;
  const rows: ReportSample[] = field ? field.points.map(p => ({ t: p.t, u: p.normalizedParameter, s: null,
    position: vector(p.position), speed: p.regularity === "invalid" ? null : number(p.speed), curvature: p.regularity === "invalid" ? null : number(p.curvature), signedCurvature: p.regularity === "invalid" ? null : number(p.signedCurvature),
    torsion: p.regularity === "invalid" ? null : number(p.torsion), regularity: p.regularity, tangent: vector(p.tangent), normal: vector(p.frenetNormal),
    binormal: vector(p.frenetBinormal), bishopNormal: vector(p.bishopNormal), bishopBinormal: vector(p.bishopBinormal), frenetDefined: p.frenetDefined }))
    : vertices.map((p, i) => ({ t: definition.domain.min + span * i / Math.max(1, vertices.length - 1), u: i / Math.max(1, vertices.length - 1),
      s: null, position: vector(p), speed: null, curvature: null, signedCurvature: null, torsion: null, regularity: vector(p) ? "polyline" : "invalid",
      tangent: null, normal: null, binormal: null, bishopNormal: null, bishopBinormal: null, frenetDefined: false }));
  let chordLength = 0, length = 0, covered = 0;
  rows.forEach((row, i) => {
    const previous = rows[i - 1];
    if (previous?.position && row.position) chordLength += distance(previous.position, row.position);
    if (previous && finite(previous.speed) && finite(row.speed) && previous.position && row.position) {
      length += (previous.speed + row.speed) * (row.t - previous.t) / 2; covered += row.t - previous.t;
    }
    row.s = row.position ? chordLength : null;
  });
  const completePositions = rows.length > 1 && rows.every(row => row.position);
  if (!completePositions || joinGap) rows.forEach(row => { row.s = null; });
  const descriptions: Record<ReportQuantity, [string, string]> = { speed: ["Speed", `${definition.units.position}/${definition.units.parameter}`],
    curvature: ["Curvature κ", `1/${definition.units.position}`], signedCurvature: ["Signed curvature", `1/${definition.units.position}`],
    torsion: ["Torsion τ", `1/${definition.units.position}`] };
  const distributions = REPORT_QUANTITIES.filter(q => q !== "signedCurvature" || definition.dimension === 2).map(quantity => {
    const valid = rows.filter(row => finite(row[quantity]));
    const minimum = valid.reduce<ReportSample | null>((best, row) => !best || row[quantity]! < best[quantity]! ? row : best, null);
    const maximum = valid.reduce<ReportSample | null>((best, row) => !best || row[quantity]! > best[quantity]! ? row : best, null);
    return { quantity, label: descriptions[quantity][0], unit: descriptions[quantity][1], valid: valid.length, total: rows.length,
      min: minimum?.[quantity] ?? null, max: maximum?.[quantity] ?? null, mean: valid.length ? valid.reduce((sum, row) => sum + row[quantity]!, 0) / valid.length : null,
      minAt: minimum?.t ?? null, maxAt: maximum?.t ?? null };
  });
  const first = rows[0], last = rows.at(-1), degree = Number(definition.source.settings?.degree);
  const knots = (definition.representation === "b-spline" || definition.representation === "nurbs") && Number.isInteger(degree)
    ? [...new Set(definition.source.knots)].filter(t => t > definition.domain.min && t < definition.domain.max).map(t => {
      const multiplicity = definition.source.knots!.filter(k => k === t).length; return { t, multiplicity, order: degree - multiplicity };
    }) : [];
  const tangentJumpCandidates = rows.flatMap((row, i) => i && (angle(row.tangent, rows[i - 1].tangent) ?? 0) > Math.PI / 3 ? [row.t] : []);
  const warnings = [...definition.warnings, ...(geometric?.diagnostics.map(d => d.message) ?? []), ...(field?.warnings ?? [])];
  if (!field) warnings.push("Differential quantities and frames are unavailable for this source. Polyline length uses recorded adjacent vertices.");
  if (!field && closingEdge) warnings.push("The closing segment is included according to the source's closed-curve declaration.");
  if (!completePositions) warnings.push("Invalid position samples create gaps; the length is partial and the arc-length axis is unavailable.");
  if (joinGap) warnings.push(joinGap.message);
  if (definition.representation === "nurbs" && definition.source.weights?.some(w => w <= 0)) warnings.push("Knot continuity bounds assume a nonzero rational denominator; nonpositive weights require separate checking.");
  return { method: field ? `Curve Core / ${field.provenance.derivativeSource} derivatives / uniform and geometric sampling / composite trapezoidal speed integral` : "Recorded polyline / chord sum",
    settings, samples: rows, distributions,
    ...(joinGap ? { joinGap, length: null, chordLength: null, lengthCoverage: 0 } : {
      length: field ? (covered > 0 ? length : null) : completePositions ? chordLength : null,
      chordLength, lengthCoverage: field ? covered / span : completePositions ? 1 : 0,
    }),
    closure: { declaredClosed: definition.domain.closed, periodic: definition.domain.periodic,
      gap: first?.position && last?.position ? distance(first.position, last.position) : null, tangentAngle: angle(first?.tangent ?? null, last?.tangent ?? null) },
    frames: { frenet: rows.filter(r => r.frenetDefined).length, bishop: rows.filter(r => r.bishopNormal && r.bishopBinormal).length,
      fallback: field?.points.filter(p => p.bishopFallbackUsed).length ?? 0 },
    singularities: rows.flatMap(r => r.regularity === "zero-speed" || r.regularity === "invalid" ? [{ t: r.t, kind: r.regularity }] : []),
    continuity: { basis: knots.length ? "Knot multiplicity bound C^(degree - multiplicity); conditional on a regular rational denominator. Negative order indicates a possible break."
      : "Sampled tangent changes only; finite sampling does not establish global continuity.", knots, tangentJumpCandidates },
    inflections: field?.inflectionParameters ?? [], totalTurningAngle: number(field?.totalTurningAngle), turningNumber: number(field?.turningNumber), warnings: [...new Set(warnings)] };
}

export type CurveReportReliability = { sourceFingerprint: string; convergence: { samples: number; length: number | null; delta: number | null; coverage: number; curvatureMean: number | null }[];
  tolerance: { tolerance: number; samples: number; length: number; valid: number; warnings: string[] }[]; note: string };
export function curveReportReliability(definition: CanonicalCurveDefinition, curve: AnyCurve | null, settings: ReportSettings, progress?: (completed: number, total: number, phase: string) => void): CurveReportReliability {
  if (!curve || curve.kind === "polyline") throw new Error("Reliability studies require an evaluable curve; resampling a recorded polyline would not provide independent evidence.");
  const joinGap = retainedCurveJoinGap(definition, curve.domain);
  if (joinGap) return { sourceFingerprint: definition.fingerprint, convergence: [], tolerance: [], note: joinGap.message };
  const counts = [65, 129, 257].map(n => Math.min(2049, (n - 1) * Math.max(1, Math.floor((settings.samples - 1) / 256)) + 1));
  const convergence: CurveReportReliability["convergence"] = [];
  for (const samples of counts) {
    progress?.(convergence.length, 6, `Sample-grid study ${convergence.length + 1} of 3`);
    const report = analyzeCurveReport(definition, curve, { ...settings, samples });
    const previous = convergence.at(-1)?.length;
    convergence.push({ samples: report.samples.length, length: report.length,
      delta: report.length != null && previous != null ? report.length - previous : null,
      coverage: report.lengthCoverage, curvatureMean: report.distributions.find(d => d.quantity === "curvature")?.mean ?? null });
  }
  const tolerance = [4, 1, .25].map((scale, index) => {
    progress?.(3 + index, 6, `Tolerance study ${index + 1} of 3`);
    const value = settings.tolerance * scale;
    const sampled = sampleCurveRobust(curve, { mode: "geometric", tolerance: value, minimumSamples: 17, maximumSamples: 2049, maximumEvaluations: 20000, maxDepth: 14 });
    let length = 0;
    sampled.samples.forEach((r, i) => {
      const p = sampled.samples[i - 1];
      if (p && p.valid !== false && r.valid !== false && [p.point.x, p.point.y, r.point.x, r.point.y].every(finite)) {
        const a = { x: p.point.x, y: p.point.y, z: "z" in p.point ? p.point.z : 0 }, b = { x: r.point.x, y: r.point.y, z: "z" in r.point ? r.point.z : 0 };
        if ([a.z, b.z].every(finite)) length += distance(a, b);
      }
    });
    return { tolerance: value, samples: sampled.samples.length, length, valid: sampled.statistics.validSampleCount,
      warnings: sampled.diagnostics.map(d => d.message) };
  });
  progress?.(6, 6, "Reliability study complete");
  return { sourceFingerprint: definition.fingerprint, convergence, tolerance,
    note: "Successive-grid differences and tolerance sensitivity are empirical estimates, not proven error bounds or independent mathematical verification. Extrema and singularities are sampled candidates." };
}
