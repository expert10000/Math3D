import {SplineFitComparison} from "./SplineFitComparison";
import { useEffect, useRef, useState } from "react";
import type { CanonicalCurveDefinition } from "../curveAnalysis/contracts";
import { fitRecheckMatches } from "../curveAnalysis/curveFitRecheck";
import { runCurveNumericalStudy } from "../curveAnalysis/curveNumericalStudyClient";
import type { CurveWorkflowEvidence, EvidenceCell } from "../curveAnalysis/curveWorkflowEvidence";
import type { fittedSplineCreationInfo } from "../curveAnalysis/splineFitScene";

const display = (value: EvidenceCell) => typeof value === "number"
    ? Number(value.toPrecision(7)).toString()
    : value ?? "unavailable";

export function CurveFittedSplineRecheck({ definition, creation, saved, onSave }: {
    definition: CanonicalCurveDefinition;
    creation: ReturnType<typeof fittedSplineCreationInfo>;
    saved?: CurveWorkflowEvidence;
    onSave: (evidence: CurveWorkflowEvidence) => void;
}) {
    const [draft, setDraft] = useState<CurveWorkflowEvidence | null>(null);
    const [phase, setPhase] = useState("");
    const [notice, setNotice] = useState("");
    const pending = useRef<AbortController | null>(null);

    useEffect(() => () => {
        const job = pending.current;
        pending.current = null;
        job?.abort();
    }, []);

    const run = async () => {
        if (pending.current) return;
        const job = new AbortController();
        pending.current = job;
        setDraft(null);
        setNotice("");
        setPhase("Preparing fit recheck");
        try {
            const output = await runCurveNumericalStudy({ kind: "fit-recheck", definition }, job.signal,
                next => { if (pending.current === job) setPhase(next); });
            if (pending.current !== job || job.signal.aborted) return;
            if (output.kind !== "fit-recheck" || !fitRecheckMatches(output.evidence, definition))
                throw new Error("The worker returned a recheck for a different spline revision.");
            setDraft(output.evidence);
            setNotice(output.notice);
        } catch (error) {
            if (pending.current === job) setNotice(error instanceof Error ? error.message : String(error));
        } finally {
            if (pending.current === job) {
                pending.current = null;
                setPhase("");
            }
        }
    };

    const unit = definition.units.position;
    const summary = (draft ?? saved)?.summary;
    return <section className="curve-scene-tool" data-testid="scene-fit-recheck">
        <h4>Fitted spline residuals</h4>
        <SplineFitComparison key={definition.fingerprint} definition={definition}/>
        {creation && <p data-testid="scene-fitted-spline-status">
            Recorded creation fit · {creation.accepted ? "measured tolerance met" : "measured tolerance not met"}
            {" · "}max {display(creation.maximum)} {unit} · RMS {display(creation.rms)} {unit} · tolerance {display(creation.tolerance)} {unit}.
            {!creation.changed ? " Current geometry matches the creation fit."
                : summary ? " Source spline has been edited. The recheck below applies to this revision."
                    : " Source spline has been edited; creation residuals have not been remeasured for the current source."}
        </p>}
        <button type="button" disabled={!!phase} onClick={() => void run()}>Recheck fit</button>
        {phase && <div aria-live="polite">
            <span>{phase}</span>
            <button type="button" onClick={() => pending.current?.abort(new Error("Fit recheck cancelled."))}>Cancel fit recheck</button>
        </div>}
        {summary && <div data-testid="scene-fit-recheck-result">
            <p>{draft ? "Recheck" : "Saved recheck"} of revision {definition.identity.curveRevision} · {display(summary["Observations measured"])} observations
                {" · "}{summary["Current fit meets tolerance"] === true ? "Current fit meets the original tolerance" : "Current fit exceeds the original tolerance"}.</p>
            <p>Current maximum residual {display(summary["Current maximum residual"])} {unit}
                {" · "}RMS {display(summary["Current RMS residual"])} {unit}.</p>
            <p>Worst observation {display(summary["Worst observation"])} at parameter {display(summary["Worst parameter"])}.</p>
            {draft && <button type="button" onClick={() => {
                try {
                    onSave(draft);
                    setDraft(null);
                    setNotice("Saved fit recheck.");
                } catch (error) {
                    setNotice(error instanceof Error ? error.message : String(error));
                }
            }}>Save fit recheck</button>}
        </div>}
        {notice && <p role="status">{notice}</p>}
    </section>;
}
