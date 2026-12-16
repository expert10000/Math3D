import { useEffect, useRef, useState } from "react";
import { createCurveWorkspaceAttachment } from "@math3d/core";
import type { CurveAnalysisWorkspaceDocument } from "../curveAnalysis/persistence";
import { curvePlainJson } from "../curveAnalysis/curveScene";
import { appendWorkflowEvidence } from "../curveAnalysis/curveSceneEvidence";
import { isRecordedDatumPolyline, type CurveDatumPlane } from "../curveAnalysis/curveDatumPlane";
import { PLANE_CROSSING_SAMPLES, recordedPlaneRowLabel, type CurvePlaneCrossingResult } from "../curveAnalysis/curvePlaneCrossings";
import { clipActiveScenePolyline, type DatumClipSide } from "../curveAnalysis/curvePolylineDatumClip";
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
    const [side, setSide] = useState<DatumClipSide>("positive");
    const [clipNotice, setClipNotice] = useState("");
    const [retained, setRetained] = useState<{ key: string; result: CurvePlaneCrossingResult } | null>(null);
    const pending = useRef<AbortController | null>(null);
    const active = workspace.scene.entries.find(entry => entry.id === workspace.scene.activeId);
    const definition = active?.definition;
    const canStudy = visible && active?.visible && definition?.dimension === 3;
    const recorded = !!definition && isRecordedDatumPolyline(definition);
    const canClip = canStudy && recorded;
    const { samples, ...planeForm } = form;
    const key = JSON.stringify([active?.id, definition?.identity.curveRevision, definition?.fingerprint, active?.visible,
        planeForm, recorded ? null : samples]);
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

    const datum = (): CurveDatumPlane => ({
        normal: [numberInput(form.x), numberInput(form.y), numberInput(form.z)], offset: numberInput(form.offset),
    });

    const run = async () => {
        if (!canStudy || !definition || pending.current) return;
        const job = new AbortController();
        pending.current = job;
        setPhase("Preparing the plane crossing study");
        setNotice("");
        setClipNotice("");
        try {
            const result = await runCurveNumericalStudy({
                kind: "plane-crossings", definition,
                settings: { ...datum(), tolerance: numberInput(form.tolerance), samples: numberInput(form.samples) },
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

    const clip = () => {
        if (!canClip || !active || pending.current) return;
        setNotice("");
        try {
            const result = clipActiveScenePolyline(workspace, datum(), side);
            if (!result) {
                setClipNotice("The selected side contains no nonzero-length portions.");
                return;
            }
            if (result.created === 0) {
                setClipNotice("The whole loop lies on the selected side. No new curve was created.");
                return;
            }
            onChange(result.workspace);
            const count = result.created;
            setClipNotice(`Created ${count} clipped ${count === 1 ? "curve" : "curves"} from ${active.name}.`);
        } catch (error) {
            setClipNotice(error instanceof Error ? error.message : String(error));
        }
    };

    const save = () => {
        if (!result || saved || phase) return;
        setClipNotice("");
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
            onChange={event => { setForm({ ...form, [name]: event.target.value }); setClipNotice(""); }}/></label>;
    const unit = definition?.units.position;
    const rows = result?.recorded?.rows ?? result?.crossings.map(hit => ({ ...hit, kind: "Crossing" as const })) ?? [];
    return <section className="curve-scene-tool" data-testid="curve-scene-plane-crossings">
        <fieldset>
            <legend>Datum plane · n · p = d</legend>
            {normalFields.map(axis => field(axis, `Plane normal ${axis}`))}
            {field("offset", "Plane offset d")}
        </fieldset>
        {canClip && <fieldset>
            <legend>Clip recorded polyline</legend>
            <label>Keep side<select value={side} onChange={event => { setSide(event.target.value as DatumClipSide); setClipNotice(""); }}>
                <option value="positive">Positive · n · p ≥ d</option>
                <option value="negative">Negative · n · p ≤ d</option>
            </select></label>
            <button type="button" disabled={!!phase} onClick={clip}>Create clipped curves</button>
        </fieldset>}
        {field("tolerance", unit ? `Plane tolerance (${unit})` : "Plane tolerance")}
        {recorded ? <p>The study scans the recorded polyline edges.</p> : field("samples", "Plane sample budget", "1")}
        <div className="curve-scene-actions">
            <button type="button" disabled={!canStudy || !!phase} onClick={() => void run()}>Find plane crossings</button>
            {phase && <button type="button" onClick={() => pending.current?.abort(new Error("Plane crossing study cancelled."))}>Cancel study</button>}
            {result && <button type="button" disabled={!!saved || !!phase} onClick={save}>Save plane crossings</button>}
        </div>
        {!canStudy && <p>Activate a visible 3D Curve to measure its plane crossings.</p>}
        {result && <>
            <p>{result.crossings.length} {result.recorded?.closed ? "crossings" : "interior crossings"} · {result.recorded
                ? `${result.recorded.edgeCount} recorded edges` : `${(100 * Number(result.evidence.summary["Valid grid coverage"])).toFixed(1)}% valid grid coverage`}</p>
            {result.evidence.warnings.map(warning => <p key={warning}>{warning}</p>)}
            {!!rows.length && <div className="curve-contact-table"><table aria-label="Plane crossing results">
                <thead><tr>{result.recorded && <th scope="col">Result</th>}<th scope="col">t</th>
                    {result.recorded && <th scope="col">Interval end</th>}
                    <th scope="col">Direction</th><th scope="col">Residual ({unit})</th><th scope="col">Probe</th></tr></thead>
                <tbody>{rows.map((row, index) => <tr key={index}>
                    {result.recorded && <td>{recordedPlaneRowLabel(row, result.domain[0])}</td>}<td>{display(row.t)}</td>
                    {result.recorded && <td>{"end" in row ? display(row.end) : "—"}</td>}
                    <td>{"direction" in row ? row.direction : "—"}</td>
                    <td>{"residual" in row ? row.residual.toExponential(3) : "—"}</td>
                    <td>{"point" in row && <button type="button" disabled={!onProbe || !!phase}
                        aria-label={`Probe ${row.kind.toLowerCase()} ${index + 1}`}
                        onClick={() => onProbe?.((row.t - result.domain[0]) / (result.domain[1] - result.domain[0]))}>Locate</button>}</td>
                </tr>)}</tbody>
            </table></div>}
        </>}
        {(phase || notice || clipNotice) && <p role="status">{phase || notice || clipNotice}</p>}
    </section>;
}
