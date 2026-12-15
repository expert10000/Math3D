import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  collectSceneExplorerDependents,
  type SceneExplorerEntry,
  type SceneExplorerIndex,
  type SceneExplorerLink,
  type SceneExplorerView,
} from "../geometry/sceneExplorer";
import { SceneObjectNameEditor } from "./SceneObjectNameEditor";
import "./geometrySceneExplorer.css";

export type SceneExplorerAction =
  | "visibility" | "lock" | "label" | "definition" | "parameters" | "locate" | "isolate"
  | "duplicate" | "dependencies" | "dependents" | "open" | "export" | "delete";

type SceneExplorerInput = { label: string; value: string; options: { id: string; name: string }[] };

export type SceneExplorerCommands = {
  onAction: (entry: SceneExplorerEntry, action: SceneExplorerAction) => void;
  onRename: (entry: SceneExplorerEntry, name: string) => void;
  onColor: (entry: SceneExplorerEntry, color: string) => void;
  onOpacity: (entry: SceneExplorerEntry, opacity: number) => void;
  onGroup: (entry: SceneExplorerEntry, group: string) => void;
  getInputs: (entry: SceneExplorerEntry) => SceneExplorerInput[];
  onInputs: (entry: SceneExplorerEntry, values: readonly string[]) => string | null;
};

type Props = {
  entries: readonly SceneExplorerEntry[];
  index: SceneExplorerIndex;
  view: SceneExplorerView;
  onView: (view: SceneExplorerView) => void;
  selectedId: string | null;
  onSelect: (id: string) => void;
  deletingId: string | null;
  onCancelDelete: () => void;
  onConfirmDelete: (entry: SceneExplorerEntry) => void;
  dependencyDirection: "sources" | "dependents" | null;
  commands: SceneExplorerCommands;
  children: ReactNode;
};

const views = [
  ["hierarchy", "Hierarchy"], ["algebra", "Algebra"], ["dependencies", "Dependencies"],
] as const;

