import React from "react";
import { direction, port } from "./geometry/ports.js";
import { fmt } from "./geometry/studyPlan.js";
export const coords = (a) => a.map(fmt).join(", ");
export function usePortPicker(input, change, sources, warn, mode) {
  const [target, set] = React.useState(null);
  const active = mode === "study" && input?.id === "ports" && input.stage === 0;
  React.useEffect(() => {
    if (!active) set(null);
  }, [active]);
  function select({ i, kind }, id, face) {
    try {
      const p = port(
        sources.find((s) => s.id === id),
        face,
        kind,
      );
      const ports = input.ports.slice();
      ports[i] = p;
      change({ ...input, ports });
      set(null);
    } catch (e) {
      warn(e.message);
    }
  }
  return {
    target,
    arm: set,
    select,
    pick: active && target ? (info) => select(target, info.meshKey, info.faceIndex) : undefined,
  };
}
function Picker({ api, i }) {
  const { input, sources, change, picker } = api;
  const p = input.ports[i],
    label = i ? "Outlet" : "Inlet",
    armed = picker.target?.i === i;
  const [id, choose] = React.useState(p?.id ?? sources[i]?.id ?? sources[0]?.id ?? "");
  const [face, index] = React.useState(p?.face ?? 0),
    [kind, type] = React.useState(p?.kind ?? "face");
  function update(patch) {
    const ports = input.ports.slice();
    ports[i] = { ...p, ...patch };
    change({ ...input, ports });
  }
  return (
    <div className="finding31">
      <strong>{label}</strong>
      <div className="row31">
        <select
          aria-label={label + " feature"}
          value={kind}
          onChange={(e) => {
            type(e.target.value);
            picker.arm(null);
          }}
        >
          <option value="face">Face</option>
          <option value="rim">Circular rim</option>
        </select>
        <button aria-pressed={armed} onClick={() => picker.arm(armed ? null : { i, kind })}>
          {armed ? "Click part · cancel" : "Pick " + label.toLowerCase()}
        </button>
      </div>
      {p && (
        <>
          <small>
            {sources.find((s) => s.id === p.id)?.label ?? p.id} · {p.kind} #{p.face}
            <br />
            Center ({coords(p.center)})<br />
            Normal ({coords(direction(p).toArray())})
          </small>
          <div className="row31">
            <label>
              Stand-off
              <input
                aria-label={label + " stand-off"}
                type="number"
                step=".05"
                min="0"
                max="100"
                value={Number.isFinite(p.offset) ? p.offset : ""}
                onChange={(e) => update({ offset: e.target.valueAsNumber })}
              />
            </label>
            <button aria-pressed={p.flip} onClick={() => update({ flip: !p.flip })}>
              Flip normal
            </button>
          </div>
        </>
      )}
      <details>
        <summary>By triangle ID</summary>
        <select aria-label={label + " part"} value={id} onChange={(e) => choose(e.target.value)}>
          {sources.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
        <div className="row31">
          <input
            aria-label={label + " triangle"}
            type="number"
            min="0"
            value={Number.isFinite(face) ? face : ""}
            onChange={(e) => index(e.target.valueAsNumber)}
          />
          <button onClick={() => picker.select({ i, kind }, id, face)}>Use {label.toLowerCase()}</button>
        </div>
      </details>
    </div>
  );
}
export function PortPicker({ api }) {
  return (
    <>
      <Picker api={api} i={0} />
      <Picker api={api} i={1} />
    </>
  );
}
