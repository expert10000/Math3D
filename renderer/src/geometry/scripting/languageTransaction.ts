import type {ControlEdit} from "../../kernel/parameterTools";
import { LanguageError, structuralHash, type GeometryIntent } from "@math3d/core";
import type { GeometryObject } from "../proceduralObjects";
import type { SceneOperationSource } from "../../scene/sceneOperations";
import type { SceneScriptCommand } from "./sceneScriptTypes";
import type { SceneOwner } from "./languageScene";

export type CommandOrigin =
  | "migration"
  | "typed"
  | "inspector"
  | "notebook"
  | "cli"
  | "reopen"
  | "scene-script"
  | "geometry";
export type SceneState = { objects: GeometryObject[]; selectedObjectId: string | null };
export type CommandTransaction = {
  control?: ControlEdit;
  recording?: { source: string; commands: SceneScriptCommand[] };
  operation: SceneOperationSource;
  before: SceneState;
  after: SceneState;
  beforeHash: string;
  afterHash: string;
  mutationHash: string;
  origin: CommandOrigin;
  ids: string[];
  diff: string[];
};

export const sceneHash = (state: SceneState) =>
  structuralHash({
    objects: JSON.parse(JSON.stringify(state.objects)),
    selectedObjectId: state.selectedObjectId,
  });

export function transaction(
  before: SceneState,
  after: SceneState,
  effects: readonly GeometryIntent[],
  origin: CommandOrigin,
  recording?: CommandTransaction["recording"],
): CommandTransaction {
  const left = new Map(before.objects.map((o) => [o.id, o]));
  const right = new Map(after.objects.map((o) => [o.id, o]));
  const ids: string[] = [],
    diff: string[] = [];
  for (const id of new Set([...left.keys(), ...right.keys()])) {
    const old = left.get(id),
      next = right.get(id);
    if (JSON.stringify(old) === JSON.stringify(next)) continue;
    ids.push(id);
    if (!old || !next) {
      diff.push(id + " · " + (next ? "add " + next.type : "remove"));
      continue;
    }
    const fields = (o: GeometryObject): Record<string, unknown> => ({
      ...o.params,
      ...o.material,
      visible: o.visible,
    });
    const a = fields(old),
      b = fields(next);
    for (const key of Object.keys(b))
      if (a[key] !== b[key]) diff.push(id + " · " + key + " " + a[key] + " → " + b[key]);
  }
  if (before.selectedObjectId !== after.selectedObjectId)
    diff.push(
      "Selection · " + (before.selectedObjectId ?? "none") + " → " + (after.selectedObjectId ?? "none"),
    );
  const beforeHash = sceneHash(before),
    afterHash = sceneHash(after);
  const mutationHash = structuralHash(
    effects.length ? effects.map(({ span, ...intent }) => intent) : (recording?.commands ?? []),
  );
  const first = ids[0] ?? after.selectedObjectId ?? "scene";
  const operation: SceneOperationSource = {
    id: "program:" + crypto.randomUUID(),
    at: Date.now(),
    objectId: "geometry:" + first,
    objectLabel: ids.join(", ") || first,
    componentLabel: null,
    action:
      origin === "reopen"
        ? "Open command project"
        : origin === "scene-script"
          ? "Apply Scene Script"
          : origin === "geometry"
            ? "Edit Geometry"
            : "Apply command program",
    parameters: diff.join(" · ") || "No net change",
    sourceRepresentation:
      origin === "scene-script"
        ? "Scene Script"
        : origin === "geometry"
          ? "Geometry inspector"
          : "Math3D Language",
    outputRepresentation: "Procedural Geometry",
    revisionBefore: null,
    revisionAfter: null,
    beforeAvailable: true,
    afterAvailable: true,
  };
  const snapshot = (s: SceneState) =>
    structuredClone({ objects: s.objects, selectedObjectId: s.selectedObjectId });
  return {
    recording: recording && structuredClone(recording),
    operation,
    before: snapshot(before),
    after: snapshot(after),
    beforeHash,
    afterHash,
    mutationHash,
    origin,
    ids,
    diff,
  };
}

// Refuse to overwrite intervening changes, including changes to an object's lock.
// Current selection can move freely between edits. Undo restores the recorded selection.
export function restoreTransaction(
  owner: Omit<SceneOwner, "apply">,
  entry: CommandTransaction,
  side: "before" | "after",
) {
  const expected = side === "before" ? entry.after : entry.before;
  const actual = sceneHash({ objects: owner.objects, selectedObjectId: expected.selectedObjectId });
  if (
    actual !== (side === "before" ? entry.afterHash : entry.beforeHash) ||
    (owner.dependencies ?? []).some(
      (d) => entry.ids.includes(d.objectId) && !entry[side].objects.some((o) => o.id === d.objectId),
    ) ||
    entry.ids.some((id) => owner.locked.has(id) || owner.datasets.some((o) => o.id === id))
  )
    throw new LanguageError("LANG008", "Scene or object locks changed. Restore the newer edit first.", {
      start: 0,
      end: 0,
      line: 1,
      column: 1,
    });
  return structuredClone(entry[side]);
}
