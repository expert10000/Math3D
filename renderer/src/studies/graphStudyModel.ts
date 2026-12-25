import {
  analyzeGraph2DCriticalPoints, analyzeGraph2DIntegral, applyGraph2DAuthoring, createEmptyGraph2DDocument,
  createGraph2DDocument, inspectGraph2DFunctionPoint, sampleGraph2DDerivativeCurve, sampleGraph2DScene,
  type Graph2DAuthoringAction, type Graph2DPhasePortraitArtifact, type Graph2DTimeOdeArtifact,
} from "@math3d/core";
import type { StudyProfile } from "./studyProfile";

export type GraphSettings = {
  example: "cubic" | "sine" | "pole" | "corner" | "custom" | "decay" | "spiral";
  coefficient: number; expression: string; min: number; max: number; tolerance: number; seed: number;
  sweepAt?: number;
};
export const plotSize = { width: 800, height: 390 };
const style = { visible: true, color: "#006c89", lineWidth: 2, lineStyle: "solid" as const };
const domain = { min: -4, max: 4, includeMin: true, includeMax: true };

export function graphStudyAction({ example, coefficient: a, expression, seed }: GraphSettings): Graph2DAuthoringAction {
  if (!Number.isFinite(a) || Math.abs(a) > 10 || !Number.isFinite(seed)) throw Error("Invalid model parameters.");
  if (example === "decay") return { type: "create-time-ode", draft: {
    label: "Exponential decay", expression: `-(${a})*x`, seed: { t: 0, x: seed },
    domain: { ...domain, min: 0 }, stateDomain: domain, style,
  } };
  if (example === "spiral") return { type: "create-phase-portrait", draft: {
    label: "Rotating linear field", xDerivative: `-(${a})*x-y`, yDerivative: `x-(${a})*y`,
    domain, yDomain: domain, timeSpan: 6, seeds: [{ x: seed, y: 0 }], style,
  } };
  const text = { cubic: `x^3-(${a})*x`, sine: `sin((${a})*x)`, pole: `1/(x-(${a}))`,
    corner: `abs(x-(${a}))`, custom: expression.trim() }[example];
  return { type: "create", draft: { expression: text, label: ("f(x) = " + text).slice(0, 150).trim(), domain, style } };
}

function analyzeModel(settings: GraphSettings) {
  const action = graphStudyAction(settings);
  const scene = applyGraph2DAuthoring(createEmptyGraph2DDocument("study"), action);
  const isOde = action.type === "create-time-ode", isField = action.type === "create-phase-portrait";
  const viewport = { xMin: isOde ? -.2 : -4, xMax: isOde ? 4.2 : 4, aspect: "free" as const,
    yMin: isOde ? -.25 : isField ? -4 : -8, yMax: isOde ? 3 : isField ? 4 : 8 };
  const document = createGraph2DDocument({ ...scene, stableKey: "study",
    display: { ...scene.display, viewport, sampling: { ...scene.display.sampling, maxSamples: 4096 } } });
  const series = sampleGraph2DScene({ document, viewport, ...plotSize, interaction: false, deterministic: true });
  const { objectId, artifact } = series[0];
  const base = { document, series, objectId, action };
  if (isOde) {
    const ode = artifact as Graph2DTimeOdeArtifact;
    const end = ode.forward?.last;
    const expected = end && settings.seed * Math.exp(-settings.coefficient * end.t);
    return { ...base, kind: "decay" as const, ode, expected,
      error: end && expected != null ? Math.abs(end.x - expected) : null };
  }
  if (isField) return { ...base, kind: "spiral" as const, field: artifact as Graph2DPhasePortraitArtifact };
  const { min, max, tolerance } = settings;
  if (!(domain.min <= min && min < max && max <= domain.max)) throw Error("Select increasing limits inside [−4, 4].");
  const input = { document, objectId, interval: { min, max } };
  const derivative = sampleGraph2DDerivativeCurve(document, objectId, plotSize);
  const critical = analyzeGraph2DCriticalPoints(input);
  const integral = analyzeGraph2DIntegral({ ...input, mode: "signed", tolerance });
  const area = analyzeGraph2DIntegral({ ...input, mode: "absolute", tolerance });
  const gap = artifact.unresolvedIntervals?.find(i => i.min <= max && i.max >= min);
  const knownPole = settings.example === "pole" && min <= settings.coefficient && settings.coefficient <= max;
  // Both adaptive solvers can alias the same oscillations. Withhold a seemingly
  // converged sum wherever the independent plot still flags a sampling gap.
  const restriction = knownPole ? "pole" : gap?.reason ?? (artifact.unresolvedIntervalsTruncated ? "truncated coverage" : null);
  return { ...base, kind: "function" as const, derivative, critical, integral, area,
    restricted: !!restriction, restriction };
}
const finiteOrGap = (n: number | null | undefined) => n != null && Number.isFinite(n) ? n : null;

/** Reuse the interactive analysis for each coefficient, including its pole and coverage checks. */
export function runGraphStudy(settings: GraphSettings) {
  const result = analyzeModel(settings);
  if (result.kind !== "function") return result;
  const x = settings.sweepAt;
  if (x != null && (!Number.isFinite(x) || x < domain.min || x > domain.max)) throw Error("Select a probe in [-4, 4].");
  const sweep = x == null || settings.example === "custom" ? null : Array.from({ length: 13 }, (_, i) => {
    const coefficient = (i - 6) / 2;
    const row = coefficient === settings.coefficient ? result : analyzeModel({ ...settings, coefficient });
    if (row.kind !== "function") throw Error("A function is required.");
    const probe = inspectGraph2DFunctionPoint(row.document, row.objectId, x);
    const atBreak = (settings.example === "pole" || settings.example === "corner") && x === coefficient;
    return { coefficient, value: atBreak && settings.example === "pole" ? null : finiteOrGap(probe?.value),
      slope: atBreak ? null : finiteOrGap(probe?.differential?.slope),
      signed: !row.restricted && row.integral.status === "complete" ? finiteOrGap(row.integral.value) : null,
      absolute: !row.restricted && row.area.status === "complete" ? finiteOrGap(row.area.value) : null,
      restriction: row.restriction, criticalStatus: row.critical.status, candidates: row.critical.candidates.length };
  });
  return { ...result, sweep };
}
export type GraphStudyResult = ReturnType<typeof runGraphStudy>;
export type SweepMeasure = "value" | "slope" | "signed" | "absolute";
export function parameterProfile(settings: GraphSettings,
  samples: NonNullable<Extract<GraphStudyResult, { kind: "function" }>["sweep"]>, measure: SweepMeasure): StudyProfile {
  const at = measure === "value" || measure === "slope" ? "x = " + settings.sweepAt : "[" + settings.min + ", " + settings.max + "]";
  const name = { value: "f", slope: "df/dx", signed: "Signed integral", absolute: "Absolute area" }[measure];
  return { axis: "Coefficient a", unit: measure === "value" ? "y" : measure === "slope" ? "y/x" : "y·x",
    x: samples.map(row => row.coefficient), series: [{
      label: settings.example + " · " + name + " at " + at, values: samples.map(row => row[measure]),
      color: "#066d76", pointsOnly: settings.example === "pole" || (settings.example === "corner" && measure === "slope"),
    }] };
}
