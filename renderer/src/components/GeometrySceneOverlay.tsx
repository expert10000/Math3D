import { useState } from "react";
import type { ConstructionLabState } from "./ConstructionLabPanel";
import type { GeometryScriptFeedback } from "./GeometryScriptPlacement";
import { OLYMPIAD_PROBLEMS } from "../geometry/olympiadProblems";
import "./geometrySceneOverlay.css";

type Props = {
  construction: ConstructionLabState | null;
  feedback: GeometryScriptFeedback | null;
  missingScene: boolean;
  scriptInViewport: boolean;
  onOpenScript: () => void;
  onOpenProblem: () => void;
};
export function GeometrySceneOverlay(props: Props) {
  const [expanded, setExpanded] = useState(false);
  const problem = OLYMPIAD_PROBLEMS.find(entry => entry.id === props.construction?.taskId);
  const errors = [...new Set(props.construction?.errors ?? [])];
  const failedChecks = props.construction?.checks.filter(check => check.status !== "ok") ?? [];
  return <aside className="geometry-scene-overlays" data-script-open={props.scriptInViewport} aria-label="Scene information" data-testid="geometry-scene-overlay">
    {problem && <section className="geometry-problem-overlay">
      <button type="button" className="geometry-problem-overlay-toggle" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
        {expanded ? "Hide problem & legend" : "Problem & legend"}
      </button>
      {expanded && <div className="geometry-problem-overlay-body">
        <strong>{problem.title}</strong>
        <p><b>Goal:</b> {problem.goal}</p>
        <div aria-label="Diagram legend" className="geometry-problem-legend">
          {problem.id === "om78-2" ? <>
            <span><i style={{ background: "#334155" }} /> Triangle ABC</span>
            <span><i style={{ background: "#2563eb" }} /> Circumcircle of CMN</span>
            <span><i style={{ background: "#d97706" }} /> Tangents QP and QN</span>
            <span><i style={{ background: "#7c3aed" }} /> Goal segments AQ and QM</span>
          </> : <p>Point labels match the objects named in the statement and script. Derived objects follow the free vertices.</p>}
        </div>
        <details><summary>Description</summary><p>{problem.statement}</p></details>
        <details><summary>Assumptions</summary><ul>{problem.assumptions.map(text => <li key={text}>{text}</li>)}</ul></details>
        <small>Numerical checks support exploration; they are not a proof.</small>
        <button type="button" onClick={props.onOpenProblem}>Open full problem</button>
      </div>}
    </section>}
    {props.feedback && <section className="geometry-scene-message is-error" role="alert" data-testid="geometry-viewer-script-error">
      <strong>Script needs correction</strong><pre>{props.feedback.message}</pre>
      <p>The displayed scene has not been updated by this source.</p>
      <button type="button" onClick={props.onOpenScript}>Open script{props.feedback.line ? ` · line ${props.feedback.line}` : ""}</button>
    </section>}
    {props.missingScene && <section className="geometry-scene-message is-error" role="alert">
      <strong>Construction unavailable</strong><p>The editor has not supplied a scene. Open the script to inspect and run its source.</p>
      <button type="button" onClick={props.onOpenScript}>Open script</button>
    </section>}
    {errors.length > 0 && <section className="geometry-scene-message is-error" role="alert" data-testid="geometry-viewer-construction-error">
      <strong>Construction / assumptions need attention</strong><ul>{errors.map(error => <li key={error}>{error}</li>)}</ul>
    </section>}
    {!errors.length && failedChecks.length > 0 && <section className="geometry-scene-message" role="status">
      <strong>{failedChecks.length} numerical check(s) need attention</strong><ul>{failedChecks.map(check => <li key={check.id}>{check.label}: {check.status}</li>)}</ul>
    </section>}
  </aside>;
}
