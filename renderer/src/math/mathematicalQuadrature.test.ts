import { describe, expect, it } from "vitest";
import { parseMathematicalExpression, integrateMathematicalNumeric, type MathematicalQuadratureSettings,
  type MathematicalQuadratureRequest, type MathematicalQuadratureControl } from "@math3d/core";
const ast = (source: string, ids = ["x"]) => {
  const p = parseMathematicalExpression(source, ids.map(id => ({ id, name: id })));
  if (!p.ok) throw Error(p.diagnostic.message);
  return p.ast;
};
const run = (source: string, settings: Partial<MathematicalQuadratureSettings> = {}, extra: Partial<MathematicalQuadratureRequest> = {}, control?: MathematicalQuadratureControl) =>
  integrateMathematicalNumeric({ expression: ast(source), variableId: "x", settings: { method: "adaptive-simpson", lower: 0, upper: 1, ...settings }, ...extra }, control);
describe("MK-C03 native quadrature", () => {
  it.each(["trapezoid", "simpson", "adaptive-simpson"] as const)("%s integrates x² and sin within 1e-8", method => {
    for (const [source, upper, expected] of [["x^2", 1, 1/3], ["sin(x)", Math.PI, 2]] as const) {
      const r = run(source, { method, upper });
      expect(r.status).toBe("converged"); expect(Math.abs(r.value! - expected)).toBeLessThanOrEqual(1e-8);
      expect(r.errorEstimate).toBeLessThanOrEqual(1e-8); expect(r.exact).toBe(false);
    }
  });
  const oscillatory = "cos(32*pi*x)";
  // The exact integral is zero. With four initial panels, the dyadic
  // samples used for the first error estimate all hit maxima of the cosine.
  // Remove .fails when the implementation stops reporting false convergence.
  for (const method of ["trapezoid", "simpson", "adaptive-simpson"] as const) {
    it.fails(`${method} does not accept an aliased integral as converged`, () => {
      const r = run(oscillatory, { method, initialPanels: 4, absoluteTolerance: 1e-8, relativeTolerance: 0 });
      const falseConvergence = r.status === "converged" && (r.value === null || Math.abs(r.value) > 1e-8);
      expect(falseConvergence).toBe(false);
    });
  }
  it("integrates the same oscillatory fixture with a non-aliasing Simpson grid", () => {
    const r = run(oscillatory, { method: "simpson", initialPanels: 6, absoluteTolerance: 1e-8, relativeTolerance: 0 });
    expect(r.status).toBe("converged");
    expect(r.value).toBeCloseTo(0, 8);
  });
  it("uses B05 exact polynomial reference with orientation", () => {
    const r = run("x^2", { lower: 1, upper: 0 });
    expect(r.value).toBeCloseTo(-1/3, 12); expect(r.orientation).toBe(-1);
    expect(r.exactComparison).toMatchObject({ value: { kind: "rational", numerator: "-1", denominator: "3" }, endpointPolicy: "exact-binary64" });
    expect(run("sin(x)").exactComparison).toBeNull();
    expect(run("decimal(0.5)*x").exactComparison).toBeNull();
    expect(run("x^2", { lower: .5, upper: 1 }).exactComparison?.value).toMatchObject({ numerator: "7", denominator: "24" });
  });
  it("preserves signed contributions and validates zero-width samples", () => {
    expect(run("-x").value).toBeCloseTo(-.5, 12);
    expect(run("3").value).toBeCloseTo(3, 12);
    expect(run("x", { lower: 1, upper: 1 })).toMatchObject({ status: "converged", value: 0, panels: [] });
    expect(run("1/x", { lower: 0, upper: 0 }).status).toBe("invalid");
  });
  it("rejects observed singularities and domain violations without an estimate", () => {
    expect(run("1/(x-1/2)")).toMatchObject({ status: "invalid", reason: "invalid-sample", value: null, estimate: null, panels: [], invalidSample: { x: .5 } });
    expect(run("ln(x)")).toMatchObject({ status: "invalid", invalidSample: { x: 0 } });
    expect(run("x", { upper: Infinity }).status).toBe("unsupported");
    expect(run("x", { domain: { min: 0, max: 1, includeMin: false, includeMax: true } }).reason).toBe("closed-domain-required");
  });
  it("retains only the last complete partition under budget exhaustion", () => {
    const r = run("sin(x)", { method: "trapezoid", maxEvaluations: 6 });
    expect(r).toMatchObject({ status: "unconverged", reason: "evaluation-budget", value: null, evaluations: 6 });
    expect(r.estimate).not.toBeNull(); expect(r.panels).toHaveLength(4); expect(r.panels[3].b).toBe(1);
    expect(run("sin(x)", { maxEvaluations: 1 })).toMatchObject({ status: "unconverged", estimate: null, panels: [] });
  });
  it("records deterministic adaptive splits, a complete sorted partition and error budget", () => {
    const r = run("sin(10*x)", { absoluteTolerance: 1e-10 });
    expect(r.status).toBe("converged"); expect(r.trace.some(t => t.split)).toBe(true);
    expect(r.panels[0].a).toBe(0); expect(r.panels.at(-1)?.b).toBe(1);
    r.panels.forEach((p, i) => { if (i) expect(p.a).toBe(r.panels[i-1].b); expect(p.samples).toHaveLength(5); });
    expect(r.panels.reduce((s,p)=>s+p.errorEstimate!,0)).toBeCloseTo(r.errorEstimate!, 14);
    expect(run("sin(10*x)", { absoluteTolerance: 1e-10 })).toEqual(r);
  });
  it("diagnoses unresolved refinement and floating point subdivision limits", () => {
    expect(run("1/(x-0.1234567)", { maxDepth: 3 })).toMatchObject({ status: "unconverged", reason: "depth-budget", value: null });
    expect(run("x", { lower: 1, upper: 1 + Number.EPSILON })).toMatchObject({ status: "unconverged", reason: "subdivision-resolution" });
  });
  it("validates settings, bindings, and cooperative cancellation", () => {
    expect(run("x", { method: "simpson", initialPanels: 3 }).reason).toBe("simpson-even-subintervals-required");
    expect(run("x", { absoluteTolerance: 0 }).status).toBe("invalid");
    expect(run("x", {}, { expression: ast("a*x", ["x", "a"]), bindings: { a: 2 } }).value).toBeCloseTo(1, 12);
    expect(run("x", {}, { bindings: { x: 2 } }).status).toBe("invalid");
    expect(run("x", {}, {}, { shouldCancel: () => true }).status).toBe("cancelled");
    expect(run("x", {}, {}, { deadlineMs: 0 }).reason).toBe("deadline");
  });
});

