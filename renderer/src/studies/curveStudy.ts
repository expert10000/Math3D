import { analyzeCurveDifferentialGeometry, sampleUniform, type AnyCurve } from "@math3d/core";
import type { LinkedProfile } from "./studyProfile";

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
