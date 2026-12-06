import type { ConstructionWorkspaceTab } from "./ConstructionLabPanel";
import type { ProblemCheckResult } from "../geometry/problemGraph";
import { OLYMPIAD_PROBLEMS, type OlympiadProblemId } from "../geometry/olympiadProblems";
import "./geometryOlympiadPath.css";

type Props = {
  problemId?: string;
  tab: ConstructionWorkspaceTab;
  checks: readonly ProblemCheckResult[];
  errors: readonly string[];
  onProblem: (id: OlympiadProblemId) => void;
  onTab: (tab: ConstructionWorkspaceTab) => void;
  canReturn: boolean;
  onReturn: () => void;
};
export function GeometryOlympiadPath(props: Props) {
  const problem = OLYMPIAD_PROBLEMS.find(entry => entry.id === props.problemId);
  const stage = props.tab === "task" ? "task" : props.tab === "claims" ? "claims" : props.tab === "proof" ? "proof" : "script";
  return <section className="geometry-olympiad-path" aria-label="Olympiad workflow" data-testid="geometry-olympiad-path">
    <div className="geometry-olympiad-title"><strong>Olympiad</strong>
      <label>Problem <select aria-label="Olympiad problem" value={problem?.id ?? ""} onChange={event => props.onProblem(event.target.value as OlympiadProblemId)}>
        <option value="" disabled>Choose a problem</option>
        {OLYMPIAD_PROBLEMS.map(entry => <option key={entry.id} value={entry.id}>{entry.title}</option>)}
      </select></label>
    </div>
    <nav aria-label="Olympiad steps">
      {([{ tab: "task", label: "Problem" }, { tab: "script", label: "Construction / script" }, { tab: "claims", label: "Checks" }, { tab: "proof", label: "Proof notes" }] as const).map(entry =>
        <button key={entry.tab} type="button" aria-current={stage === entry.tab ? "step" : undefined} disabled={!problem && entry.tab !== "task"}
          onClick={() => props.onTab(entry.tab)}>{entry.label}</button>)}
    </nav>
    {problem && <>
      <span>Goal: <strong>{problem.goal}</strong></span>
      <div role="status" className={props.errors.length ? "geometry-olympiad-invalid" : "geometry-olympiad-status"} data-testid="geometry-olympiad-status">
        {props.errors.length ? props.errors.join(" ") : `Assumptions valid · ${props.checks.filter(check => check.status === "ok").length}/${props.checks.length} numerical checks pass`}
      </div>
      <small>Numerical checks support exploration. They do not establish a proof.</small>
    </>}
    {props.canReturn && <button type="button" onClick={props.onReturn}>Return to previous construction</button>}
  </section>;
}
