import { useRef, useState } from "react";
import {
  applyGraph2DAuthoring,
  createEmptyGraph2DDocument,
  createGraph2DWorkspaceProject,
  createMath3DProject,
  replaceMath3DProjectWorkspace,
  instantiateGraph2DPreset,
  serializeMath3DProject,
  type Graph2DDocument,
  type Math3DProject,
} from "@math3d/core";
import { Graph2DCommandAdapter } from "./Graph2DCommandAdapter";
import { GraphsWorkspace } from "./GraphsWorkspace";
import { saveLibraryProject, loadLibraryProject } from "../projects/projectLibrary";
import { recommendedWorkspaceDockLayout } from "../workspaceDocks";
const recent = "math3d.graph-web.last-project-id";
export function GraphWebHost() {
  const [doc, update] = useState(() => createEmptyGraph2DDocument(crypto.randomUUID()));
  const [adapter, setAdapter] = useState(() => new Graph2DCommandAdapter(doc));
  const [project, setProject] = useState<Math3DProject>();
  const [message, tell] = useState("");
  const dirty = useRef(false);
  const [epoch, reset] = useState(0);
  function commit(next: Graph2DDocument | undefined | null) {
    if (next) {
      update(next);
      dirty.current = true;
      tell("Unsaved changes");
    }
  }
  function replace(next: Graph2DDocument, saved?: Math3DProject) {
    if (dirty.current && !window.confirm("Discard unsaved Graph changes?")) return;
    const session = new Graph2DCommandAdapter(next);
    setAdapter(session);
    update(session.document());
    setProject(saved);
    dirty.current = !saved;
    reset((k) => k + 1);
    tell(saved ? "Graph project reopened" : "Unsaved changes");
  }
  function save() {
    try {
      const workspace = createGraph2DWorkspaceProject(doc);
      const next = project
        ? replaceMath3DProjectWorkspace(project, workspace)
        : createMath3DProject(workspace, { stableKey: crypto.randomUUID(), title: doc.metadata.title });
      saveLibraryProject(
        localStorage,
        next,
        Date.now(),
        undefined,
        project ? { expectedBytes: serializeMath3DProject(project) } : {},
      );
      setProject(next);
      dirty.current = false;
      localStorage.setItem(recent, next.identity.id);
      tell("Graph project saved");
    } catch (e) {
      tell(String(e));
    }
  }
  function reopen() {
    try {
      const id = localStorage.getItem(recent);
      if (!id) throw Error("No saved Graph project in this browser.");
      const saved = loadLibraryProject(localStorage, id);
      const entry = saved.workspace.entries[0];
      if (
        saved.workspace.entries.length !== 1 ||
        entry?.module !== "graph2d" ||
        entry.checkpoint.format !== "math3d.graph2d-document" ||
        entry.replay ||
        saved.workspace.relations.length ||
        saved.workspace.results.length ||
        saved.workspace.artifacts.length ||
        saved.workspace.constructions.length
      )
        throw Error("Open this project in full Math3D to retain its linked content.");
      replace(entry.checkpoint, saved);
    } catch (e) {
      tell(String(e));
    }
  }
  return (
    <>
      <div className="gux-save">
        <button onClick={save}>Save Graph project</button>
        <button onClick={reopen}>Reopen Graph project</button>
        <button onClick={() => commit(adapter.undo())}>Undo</button>
        <button onClick={() => commit(adapter.redo())}>Redo</button>
        <span role="status">{message}</span>
      </div>
      <GraphsWorkspace
        key={epoch}
        document={doc}
        project={project}
        twoDimensionalOnly
        dockLayout={recommendedWorkspaceDockLayout("graphs")}
        onMathInputCommit={(x) => commit(adapter.commitMathInput(x))}
        onAuthoringCommit={(a) => commit(adapter.commitScene(applyGraph2DAuthoring(adapter.document(), a), a.type))}
        onSelectionCommit={(s) => commit(adapter.commitSelection(s))}
        onViewportCommit={(v) => commit(adapter.commitViewport(v))}
        onGridModeCommit={(v) => commit(adapter.commitGridMode(v))}
        onAxesCommit={(axes) =>
          commit(
            adapter.commitScene(
              { source: doc.source, selection: doc.selection, display: { ...doc.display, axes } },
              "style",
            ),
          )
        }
        onProbesCommit={(pinnedProbes) =>
          commit(
            adapter.commitScene(
              { source: doc.source, selection: doc.selection, display: { ...doc.display, pinnedProbes } },
              "pinned-probes",
            ),
          )
        }
        onConstructionCommit={(a) => commit(adapter.commitConstruction(a))}
        onConstructionBatchCommit={(a) => commit(adapter.commitConstructions(a))}
        onUndo={() => commit(adapter.undo())}
        onRedo={() => commit(adapter.redo())}
        onOpenPreset={(p) => {
          if (p.sidecars.length) throw Error("Open data-backed presets in full Math3D.");
          replace(instantiateGraph2DPreset(p, crypto.randomUUID()).document);
        }}
      />
    </>
  );
}
