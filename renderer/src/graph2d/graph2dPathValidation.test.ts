import { describe, expect, it } from "vitest";
import { applyGraph2DAuthoring, createEmptyGraph2DDocument, createGraph2DDocument,
  createGraph2DPublication, renderGraph2DPublicationCSV, renderGraph2DPublicationReport,
  sampleGraph2DParametric, sampleGraph2DPolar, sampleGraph2DPath,
  type Graph2DSamplingArtifact } from "@math3d/core";

const viewport = { xMin: -2, xMax: 2, yMin: -2, yMax: 2, aspect: "free" as const };
const size = { width: 1000, height: 600 };
const policy = { maxSamples: 12000, maxDepth: 12, tolerancePx: .75 };
function circle(turns: number, polar = false, narrowed = false) {
  const domain = { min: 0, max: narrowed ? 2 * Math.PI / turns : 2 * Math.PI,
    includeMin: true, includeMax: true };
  const style = { color: "#2563eb", lineWidth: 2, lineStyle: "solid" as const, visible: true };
  const scene = applyGraph2DAuthoring(createEmptyGraph2DDocument("path-validation"), polar ? {
    type: "create-polar", draft: { label: "Repeated polar circle", rExpression: "1",
      domain: { ...domain, max: narrowed ? 2 * Math.PI : turns * 2 * Math.PI }, style },
  } : { type: "create-parametric", draft: { label: "Repeated circle",
    xExpression: `cos(${turns}*t)`, yExpression: `sin(${turns}*t)`, domain, style } });
  return createGraph2DDocument({ source: scene.source, display: { ...scene.display, viewport, sampling: policy },
    selection: scene.selection, stableKey: "path-validation" });
}
function sample(turns: number, maxSamples = 12000, polar = false, narrowed = false) {
  const object = circle(turns, polar, narrowed).source.objects[0]!;
  const request = { viewport, ...size, policy: { ...policy, maxSamples } };
  if (object.kind === "parametric") return sampleGraph2DParametric({ ...request, object });
  if (object.kind === "polar") return sampleGraph2DPolar({ ...request, object });
  throw new Error("Expected path");
}
function fullCircle(artifact: Graph2DSamplingArtifact) {
  const points = artifact.segments.flatMap(s => s.points);
  for (const axis of ["x", "y"] as const) {
    expect(Math.min(...points.map(p => p[axis]))).toBeLessThan(-.99);
    expect(Math.max(...points.map(p => p[axis]))).toBeGreaterThan(.99);
  }
}

describe("bounded nonuniform path validation", () => {
  for (const polar of [false, true]) for (const budget of [4096, 12000]) {
    it(`${polar ? "polar" : "parametric"}: 128 turns cannot collapse as converged with ${budget} evaluations`, () => {
      const artifact = sample(128, budget, polar);
      expect(artifact.samplesEvaluated).toBeLessThanOrEqual(budget);
      if (artifact.converged) fullCircle(artifact);
      else expect(artifact.diagnostics).toContainEqual(expect.objectContaining({ code: "unresolved-cell" }));
      // Even if only a resolved prefix fits, it must trace the circle, not a dot.
      if (artifact.segments.length) fullCircle(artifact);
    });
    it(`${polar ? "polar" : "parametric"}: ordinary and narrowed circles remain inspectable with ${budget} evaluations`, () => {
      for (const artifact of [sample(1, budget, polar), sample(128, budget, polar, true)]) {
        expect(artifact.converged).toBe(true);
        fullCircle(artifact);
        const parameters = artifact.segments.flatMap(s => s.points.map(p => p.parameter!));
        expect(parameters.every((t, i) => i === 0 || t >= parameters[i - 1]!)).toBe(true);
      }
    });
  }
  it("detects loops hidden from all dyadic validation locations", () => {
    const artifact = sample(512, 4096);
    expect(artifact.samplesEvaluated).toBeLessThanOrEqual(4096);
    if (artifact.converged) fullCircle(artifact);
    else expect(artifact.diagnostics.some(d => d.code === "unresolved-cell")).toBe(true);
  });
  it("retains an undefined off-lattice observation as a gap throughout refinement", () => {
    const hole = ((3 - Math.sqrt(5)) / 2) / 64;
    const artifact = sampleGraph2DPath({ ...size, viewport, policy,
      domain: { min: 0, max: 1, includeMin: true, includeMax: true },
      evaluate: t => t === hole ? null : { x: t, y: 0, parameter: t } });
    expect(artifact.converged).toBe(false);
    expect(artifact.diagnostics).toContainEqual(expect.objectContaining({ code: "invalid-sample" }));
    expect(artifact.segments.length).toBeGreaterThan(0);
    for (const segment of artifact.segments) for (let i = 1; i < segment.points.length; i++)
      expect(segment.points[i - 1]!.parameter! < hole && segment.points[i]!.parameter! > hole).toBe(false);
  });
  it("withholds unresolved cells at depth, sample and deadline limits", () => {
    const request = { ...size, viewport, policy, domain: { min: 0, max: 1, includeMin: true, includeMax: true },
      evaluate: (t: number) => ({ x: Math.cos(256 * Math.PI * t), y: Math.sin(256 * Math.PI * t), parameter: t }) };
    for (const [extra, code] of [
      [{ policy: { ...policy, maxDepth: 1, tolerancePx: .001 } }, "depth-limit"],
      [{ policy: { ...policy, maxSamples: 32 } }, "sample-limit"],
      [{ deadlineMs: Date.now() - 1 }, "deadline"],
    ] as const) {
      const artifact = sampleGraph2DPath({ ...request, ...extra });
      expect(artifact.converged).toBe(false);
      expect(artifact.diagnostics).toContainEqual(expect.objectContaining({ code }));
      expect(artifact.diagnostics).toContainEqual(expect.objectContaining({ code: "unresolved-cell" }));
      if (code === "deadline") expect(artifact.segments).toEqual([]);
    }
  });
  it("publishes deterministic incomplete state, retained gaps and diagnostics in evidence", () => {
    const document = circle(128);
    const a = createGraph2DPublication({ document, size, deterministic: true });
    const b = createGraph2DPublication({ document, size, deterministic: true });
    expect(a.series).toEqual(b.series);
    expect(a.metadata.objects[0]!.converged).toBe(false);
    expect(a.metadata.objects[0]!.samplesEvaluated).toBeLessThanOrEqual(4096);
    expect(a.metadata.warnings.join(" ")).toContain("Sampling is incomplete");
    expect(renderGraph2DPublicationCSV(a)).toContain('"incomplete"');
    expect(renderGraph2DPublicationReport(a)).toContain("unresolved-cell");
    expect(renderGraph2DPublicationReport(a)).toContain("Incomplete");
    expect(a.series[0]!.artifact).toMatchObject({ diagnostics: a.metadata.objects[0]!.diagnostics });
  });
});
