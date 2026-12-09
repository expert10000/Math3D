import { sampleCurveRobust, type AnyCurve } from "@math3d/core";
export type Point3 = {
    x: number;
    y: number;
    z: number;
};
export type CurveNode = {
    t: number;
    p: Point3;
    valid: boolean;
};
export const point3 = (p: {
    x: number;
    y: number;
    z?: number;
}): Point3 => ({ x: p.x, y: p.y, z: p.z ?? 0 });
export const sub = (a: Point3, b: Point3): Point3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const add = (a: Point3, b: Point3): Point3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const scale = (p: Point3, s: number): Point3 => ({ x: p.x * s, y: p.y * s, z: p.z * s });
export const dot = (a: Point3, b: Point3) => a.x * b.x + a.y * b.y + a.z * b.z;
export const norm = (a: Point3) => Math.hypot(a.x, a.y, a.z);
export const distance = (a: Point3, b: Point3) => norm(sub(a, b));
export const finitePoint = (p: Point3) => [p.x, p.y, p.z].every(Number.isFinite);
const clamp = (t: number, a = 0, b = 1) => Math.max(a, Math.min(b, t));
function safeEval(curve: AnyCurve, t: number): Point3 { try {
    return point3(curve.eval(t));
}
catch {
    return { x: NaN, y: NaN, z: NaN };
} }
export function workflowSamples(curve: AnyCurve, tolerance: number, budget = 2048): {
    nodes: CurveNode[];
    coverage: number;
    warnings: string[];
} {
    if (!Number.isFinite(tolerance) || tolerance <= 0)
        throw new Error("Enter a positive finite geometric tolerance.");
    const result = sampleCurveRobust(curve, { mode: "hybrid", tolerance, minimumSamples: 65, maximumSamples: budget, maximumEvaluations: Math.min(100000, budget * 24), maxDepth: 20, breakpoints: curve.domain.breakpoints });
    const nodes = result.samples.map(s => ({ t: s.t, p: point3(s.point), valid: s.valid !== false && finitePoint(point3(s.point)) }));
    let validSpan = 0;
    for (let i = 1; i < nodes.length; i++)
        if (nodes[i - 1].valid && nodes[i].valid)
            validSpan += nodes[i].t - nodes[i - 1].t;
    return { nodes, coverage: validSpan / (curve.domain.tMax - curve.domain.tMin), warnings: result.diagnostics.map(d => d.message) };
}
type Segment = {
    a: CurveNode;
    b: CurveNode;
    index: number;
};
const segments = (nodes: CurveNode[]) => nodes.slice(1).flatMap((b, i) => nodes[i].valid && b.valid ? [{ a: nodes[i], b, index: i }] : []);
function segmentClosest(a: Segment, b: Segment) {
    const u = sub(a.b.p, a.a.p), v = sub(b.b.p, b.a.p), w = sub(a.a.p, b.a.p), aa = dot(u, u), bb = dot(u, v), cc = dot(v, v), dd = dot(u, w), ee = dot(v, w), den = aa * cc - bb * bb;
    let s = aa < 1e-28 ? 0 : clamp(den > 1e-28 ? (bb * ee - cc * dd) / den : -dd / aa), t = cc < 1e-28 ? 0 : clamp((bb * s + ee) / cc);
    s = aa < 1e-28 ? 0 : clamp((bb * t - dd) / aa);
    t = cc < 1e-28 ? 0 : clamp((bb * s + ee) / cc);
    return { s, t, d: distance(add(a.a.p, scale(u, s)), add(b.a.p, scale(v, t))) };
}
function boxDistance(a: Segment, b: Segment) {
    let sum = 0;
    for (const axis of ["x", "y", "z"] as const) {
        const gap = Math.max(0, Math.min(a.a.p[axis], a.b.p[axis]) - Math.max(b.a.p[axis], b.b.p[axis]), Math.min(b.a.p[axis], b.b.p[axis]) - Math.max(a.a.p[axis], a.b.p[axis]));
        sum += gap * gap;
    }
    return Math.sqrt(sum);
}
function tangent(curve: AnyCurve, t: number): Point3 {
    const h = (curve.domain.tMax - curve.domain.tMin) * 1e-6, lo = clamp(t - h, curve.domain.tMin, curve.domain.tMax), hi = clamp(t + h, curve.domain.tMin, curve.domain.tMax);
    return scale(sub(safeEval(curve, hi), safeEval(curve, lo)), 1 / Math.max(1e-30, hi - lo));
}
function refineClosest(a: AnyCurve, b: AnyCurve, ta: number, tb: number, sa: Segment, sb: Segment) {
    let x = ta, y = tb, iterations = 0;
    for (; iterations < 40; iterations++) {
        const pa = safeEval(a, x), pb = safeEval(b, y), r = sub(pa, pb), u = tangent(a, x), v = tangent(b, y), aa = dot(u, u), bb = dot(u, v), cc = dot(v, v), den = aa * cc - bb * bb;
        let dx = 0, dy = 0;
        if (den > Math.max(1e-28, aa * cc * 1e-16)) {
            dx = (-cc * dot(u, r) + bb * dot(v, r)) / den;
            dy = (-bb * dot(u, r) + aa * dot(v, r)) / den;
        }
        else {
            dx = -dot(u, r) / Math.max(aa, 1e-30);
            dy = dot(v, r) / Math.max(cc, 1e-30);
        }
        let accepted = false;
        for (let step = 1; step >= 1 / 128; step /= 2) {
            const nx = clamp(x + step * dx, sa.a.t, sa.b.t), ny = clamp(y + step * dy, sb.a.t, sb.b.t);
            if (distance(safeEval(a, nx), safeEval(b, ny)) <= norm(r) + 1e-15) {
                accepted = true;
                if (Math.abs(nx - x) + Math.abs(ny - y) < 1e-13) {
                    x = nx;
                    y = ny;
                    iterations = 40;
                    break;
                }
                x = nx;
                y = ny;
                break;
            }
        }
        if (!accepted)
            break;
    }
    const pa = safeEval(a, x), pb = safeEval(b, y);
    return { tA: x, tB: y, a: pa, b: pb, residual: distance(pa, pb), iterations: Math.min(40, iterations) };
}
export type CurveContact = {
    kind: "crossing" | "tangent" | "overlap" | "near-contact" | "singular-contact" | "closest";
    tA: number;
    tB: number;
    a: Point3;
    b: Point3;
    residual: number;
    iterations: number;
    intervalA?: [
        number,
        number
    ];
    intervalB?: [
        number,
        number
    ];
};
export type CurveContactStudy = {
    mode: "pair" | "self" | "closest";
    tolerance: number;
    contacts: CurveContact[];
    closest: CurveContact | null;
    coverageA: number;
    coverageB: number;
    samplesA: number;
    samplesB: number;
    method: string;
    warnings: string[];
};
export function analyzeCurveContacts(a: AnyCurve, b: AnyCurve, options: {
    tolerance?: number;
    mode?: "pair" | "self" | "closest";
    budget?: number;
} = {}): CurveContactStudy {
    if (options.budget !== undefined && (!Number.isInteger(options.budget) || options.budget < 65 || options.budget > 4096))
        throw new Error("Contact sample budget must be an integer between 65 and 4096.");
    const tolerance = options.tolerance ?? 1e-5, mode = options.mode ?? "pair", budget = Math.max(65, Math.min(4096, Math.floor(options.budget ?? 1024)));
    const as = workflowSamples(a, tolerance / 8, budget), bs = mode === "self" ? as : workflowSamples(b, tolerance / 8, budget), aseg = segments(as.nodes), bseg = segments(bs.nodes), contacts: CurveContact[] = [];
    let best: {
        a: Segment;
        b: Segment;
        s: number;
        t: number;
        d: number;
    } | null = null;
    const overlapIntervals: CurveContact[] = [];
    for (const sa of aseg)
        for (const sb of bseg) {
            if (mode === "self" && (sb.index <= sa.index + 1 || a.domain.closed && sa.index === 0 && sb.index >= as.nodes.length - 2))
                continue;
            if (boxDistance(sa, sb) > Math.max(tolerance, best?.d ?? Infinity))
                continue;
            const seed = segmentClosest(sa, sb);
            if (!best || seed.d < best.d)
                best = { a: sa, b: sb, ...seed };
            if (seed.d > tolerance * 1.5 || mode === "closest")
                continue;
            const u = sub(sa.b.p, sa.a.p), v = sub(sb.b.p, sb.a.p), lu = norm(u), lv = norm(v);
            const parallel = lu > 1e-14 && lv > 1e-14 && norm(sub(scale(u, 1 / lu), scale(v, dot(u, v) < 0 ? -1 / lv : 1 / lv))) < 1e-7;
            const projection = (p: Point3) => dot(sub(p, sa.a.p), u) / Math.max(lu * lu, 1e-30);
            const c = projection(sb.a.p), d = projection(sb.b.p), lo = Math.max(0, Math.min(c, d)), hi = Math.min(1, Math.max(c, d));
            if (parallel && (hi - lo) * lu > tolerance && distance(add(sa.a.p, scale(u, c)), sb.a.p) < tolerance / 8) {
                const tA = sa.a.t + (lo + hi) / 2 * (sa.b.t - sa.a.t), p = safeEval(a, tA), q = clamp(dot(sub(p, sb.a.p), v) / (lv * lv));
                const candidate: CurveContact = { kind: "overlap", tA, tB: sb.a.t + q * (sb.b.t - sb.a.t), a: p, b: safeEval(b, sb.a.t + q * (sb.b.t - sb.a.t)), residual: seed.d, iterations: 0,
                    intervalA: [sa.a.t + lo * (sa.b.t - sa.a.t), sa.a.t + hi * (sa.b.t - sa.a.t)], intervalB: [sb.a.t + clamp((lo - c) / (d - c)) * (sb.b.t - sb.a.t), sb.a.t + clamp((hi - c) / (d - c)) * (sb.b.t - sb.a.t)] };
                const previous = overlapIntervals.find(r => r.intervalA && Math.abs(r.intervalA[1] - candidate.intervalA![0]) < 1e-9 && Math.abs(r.intervalB![1] - candidate.intervalB![0]) < 1e-9);
                if (previous) {
                    previous.intervalA![1] = candidate.intervalA![1];
                    previous.intervalB![1] = candidate.intervalB![1];
                }
                else
                    overlapIntervals.push(candidate);
                continue;
            }
            const hit = refineClosest(a, b, sa.a.t + seed.s * (sa.b.t - sa.a.t), sb.a.t + seed.t * (sb.b.t - sb.a.t), sa, sb);
            if (!Number.isFinite(hit.residual) || hit.residual > tolerance)
                continue;
            const ta = tangent(a, hit.tA), tb = tangent(b, hit.tB), cos = Math.abs(dot(ta, tb) / Math.max(1e-30, norm(ta) * norm(tb)));
            const kind = hit.residual > tolerance * .001 ? "near-contact" : Math.min(norm(ta), norm(tb)) < 1e-10 ? "singular-contact" : cos > 1 - 1e-5 ? "tangent" : "crossing";
            const previous = contacts.find(r => distance(r.a, hit.a) < tolerance * 4 && distance(r.b, hit.b) < tolerance * 4);
            if (previous) {
                if (hit.residual < previous.residual)
                    Object.assign(previous, { ...hit, kind });
            }
            else if (contacts.length < 256)
                contacts.push({ ...hit, kind });
        }
    const overlaps = overlapIntervals.sort((x, y) => x.tA - y.tA).slice(0, 256);
    const filtered = contacts.filter(c => !overlaps.some(o => c.tA >= o.intervalA![0] - 1e-9 && c.tA <= o.intervalA![1] + 1e-9));
    const closest = best ? { ...refineClosest(a, b, best.a.a.t + best.s * (best.a.b.t - best.a.a.t), best.b.a.t + best.t * (best.b.b.t - best.b.a.t), best.a, best.b), kind: "closest" as const } : null;
    return { mode, tolerance, contacts: mode === "closest" ? closest ? [closest] : [] : [...overlaps, ...filtered].slice(0, 256), closest, coverageA: as.coverage, coverageB: bs.coverage, samplesA: as.nodes.length, samplesB: bs.nodes.length,
        method: "Adaptive geometric/tangent sampling; segment bounds and closest-point seeds; bounded two-parameter numerical refinement. Residuals are evaluated on the original curves. Overlaps are sampled collinear-span candidates, not a proof of analytic coincidence.",
        warnings: [...as.warnings, ...(as === bs ? [] : bs.warnings), "Finite sampling cannot certify completeness, exact contact, or a global minimum. Near-contact rows are distinguished from refined crossings/tangencies.", ...(contacts.some(c => c.kind === "singular-contact") ? ["A contact has a stationary source tangent; no regular crossing/tangency classification is claimed there."] : []), ...(contacts.length >= 256 || overlapIntervals.length > 256 ? ["The 256 candidate limit was reached; refine or restrict the domains."] : [])] };
}
export type ArcLengthWorkflow = {
    tolerance: number;
    count: number;
    nodes: CurveNode[];
    length: number;
    coarseLength: number;
    difference: number;
    coverage: number;
    complete: boolean;
    seamGap: number;
    spacing: {
        max: number;
        rms: number;
    };
    equalSamples: {
        t: number;
        s: number;
        position: Point3;
        intervalLength: number;
        residual: number;
    }[];
    warnings: string[];
    method: string;
};
function chordLength(nodes: CurveNode[]) { let length = 0; for (let i = 1; i < nodes.length; i++)
    if (nodes[i - 1].valid && nodes[i].valid)
        length += distance(nodes[i].p, nodes[i - 1].p); return length; }
