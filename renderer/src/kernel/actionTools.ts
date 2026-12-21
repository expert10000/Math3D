import { validSceneId } from "@math3d/core";
import { renderRecordedCommand } from "../geometry/scripting/constructionReplay";
import { executeSceneCommands } from "../geometry/scripting/sceneScriptExecutor";
import { parseSceneScript } from "../geometry/scripting/sceneScriptParser";
import { serializeSceneToScript } from "../geometry/scripting/sceneScriptSerializer";
import {
  transaction,
  type CommandTransaction,
  type SceneState,
} from "../geometry/scripting/languageTransaction";
import type { SceneScriptCommand } from "../geometry/scripting/sceneScriptTypes";
import type { GeometryObject } from "../geometry/proceduralObjects";
import type { SceneOwner } from "../geometry/scripting/languageScene";
import { guardBindings, type PanelTool } from "./parameterTools";

export type SemanticAction = {
  id: string;
  origin: string;
  objectId: string;
  action: "add" | "set" | "select" | "measure" | "unsupported";
  source: string;
};
export type ActionTool = {
  version: 1;
  kind: "actions";
  workspace: "geometry";
  title: string;
  id: string;
  pinned: boolean;
  actions: SemanticAction[];
};
export function unsupported(source: string): SemanticAction {
  return { id: crypto.randomUUID(), origin: "geometry", action: "unsupported", objectId: "", source };
}
export function fromEdit(entry: CommandTransaction): SemanticAction[] {
  if (!entry.recording?.commands.length) return [unsupported(entry.operation.action)];
  return entry.recording.commands.map((command, i) => {
    if (
      (command.kind === "add" || command.kind === "set" || command.kind === "select") &&
      command.id &&
      validSceneId(command.id)
    ) {
      try {
        return {
          id: entry.operation.id + "/" + i,
          origin: entry.origin,
          objectId: command.id,
          action: command.kind,
          source: renderRecordedCommand(command),
        };
      } catch {
        /*Report the unsupported command below.*/
      }
    }
    return unsupported(command.kind);
  });
}
export function fromObject(obj: GeometryObject): SemanticAction {
  try {
    const source = serializeSceneToScript([obj], { includeHeader: false }).split("\n")[1];
    if (source && validSceneId(obj.id))
      return { id: crypto.randomUUID(), origin: "geometry", objectId: obj.id, action: "add", source };
  } catch {
    /* Unsupported construction */
  }
  return unsupported("Create " + obj.type);
}
export function capture(action: "select" | "measure", objectId: string): SemanticAction {
  return {
    id: crypto.randomUUID(),
    origin: "geometry",
    objectId,
    action,
    source: action === "select" ? "select " + objectId : "# measure effective width " + objectId,
  };
}
export function actionSource(actions: SemanticAction[]) {
  return actions.map((a, i) => ({
    line: i + 1,
    source: a.source,
    actionId: a.id,
    objectId: a.objectId,
    origin: a.origin,
  }));
}
export function resolveAction(a: SemanticAction, line: number): SceneScriptCommand | undefined {
  if (a.action === "unsupported") throw Error("Unsupported action · " + a.source);
  if (
    !a.id ||
    typeof a.id !== "string" ||
    typeof a.origin !== "string" ||
    typeof a.objectId !== "string" ||
    !validSceneId(a.objectId) ||
    typeof a.source !== "string" ||
    a.source.length > 4096 ||
    /[\r\n]/.test(a.source)
  )
    throw Error("Invalid recorded action");
  if (a.action === "measure") {
    if (a.source !== "# measure effective width " + a.objectId) throw Error("Invalid measurement");
    return;
  }
  const { commands, diagnostics } = parseSceneScript(a.source);
  const c = commands[0];
  if (
    commands.length !== 1 ||
    diagnostics.length ||
    !(c.kind === "select" || c.kind === "set" || c.kind === "add") ||
    a.action !== c.kind ||
    a.objectId !== c.id
  )
    throw Error("Action ID or object does not match line " + line);
  return { ...c, line };
}
export function previewActions(
  actions: SemanticAction[],
  owner: Omit<SceneOwner, "apply">,
  tools: PanelTool[],
) {
  if (!actions.length || actions.length > 64 || new Set(actions.map((a) => a.id)).size !== actions.length)
    throw Error("Record 1–64 unique actions.");
  let state: SceneState = { objects: owner.objects, selectedObjectId: owner.selectedObjectId };
  const commands: SceneScriptCommand[] = [],
    readings: string[] = [];
  for (const [i, a] of actions.entries()) {
    const command = resolveAction(a, i + 1);
    if (!command) {
      const box = state.objects.find((o) => o.id === a.objectId);
      if (box?.type !== "box") throw Error("Measure requires an existing box · " + a.objectId);
      readings.push(box.id + " · effective width " + Number(box.params.width) * box.transform.scale.x);
      continue;
    }
    if (owner.locked.has(a.objectId) && command.kind !== "select") throw Error("Locked object " + a.objectId);
    const r = executeSceneCommands(
      { commands: [command], diagnostics: [] },
      { ...state, datasetObjectIds: owner.datasets.map((d) => d.id) },
    );
    if (!r.ok) throw Error(r.error.message);
    guardBindings(tools, state.objects, r.objects);
    commands.push(command);
    state = { objects: r.objects, selectedObjectId: r.selectedObjectId };
  }
  const entry = transaction(owner, state, [], "geometry", {
    commands,
    source: actions.map((a) => a.source).join("\n"),
  });
  entry.operation = { ...entry.operation, action: "Replay recorded tool" };
  return { entry, state, readings };
}
