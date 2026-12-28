import {describeRoute} from "./flowAnalysis";
import {spatialTube} from "./geometry/spatialRoute.js";
import { bend } from "./geometry/studyMeshes.js";
import {comparePorts} from "./geometry/assembly.js";
import { SavedConnection, ConnectionReview } from "./ConnectionReview";
import { assess, inspectConnection, translatedSources, translate, references } from "./geometry/assembly.js";
import { SpatialEditor } from "./SpatialEditor";
import { usePortPicker } from "./PortPicker";
export { TubeGraph } from "./TubeGraph";
import { TubeComparison } from "./TubeComparison";
import { RouteReview, SavedReview } from "./RouteReview";
import { TubeRouting } from "./TubeRouting";
import { TubeInspection } from "./TubeInspection";
import { TubePathEditor } from "./TubePathEditor";
import React from "react";
import { loadProject, checkpoint, guard, replay } from "./geometry/studyReplay.js";
import { Strip } from "./StudyStrip";
import { connection, groups, studies, begin, definition } from "./geometry/studyCatalog.js";
import { regular, section } from "./geometry/studyProfile.js";
import { plan, fmt } from "./geometry/studyPlan.js";

export const studyChoices = [...studies, connection].map(({ id, title, steps }, index) => ({
  id, title, category: groups[Math.floor(index / 5)] ?? "Connections",
  description: steps[steps.length - 1][1], stages: steps.map(step => step[0]),
}));
export function useViewer(mode, edge, prepare, measure, objects, locked, dependencies, sources = []) {
  const [input, setInput] = React.useState(null),
    [warning, warn] = React.useState("");
  const build = (input, edge) => plan(input, edge, prepare, measure, sources);

  const [previous, compare] = React.useState(null);
  const [saved, persist] = React.useState(() => loadProject(null)),
    [editing, edit] = React.useState(null);
  const move = mode === "study" && input?.id === "ports" ? input.move : null;
  const scene = React.useMemo(() => translatedSources(sources, move), [sources, move]);
  const available = React.useMemo(
    () => (editing ? scene.filter((o) => !editing.members.includes(o.id)) : scene),
    [editing, scene],
  );
  const result = React.useMemo(() => {
    if (mode !== "study" || !input) return null;
    if (input.id !== "ports") return build(input, editing?.edge ?? edge);
    const { move, ...clean } = input;
    return inspectConnection(clean, build(clean, editing?.edge ?? edge), available);
  }, [mode, input, edge, editing, sources, available]);
  const project = React.useMemo(
    () => ({
      bank: saved.bank,
      outputs: saved.outputs.filter((o) => objects.some((x) => x.id === o.members[0])),
    }),
    [saved, objects],
  );
  const connectionForMesh=React.useCallback(id=>{
    const entry=project.outputs.find(o=>o.members[0]===id);
    if(!entry)return {};
    try {
      const input=entry.record.input;
      if (input.id === "ports") {
        const route = describeRoute(spatialTube(input), input.values[2]);
        const { changes } = comparePorts(input, sources);
        return { route, portError: changes.join(", ") };
      }
      if (input.id !== "bend" || !input.path || input.path.second || input.variant) return {};
      const { mesh, path, profile } = bend(input);
      const placed = plan(input, entry.edge, prepare, measure, sources);
      if (placed.error) throw Error(placed.error);
      const { x, y, z } = placed.bodies[0].position;
      const offset = [x, y, z];
      const route = describeRoute({
        mesh: { ...mesh, positions: mesh.positions.map((value, i) => value + offset[i % 3]) },
        profile,
        path: { length: path.length, stations: path.stations(input.values[4]), frame: s => {
          const frame = path.frame(s);
          return { tangent: frame.tangent, point: point => frame.point(point).map((value, i) => value + offset[i]) };
        } },
      }, input.path.radius);
      return { route };
    }catch(error){return {portError:error.message};}
  },[project.outputs,sources,prepare,measure]);
  function repair(target, move) {
    try {
      const { record } = target;
      const { input: original } = replay(record, target.edge, build);
      if (move) {
        if (
          !original.ports.some((p) => p.id === move.id) ||
          locked.has(move.id) ||
          dependencies().some((d) => d.objectId === move.id || d.sourceObjectId === move.id)
        )
          throw Error("Unlock this part and resolve dependent constructions first.");
        if (!move.delta.every((x) => Number.isFinite(x) && Math.abs(x) <= 100))
          throw Error("Enter displacements within ±100 u.");
      }
      const updated = assess(record, translatedSources(sources, move));
      if (updated.error) throw Error(updated.error);
      edit(target);
      compare(null);
      change({ ...original, stage: 3, ports: updated.ports, move });
    } catch (e) {
      warn(e.message);
    }
  }
  function resume(c, target = null) {
    try {
      const restored = replay(c, target?.edge ?? edge, build);
      compare(null);
      edit(target);
      change(target ? { ...restored.input, stage: 0 } : restored.input);
    } catch (e) {
      warn(e.message);
    }
  }
  function save(name) {
    const c = checkpoint(name, result);
    persist((data) => ({ ...data, bank: [c, ...data.bank.filter((x) => x.name !== c.name)].slice(0, 24) }));
  }
  function restore(data) {
    persist(loadProject(data));
    browse();
  }
  function commit(newObjects) {
    if (!result) return objects;
    try {
      if (editing) {
        guard(editing, objects, locked, dependencies(), build);
        if (
          project.outputs.some(
            (o) =>
              o !== editing &&
              o.record.input.id === "ports" &&
              references(o.record.input).some((id) => editing.members.includes(id)),
          )
        )
          throw Error("A connected route uses this result. Replay as a copy to preserve its references.");
      }
      if (
        move &&
        (locked.has(move.id) ||
          dependencies().some((d) => d.objectId === move.id || d.sourceObjectId === move.id) ||
          !input.ports.some((p) => p.id === move.id))
      )
        throw Error("Part reference, lock or dependency changed. Restart the preview.");
      const kept = objects.filter((o) => !editing?.members.includes(o.id));
      if (kept.length + newObjects.length > 128) throw Error("Keep the result within 128 dataset meshes.");
      const entry = {
        ...(editing&&input.id==="ports"?{replaces:editing.members[0]}:{}),
        record: checkpoint(result.title, result),
        edge: result.edge,
        members: newObjects.map((x) => x.id),
      };
      persist((data) => ({ ...data, outputs: [entry, ...data.outputs].slice(0, 256) }));
      edit(null);
      setInput(null);
      return kept.map((o) => translate(o, move));
    } catch (e) {
      warn(e.message);
      return null;
    }
  }
  const preview = (meshes) => {
    const visible =
      editing && result && !result.error ? meshes.filter((m) => !editing.members.includes(m.id)) : meshes;
    if (move) return visible.map((m) => (m.id === move.id ? { ...translate(m, move), color: 0xe69725 } : m));
    const id = result?.inspection?.highlight;
    return id ? visible.map((m) => (m.id === id ? { ...m, color: 0xdf4029, opacity: 0.88 } : m)) : visible;
  };

  const last = React.useRef(null);
  React.useEffect(() => {
    if (result && !result.error) last.current = input;
  }, [input, result]);
  const change = (x) => {
    warn("");
    setInput(x);
  };
  const picker = usePortPicker(input, change, available, warn, mode);
  const browse = () => {
    picker.arm(null);
    compare(null);
    edit(null);
    change(null);
  };
  const back = (n) =>
    change({
      ...(input.id === "ports" || !result?.error || last.current?.id !== input.id ? input : last.current),
      stage: n,
    });
  const item = input ? definition(input.id) : null;
  return {
    path:
      item && mode === "study"
        ? { title: item.title, steps: [...item.steps.map((s) => s[0]), "Review", "Measure", "Math"] }
        : null,
    linkedPair(source) {
      return build({ ...source, stage: 3 }, edge).pair;
    },
    showSection(source, station, target) {
      edit(target ?? null);
      change({ ...source, stage: 3, path: { ...source.path, station } });
    },
    replacementForMesh(id){return project.outputs.find(o=>o.replaces===id)?.members[0]},
    connectionForMesh,
    repair,
    moved: (o) => translate(o, move),
    picker,
    pick: picker.pick,
    previous,
    recheck(c) {
      edit(null);
      compare(c);
      change({ ...structuredClone(c.input), stage: 4 });
    },
    choose(id) {
      picker.arm(null);
      compare(null);
      edit(null);
      change(id ? begin(id) : null);
    },
    input,
    change,
    result,
    warning,
    warn,
    browse,
    back,
    item,
    mode,
    objects,
    sources: available,
    checkRoute: (trial) => build(trial, editing?.edge ?? edge),
    project,
    save,
    resume,
    editing,
    commit,
    preview,
    restore,
  };
}
export function Bar({ api, apply }) {
  const { input, item, mode, back, result } = api;
  if (mode !== "study") return null;
  if (!input) return null;
  const i = input.stage,
    steps = [...item.steps.map((s) => s[0]), "Review", "Measure", "Math"],
    review = i === item.steps.length;
  return (
    <Strip
      title={item.title}
      steps={steps}
      index={i}
      back={back}
      hint={result.error || item.steps[i]?.[1] || "Check all dimensions and measurements."}
      action={review ? (api.editing ? "Replace result" : "Apply study") : steps[i + 1]}
      go={result.error ? null : review ? apply : () => back(i + 1)}
    />
  );
}
function pointer(e) {
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM().inverse());
  return [p.x, p.y];
}
function Editor({ input, change }) {
  const active = React.useRef(null);
  const { sketch, values } = input;
  const move = (i, x, y) => {
    const clamp = (v) => Math.min(1.5, Math.max(-1.5, v));
    change({ ...input, sketch: sketch.map((p, j) => (j === i ? [clamp(x), clamp(y)] : p)) });
  };
  const shape = (loop) => loop.map(([x, y]) => [90 + 54 * x, 90 - 54 * y].join(",")).join(" ");
  let inner = "";
  try {
    inner = shape(section(sketch, ...values).inside.map((p) => p.map((x) => x / values[0])));
  } catch {}
  return (
    <>
      <div className="row31">
        <label>
          Vertices
          <select
            value={sketch.length}
            onChange={(e) => change({ ...input, sketch: regular(+e.target.value) })}
          >
            {Array.from({ length: 22 }, (_, i) => (
              <option key={i}>{i + 3}</option>
            ))}
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={input.closed}
            onChange={(e) => change({ ...input, closed: e.target.checked })}
          />
          Closed
        </label>
      </div>
      <svg
        className="dial31"
        viewBox="0 0 180 180"
        height="152"
        width="100%"
        onPointerMove={(e) => {
          if (active.current !== null && e.currentTarget.hasPointerCapture(e.pointerId)) {
            const [x, y] = pointer(e);
            move(active.current, (x - 90) / 54, (90 - y) / 54);
          }
        }}
        onLostPointerCapture={() => (active.current = null)}
      >
        <path d="M5 90H175M90 5V175" stroke="#90aabe" strokeDasharray="3" />
        {input.closed ? (
          <polygon points={shape(sketch)} fill="#9adbd0" stroke="#007566" />
        ) : (
          <polyline points={shape(sketch)} fill="none" stroke="#007566" />
        )}
        {input.closed && inner && <polygon points={inner} fill="white" stroke="#007566" />}
        {sketch.map(([x, y], i) => (
          <circle
            key={i}
            cx={90 + 54 * x}
            cy={90 - 54 * y}
            r="5"
            fill="#08786b"
            tabIndex={0}
            role="button"
            aria-label={"Vertex " + (i + 1)}
            onPointerDown={(e) => {
              e.currentTarget.ownerSVGElement.setPointerCapture(e.pointerId);
              active.current = i;
            }}
            onKeyDown={(e) => {
              let k = e.key;
              if (k.startsWith("Arrow")) {
                e.preventDefault();
                e.stopPropagation();
                move(
                  i,
                  x + (k === "ArrowRight" ? 0.025 : k === "ArrowLeft" ? -0.025 : 0),
                  y + (k === "ArrowUp" ? 0.025 : k === "ArrowDown" ? -0.025 : 0),
                );
              }
            }}
          />
        ))}
      </svg>
      <small>
        Vertex 1 · ({fmt(sketch[0][0] * values[0])}, {fmt(sketch[0][1] * values[0])}) u
      </small>
    </>
  );
}
function Dial({ angle, length, set, radius }) {
  const t = ((Number.isFinite(angle) ? Math.min(180, Math.max(0, angle)) : 0) * Math.PI) / 180,
    x = 96 + 76 * Math.cos(t),
    y = 90 - 76 * Math.sin(t);
  function update(e) {
    let [x, y] = pointer(e);
    set(Math.round((Math.atan2(Math.max(0, 90 - y), x - 96) * 180) / Math.PI));
  }
  return (
    <>
      <svg
        className="dial31"
        data-testid="bend-dial"
        viewBox="0 0 192 104"
        width="192"
        height="104"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          update(e);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) update(e);
        }}
      >
        <path d="M20 90 A76 76 0 0 1 172 90 H20" fill="none" stroke="currentColor" opacity=".3" />
        <path d={"M172 90 A76 76 0 0 0 " + x + " " + y} fill="none" stroke="#168879" strokeWidth="5" />
        <line x1="96" y1="90" x2={x} y2={y} stroke="currentColor" strokeDasharray="4 3" />
        <circle r="8" cx={x} cy={y} fill="#087e78" />
      </svg>
      <small>
        Drag the handle · {t ? "Bend radius " + fmt(radius ?? length / t) + " u" : "Straight path"}
      </small>
    </>
  );
}
export function Panel({ api, Host, fit, close, apply, plot, graph, locate }) {
  const { item, input, change, browse, back, warning, result } = api;
  const [query, filter] = React.useState("");
  const [name, rename] = React.useState(""),
    [added, confirm] = React.useState("");
  const { project, editing, save, resume } = api;
  React.useEffect(() => {
    rename("");
    confirm("");
  }, [item]);
  const match = (text) => text.toLowerCase().includes(query.trim().toLowerCase());
  const stage = input?.stage;
  React.useEffect(() => {
    if (result && !result.error) fit();
  }, [stage, item]);
  if (!item)
    return (
      <Host title="Geometry studies" testId="study-browser" onClose={close}>
        <input
          type="search"
          aria-label="Find a study"
          placeholder="Find a study…"
          value={query}
          onChange={(e) => filter(e.target.value)}
        />
        {warning && <span role="alert">{warning}</span>}
        {project.outputs.length > 0 && (
          <details open={!query}>
            <summary>Applied studies ({project.outputs.length})</summary>
            {project.outputs
              .filter((o) => match(o.record.name))
              .map((o) => (
                <div key={o.members[0]} className="finding31">
                  <strong>{o.record.name}</strong> · {o.record.finding}
                  <SavedReview api={api} record={o.record} />
                  {o.record.input.id === "ports" && <SavedConnection api={api} target={o} />}
                  <div className="geometry-viewport-operation-actions">
                    <button onClick={() => resume(o.record, o)}>Edit result</button>
                    <button onClick={() => resume(o.record)}>Replay as copy</button>
                  </div>
                </div>
              ))}
          </details>
        )}
        {project.bank.length > 0 && (
          <details open={!query}>
            <summary>Project checkpoints ({project.bank.length})</summary>
            <div className="list31">
              {project.bank
                .filter((c) => match(c.name))
                .map((c) => (
                  <div key={c.name}>
                    <button onClick={() => resume(c)}>
                      Replay {c.name}
                      <small>
                        {definition(c.input.id).title} · step {c.input.stage + 1}
                      </small>
                    </button>
                    <SavedReview api={api} record={c} />
                  </div>
                ))}
            </div>
          </details>
        )}
        {match("Connect ports 3D route pipe rim") && (
          <div className="list31">
            <strong>Assembly</strong>
            <button data-testid="route-ports" onClick={() => change(begin("ports"))}>
              Connect ports<small>Ports → Waypoint → Section</small>
            </button>
          </div>
        )}
        {groups.map((group, i) => {
          const items = studies
            .slice(i * 5, i * 5 + 5)
            .filter((s) => match(s.title + " " + group + " " + s.steps.map((x) => x[0]).join(" ")));
          return items.length ? (
            <div key={group} className="list31">
              <strong>{group}</strong>
              {items.map((s) => (
                <button key={s.id} data-testid={"study-open-" + s.id} onClick={() => change(begin(s.id))}>
                  {s.title}
                  <small>{s.steps.map((x) => x[0]).join(" → ")}</small>
                </button>
              ))}
            </div>
          ) : null;
        })}
      </Host>
    );
  const { values, id } = input,
    phase = item.steps[stage],
    valid = !result.error;
  const set = (i, x) => change({ ...input, values: values.map((v, k) => (k === i ? x : v)) });
  const errors = result.curve;
  return (
    <Host
      title={item.title}
      testId="viewer-study-panel"
      onClose={close}
      onReset={() => {
        api.picker.arm(null);
        change(begin(id));
      }}
    >
      {warning && <span role="alert">{warning}</span>}
      {editing && (
        <span className="finding31">
          Editing {editing.record.name} · previous area {fmt(editing.record.area)} u²{" "}
          {editing.record.volume !== null && " · previous volume " + fmt(editing.record.volume) + " u³"}.
          Cancel keeps the original.
        </span>
      )}
      <strong>
        {stage + 1} · {phase?.[0] || "Review"}
      </strong>
      <span>
        {phase?.[1] ||
          (editing
            ? "Replace the original group in one edit. Undo restores the previous geometry."
            : "Apply creates one edit. Measure opens on the first mesh (B for paired tubes).")}
      </span>
      {phase ? (
        phase.slice(2).map((f) => {
          if (input.path && f[0] === "Path length") return null;
          const i = item.fields.indexOf(f),
            [label, start, min, max, step] = f;
          const props = { min, max, step, onChange: (e) => set(i, e.target.valueAsNumber) };
          return (
            <div key={label} className="row31">
              <label>
                {label}
                <input type="number" value={Number.isFinite(values[i]) ? values[i] : ""} {...props} />
              </label>
              <input
                type="range"
                aria-label={"Adjust " + label}
                value={Number.isFinite(values[i]) ? values[i] : start}
                {...props}
              />
            </div>
          );
        })
      ) : (
        <div className="geometry-viewport-operation-fields">
          {input.path && (
            <span>
              Inlet · {input.path.inlet} · radius {input.path.radius} · outlet{" "}
              {fmt(result.inspection?.outlet ?? input.path.outlet)}
              {input.path.second && result.inspection && (
                <>
                  {" "}
                  · connector {fmt(result.inspection.connector)} · second turn {input.path.second.turn}° ·
                  radius {input.path.second.radius}
                </>
              )}
            </span>
          )}
          {item.fields.map(([label], i) =>
            input.path && label === "Path length" ? null : (
              <span key={i}>
                {label} · <b>{values[i]}</b>
              </span>
            ),
          )}
        </div>
      )}
      {id === "ports" && (
        <>
          <SpatialEditor api={api} />
          <ConnectionReview api={api} />
        </>
      )}
      {id === "bend" && stage === 0 && <Editor input={input} change={change} />}
      {id === "bend" && stage === 1 && (
        <TubePathEditor originX={result.bodies?.[0]?.position.x} input={input} change={change} />
      )}
      {id === "bend" && stage === 2 && (
        <Dial radius={input.path?.radius} length={values[2]} angle={values[3]} set={(v) => set(3, v)} />
      )}
      {input.path && stage === 2 && (
        <TubeInspection sources={api.sources} input={input} report={result.inspection} change={change} />
      )}
      {stage === 2 && input.path?.second && input.path.obstacle && (
        <TubeRouting api={api} input={input} change={change} />
      )}
      {input.path && stage >= 3 && (
        <TubeComparison
          input={input}
          result={result}
          change={change}
          plot={plot}
          graph={graph}
          locate={locate}
        />
      )}
      {stage === 4 && result.inspection?.checks && <RouteReview result={result} previous={api.previous} />}
      {id === "torus" && stage === 1 && (
        <div className="row31">
          {[-1, 1].map((k) => (
            <button key={k} onClick={() => set(2, +(values[0] + k * values[1]).toFixed(7))}>
              {k < 0 ? "Inner" : "Outer"} tangency
            </button>
          ))}
        </div>
      )}
      {valid ? (
        <>
          <strong className="finding31" aria-live="polite">
            {result.finding}
          </strong>
          {errors && (
            <>
              <svg aria-label="Absolute volume error" viewBox="0 0 260 74" width="100%">
                <path d="M8 5V66H255" stroke="currentColor" fill="none" />
                <polyline
                  stroke="#138673"
                  strokeWidth="2"
                  fill="none"
                  points={errors
                    .map((e, i) =>
                      [10 + (240 * i) / Math.max(1, errors.length - 1), 65 - (58 * e) / errors[0]].join(","),
                    )
                    .join(" ")}
                />
              </svg>
              <small>Absolute error · {errors.map(fmt).join(" → ")} u³</small>
            </>
          )}
          <details open={!phase}>
            <summary>Study mathematics</summary>
            <p>{result.formula}</p>
          </details>
          {!phase && (
            <span>
              {result.bodies.length} meshes · First mesh · {fmt(result.area)} u² ·{" "}
              {result.volume == null ? "Volume unavailable" : fmt(result.volume) + " u³"}
            </span>
          )}
        </>
      ) : (
        <span role="alert">{result.error}</span>
      )}
      <div className="geometry-viewport-operation-actions">
        {stage > 0 && <button onClick={() => back(stage - 1)}>Back</button>}
        <button disabled={!valid} onClick={fit}>
          Fit preview
        </button>
        <button data-primary="true" disabled={!valid} onClick={phase ? () => back(stage + 1) : apply}>
          {phase ? item.steps[stage + 1]?.[0] || "Review" : editing ? "Replace result" : "Apply study"} →
        </button>
      </div>
      {!(id === "ports" && (stage === 0 || input.move)) && (
        <details>
          <summary>Project checkpoint</summary>
          <p>
            Save the Geometry project to keep these steps. The newest 24 names are retained. Reusing a name
            updates it.
          </p>
          <div className="row31">
            <input
              aria-label="Checkpoint name"
              placeholder="Name this step"
              value={name}
              maxLength={48}
              onChange={(e) => {
                rename(e.target.value);
                confirm("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.stopPropagation();
              }}
            />
            <button
              disabled={!valid || !name.trim()}
              onClick={() => {
                save(name);
                confirm(name.trim());
              }}
            >
              Save checkpoint
            </button>
          </div>
          {added && <span role="status">Added “{added}” to the project.</span>}
        </details>
      )}
      <div className="geometry-viewport-operation-actions">
        <button onClick={browse}>All studies</button>
        <button onClick={close}>Cancel</button>
      </div>
    </Host>
  );
}
