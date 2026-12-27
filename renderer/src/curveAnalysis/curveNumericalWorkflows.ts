import { sampleCurveRobust, type AnyCurve, type SplineCurve } from "@math3d/core";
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
export function workflowSamples(curve: AnyCurve, tolerance: number, budget = 2048, mode: "hybrid" | "arc-length" = "hybrid"): {
    nodes: CurveNode[];
    coverage: number;
    warnings: string[];
    samplingLimited: boolean;
    sampleBudgetLimited: boolean;
    chordExcess: number | null;
    hasInvalidEvaluations: boolean;
} {
    if (!Number.isFinite(tolerance) || tolerance <= 0)
        throw new Error("Enter a positive finite geometric tolerance.");
    const { tMin, tMax, breakpoints = [] } = curve.domain;
    const knots = (curve as Partial<SplineCurve>).spline?.knotVector ?? [];
    const boundaries = [...new Set([...breakpoints, ...knots].filter(t => t > tMin && t < tMax))].sort((a, b) => a - b);
    const omitBoundaries = boundaries.length + 2 > budget;
    // Keep room for adaptive refinement when the knots alone exceed the budget.
    const boundaryCount = omitBoundaries ? Math.floor(budget * .75) : boundaries.length;
    const retainedBoundaries = omitBoundaries
        ? Array.from({ length: boundaryCount }, (_, i) => boundaries[Math.floor((i + .5) * boundaries.length / boundaryCount)])
        : boundaries;
    const result = sampleCurveRobust(curve, {
        mode, tolerance, minimumSamples: Math.min(65, budget - retainedBoundaries.length),
        maximumSamples: budget, maximumEvaluations: Math.min(100000, budget * 24), maxDepth: 20,
        breakpoints: retainedBoundaries,
    });
    const nodes = result.samples.map(s => {
        const p = point3(s.point);
        return { t: s.t, p, valid: s.valid !== false && finitePoint(p) };
    });
    let validSpan = 0;
    for (let i = 1; i < nodes.length; i++)
        if (nodes[i - 1].valid && nodes[i].valid)
            validSpan += nodes[i].t - nodes[i - 1].t;
    return {
        nodes,
        coverage: validSpan / (tMax - tMin),
        warnings: [
            ...(omitBoundaries ? [`The ${budget}-sample budget could not retain all ${boundaries.length} interior breakpoints or spline knots.`] : []),
            ...new Set(result.diagnostics.map(d => d.message)),
        ],
        samplingLimited: omitBoundaries || result.diagnostics.some(d =>
            d.code === "maximum-depth" || d.code === "maximum-samples" || d.code === "maximum-evaluations"),
        sampleBudgetLimited: omitBoundaries || result.diagnostics.some(d => d.code === "maximum-samples"),
        chordExcess: result.statistics.remainingChordExcess ?? null,
        hasInvalidEvaluations: result.diagnostics.some(d => d.code === "invalid-evaluation"),
    };
}
type Segment = {
    a: CurveNode;
    b: CurveNode;
    index: number;
};
type BracketedContact = {
    contact: CurveContact;
    spanA: Segment;
    spanB: Segment;
};
const segments = (nodes: CurveNode[]) => nodes.slice(1).flatMap((b, i) => nodes[i].valid && b.valid ? [{ a: nodes[i], b, index: i }] : []);
const parameterRoundoff = (a: number, b: number) => 4 * Number.EPSILON * Math.max(Math.abs(a), Math.abs(b));
const nearSpanEndpoint = (t: number, endpoint: number, span: Segment) =>
    Math.abs(t - endpoint) <= Math.max((span.b.t - span.a.t) * 1e-6, parameterRoundoff(t, endpoint));

function sameContactParameter(t: number, span: Segment, otherT: number, otherSpan: Segment, domain: AnyCurve["domain"]) {
    if (span.index === otherSpan.index) return true;
    const ordered = span.index < otherSpan.index;
    const earlier = ordered ? span : otherSpan, later = ordered ? otherSpan : span;
    const earlierT = ordered ? t : otherT, laterT = ordered ? otherT : t;
    // Both refinements must reach the same boundary. Adjacent spans can contain separate visits.
    if (earlier.b.t === later.a.t)
        return nearSpanEndpoint(earlierT, earlier.b.t, earlier) && nearSpanEndpoint(laterT, later.a.t, later);
    return !!domain.closed && earlier.a.t === domain.tMin && later.b.t === domain.tMax
        && nearSpanEndpoint(earlierT, earlier.a.t, earlier) && nearSpanEndpoint(laterT, later.b.t, later);
}

