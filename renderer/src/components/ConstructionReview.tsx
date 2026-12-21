import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { structuralHash } from "@math3d/core";
import {
  constructionByteLimit,
  exportHistory,
  exportSnapshot,
  replayConstruction,
} from "../geometry/scripting/constructionReplay";
import type { SceneOwner } from "../geometry/scripting/languageScene";
import type { CommandTransaction } from "../geometry/scripting/languageTransaction";
import { inspectScratch } from "../geometry/scratchIdentity";
import {
  scratchGraphToSceneScript,
  sceneScriptToScratchGraph,
  type ScratchConstructionGraph,
} from "../geometry/geometryCommandBridge";
import "./migrationPreview.css";
import "./constructionReview.css";

function download(name: string, data: string) {
  const url = URL.createObjectURL(
    new Blob([data], { type: name.endsWith(".json") ? "application/json" : "text/plain" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function Panel({ title, children }: { title: string; children: () => ReactNode }) {
  const [active, set] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (active) {
      const el = dialog.current!;
      el.showModal();
      return () => el.close();
    }
  }, [active]);
  return (
    <>
      <button type="button" onClick={() => set(true)}>
        {title}
      </button>
      {active &&
        createPortal(
          <dialog
            className="migration-dialog construction-review"
            aria-label={title}
            ref={dialog}
            onKeyDown={(e) => e.stopPropagation()}
            onCancel={() => set(false)}
          >
            <header>
              <h2>{title}</h2>
              <button type="button" onClick={() => set(false)}>
                Close
              </button>
            </header>
            {children()}
          </dialog>,
          document.body,
        )}
    </>
  );
}
type Props = {
  owner: Omit<SceneOwner, "apply">;
  history: readonly CommandTransaction[];
  undone: readonly string[];
};
export function ConstructionReview(props: Props) {
  return <Panel title="Construction exports">{() => <Exports {...props} />}</Panel>;
}
function attempt<T>(fn: () => T) {
  try {
    return { value: fn() };
  } catch (error) {
    return { error: String(error) };
  }
}
function Exports({ owner, history, undone }: Props) {
  const active = history.filter((t) => !undone.includes("geometry:" + t.operation.id));
  const boundary = active.findIndex((t) => !t.recording);
  const steps = active.slice(0, boundary === -1 ? active.length : boundary).reverse();
  const snapshot = attempt(() => exportSnapshot(owner));
  const recording = attempt(() => exportHistory(owner, steps));
  const [check, setCheck] = useState("");
  const generation = useRef(0);
  async function verify(file: File) {
    const id = ++generation.current;
    try {
      if (file.size > constructionByteLimit) throw Error("Choose a construction under 2 MB");
      const result = replayConstruction(await file.text());
      if (id !== generation.current) return;
      setCheck(
        "Verified " +
          result.kind +
          " · " +
          result.state.objects.length +
          " objects · " +
          result.frames.length +
          " recorded edits · " +
          result.sceneHash +
          (result.losses.length ? " · " + result.losses.join(" · ") : ""),
      );
    } catch (e) {
      if (id === generation.current) setCheck(String(e));
    }
  }
  return (
    <>
      <p>
        Selected ID · <strong>{owner.selectedObjectId ?? "none"}</strong> · {owner.objects.length} procedural
        objects
      </p>
      <div className="construction-grid">
        <article>
          <h3>Current snapshot</h3>
          <p>Frozen objects and selection. Restores the final state without an edit log.</p>
          <button
            type="button"
            disabled={!snapshot.value}
            onClick={() => download("scene.snapshot.json", snapshot.value!.raw)}
          >
            Export snapshot
          </button>
          {snapshot.error && <p role="alert">{snapshot.error}</p>}
        </article>
        <article>
          <h3>Recorded history</h3>
          <p>
            Baseline and {steps.length} applied edits in order. Includes original sources and resolved values.
            Up to 32 recent edits.
          </p>
          <button
            type="button"
            disabled={!recording.value}
            onClick={() => download("scene.history.json", recording.value!.raw)}
          >
            Export recorded history
          </button>
          {recording.error && <p>{recording.error}</p>}
        </article>
      </div>
      {(snapshot.value ?? recording.value)?.losses.map((loss, i) => (
        <div role="alert" key={i}>
          {loss}
        </div>
      ))}
      <details open>
        <summary>Object identity</summary>
        <table aria-label="Procedural objects">
          <thead>
            <tr>
              <th>ID</th>
              <th>Name</th>
              <th>Shape</th>
              <th>Visibility</th>
            </tr>
          </thead>
          <tbody>
            {owner.objects.map((o) => (
              <tr key={o.id}>
                <td>{o.id}</td>
                <td>{o.name}</td>
                <td>
                  {o.type}
                  {o.type === "box"
                    ? " · " + [o.params.width, o.params.height, o.params.depth].join(" × ")
                    : ""}
                </td>
                <td>{o.visible ? "Shown" : "Hidden"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      {steps.length > 0 && (
        <ol aria-label="Applied construction edits">
          {steps.map((t) => (
            <li key={t.operation.id}>
              <strong>{t.operation.sourceRepresentation}</strong> ·{" "}
              {t.ids.join(", ") || t.operation.objectLabel}
              <pre>{t.recording?.source}</pre>
            </li>
          ))}
        </ol>
      )}
      <label>
        Check exported file in isolation{" "}
        <input
          type="file"
          accept=".json"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void verify(f);
            e.target.value = "";
          }}
        />
      </label>
      <p role="status">
        {check || "Checking a file never changes the open scene or executes saved command source."}
      </p>
    </>
  );
}

export function ScratchReview({ graph }: { graph: ScratchConstructionGraph }) {
  return (
    <Panel title="Inspect construction graph">
      {() => {
        const { rows, edges, diagnostics } = inspectScratch(graph);
        const review = attempt(() => {
          const { script } = scratchGraphToSceneScript(graph);
          if (!script) throw Error("Resolve graph errors before export.");
          const restored = sceneScriptToScratchGraph(script);
          if (!restored.ok || structuralHash(restored.graph) !== structuralHash(graph))
            throw Error("Graph differs after reimport.");
          return script;
        });
        return (
          <>
            <p>
              {rows.length} nodes · {edges.length} references · selected ID {graph.selectedNodeId ?? "none"}
            </p>
            {diagnostics.map((d, i) => (
              <div role="alert" key={i}>
                {d.entityId} {d.message}
              </div>
            ))}
            <table aria-label="Construction references">
              <thead>
                <tr>
                  <th>Scene path</th>
                  <th>Label</th>
                  <th>Inputs</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((n, i) => (
                  <tr key={i}>
                    <td>{n.sceneId}</td>
                    <td>{n.label}</td>
                    <td>{n.incoming.join(", ") || "Independent"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <details>
              <summary>Dependencies, checks and constraints</summary>
              <ul>
                {edges.map((e, i) => (
                  <li key={i}>
                    {e.from} → {e.to} · {e.kind}
                  </li>
                ))}
              </ul>
            </details>
            <p role="status">
              {review.error ?? "Graph and IDs match after reimport. The export includes the Scratch draft."}
            </p>
            <button
              type="button"
              disabled={!review.value}
              onClick={() => download("scratch.scene.txt", review.value!)}
            >
              Export graph as Scene Script
            </button>
          </>
        );
      }}
    </Panel>
  );
}
