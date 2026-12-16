import { createCurveWorkspaceAttachment, type Vec3 } from "@math3d/core";
import type { CanonicalCurveDefinition } from "./contracts";
import { datumPlaneSignedDistance, interpolateDatumEdge, isRecordedDatumPolyline, recordedDatumVertices, type CurveDatumPlane } from "./curveDatumPlane";
import { CURVE_SCENE_SOURCE_LIMIT, CURVE_SCENE_VERTEX_EDIT_LIMIT, curvePlainJson, identifySceneDefinition, parseCurveScene } from "./curveScene";
import { appendWorkflowEvidence } from "./curveSceneEvidence";
import { makeWorkflowEvidence, workflowSource } from "./curveWorkflowEvidence";
import { adaptCurveDefinition } from "./infrastructure";
import type { CurveAnalysisWorkspaceDocument } from "./persistence";

export type DatumClipSide = "positive" | "negative";
type Vertex = [number, number, number];

export function clipRecordedPolyline(definition: CanonicalCurveDefinition, plane: CurveDatumPlane, side: DatumClipSide) {
    return calculateClip(definition, plane, side).portions;
}

function calculateClip(definition: CanonicalCurveDefinition, plane: CurveDatumPlane, side: DatumClipSide) {
    if (!isRecordedDatumPolyline(definition)) throw new Error("Datum clipping requires a recorded 3D polyline.");
    const sign = side === "positive" ? 1 : -1;
    const vertices = recordedDatumVertices(definition, datumPlaneSignedDistance(plane));
    const portions: Vertex[][] = [];
    let path = vertices;
    if (definition.domain.closed) {
        const first = vertices[0].point, last = vertices.at(-1)!.point;
        if (first.x !== last.x || first.y !== last.y || first.z !== last.z)
            throw new Error("The recorded loop endpoints differ. Close the stored seam before clipping.");
        // Start on the excluded side so a retained portion through the stored seam stays connected.
        const start = vertices.findIndex(({ signed }) => sign * signed < 0);
        if (start < 0) return { portions, wholeLoop: true };
        if (start > 0) path = [...vertices.slice(start, -1), ...vertices.slice(0, start + 1)];
    }

    let portion: Vertex[] = [];
    const append = ({ x, y, z }: Vec3) => {
        const last = portion.at(-1);
        if (!last || last[0] !== x || last[1] !== y || last[2] !== z) portion.push([x, y, z]);
    };
    const finish = () => {
        if (portion.length > 1) portions.push(portion);
        portion = [];
    };

    for (let i = 1; i < path.length; i++) {
        const a = path[i - 1], b = path[i];
        const keepA = sign * a.signed >= 0, keepB = sign * b.signed >= 0;
        if (keepA && keepB) {
            append(a.point);
            append(b.point);
        } else if (keepA) {
            append(a.point);
            append(interpolateDatumEdge(a, b).point);
            finish();
        } else if (keepB) {
            append(interpolateDatumEdge(a, b).point);
            append(b.point);
        }
    }
    finish();
    return { portions, wholeLoop: false };
}

export function clipActiveScenePolyline(workspace: CurveAnalysisWorkspaceDocument, plane: CurveDatumPlane, side: DatumClipSide) {
    const { scene } = workspace;
    const source = scene.entries.find(entry => entry.id === scene.activeId);
    if (!source?.visible) throw new Error("Activate a visible recorded 3D polyline before clipping.");
    const { portions, wholeLoop } = calculateClip(source.definition, plane, side);
    if (wholeLoop) return { workspace, created: 0 };
    if (!portions.length) return null;
    if (scene.entries.length + portions.length > CURVE_SCENE_SOURCE_LIMIT)
        throw new Error(`The clip needs ${portions.length} free Curve scene slots.`);
    if (source.definition.domain.closed && portions.some(points => points.length > CURVE_SCENE_VERTEX_EDIT_LIMIT))
        throw new Error(`A clipped portion exceeds the Curve editor’s ${CURVE_SCENE_VERTEX_EDIT_LIMIT}-vertex limit.`);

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
        method: input.domain.closed
            ? "Clipped recorded edges against the selected half-space in loop order, joining retained portions across the stored seam."
            : "Clipped each recorded segment against the selected closed half-space. Retained vertices stay in source order.",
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
