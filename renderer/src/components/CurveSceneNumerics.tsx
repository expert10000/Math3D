import { useEffect, useRef, useState } from "react";
import type { CurveAnalysisWorkspaceDocument } from "../curveAnalysis/persistence";
import { distance as pointDistance, type Point3 } from "../curveAnalysis/curveNumericalWorkflows";
import { validClosedEdgeArcRange } from "../curveAnalysis/curveRecordedEdgeDistance";
import { isDirectRecordedPolyline } from "../curveAnalysis/curveScene";
import { visibleCurveContact, type CurveContactInspection } from "../curveAnalysis/curveContactInspection";
import { contactSplitCandidate, type ContactResult, type ContactRun } from "../curveAnalysis/curveContactSplit";
import { recordedSelfContactLoopCandidate } from "../curveAnalysis/curveSelfContactLoop";
import { distanceTrimProblem, retainedDistanceProbe, validDistanceTrimRange, type DistanceResult } from "../curveAnalysis/curveDistanceTrim";
import { workflowSeriesSvg, type CurveWorkflowEvidence } from "../curveAnalysis/curveWorkflowEvidence";
import type { CurveNumericalRequest, CurveNumericalResult, CurveNumericalSource } from "../curveAnalysis/curveNumericalStudy";
import { runCurveNumericalStudy } from "../curveAnalysis/curveNumericalStudyClient";

const generation = ({ definition }: CurveNumericalSource) =>
    [definition.identity.curveId, definition.identity.curveRevision, definition.fingerprint];
const percent = (coverage: number) => `${(100 * coverage).toFixed(1)}%`;
const contactPoint = ({ x, y, z }: Point3) => `(${[x, y, z].map(value => Number(value.toPrecision(7))).join(", ")})`;

