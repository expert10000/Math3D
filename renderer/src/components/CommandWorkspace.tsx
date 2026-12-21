import { useRef, useState } from "react";
import { createLanguageSession, exploreCommands, validSceneId } from "@math3d/core";
import { type Program, type CommandRecord } from "../kernel/commandProgram";
import { reopenProject, saveProject, projectKey } from "../kernel/commandProject";
import type { SceneOwner } from "../geometry/scripting/languageScene";

export function useCommandWorkspace() {
  const [session, setSession] = useState(createLanguageSession);
  const [bindings, setBindings] = useState<Program["receipt"]["bindings"]>([]);
  const [records, setRecords] = useState<readonly CommandRecord[]>([]);
  function reset(history = records) {
    setSession(createLanguageSession());
    setBindings([]);
    setRecords(history);
  }
  function commit(p: Program, owner?: SceneOwner) {
    const next = p.commit(session, owner);
    setSession(next.session);
    setBindings(next.bindings);
    setRecords((r) => [next.record, ...r].slice(0, 24));
    return next.record;
  }
  return { session, bindings, records, reset, commit };
}
export type Workspace = ReturnType<typeof useCommandWorkspace>;

export function CommandHelp({
  source,
  caret,
  insert,
  selected,
}: {
  source: string;
  caret: number;
  insert: (s: string, start: number, end: number) => void;
  selected?: string | null;
}) {
  const prefix = source.slice(0, caret).match(/[A-Za-z][A-Za-z0-9]*$/)?.[0];
  const head = prefix ?? source.slice(0, caret).match(/([A-Za-z][A-Za-z0-9]*)\[[^\[\]]*$/)?.[1];
  const entries = head ? exploreCommands(head).slice(0, 6) : [];
  return (
    <div className="command-help">
      {selected && validSceneId(selected) && (
        <button type="button" onClick={() => insert(JSON.stringify(selected), caret, caret)}>
          Insert selected ID · {selected}
        </button>
      )}
      {entries.map((d) => {
        const active = !!(d.handler || d.program);
        const options = ["M3DBox", "M3DSceneSet"].includes(d.head)
          ? ["Width", "Height", "Depth", "Color", "Opacity"]
          : Object.keys(d.options);
        return (
          <div key={d.id}>
            <button
              type="button"
              disabled={!active}
              onClick={() => insert(d.head, caret - head!.length, caret)}
              hidden={!prefix}
            >
              {d.head}
            </button>{" "}
            <code>{d.syntax}</code> ·{" "}
            {active
              ? "Native · " + d.arity.join("–") + " arguments"
              : d.effect === "external"
                ? "Provider only · disabled"
                : "Recognized · unavailable"}
            {d.head === "Plot" && " · " + d.help}
            {options.length > 0 && " · " + options.join(", ")}
            {head?.toLowerCase() === d.head.toLowerCase() && head !== d.head && " · Case sensitive"}
          </div>
        );
      })}
    </div>
  );
}

export function CommandJournal({
  workspace,
  source,
  owner,
  edit,
  last,
}: {
  workspace: Workspace;
  source: string;
  owner?: SceneOwner;
  edit: (s: string) => void;
  last?: CommandRecord;
}) {
  const [notice, setNotice] = useState("");
  const [restore, setRestore] = useState<ReturnType<typeof reopenProject>>();
  const reviewed = useRef(workspace.session);
  function action(fn: () => void) {
    try {
      fn();
    } catch (e) {
      setNotice(String(e));
      setRestore(undefined);
    }
  }
  return (
    <>
      {last && (
        <p role="status">
          {last.source !== source ? "Stale result · source edited" : "Last run · " + last.origin} ·{" "}
          <code>{last.resultHash}</code>
        </p>
      )}
      <details>
        <summary>Command history · {workspace.records.length}</summary>
        {workspace.records.map((r, i) => (
          <details key={r.id + i}>
            <summary>
              {r.origin} · {r.source.slice(0, 52)}
            </summary>
            <pre>{JSON.stringify(r, null, 2)}</pre>
          </details>
        ))}
      </details>
      {owner && (
        <details>
          <summary>Local command project</summary>
          <p>
            Save this draft, the procedural Scene Script draft when available, the last 24 receipts and
            referenced or selected boxes on this device. Reopening updates matching IDs and clears live
            definitions. Source is never run on open.
          </p>
          <button
            type="button"
            onClick={() =>
              action(() => {
                localStorage.setItem(projectKey, saveProject(source, workspace.records, owner));
                setRestore(undefined);
                setNotice("Command project saved.");
              })
            }
          >
            Save command project
          </button>
          <button
            type="button"
            onClick={() =>
              action(() => {
                const raw = localStorage.getItem(projectKey);
                if (!raw) throw Error("No saved project.");
                reviewed.current = workspace.session;
                setRestore(reopenProject(raw, owner));
                setNotice("");
              })
            }
          >
            Review saved project
          </button>
          <p role="status">{notice}</p>
          {restore && (
            <section aria-label="Saved command project">
              <pre>{restore.project.source}</pre>
              {restore.project.issues.map((s,i)=><p key={i} role="alert">{s}</p>)}
              <p>{restore.project.shelf.panels.length} panels · {restore.project.shelf.recordings.length} recorded tools · No automatic actions</p>
              {restore.project.scriptDraft !== undefined && (
                <details>
                  <summary>Scene Script draft · opens without running</summary>
                  <pre>{restore.project.scriptDraft}</pre>
                </details>
              )}
              {restore.project.boxes.map((o) => (
                <p key={o.id}>
                  {o.id} · width {o.params.width}
                </p>
              ))}
              <p>
                Selection · {restore.project.selectedObjectId ?? "none"} · {restore.project.records.length}{" "}
                receipts
              </p>
              {restore.preview.diff.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
              <button
                type="button"
                onClick={() =>
                  action(() => {
                    if (reviewed.current !== workspace.session) throw Error("Session changed. Review again.");
                    restore.preview.apply(owner);
                    owner.tools?.restore(restore.project.shelf,restore.project.issues);
                    workspace.reset(restore.project.records);
                    edit(restore.project.source);
                    if (restore.project.scriptDraft !== undefined)
                      owner.restoreDrafts?.(restore.project.scriptDraft, restore.project.source);
                    setRestore(undefined);
                    setNotice("Reopened without evaluation.");
                  })
                }
              >
                Restore saved project
              </button>
              <button type="button" onClick={() => setRestore(undefined)}>
                Cancel restore
              </button>
            </section>
          )}
        </details>
      )}
    </>
  );
}
