import { analyzeCurveDifferentialGeometry, curveSamplingBounds, type AnyCurve } from "@math3d/core";
import type { CanonicalCurveDefinition } from "../curveAnalysis/contracts";
import { createCurveMeshRecord, createDerivedCurveMesh, curveMeshToSurfaceMesh, type CurveMeshSettings } from "../curveAnalysis/curveMesh";
import type { LinkedProfile } from "./studyProfile";

export function buildGuidedCurveSweep(curve: AnyCurve, definition: CanonicalCurveDefinition, settings: Partial<CurveMeshSettings>) {
  const payload = createDerivedCurveMesh({ definition, curve, state: "frozen-snapshot", settings });
  const record = createCurveMeshRecord(payload, `${curve.name} ${settings.outputMode === "ribbon" ? "ribbon" : "tube"}`);
  return { mesh: curveMeshToSurfaceMesh(record, "snapshot"), payload };
}

/** A section is a chain of measured chords. Its vertex turning angles are
 * discrete observations and do not imply a differentiable interpolant. */
export function recordedStations(vertices: readonly (readonly number[])[], closed: boolean) {
  if (vertices.length < 2 || vertices.length > 10000) throw Error("Choose a path with 2 to 10,000 points.");
  const points = vertices.map(([x, y, z = 0]) => ({ x, y, z }));
  let total = 0;
  const distances = [0];
  const edges = points.slice(1).map((b, i) => {
    const a = points[i], x = b.x - a.x, y = b.y - a.y, z = b.z - a.z;
    const length = Math.hypot(x, y, z);
    total += length;
    distances.push(total);
    return length ? { x: x / length, y: y / length, z: z / length } : null;
  });
  if (!(total > 0) || !Number.isFinite(total)) throw Error("The path has no finite positive length.");
  const turns = points.map((_, i) => {
    const a = i ? edges[i - 1] : closed ? edges.at(-1) : null;
    const b = i < edges.length ? edges[i] : closed ? edges[0] : null;
    if (!a || !b) return null;
    const cross = Math.hypot(a.y*b.z - a.z*b.y, a.z*b.x - a.x*b.z, a.x*b.y - a.y*b.x);
    return Math.atan2(cross, a.x*b.x + a.y*b.y + a.z*b.z) * 180 / Math.PI;
  });
  return { points, distances, turns, total, fractions: distances.map(s => s / total) };
}

/** Read a physical station along the stored chords without snapping to a vertex. */
export function recordedChordProbe(path: ReturnType<typeof recordedStations>, fraction: number) {
  if (!Number.isFinite(fraction)) throw Error("Choose a finite path fraction.");
  const distance = Math.min(1, Math.max(0, fraction)) * path.total;
  const right = path.distances.findIndex((value, i) => i > 0 && value >= distance);
  const left = right - 1;
  const a = path.points[left], b = path.points[right];
  const length = path.distances[right] - path.distances[left];
  const u = length > 0 ? (distance - path.distances[left]) / length : 0;
  return { distance, point: { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u } };
}