export function CurveSceneNumerics({ workspace, onEvidence, onSplitContact, onExtractLoop, onTrimDistance, onExtractClosedArc, onProbe, onInspectContact, mode, visible }: {
    workspace: CurveAnalysisWorkspaceDocument;
    onEvidence: (e: CurveWorkflowEvidence) => void;
    onSplitContact: (result: ContactResult, run: ContactRun, index: number) => void;
    onExtractLoop: (result: ContactResult, run: ContactRun, index: number) => void;
    onTrimDistance: (result: DistanceResult, start: number, end: number) => void;
    onExtractClosedArc: (result: DistanceResult, start: number, span: number) => void;
    onProbe?: (u: number) => void;
    onInspectContact?: (inspection: CurveContactInspection | null) => void;
    mode: "contacts" | "distance";
    visible: boolean;
}) {
    const [tolerance, setTolerance] = useState(.0001);
    const [budget, setBudget] = useState(1024);
    const [count, setCount] = useState(65);
    const [contactMode, setContactMode] = useState<"pair" | "self" | "closest">("pair");
    const [distance, setDistance] = useState(0);
    const [trimStart, setTrimStart] = useState("0");
    const [trimEnd, setTrimEnd] = useState("");
    const [forwardLength, setForwardLength] = useState("");
    const [refine, setRefine] = useState(true);
    const [notice, setNotice] = useState("");
    const [phase, setPhase] = useState("");
    const [retained, setRetained] = useState<{ key: string; result: CurveNumericalResult } | null>(null);
    const [contactRun, setContactRun] = useState<ContactRun>("requested");
    const [selectedContact, setSelectedContact] = useState<{ index: number; inspection: CurveContactInspection } | null>(null);
    const pending = useRef<AbortController | null>(null);
    const scene = workspace.scene;
    const active = scene.entries.find(entry => entry.id === scene.activeId);
    const recordedDistance = mode === "distance" && !!active && isDirectRecordedPolyline(active.definition);
    const closedArc = recordedDistance && active.definition.domain.closed;
    const sources = contactMode === "self" ? (active ? [active] : []) : scene.selectedIds.flatMap(id => {
        const entry = scene.entries.find(candidate => candidate.id === id);
        return entry ? [entry] : [];
    });
    const recordedContacts = mode === "contacts" && sources.length === (contactMode === "self" ? 1 : 2)
        && sources.every(({ definition }) => isDirectRecordedPolyline(definition));
    const key = JSON.stringify(mode === "contacts"
        ? [mode, tolerance, recordedContacts ? null : budget, contactMode, refine, sources.map(source => [generation(source), source.name])]
        : [mode, recordedDistance ? null : [tolerance, budget], count, active && [generation(active), active.name]]);
    const latest = useRef({ key, onEvidence, visible });
    latest.current = { key, onEvidence, visible };
    const canInspectContacts = !!onInspectContact && visible && !phase && retained?.key === key && sources.every(source => source.visible);
    const inspection = canInspectContacts ? visibleCurveContact(selectedContact?.inspection ?? null, scene) : null;

    useEffect(() => () => {
        const job = pending.current;
        pending.current = null;
        job?.abort();
    }, []);
    useEffect(() => {
        pending.current?.abort(new Error("Curve laboratory inputs changed. Run the study again."));
    }, [key]);
    useEffect(() => {
        if (!visible) pending.current?.abort(new Error("Curve laboratory closed. Study cancelled."));
    }, [visible]);
    useEffect(() => {
        if (!canInspectContacts) setSelectedContact(null);
    }, [canInspectContacts]);
    useEffect(() => {
        if (!inspection || !onInspectContact) return;
        onInspectContact(inspection);
        return () => onInspectContact(null);
    }, [inspection, onInspectContact]);

    const run = async () => {
        if (pending.current) return;
        let request: CurveNumericalRequest;
        if (mode === "distance") {
            if (!active) {
                setNotice("Activate a project Curve first.");
                return;
            }
            request = { kind: "distance", source: { definition: active.definition, name: active.name }, tolerance, budget, count };
        } else {
            request = { kind: "contacts", sources: sources.map(({ definition, name }) => ({ definition, name })),
                tolerance, budget, contactMode, refine };
        }
        const job = new AbortController();
        pending.current = job;
        setSelectedContact(null);
        setNotice("");
        setPhase("Preparing background Curve study");
        try {
            const result = await runCurveNumericalStudy(request, job.signal, next => {
                if (pending.current === job) setPhase(next);
            });
            if (pending.current !== job) return;
            if (key !== latest.current.key || !latest.current.visible)
                throw new Error("Curve laboratory inputs changed. Run the study again.");
            latest.current.onEvidence(result.evidence);
            setRetained({ key, result });
            if (result.kind === "contacts") setContactRun(result.requested ? "refined" : "requested");
            setNotice(result.notice);
        } catch (error) {
            if (pending.current === job) setNotice(error instanceof Error ? error.message : String(error));
        } finally {
            if (pending.current === job) {
                pending.current = null;
                setPhase("");
            }
        }
    };
    const contactResult = retained?.result.kind === "contacts" ? retained.result : null;
    const contacts = contactResult?.study;
    const requestedContacts = contactResult?.requested;
    const closestThreshold = (distance: number | null | undefined, threshold: number) =>
        contacts?.recordedEdges && contacts.mode === "closest" && distance != null
            ? ` ${contactResult?.evidence.summary["Position unit"] ?? ""} · ${distance <= threshold ? "within" : "above"} tolerance`
            : "";
    const contactRows = contactRun === "requested" && requestedContacts ? requestedContacts.contacts : contacts?.contacts;
    const splitIndex = inspection && contactResult && selectedContact
        && contactSplitCandidate(scene, contactResult, contactRun, selectedContact.index) ? selectedContact.index : null;
    const loopIndex = inspection && contactResult && selectedContact
        && recordedSelfContactLoopCandidate(workspace, contactResult, contactRun, selectedContact.index) ? selectedContact.index : null;
    const arc = retained?.result.kind === "distance" ? retained.result : null;
    const adaptive = arc?.study.kind === "adaptive-chords" ? arc.study : null;
    const distanceMax = arc && Number.isFinite(arc.study.length) ? arc.study.length : undefined;
    const distanceUnavailable = retained?.key === key && retained.result.kind === "distance-unavailable";
    const trimProblem = arc && (retained?.key === key
        ? distanceTrimProblem(workspace, arc, closedArc ? "closed-arc" : "trim")
        : "Rerun the distance study for the current inputs.");
    const startDistance = trimStart ? Number(trimStart) : NaN;
    const distanceInput = closedArc ? forwardLength : trimEnd;
    const requestedDistance = distanceInput ? Number(distanceInput) : NaN;
    const validRange = closedArc ? validClosedEdgeArcRange : validDistanceTrimRange;
    const canTrim = arc && visible && !phase && !trimProblem && validRange(startDistance, requestedDistance, arc.study.length);
    const canProbe = !!(active && arc?.study.complete
        && active.id === arc.definition.identity.curveId
        && active.definition.identity.curveRevision === arc.definition.identity.curveRevision
        && active.definition.fingerprint === arc.definition.fingerprint);
    return <section className="curve-scene-tool" data-testid={`curve-scene-${mode}`}><h4>{mode === "contacts" ? "Contacts and closest points" : "Arc length, equal-distance samples and probes"}</h4>
    {!recordedDistance && <>
      <label>{mode === "contacts" ? "Geometric tolerance" : "Arc-length refinement target"}<input aria-label={`${mode} tolerance`} type="number" min="0.000000001" step="0.0001" value={tolerance} onChange={e => setTolerance(Number(e.target.value))}/></label>
      {!recordedContacts && <label>Sample budget<input aria-label={`${mode} sample budget`} type="number" min={mode === "contacts" ? 65 : 128} max={mode === "contacts" ? 4096 : 8192} value={budget} onChange={e => setBudget(Number(e.target.value))}/></label>}
    </>}
    {mode === "contacts" ? <><label>Contact analysis<select aria-label="Contact analysis mode" value={contactMode} onChange={e => setContactMode(e.target.value as typeof contactMode)}><option value="pair">Pair intersections / tangencies / overlaps</option><option value="self">Active curve self-intersections</option><option value="closest">3D closest points</option></select></label>
      {recordedContacts && <p>{contactMode === "closest"
          ? "Find the shortest 3D distance between recorded edges. Changing tolerance changes only the clearance comparison."
          : contactMode === "self" ? "Self-intersection analysis compares nonadjacent recorded edges." : "Pair analysis uses the recorded polyline edges."}</p>}
      <label><input type="checkbox" checked={refine} onChange={e => setRefine(e.target.checked)}/>Compare with tolerance/4</label><button disabled={!!phase} onClick={() => void run()}>Analyze and retain contacts</button>
      {contacts && contactResult && <>
        {requestedContacts && <p>Requested tolerance {requestedContacts.tolerance.toPrecision(3)} · {requestedContacts.contacts.length} candidates
          {" · "}closest distance {requestedContacts.closestDistance?.toPrecision(7) ?? "unavailable"}
          {closestThreshold(requestedContacts.closestDistance, requestedContacts.tolerance)}
          {" · "}coverage {percent(requestedContacts.coverageA)} / {percent(requestedContacts.coverageB)}
          {!contacts.recordedEdges && <>{" · "}samples {requestedContacts.samplesA} / {requestedContacts.samplesB}{requestedContacts.samplingLimited && " · sampling limited"}</>}</p>}
        <p>{requestedContacts ? "Refined" : "Requested"} tolerance {contacts.tolerance.toPrecision(3)} · {contacts.contacts.length} candidates
          {" · "}closest distance {contacts.closest?.residual.toPrecision(7) ?? "unavailable"}
          {closestThreshold(contacts.closest?.residual, contacts.tolerance)}
          {" · "}coverage {percent(contacts.coverageA)} / {percent(contacts.coverageB)}
          {contacts.recordedEdges
              ? <>{" · "}recorded edges {contacts.samplesA - 1}{contacts.mode !== "self" && ` / ${contacts.samplesB - 1}`}</>
              : <>{" · "}samples {contacts.samplesA} / {contacts.samplesB}{contacts.samplingLimited && " · sampling limited"}</>}</p>
        {requestedContacts && <label>Contact run<select value={contactRun} onChange={event => {
            setContactRun(event.target.value === "requested" ? "requested" : "refined");
            setSelectedContact(null);
        }}><option value="requested">Requested tolerance</option><option value="refined">Refined tolerance</option></select></label>}
        {contactRows?.length ? <div className="curve-report-table-scroll curve-contact-table"><table>
            <thead><tr><th>Class</th><th>t A / t B</th><th>Residual</th><th>Viewport</th></tr></thead>
            <tbody>{contactRows.map((c, i) => <tr key={i}>
                <td>{c.kind}</td><td>{c.tA.toPrecision(6)} / {c.tB.toPrecision(6)}
                    {c.intervalA && c.intervalB && <div>
                        A {c.intervalA.map(t => t.toPrecision(6)).join(" → ")} · B {c.intervalB.map(t => t.toPrecision(6)).join(" → ")}
                    </div>}</td><td>{c.residual.toPrecision(5)}</td>
                <td><button type="button" aria-label={`Inspect candidate ${i + 1}`}
                    aria-pressed={!!inspection && selectedContact?.index === i} disabled={!canInspectContacts}
                    onClick={() => setSelectedContact(selectedContact?.index === i ? null : {
                        index: i,
                        inspection: { a: c.a, b: c.b, sources: contactResult.evidence.sources.map(({ id, revision, fingerprint }) => ({ id, revision, fingerprint })) },
                    })}>Inspect</button></td>
            </tr>)}</tbody>
        </table></div> : <p>No candidates at the {contactRun} tolerance.</p>}
        {retained?.key === key && sources.some(source => !source.visible) && <p>Show the study sources to inspect a candidate in the viewport.</p>}
        {inspection && <p data-testid="curve-contact-inspection-detail">
            A ({contactResult.evidence.sources[0].name}) {contactPoint(inspection.a)}
            {" · "}B ({(contactResult.evidence.sources[1] ?? contactResult.evidence.sources[0]).name}) {contactPoint(inspection.b)}
            {" · "}Gap {Number(pointDistance(inspection.a, inspection.b).toPrecision(7))} {contactResult.evidence.sources[0].definition.units.position}.
        </p>}
        {splitIndex !== null && <button type="button" onClick={() => {
            try {
                onSplitContact(contactResult, contactRun, splitIndex);
                setSelectedContact(null);
                setNotice("Created four split branches and retained their contact evidence.");
            } catch (error) {
                setNotice(error instanceof Error ? error.message : String(error));
            }
        }}>Split both at crossing</button>}
        {loopIndex !== null && <button type="button" onClick={() => {
            try {
                onExtractLoop(contactResult, contactRun, loopIndex);
                setSelectedContact(null);
                setNotice("Created an editable closed loop from the inspected crossing.");
            } catch (error) {
                setNotice(error instanceof Error ? error.message : String(error));
            }
        }}>Extract loop</button>}
      </>}</> : <>
      <label>Equal-distance count<input aria-label="Equal-distance count" type="number" min="2" max="512" value={count} onChange={e => setCount(Number(e.target.value))}/></label><button disabled={!!phase} onClick={() => void run()}>Analyze and retain arc length</button>
      {distanceUnavailable && <fieldset disabled>
        <legend>Trim by distance</legend>
        <button type="button">Create trimmed curve</button>
      </fieldset>}
      {arc && <>
        {adaptive ? <>
          <p>Requested length {adaptive.coarseLength.toPrecision(8)} {arc.definition.units.position} · {adaptive.coarseSamples} samples · coverage {percent(adaptive.coarseCoverage)}</p>
          <p>Refined length {adaptive.length.toPrecision(8)} {arc.definition.units.position} · {adaptive.nodes.length} samples · coverage {percent(adaptive.coverage)}</p>
          <p>Empirical difference {adaptive.difference?.toPrecision(5) ?? "unavailable"}{adaptive.samplingLimited && " · sampling limited"}</p>
          {adaptive.fineChordExcess !== null && <p>Additional length seen in refined probes {adaptive.fineChordExcess.toPrecision(5)} {arc.definition.units.position}
            {" · "}refined target {(adaptive.tolerance / 4).toPrecision(5)} {arc.definition.units.position}</p>}
          {adaptive.sampleBudgetLimited && <p>The sample budget limited arc-length refinement. The estimate may still change with more samples.</p>}
          {adaptive.sameGrid && <p>Both tolerances used the same sample grid. A zero difference does not establish accuracy.</p>}
        </> : arc.study.kind === "recorded-edges" && <p>Recorded-edge length {distanceMax ?? "unavailable"} {arc.definition.units.position} · {arc.study.segments} segments</p>}
        <label>Distance from start ({arc.definition.units.position})<input aria-label="Distance probe" type="number" min="0" max={distanceMax} step={adaptive ? "0.01" : "any"} value={distance} onChange={e => setDistance(Number(e.target.value))}/></label>
        <button disabled={!canProbe} onClick={() => { try {
                if (!canProbe)
                    throw new Error("The source changed. Recompute the arc-length study before probing.");
                const probe = retainedDistanceProbe(arc)(distance);
                onProbe?.((probe.t - arc.definition.domain.min) / (arc.definition.domain.max - arc.definition.domain.min));
                setNotice(`Distance ${distance}: t=${probe.t.toPrecision(9)}, position ${JSON.stringify(probe.position)}`);
            }
            catch (e) {
                setNotice(String(e));
            } }}>Probe retained distance</button>
        <fieldset>
          <legend>{closedArc ? "Extract open arc" : "Trim by distance"}</legend>
          {closedArc && <p>Follow the recorded vertex order. Start before the end of the loop and keep less than one lap.</p>}
          <label>Start distance ({arc.definition.units.position})<input type="number" min="0" max={distanceMax} step="any"
            value={trimStart} onChange={event => setTrimStart(event.target.value)}/></label>
          <label>{closedArc ? "Forward length" : "End distance"} ({arc.definition.units.position})<input type="number" min="0" max={distanceMax} step="any"
            value={distanceInput} onChange={event => (closedArc ? setForwardLength : setTrimEnd)(event.target.value)}/></label>
          <button type="button" disabled={!canTrim} onClick={() => {
              if (!canTrim) return;
              try {
                  if (closedArc) {
                      onExtractClosedArc(arc, startDistance, requestedDistance);
                      setNotice("Created an open arc and retained its distance evidence.");
                  } else {
                      onTrimDistance(arc, startDistance, requestedDistance);
                      setNotice("Created a trimmed Curve and retained its distance evidence.");
                  }
              } catch (error) {
                  setNotice(error instanceof Error ? error.message : String(error));
              }
          }}>{closedArc ? "Create open arc" : "Create trimmed curve"}</button>
          {trimProblem && <p>{trimProblem}</p>}
        </fieldset>
        {!!adaptive?.equalSamples.length && <div dangerouslySetInnerHTML={{ __html: workflowSeriesSvg({ label: "Interval-spacing residual", xLabel: "distance", yLabel: arc.definition.units.position, points: adaptive.equalSamples.map(s => ({ x: s.s, y: s.residual })) }) }}/>}</>}
    </>}
    {phase && <div aria-live="polite">
      <span>{phase}</span>
      <button type="button" onClick={() => pending.current?.abort(new Error("Curve laboratory study cancelled. Previous evidence was retained."))}>Cancel study</button>
    </div>}
    {retained && retained.key !== key && <p>Previous study. Run again to measure the current inputs.</p>}
    {notice && <p role="status">{notice}</p>}
  </section>;
}
