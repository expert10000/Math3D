import type { CurveSceneState } from "./curveScene";
import { distance, finitePoint, type Point3 } from "./curveNumericalWorkflows";
import type { CurveWorkflowEvidence } from "./curveWorkflowEvidence";

export type CurveContactInspection = {
    sources: ReadonlyArray<Pick<CurveWorkflowEvidence["sources"][number], "id" | "revision" | "fingerprint">>;
    a: Point3;
    b: Point3;
};

/** Match the recorded generations to the live scene before displaying their points. */
export function visibleCurveContact(inspection: CurveContactInspection | null, scene: CurveSceneState) {
    if (!inspection || !inspection.sources.length || !finitePoint(inspection.a) || !finitePoint(inspection.b)
        || !Number.isFinite(distance(inspection.a, inspection.b))) return null;
    return inspection.sources.every(source => scene.entries.some(entry => entry.visible && entry.id === source.id
        && entry.definition.identity.curveRevision === source.revision && entry.definition.fingerprint === source.fingerprint))
        ? inspection : null;
}