/** A fixed parameter grid keeps exported stations independent of the live probe. */
export function curveStudy(curve: AnyCurve, divisions: number, preset?: string) {
  if (!Number.isInteger(divisions) || divisions < 8 || divisions > 512) throw Error("Choose 8 to 512 intervals.");
  const { tMin, tMax } = curveSamplingBounds(curve.domain);
  const parameters = Array.from({ length: divisions + 1 }, (_, i) =>
    i === divisions ? tMax : tMin + i * ((tMax - tMin) / divisions));
  // The differential evaluator contains per-station failures and preserves their gaps.
  const field = analyzeCurveDifferentialGeometry(curve, { parameters });
  if (!field.points.length) throw Error("No evaluable curve stations.");
  const singular: number[] = [];
  const samples = field.points.map((point, i) => {
    if (point.regularity !== "regular") singular.push(i);
    return point.position;
  });
  // The two built-in presets have unit radius and axial rise p per radian.
  const p = preset === "circle2d" ? 0 : preset === "helix3d" ? .2 : null;
  const reference = p === null ? null : {
    length: (curve.domain.tMax - curve.domain.tMin) * Math.hypot(1, p),
    curvature: 1 / (1 + p * p), torsion: p / (1 + p * p),
  };
  const maxError = (key: "curvature" | "torsion") => {
    if (!reference) return null;
    const errors = field.points.flatMap(point => {
      const value = point[key];
      return value == null || !Number.isFinite(value) ? [] : [Math.abs(value - reference[key])];
    });
    return errors.length ? Math.max(...errors) : null;
  };
  const length = field.points.at(-1)!.arcLength;
  const completeLength = samples.every(p => [p.x, p.y, p.z].every(Number.isFinite));
  return { field, samples, singular, length, completeLength, reference, errors: reference && {
    length: Math.abs(length - reference.length), curvature: maxError("curvature"), torsion: maxError("torsion"),
  } };
}

/** Probe an explicit parameter without inserting a row into the archived station grid. */
export function curveStudyProbe(curve: AnyCurve, normalized: number) {
  if (!Number.isFinite(normalized) || normalized < 0 || normalized > 1) return null;
  const { tMin, tMax } = curve.domain;
  const parameter = normalized === 1 ? tMax : tMin + (tMax - tMin) * normalized;
  return analyzeCurveDifferentialGeometry(curve, { parameters: [parameter] }).points[0] ?? null;
}

export function curveProfile(result: ReturnType<typeof curveStudy>, revisionKey: string, unit: string): LinkedProfile {
  const points = result.field.points;
  return {
    source: "Curves", revisionKey, initial: null, locations: points.map(p => p.normalizedParameter),
    axis: "s (" + unit + ")", unit: "1/" + unit, x: points.map(p => p.arcLength),
    series: [
      { label: "Curvature κ", color: "#00776d", values: points.map(p => p.regularity === "regular" ? p.curvature : null) },
      { label: "Torsion τ", color: "#ad501b", values: points.map(p => p.frenetDefined ? p.torsion : null) },
    ],
  };
}

/** Trapezoids on the sampled arc-length grid. A missing interval invalidates the prefix beyond it. */
export function integratedCurveProfile(result: ReturnType<typeof curveStudy>, revisionKey: string, unit: string): LinkedProfile {
  const profile = curveProfile(result, revisionKey, unit);
  return { ...profile, unit: "rad", series: profile.series.map((line, column) => {
    let sum: number | null = 0;
    const values = line.values.map((value, i) => {
      const ds = i ? profile.x[i] - profile.x[i - 1] : 0;
      const previous = i ? line.values[i - 1] : value;
      if (sum == null || previous == null || value == null || !Number.isFinite(ds) || ds < 0 ||
          !Number.isFinite(previous) || !Number.isFinite(value)) return sum = null;
      sum += ds * (previous + value) / 2;
      if (!Number.isFinite(sum)) return sum = null;
      return sum;
    });
    return { ...line, label: column ? "Signed torsion integral" : "Total curvature", values };
  }) };
}

type Axis = { x: number; y: number; z: number };
export function frameQuality(frame?: { tangent?: Axis | null; normal?: Axis | null; binormal?: Axis | null }) {
  if (!frame?.tangent || !frame.normal || !frame.binormal) return null;
  const { tangent: t, normal: n, binormal: b } = frame;
  const dot = (a: Axis, v: Axis) => a.x * v.x + a.y * v.y + a.z * v.z;
  const residual = Math.max(...[dot(t,t) - 1, dot(n,n) - 1, dot(b,b) - 1, dot(t,n), dot(t,b), dot(n,b)].map(Math.abs));
  const determinant = dot(b, { x: t.y*n.z - t.z*n.y, y: t.z*n.x - t.x*n.z, z: t.x*n.y - t.y*n.x });
  return Number.isFinite(residual) && Number.isFinite(determinant) ? { residual, determinant } : null;
}
