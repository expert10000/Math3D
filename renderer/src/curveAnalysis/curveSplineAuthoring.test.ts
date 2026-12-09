import { describe, it, expect } from "vitest";
import { createSplineDefinition, evaluateSpline, DEFAULT_NURBS_QUARTER_ARC } from "@math3d/core";
import { rationalBasisJets, splineJet, splineJoinEvidence, constrainSceneSplineJoin, elevateRationalBezier } from "./curveSplineAuthoring";
const bezier = (id: string) => createSplineDefinition({ id, name: id, kind: "bezier", dimension: 2, degree: 3, controlPoints: [{ x: 0, y: 0 }, { x: 1, y: 2 }, { x: 2, y: 1 }, { x: 3, y: 0 }] });
describe("shape-preserving authoring and actual-source continuity", () => {
    it("evaluates exact polynomial endpoint jets", () => {
        const d = bezier("a"), jet = splineJet(d, 0);
        expect(jet.first.x).toBe(3);
        expect(jet.first.y).toBe(6);
        expect(jet.second.y).toBe(-18);
        expect(rationalBasisJets(d, 1).n).toEqual([0, 0, 0, 1]);
    });
    it("enforces G1/G2 on distinct rational sources with different domains and knots", () => {
        const left = DEFAULT_NURBS_QUARTER_ARC, right = createSplineDefinition({ ...bezier("right"), kind: "nurbs", weights: [1, 2, .75, 1], domain: { tMin: 2, tMax: 5 }, knotVector: [2, 2, 2, 2, 5, 5, 5, 5] });
        const before = splineJoinEvidence(left, right), g1 = constrainSceneSplineJoin(left, right, "G1"), g2 = constrainSceneSplineJoin(left, right, "G2");
        expect(before.gap).toBeGreaterThan(.1);
        expect(splineJoinEvidence(left, g1).tangentAngle!).toBeLessThan(1e-7);
        const after = splineJoinEvidence(left, g2);
        expect(after.gap).toBeLessThan(1e-10);
        expect(after.curvatureJump!).toBeLessThan(1e-9);
        expect(right.controlPoints[0]).toEqual({ x: 0, y: 0 });
    });
    it("retains NURBS shape and positive weights under degree elevation", () => {
        const next = elevateRationalBezier(DEFAULT_NURBS_QUARTER_ARC);
        expect(next.degree).toBe(3);
        expect(next.weights.every(w => w > 0)).toBe(true);
        for (let i = 0; i <= 100; i++) {
            const a = evaluateSpline(DEFAULT_NURBS_QUARTER_ARC, i / 100), b = evaluateSpline(next, i / 100);
            expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(1e-12);
        }
    });
    it("matches curvature across unequal interior knot spans without changing knots or weights", () => {
        const right = createSplineDefinition({ id: "multi", name: "Multi-span rational", kind: "nurbs", dimension: 2, degree: 3, controlPoints: [{ x: 0, y: 0 }, { x: .3, y: 1 }, { x: 1, y: 2 }, { x: 2, y: -.2 }, { x: 3, y: 1 }, { x: 4, y: 0 }], weights: [1, 2, .75, 1.25, 1, 1.8], knotVector: [2, 2, 2, 2, 2.3, 4.4, 5, 5, 5, 5], domain: { tMin: 2, tMax: 5 } });
        const next = constrainSceneSplineJoin(DEFAULT_NURBS_QUARTER_ARC, right, "G2"), e = splineJoinEvidence(DEFAULT_NURBS_QUARTER_ARC, next);
        expect(e.gap).toBeLessThan(1e-10);
        expect(e.tangentAngle!).toBeLessThan(1e-7);
        expect(e.curvatureJump!).toBeLessThan(1e-9);
        expect(next.knotVector).toEqual(right.knotVector);
        expect(next.weights).toEqual(right.weights);
    });
    it("rejects unsupported periodic or stationary endpoint constraints", () => {
        const zero = createSplineDefinition({ id: "zero", name: "zero", kind: "bezier", dimension: 2, degree: 2, controlPoints: [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }] });
        expect(() => constrainSceneSplineJoin(zero, bezier("b"), "G1")).toThrow(/stationary/);
        expect(() => constrainSceneSplineJoin({ ...bezier("a"), closed: true }, bezier("b"), "G2")).toThrow(/open/);
    });
});
