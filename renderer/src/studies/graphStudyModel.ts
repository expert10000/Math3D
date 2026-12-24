import {
  analyzeGraph2DCriticalPoints, analyzeGraph2DIntegral, applyGraph2DAuthoring, createEmptyGraph2DDocument,
  createGraph2DDocument, sampleGraph2DDerivativeCurve, sampleGraph2DScene,
  type Graph2DAuthoringAction, type Graph2DPhasePortraitArtifact, type Graph2DTimeOdeArtifact,
} from "@math3d/core";

export type GraphSettings = {
  example: "cubic" | "sine" | "pole" | "corner" | "custom" | "decay" | "spiral";
  coefficient: number; expression: string; min: number; max: number; tolerance: number; seed: number;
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

export function runGraphStudy(settings: GraphSettings) {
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
export type GraphStudyResult = ReturnType<typeof runGraphStudy>;
