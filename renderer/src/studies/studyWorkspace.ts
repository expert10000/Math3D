import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { meshFingerprint, type Handoff } from "./meshHandoff";
import type { RefinedMesh } from "./flowAnalysis";

export type ViewerMode = "guided" | "full";

// The preview, not the current workspace selection, determines the study input.
export function studyInput(source: Handoff, output: RefinedMesh | undefined) {
  const mesh = output?.mesh ?? source.mesh;
  const fingerprint = output ? meshFingerprint(mesh) : source.fingerprint;
  return {
    mesh,
    fingerprint,
    body: source.id,
    revision: source.revision,
    name: source.name + (output ? " · refined" : ""),
    count: output?.metrics.faces ?? source.metrics.faces,
  };
}
export function studySelection(face: number, probe: number | null, output?: RefinedMesh) {
  if (!output) return face;
  if (probe !== null && output.parents[probe] !== undefined) return probe;
  return output.parents.indexOf(face);
}
export function workspaceMatches(input: ReturnType<typeof studyInput>, mesh: SurfaceMeshData | null) {
  return !!mesh && input.fingerprint === meshFingerprint(mesh);
}

// Restore the exact previous objects, including document adapters and undo
// histories. Never serialize or reconstruct the user's open document on exit.
export function workspaceScope() {
  const undo: (() => void)[] = [];
  let closed = false;
  let scene: object | undefined;
  return {
    swap<T>(previous: T, write: (value: T) => void, next: T) {
      if (closed) throw Error("Workspace already restored.");
      undo.push(() => write(previous));
      write(next);
    },
    install<T>(key: object, prepare: () => T, publish: (prepared: T) => void) {
      if (closed) throw Error("Workspace already restored.");
      if (scene === key) return false;
      publish(prepare());
      scene = key;
      return true;
    },
    restore() {
      if (closed) return;
      closed = true;
      const failures: unknown[] = [];
      for (const reset of undo.splice(0).reverse()) {
        try { reset(); } catch (error) { failures.push(error); }
      }
      if (failures.length) throw new AggregateError(failures, "Mesh workspace restoration incomplete.");
    },
  };
}