function includesOverlapParameter(t: number, [start, end]: [number, number]) {
    const lo = Math.min(start, end), hi = Math.max(start, end);
    const slack = Math.max((hi - lo) * 1e-9, parameterRoundoff(lo, hi));
    return t >= lo - slack && t <= hi + slack;
}

function segmentClosest(a: Segment, b: Segment) {
    const u = sub(a.b.p, a.a.p), v = sub(b.b.p, b.a.p), w = sub(a.a.p, b.a.p), aa = dot(u, u), bb = dot(u, v), cc = dot(v, v), dd = dot(u, w), ee = dot(v, w), den = aa * cc - bb * bb;
    let s = aa < 1e-28 ? 0 : clamp(den > 1e-28 ? (bb * ee - cc * dd) / den : -dd / aa), t = cc < 1e-28 ? 0 : clamp((bb * s + ee) / cc);
    s = aa < 1e-28 ? 0 : clamp((bb * t - dd) / aa);
    t = cc < 1e-28 ? 0 : clamp((bb * s + ee) / cc);
    return { s, t, d: distance(add(a.a.p, scale(u, s)), add(b.a.p, scale(v, t))) };
}
const edgeVector = (edge: Segment) => sub(edge.b.p, edge.a.p);
const unitVector = (v: Point3, length: number): Point3 => ({ x: v.x / length, y: v.y / length, z: v.z / length });
const edgePoint = (edge: Segment, fraction: number) => ({
    t: fraction === 0 ? edge.a.t : fraction === 1 ? edge.b.t : edge.a.t + fraction * (edge.b.t - edge.a.t),
    p: add(scale(edge.a.p, 1 - fraction), scale(edge.b.p, fraction)),
});
const cross = (a: Point3, b: Point3): Point3 => ({
    x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x,
});

function recordedSegmentClosest(a: Segment, b: Segment) {
    const u = edgeVector(a), v = edgeVector(b);
    const lu = norm(u), lv = norm(v);
    const unitU = lu ? unitVector(u, lu) : u, unitV = lv ? unitVector(v, lv) : v;
    const between = sub(b.a.p, a.a.p);
    const n = cross(unitU, unitV), den = dot(n, n);
    const distanceAt = (s: number, t: number) => distance(edgePoint(a, s).p, edgePoint(b, t).p);
    if (den > 0) {
        const s = dot(cross(between, unitV), n) / den / lu;
        const t = dot(cross(between, unitU), n) / den / lv;
        if (s >= 0 && s <= 1 && t >= 0 && t <= 1) return { s, t, d: distanceAt(s, t) };
    }

    // When the infinite-line minimizer lies outside the edges, the minimum is on their boundary.
    const project = (point: Point3, origin: Point3, direction: Point3, length: number) =>
        length ? clamp(dot(sub(point, origin), direction) / length) : 0;
    const endpoints = [
        [0, project(a.a.p, b.a.p, unitV, lv)], [1, project(a.b.p, b.a.p, unitV, lv)],
        [project(b.a.p, a.a.p, unitU, lu), 0], [project(b.b.p, a.a.p, unitU, lu), 1],
    ];
    let best = { s: 0, t: 0, d: Infinity };
    for (const [s, t] of endpoints) {
        const d = distanceAt(s, t);
        if (d < best.d) best = { s, t, d };
    }
    return best;
}

function boxDistance(a: Segment, b: Segment) {
    let sum = 0, largestGap = 0;
    for (const axis of ["x", "y", "z"] as const) {
        const gap = Math.max(0, Math.min(a.a.p[axis], a.b.p[axis]) - Math.max(b.a.p[axis], b.b.p[axis]), Math.min(b.a.p[axis], b.b.p[axis]) - Math.max(a.a.p[axis], a.b.p[axis]));
        largestGap = Math.max(largestGap, gap);
        sum += gap * gap;
    }
    // Squaring a finite gap can overflow. The largest axis gap is still a safe lower bound.
    return Number.isFinite(sum) ? Math.sqrt(sum) : largestGap;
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
    kind: "crossing" | "tangent" | "overlap" | "near-contact" | "singular-contact" | "vertex-contact" | "closest";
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
    samplingLimited: boolean;
    recordedEdges?: true;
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
    const as = workflowSamples(a, tolerance / 8, budget), bs = mode === "self" ? as : workflowSamples(b, tolerance / 8, budget);
    return scanCurveContacts(a, b, as, bs, tolerance, mode, false);
}

