import type { Curve3D, Vec3 } from "@math3d/core";
import type { CanonicalCurveDefinition } from "./contracts";
import { datumPlaneSignedDistance, interpolateDatumEdge, isRecordedDatumPolyline, recordedDatumVertices, type CurveDatumPlane } from "./curveDatumPlane";
import { curveFromSceneDefinition } from "./curveScene";
import { makeWorkflowEvidence, workflowSource, type EvidenceCell } from "./curveWorkflowEvidence";

export const PLANE_CROSSING_SAMPLES = { min: 65, max: 4096, initial: 513 };
const MAX_CROSSING_BRACKETS = 256;
const MAX_REFINEMENT_STEPS = 48;
const MAX_RECORDED_ROWS = 256;
const columns = ["Result", "t", "Interval end", "x", "y", "z", "Direction", "Plane residual"];

export type CurvePlaneSettings = CurveDatumPlane & { tolerance: number; samples: number };
type PlaneSample = { t: number; point: Vec3; signed: number };
type Crossing = { t: number; point: Vec3; direction: "Negative to positive" | "Positive to negative"; residual: number };
type ParameterInterval = [number, number];
type RecordedPlaneRow =
    | ({ kind: "Crossing" } & Crossing)
    | { kind: "Vertex touch" | "Near-plane vertex"; t: number; point: Vec3; residual: number }
    | { kind: "Coplanar or near-plane interval" | "Unresolved sign change"; t: number; end: number };

export function recordedPlaneRowLabel(row: RecordedPlaneRow, domainStart: number) {
    if (row.kind === "Crossing" && row.t === domainStart) return "Seam crossing";
    if ("end" in row && row.end < row.t) return `${row.kind} (wraps at seam)`;
    return row.kind;
}

const samePoint = (a: Vec3, b: Vec3) => a.x === b.x && a.y === b.y && a.z === b.z;

function planeSampler(curve: Curve3D, plane: CurveDatumPlane) {
    const distance = datumPlaneSignedDistance(plane);
    return (t: number): PlaneSample | null => {
        const point = curve.eval(t);
        const signed = distance(point);
        return [point.x, point.y, point.z, signed].every(Number.isFinite) ? { t, point, signed } : null;
    };
}

const oppositeSides = (left: PlaneSample, right: PlaneSample) => (left.signed < 0) !== (right.signed < 0);
const makeCrossing = (left: PlaneSample, { t, point, signed }: PlaneSample): Crossing => ({
    t, point, residual: Math.abs(signed), direction: left.signed < 0 ? "Negative to positive" : "Positive to negative",
});

function refineCrossing(sampleAt: (t: number) => PlaneSample | null, left: PlaneSample, right: PlaneSample, tolerance: number) {
    for (let step = 0; step < MAX_REFINEMENT_STEPS; step++) {
        const midpoint = left.t + (right.t - left.t) / 2;
        if (midpoint === left.t || midpoint === right.t) return null;
        const sample = sampleAt(midpoint);
        if (!sample) return null;
        if (Math.abs(sample.signed) <= tolerance) return sample;
        if (oppositeSides(left, sample)) right = sample;
        else left = sample;
    }
    return null;
}

