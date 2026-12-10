import { createMath3DProject, createMixedWorkspaceDocument, parseMath3DProject,
  type Math3DProject } from "@math3d/core";
import { PROJECT_STORAGE_KEY, projectPayloadKey, saveLibraryProject } from "./projectLibrary";

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Keep the active project, otherwise resume the dedicated study project or create it once. */
export function ensureNumberTheoryProject(store: Store, now = Date.now()): Math3DProject {
  const active = store.getItem(PROJECT_STORAGE_KEY);
  // Invalid existing data must be recovered explicitly, never overwritten by a default.
  if (active !== null) return parseMath3DProject(active);
  const initial = createMath3DProject(createMixedWorkspaceDocument({ entries: [], activeDocumentIds: [],
    results: [], artifacts: [], relations: [], committedSelection: null, constructions: [] }),
  { stableKey: { workspace: "number-theory-default", version: 1 }, title: "Number Theory" });
  const saved = store.getItem(projectPayloadKey(initial.identity.id));
  const project = saved === null ? initial : parseMath3DProject(saved);
  if (project.identity.id !== initial.identity.id) throw new TypeError("The saved Number Theory project has a different identity. Open it from Projects to recover it.");
  saveLibraryProject(store, project, now, undefined, saved === null ? {} : { expectedBytes: saved });
  return project;
}
