import {
  providers,
  previewMathRoute,
  type Policy,
} from "../kernel/mathRuntime";
import {
  cancelScan,
  scanRuntimes,
  savePolicy,
  runtimeSnapshot,
} from "../kernel/mathPreferences";
import type { GraphIntent } from "../kernel/graphIntent";
export type Choice = Policy["provider"] | "";
export function GraphRoute({
  intent,
  state,
  workspace,
  setWorkspace,
  job,
  setJob,
  policy,
}: {
  intent?: GraphIntent;
  state: ReturnType<typeof runtimeSnapshot>;
  workspace: Choice;
  setWorkspace: (p: Choice) => void;
  job: Choice;
  setJob: (p: Choice) => void;
  policy: Policy;
}) {
  const options = ["auto", ...providers].map((p) => (
    <option key={p} value={p}>
      {p}
    </option>
  ));
  const plan =
    intent && previewMathRoute(intent.request, policy, state.inventory);
  const bridge = window.mathExecution;
  return (
    <>
      <div className="calc-actions">
        <label>
          Application
          <select
            value={state.policy.provider}
            onChange={(e) =>
              savePolicy({
                ...state.policy,
                provider: e.target.value as Policy["provider"],
              })
            }
          >
            {options}
          </select>
        </label>
        <label>
          Workspace
          <select
            value={workspace}
            onChange={(e) => setWorkspace(e.target.value as Choice)}
          >
            <option value="">Inherit</option>
            {options}
          </select>
        </label>
        <label>
          Job
          <select
            value={job}
            onChange={(e) => setJob(e.target.value as Choice)}
          >
            <option value="">Inherit</option>
            {options}
          </select>
        </label>
      </div>
      <div className="calc-actions">
        <label>
          <input
            type="checkbox"
            checked={state.policy.offline}
            onChange={(e) =>
              savePolicy({ ...state.policy, offline: e.target.checked })
            }
          />{" "}
          Offline (application)
        </label>
        {bridge ? (
          <button
            type="button"
            disabled={state.testing}
            onClick={() =>
              state.scanning ? cancelScan() : void scanRuntimes(bridge)
            }
          >
            {state.scanning ? "Stop discovery" : "Discover engines"}
          </button>
        ) : (
          <small>External discovery requires the desktop bridge.</small>
        )}
      </div>
      {plan && (
        <details>
          <summary>
            {plan.mode} · {plan.blocked ?? plan.order.join(" → ")} · 90 s limit
          </summary>
          {plan.candidates.map((c) => (
            <div key={c.provider}>
              {c.provider} {c.version} · {c.reason ?? "Available"}
            </div>
          ))}
        </details>
      )}
    </>
  );
}
