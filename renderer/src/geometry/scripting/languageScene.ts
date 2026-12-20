import { structuralHash, LanguageError, type GeometryIntent } from "@math3d/core";
import { executeSceneCommands } from "./sceneScriptExecutor";
import { serializeSceneToScript } from "./sceneScriptSerializer";
import type { SceneScriptCommand, SceneScriptExecutionSuccess } from "./sceneScriptTypes";
import type { GeometryObject } from "../proceduralObjects";

export type SceneOwner = {
  objects: GeometryObject[];
  datasets: readonly { id: string }[];
  selectedObjectId: string | null;
  locked: ReadonlySet<string>;
  apply: (scene: SceneScriptExecutionSuccess) => void;
};

function assignments(fields: Record<string, string | number>) {
  return Object.entries(fields).map(([key, value]) => ({ key, value: String(value) }));
}

export function previewLanguageScene(source: string, effects: readonly GeometryIntent[], owner: SceneOwner) {
  const ids = new Map(owner.objects.map((obj) => [obj.id, obj.type]));
  const commands = effects.map((effect, index): SceneScriptCommand => {
    const { id, span, kind } = effect;
    const base = { id, line: index + 1, raw: source.slice(span.start, span.end) };
    if (owner.locked.has(id) && kind !== "select")
      throw new LanguageError("LANG009", "Locked object " + id, span);
    if (kind === "add") {
      const [x, y, z] = effect.box.position;
      ids.set(id, "box");
      return {
        ...base,
        kind,
        objectType: "box",
        assignments: assignments({ x, y, z, ...effect.box.properties }),
      };
    }
    if (kind === "set") {
      if (ids.get(id) !== "box") throw new LanguageError("LANG005", "Expected an existing box " + id, span);
      return { ...base, kind, assignments: assignments(effect.properties) };
    }
    if (kind === "setVisibility") return { ...base, kind, visible: effect.visible };
    return { ...base, kind };
  });
  const result = executeSceneCommands(
    { commands, diagnostics: [] },
    {
      objects: owner.objects,
      datasetObjectIds: owner.datasets.map((d) => d.id),
      selectedObjectId: owner.selectedObjectId,
    },
  );
  if (!result.ok)
    throw new LanguageError("LANG005", result.error.message, effects[result.error.line - 1].span);
  const snapshot = serializeSceneToScript(result.objects, { selectedObjectId: result.selectedObjectId });
  let applied = false;
  return {
    commands,
    snapshot,
    selectedObjectId: result.selectedObjectId,
    apply(current: SceneOwner) {
      if (
        applied ||
        current.objects !== owner.objects ||
        current.datasets !== owner.datasets ||
        current.selectedObjectId !== owner.selectedObjectId ||
        current.locked !== owner.locked
      )
        throw Error("Geometry changed. Run the program again.");
      current.apply(result);
      applied = true;
    },
  };
}

export function sceneRevision(owner: SceneOwner) {
  return structuralHash({
    script: serializeSceneToScript(owner.objects, { selectedObjectId: owner.selectedObjectId }),
    datasets: owner.datasets.map((d) => d.id),
    locks: [...owner.locked].sort(),
  });
}
