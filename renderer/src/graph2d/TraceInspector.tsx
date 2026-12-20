import { useState } from "react";
import {
  archiveTraces,
  proposeTrace,
  reopenTraces,
  traceInputs,
  type TraceAction,
  type TraceRecord,
  type Graph2DDocument,
} from "@math3d/core";
export function TraceInspector({ doc, id }: { doc: Graph2DDocument; id: string }) {
  const [history, save] = useState<TraceRecord[]>([]),
    [draft, preview] = useState<TraceRecord>(),
    [error, warn] = useState(""),
    [track, choose] = useState(id),
    [reverse, flip] = useState(false);
  const last = history.at(-1),
    selected = draft ?? last,
    t = selected?.trace;
  const available =
    doc.source.constructions?.objects.filter(
      (c) => c.kind === "point-on-curve" && c.inputs[0]?.objectId === id,
    ) ?? [];
  const tracked = available.some((c) => c.id === track) ? track : id;
  function current(a: TraceRecord) {
    try {
      return (
        JSON.parse(a.document).identity.id === doc.identity.id &&
        a.inputs.key === traceInputs(doc, a.trace.tracked).key
      );
    } catch {
      return false;
    }
  }
  function attempt(f: () => void) {
    try {
      warn("");
      f();
    } catch (e) {
      warn(String(e));
    }
  }
  function file(name: string, records: TraceRecord[]) {
    const url = URL.createObjectURL(new Blob([archiveTraces(records)], { type: "application/json" })),
      a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  return (
    <details>
      <summary>Linked trace study</summary>
      <label>
        Track{" "}
        <select
          value={tracked}
          onChange={(e) => {
            choose(e.target.value);
            preview(undefined);
          }}
        >
          <option value={id}>Parameter t</option>
          {available.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label} · {c.id}
            </option>
          ))}
        </select>
      </label>
      <label>
        <input
          type="checkbox"
          checked={reverse}
          onChange={(e) => {
            flip(e.target.checked);
            preview(undefined);
          }}
        />
        Reverse traversal
      </label>
      <div>
        {(["capture", "refresh", "freeze", "detach", "fork"] as TraceAction[]).map((a) => (
          <button
            type="button"
            key={a}
            disabled={(a !== "capture" && !last) || (a === "refresh" && last?.mode !== "linked")}
            onClick={() => attempt(() => preview(proposeTrace(doc, tracked, a, last, reverse)))}
          >
            Preview {a}
          </button>
        ))}
      </div>
      {selected && t && (
        <>
          <p>
            {selected.action} · {selected.mode} ·{" "}
            {selected.mode === "linked" && !current(selected) ? "Source changed" : "Saved source"} ·{" "}
            {t.reverse ? "decreasing" : "increasing"} t
          </p>
          <p>
            Sampled length {t.distance.toPrecision(8)} · refinement difference{" "}
            {t.refinementDelta.toPrecision(3)} · {t.paths.length} paths · {t.gaps.length} undefined samples
          </p>
          <p>
            Dependencies{" "}
            {selected.inputs.dependencies.map((v) => v.name + "=" + v.value).join(", ") || "none"}
          </p>
        </>
      )}
      {draft && (
        <>
          <button
            type="button"
            disabled={draft.mode === "linked" && !current(draft)}
            onClick={() => {
              save([...history, draft].slice(-12));
              preview(undefined);
            }}
          >
            Keep study
          </button>
          <button type="button" onClick={() => preview(undefined)}>
            Discard preview
          </button>
        </>
      )}
      {last && !draft && (
        <>
          <button type="button" onClick={() => save(history.slice(0, -1))}>
            Undo study
          </button>
          <button type="button" onClick={() => attempt(() => file("trace.json", [last]))}>
            Save snapshot
          </button>
          <button type="button" onClick={() => attempt(() => file("trace-history.json", history))}>
            Save history
          </button>
        </>
      )}
      <label>
        Reopen study{" "}
        <input
          type="file"
          accept=".json"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              if (f.size > 4000000) throw Error("Study too large");
              const records = reopenTraces(await f.text());
              save(records);
              preview(undefined);
              warn("");
            } catch (e) {
              warn(String(e));
            }
          }}
        />
      </label>
      {error && <p role="status">{error}</p>}
    </details>
  );
}
