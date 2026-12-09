import { describe, it, expect } from "vitest";
import type { AnyCurve } from "@math3d/core";
import { analyzeCurveContacts, analyzeArcLengthWorkflow, invertWorkflowDistance } from "./curveNumericalWorkflows";
const curve = (evalFn: (t: number) => {
    x: number;
    y: number;
    z?: number;
}, dimension: 2 | 3 = 2, closed = false): AnyCurve => ({ id: "test", name: "test", kind: "parametric", dimension, domain: { tMin: 0, tMax: 1, closed }, eval: evalFn } as AnyCurve);
describe("adaptive contact evidence", () => {
    it("labels stationary contacts and rejects malformed analysis budgets", () => {
        const point = curve(() => ({ x: .5, y: 0 })), line = curve(t => ({ x: t, y: 0 })), r = analyzeCurveContacts(point, line, { tolerance: 1e-5, budget: 128 });
        expect(r.contacts.some(c => c.kind === "singular-contact")).toBe(true);
        expect(r.contacts.some(c => c.kind === "crossing")).toBe(false);
        expect(() => analyzeCurveContacts(point, line, { budget: NaN })).toThrow(/budget/);
        expect(() => analyzeArcLengthWorkflow(line, { count: 2.5 })).toThrow(/integer/);
    });
    it("refines crossing parameters on the original curves", () => {
        const result = analyzeCurveContacts(curve(t => ({ x: t, y: t * t })), curve(t => ({ x: t, y: .25 })), { tolerance: 1e-5 });
        const crossing = result.contacts.find(c => c.kind === "crossing")!;
        expect(crossing).toBeTruthy();
        expect(crossing.tA).toBeCloseTo(.5, 7);
        expect(crossing.residual).toBeLessThan(1e-9);
    });
    it("distinguishes an off-grid tangency from a crossing", () => {
        const result = analyzeCurveContacts(curve(t => ({ x: t, y: (t - .3333) ** 2 })), curve(t => ({ x: t, y: 0 })), { tolerance: 1e-5 });
        const hits = result.contacts.filter(c => c.kind === "tangent");
        expect(hits.length).toBeGreaterThan(0);
        expect(Math.min(...hits.map(h => Math.abs(h.tA - .3333)))).toBeLessThan(1e-4);
    });
    it("retains overlap intervals instead of inventing isolated intersections", () => {
        const a = curve(t => ({ x: t, y: 0 })), b = curve(t => ({ x: .25 + t * .5, y: 0 }));
        const result = analyzeCurveContacts(a, b, { tolerance: 1e-6 });
        const overlaps = result.contacts.filter(c => c.kind === "overlap");
        expect(overlaps.length).toBeGreaterThan(0);
        expect(Math.min(...overlaps.map(o => o.intervalA![0]))).toBeCloseTo(.25, 5);
        expect(Math.max(...overlaps.map(o => o.intervalA![1]))).toBeCloseTo(.75, 5);
    });
    it("finds 3D closest parameters and reports incomplete coverage", () => {
        const a = curve(t => ({ x: t, y: 0, z: 0 }), 3), b = curve(t => ({ x: .4, y: t - .7, z: 2 }), 3), r = analyzeCurveContacts(a, b, { mode: "closest" });
        expect(r.closest!.tA).toBeCloseTo(.4, 5);
        expect(r.closest!.tB).toBeCloseTo(.7, 5);
        expect(r.closest!.residual).toBeCloseTo(2, 8);
        const invalid = analyzeCurveContacts(curve(t => ({ x: t, y: t > .3 && t < .6 ? NaN : 1 })), curve(t => ({ x: t, y: 0 })), { budget: 256 });
        expect(invalid.coverageA).toBeLessThan(1);
        expect(invalid.contacts).toHaveLength(0);
    });
    it("excludes adjacent spans and the ordinary seam from self-intersections", () => {
        const circle = curve(t => ({ x: Math.cos(t * 2 * Math.PI), y: Math.sin(t * 2 * Math.PI) }), 2, true);
        expect(analyzeCurveContacts(circle, circle, { mode: "self", budget: 256 }).contacts.filter(c => c.kind === "crossing")).toHaveLength(0);
        const eight = curve(t => ({ x: Math.sin(t * 2 * Math.PI), y: Math.sin(t * 4 * Math.PI) }), 2, true);
        expect(analyzeCurveContacts(eight, eight, { mode: "self", budget: 512 }).contacts.some(c => c.kind === "crossing")).toBe(true);
    });
});
describe("distance-based Curve workflows", () => {
    it("inverts nonlinear parameter speed to equal distance samples", () => {
        const c = curve(t => ({ x: t ** 3, y: 0 })), r = analyzeArcLengthWorkflow(c, { count: 17, tolerance: 1e-5 });
        expect(r.complete).toBe(true);
        expect(r.length).toBeCloseTo(1, 10);
        r.equalSamples.forEach((s, i) => expect(s.position.x).toBeCloseTo(i / 16, 8));
        expect(r.spacing.max).toBeLessThan(1e-8);
        expect(invertWorkflowDistance(c, r.nodes, .125).t).toBeCloseTo(.5, 8);
    });
    it("reports refinement differences and handles a stationary cusp", () => {
        const c = curve(t => ({ x: (2 * t - 1) ** 2, y: 0 })), r = analyzeArcLengthWorkflow(c, { count: 17, tolerance: 1e-4 });
        expect(r.length).toBeCloseTo(2, 5);
        expect(r.equalSamples[8].position.x).toBeCloseTo(0, 7);
        expect(r.method).toContain("quadrature");
        expect(r.difference).toBeGreaterThanOrEqual(0);
    });
    it("withholds a global distance axis across invalid gaps or zero length", () => {
        const g = analyzeArcLengthWorkflow(curve(t => ({ x: t, y: t > .3 && t < .6 ? NaN : 0 })), { budget: 256 });
        expect(g.complete).toBe(false);
        expect(g.equalSamples).toHaveLength(0);
        const z = analyzeArcLengthWorkflow(curve(() => ({ x: 0, y: 0 })));
        expect(z.complete).toBe(false);
        expect(z.equalSamples).toHaveLength(0);
    });
    it("preserves a closed seam and diagnoses a false closure declaration", () => {
        const c = analyzeArcLengthWorkflow(curve(t => ({ x: Math.cos(t * 2 * Math.PI), y: Math.sin(t * 2 * Math.PI) }), 2, true), { count: 17, tolerance: 1e-3 });
        expect(c.length).toBeCloseTo(2 * Math.PI, 3);
        expect(c.equalSamples.at(-1)!.position.x).toBeCloseTo(1, 8);
        expect(analyzeArcLengthWorkflow(curve(t => ({ x: t, y: 0 }), 2, true)).warnings.some(w => w.includes("closure"))).toBe(true);
    });
});
