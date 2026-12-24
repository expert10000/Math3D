import { analyzeCurveDifferentialGeometry, sampleUniform, type AnyCurve } from "@math3d/core";
import type { LinkedProfile } from "./studyProfile";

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

/** A fixed parameter grid keeps exported stations independent of the live probe. */
export function curveStudy(curve: AnyCurve, divisions: number, preset?: string) {
  if (!Number.isInteger(divisions) || divisions < 8 || divisions > 512) throw Error("Choose 8 to 512 intervals.");
  const rows = sampleUniform(curve, divisions + 1);
  const field = analyzeCurveDifferentialGeometry(curve, { parameters: rows.map(p => p.t) });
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
  return { field, samples, singular, length, reference, errors: reference && {
    length: Math.abs(length - reference.length), curvature: maxError("curvature"), torsion: maxError("torsion"),
  } };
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