function measureRecordedPlaneCrossings(definition: CanonicalCurveDefinition, { normal, offset, tolerance }: CurvePlaneSettings) {
    const { min, max } = definition.domain, span = max - min;
    if (!Number.isFinite(span) || span <= 0) throw new Error("Plane crossings require a finite increasing parameter domain.");
    const distance = datumPlaneSignedDistance({ normal, offset });
    const vertices = recordedDatumVertices(definition, distance);
    const edgeCount = vertices.length - 1;
    const path = vertices.map((vertex, i) => ({ ...vertex, t: i === edgeCount ? max : min + span * (i / edgeCount) }));
    if (path.some(({ t }, i) => i > 0 && t <= path[i - 1].t))
        throw new Error("The recorded edges exceed the supported parameter precision.");

    const closed = definition.domain.closed && samePoint(path[0].point, path[edgeCount].point);
    const withinTolerance = (vertex: PlaneSample | undefined) => !!vertex && Math.abs(vertex.signed) <= tolerance;
    // Break the cyclic traversal at an off-plane vertex so the scan sees a seam-spanning run once.
    const start = closed ? path.findIndex(vertex => !withinTolerance(vertex)) : -1;
    const scan = start > 0 ? [...path.slice(start, edgeCount), ...path.slice(0, start + 1)] : path;
    const rows: RecordedPlaneRow[] = [];
    let omitted = 0;
    const add = (row: RecordedPlaneRow) => {
        if (rows.length >= MAX_RECORDED_ROWS) omitted++;
        else rows.push(row);
    };
    const edgeChangesSide = (left: PlaneSample, right: PlaneSample) =>
        left.signed !== 0 && right.signed !== 0 && oppositeSides(left, right);
    const testEdge = (left: PlaneSample, right: PlaneSample) => {
        if (!edgeChangesSide(left, right)) return;
        const { point, fraction } = interpolateDatumEdge(left, right);
        const end = right.t < left.t ? max : right.t;
        const t = left.t + (end - left.t) * fraction;
        const signed = distance(point);
        if (!(t > min && t < max) || !Number.isFinite(signed) || Math.abs(signed) > tolerance)
            add({ kind: "Unresolved sign change", t: left.t, end });
        else add({ kind: "Crossing", ...makeCrossing(left, { point, t, signed }) });
    };

    for (let i = 0; i < scan.length; i++) {
        const first = scan[i];
        if (!withinTolerance(first)) {
            const next = scan[i + 1];
            if (next && !withinTolerance(next)) testEdge(first, next);
            continue;
        }

        const left = scan[i - 1];
        let distinct = false;
        while (withinTolerance(scan[i + 1])) {
            distinct ||= !samePoint(first.point, scan[i + 1].point);
            i++;
        }
        const last = scan[i], right = scan[i + 1];
        if (left) testEdge(left, first);
        if (distinct) add({ kind: "Coplanar or near-plane interval", t: first.t, end: last.t });
        else if (left && right) {
            const vertex = first.t > last.t ? path[0] : first;
            if (vertex.signed === 0) {
                if (oppositeSides(left, right)) add({ kind: "Crossing", ...makeCrossing(left, vertex) });
                else add({ kind: "Vertex touch", t: vertex.t, point: vertex.point, residual: 0 });
            } else if (!edgeChangesSide(left, first) && !edgeChangesSide(last, right)) {
                add({ kind: "Near-plane vertex", t: vertex.t, point: vertex.point, residual: Math.abs(vertex.signed) });
            }
        }
        if (right) testEdge(last, right);
    }

    if (closed) rows.sort((a, b) => a.t - b.t);
    const crossings = rows.flatMap(row => {
        if (row.kind !== "Crossing") return [];
        const { t, point, direction, residual } = row;
        return [{ t, point, direction, residual }];
    });
    const intervals = rows.filter(row => row.kind === "Coplanar or near-plane interval").length;
    const unresolved = rows.filter(row => row.kind === "Unresolved sign change").length;
    const warnings = [];
    if (definition.domain.closed && !closed) warnings.push("The recorded endpoints differ. The study scanned the stored edges without joining the seam.");
    if (intervals) warnings.push("Consecutive vertices within plane tolerance are grouped into spans. Crossings inside these spans are unresolved.");
    if (unresolved) warnings.push(`${unresolved} sign-changing edges could not be resolved to a point within plane tolerance and the source domain.`);
    if (omitted) warnings.push(`The ${MAX_RECORDED_ROWS}-row limit omitted ${omitted} additional results.`);
    const evidence = makeWorkflowEvidence({
        kind: "plane-crossings", label: `Plane crossings: ${definition.identity.label}`, sources: [workflowSource(definition)],
        settings: { normal, offset, tolerance, geometry: "recorded-edges" },
        method: closed
            ? "Scanned recorded loop edges cyclically and interpolated signed plane distances at sign-changing edges."
            : "Scanned recorded polyline edges and interpolated signed plane distances at sign-changing edges.",
        warnings, summary: { "Accepted crossings": crossings.length,
            "Vertex touches": rows.filter(row => row.kind === "Vertex touch").length,
            "Near-plane vertices": rows.filter(row => row.kind === "Near-plane vertex").length,
            "Coplanar or near-plane intervals": intervals, "Unresolved sign changes": unresolved,
            ...(closed ? { "Seam crossings": crossings.filter(hit => hit.t === min).length } : {}),
            "Recorded edges": edgeCount, "Omitted rows": omitted, "Plane normal": normal.join(", "),
            "Plane offset (n · p = d)": offset, "Plane tolerance": tolerance, "Position unit": definition.units.position },
        columns, rows: rows.map(row => "point" in row
            ? [recordedPlaneRowLabel(row, min), row.t, null, row.point.x, row.point.y, row.point.z, "direction" in row ? row.direction : null, row.residual]
            : [recordedPlaneRowLabel(row, min), row.t, row.end, null, null, null, null, null]),
        series: [],
    });
    return { evidence, crossings, domain: [min, max] as const, recorded: { edgeCount, rows, closed } };
}

