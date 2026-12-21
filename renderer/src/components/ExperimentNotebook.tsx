import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  examples,
  experiment,
  historyRows,
  saveExperiment,
  studyInput,
  type Experiment,
  type Saved,
} from "../kernel/experiment";
import { recordStudy } from "../kernel/studyHistory";
import { StudyProfile } from "./StudyProfile";
import "./ExperimentNotebook.css";
const key = "math3d.journey.notebook.v1";
const controls = {
  M3DRingProfile: ["Major radius", "Minor radius", "Resolution"],
  M3DRotationStudy: ["Circle radius", "Orientation", "Segments"],
  M3DCubicStudy: ["Coefficient a", "Coefficient b", "Witness x", "Witness y"],
};
export function ExperimentNotebook({
  source = "kernel-lab",
  actions,
  onResult,
  initial = examples.ring,
}: {
  source?: string;
  actions?: (run: Experiment) => ReactNode;
  onResult?: (run: Experiment) => void;
  initial?: string;
}) {
  const [command, edit] = useState(initial);
  const [history, show] = useState<Saved[]>([]);
  const [run, save] = useState<Experiment>();
  const [error, warn] = useState("");
  const [note, tell] = useState("");
  const [busy, start] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => {
    start(false);
    try {
      show(historyRows(localStorage.getItem(key) ?? "[]"));
    } catch {
      warn("Notebook storage unavailable or invalid.");
    }
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, [source]);
  let parsed: ReturnType<typeof studyInput> | undefined;
  try {
    parsed = studyInput(command);
  } catch {
    const partial =
      /^(M3DRingProfile|M3DRotationStudy|M3DCubicStudy)\[([0-9.,+\- ]*)\]$/.exec(
        command,
      );
    if (partial)
      parsed = { head: partial[1], args: partial[2].split(","), command: "" };
  }
  const current =
    run && run.source === source && run.command === parsed?.command;
  const names = parsed && controls[parsed.head as keyof typeof controls];
  function change(next: string) {
    edit(next);
    warn("");
    tell("");
  }
  async function execute(previous?: Saved) {
    if (active.current) return;
    const control = new AbortController();
    active.current = control;
    start(true);
    warn("");
    tell("");
    const input = previous?.command ?? command;
    if (previous) edit(input);
    try {
      await new Promise((resolve) => setTimeout(resolve, 30));
      const result = experiment(input, source, control.signal);
      if (active.current !== control) return;
      save(result);
      onResult?.(result);
      recordStudy(
        "Scientific experiment",
        { source, command: result.command },
        { summary: result.summary, hash: result.hash },
      );
      if (previous)
        tell(
          previous.source !== source
            ? "Reran on a new source. Historical evidence retained."
            : result.hash === previous.hash
              ? "Reproduced saved evidence."
              : "Result changed. Historical evidence retained.",
        );
    } catch (e) {
      if (active.current === control)
        warn(control.signal.aborted ? "Cancelled" : (e as Error).message);
    } finally {
      if (active.current === control) {
        active.current = null;
        start(false);
      }
    }
  }
  return (
    <section
      className="experiment-notebook"
      aria-label="Scientific experiments"
    >
      <h3>Scientific experiments</h3>
      <div className="exp-actions">
        {Object.entries(examples).map(([k, v], i) => (
          <button
            type="button"
            key={k}
            disabled={busy}
            onClick={() => change(v)}
          >
            {["Ring torus", "Rotational field", "Real cubic"][i]}
          </button>
        ))}
      </div>
      <label>
        Study command
        <input
          spellCheck={false}
          disabled={busy}
          value={command}
          onChange={(e) => change(e.target.value)}
        />
      </label>
      {parsed && names && (
        <div className="exp-actions">
          {names.map((label, i) => (
            <label key={label}>
              {label}
              <input
                type="number"
                step="any"
                disabled={busy}
                value={parsed!.args[i]}
                onChange={(e) => {
                  const args = parsed!.args.slice();
                  args[i] = e.target.value;
                  change(parsed!.head + "[" + args.join(",") + "]");
                }}
              />
            </label>
          ))}
        </div>
      )}
      <div className="exp-actions">
        <button type="button" disabled={busy} onClick={() => void execute()}>
          Run experiment
        </button>
        {busy && (
          <button type="button" onClick={() => active.current?.abort()}>
            Cancel
          </button>
        )}
        {current && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              try {
                show(saveExperiment(localStorage, key, run));
                tell("Saved in this browser.");
              } catch {
                warn("Cannot save notebook. Existing cells retained.");
              }
            }}
          >
            Save experiment
          </button>
        )}
      </div>
      {error && <div role="alert">{error}</div>}
      {note && <div role="status">{note}</div>}
      {run && (
        <article data-testid="experiment-result">
          {!current && <strong>Historical result · rerun after editing</strong>}
          <p>{run.summary}</p>
          <StudyProfile key={run.hash} data={run.data} />
          <small>
            Native · {run.data.method} · {run.elapsed.toFixed(1)} ms ·{" "}
            {run.hash}
          </small>
          {current && !busy && actions?.(run)}
        </article>
      )}
      {history.length > 0 && (
        <details>
          <summary>Saved experiments ({history.length})</summary>
          {history.map((cell, i) => (
            <article key={i}>
              <code>{cell.command}</code>
              <p>
                {cell.summary} · {cell.source} · {cell.hash}
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => void execute(cell)}
              >
                Rerun cell {i + 1}
              </button>
            </article>
          ))}
        </details>
      )}
    </section>
  );
}
