import { createCurveWorkspaceAttachment } from "@math3d/core";
import type { CanonicalCurveDefinition } from "./contracts";
import { datumPlaneSignedDistance, type CurveDatumPlane } from "./curvePlaneCrossings";
import { CURVE_SCENE_SOURCE_LIMIT, curvePlainJson, identifySceneDefinition, parseCurveScene, scenePolylinePath } from "./curveScene";
import { appendWorkflowEvidence } from "./curveSceneEvidence";
import { makeWorkflowEvidence, workflowSource } from "./curveWorkflowEvidence";
import { adaptCurveDefinition } from "./infrastructure";
import type { CurveAnalysisWorkspaceDocument } from "./persistence";

export type DatumClipSide = "positive" | "negative";
type Vertex = [number, number, number];
type SignedVertex = { point: Vertex; distance: number };

export function isDatumClippablePolyline(definition: CanonicalCurveDefinition) {
    return definition.representation === "polyline" && definition.dimension === 3
        && !definition.domain.closed && !definition.domain.periodic && definition.source.settings?.recipe === undefined;
}

function planeCut(a: SignedVertex, b: SignedVertex): Vertex {
    if (a.distance === 0) return a.point;
    if (b.distance === 0) return b.point;
    const scale = Math.max(Math.abs(a.distance), Math.abs(b.distance));
    const start = Math.abs(a.distance) / scale, end = Math.abs(b.distance) / scale;
    const fraction = start / (start + end);
    const mix = (axis: 0 | 1 | 2) => (1 - fraction) * a.point[axis] + fraction * b.point[axis];
    return [mix(0), mix(1), mix(2)];
}

export function clipRecordedPolyline(definition: CanonicalCurveDefinition, plane: CurveDatumPlane, side: DatumClipSide) {
    if (!isDatumClippablePolyline(definition)) throw new Error("Datum clipping requires an open recorded 3D polyline.");
    const distanceToPlane = datumPlaneSignedDistance(plane);
    const sign = side === "positive" ? 1 : -1;
    const vertices = scenePolylinePath(definition).map(([x, y, z]): SignedVertex => {
        const distance = sign * distanceToPlane({ x, y, z });
        if (!Number.isFinite(distance)) throw new Error("A recorded vertex is outside the plane calculation's numeric range.");
        return { point: [x, y, z], distance };
    });

    const portions: Vertex[][] = [];
    let portion: Vertex[] = [];
    const append = (point: Vertex) => {
        const last = portion.at(-1);
        if (!last || !point.every((value, axis) => value === last[axis])) portion.push(point);
    };
    const finish = () => {
        if (portion.length > 1) portions.push(portion);
        portion = [];
    };

    for (let i = 1; i < vertices.length; i++) {
        const a = vertices[i - 1], b = vertices[i];
        const keepA = a.distance >= 0, keepB = b.distance >= 0;
        if (keepA && keepB) {
            append(a.point);
            append(b.point);
        } else if (keepA) {
            append(a.point);
            append(planeCut(a, b));
            finish();
        } else if (keepB) {
            append(planeCut(a, b));
            append(b.point);
        }
    }
    finish();
    return portions;
}

export function clipActiveScenePolyline(workspace: CurveAnalysisWorkspaceDocument, plane: CurveDatumPlane, side: DatumClipSide) {
    const { scene } = workspace;
    const source = scene.entries.find(entry => entry.id === scene.activeId);
    if (!source?.visible) throw new Error("Activate a visible recorded 3D polyline before clipping.");
    const portions = clipRecordedPolyline(source.definition, plane, side);
    if (!portions.length) return null;
    if (scene.entries.length + portions.length > CURVE_SCENE_SOURCE_LIMIT)
        throw new Error(`The clip needs ${portions.length} free Curve scene slots.`);

    const { definition: input } = source;
    const revision = input.identity.curveRevision;
    const [normalX, normalY, normalZ] = plane.normal;
    const entries = portions.map((points, index) => {
        const id = `curve-${crypto.randomUUID()}`;
        const suffix = ` · ${side} clip ${index + 1}`;
        const name = source.name.slice(0, 160 - suffix.length) + suffix;
        const definition = adaptCurveDefinition({
            id, label: name, revision: 1, representation: "polyline", dimension: 3, points,
            domain: { parameter: "u", min: 0, max: 1, closed: false, periodic: false },
            units: { ...input.units, parameter: "normalized segment index" }, coordinateSystem: input.coordinateSystem,
            sourceLabel: "datum-clipped-polyline",
            dependencies: [{ module: "curves", objectId: source.id, revision: String(revision),
                relation: "datum clip", correspondence: "Recorded segments trimmed at the selected datum plane" }],
        });
        definition.source = { familyId: definition.source.familyId, points, pointCount: points.length, settings: {
            inputCurveId: source.id, inputCurveRevision: revision, inputFingerprint: input.fingerprint,
            normalX, normalY, normalZ, offset: plane.offset, side,
        } };
        return { id, name, visible: true, locked: false, group: "", definition: identifySceneDefinition(definition, id, name, 1) };
    });
    const nextScene = parseCurveScene({ ...scene, entries: [...scene.entries, ...entries],
        activeId: entries[0].id, selectedIds: [entries[0].id] });
    const evidence = makeWorkflowEvidence({
        kind: "recipe", label: `Datum clip: ${source.name}`, sources: [workflowSource(input)],
        settings: { operation: "clip-recorded-polyline", plane, side },
        method: "Clipped each recorded segment against the selected closed half-space. Retained vertices stay in source order.",
        warnings: [],
        summary: { "Retained portions": entries.length, "Input vertices": input.source.points!.length, "Kept side": side,
            "Plane normal": plane.normal.join(", "), "Plane offset (n · p = d)": plane.offset, "Position unit": input.units.position },
        columns: ["Output Curve", "Output ID", "Output revision", "Vertices"],
        rows: entries.map((entry, index) => [entry.name, entry.id, entry.definition.identity.curveRevision, portions[index].length]),
        series: [],
    });
    const next = appendWorkflowEvidence({ ...workspace, scene: nextScene }, evidence);
    createCurveWorkspaceAttachment(curvePlainJson(next));
    return { workspace: next, created: entries.length };
}
