import { useEffect, useRef, useState } from "react";
import type { ArchivedArcLengthStudy } from "../curveAnalysis/curveArcLengthBudgetComparison";
import { runCurveNumericalStudy } from "../curveAnalysis/curveNumericalStudyClient";
import { ARC_LENGTH_SAMPLE_BUDGET } from "../curveAnalysis/curveNumericalWorkflows";
import type { CurveWorkflowEvidence, EvidenceCell } from "../curveAnalysis/curveWorkflowEvidence";

const display = (value: EvidenceCell) => typeof value === "number" ? Number(value.toPrecision(8)).toString()
    : typeof value === "boolean" ? value ? "Yes" : "No" : value ?? "Unavailable";

export function CurveArcLengthBudgetComparison({ archived, baseline, visible, onSave }: {
    archived: ArchivedArcLengthStudy;
    baseline: CurveWorkflowEvidence;
    visible: boolean;
    onSave: (evidence: CurveWorkflowEvidence) => void;
}) {
    const maxBudget = ARC_LENGTH_SAMPLE_BUDGET.max;
    const [higherBudget, setHigherBudget] = useState(String(Math.min(maxBudget, archived.budget * 2)));
    const [phase, setPhase] = useState("");
    const [notice, setNotice] = useState("");
    const [result, setResult] = useState<{ baseline: CurveWorkflowEvidence; evidence: CurveWorkflowEvidence } | null>(null);
    const pending = useRef<AbortController | null>(null);
    const latest = useRef({ baseline, visible });
    latest.current = { baseline, visible };

    useEffect(() => () => {
        const job = pending.current;
        pending.current = null;
        job?.abort();
    }, []);
    useEffect(() => {
        pending.current?.abort(new Error("The saved study changed. Run the comparison again."));
    }, [baseline]);
    useEffect(() => {
        if (!visible) pending.current?.abort(new Error("Curve laboratory closed. Comparison cancelled."));
    }, [visible]);

    const budget = Number(higherBudget);
    const canCompare = Number.isInteger(budget) && budget > archived.budget && budget <= maxBudget;
    const comparison = result?.baseline === baseline ? result.evidence : null;
    const unit = archived.source.definition.units.position;

    const run = async () => {
        if (!visible || !canCompare || pending.current) return;
        const job = new AbortController();
        pending.current = job;
        setResult(null);
        setNotice("");
        setPhase("Preparing sample budget comparison");
        try {
            const output = await runCurveNumericalStudy({ ...archived, kind: "distance-budget-comparison", higherBudget: budget },
                job.signal, next => { if (pending.current === job) setPhase(next); });
            if (pending.current !== job || latest.current.baseline !== baseline || !latest.current.visible) return;
            if (output.kind !== "distance-budget-comparison") throw new Error("The worker returned a different Curve study.");
            setResult({ baseline, evidence: output.evidence });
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

    if (archived.budget >= maxBudget) return <p>The original study already uses the {maxBudget}-sample limit.</p>;
    return <fieldset data-testid="curve-arc-length-budget-comparison">
        <legend>Compare sample budgets</legend>
        <p>Saved source revision {archived.source.definition.identity.curveRevision} · original budget {archived.budget}
            {" · "}refined target {display(archived.tolerance / 4)} {unit}</p>
        <label>Higher sample budget<input type="number" value={higherBudget} min={archived.budget + 1} max={maxBudget} step={1}
            disabled={!!phase} onChange={event => {
                setHigherBudget(event.target.value);
                setResult(null);
                setNotice("");
            }} /></label>
        <button type="button" disabled={!canCompare || !!phase} onClick={() => void run()}>Compare sample budgets</button>
        {phase && <div aria-live="polite">
            <span>{phase}</span>
            <button type="button" onClick={() => pending.current?.abort(new Error("Sample budget comparison cancelled."))}>Cancel comparison</button>
        </div>}
        {comparison && <>
            <div className="curve-report-table-scroll"><table>
                <caption>Refined arc-length results ({unit})</caption>
                <thead><tr>{comparison.columns.map(column => <th scope="col" key={column}>{column}</th>)}</tr></thead>
                <tbody>{comparison.rows.map(([label, ...values]) => <tr key={String(label)}>
                    <th scope="row">{label}</th>{values.map((value, index) => <td key={comparison.columns[index + 1]}>{display(value)}</td>)}
                </tr>)}</tbody>
            </table></div>
            {comparison.summary["Change in estimated length"] === null
                ? <p>Length change is unavailable because both runs need a complete distance axis.</p>
                : <p>Change in estimated length {display(comparison.summary["Change in estimated length"])} {unit}</p>}
            <button type="button" onClick={() => {
                try {
                    onSave(comparison);
                } catch (error) {
                    setNotice(error instanceof Error ? error.message : String(error));
                }
            }}>Save budget comparison</button>
        </>}
        {notice && <p role="status">{notice}</p>}
    </fieldset>;
}
