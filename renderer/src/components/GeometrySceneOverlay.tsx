import { useState } from "react";
import type { ConstructionLabState } from "./ConstructionLabPanel";
import type { GeometryScriptFeedback } from "./GeometryScriptPlacement";
import { OLYMPIAD_PROBLEMS } from "../geometry/olympiadProblems";
import { useGeometryWorkspaceLink } from "./GeometryWorkspaceLink";
import { warningObjectIds } from "../geometry/scriptSceneSelection";
import "./geometrySceneOverlay.css";

type Props = {
  construction: ConstructionLabState | null;
  feedback: GeometryScriptFeedback | null;
  missingScene: boolean;
  scriptInViewport: boolean;
  onOpenScript: () => void;
  onOpenProblem: () => void;
};
type LegendShape = "triangle" | "circle" | "tangents" | "equal" | "point" | "line";
function LegendSymbol({ shape, color }: { shape: LegendShape; color: string }) {
  return <svg className="geometry-legend-symbol" viewBox="0 0 34 24" style={{ color }} aria-hidden="true">
    {shape === "triangle" && <><path d="M4 20 14 4 30 20Z" /><circle cx="14" cy="4" r="1.5" /></>}
    {shape === "circle" && <><circle cx="17" cy="12" r="9" /><circle cx="8" cy="12" r="1.5" /><circle cx="21.5" cy="4.2" r="1.5" /><circle cx="21.5" cy="19.8" r="1.5" /></>}
    {shape === "tangents" && <><circle className="geometry-legend-guide" cx="12" cy="12" r="8" /><path d="M16.09 18.87 31 10 14.57 4.42" /><circle cx="31" cy="10" r="1.5" /></>}
    {shape === "equal" && <><path d="m4 5 26 5M4 19l26-5M16 5l-1 6M16 13l1 6" /><circle cx="4" cy="5" r="1.3" /><circle cx="30" cy="14" r="1.3" /></>}
    {shape === "point" && <><path className="geometry-legend-guide" d="M4 19 29 5M8 3l18 19" /><circle cx="17" cy="12" r="3" /></>}
    {shape === "line" && <><path d="m3 19 28-14" /><circle cx="9" cy="16" r="1.5" /><circle cx="25" cy="8" r="1.5" /></>}
  </svg>;
}
export function GeometrySceneOverlay(props: Props) {
  const workspaceLink = useGeometryWorkspaceLink();
  const [expanded, setExpanded] = useState(false);
  const problem = OLYMPIAD_PROBLEMS.find(entry => entry.id === props.construction?.taskId);
  const shortTitle = problem?.id === "om78-2" ? "OM78 · Problem 2" : problem?.id === "olympiad-arc" ? "Olympiad Arc" : "Incircle reflection";
  const errors = [...new Set(props.construction?.errors ?? [])];
  const failedChecks = props.construction?.checks.filter(check => check.status !== "ok") ?? [];
  const scriptErrorCount = props.feedback?.message.split(/\r?\n/).filter(line => /^Line \d+:/i.test(line)).length || 1;
  const nodeColor = (id: string, fallback: number) => `#${(props.construction?.nodes.find(node => node.id === id)?.style?.color ?? fallback).toString(16).padStart(6, "0")}`;
  const legend: Array<{ shape: LegendShape; color: string; label: string }> = problem?.id === "om78-2" ? [
    { shape: "triangle", color: "#334155", label: "Triangle ABC" },
    { shape: "circle", color: nodeColor("Omega", 0x2563eb), label: "Circumcircle of CMN" },
    { shape: "tangents", color: "#d97706", label: "Tangents QP and QN" },
    { shape: "equal", color: "#7c3aed", label: "Goal segments AQ and QM" },
  ] : problem?.id === "olympiad-arc" ? [
    { shape: "triangle", color: nodeColor("AB", 0x6b7280), label: "Triangle ABC" },
    { shape: "circle", color: nodeColor("Omega", 0x2563eb), label: "Circumcircle Omega" },
    { shape: "circle", color: nodeColor("Gamma", 0x7c3aed), label: "Circle through A, O and M" },
    { shape: "line", color: nodeColor("bisPQ", 0x0891b2), label: "Perpendicular bisector of PQ" },
    { shape: "line", color: nodeColor("A_perp_BC", 0x0f766e), label: "Perpendicular to BC through A" },
    { shape: "point", color: nodeColor("X", 0xf97316), label: "Goal point X on Omega" },
  ] : [
    { shape: "triangle", color: nodeColor("AB", 0x6b7280), label: "Triangle ABC" },
    { shape: "circle", color: nodeColor("incircle", 0x2563eb), label: "Incircle and contact points" },
    { shape: "line", color: nodeColor("MX", 0x6b7280), label: "Reflection axes MX and MY" },
    { shape: "point", color: nodeColor("Z", 0xf97316), label: "Reflected-line intersection Z" },
  ];
  return <aside className="geometry-scene-overlays" data-script-open={props.scriptInViewport} aria-label="Scene information" data-testid="geometry-scene-overlay">
    {problem && <section className="geometry-problem-overlay">
      <button type="button" className="geometry-problem-overlay-toggle" aria-label={expanded ? "Hide problem & legend" : "Problem & legend"} aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
        <span className="geometry-problem-toggle-icon" aria-hidden="true"><svg viewBox="0 0 20 20"><path d="M4 15 9 4l7 11H4Z M9 4l2 11M4 15l9-5" /></svg></span>
        <span>{expanded ? shortTitle : "Problem & legend"}</span>
        <svg className="geometry-problem-toggle-chevron" aria-hidden="true" viewBox="0 0 16 16"><path d="m4 6 4 4 4-4" /></svg>
      </button>
      {expanded && <div className="geometry-problem-overlay-body">
        <div className="geometry-problem-goal"><span>To prove</span><strong>{problem.goal}</strong></div>
        {problem.id === "olympiad-arc" && <small className="geometry-problem-proof-note">Fit scene includes the distant auxiliary circle and points P and Q.</small>}
        <div aria-label="Diagram legend" className="geometry-problem-legend">
          <h4>Diagram legend</h4>
          {legend.map(item => <span key={item.label}><LegendSymbol shape={item.shape} color={item.color} /><span>{item.label}</span></span>)}
        </div>
        <details><summary>Description</summary><h3 className="geometry-problem-full-title">{problem.title}</h3><p>{problem.statement}</p></details>
        <details><summary>Assumptions</summary><ul>{problem.assumptions.map(text => <li key={text}>{text}</li>)}</ul></details>
        <small className="geometry-problem-proof-note">Numerical checks support exploration; they are not a proof.</small>
        <button type="button" className="geometry-problem-open" onClick={props.onOpenProblem}>Open full problem <span aria-hidden="true">↗</span></button>
      </div>}
    </section>}
    {props.feedback && <section className="geometry-scene-message is-error is-script-feedback" role="alert" data-testid="geometry-viewer-script-error">
      <strong>Script needs correction</strong>
      <span className="geometry-scene-retained">Showing the last valid scene.</span>
      <div className="geometry-scene-error-actions">
        <details><summary>{scriptErrorCount} {scriptErrorCount === 1 ? "error" : "errors"}{props.feedback.line ? ` · line ${props.feedback.line}` : ""}</summary><pre>{props.feedback.message}</pre></details>
        <button type="button" onClick={props.onOpenScript}>Open script</button>
      </div>
    </section>}
    {props.missingScene && <section className="geometry-scene-message is-error" role="alert">
      <strong>Construction unavailable</strong><p>The editor has not supplied a scene. Open the script to inspect and run its source.</p>
      <button type="button" onClick={props.onOpenScript}>Open script</button>
    </section>}
    {errors.length > 0 && <section className="geometry-scene-message is-error" role="alert" data-testid="geometry-viewer-construction-error">
      <strong>Construction / assumptions need attention</strong><p className="geometry-scene-first-issue">{errors[0]}</p>
      <details><summary>Review {errors.length} issue(s)</summary><ul>{errors.map(error => {
        const ids = warningObjectIds(error, props.construction?.nodes.map(node => node.id) ?? []);
        return <li key={error}>{error}{ids.length > 0 && <button type="button" onClick={() => workspaceLink.select(ids, "check")}>Highlight {ids.join(", ")}</button>}</li>;
      })}</ul></details>
      <div className="geometry-scene-recovery-actions">
        <button type="button" disabled={!workspaceLink.recovery?.canUndoDrag} onClick={() => workspaceLink.recovery?.undoDrag()}>Undo last drag</button>
        <button type="button" disabled={!workspaceLink.recovery?.canRestore} onClick={() => workspaceLink.recovery?.restore()}>{workspaceLink.recovery?.restoreLabel ?? "Restore last valid construction"}</button>
      </div>
    </section>}
    {!errors.length && failedChecks.length > 0 && <section className="geometry-scene-message" role="status">
      <strong>{failedChecks.length} numerical check(s) need attention</strong><details><summary>Review checks</summary><ul>{failedChecks.map(check => <li key={check.id}>{check.label}: {check.status}
        <button type="button" onClick={() => workspaceLink.select(warningObjectIds(check.label, props.construction?.nodes.map(node => node.id) ?? []), "check")}>Highlight check</button></li>)}</ul></details>
      <div className="geometry-scene-recovery-actions"><button type="button" disabled={!workspaceLink.recovery?.canUndoDrag} onClick={() => workspaceLink.recovery?.undoDrag()}>Undo last drag</button>
      <button type="button" disabled={!workspaceLink.recovery?.canRestore} onClick={() => workspaceLink.recovery?.restore()}>{workspaceLink.recovery?.restoreLabel ?? "Restore last valid construction"}</button></div>
    </section>}
  </aside>;
}
