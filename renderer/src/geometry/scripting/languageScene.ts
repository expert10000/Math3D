import type {ToolAccess} from "../../kernel/projectTools";
import {guardBindings} from "../../kernel/parameterTools";
import { removalImpact, removedBy, type Dependency } from "./removalImpact";
import { transaction, type CommandOrigin, type CommandTransaction } from "./languageTransaction";
import { structuralHash, LanguageError, type GeometryIntent } from "@math3d/core";
import { executeSceneCommands } from "./sceneScriptExecutor";
import { serializeSceneToScript } from "./sceneScriptSerializer";
import type { SceneScriptCommand, SceneScriptExecutionSuccess } from "./sceneScriptTypes";
import type { GeometryObject } from "../proceduralObjects";

export type SceneOwner = {
  tools?: ToolAccess;
  scriptDraft?: string;
  rememberProgram?: (source: string) => void;
  restoreDrafts?: (script: string, program: string) => void;
  dependencies?: readonly Dependency[];
  objects: GeometryObject[];
  datasets: readonly { id: string }[];
  selectedObjectId: string | null;
  locked: ReadonlySet<string>;
  apply: (scene: SceneScriptExecutionSuccess & { transaction: CommandTransaction }) => boolean | void;
  undo?: () => void;
  redo?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
};

function assignments(fields: Record<string, string | number>) {
  return Object.entries(fields).map(([key, value]) => ({ key, value: String(value) }));
}

export function previewLanguageScene(
  source: string,
  effects: readonly GeometryIntent[],
  owner: SceneOwner,
  origin: CommandOrigin = "typed",
  signal?: AbortSignal,
) {
  const revision = sceneRevision(owner);
  if (!effects.length) throw Error("Expected a Geometry operation.");
  signal?.throwIfAborted();
  const ids = new Map(owner.objects.map((obj) => [obj.id, obj.type]));
  const commands = effects.map((effect, index): SceneScriptCommand => {
    const { span, kind } = effect;
    if (effect.kind === "clear") {
      ids.clear();
      return { kind: "clear", line: index + 1, raw: source.slice(span.start, span.end) };
    }
    const { id } = effect;
    if (kind === "delete") ids.delete(id);
    const base = { id, line: index + 1, raw: source.slice(span.start, span.end) };
    if (owner.locked.has(id) && kind !== "select" && kind !== "delete")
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
  return stageScene(result, owner, origin, effects, revision, signal, source);
}

export function stageScene(
  result: SceneScriptExecutionSuccess,
  owner: SceneOwner,
  origin: CommandOrigin,
  effects: readonly GeometryIntent[],
  revision = sceneRevision(owner),
  signal?: AbortSignal,
  source?: string,
) {
  if(owner.tools && origin!=="reopen")guardBindings(owner.tools.shelf.panels,owner.objects,result.objects);
  const entry = transaction(
    owner,
    result,
    effects,
    origin,
    source === undefined ? undefined : { source, commands: result.commands },
  );
  const removedIds = removedBy(result.commands, owner.objects);
  const { blockers } = removalImpact(removedIds, owner);
  if (entry.ids.some((id) => owner.locked.has(id) && !removedIds.includes(id)))
    throw Error("An affected object is locked.");
  const snapshot = serializeSceneToScript(result.objects, { selectedObjectId: result.selectedObjectId });
  let applied = false;
  return {
    removedIds,
    blockers,
    commands: result.commands,
    snapshot,
    selectedObjectId: result.selectedObjectId,
    diff: entry.diff,
    beforeHash: entry.beforeHash,
    afterHash: entry.afterHash,
    mutationHash: entry.mutationHash,
    apply(current: SceneOwner) {
      signal?.throwIfAborted();
      if (
        applied ||
        current.objects !== owner.objects ||
        current.datasets !== owner.datasets ||
        current.selectedObjectId !== owner.selectedObjectId ||
        current.locked !== owner.locked ||
        sceneRevision(current) !== revision
      )
        throw new LanguageError(
          "LANG008",
          "Geometry changed. Run the program again.",
          effects[0]?.span ?? { start: 0, end: 0, line: 1, column: 1 },
        );
      if (blockers.length)
        throw new LanguageError("LANG009", "Removal blocked · " + blockers.join(", "), effects[0].span);
      applied = true;
      if (current.apply({ ...result, transaction: entry }) === false)
        throw Error("Geometry rejected the command program.");
      return {
        origin,
        removedIds,
        mutationHash: entry.mutationHash,
        beforeHash: entry.beforeHash,
        afterHash: entry.afterHash,
      };
    },
  };
}

export function sceneRevision(owner: Omit<SceneOwner, "apply">) {
  return structuralHash({
    objects: JSON.parse(JSON.stringify(owner.objects)),
    selectedObjectId: owner.selectedObjectId,
    datasets: owner.datasets.map((d) => d.id),
    locks: [...owner.locked].sort(),
    tools: owner.tools?.shelf.panels.map(t=>[t.id,t.values,t.binding??null])??[],
    dependencies: owner.dependencies ?? [],
  });
}
