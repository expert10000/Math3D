import { canonicalJsonStringify, structuralHash, type CanonicalJsonValue } from "./documentIdentity";
/** Project-owned Curves state. Runtime evaluators and renderer caches never enter this envelope. */
export type CurveWorkspaceAttachment = Readonly<{
    schema: "math3d.curve-workspace/v1";
    payload: CanonicalJsonValue;
    checksum: string;
}>;
export const MAX_CURVE_WORKSPACE_BYTES = 8 * 1024 * 1024;
export function parseCurveWorkspaceAttachment(value: unknown): CurveWorkspaceAttachment {
    const v = value as Partial<CurveWorkspaceAttachment> | null;
    if (!v || v.schema !== "math3d.curve-workspace/v1" || !v.payload || typeof v.payload !== "object" || Array.isArray(v.payload)
        || Object.keys(v).sort().join() !== ["schema", "payload", "checksum"].sort().join())
        throw new TypeError("Invalid project Curves attachment.");
    const p = v.payload as Record<string, CanonicalJsonValue>;
    if (p.version !== 1 || !Array.isArray(p.definitions) || !Array.isArray(p.savedResults) || !Array.isArray(p.kernelDocuments))
        throw new TypeError("Invalid project Curves payload.");
    const bytes = new TextEncoder().encode(canonicalJsonStringify(v));
    if (bytes.length > MAX_CURVE_WORKSPACE_BYTES)
        throw new RangeError("Project Curves data exceeds 8 MiB. Export or remove older report snapshots before saving.");
    if (v.checksum !== structuralHash(v.payload))
        throw new TypeError("Project Curves checksum mismatch.");
    return JSON.parse(canonicalJsonStringify(v)) as CurveWorkspaceAttachment;
}
export function createCurveWorkspaceAttachment(payload: CanonicalJsonValue): CurveWorkspaceAttachment {
    return parseCurveWorkspaceAttachment({ schema: "math3d.curve-workspace/v1", payload, checksum: structuralHash(payload) });
}
