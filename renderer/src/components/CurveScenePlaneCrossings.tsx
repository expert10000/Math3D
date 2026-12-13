import { useEffect, useRef, useState } from "react";
import { createCurveWorkspaceAttachment } from "@math3d/core";
import type { CurveAnalysisWorkspaceDocument } from "../curveAnalysis/persistence";
import { curvePlainJson } from "../curveAnalysis/curveScene";
import { appendWorkflowEvidence } from "../curveAnalysis/curveSceneEvidence";
import { PLANE_CROSSING_SAMPLES, type CurvePlaneCrossingResult } from "../curveAnalysis/curvePlaneCrossings";
import { runCurveNumericalStudy } from "../curveAnalysis/curveNumericalStudyClient";

const initialPlane = { x: "0", y: "0", z: "1", offset: "0", tolerance: "0.00000001", samples: String(PLANE_CROSSING_SAMPLES.initial) };
const normalFields = ["x", "y", "z"] as const;
const numberInput = (value: string) => value === "" ? NaN : Number(value);
const display = (value: number) => Number(value.toPrecision(8));

export function CurveScenePlaneCrossings({ workspace, onChange, onProbe, visible }: {
    workspace: CurveAnalysisWorkspaceDocument;
    onChange: (workspace: CurveAnalysisWorkspaceDocument) => void;
    onProbe?: (u: number) => void;
    visible: boolean;
}) {
    const [form, setForm] = useState(initialPlane);
    const [phase, setPhase] = useState("");
    const [notice, setNotice] = useState("");
    const [retained, setRetained] = useState<{ key: string; result: CurvePlaneCrossingResult } | null>(null);
    const pending = useRef<AbortController | null>(null);
    const active = workspace.scene.entries.find(entry => entry.id === workspace.scene.activeId);
    const definition = active?.definition;
    const canStudy = visible && active?.visible && definition?.dimension === 3;
    const key = JSON.stringify([active?.id, definition?.identity.curveRevision, definition?.fingerprint, active?.visible, form]);
    const latest = useRef({ key, visible });
    latest.current = { key, visible };
    const result = canStudy && retained?.key === key ? retained.result : null;
    const saved = result && workspace.sceneEvidence.some(evidence => evidence.id === result.evidence.id);

    useEffect(() => () => {
        const job = pending.current;
        pending.current = null;
        job?.abort();
    }, []);
    useEffect(() => {
        pending.current?.abort();
        setNotice("");
    }, [key, visible]);

    const run = async () => {
        if (!canStudy || !definition || pending.current) return;
        const job = new AbortController();
        pending.current = job;
        setPhase("Preparing the plane crossing study");
        setNotice("");
        try {
            const result = await runCurveNumericalStudy({
                kind: "plane-crossings", definition,
                settings: { normal: [numberInput(form.x), numberInput(form.y), numberInput(form.z)], offset: numberInput(form.offset),
                    tolerance: numberInput(form.tolerance), samples: numberInput(form.samples) },
            }, job.signal, next => {
                if (pending.current === job) setPhase(next);
            });
            job.signal.throwIfAborted();
            if (result.kind === "plane-crossings" && latest.current.visible && latest.current.key === key)
                setRetained({ key, result });
        } catch (error) {
            if (pending.current === job && latest.current.visible && latest.current.key === key)
                setNotice(error instanceof Error ? error.message : String(error));
        } finally {
            if (pending.current === job) {
                pending.current = null;
                setPhase("");
            }
        }
    };

    const save = () => {
        if (!result || saved || phase) return;
        try {
            const next = appendWorkflowEvidence(workspace, result.evidence);
            createCurveWorkspaceAttachment(curvePlainJson(next));
            onChange(next);
            setNotice("Saved plane crossings in Curve evidence.");
        } catch (error) {
            setNotice(error instanceof Error ? error.message : String(error));
        }
    };

    const field = (name: keyof typeof initialPlane, label: string, step = "any") =>
        <label key={name}>{label}<input type="number" step={step} value={form[name]}
            onChange={event => setForm({ ...form, [name]: event.target.value })}/></label>;
    const unit = definition?.units.position;
    return <section className="curve-scene-tool" data-testid="curve-scene-plane-crossings">
        <fieldset>
            <legend>Datum plane · n · p = d</legend>
            {normalFields.map(axis => field(axis, `Plane normal ${axis}`))}
            {field("offset", "Plane offset d")}
        </fieldset>
        {field("tolerance", unit ? `Plane tolerance (${unit})` : "Plane tolerance")}
        {field("samples", "Plane sample budget", "1")}
        <div className="curve-scene-actions">
            <button type="button" disabled={!canStudy || !!phase} onClick={() => void run()}>Find plane crossings</button>
            {phase && <button type="button" onClick={() => pending.current?.abort(new Error("Plane crossing study cancelled."))}>Cancel study</button>}
            {result && <button type="button" disabled={!!saved || !!phase} onClick={save}>Save plane crossings</button>}
        </div>
        {!canStudy && <p>Activate a visible 3D Curve to measure its plane crossings.</p>}
        {result && <>
            <p>{result.crossings.length} interior crossings · {(100 * Number(result.evidence.summary["Valid grid coverage"])).toFixed(1)}% valid grid coverage</p>
            {result.evidence.warnings.map(warning => <p key={warning}>{warning}</p>)}
            {!!result.crossings.length && <div className="curve-contact-table"><table aria-label="Plane crossing results">
                <thead><tr><th scope="col">t</th><th scope="col">Direction</th><th scope="col">Residual ({unit})</th><th scope="col">Probe</th></tr></thead>
                <tbody>{result.crossings.map(({ t, direction, residual }, index) => <tr key={t}>
                    <td>{display(t)}</td><td>{direction}</td><td>{residual.toExponential(3)}</td>
                    <td><button type="button" disabled={!onProbe || !!phase} aria-label={`Probe crossing ${index + 1}`}
                        onClick={() => onProbe?.((t - result.domain[0]) / (result.domain[1] - result.domain[0]))}>Locate</button></td>
                </tr>)}</tbody>
            </table></div>}
        </>}
        {(phase || notice) && <p role="status">{phase || notice}</p>}
    </section>;
}