export function SceneExplorerReferenceEditor({ inputs, onSave, onSaved, submitLabel = "Apply parameters" }: {
  inputs: readonly SceneExplorerInput[]; onSave: (values: string[]) => string | null;
  onSaved?: () => void; submitLabel?: string;
}) {
  const [values, setValues] = useState(inputs.map(input => input.value));
  const [error, setError] = useState<string | null>(null);
  return <form className="scene-explorer-group-editor" onSubmit={event => {
    event.preventDefault();
    const failure = onSave(values);
    setError(failure);
    if (!failure) onSaved?.();
  }}>
    {inputs.map((input, index) => <label key={input.label}>{input.label}
      <select value={values[index]} required onChange={event => {
        const value = event.currentTarget.value;
        setValues(previous => previous.map((entry, slot) => slot === index ? value : entry));
        setError(null);
      }}>
        <option value="" disabled>Choose an input</option>
        {input.options.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
      </select>
    </label>)}
    {error && <p role="alert">{error}</p>}
    <button type="submit">{submitLabel}</button>
  </form>;
}

export function SceneExplorerActionMenu({ entry, commands, onRename }: {
  entry: SceneExplorerEntry;
  commands: SceneExplorerCommands;
  onRename?: () => void;
}) {
  const [renaming, setRenaming] = useState(false);
  const [editingGroup, setEditingGroup] = useState(false);
  const groupName = entry.group === "default" ? "" : entry.group ?? "";
  const [group, setGroup] = useState(groupName);
  const [editingInputs, setEditingInputs] = useState(false);
  const action = (id: SceneExplorerAction, label: string, disabled = false) => (
    <button type="button" disabled={disabled} onClick={event => {
      const menu = event.currentTarget.closest<HTMLDetailsElement>("details[data-scene-actions]");
      if (menu) menu.open = false;
      commands.onAction(entry, id);
    }}>{label}</button>
  );

  return (
    <div className="scene-explorer-actions" aria-label={`Actions for ${entry.name}`}>
      <div className="scene-explorer-action-pair">
        {action("visibility", entry.visible ? "Hide" : "Show", entry.locked)}
        {action("lock", entry.locked ? "Unlock" : "Lock")}
      </div>
      <button type="button" disabled={entry.locked} onClick={() => {
        if (onRename) onRename();
        else setRenaming(true);
      }}>Rename</button>
      {renaming && <SceneObjectNameEditor
        name={entry.name}
        onCommit={name => { setRenaming(false); commands.onRename(entry, name); }}
        onCancel={() => setRenaming(false)}
      />}
      <div className="scene-explorer-material">
        <label>Color <input type="color" value={entry.color} disabled={entry.locked}
          aria-label={`Color for ${entry.name}`} onChange={event => commands.onColor(entry, event.target.value)} /></label>
        {entry.opacity !== undefined && <label>Opacity <input type="range" min="0.05" max="1" step="0.05"
          value={entry.opacity} disabled={entry.locked} aria-label={`Opacity for ${entry.name}`}
          onChange={event => commands.onOpacity(entry, Number(event.target.value))} /></label>}
      </div>
      {action("label", entry.showLabel ? "Hide label" : "Show label")}
      {action("definition", "Show mathematical definition")}
      {entry.kind === "math" ? <button type="button" disabled={entry.locked}
        onClick={() => setEditingInputs(previous => !previous)}>Edit parameters</button>
        : entry.canEditParameters && action("parameters", "Edit parameters", entry.locked)}
      {editingInputs && <SceneExplorerReferenceEditor inputs={commands.getInputs(entry)}
        onSave={values => commands.onInputs(entry, values)} onSaved={() => setEditingInputs(false)} />}
      {action("locate", "Locate in scene")}
      {action("isolate", "Isolate")}
      {action("duplicate", "Duplicate", entry.locked)}
      {action("dependencies", "Show dependencies")}
      {action("dependents", "Show dependent objects")}
      {entry.openModule && action("open", `Open in ${entry.openModule}`)}
      {action("export", entry.kind === "object" ? "Export GLB" : "Export definition and values")}
      <button type="button" disabled={entry.locked} onClick={() => {
        setGroup(groupName);
        setEditingGroup(!editingGroup);
      }}>{groupName ? "Change group" : "Move to group"}</button>
      {editingGroup && <form className="scene-explorer-group-editor" onSubmit={event => {
        event.preventDefault();
        commands.onGroup(entry, group.trim());
        setEditingGroup(false);
      }}>
        <label>Group name <input value={group} onChange={event => setGroup(event.target.value)} placeholder="Ungrouped" /></label>
        <button type="submit">Apply group</button>
      </form>}
      {action("delete", "Delete", entry.locked)}
    </div>
  );
}

function ExplorerLinks({ title, links, index, onSelect }: {
  title: string;
  links: readonly SceneExplorerLink[];
  index: SceneExplorerIndex;
  onSelect: (id: string) => void;
}) {
  return (
    <section className="scene-explorer-links" aria-label={title}>
      <h3>{title}</h3>
      {links.length ? <ul>
        {links.map(link => <li key={`${link.id}:${link.reference ?? ""}`}>
          {index.byId.has(link.id) ? (
            <button type="button" onClick={() => onSelect(link.id)}>{link.label}</button>
          ) : <span>{link.label}</span>}
          {link.reference && <small>{link.reference}</small>}
        </li>)}
      </ul> : <p>None</p>}
    </section>
  );
}

function DeleteSceneEntry({ entry, affected, onCancel, onConfirm }: {
  entry: SceneExplorerEntry;
  affected: readonly SceneExplorerLink[];
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => { element?.close(); };
  }, []);
  return (
    <dialog
      ref={dialog}
      className="scene-explorer-delete"
      aria-labelledby={title}
      data-testid="scene-explorer-delete-preview"
      onCancel={event => { event.preventDefault(); onCancel(); }}
    >
      <h2 id={title}>Delete {entry.name}?</h2>
      {affected.length ? <>
        <p>Deleting this item can invalidate or remove the following dependents.</p>
        <ul>{affected.map(link => <li key={link.id}>{link.label}</li>)}</ul>
      </> : <p>This item has no dependent objects in the scene.</p>}
      <div>
        <button type="button" autoFocus onClick={onCancel}>Cancel</button>
        <button type="button" className="scene-explorer-confirm-delete" onClick={onConfirm} disabled={entry.locked}>Delete</button>
      </div>
    </dialog>
  );
}

