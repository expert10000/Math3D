import { useState } from "react";
import type { CurveAnalysisWorkspaceDocument } from "../curveAnalysis/persistence";
import { curveFromSceneDefinition } from "../curveAnalysis/curveScene";
import { analyzeArcLengthWorkflow, analyzeCurveContacts, invertWorkflowDistance, type ArcLengthWorkflow, type CurveContactStudy } from "../curveAnalysis/curveNumericalWorkflows";
import { makeWorkflowEvidence, workflowSource, workflowSeriesSvg, type CurveWorkflowEvidence } from "../curveAnalysis/curveWorkflowEvidence";
import type { CanonicalCurveDefinition } from "../curveAnalysis/contracts";
export function CurveSceneNumerics({ workspace, onEvidence, onProbe, mode }: {
    workspace: CurveAnalysisWorkspaceDocument;
    onEvidence: (e: CurveWorkflowEvidence) => void;
    onProbe?: (u: number) => void;
    mode: "contacts" | "distance";
}) {
    const [tolerance, setTolerance] = useState(.0001), [budget, setBudget] = useState(1024), [count, setCount] = useState(65), [contactMode, setContactMode] = useState<"pair" | "self" | "closest">("pair"), [distance, setDistance] = useState(0), [refine, setRefine] = useState(true), [notice, setNotice] = useState(""), [busy, setBusy] = useState(false);
    const [contacts, setContacts] = useState<CurveContactStudy | null>(null), [arc, setArc] = useState<{
        definition: CanonicalCurveDefinition;
        study: ArcLengthWorkflow;
    } | null>(null);
    const scene = workspace.scene, active = scene.entries.find(e => e.id === scene.activeId);
    const run = (action: () => void) => { setBusy(true); setNotice("Computing bounded numerical evidence…"); setTimeout(() => { try {
        action();
    }
    catch (e) {
        setNotice(String(e));
    }
    finally {
        setBusy(false);
    } }, 0); };
    const analyzeContacts = () => run(() => {
        const sources = contactMode === "self" ? active ? [active] : [] : scene.selectedIds.map(id => scene.entries.find(e => e.id === id)!);
        if (sources.length !== (contactMode === "self" ? 1 : 2))
            throw new Error("Choose the active source for self-intersections, or select exactly two sources in order.");
        if (sources.some(s => s.definition.units.position !== sources[0].definition.units.position || s.definition.coordinateSystem !== sources[0].definition.coordinateSystem))
            throw new Error("Contact sources must share position units and coordinates.");
        const a = curveFromSceneDefinition(sources[0].definition), b = curveFromSceneDefinition(sources.at(-1)!.definition), study = analyzeCurveContacts(a, b, { mode: contactMode, tolerance, budget }), fine = refine ? analyzeCurveContacts(a, b, { mode: contactMode, tolerance: tolerance / 4, budget }) : null;
        const rows = [...study.contacts.map(c => ["requested", c]), ...(fine?.contacts.map(c => ["refined", c]) ?? [])] as [
            string,
            CurveContactStudy["contacts"][number]
        ][];
        const evidence = makeWorkflowEvidence({ kind: "contacts", label: `${contactMode} contact study: ${sources.map(s => s.name).join(" + ")}`, sources: sources.map(s => workflowSource(s.definition)), settings: { tolerance, budget, mode: contactMode, refinementTolerance: fine ? tolerance / 4 : null }, method: study.method, warnings: [...study.warnings, ...(fine?.warnings ?? [])],
            summary: { "Requested candidates": study.contacts.length, "Refined candidates": fine?.contacts.length ?? null, "Closest distance": study.closest?.residual ?? null, "Position unit": sources[0].definition.units.position, "Valid coverage A": study.coverageA, "Valid coverage B": study.coverageB, "Samples A": study.samplesA, "Samples B": study.samplesB },
            columns: ["Study", "Class", "t A", "t B", "x A", "y A", "z A", "x B", "y B", "z B", "Residual", "Interval A", "Interval B"],
            rows: rows.map(([level, c]) => [level, c.kind, c.tA, c.tB, c.a.x, c.a.y, c.a.z, c.b.x, c.b.y, c.b.z, c.residual, c.intervalA?.join(" … ") ?? null, c.intervalB?.join(" … ") ?? null]),
            series: [{ label: "Refined candidate residuals", xLabel: "candidate index", yLabel: sources[0].definition.units.position, points: (fine ?? study).contacts.map((c, i) => ({ x: i, y: c.residual })) }] });
        onEvidence(evidence);
        setContacts(fine ?? study);
        setNotice(`Retained ${contactMode} evidence with ${study.contacts.length} requested-grid and ${fine?.contacts.length ?? 0} refined-grid candidates. Residuals and limitations are recorded.`);
    });
    const analyzeDistance = () => run(() => {
        if (!active)
            throw new Error("Activate a project Curve first.");
        const definition = active.definition, study = analyzeArcLengthWorkflow(curveFromSceneDefinition(definition), { tolerance, count, budget: Math.max(128, budget) });
        const evidence = makeWorkflowEvidence({ kind: "arc-length", label: `Arc-length study: ${active.name}`, sources: [workflowSource(definition)], settings: { tolerance, count, budget }, method: study.method, warnings: study.warnings,
            summary: { "Fine length estimate": study.length, "Coarse length estimate": study.coarseLength, "Successive difference": study.difference, "Valid parameter coverage": study.coverage, "Global distance axis available": study.complete, "Closure gap": Number.isFinite(study.seamGap) ? study.seamGap : null, "Maximum interval-spacing residual": study.spacing.max, "RMS interval-spacing residual": study.spacing.rms, "Position unit": definition.units.position },
            columns: ["t", "s", "x", "y", "z", "Interval length", "Spacing residual"], rows: study.equalSamples.map(s => [s.t, s.s, s.position.x, s.position.y, s.position.z, s.intervalLength, s.residual]),
            series: [{ label: "Equal-distance spacing residuals", xLabel: `distance (${definition.units.position})`, yLabel: definition.units.position, points: study.equalSamples.slice(1).map(s => ({ x: s.s, y: s.residual })) }] });
        onEvidence(evidence);
        setArc({ definition, study });
        setNotice(study.complete ? `Retained ${study.equalSamples.length} equal-distance samples and refinement diagnostics.` : "Retained partial-path diagnostics; global distance sampling is withheld.");
    });
    return <section className="curve-scene-tool" data-testid={`curve-scene-${mode}`}><h4>{mode === "contacts" ? "Adaptive contacts and closest points" : "Arc length, equal-distance samples and probes"}</h4>
    <label>Geometric tolerance<input aria-label={`${mode} tolerance`} type="number" min="0.000000001" step="0.0001" value={tolerance} onChange={e => setTolerance(Number(e.target.value))}/></label>
    <label>Sample budget<input aria-label={`${mode} sample budget`} type="number" min={mode === "contacts" ? 65 : 128} max={mode === "contacts" ? 4096 : 8192} value={budget} onChange={e => setBudget(Number(e.target.value))}/></label>
    {mode === "contacts" ? <><label>Contact analysis<select aria-label="Contact analysis mode" value={contactMode} onChange={e => setContactMode(e.target.value as typeof contactMode)}><option value="pair">Pair intersections / tangencies / overlaps</option><option value="self">Active curve self-intersections</option><option value="closest">3D closest points</option></select></label>
      <label><input type="checkbox" checked={refine} onChange={e => setRefine(e.target.checked)}/>Compare with tolerance/4</label><button disabled={busy} onClick={analyzeContacts}>Analyze and retain contacts</button>
      {contacts && <><p>{contacts.contacts.length} candidates · closest distance {contacts.closest?.residual.toPrecision(7) ?? "unavailable"} · coverage {(100 * contacts.coverageA).toFixed(1)}% / {(100 * contacts.coverageB).toFixed(1)}%</p><div className="curve-report-table-scroll"><table><thead><tr><th>Class</th><th>t A / t B</th><th>Residual</th></tr></thead><tbody>{contacts.contacts.slice(0, 32).map((c, i) => <tr key={i}><td>{c.kind}</td><td>{c.tA.toPrecision(6)} / {c.tB.toPrecision(6)}</td><td>{c.residual.toPrecision(5)}</td></tr>)}</tbody></table></div></>}</> : <>
      <label>Equal-distance count<input aria-label="Equal-distance count" type="number" min="2" max="512" value={count} onChange={e => setCount(Number(e.target.value))}/></label><button disabled={busy} onClick={analyzeDistance}>Analyze and retain arc length</button>
      {arc && <><p>Length {arc.study.length.toPrecision(8)} {arc.definition.units.position} · empirical difference {arc.study.difference.toPrecision(5)} · coverage {(100 * arc.study.coverage).toFixed(1)}%</p>
        <label>Distance from start ({arc.definition.units.position})<input aria-label="Distance probe" type="number" min="0" max={arc.study.length} step="0.01" value={distance} onChange={e => setDistance(Number(e.target.value))}/></label>
        <button disabled={!arc.study.complete} onClick={() => { try {
                if (active?.definition.fingerprint !== arc.definition.fingerprint)
                    throw new Error("The source changed. Recompute the arc-length study before probing.");
                const probe = invertWorkflowDistance(curveFromSceneDefinition(arc.definition), arc.study.nodes, distance);
                onProbe?.((probe.t - arc.definition.domain.min) / (arc.definition.domain.max - arc.definition.domain.min));
                setNotice(`Distance ${distance}: t=${probe.t.toPrecision(9)}, position ${JSON.stringify(probe.position)}`);
            }
            catch (e) {
                setNotice(String(e));
            } }}>Probe retained distance</button>
        {!!arc.study.equalSamples.length && <div dangerouslySetInnerHTML={{ __html: workflowSeriesSvg({ label: "Interval-spacing residual", xLabel: "distance", yLabel: arc.definition.units.position, points: arc.study.equalSamples.map(s => ({ x: s.s, y: s.residual })) }) }}/>}</>}
    </>}
    {notice && <p role="status">{notice}</p>}
  </section>;
}
