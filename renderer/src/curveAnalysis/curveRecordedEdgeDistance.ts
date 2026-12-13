import type { CanonicalCurveDefinition } from "./contracts";
import { scenePolylinePath } from "./curveScene";
import { chordDistances, distanceSegmentEnd, type Point3 } from "./curveNumericalWorkflows";

type EdgeDistanceAxis = { cumulative: number[]; length: number; complete: boolean };
type EdgePosition = { t: number; position: Point3 };

export function isRecordedPolylineDistance(definition: CanonicalCurveDefinition) {
    return definition.representation === "polyline" && definition.source.settings?.recipe === undefined;
}

const recordedPositions = (definition: CanonicalCurveDefinition) =>
    scenePolylinePath(definition).map(([x, y, z]) => ({ x, y, z: z ?? 0 }));

function probeRecordedEdges(points: Point3[], { min, max }: CanonicalCurveDefinition["domain"], axis: EdgeDistanceAxis) {
    const { cumulative, length, complete } = axis;
    const last = points.length - 1, span = max - min;
    const parameter = (index: number) => index === last ? max : min + span * (index / last);
    return (s: number): EdgePosition => {
        if (!complete || !Number.isFinite(s) || s < 0 || s > length)
            throw new Error("A distance probe needs a nonzero recorded path and a distance inside its retained length.");
        const end = distanceSegmentEnd(cumulative, s);
        // Keep the domain endpoints even when leading or trailing edges have zero length.
        const exact = s === 0 ? 0 : s === length ? last : s === cumulative[end] ? end : null;
        if (exact !== null) return { t: parameter(exact), position: points[exact] };
        const left = points[end - 1], right = points[end];
        const ratio = (s - cumulative[end - 1]) / (cumulative[end] - cumulative[end - 1]);
        const coordinate = (axis: keyof Point3) => (1 - ratio) * left[axis] + ratio * right[axis];
        return {
            t: parameter(end - 1 + ratio),
            position: { x: coordinate("x"), y: coordinate("y"), z: coordinate("z") },
        };
    };
}

export function recordedEdgeProbe(definition: CanonicalCurveDefinition, study: RecordedEdgeDistanceStudy) {
    return probeRecordedEdges(recordedPositions(definition), definition.domain, study);
}

export type RecordedEdgeDistanceStudy = EdgeDistanceAxis & {
    kind: "recorded-edges";
    segments: number;
    equalSamples: Array<EdgePosition & { s: number }>;
};

export function analyzeRecordedEdgeDistance(definition: CanonicalCurveDefinition, count: number): RecordedEdgeDistanceStudy {
    if (!Number.isInteger(count) || count < 2 || count > 512)
        throw new Error("Distance sampling needs an integer count of 2–512.");
    const { min, max } = definition.domain;
    const span = max - min;
    if (!Number.isFinite(span) || span <= 0) throw new Error("Recorded edges require a finite increasing parameter domain.");
    const points = recordedPositions(definition);
    const cumulative = chordDistances(points.map(p => ({ p, valid: true })));
    const length = cumulative.at(-1)!;
    const axis = { cumulative, length, complete: Number.isFinite(length) && length > 0 };
    const probe = probeRecordedEdges(points, definition.domain, axis);
    const equalSamples = axis.complete ? Array.from({ length: count }, (_, i) => {
        const s = length * (i / (count - 1));
        return { ...probe(s), s };
    }) : [];
    return { kind: "recorded-edges", ...axis, segments: points.length - 1, equalSamples };
}
