import { describe, expect, it } from "vitest";
import { createMath3DProject, createMixedWorkspaceDocument, serializeMath3DProject,
  updateMath3DProjectMetadata } from "@math3d/core";
import { ensureNumberTheoryProject } from "./numberTheoryProject";
import { PROJECT_LIBRARY_KEY, PROJECT_STORAGE_KEY, parseProjectLibrary, projectPayloadKey,
  saveLibraryProject } from "./projectLibrary";

const storage = () => {
  const values = new Map<string, string>();
  return { values, getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); } };
};

describe("default Number Theory project", () => {
  it("creates a durable project on first entry and reuses it without duplicate saves", () => {
    const store = storage();
    const project = ensureNumberTheoryProject(store, 100);
    expect(project.metadata.title).toBe("Number Theory");
    expect(project.workspace.entries).toEqual([]);
    expect(store.getItem(projectPayloadKey(project.identity.id))).toBe(serializeMath3DProject(project));
    const before = [...store.values];
    expect(ensureNumberTheoryProject(store, 200)).toEqual(project);
    expect([...store.values]).toEqual(before);
    expect(parseProjectLibrary(store.getItem(PROJECT_LIBRARY_KEY)).entries).toHaveLength(1);
  });

  it("uses an existing active project without changing it", () => {
    const store = storage();
    const workspace = createMixedWorkspaceDocument({ entries: [], activeDocumentIds: [], results: [],
      artifacts: [], relations: [], committedSelection: null, constructions: [] });
    const active = createMath3DProject(workspace, { stableKey: "user-study", title: "My study" });
    saveLibraryProject(store, active, 100);
    const before = [...store.values];
    expect(ensureNumberTheoryProject(store, 200)).toEqual(active);
    expect([...store.values]).toEqual(before);
  });

  it("resumes the saved default with its existing revision and metadata", () => {
    const store = storage();
    const initial = ensureNumberTheoryProject(store, 100);
    const edited = updateMath3DProjectMetadata(initial, { title: "Arithmetic experiments", description: "Keep me" });
    saveLibraryProject(store, edited, 200);
    store.removeItem(PROJECT_STORAGE_KEY);
    expect(ensureNumberTheoryProject(store, 300)).toEqual(edited);
    expect(parseProjectLibrary(store.getItem(PROJECT_LIBRARY_KEY)).entries).toHaveLength(1);
  });

  it("keeps corrupt active data and rolls back an unsuccessful initial save", () => {
    const store = storage();
    store.setItem(PROJECT_STORAGE_KEY, "{corrupt");
    expect(() => ensureNumberTheoryProject(store, 100)).toThrow();
    expect([...store.values]).toEqual([[PROJECT_STORAGE_KEY, "{corrupt"]]);
    const full = storage();
    const failing = { ...full, setItem(key: string, value: string) {
      if (key === PROJECT_LIBRARY_KEY) throw new Error("Storage full");
      full.setItem(key, value);
    } };
    expect(() => ensureNumberTheoryProject(failing, 100)).toThrow("Storage full");
    expect(full.values.size).toBe(0);
  });
});