export const RECORDED_CONTACT_EDGE_PAIR_LIMIT = 1_000_000;

function checkRecordedContactInputs(tolerance: number, comparisons: number) {
    if (!Number.isFinite(tolerance) || tolerance <= 0)
        throw new Error("Enter a positive finite geometric tolerance.");
    if (comparisons > RECORDED_CONTACT_EDGE_PAIR_LIMIT)
        throw new Error(`The ${RECORDED_CONTACT_EDGE_PAIR_LIMIT.toLocaleString("en-US")} edge-pair limit was exceeded. Shorten or simplify the input.`);
}

type ContactGrid = Pick<ReturnType<typeof workflowSamples>, "nodes" | "coverage" | "samplingLimited" | "warnings">;

const recordedContactGrid = (path: readonly (readonly number[])[], { tMin, tMax }: AnyCurve["domain"]): ContactGrid => ({
    nodes: path.map(([x, y, z], i) => ({
        t: i === path.length - 1 ? tMax : tMin + (i / (path.length - 1)) * (tMax - tMin),
        p: { x, y, z: z ?? 0 }, valid: true,
    })),
    coverage: 1, samplingLimited: false, warnings: [],
});

export function analyzeRecordedPairContacts(a: AnyCurve, b: AnyCurve,
    aPath: readonly (readonly number[])[], bPath: readonly (readonly number[])[], tolerance: number,
    mode: "pair" | "closest" = "pair"): CurveContactStudy {
    checkRecordedContactInputs(tolerance, (aPath.length - 1) * (bPath.length - 1));
    return scanCurveContacts(a, b, recordedContactGrid(aPath, a.domain), recordedContactGrid(bPath, b.domain), tolerance, mode, true);
}

export function analyzeRecordedSelfContacts(curve: AnyCurve, path: readonly (readonly number[])[], tolerance: number): CurveContactStudy {
    const edgeCount = path.length - 1;
    checkRecordedContactInputs(tolerance, edgeCount * (edgeCount - 1) / 2);
    const grid = recordedContactGrid(path, curve.domain);
    return scanCurveContacts(curve, curve, grid, grid, tolerance, "self", true);
}

