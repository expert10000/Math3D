import React from "react";
import { assess, references } from "./geometry/assembly.js";
import { fmt } from "./geometry/studyPlan.js";
import { coords } from "./PortPicker";

export function SavedConnection({ api, target }) {
  const { input } = target.record;
  const [part, select] = React.useState(input.ports[1].id),
    [delta, set] = React.useState([0, 0, 0]);
  const status = React.useMemo(() => assess(target.record, api.sources), [target, api.sources]);
  const affected = api.project.outputs.filter(
    (o) => o !== target && o.record.input.id === "ports" && references(o.record.input).includes(part),
  );
  const label = (id) => api.sources.find((s) => s.id === id)?.label ?? id;
  return (
    <div className="tube-evidence">
      <span>{input.ports.map((p) => label(p.id) + " #" + p.face).join(" → ")}</span>
      {status.error ? (
        <span role="alert">{status.error}</span>
      ) : (
        <>
          <strong>{status.changes.join(" · ") || "Port references current"}</strong>
          {status.changes.length > 0 && <button onClick={() => api.repair(target)}>Preview repair</button>}
          <details>
            <summary>Move connected part</summary>
            <select aria-label="Connected part" value={part} onChange={(e) => select(e.target.value)}>
              {[...new Set(input.ports.map((p) => p.id))].map((id) => (
                <option key={id} value={id}>
                  {label(id)}
                </option>
              ))}
            </select>
            <div className="row31">
              {delta.map((v, i) => (
                <label key={i}>
                  Δ{"XYZ"[i]}
                  <input
                    aria-label={"Move " + "XYZ"[i]}
                    type="number"
                    step=".1"
                    value={Number.isFinite(v) ? v : ""}
                    onChange={(e) => set(delta.map((x, j) => (i === j ? e.target.valueAsNumber : x)))}
                  />
                </label>
              ))}
            </div>
            {affected.map((o) => (
              <small key={o.members[0]}>
                Also affected · {label(o.members[0])} ({o.members[0].slice(-6)}). Recheck separately after
                applying.
              </small>
            ))}
            <button
              disabled={!delta.every(Number.isFinite) || !delta.some(Boolean)}
              onClick={() => api.repair(target, { id: part, delta })}
            >
              Preview move and repair
            </button>
          </details>
        </>
      )}
    </div>
  );
}
export function ConnectionReview({ api }) {
  const { input, result, editing, change, sources } = api;
  if (input.stage < 2) return null;
  const choices = sources.filter((s) => !input.ports.some((p) => p.id === s.id));
  return (
    <div className="tube-evidence">
      {input.move && (
        <strong>
          Move {sources.find((s) => s.id === input.move.id)?.label} by ({coords(input.move.delta)}) u and
          replace this route together.
        </strong>
      )}
      {input.stage === 2 && (
        <label>
          Extra obstacle
          <select
            value={input.obstacle ?? ""}
            onChange={(e) => change({ ...input, obstacle: e.target.value || undefined })}
          >
            <option value="">Port parts only</option>
            {choices.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      )}
      {result.clearance && (
        <>
          <strong>Section clearance · 0–100% of route</strong>
          <small>
            Teal · preview {editing && " / dashed · saved"}. Each plot uses its own vertical scale. Contact
            includes touching a port. Boxes are solid, other meshes are surfaces.
          </small>
          {result.clearance.map((c) => {
            const old = editing?.record.clearance?.find((x) => x.id === c.id);
            const max = Math.max(...c.samples, ...(old?.samples ?? []), 1e-8);
            const points = (arr) => arr.map((x, i) => [6 + i * 6, 61 - (54 * x) / max].join(",")).join(" ");
            const name = sources.find((s) => s.id === c.id)?.label ?? c.id;
            return (
              <div key={c.id}>
                <b>{name}</b> · {old && old.status + " → "}
                {c.status}
                <svg viewBox="0 0 252 65" width="100%" role="img" aria-label={name + " clearance"}>
                  <path d="M6 4V61H246" stroke="#90aabe" fill="none" />
                  <polyline stroke="#087e78" strokeWidth="2.5" points={points(c.samples)} fill="none" />
                  {old && (
                    <polyline
                      stroke="#c1571b"
                      strokeWidth="1.7"
                      strokeDasharray="4 3"
                      points={points(old.samples)}
                      fill="none"
                    />
                  )}
                </svg>
                <small>
                  Sampled minimum · {old && fmt(old.minimum) + " → "}
                  {fmt(c.minimum)} u · scale 0–{fmt(max)} u
                </small>
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}