function localLength(curve: AnyCurve, a: number, b: number) { let total = 0, p = safeEval(curve, a); for (let i = 1; i <= 8; i++) {
    const q = safeEval(curve, a + (b - a) * i / 8);
    if (!finitePoint(q) || !finitePoint(p))
        return NaN;
    total += distance(p, q);
    p = q;
} return total; }
export function invertWorkflowDistance(curve: AnyCurve, nodes: CurveNode[], s: number): {
    t: number;
    position: Point3;
} {
    const cumulative = [0];
    for (let i = 1; i < nodes.length; i++)
        cumulative.push(cumulative[i - 1] + distance(nodes[i - 1].p, nodes[i].p));
    const total = cumulative.at(-1)!;
    if (nodes.length < 2 || total <= 1e-14 || nodes.some(n => !n.valid) || !Number.isFinite(s) || s < 0 || s > total)
        throw new Error("A distance probe needs a complete valid path and a distance inside its retained length.");
    let i = 1;
    while (i < cumulative.length - 1 && cumulative[i] < s)
        i++;
    const base = nodes[i - 1].t, target = s - cumulative[i - 1], right = nodes[i].t, localTotal = localLength(curve, base, right), desired = localTotal * (target / Math.max(1e-30, cumulative[i] - cumulative[i - 1]));
    let lo = base, hi = right;
    for (let k = 0; k < 36; k++) {
        const mid = (lo + hi) / 2;
        if (localLength(curve, base, mid) < desired)
            lo = mid;
        else
            hi = mid;
    }
    const t = s === 0 ? nodes[0].t : s === total ? nodes.at(-1)!.t : (lo + hi) / 2;
    return { t, position: safeEval(curve, t) };
}
export function analyzeArcLengthWorkflow(curve: AnyCurve, options: {
    tolerance?: number;
    count?: number;
    budget?: number;
} = {}): ArcLengthWorkflow {
    if (options.count !== undefined && (!Number.isInteger(options.count) || options.count < 2 || options.count > 512) || options.budget !== undefined && (!Number.isInteger(options.budget) || options.budget < 128 || options.budget > 8192))
        throw new Error("Distance sampling needs an integer count of 2–512 and an integer budget of 128–8192.");
    const tolerance = options.tolerance ?? 1e-4, count = Math.max(2, Math.min(512, Math.floor(options.count ?? 65))), budget = Math.max(128, Math.min(8192, Math.floor(options.budget ?? 4096)));
    const coarse = workflowSamples(curve, tolerance, budget), fine = workflowSamples(curve, tolerance / 4, budget), length = chordLength(fine.nodes), coarseLength = chordLength(coarse.nodes), complete = fine.coverage > .999999999 && length > 1e-14;
    const ideal = length / (count - 1), equalSamples: ArcLengthWorkflow["equalSamples"] = [];
    if (complete)
        for (let i = 0; i < count; i++) {
            const s = i * length / (count - 1), p = invertWorkflowDistance(curve, fine.nodes, s), previous = equalSamples.at(-1), intervalLength = previous ? localLength(curve, previous.t, p.t) : 0;
            equalSamples.push({ ...p, s, intervalLength, residual: previous ? intervalLength - ideal : 0 });
        }
    const residuals = equalSamples.slice(1).map(s => s.residual), seamGap = distance(safeEval(curve, curve.domain.tMin), safeEval(curve, curve.domain.tMax));
    return { tolerance, count, nodes: fine.nodes, length, coarseLength, difference: Math.abs(length - coarseLength), coverage: fine.coverage, complete, seamGap,
        spacing: { max: residuals.length ? Math.max(...residuals.map(Math.abs)) : 0, rms: residuals.length ? Math.sqrt(residuals.reduce((sum, v) => sum + v * v, 0) / residuals.length) : 0 }, equalSamples,
        warnings: [...coarse.warnings, ...fine.warnings, ...(!complete ? ["A global arc-length axis and distance probes are withheld because the path has invalid gaps or zero measurable length."] : []), ...(curve.domain.closed && seamGap > tolerance ? ["Declared closure does not meet the geometric tolerance; no fictitious closing segment was added."] : []), "Successive chord estimates and spacing residuals are empirical numerical diagnostics, not proven error bounds."],
        method: "Two adaptive sample studies (requested tolerance and tolerance/4); chord-length accumulation; bracketed distance inversion using eight-chord local quadrature, followed by independent interval-spacing residual measurements." };
}
