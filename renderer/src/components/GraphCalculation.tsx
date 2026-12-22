import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  createStableDocumentId,
  structuralHash,
  type ScientificSourceGeneration,
} from "@math3d/core";
import {
  graphPlot,
  graphInput,
  graphIntent,
  graphOperations,
  type GraphOperation,
} from "../kernel/graphIntent";
import {
  calculateGraph,
  isCurrent,
  type GraphReport,
  type GraphRow,
} from "../kernel/graphExecution";
import { runtimeSnapshot, subscribeRuntime } from "../kernel/mathPreferences";
import { GraphRoute, type Choice } from "./GraphRoute";
import { GraphEvidence } from "./GraphEvidence";
import "./GraphCalculation.css";
export type CalculationProps = {
  initial: string;
  plotLabel?: string;
  source?: ScientificSourceGeneration;
  onPlot?: (input: ReturnType<typeof graphInput>) => void;
  onReport?: (report: GraphReport) => void;
  actions?: (report: GraphReport, row: GraphRow) => ReactNode;
  extra?: (report: GraphReport, accept: (r: GraphReport) => void) => ReactNode;
  scope?: { value: Choice; set: (value: Choice) => void };
};
export function GraphCalculation({
  initial,
  plotLabel = "Review plot",
  source,
  onPlot,
  onReport,
  actions,
  extra,
  scope,
}: CalculationProps) {
  const state = useSyncExternalStore(subscribeRuntime, runtimeSnapshot);
  const [workspace, setWorkspace] = useState<Choice>("");
  const [job, setJob] = useState<Choice>("");
  const selected = job || scope?.value || (scope ? "" : workspace);
  const policy = useMemo(
    () =>
      selected
        ? { ...state.policy, provider: selected, fallback: false }
        : state.policy,
    [state.policy, selected],
  );
  const [command, edit] = useState(initial);
  const [operation, choose] = useState<GraphOperation>("differentiate");
  const [error, warn] = useState("");
  const [report, save] = useState<GraphReport>();
  const [busy, start] = useState(false);
  const active = useRef<AbortController | null>(null);
  const parsed = useMemo(() => {
    try {
      const input = graphInput(command);
      try {
        return { input, intent: graphIntent(command, operation) };
      } catch (e) {
        return { input, problem: (e as Error).message };
      }
    } catch (e) {
      return { problem: (e as Error).message };
    }
  }, [command, operation]);
  const { input, intent } = parsed;
  const binding = source ?? {
    documentId: createStableDocumentId("graph", initial),
    revision: 1,
    generation: 1,
    structuralHash: structuralHash(command),
  };
  const current = useRef(binding);
  current.current = binding;
  const identity = JSON.stringify(binding);
  useEffect(() => {
    start(false);
    warn("");
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, [identity, command, operation, policy]);
  function accept(r: GraphReport) {
    save(r);
    onReport?.(r);
  }
  async function run(compare: boolean) {
    if (!intent || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    start(true);
    warn("");
    save(undefined);
    const timer = setTimeout(() => controller.abort(), 90000);
    try {
      const r = await calculateGraph(
        intent,
        { source: binding, current: () => current.current },
        policy,
        state.inventory,
        window.mathExecution,
        controller.signal,
        compare,
      );
      if (active.current === controller && !controller.signal.aborted)
        accept(r);
    } catch (e) {
      if (active.current === controller)
        warn(
          controller.signal.aborted
            ? "Calculation cancelled or deadline exceeded."
            : (e as Error).message,
        );
    } finally {
      clearTimeout(timer);
      if (active.current === controller) {
        active.current = null;
        start(false);
      }
    }
  }
  const stale =
    !!report &&
    (!isCurrent(report.source, binding) || report.intent.key !== intent?.key);
  return (
    <section className="graph-calculation" aria-label="Graph calculation">
      <label>
        Plot command
        <input
          value={command}
          onChange={(e) => edit(e.target.value)}
          spellCheck={false}
        />
      </label>
      <PlotFields command={command} edit={edit} />
      {input && onPlot && (
        <button type="button" onClick={() => onPlot(input)}>
          {plotLabel}
        </button>
      )}
      <label>
        Operation
        <select
          value={operation}
          onChange={(e) => choose(e.target.value as GraphOperation)}
        >
          {Object.entries(graphOperations).map(([value, head]) => (
            <option key={value} value={value}>
              {head} · {value}
            </option>
          ))}
        </select>
      </label>
      {intent ? (
        <code>{intent.calculation}</code>
      ) : (
        <span role="alert">{parsed.problem}</span>
      )}
      <GraphRoute
        intent={intent}
        state={state}
        policy={policy}
        workspace={scope?.value ?? workspace}
        setWorkspace={scope?.set ?? setWorkspace}
        job={job}
        setJob={setJob}
      />
      <div className="calc-actions">
        <button
          type="button"
          disabled={busy || !intent}
          onClick={() => void run(false)}
        >
          Calculate
        </button>
        <button
          type="button"
          disabled={busy || !intent}
          onClick={() => void run(true)}
        >
          Compare Native, Sage and Wolfram
        </button>
        {busy && (
          <button type="button" onClick={() => active.current?.abort()}>
            Cancel calculation
          </button>
        )}
      </div>
      {error && <div role="alert">{error}</div>}
      {report && (
        <>
          <GraphEvidence
            report={report}
            stale={stale}
            actions={(r) => actions?.(report, r)}
          />
          {!busy && !stale && extra?.(report, accept)}
        </>
      )}
    </section>
  );
}

function PlotFields({
  command,
  edit,
}: {
  command: string;
  edit: (s: string) => void;
}) {
  const [draft, set] = useState({ body: "", lo: "", hi: "" });
  useEffect(() => {
    try {
      const { body, lo, hi } = graphInput(command);
      set({ body, lo, hi });
    } catch {
      /* Preserve partial edits. */
    }
  }, [command]);
  return (
    <div className="calc-actions">
      {(["body", "lo", "hi"] as const).map((name, i) => (
        <label key={name}>
          {["Formula", "From", "To"][i]}
          <input
            size={i ? 6 : 20}
            value={draft[name]}
            onChange={(e) => {
              const next = { ...draft, [name]: e.target.value };
              set(next);
              edit(graphPlot(next.body, next.lo, next.hi));
            }}
          />
        </label>
      ))}
    </div>
  );
}
