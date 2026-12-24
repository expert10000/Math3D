import {
  transaction,
  sceneHash,
  type SceneState,
  type CommandTransaction,
} from "./scripting/languageTransaction";
import type { Vec3 } from "./types";
type Camera = { position: Vec3; target: Vec3; up: Vec3 };
type Item = { id: string };
export type ViewerState<T extends Item> = SceneState & { datasets: T[]; camera: Camera | null };
export type ViewerEntry<T extends Item> = CommandTransaction & {
  viewer?: { before: T[]; after: T[]; camera: Camera | null; changed: string[] };
};
export function viewerEdit<T extends Item>(
  before: ViewerState<T>,
  after: SceneState & { datasets: T[] },
  action: string,
  parameters: string,
): ViewerEntry<T> {
  const step = transaction(before, after, [], "geometry");
  const left = new Map(before.datasets.map((o) => [o.id, o])),
    right = new Map(after.datasets.map((o) => [o.id, o]));
  const changed = [...new Set([...left.keys(), ...right.keys()])].filter(
    (id) => left.get(id) !== right.get(id),
  );
  return {
    ...step,
    operation: {
      ...step.operation,
      action,
      parameters,
      objectLabel: action,
      sourceRepresentation: "Geometry viewer",
      outputRepresentation: "Editable geometry",
    },
    viewer: {
      before: before.datasets.slice(),
      after: after.datasets.slice(),
      camera: before.camera,
      changed,
    },
  };
}
// Scene edits in the renderer replace dataset objects immutably. Keep those
// references so an intervening edit cannot silently be overwritten by Undo.
export function restoreViewer<T extends Item>(
  step: ViewerEntry<T>,
  side: "before" | "after",
  objects: SceneState["objects"],
  datasets: T[],
  locked: ReadonlySet<string>,
  deps: readonly { objectId: string; target?: string; relation?: string }[],
): ViewerState<T> {
  const other = side === "before" ? "after" : "before",
    meta = step.viewer!;
  const expected = meta[other],
    ids = [...meta.changed, ...step.ids];
  // A split and its mirror have provenance edges inside the same history entry.
  // They disappear together. A binding or a surviving consumer must still block removal.
  const remaining = new Set([...step[side].objects, ...meta[side]].map((o) => o.id));
  const removed = ids.filter((id) => !remaining.has(id));
  const internalTargets = new Set(removed.map((id) => "object:" + id));
  if (
    expected.length !== datasets.length ||
    expected.some((o, i) => o !== datasets[i]) ||
    sceneHash({ objects, selectedObjectId: step[other].selectedObjectId }) !==
      step[(other + "Hash") as "afterHash" | "beforeHash"] ||
    ids.some((id) => locked.has(id)) ||
    deps.some(
      (d) =>
        removed.includes(d.objectId) &&
        !(d.relation === "mesh-round-trip" && d.target && internalTargets.has(d.target)),
    )
  )
    throw Error("The scene, locks or dependencies changed. Restore the newer edit first.");
  return { ...structuredClone(step[side]), datasets: meta[side].slice(), camera: meta.camera };
}
