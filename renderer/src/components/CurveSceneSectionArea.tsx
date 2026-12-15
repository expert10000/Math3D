import { useEffect, useRef, useState } from "react";
import { createCurveWorkspaceAttachment } from "@math3d/core";
import { runCurveNumericalStudy } from "../curveAnalysis/curveNumericalStudyClient";
import { appendWorkflowEvidence } from "../curveAnalysis/curveSceneEvidence";
import { curvePlainJson } from "../curveAnalysis/curveScene";
import { visibleCurveSectionArea, type CurveSectionAreaResult } from "../curveAnalysis/curveSectionArea";
import type { CurveAnalysisWorkspaceDocument } from "../curveAnalysis/persistence";

const measurement = (value: number) => Number(value.toPrecision(8));

export function CurveSceneSectionArea({ workspace, onChange, onInspect }: {
    workspace: CurveAnalysisWorkspaceDocument;
    onChange: (workspace: CurveAnalysisWorkspaceDocument) => void;
    onInspect: (result: CurveSectionAreaResult | null) => void;
}) {
    const [result, setResult] = useState<CurveSectionAreaResult | null>(null);
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState("");
    const pending = useRef<{ key: string; abort: AbortController } | null>(null);
    const { scene } = workspace;
    const selected = scene.entries.filter(entry => scene.selectedIds.includes(entry.id));
    const key = JSON.stringify(selected.map(({ id, definition, group, visible }) =>
        [id, definition.identity.curveRevision, definition.fingerprint, group, visible]));
    const latestKey = useRef(key);
    latestKey.current = key;
    const current = visibleCurveSectionArea(result, scene);
    const saved = current && workspace.sceneEvidence.some(evidence => evidence.id === current.evidence.id);

    useEffect(() => {
        setResult(null);
        setNotice("");
        return () => {
            if (pending.current?.key === key) pending.current.abort.abort();
        };
    }, [key]);

    useEffect(() => {
        if (!current) return;
        onInspect(current);
        return () => onInspect(null);
    }, [current, onInspect]);

    const run = async () => {
        if (pending.current) return;
        const job = { key, abort: new AbortController() };
        pending.current = job;
        setBusy(true);
        setResult(null);
        setNotice("");
        try {
            const sources = selected.map(({ group, definition }) => ({ group, definition }));
            const measured = await runCurveNumericalStudy({ kind: "section-area", sources }, job.abort.signal, () => {});
            job.abort.signal.throwIfAborted();
            if (measured.kind === "section-area" && job.key === latestKey.current) setResult(measured);
        } catch (error) {
            if (job.key === latestKey.current && !job.abort.signal.aborted)
                setNotice(error instanceof Error ? error.message : String(error));
        } finally {
            pending.current = null;
            setBusy(false);
        }
    };

    const save = () => {
        if (!current || saved) return;
        try {
            const next = appendWorkflowEvidence(workspace, current.evidence);
            createCurveWorkspaceAttachment(curvePlainJson(next));
            onChange(next);
            setNotice("Saved section area in Curve evidence.");
        } catch (error) {
            setNotice(error instanceof Error ? error.message : String(error));
        }
    };

    const allVisible = selected.every(entry => entry.visible);
    return <section className="curve-scene-tool" data-testid="curve-scene-section-area">
        <h4>Section area</h4>
        <button type="button" disabled={busy || !allVisible} onClick={() => void run()}>Measure selected section area</button>
        {!allVisible && <p>Show all selected boundaries before measuring.</p>}
        {current && <>
            <p data-testid="curve-section-area-result">Net area {measurement(current.area)} {current.unit}²
                {" · "}Selected boundaries {current.evidence.sources.length}{" · "}Regions {current.regionCount}{" · "}Holes {current.holeCount}</p>
            {current.properties && <div data-testid="curve-section-area-properties">
                <p>Centroid (x, y, z) ({[current.properties.centroid.x, current.properties.centroid.y, current.properties.centroid.z].map(measurement).join(", ")}) {current.unit}</p>
                <p>Principal second moments about the centroid (min, max) ({current.properties.principalMoments.map(measurement).join(", ")}) {current.unit}⁴</p>
            </div>}
            {current.evidence.warnings.map(warning => <p key={warning}>{warning}</p>)}
            <button type="button" disabled={!!saved} onClick={save}>Save section area</button>
        </>}
        {busy && <p role="status">Measuring selected section boundaries…</p>}
        {notice && <p role="status">{notice}</p>}
    </section>;
}
