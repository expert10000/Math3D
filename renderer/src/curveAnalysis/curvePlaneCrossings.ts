import type { Curve3D, Vec3 } from "@math3d/core";
import type { CanonicalCurveDefinition } from "./contracts";
import { curveFromSceneDefinition } from "./curveScene";
import { makeWorkflowEvidence, workflowSource, type EvidenceCell } from "./curveWorkflowEvidence";

export const PLANE_CROSSING_SAMPLES = { min: 65, max: 4096, initial: 513 };
const MAX_CROSSING_BRACKETS = 256;
const MAX_REFINEMENT_STEPS = 48;

export type CurveDatumPlane = { normal: [number, number, number]; offset: number };
export type CurvePlaneSettings = CurveDatumPlane & { tolerance: number; samples: number };
type PlaneSample = { t: number; point: Vec3; signed: number };
type Crossing = { t: number; point: Vec3; direction: "Negative to positive" | "Positive to negative"; residual: number };
type ParameterInterval = [number, number];

export function datumPlaneSignedDistance({ normal, offset }: CurveDatumPlane) {
    const [x, y, z] = normal;
    const scale = Math.max(Math.abs(x), Math.abs(y), Math.abs(z));
    if (!Number.isFinite(scale) || scale === 0 || !Number.isFinite(offset))
        throw new Error("Enter a nonzero finite plane normal and a finite offset.");
    const nx = x / scale, ny = y / scale, nz = z / scale;
    const length = Math.hypot(nx, ny, nz);
    const shift = (offset / length) / scale;
    if (!Number.isFinite(shift)) throw new Error("The plane offset is outside the supported numeric range.");

    const unitX = nx / length, unitY = ny / length, unitZ = nz / length;
    return (point: Vec3) => unitX * point.x + unitY * point.y + unitZ * point.z - shift;
}

function planeSampler(curve: Curve3D, plane: CurveDatumPlane) {
    const distance = datumPlaneSignedDistance(plane);
    return (t: number): PlaneSample | null => {
        const point = curve.eval(t);
        const signed = distance(point);
        return [point.x, point.y, point.z, signed].every(Number.isFinite) ? { t, point, signed } : null;
    };
}

const oppositeSides = (left: PlaneSample, right: PlaneSample) => (left.signed < 0) !== (right.signed < 0);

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

export function measureCurvePlaneCrossings(definition: CanonicalCurveDefinition, settings: CurvePlaneSettings) {
    const { samples, tolerance } = settings;
    if (!Number.isInteger(samples) || samples < PLANE_CROSSING_SAMPLES.min || samples > PLANE_CROSSING_SAMPLES.max)
        throw new Error(`Enter a whole-number sample budget between ${PLANE_CROSSING_SAMPLES.min} and ${PLANE_CROSSING_SAMPLES.max}.`);
    if (!Number.isFinite(tolerance) || tolerance <= 0) throw new Error("Enter a positive finite plane tolerance.");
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
        crossings.push({ t: hit.t, point: hit.point, residual: Math.abs(hit.signed),
            direction: left.signed < 0 ? "Negative to positive" : "Positive to negative" });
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
        columns: ["Result", "t", "Interval end", "x", "y", "z", "Direction", "Plane residual"], rows, series: [],
    });
    return { evidence, crossings, domain: [tMin, tMax] as const };
}

export type CurvePlaneCrossingResult = ReturnType<typeof measureCurvePlaneCrossings>;