describe("MK-Q01 independent oscillation regressions (#153)", () => {
  for (const method of ["trapezoid", "simpson", "adaptive-simpson"] as const) {
    for (const initialPanels of [4, 6, 10]) for (const m of [32, 96, 480]) {
      it(`${method}, n=${initialPanels}, cos(${m}πx) has zero integral`, () => {
        const r = run(`cos(${m}*pi*x)`, { method, initialPanels });
        if (r.status === "converged") {
          expect(r.value).not.toBeNull();
          expect(Math.abs(r.value!)).toBeLessThanOrEqual(1e-8);
        } else {
          expect(r.status).toBe("unconverged");
          expect(r.value).toBeNull();
        }
      });
    }
  }
});

describe("MK-Q03 sampling evidence", () => {
  for (const method of ["trapezoid", "simpson", "adaptive-simpson"] as const) {
    it(`${method} verifies shifted, reversed and phase-shifted periods`, () => {
      const r = run("cos(32*pi*(x-2)+1/3)", { method, lower: 3, upper: 2 });
      expect(r.probeEvaluations).toBeGreaterThan(0);
      expect(r.rejectedChecks).toBeGreaterThan(0);
      expect(r.samplingWarning).toBeTruthy();
      expect(r.status).toBe("converged");
      expect(Math.abs(r.value!)).toBeLessThanOrEqual(1e-8);
    });
    it(`${method} counts attempted probes against the existing budget`, () => {
      const maxEvaluations = method === "adaptive-simpson" ? 18 : 10;
      const r = run("3", { method, maxEvaluations });
      expect(JSON.parse(JSON.stringify(r))).toMatchObject({ status: "unconverged", value: null,
        reason: "evaluation-budget", evaluations: maxEvaluations, probeEvaluations: 1 });
      expect(r.estimate).toBeCloseTo(3);
      expect(r.samplingWarning).toBeTruthy();
      expect(run("3", { method }).value).toBeCloseTo(3);
    });
  }
  it("resolves a narrow peak and preserves cancellation and invalid-sample diagnostics", () => {
    const peak = run("1/(1+10000*(x-1/3)^2)");
    expect(peak.status).toBe("converged");
    expect(Math.abs(peak.value! - (Math.atan(100/3) + Math.atan(200/3))/100)).toBeLessThanOrEqual(1e-8);
    let polls = 0;
    expect(run("3", {}, {}, { shouldCancel: () => ++polls > 40 })).toMatchObject({ status: "cancelled", value: null });
    expect(run("1/(x-1/2)")).toMatchObject({ status: "invalid", value: null, invalidSample: { x: .5 } });
  });
});
