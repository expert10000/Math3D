import { createSplineDefinition, type CanonicalSplineDefinition, type CurvePoint } from "@math3d/core";
import { point3, add, sub, scale, dot, norm, distance, type Point3 } from "./curveNumericalWorkflows";
const asPoint = (p: Point3, dimension: 2 | 3): CurvePoint => dimension === 2 ? { x: p.x, y: p.y } : p;
/** Cox-de Boor basis jets and rational quotient derivatives, with one-sided endpoint limits. */
export function rationalBasisJets(d: CanonicalSplineDefinition, t: number): {
    n: number[];
    d1: number[];
    d2: number[];
} {
    const u = Math.max(d.domain.tMin, Math.min(d.domain.tMax, t)), knots = d.knotVector;
    let n: number[] = knots.slice(0, -1).map((lo, i) => lo <= u && u < knots[i + 1] || u === d.domain.tMax && lo < u && knots[i + 1] === u ? 1 : 0), d1: number[] = n.map(() => 0), d2: number[] = n.map(() => 0);
    for (let degree = 1; degree <= d.degree; degree++) {
        const next: number[] = [], first: number[] = [], second: number[] = [];
        for (let i = 0; i < knots.length - degree - 1; i++) {
            const a = knots[i + degree] - knots[i], b = knots[i + degree + 1] - knots[i + 1], ca = a ? (u - knots[i]) / a : 0, cb = b ? (knots[i + degree + 1] - u) / b : 0;
            next.push(ca * n[i] + cb * n[i + 1]);
            first.push((a ? degree * n[i] / a : 0) - (b ? degree * n[i + 1] / b : 0));
            second.push((a ? degree * d1[i] / a : 0) - (b ? degree * d1[i + 1] / b : 0));
        }
        n = next;
        d1 = first;
        d2 = second;
    }
    const weights = d.weights.map(w => d.kind === "nurbs" ? w : 1), w = n.reduce((s, v, i) => s + v * weights[i], 0), w1 = d1.reduce((s, v, i) => s + v * weights[i], 0), w2 = d2.reduce((s, v, i) => s + v * weights[i], 0);
    if (!(Math.abs(w) > 1e-14))
        throw new Error("Undefined rational denominator at the endpoint.");
    const r = n.map((v, i) => v * weights[i] / w), r1 = d1.map((v, i) => (v * weights[i] - r[i] * w1) / w), r2 = d2.map((v, i) => (v * weights[i] - 2 * r1[i] * w1 - r[i] * w2) / w);
    return { n: r, d1: r1, d2: r2 };
}
export function splineJet(d: CanonicalSplineDefinition, t: number) {
    const basis = rationalBasisJets(d, t), sum = (coeff: number[]): Point3 => d.controlPoints.reduce<Point3>((s, p, i) => add(s, scale(point3(p), coeff[i])), { x: 0, y: 0, z: 0 });
    return { point: sum(basis.n), first: sum(basis.d1), second: sum(basis.d2) };
}
function curvatureVector(first: Point3, second: Point3) { const speed = norm(first); return speed > 1e-12 ? scale(sub(second, scale(first, dot(first, second) / (speed * speed))), 1 / (speed * speed)) : null; }
export function splineJoinEvidence(left: CanonicalSplineDefinition, right: CanonicalSplineDefinition) {
    const a = splineJet(left, left.domain.tMax), b = splineJet(right, right.domain.tMin), la = norm(a.first), lb = norm(b.first), ka = curvatureVector(a.first, a.second), kb = curvatureVector(b.first, b.second);
    return { gap: distance(a.point, b.point), tangentAngle: la > 1e-12 && lb > 1e-12 ? Math.acos(Math.max(-1, Math.min(1, dot(a.first, b.first) / (la * lb)))) : null, curvatureJump: ka && kb ? distance(ka, kb) : null, firstDerivativeJump: distance(a.first, b.first), secondDerivativeJump: distance(a.second, b.second) };
}
export function constrainSceneSplineJoin(left: CanonicalSplineDefinition, right: CanonicalSplineDefinition, continuity: "C0" | "G1" | "G2" | "C1" | "C2"): CanonicalSplineDefinition {
    if (left.dimension !== right.dimension || left.closed || right.closed || left.periodic || right.periodic || !left.clamped || !right.clamped)
        throw new Error("Endpoint constraints require two open, clamped splines of the same dimension.");
    if ([left, right].some(d => d.knotVector.slice(0, d.degree + 1).some(k => k !== d.domain.tMin) || d.knotVector.slice(-d.degree - 1).some(k => k !== d.domain.tMax)))
        throw new Error("The endpoint domains must match the clamped knot endpoints.");
    if ((continuity === "G2" || continuity === "C2") && (left.degree < 2 || right.degree < 2))
        throw new Error("Second-order continuity requires degree at least two on both sources.");
    const a = splineJet(left, left.domain.tMax), old = splineJet(right, right.domain.tMin), jets = rationalBasisJets(right, right.domain.tMin), points = right.controlPoints.map(point3);
    points[0] = a.point;
    if (continuity !== "C0") {
        const speed = norm(a.first);
        if (speed < 1e-12)
            throw new Error("The left endpoint is stationary; a regular tangent constraint is undefined.");
        const unit = scale(a.first, 1 / speed), targetSpeed = continuity.startsWith("C") ? speed : Math.max(norm(old.first), speed * 1e-3), targetFirst = scale(unit, targetSpeed);
        const solveControl = (index: number, coeff: number[], target: Point3) => { if (Math.abs(coeff[index]) < 1e-14)
            throw new Error("The endpoint constraint is rank deficient."); const remainder = points.reduce((s, p, i) => i === index ? s : add(s, scale(p, coeff[i])), { x: 0, y: 0, z: 0 }); points[index] = scale(sub(target, remainder), 1 / coeff[index]); };
        solveControl(1, jets.d1, targetFirst);
        if (continuity === "C2" || continuity === "G2") {
            const normalCurvature = curvatureVector(a.first, a.second)!;
            const targetSecond = continuity === "C2" ? a.second : add(scale(normalCurvature, targetSpeed * targetSpeed), scale(unit, dot(old.second, unit)));
            solveControl(2, jets.d2, targetSecond);
        }
    }
    const next = createSplineDefinition({ ...right, revision: right.revision + 1, controlPoints: points.map(p => asPoint(p, right.dimension)) }), check = splineJoinEvidence(left, next);
    if (check.gap > 1e-7 || continuity !== "C0" && (check.tangentAngle === null || check.tangentAngle > 1e-6) || continuity === "G2" && (check.curvatureJump === null || check.curvatureJump > 1e-6))
        throw new Error("The constrained result failed its endpoint-jet verification.");
    return next;
}
export function elevateRationalBezier(d: CanonicalSplineDefinition): CanonicalSplineDefinition {
    if (d.controlPoints.length !== d.degree + 1 || !d.clamped || d.periodic)
        throw new Error("Shape-preserving elevation here supports a single clamped Bézier span. Insert/split spans before elevating a multi-span curve.");
    const p = d.degree, homogeneous = d.controlPoints.map((point, i) => { const w = d.kind === "nurbs" ? d.weights[i] : 1; return [point.x * w, point.y * w, ("z" in point ? point.z : 0) * w, w]; });
    const elevated = Array.from({ length: p + 2 }, (_, i) => i === 0 ? homogeneous[0] : i === p + 1 ? homogeneous[p] : homogeneous[i].map((v, a) => i / (p + 1) * homogeneous[i - 1][a] + (1 - i / (p + 1)) * v));
    return createSplineDefinition({ ...d, revision: d.revision + 1, degree: p + 1, controlPoints: elevated.map(q => asPoint({ x: q[0] / q[3], y: q[1] / q[3], z: q[2] / q[3] }, d.dimension)), weights: elevated.map(q => q[3]), knotVector: [...Array(p + 2).fill(d.domain.tMin), ...Array(p + 2).fill(d.domain.tMax)] });
}
