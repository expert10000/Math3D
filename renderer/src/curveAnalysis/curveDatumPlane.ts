import type { Vec3 } from "@math3d/core";
import type { CanonicalCurveDefinition } from "./contracts";
import { isDirectRecordedPolyline, scenePolylinePath } from "./curveScene";

export type CurveDatumPlane = { normal: [number, number, number]; offset: number };
type SignedDatumPoint = { point: Vec3; signed: number };

export function isRecordedDatumPolyline(definition: CanonicalCurveDefinition) {
    return definition.dimension === 3 && isDirectRecordedPolyline(definition)
        && (definition.domain.closed || !definition.domain.periodic);
}

export function isOpenRecordedDatumPolyline(definition: CanonicalCurveDefinition) {
    return !definition.domain.closed && isRecordedDatumPolyline(definition);
}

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

export function recordedDatumVertices(definition: CanonicalCurveDefinition, distance: (point: Vec3) => number) {
    return scenePolylinePath(definition).map(([x, y, z]): SignedDatumPoint => {
        const point = { x, y, z }, signed = distance(point);
        if (!Number.isFinite(signed)) throw new Error("A recorded vertex is outside the plane calculation's numeric range.");
        return { point, signed };
    });
}

/** Interpolate an edge with opposite signed distances or an endpoint on the plane. */
export function interpolateDatumEdge(a: SignedDatumPoint, b: SignedDatumPoint) {
    if (a.signed === 0) return { point: a.point, fraction: 0 };
    if (b.signed === 0) return { point: b.point, fraction: 1 };
    const scale = Math.max(Math.abs(a.signed), Math.abs(b.signed));
    const start = Math.abs(a.signed) / scale, end = Math.abs(b.signed) / scale;
    const fraction = start / (start + end);
    const mix = (axis: keyof Vec3) => (1 - fraction) * a.point[axis] + fraction * b.point[axis];
    return { point: { x: mix("x"), y: mix("y"), z: mix("z") }, fraction };
}