export function GeometrySceneExplorer({
  entries, index, view, onView, selectedId, onSelect, deletingId, onCancelDelete, onConfirmDelete,
  dependencyDirection, commands, children,
}: Props) {
  const [search, setSearch] = useState("");
  const algebra = useRef<HTMLUListElement>(null);
  const id = useId();
  const selected = selectedId ? index.byId.get(selectedId) : undefined;
  const deleting = deletingId ? index.byId.get(deletingId) : undefined;
  const query = search.trim().toLocaleLowerCase();
  const filtered = query ? entries.filter(entry =>
    [entry.name, entry.definition, entry.value, entry.state, entry.group].some(text => text?.toLocaleLowerCase().includes(query))
  ) : entries;
  useEffect(() => {
    if (view !== "algebra" || !selectedId) return;
    Array.from(algebra.current?.children ?? [])
      .find(row => (row as HTMLElement).dataset.explorerId === selectedId)
      ?.scrollIntoView({ block: "nearest" });
  }, [selectedId, view]);
  const linkedId = selected?.id;
  const directDependents = linkedId ? index.dependents.get(linkedId) ?? [] : [];
  const allDependents = linkedId ? collectSceneExplorerDependents(index, linkedId) : [];
  const directIds = new Set(directDependents.map(link => link.id));
  const downstream = allDependents.filter(link => !directIds.has(link.id));
  const actions = selected && <details data-scene-actions className="scene-explorer-selected-actions" key={selected.id}>
    <summary>Actions for {selected.name}</summary>
    <SceneExplorerActionMenu entry={selected} commands={commands} />
  </details>;

  return (
    <section className="geometry-scene-explorer" aria-label="Scene Explorer" data-testid="geometry-scene-explorer">
      <div className="scene-explorer-tabs" role="tablist" aria-label="Scene Explorer views">
        {views.map(([key, label], index) => <button
          key={key}
          id={`${id}-tab-${key}`}
          role="tab"
          type="button"
          aria-selected={view === key}
          aria-controls={`${id}-panel-${key}`}
          tabIndex={view === key ? 0 : -1}
          onClick={() => onView(key)}
          onKeyDown={event => {
            const delta = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
            if (!delta && event.key !== "Home" && event.key !== "End") return;
            event.preventDefault();
            const next = views[event.key === "Home" ? 0
              : event.key === "End" ? views.length - 1
              : (index + delta + views.length) % views.length][0];
            onView(next);
            document.getElementById(`${id}-tab-${next}`)?.focus();
          }}
        >{label}</button>)}
      </div>
      <div id={`${id}-panel-hierarchy`} role="tabpanel" aria-labelledby={`${id}-tab-hierarchy`} hidden={view !== "hierarchy"}>
        {children}
      </div>
      <div id={`${id}-panel-algebra`} role="tabpanel" aria-labelledby={`${id}-tab-algebra`} hidden={view !== "algebra"}>
        <div className="scene-explorer-view">
          <input type="search" aria-label="Search algebra" placeholder="Find definitions or values" value={search}
            onChange={event => setSearch(event.target.value)} />
          {view === "algebra" && actions}
          {filtered.length ? <ul ref={algebra} className="scene-algebra-list">
            {filtered.map(entry => <li key={entry.id} data-explorer-id={entry.id} data-selected={entry.id === selectedId}>
              <button type="button" aria-pressed={entry.id === selectedId} aria-label={entry.name} onClick={() => onSelect(entry.id)}>
                <span className="scene-algebra-name">
                  <strong>{entry.name}</strong><span data-state={entry.state}>{entry.state}</span>
                </span>
                <span className="scene-algebra-definition">{entry.definition}</span>
                {entry.value && <span className="scene-algebra-value">{entry.value}</span>}
                <span className="scene-algebra-status">
                  {[entry.status, !entry.visible && "Hidden", entry.locked && "Locked"].filter(Boolean).join(" · ")}
                </span>
              </button>
            </li>)}
          </ul> : <p>{query ? "No definitions match." : "Create an object to see its definition."}</p>}
        </div>
      </div>
      <div id={`${id}-panel-dependencies`} role="tabpanel" aria-labelledby={`${id}-tab-dependencies`} hidden={view !== "dependencies"}>
        <div className="scene-explorer-view">
          <label>Object
            <select aria-label="Dependency object" value={selected?.id ?? ""}
              onChange={event => { if (event.target.value) onSelect(event.target.value); }}>
              <option value="" disabled>Choose an object</option>
              {entries.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
            </select>
          </label>
          {view === "dependencies" && actions}
          {selected && <>
            <div className="scene-dependency-definition">{selected.definition}</div>
            {dependencyDirection === "dependents" && <ExplorerLinks title="Used by" links={directDependents} index={index} onSelect={onSelect} />}
            <ExplorerLinks title="Depends on" links={index.sources.get(selected.id) ?? []} index={index} onSelect={onSelect} />
            {dependencyDirection !== "dependents" && <ExplorerLinks title="Used by" links={directDependents} index={index} onSelect={onSelect} />}
            {downstream.length > 0 && <ExplorerLinks title="Indirect dependents" links={downstream} index={index} onSelect={onSelect} />}
          </>}
        </div>
      </div>
      {deleting && <DeleteSceneEntry key={deleting.id} entry={deleting}
        affected={collectSceneExplorerDependents(index, deleting.id)}
        onCancel={onCancelDelete} onConfirm={() => onConfirmDelete(deleting)} />}
    </section>
  );
}
