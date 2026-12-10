export type MeshBooleanSceneObject = { readonly id: string };
export type MeshBooleanSceneSnapshot = {
  readonly objects: readonly MeshBooleanSceneObject[];
  readonly datasets: readonly MeshBooleanSceneObject[];
  readonly selectedId: string | null;
  readonly generation: number;
};

const find = (scene: MeshBooleanSceneSnapshot, id: string) =>
  scene.objects.find(object => object.id === id) ?? scene.datasets.find(object => object.id === id) ?? null;

/** Geometry state objects are immutable; unrelated scene edits retain their references. */
export function captureMeshBooleanOperandGuard(
  readScene: () => MeshBooleanSceneSnapshot,
  id: string,
  readRevision: (id: string) => number,
  pendingObject?: MeshBooleanSceneObject,
): () => boolean {
  const initial = readScene();
  const generation = initial.generation;
  const selectedId = initial.selectedId;
  const object = pendingObject ?? find(initial, id);
  let revision: number | null = pendingObject ? null : readRevision(id);
  return () => {
    const current = readScene();
    const active = find(current, id);
    // Auto Union creates its copy in the same React update as starting work.
    // Permit that pending publication only while the scene has not advanced.
    if (pendingObject && !active && current.generation === generation) {
      return current.selectedId === selectedId || current.selectedId === id;
    }
    if (!object || active !== object || current.selectedId !== id) return false;
    if (revision === null) revision = readRevision(id);
    return readRevision(id) === revision;
  };
}
