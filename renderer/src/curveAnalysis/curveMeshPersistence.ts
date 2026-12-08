import type { CanonicalJsonValue } from "@math3d/core";
import { DEFAULT_CURVE_MESH_SETTINGS, type CurveMeshSettings, type DerivedCurveMeshRecord } from "./curveMesh";
export type RetainedCurveMeshState = {
    settings: CurveMeshSettings;
    record: DerivedCurveMeshRecord | null;
};
export function parseCurveMeshState(value: CanonicalJsonValue | undefined): RetainedCurveMeshState {
    if (value === undefined)
        return { settings: { ...DEFAULT_CURVE_MESH_SETTINGS, profile: DEFAULT_CURVE_MESH_SETTINGS.profile.map(p => [...p]) }, record: null };
    const raw = JSON.parse(JSON.stringify(value)) as RetainedCurveMeshState;
    if (!raw?.settings || ![raw.settings.longitudinalResolution, raw.settings.radialResolution, raw.settings.tubeRadius, raw.settings.twist, raw.settings.ribbonWidth].every(Number.isFinite)
        || !["points", "polyline", "tube", "ribbon", "swept-profile", "frame-glyphs"].includes(raw.settings.outputMode)
        || !["bishop", "frenet"].includes(raw.settings.framePolicy) || !["normal", "binormal"].includes(raw.settings.ribbonOrientation)
        || !["weld", "duplicate"].includes(raw.settings.seamPolicy) || !["open", "cap"].includes(raw.settings.boundaryPolicy) || typeof raw.settings.caps !== "boolean"
        || !Array.isArray(raw.settings.profile) || raw.settings.profile.length > 4096 || raw.settings.profile.some(p => !Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite)))
        throw new Error("Invalid saved CurveMesh settings.");
    if (!raw.record)
        return { settings: raw.settings, record: null };
    const r = raw.record, g = r.payload?.geometry, c = r.payload?.correspondence;
    const values = (a: unknown): a is number[] => Array.isArray(a) && a.length <= 1500000 && a.every(Number.isFinite);
    if (r.version !== 1 || r.payload?.kind !== "derived-curve-mesh" || !g || !c || !values(g.positions) || g.positions.length % 3 || !Array.isArray(r.history)
        || !values(c.sourceParameters) || !values(c.sourceSampleIndices) || !values(c.profileIndices) || !values(c.confidence)
        || g.indices !== null && !values(g.indices) || g.normals !== null && !values(g.normals))
        throw new Error("Invalid saved CurveMesh geometry.");
    const count = g.positions.length / 3;
    if ([c.sourceParameters, c.sourceSampleIndices, c.profileIndices, c.confidence].some(a => a.length !== count) || g.normals && g.normals.length !== g.positions.length
        || r.payload.vertexCount !== count || !r.identity || typeof r.identity.meshId !== "string" || !Number.isSafeInteger(r.identity.sourceCurveRevision)
        || g.indices && Array.from(g.indices).some(i => !Number.isSafeInteger(i) || i < 0 || i >= count))
        throw new Error("Invalid saved CurveMesh correspondence.");
    g.positions = Float32Array.from(g.positions);
    g.indices = g.indices ? Uint32Array.from(g.indices) : null;
    g.normals = g.normals ? Float32Array.from(g.normals) : null;
    c.sourceParameters = Float64Array.from(c.sourceParameters);
    c.sourceSampleIndices = Uint32Array.from(c.sourceSampleIndices);
    c.profileIndices = Uint32Array.from(c.profileIndices);
    c.confidence = Float32Array.from(c.confidence);
    return { settings: raw.settings, record: r };
}