export function measureCurvePlaneCrossings(definition: CanonicalCurveDefinition, settings: CurvePlaneSettings) {
    const { samples, tolerance } = settings;
    if (!Number.isFinite(tolerance) || tolerance <= 0) throw new Error("Enter a positive finite plane tolerance.");
    if (isRecordedDatumPolyline(definition)) return measureRecordedPlaneCrossings(definition, settings);
    if (!Number.isInteger(samples) || samples < PLANE_CROSSING_SAMPLES.min || samples > PLANE_CROSSING_SAMPLES.max)
        throw new Error(`Enter a whole-number sample budget between ${PLANE_CROSSING_SAMPLES.min} and ${PLANE_CROSSING_SAMPLES.max}.`);
    const curve = curveFromSceneDefinition(definition);
    if (curve.dimension !== 3) throw new Error("Plane crossings require a 3D Curve.");
    const { tMin, tMax } = curve.domain, span = tMax - tMin;
    if (!Number.isFinite(span) || span <= 0) throw new Error("Plane crossings require a finite increasing parameter domain.");
    const sampleAt = planeSampler(curve, settings);
    const grid = Array.from({ length: samples }, (_, i) =>
        sampleAt(i === samples - 1 ? tMax : tMin + span * (i / (samples - 1))));
    const validSpans = grid.slice(1).filter((sample, index) => sample && grid[index]).length;
    const withinTolerance = (sample: PlaneSample | null | undefined) =>
        !!sample && Math.abs(sample.signed) <= tolerance;
    const crossings: Crossing[] = [], nearPlane: ParameterInterval[] = [], unresolved: ParameterInterval[] = [];
    let brackets = 0, skipped = 0;

    const acceptBracket = (left: PlaneSample, right: PlaneSample, measured?: PlaneSample) => {
        if (!oppositeSides(left, right)) return;
        if (brackets >= MAX_CROSSING_BRACKETS) {
            skipped++;
            return;
        }
        brackets++;
        const hit = measured ?? refineCrossing(sampleAt, left, right, tolerance);
        if (!hit) {
            unresolved.push([left.t, right.t]);
            return;
        }
        crossings.push(makeCrossing(left, hit));
    };

    for (let i = 0; i < grid.length; i++) {
        const sample = grid[i];
        if (!sample) continue;
        if (withinTolerance(sample)) {
            const start = i;
            while (withinTolerance(grid[i + 1])) i++;
            if (i > start) {
                nearPlane.push([sample.t, grid[i]!.t]);
            } else {
                const left = grid[i - 1], right = grid[i + 1];
                if (left && right && sample.t > tMin && sample.t < tMax) acceptBracket(left, right, sample);
            }
        } else {
            const right = grid[i + 1];
            if (right && !withinTolerance(right)) acceptBracket(sample, right);
        }
    }

    const warnings = ["Only interior crossings bracketed by the sampled grid are reported."];
    if (validSpans < samples - 1) warnings.push("Nonfinite samples left gaps in the scanned grid.");
    if (nearPlane.length) warnings.push(`${nearPlane.length} sampled coplanar or near-plane intervals are within tolerance. Isolated crossings within these intervals are unresolved.`);
    if (unresolved.length) warnings.push(`${unresolved.length} sign-changing intervals could not be resolved to a point within plane tolerance.`);
    if (skipped) warnings.push(`The ${MAX_CROSSING_BRACKETS}-bracket refinement limit left ${skipped} more brackets untested.`);
    const rows: EvidenceCell[][] = crossings.map(({ t, point, direction, residual }) =>
        ["Crossing", t, null, point.x, point.y, point.z, direction, residual]);
    rows.push(...nearPlane.map(([a, b]) => ["Sampled coplanar or near-plane interval", a, b, null, null, null, null, null]));
    rows.push(...unresolved.map(([a, b]) => ["Unresolved sign change", a, b, null, null, null, null, null]));
    rows.sort((a, b) => Number(a[1]) - Number(b[1]));
    const evidence = makeWorkflowEvidence({
        kind: "plane-crossings", label: `Plane crossings: ${definition.identity.label}`, sources: [workflowSource(definition)],
        settings, method: "Bracketed signed plane distances on a uniform parameter grid and refined against the original evaluator.", warnings,
        summary: { "Accepted crossings": crossings.length, "Sampled coplanar or near-plane intervals": nearPlane.length,
            "Unresolved sign changes": unresolved.length, "Untested brackets": skipped, "Grid samples": samples,
            "Valid grid coverage": validSpans / (samples - 1), "Plane normal": settings.normal.join(", "),
            "Plane offset (n · p = d)": settings.offset, "Plane tolerance": tolerance, "Position unit": definition.units.position },
        columns, rows, series: [],
    });
    return { evidence, crossings, domain: [tMin, tMax] as const, recorded: null };
}

export type CurvePlaneCrossingResult = ReturnType<typeof measureCurvePlaneCrossings>;