function scanCurveContacts(a: AnyCurve, b: AnyCurve, as: ContactGrid, bs: ContactGrid,
    tolerance: number, mode: CurveContactStudy["mode"], recordedEdges: boolean): CurveContactStudy {
    const aSpans = segments(as.nodes), bSpans = as === bs ? aSpans : segments(bs.nodes);
    if (recordedEdges && [...aSpans, ...bSpans].some(edge => !Number.isFinite(norm(edgeVector(edge))) || !(edge.a.t < edge.b.t)))
        throw new Error("The recorded edges exceed the supported coordinate or parameter precision.");
    const recordedSelf = recordedEdges && mode === "self";
    const selfDomain = recordedSelf && a.domain.closed && distance(as.nodes[0].p, as.nodes.at(-1)!.p) !== 0
        ? { ...a.domain, closed: false } : a.domain;
    // Repeated coordinates do not create an edge between the two neighboring real edges.
    const aseg = recordedSelf ? aSpans.filter(edge => distance(edge.a.p, edge.b.p) > 0) : aSpans;
    const bseg = recordedSelf ? aseg : bSpans;
    const solveClosest = recordedEdges ? recordedSegmentClosest : segmentClosest;
    const locate = (sa: Segment, sb: Segment, s: number, t: number) => {
        if (!recordedEdges)
            return refineClosest(a, b, sa.a.t + s * (sa.b.t - sa.a.t), sb.a.t + t * (sb.b.t - sb.a.t), sa, sb);
        const pa = edgePoint(sa, s), pb = edgePoint(sb, t);
        return { tA: pa.t, tB: pb.t, a: pa.p, b: pb.p, residual: distance(pa.p, pb.p), iterations: 0 };
    };
    const contacts: BracketedContact[] = [];
    let best: {
        a: Segment;
        b: Segment;
        s: number;
        t: number;
        d: number;
    } | null = null;
    const overlapIntervals: CurveContact[] = [];
    let overlapsLimited = false;
    for (const [indexA, sa] of aseg.entries())
        for (let indexB = recordedSelf ? indexA + 1 : 0; indexB < bseg.length; indexB++) {
            const sb = bseg[indexB];
            const adjacent = recordedSelf && (indexB === indexA + 1 ||
                selfDomain.closed && indexA === 0 && indexB === bseg.length - 1);
            if (mode === "self" && !recordedSelf && (sb.index <= sa.index + 1 || a.domain.closed && sa.index === 0 && sb.index >= as.nodes.length - 2))
                continue;
            if (boxDistance(sa, sb) > Math.max(mode === "closest" ? 0 : tolerance, best?.d ?? Infinity))
                continue;
            const seed = solveClosest(sa, sb);
            if (recordedEdges && !Number.isFinite(seed.d))
                throw new Error("The separation between recorded edges exceeds the supported coordinate range.");
            if (!adjacent && (!best || seed.d < best.d))
                best = { a: sa, b: sb, ...seed };
            if (seed.d > tolerance * 1.5 || mode === "closest")
                continue;
            const u = sub(sa.b.p, sa.a.p), v = sub(sb.b.p, sb.a.p), lu = norm(u), lv = norm(v);
            const directionA = lu ? unitVector(u, lu) : u, directionB = lv ? unitVector(v, lv) : v;
            const parallel = recordedEdges
                ? Math.min(lu, lv) > 0 && norm(cross(directionA, directionB)) < 1e-7
                : lu > 1e-14 && lv > 1e-14 && norm(sub(scale(u, 1 / lu), scale(v, dot(u, v) < 0 ? -1 / lv : 1 / lv))) < 1e-7;
            const projection = (p: Point3) => recordedEdges && lu
                ? dot(sub(p, sa.a.p), directionA) / lu
                : dot(sub(p, sa.a.p), u) / Math.max(lu * lu, 1e-30);
            const c = projection(sb.a.p), d = projection(sb.b.p), lo = Math.max(0, Math.min(c, d)), hi = Math.min(1, Math.max(c, d));
            const bFraction = (fraction: number) => clamp((fraction - c) / (d - c));
            const overlapAt = (fraction: number) => distance(edgePoint(sa, fraction).p, edgePoint(sb, bFraction(fraction)).p);
            if (parallel && (hi - lo) * lu > tolerance && (recordedEdges
                ? Math.max(overlapAt(lo), overlapAt(hi)) < tolerance / 8
                : distance(add(sa.a.p, scale(u, c)), sb.a.p) < tolerance / 8)) {
                const fraction = (lo + hi) / 2, tA = sa.a.t + fraction * (sa.b.t - sa.a.t);
                const p = recordedEdges ? edgePoint(sa, fraction).p : safeEval(a, tA);
                const q = recordedEdges ? bFraction(fraction) : clamp(dot(sub(p, sb.a.p), v) / (lv * lv));
                const tB = sb.a.t + q * (sb.b.t - sb.a.t);
                const other = recordedEdges ? edgePoint(sb, q).p : safeEval(b, tB);
                const candidate: CurveContact = { kind: "overlap", tA, tB, a: p, b: other, residual: recordedEdges ? distance(p, other) : seed.d, iterations: 0,
                    intervalA: [sa.a.t + lo * (sa.b.t - sa.a.t), sa.a.t + hi * (sa.b.t - sa.a.t)], intervalB: [sb.a.t + bFraction(lo) * (sb.b.t - sb.a.t), sb.a.t + bFraction(hi) * (sb.b.t - sb.a.t)] };
                if (adjacent && (!best || candidate.residual < best.d))
                    best = { a: sa, b: sb, s: fraction, t: q, d: candidate.residual };
                const matchingEnd = (end: number, start: number) => Math.abs(end - start)
                    <= parameterRoundoff(end, start);
                const touching = recordedEdges ? matchingEnd : (end: number, start: number) => Math.abs(end - start) < 1e-9;
                const previous = overlapIntervals.find(r => r.intervalA && touching(r.intervalA[1], candidate.intervalA![0])
                    && touching(r.intervalB![1], candidate.intervalB![0]));
                if (previous) {
                    previous.intervalA![1] = candidate.intervalA![1];
                    previous.intervalB![1] = candidate.intervalB![1];
                }
                else if (!recordedEdges || overlapIntervals.length < 256)
                    overlapIntervals.push(candidate);
                else overlapsLimited = true;
                continue;
            }
            if (adjacent) continue;
            const hit = locate(sa, sb, seed.s, seed.t);
            if (!Number.isFinite(hit.residual) || hit.residual > tolerance)
                continue;
            let kind: CurveContact["kind"] = "near-contact";
            if (hit.residual <= tolerance * .001) {
                const atEdgeEnd = (fraction: number) => fraction <= 1e-12 || fraction >= 1 - 1e-12;
                if (recordedEdges)
                    kind = atEdgeEnd(seed.s) || atEdgeEnd(seed.t) ? "vertex-contact" : "crossing";
                else {
                    const ta = tangent(a, hit.tA), tb = tangent(b, hit.tB);
                    const speedA = norm(ta), speedB = norm(tb);
                    if (Math.min(speedA, speedB) < 1e-10) kind = "singular-contact";
                    else {
                        // Compare unit directions directly, also allowing antiparallel tangents.
                        const directionGap = norm(sub(scale(ta, 1 / speedA), scale(tb, (dot(ta, tb) < 0 ? -1 : 1) / speedB)));
                        kind = directionGap < 1e-6 ? "tangent" : "crossing";
                    }
                }
            }
            const previous = contacts.findIndex(({ contact, spanA, spanB }) =>
                sameContactParameter(hit.tA, sa, contact.tA, spanA, selfDomain)
                && sameContactParameter(hit.tB, sb, contact.tB, spanB, recordedSelf ? selfDomain : b.domain)
                && distance(contact.a, hit.a) < tolerance * 4 && distance(contact.b, hit.b) < tolerance * 4);
            if (previous < 0 && contacts.length < 256)
                contacts.push({ contact: { ...hit, kind }, spanA: sa, spanB: sb });
            else if (previous >= 0 && hit.residual < contacts[previous].contact.residual)
                contacts[previous] = { contact: { ...hit, kind }, spanA: sa, spanB: sb };
        }
    const overlaps = overlapIntervals.sort((x, y) => x.tA - y.tA).slice(0, 256);
    const filtered = contacts.map(({ contact }) => contact).filter(contact => !overlaps.some(overlap =>
        overlap.intervalA && overlap.intervalB && includesOverlapParameter(contact.tA, overlap.intervalA)
        && includesOverlapParameter(contact.tB, overlap.intervalB)));
    const closest = best ? { ...locate(best.a, best.b, best.s, best.t), kind: "closest" as const } : null;
    const candidateLimit = contacts.length >= 256 || overlapIntervals.length > 256 || overlapsLimited
        || recordedEdges && overlaps.length + filtered.length > 256;
    return { mode, tolerance, contacts: mode === "closest" ? closest ? [closest] : [] : [...overlaps, ...filtered].slice(0, 256), closest, coverageA: as.coverage, coverageB: bs.coverage, samplesA: as.nodes.length, samplesB: bs.nodes.length, samplingLimited: as.samplingLimited || bs.samplingLimited,
        ...(recordedEdges ? { recordedEdges: true as const } : {}),
        method: recordedEdges && mode === "closest"
            ? "Minimized 3D separation over recorded edge pairs using segment bounds and linear closest-point parameters. Tolerances classify the same minimum."
            : recordedEdges
            ? `Compared recorded polyline edges with segment bounds and linear closest-point parameters. Duplicate and overlap checks use both source parameters.${recordedSelf ? " Adjacent pairs and the closed seam contribute only when their edges overlap over an interval." : ""}`
            : "Adaptive geometric/tangent sampling with retained spline knots; segment bounds and closest-point seeds; bounded two-parameter refinement on the original curves. Duplicate and overlap checks use both source parameters. Tangency uses a 1e-6 threshold on the gap between normalized tangent directions, allowing opposite orientation. Overlap candidates come from sampled collinear spans.",
        warnings: [...as.warnings, ...(as === bs ? [] : bs.warnings), recordedEdges && mode === "closest"
            ? "One minimizing pair is shown. Tied minima may exist. The distance describes the stored polylines at floating-point precision."
            : recordedEdges
            ? "Contact classes use the requested tolerance and floating-point edge geometry. Vertex contacts carry no smooth tangent classification."
            : "Finite sampling cannot certify completeness, exact contact, or a global minimum. Near-contact rows are distinguished from refined crossings/tangencies.",
            ...(contacts.some(({ contact }) => contact.kind === "singular-contact") ? ["A contact has a stationary source tangent; no regular crossing/tangency classification is claimed there."] : []),
            ...(candidateLimit ? ["The 256 candidate limit was reached; refine or restrict the domains."] : [])] };
}
export type ArcLengthWorkflow = {
    kind: "adaptive-chords";
    tolerance: number;
    count: number;
    nodes: CurveNode[];
    length: number;
    coarseLength: number;
    difference: number | null;
    coarseChordExcess: number | null;
    fineChordExcess: number | null;
    coverage: number;
    coarseCoverage: number;
    coarseSamples: number;
    sameGrid: boolean;
    samplingLimited: boolean;
    sampleBudgetLimited: boolean;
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
export function chordDistances(nodes: Pick<CurveNode, "p" | "valid">[]): number[] {
    const cumulative = [0];
    for (let i = 1; i < nodes.length; i++) {
        const a = nodes[i - 1], b = nodes[i];
        cumulative.push(cumulative[i - 1] + (a.valid && b.valid ? distance(a.p, b.p) : 0));
    }
    return cumulative;
}

function localLength(curve: AnyCurve, a: number, b: number) {
    let total = 0, p = safeEval(curve, a);
    for (let i = 1; i <= 8; i++) {
        const q = safeEval(curve, i === 8 ? b : a + (b - a) * (i / 8));
        if (!finitePoint(q) || !finitePoint(p)) return NaN;
        total += distance(p, q);
        p = q;
    }
    return total;
}

export function distanceSegmentEnd(cumulative: readonly number[], s: number) {
    let low = 1, high = cumulative.length - 1;
    while (low < high) {
        const mid = Math.floor((low + high) / 2);
        if (cumulative[mid] < s) low = mid + 1;
        else high = mid;
    }
    return low;
}

function invertRetainedDistance(curve: AnyCurve, nodes: CurveNode[], cumulative: number[], s: number) {
    const total = cumulative.at(-1)!;
    const low = distanceSegmentEnd(cumulative, s);
    const node = s === 0 ? nodes[0] : s === total ? nodes.at(-1)! : s === cumulative[low] ? nodes[low] : null;
    if (node) return { t: node.t, position: node.p };
    const base = nodes[low - 1].t, right = nodes[low].t;
    const ratio = (s - cumulative[low - 1]) / (cumulative[low] - cumulative[low - 1]);
    const desired = localLength(curve, base, right) * ratio;
    if (!Number.isFinite(desired)) return null;
    let lo = base, hi = right;
    for (let k = 0; k < 36; k++) {
        const mid = lo + (hi - lo) / 2;
        const length = localLength(curve, base, mid);
        if (!Number.isFinite(length)) return null;
        if (length < desired) lo = mid;
        else hi = mid;
    }
    const t = lo + (hi - lo) / 2;
    const position = safeEval(curve, t);
    return finitePoint(position) ? { t, position } : null;
}

export function invertWorkflowDistance(curve: AnyCurve, nodes: CurveNode[], s: number) {
    const cumulative = chordDistances(nodes);
    const total = cumulative.at(-1)!;
    if (nodes.length < 2 || !Number.isFinite(total) || total <= 1e-14 || nodes.some(n => !n.valid) || !Number.isFinite(s) || s < 0 || s > total)
        throw new Error("A distance probe needs a complete valid path and a distance inside its retained length.");
    const result = invertRetainedDistance(curve, nodes, cumulative, s);
    if (!result) throw new Error("A curve evaluation failed while refining the distance probe.");
    return result;
}

export const ARC_LENGTH_SAMPLE_BUDGET = { min: 128, max: 8192 };

export function analyzeArcLengthWorkflow(curve: AnyCurve, options: {
    tolerance?: number;
    count?: number;
    budget?: number;
} = {}): ArcLengthWorkflow {
    if (options.count !== undefined && (!Number.isInteger(options.count) || options.count < 2 || options.count > 512) || options.budget !== undefined && (!Number.isInteger(options.budget) || options.budget < ARC_LENGTH_SAMPLE_BUDGET.min || options.budget > ARC_LENGTH_SAMPLE_BUDGET.max))
        throw new Error("Distance sampling needs an integer count of 2–512 and an integer budget of 128–8192.");
    const tolerance = options.tolerance ?? 1e-4, count = options.count ?? 65, budget = options.budget ?? 4096;
    const coarse = workflowSamples(curve, tolerance, budget, "arc-length");
    const fine = workflowSamples(curve, tolerance / 4, budget, "arc-length");
    const cumulative = chordDistances(fine.nodes);
    const length = cumulative.at(-1)!, coarseLength = chordDistances(coarse.nodes).at(-1)!;
    const coversPath = (grid: typeof fine) => !grid.hasInvalidEvaluations
        && grid.nodes[0]?.t === curve.domain.tMin && grid.nodes.at(-1)?.t === curve.domain.tMax
        && grid.nodes.every(n => n.valid);
    const coarseCovered = coversPath(coarse), fineCovered = coversPath(fine);
    let complete = fineCovered && Number.isFinite(length) && length > 1e-14;
    let inversionFailed = false;
    const ideal = length / (count - 1), equalSamples: ArcLengthWorkflow["equalSamples"] = [];
    if (complete) {
        let nextNode = 1;
        for (let i = 0; i < count; i++) {
            const s = length * (i / (count - 1));
            const p = invertRetainedDistance(curve, fine.nodes, cumulative, s);
            const previous = equalSamples.at(-1);
            let intervalLength = 0;
            if (previous && p) {
                // Measure each output interval on the original curve without cutting across retained knots.
                let start = previous.t;
                while (nextNode < fine.nodes.length && fine.nodes[nextNode].t < p.t) {
                    const end = fine.nodes[nextNode++].t;
                    intervalLength += localLength(curve, start, end);
                    start = end;
                }
                if (start < p.t) intervalLength += localLength(curve, start, p.t);
                if (fine.nodes[nextNode]?.t === p.t) nextNode++;
            }
            if (!p || !Number.isFinite(intervalLength)) {
                complete = false;
                inversionFailed = true;
                equalSamples.length = 0;
                break;
            }
            equalSamples.push({ ...p, s, intervalLength, residual: previous ? intervalLength - ideal : 0 });
        }
    }
    const sameGrid = coarse.nodes.length === fine.nodes.length && coarse.nodes.every((node, i) => node.t === fine.nodes[i].t);
    const difference = coarseCovered && fineCovered && !inversionFailed && Number.isFinite(length) && Number.isFinite(coarseLength)
        ? Math.abs(length - coarseLength) : null;
    const sampleBudgetLimited = coarse.sampleBudgetLimited || fine.sampleBudgetLimited;
    const residuals = equalSamples.slice(1).map(s => s.residual), seamGap = distance(safeEval(curve, curve.domain.tMin), safeEval(curve, curve.domain.tMax));
    return { kind: "adaptive-chords", tolerance, count, nodes: fine.nodes, length, coarseLength, difference, coverage: fine.coverage, coarseCoverage: coarse.coverage,
        coarseChordExcess: coarseCovered ? coarse.chordExcess : null, fineChordExcess: fineCovered && !inversionFailed ? fine.chordExcess : null,
        coarseSamples: coarse.nodes.length, sameGrid, samplingLimited: coarse.samplingLimited || fine.samplingLimited, sampleBudgetLimited, complete, seamGap,
        spacing: { max: residuals.length ? Math.max(...residuals.map(Math.abs)) : 0, rms: residuals.length ? Math.hypot(...residuals) / Math.sqrt(residuals.length) : 0 }, equalSamples,
        warnings: [
            ...new Set([...coarse.warnings, ...fine.warnings]),
            ...(!complete ? ["A global arc-length axis and distance probes require a complete valid path with finite, nonzero measurable length."] : []),
            ...(sampleBudgetLimited ? ["The sample budget limited arc-length refinement. The estimate may still change with more samples."] : []),
            ...(sameGrid ? ["Both tolerances produced the same sample grid. A zero difference does not establish accuracy."] : []),
            ...(curve.domain.closed && seamGap > tolerance ? ["Declared closure does not meet the geometric tolerance. Length follows the original parameter domain."] : []),
            "Chord excess, successive length differences and spacing residuals are empirical numerical diagnostics.",
        ],
        method: "Adaptive arc-length sampling starts with retained spline knots and refines the spans where interior probes add the most length over the retained chords. The requested target and target/4 apply to total observed chord excess. Distance inversion uses bracketed eight-chord quadrature. Spacing residuals use separate eight-chord measurements across retained sample spans." };
}
