import { useState } from "react";
import type { AnyCurve } from "@math3d/core";
import type { CurveAnalysisWorkspaceDocument } from "../curveAnalysis/persistence";
import type { CurveContactInspection } from "../curveAnalysis/curveContactInspection";
import { splitSceneContact } from "../curveAnalysis/curveContactSplit";
import { extractClosedSceneArc, trimSceneCurveByDistance } from "../curveAnalysis/curveDistanceTrim";
import { appendWorkflowEvidence } from "../curveAnalysis/curveSceneEvidence";
import { extractRecordedSelfContactLoop } from "../curveAnalysis/curveSelfContactLoop";
import { CurveSceneNumerics } from "./CurveSceneNumerics";
import { CurveScenePlaneCrossings } from "./CurveScenePlaneCrossings";
import { CurveSceneSplineTools } from "./CurveSceneSplineTools";
import { CurveSceneExchange } from "./CurveSceneExchange";
import { CurveSceneEvidence } from "./CurveSceneEvidence";
export function CurveSceneLab({ workspace, onChange, onPreview, onProbe, onInspectContact }: {
    workspace: CurveAnalysisWorkspaceDocument;
    onChange: (workspace: CurveAnalysisWorkspaceDocument) => void;
    onPreview: (curve: AnyCurve | null) => void;
    onProbe?: (u: number) => void;
    onInspectContact?: (inspection: CurveContactInspection | null) => void;
}) {
    const [tab, setTab] = useState("contacts");
    const [expanded, setExpanded] = useState(false);
    return <details className="curve-scene-lab" onToggle={event => setExpanded(event.currentTarget.open)}><summary>Curve laboratory · contacts, distance, spline, exchange</summary><section data-testid="curve-scene-laboratory"><nav aria-label="Curve laboratory tools" className="curve-scene-actions">{[["contacts", "Contacts"], ["distance", "Distance"], ["plane", "Plane crossings"], ["spline", "Spline tools"], ["exchange", "Fit & exchange"], ["evidence", "Evidence"]].map(([id, label]) => <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</button>)}</nav>
    {(tab === "contacts" || tab === "distance") && <CurveSceneNumerics key={tab} mode={tab} visible={expanded} workspace={workspace}
      onEvidence={e => onChange(appendWorkflowEvidence(workspace, e))}
      onSplitContact={(result, run, index) => onChange(splitSceneContact(workspace, result, run, index))}
      onExtractLoop={(result, run, index) => onChange(extractRecordedSelfContactLoop(workspace, result, run, index))}
      onTrimDistance={(result, start, end) => onChange(trimSceneCurveByDistance(workspace, result, start, end))}
      onExtractClosedArc={(result, start, span) => onChange(extractClosedSceneArc(workspace, result, start, span))}
      onProbe={onProbe} onInspectContact={onInspectContact}/>}
    {tab === "plane" && <CurveScenePlaneCrossings workspace={workspace} onChange={onChange} onProbe={onProbe} visible={expanded}/>}
    {tab === "spline" && <CurveSceneSplineTools workspace={workspace} onChange={onChange}/>}
    {tab === "exchange" && <CurveSceneExchange workspace={workspace} onChange={onChange} onEvidence={e => onChange(appendWorkflowEvidence(workspace, e))} onPreview={onPreview}/>}
    {tab === "evidence" && <CurveSceneEvidence workspace={workspace} onChange={onChange} labVisible={expanded}/>}
  </section></details>;
}
