import { describe, it, expect } from "vitest";
import { buildSplineCurve, createSplineDefinition, type AnyCurve } from "@math3d/core";
import { analyzeCurveContacts, analyzeArcLengthWorkflow, invertWorkflowDistance } from "./curveNumericalWorkflows";
import { inspectDerivedCurvePreview } from "./curveDerivedPreview";
const curve = (evalFn: (t: number) => {
    x: number;
    y: number;
    z?: number;
}, dimension: 2 | 3 = 2, closed = false): AnyCurve => ({ id: "test", name: "test", kind: "parametric", dimension, domain: { tMin: 0, tMax: 1, closed }, eval: evalFn } as AnyCurve);

const piecewiseLine = (vertices: [number, number][]) => buildSplineCurve(createSplineDefinition({
    id: "piecewise-line", name: "Piecewise line", kind: "b-spline", dimension: 2, degree: 1,
    controlPoints: vertices.map(([x, y]) => ({ x, y })),
}));

describe("adaptive contact evidence", () => {
    it("distinguishes an independent signed offset from a coincident zero offset", () => {
        const source = curve(t => ({ x: t, y: 0 }));
        const build = (distance: number) => inspectDerivedCurvePreview({ id: "signed-line", operation: "offset",
            sources: [{ curve: source, curveId: source.id, revision: 1 }], parameters: { distance, tolerance: 1e-5 } });
        const offset = build(-.25);
        expect(offset.branches[0].eval(.317)).toEqual({ x: .317, y: -.25 });
        expect(offset.warnings.some(warning => warning.code === "offset-contact")).toBe(false);
        const coincident = build(0);
        expect(coincident.branches[0].eval(.317)).toEqual(source.eval(.317));
        expect(coincident.warnings).toContainEqual({ code: "offset-contact", message: "A zero offset coincides with the source at regular parameters." });
    });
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
    it("resolves a shallow transverse crossing at both contact tolerances", () => {
        const line = curve(t => ({ x: t, y: 0 }));
        const shallow = curve(t => ({ x: t, y: .001 * (t - .3333) }));
        for (const tolerance of [1e-5, 2.5e-6]) {
            const result = analyzeCurveContacts(line, shallow, { tolerance });
            const hit = result.contacts.find(c => c.kind === "crossing");
            expect(hit?.tA).toBeCloseTo(.3333, 8);
            expect(hit?.residual).toBeLessThan(1e-10);
        }
    });
    it("retains overlap intervals instead of inventing isolated intersections", () => {
        const a = curve(t => ({ x: t, y: 0 })), b = curve(t => ({ x: .25 + t * .5, y: 0 }));
        const result = analyzeCurveContacts(a, b, { tolerance: 1e-6 });
        const overlaps = result.contacts.filter(c => c.kind === "overlap");
        expect(overlaps.length).toBeGreaterThan(0);
        expect(Math.min(...overlaps.map(o => o.intervalA![0]))).toBeCloseTo(.25, 5);
        expect(Math.max(...overlaps.map(o => o.intervalA![1]))).toBeCloseTo(.75, 5);
    });
    it("keeps a later crossing inside the first curve's overlap interval", () => {
        const line = curve(t => ({ x: t, y: 0 }));
        const vertices: [number, number][] = [[.25, 0], [.75, 0], [.75, .5], [.5, .5], [.5, -.5]];
        for (const [points, crossingParameter] of [[vertices, .875], [[...vertices].reverse(), .125]] as const) {
            const result = analyzeCurveContacts(line, piecewiseLine(points), { tolerance: 1e-5, budget: 512 });
            const overlaps = result.contacts.filter(contact => contact.kind === "overlap");
            const crossings = result.contacts.filter(contact => contact.kind === "crossing");
            expect(overlaps).toHaveLength(1);
            expect(overlaps[0].intervalA).toEqual([.25, .75]);
            expect(crossings).toHaveLength(1);
            expect(crossings[0]).toMatchObject({ tA: .5, tB: crossingParameter, residual: 0 });
        }
    });
    it("keeps two visits to the same point while folding sample-boundary duplicates", () => {
        const line = curve(t => ({ x: t, y: 0 }));
        const doublePass = piecewiseLine([[.5, -.5], [.5, .5], [.75, .5], [.5, .5], [.5, -.5]]);
        const adjacentPasses = curve(t => ({ x: .5, y: Math.abs(t - .5) - 1 / 128 }));
        const singlePass = curve(t => ({ x: .5, y: t - .5 }));
        const contacts = (b: AnyCurve) => analyzeCurveContacts(line, b, { tolerance: 1e-5, budget: 512 }).contacts
            .filter(contact => contact.kind === "crossing")
            .map(({ tA, tB, residual }) => [tA, tB, residual]);
        expect(contacts(doublePass)).toEqual([[.5, .125, 0], [.5, .875, 0]]);
        expect(contacts(adjacentPasses)).toEqual([[.5, .5 - 1 / 128, 0], [.5, .5 + 1 / 128, 0]]);
        expect(contacts(singlePass)).toEqual([[.5, .5, 0]]);
        // The two curves' parameter axes have the same role in deduplication.
        const swapped = analyzeCurveContacts(doublePass, line, { tolerance: 1e-5, budget: 512 }).contacts;
        expect(swapped.filter(contact => contact.kind === "crossing").map(({ tA, tB }) => [tA, tB]))
            .toEqual([[.125, .5], [.875, .5]]);
    });
    it("treats the two endpoints of an ordinary closed seam as one contact", () => {
        const line = curve(t => ({ x: .5 + t, y: 0 }));
        const circle = curve(t => ({ x: Math.cos(2 * Math.PI * t), y: Math.sin(2 * Math.PI * t) }), 2, true);
        const result = analyzeCurveContacts(line, circle, { tolerance: 1e-5, budget: 512 });
        const crossings = result.contacts.filter(contact => contact.kind === "crossing");
        expect(crossings).toHaveLength(1);
        expect(crossings[0].tA).toBeCloseTo(.5, 8);
        expect(crossings[0].residual).toBeLessThan(1e-9);
    });
    it("finds 3D closest parameters and reports incomplete coverage", () => {
        const a = curve(t => ({ x: t, y: 0, z: 0 }), 3), b = curve(t => ({ x: .4, y: t - .7, z: 2 }), 3), r = analyzeCurveContacts(a, b, { mode: "closest" });
        expect(r.closest!.tA).toBeCloseTo(.4, 5);
        expect(r.closest!.tB).toBeCloseTo(.7, 5);
        expect(r.closest!.residual).toBeCloseTo(2, 8);
        expect(r.closest!.a).toEqual({ x: expect.closeTo(.4, 8), y: 0, z: 0 });
        expect(r.closest!.b).toEqual({ x: .4, y: expect.closeTo(0, 8), z: 2 });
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
    it("concentrates length samples near the high-curvature part of a parabola", () => {
        const vertex = .53, factor = 80;
        const c = curve(t => ({ x: t - vertex, y: factor / 2 * (t - vertex) ** 2 }));
        const primitive = (x: number) => (x * Math.hypot(1, factor * x) + Math.asinh(factor * x) / factor) / 2;
        const expected = primitive(1 - vertex) - primitive(-vertex);
        const result = analyzeArcLengthWorkflow(c, { tolerance: .001, budget: 256, count: 17 });
        expect(Math.abs(result.length - expected)).toBeLessThan(.0003);
        const nearVertex = result.nodes.filter(n => Math.abs(n.t - vertex) < .05).length;
        const farFromVertex = result.nodes.filter(n => Math.abs(n.t - .83) < .05).length;
        expect(nearVertex).toBeGreaterThan(2 * farFromVertex);
        expect(result.nodes.length).toBeLessThan(120);
        expect(result.equalSamples[0]).toMatchObject({ t: 0, s: 0 });
        expect(result.equalSamples.at(-1)).toMatchObject({ t: 1, s: result.length });
        expect(invertWorkflowDistance(c, result.nodes, result.length).t).toBe(1);
    });

    it("reports unresolved length refinement for a budget-limited helix", () => {
        const c = curve(t => ({ x: 2 * Math.cos(2 * Math.PI * t), y: 2 * Math.sin(2 * Math.PI * t), z: 3 * t }), 3);
        const expected = Math.hypot(4 * Math.PI, 3);
        const tolerance = .002;
        const limited = analyzeArcLengthWorkflow(c, { tolerance, budget: 128, count: 3 });
        const refined = analyzeArcLengthWorkflow(c, { tolerance, budget: 1024, count: 3 });
        expect(limited).toMatchObject({ complete: true, sampleBudgetLimited: true });
        expect(limited.nodes).toHaveLength(128);
        expect(limited.fineChordExcess).toBeGreaterThan(tolerance / 4);
        expect(refined).toMatchObject({ complete: true, sampleBudgetLimited: false });
        expect(refined.fineChordExcess).toBeLessThanOrEqual(tolerance / 4);
        expect(Math.abs(refined.length - expected)).toBeLessThan(.00055);
        expect(Math.abs(refined.length - expected)).toBeLessThan(Math.abs(limited.length - expected));
    });

    it("retains the exact endpoint when equal-distance arithmetic would exceed the total", () => {
        const c = curve(t => ({ x: 1.7 * t, y: 0 }));
        const result = analyzeArcLengthWorkflow({ ...c, domain: { ...c.domain, breakpoints: [1 - Number.EPSILON] } }, { count: 42 });
        expect(result.nodes.at(-1)?.t).toBe(1);
        expect(result.equalSamples.at(-1)).toMatchObject({ t: 1, s: result.length });
    });

    it("measures a long linear spline across every knot even with few output samples", () => {
        const spanCount = 202;
        const spline = buildSplineCurve(createSplineDefinition({
            id: "zigzag", name: "Zigzag", kind: "b-spline", dimension: 2, degree: 1,
            controlPoints: Array.from({ length: spanCount + 1 }, (_, x) => ({ x, y: x % 2 })),
        }));
        const result = analyzeArcLengthWorkflow(spline, { budget: 256, tolerance: .01, count: 3 });
        const expected = spanCount * Math.SQRT2;
        expect(result.length).toBeCloseTo(expected, 8);
        expect(result.equalSamples[1].position.x).toBeCloseTo(spanCount / 2, 8);
        expect(result.equalSamples[1].intervalLength).toBeCloseTo(expected / 2, 8);
        expect(result.spacing.max).toBeLessThan(1e-8);
        expect(result.nodes.length).toBeLessThanOrEqual(256);
        expect(result).toMatchObject({ difference: 0, sameGrid: true, samplingLimited: false });

        const limited = analyzeArcLengthWorkflow(spline, { budget: 128, tolerance: .01, count: 3 });
        expect(limited.nodes.length).toBeLessThanOrEqual(128);
        expect(limited.samplingLimited).toBe(true);
        expect(limited.warnings).toContain("The 128-sample budget could not retain all 201 interior breakpoints or spline knots.");
    });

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
        expect(g.difference).toBeNull();
        const z = analyzeArcLengthWorkflow(curve(() => ({ x: 0, y: 0 })));
        expect(z.complete).toBe(false);
        expect(z.equalSamples).toHaveLength(0);
    });
    it("withholds the distance axis when only a tiny part of the domain is invalid", () => {
        const base = curve(t => ({ x: t, y: t === .5 ? NaN : 0 }));
        const narrowGap = { ...base, domain: { ...base.domain, breakpoints: [.5 - 1e-12, .5 + 1e-12] } };
        const result = analyzeArcLengthWorkflow(narrowGap, { budget: 128 });
        expect(result.coverage).toBeGreaterThan(.999999999);
        expect(result).toMatchObject({ complete: false, difference: null, equalSamples: [] });
    });
    it("preserves a closed seam and diagnoses a false closure declaration", () => {
        const c = analyzeArcLengthWorkflow(curve(t => ({ x: Math.cos(t * 2 * Math.PI), y: Math.sin(t * 2 * Math.PI) }), 2, true), { count: 17, tolerance: 1e-3 });
        expect(c.length).toBeCloseTo(2 * Math.PI, 3);
        expect(c.equalSamples.at(-1)!.position.x).toBeCloseTo(1, 8);
        expect(analyzeArcLengthWorkflow(curve(t => ({ x: t, y: 0 }), 2, true)).warnings.some(w => w.includes("closure"))).toBe(true);
    });
});
