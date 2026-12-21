import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { describePanel, type PanelValues } from "@math3d/core";
import { emptyShelf, type Shelf, type ToolAccess } from "../kernel/projectTools";
import {
  actionSource,
  capture,
  fromEdit,
  previewActions,
  type ActionTool,
  type SemanticAction,
} from "../kernel/actionTools";
import {
  attach,
  bindingGraph,
  boundValue,
  detach,
  makePanel,
  moveControl,
  properties,
  restoredTools,
  type PanelTool,
  type Property,
} from "../kernel/parameterTools";
import type { SceneOwner } from "../geometry/scripting/languageScene";
import { sceneRevision } from "../geometry/scripting/languageScene";
import type { SceneState, CommandTransaction } from "../geometry/scripting/languageTransaction";
import { LocalPanel, derivativePanel, counterPanel } from "./LocalPanel";

export function useProjectTools() {
  const [shelf, set] = useState<Shelf>(emptyShelf);
  const [issues, report] = useState<string[]>([]);
  const [recording, record] = useState<SemanticAction[] | null>(null);
  const [open, display] = useState<string | null>(null);
  const [blocked, block] = useState("");
  const slot = useRef(shelf);
  slot.current = shelf;
  const active = useRef(recording !== null);
  active.current = recording !== null;
  function capacity() {
    if (shelf.panels.length + shelf.recordings.length >= 24) throw Error("Keep up to 24 project tools.");
  }
  const access: ToolAccess = {
    shelf,
    save(source, values) {
      capacity();
      const panel = makePanel(source, values, "Panel " + (shelf.panels.length + 1));
      set({ ...shelf, panels: [...shelf.panels, panel] });
    },
    restore(next, issues) {
      set(next);
      report(issues);
      record(null);
      display(null);
      block("");
    },
  };
  const stable = useRef({
    get panels() {
      return slot.current.panels;
    },
    append(...actions: SemanticAction[]) {
      if (active.current) record((prev) => (prev ? [...prev, ...actions].slice(0, 65) : prev));
    },
    onEdit(entry: CommandTransaction) {
      if (active.current && entry.origin !== "reopen") this.append(...fromEdit(entry));
    },
    conflict(id: string, fields?: string[]) {
      const target = this.panels.find(
        (t) =>
          t.binding?.objectId === id &&
          (!fields ||
            fields.some(
              (f) =>
                t.binding?.property === f ||
                (t.binding?.property === "effective width" && ["width", "sx"].includes(f)),
            )),
      );
      if (!target) return false;
      block("This property has a live binding. Edit the binding, detach it or cancel the change.");
      display(target.id);
      return true;
    },
    undo(
      entry: CommandTransaction,
      side: "before" | "after",
      objects: SceneState["objects"],
      target: SceneState["objects"],
    ) {
      const panels = restoredTools(this.panels, entry, side, objects, target);
      if (panels !== this.panels) set({ ...slot.current, panels });
    },
    clear() {
      set(emptyShelf());
      record(null);
      report([]);
      display(null);
      block("");
    },
  }).current;
  return { stable, access, set, record, recording, issues, open, display, blocked, block, capacity };
}
type Host = ReturnType<typeof useProjectTools>;
type Props = {
  host: Host;
  owner: Omit<SceneOwner, "apply">;
  apply: (entry: CommandTransaction, state: SceneState) => void;
};
export function ProjectTools(props: Props) {
  const { host } = props;
  const tools = [...host.access.shelf.panels, ...host.access.shelf.recordings];
  return (
    <>
      <button
        type="button"
        onClick={() => host.display("")}
        aria-label="Project tools"
        aria-haspopup="dialog"
        title={host.recording ? "Project tools · Recording · " + host.recording.length : "Project tools"}
        style={{
          padding: "3px", border: "1px solid transparent", borderRadius: 6, background: "transparent",
          color: "var(--workspace-control-text)", boxShadow: "none", cursor: "pointer", fontSize: 10,
          width: host.recording ? "auto" : 30, whiteSpace: "nowrap",
        }}
      >
        {host.recording ? (
          <span role="status" aria-label={"Recording " + host.recording.length + " actions"}>● {host.recording.length}</span>
        ) : (
          <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor"
            strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M7 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
            <rect x="2" y="6" width="16" height="11" rx="2" />
            <path d="M2 10h16M8 10v2h4v-2" />
          </svg>
        )}
      </button>
      {tools
        .filter((t) => t.pinned)
        .map((t) => (
          <button
            type="button"
            key={t.id}
            title={t.title}
            aria-label={"Open " + t.title}
            onClick={() => host.display(t.id)}
          >
            {t.title}
          </button>
        ))}
      {host.open !== null && createPortal(<ShelfDialog {...props} />, document.body)}
    </>
  );
}
function ShelfDialog({ host, owner, apply }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [notice, tell] = useState("");
  const [title, name] = useState("Geometry tool");
  const {
    access: { shelf, save },
    set,
    record,
    recording,
  } = host;
  const [target, select] = useState(owner.selectedObjectId ?? "");
  const [property, choose] = useState<Property>("effective width");
  const revision = sceneRevision({ ...owner, tools: host.access });
  const [plan, review] = useState<{
    tool: ActionTool;
    revision: string;
    result: ReturnType<typeof previewActions>;
  }>();
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  function close() {
    host.display(null);
    host.block("");
  }
  function attempt(fn: () => void) {
    tell("");
    try {
      fn();
    } catch (e) {
      tell(String(e));
    }
  }
  function replace(t: PanelTool) {
    set({ ...shelf, panels: shelf.panels.map((p) => (p.id === t.id ? t : p)) });
  }
  function update(t: PanelTool, next: PanelTool, snapshot = false) {
    if (!next.binding) {
      replace(next);
      return;
    }
    const { state, edit } = moveControl(
      t,
      next,
      shelf.panels.filter((p) => p.id !== t.id),
      owner,
      snapshot,
    );
    if (!snapshot) replace(next);
    apply(edit, state);
    host.block("");
  }
  function drawPanel(t: PanelTool) {
    const panel = describePanel(t.source),
      b = t.binding;
    function preview(values: PanelValues): ReactNode {
      if (!b) return;
      const r = boundValue({ ...t, values }, owner.objects);
      return (
        <div className="tool-preview">
          <strong>
            {b.objectId} · {b.property} {Number(r.value.toPrecision(10))}
          </strong>
          {b.property === "effective width" && (
            <p>
              Raw width {r.width} × X scale {Number(r.raw.toPrecision(8))}
            </p>
          )}
          <svg
            viewBox="0 0 300 38"
            role="img"
            aria-label="Preview dimension compared with committed dimension"
          >
            <rect
              x="0"
              y="2"
              width={(290 * r.previous) / Math.max(r.previous, r.value)}
              height="12"
              rx="3"
              fill="#91a9c1"
            />
            <rect
              x="0"
              y="20"
              width={(290 * r.value) / Math.max(r.previous, r.value)}
              height="12"
              rx="3"
              fill="#087b79"
            />
          </svg>
          <small>
            Committed {Number(r.previous.toPrecision(10))} · Preview {Number(r.value.toPrecision(10))} scene
            units
          </small>
        </div>
      );
    }
    return (
      <article key={t.id} aria-label={t.title}>
        <strong>{t.title}</strong>
        <code>{t.source}</code>
        <LocalPanel
          panel={panel}
          values={t.values}
          revision={revision}
          commit={(values) => update(t, { ...t, values })}
          preview={preview}
        />
        {panel.output && (
          <div className="tool-Row">
            {b ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    select(b.objectId);
                    choose(b.property);
                    host.block("Choose a target above and apply the new binding.");
                  }}
                >
                  Edit binding
                </button>
                <button
                  type="button"
                  onClick={() => {
                    replace(detach(t));
                    host.block("");
                  }}
                >
                  Detach
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => attempt(() => update(t, attach(t, target, property), true))}
              >
                Apply snapshot
              </button>
            )}
            <button
              type="button"
              disabled={!target}
              onClick={() => attempt(() => update(t, attach(t, target, property)))}
            >
              {b ? "Replace binding" : "Bind live"}
            </button>
          </div>
        )}
        {b && (
          <details>
            <summary>Binding · {b.id}</summary>
            <pre>
              {bindingGraph([t])
                .map((e) => e.from + " → " + e.to)
                .join("\n")}
            </pre>
          </details>
        )}
        <div className="tool-Row">
          <button type="button" aria-pressed={t.pinned} onClick={() => replace({ ...t, pinned: !t.pinned })}>
            {t.pinned ? "Unpin" : "Pin to toolbar"}
          </button>
          <button
            type="button"
            disabled={!!b}
            onClick={() => {
              set({ ...shelf, panels: shelf.panels.filter((p) => p !== t) });
              host.display("");
            }}
          >
            Remove panel
          </button>
        </div>
      </article>
    );
  }
  const rows = (actions: SemanticAction[]) => (
    <ol>
      {actionSource(actions).map((r, i) => (
        <li key={i}>
          <code>{r.source}</code> · {r.origin} · {r.actionId}
        </li>
      ))}
    </ol>
  );
  return (
    <dialog
      ref={ref}
      className="math-tool-dialog"
      aria-label="Project tools"
      onCancel={close}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <header>
        <h2>Project tools</h2>
        <button type="button" onClick={close}>
          Close
        </button>
      </header>
      <p>
        Save the local command project to keep these tools. Controls stay private until you choose a target
        and bind them.
      </p>
      {host.issues.map((s, i) => (
        <p key={i} role="alert">
          {s}
        </p>
      ))}
      {host.blocked && (
        <div role="alert">
          {host.blocked}{" "}
          <button type="button" onClick={close}>
            Cancel
          </button>
        </div>
      )}
      <div className="tool-Row">
        <label>
          Target box{" "}
          <select value={target} onChange={(e) => select(e.target.value)}>
            <option value="">Choose box</option>
            {owner.objects
              .filter((o) => o.type === "box")
              .map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} · {o.id}
                </option>
              ))}
          </select>
        </label>
        <label>
          Property{" "}
          <select value={property} onChange={(e) => choose(e.target.value as Property)}>
            {properties.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="tool-Row">
        {host.open && (
          <button type="button" onClick={() => host.display("")}>
            All tools
          </button>
        )}
        {[
          [derivativePanel, "Add derivative slider"],
          [counterPanel, "Add local panel"],
        ].map(([source, label]) => (
          <button
            key={source}
            type="button"
            onClick={() =>
              attempt(() => {
                save(source, describePanel(source).initial);
                host.display("");
              })
            }
          >
            {label}
          </button>
        ))}
        <button type="button" disabled={!owner.canUndo} onClick={owner.undo}>
          Undo scene edit
        </button>
        <button type="button" disabled={!owner.canRedo} onClick={owner.redo}>
          Redo scene edit
        </button>
      </div>
      {notice && <p role="alert">{notice}</p>}
      {shelf.panels.filter((t) => !host.open || t.id === host.open).map(drawPanel)}
      <h3>Record Geometry actions</h3>
      {recording ? (
        <>
          <p>Close this dialog to edit the scene. The recorder keeps applied actions only.</p>
          <div className="tool-Row">
            <button
              type="button"
              disabled={!target}
              onClick={() => host.stable.append(capture("select", target))}
            >
              Record selection
            </button>
            <button
              type="button"
              disabled={!target}
              onClick={() => host.stable.append(capture("measure", target))}
            >
              Record width measurement
            </button>
            <label>
              Tool name <input maxLength={80} value={title} onChange={(e) => name(e.target.value)} />
            </label>
            <button
              type="button"
              disabled={
                !title.trim() ||
                !recording.length ||
                recording.length > 64 ||
                recording.some((a) => a.action === "unsupported")
              }
              onClick={() =>
                attempt(() => {
                  host.capacity();
                  const tool: ActionTool = {
                    kind: "actions",
                    workspace: "geometry",
                    version: 1,
                    title: title.trim(),
                    id: crypto.randomUUID(),
                    pinned: false,
                    actions: recording,
                  };
                  set({ ...shelf, recordings: [...shelf.recordings, tool] });
                  record(null);
                  host.display("");
                })
              }
            >
              Save recorded tool
            </button>
            <button type="button" onClick={() => record(null)}>
              Discard recording
            </button>
          </div>
          {recording.some((a) => a.action === "unsupported") && (
            <p role="alert">Unsupported actions block replay. Discard and record supported operations.</p>
          )}
          {recording.length > 64 && <p role="alert">Recording exceeds 64 actions.</p>}
          {rows(recording)}
        </>
      ) : (
        <button
          type="button"
          onClick={() => {
            record([]);
            review(undefined);
            close();
          }}
        >
          Start recording
        </button>
      )}
      {shelf.recordings
        .filter((t) => !host.open || host.open === t.id)
        .map((t) => (
          <article key={t.id}>
            <strong>{t.title}</strong>
            {rows(t.actions)}
            <div className="tool-Row">
              <button
                type="button"
                disabled={!!recording}
                onClick={() =>
                  attempt(() => {
                    review(undefined);
                    review({ tool: t, revision, result: previewActions(t.actions, owner, shelf.panels) });
                  })
                }
              >
                Preview replay
              </button>
              <button
                type="button"
                onClick={() =>
                  set({
                    ...shelf,
                    recordings: shelf.recordings.map((r) => (r === t ? { ...r, pinned: !r.pinned } : r)),
                  })
                }
              >
                {t.pinned ? "Unpin" : "Pin to toolbar"}
              </button>
              <button
                type="button"
                onClick={() => {
                  set({ ...shelf, recordings: shelf.recordings.filter((r) => r !== t) });
                  host.display("");
                }}
              >
                Remove recording
              </button>
            </div>
            {plan?.tool === t && (
              <>
                <pre>{[...plan.result.entry.diff, ...plan.result.readings].join("\n")}</pre>
                {plan.revision !== revision ? (
                  <p>Scene changed. Preview again.</p>
                ) : (
                  <button
                    type="button"
                    disabled={!plan.result.entry.recording?.commands.length}
                    onClick={() => {
                      apply(plan.result.entry, plan.result.state);
                      review(undefined);
                    }}
                  >
                    Apply replay
                  </button>
                )}
              </>
            )}
          </article>
        ))}
    </dialog>
  );
}
