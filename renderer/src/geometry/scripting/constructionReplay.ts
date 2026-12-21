import { structuralHash } from "@math3d/core";
import { executeSceneScript } from "./sceneScriptExecutor";
import { serializeSceneToScript } from "./sceneScriptSerializer";
import { sceneHash, type SceneState, type CommandTransaction } from "./languageTransaction";
import type { SceneScriptCommand } from "./sceneScriptTypes";
import type { SceneOwner } from "./languageScene";

type State = SceneState & Partial<Pick<SceneOwner, "datasets" | "dependencies" | "locked">>;
type Frame = {
  source: string;
  origin: string;
  script: string;
  selection: string | null;
  before: string;
  after: string;
};
export const constructionByteLimit = 2_000_000;
const format = "math3d.construction.v1";
function select(scene: SceneState, id: string | null): SceneState {
  if (id !== null && !scene.objects.some((o) => o.id === id)) throw Error("Unknown selection " + id);
  return { objects: scene.objects, selectedObjectId: id };
}

function run(script: string, state: SceneState) {
  if (typeof script !== "string" || script.length > 200000 || script.split("\n").length > 1024)
    throw Error("Invalid or oversized Scene Script");
  const result = executeSceneScript({ script, ...state });
  if (!result.ok) throw Error("Line " + result.error.line + " · " + result.error.message);
  if (result.objects.length > 512) throw Error("Too many objects for replay");
  return { objects: result.objects, selectedObjectId: result.selectedObjectId };
}

// Frozen values are already resolved by the original evaluator. Native source
// stays inert, including definitions and variables from earlier sessions.
export function renderRecordedCommand(command: SceneScriptCommand) {
  if (command.kind === "clear") return "clear";
  const { id } = command;
  if (!id || /[\s"'\\]/.test(id)) throw Error("Unsupported replay ID " + id);
  if (command.kind === "setVisibility") return (command.visible ? "show " : "hide ") + id;
  if (command.kind === "select" || command.kind === "delete") return command.kind + " " + id;
  const prefix = command.kind === "add" ? "add " + command.objectType + " as " : "set ";
  return [
    prefix + id,
    ...command.assignments.map(({ key, value }) => JSON.stringify(key + "=" + value)),
  ].join(" ");
}

function freezeScene(scene: SceneState) {
  const script = serializeSceneToScript(scene.objects, { selectedObjectId: scene.selectedObjectId });
  const restored = select(run(script, { objects: [], selectedObjectId: null }), scene.selectedObjectId);
  if (sceneHash(restored) !== sceneHash(scene))
    throw Error("The snapshot cannot represent all object properties or IDs.");
  return script;
}

// Snapshots and histories are different file types. A history starts from a
// declared baseline and includes only operations actually retained by the editor.
function encode(state: State, base: SceneState, frames: Frame[]) {
  const losses = [
    ...(state.datasets ?? []).map((d) => "Imported dataset omitted · " + d.id),
    ...(state.dependencies ?? []).map((d) => "Live dependency omitted · " + d.objectId + " → " + d.target),
    ...[...(state.locked ?? [])].map((id) => "Lock omitted · " + id),
    ...state.objects.filter((o) => o.type === "constructed").map((o) => "Frozen construction · " + o.id),
  ];
  const payload = {
    format,
    kind: frames.length ? "history" : "snapshot",
    grammar: "scene-script/v1",
    baseline: freezeScene(base),
    initialSelection: base.selectedObjectId,
    frames,
    selection: state.selectedObjectId,
    sceneHash: sceneHash(state),
    losses,
  };
  const raw = JSON.stringify({ ...payload, hash: structuralHash(payload) }, null, 2);
  const result = replayConstruction(raw);
  return { raw, ...result };
}
export function exportSnapshot(scene: State) {
  return encode(scene, scene, []);
}
export function exportHistory(scene: State, chronological: readonly CommandTransaction[]) {
  if (!chronological.length || chronological.length > 32) throw Error("Choose 1–32 recorded edits");
  const frames = chronological.map((entry) => {
    if (!entry.recording) throw Error("Unrecorded operation · " + entry.operation.action);
    return {
      origin: entry.origin,
      source: entry.recording.source,
      script: entry.recording.commands.map(renderRecordedCommand).join("\n"),
      selection: entry.before.selectedObjectId,
      before: entry.beforeHash,
      after: entry.afterHash,
    };
  });
  return encode(scene, chronological[0].before, frames);
}

export function replayConstruction(raw: string) {
  if (raw.length > constructionByteLimit || new TextEncoder().encode(raw).byteLength > constructionByteLimit)
    throw Error("Construction exceeds 2 MB");
  const { hash, ...data } = JSON.parse(raw);
  if (
    data.format !== format ||
    data.grammar !== "scene-script/v1" ||
    !["history", "snapshot"].includes(data.kind) ||
    !Array.isArray(data.frames) ||
    data.frames.length > 32 ||
    (data.kind === "snapshot") !== (data.frames.length === 0) ||
    !Array.isArray(data.losses) ||
    !data.losses.every((l: unknown) => typeof l === "string") ||
    structuralHash(data) !== hash
  )
    throw Error("Invalid construction format or digest");
  let state = select(run(data.baseline, { objects: [], selectedObjectId: null }), data.initialSelection);
  const frames: Frame[] = data.frames;
  for (const [i, frame] of frames.entries()) {
    if (typeof frame.source !== "string" || typeof frame.origin !== "string")
      throw Error("Invalid recording");
    state = select(state, frame.selection);
    if (sceneHash(state) !== frame.before) throw Error("Unrecorded change before step " + (i + 1));
    state = run(frame.script, state);
    if (sceneHash(state) !== frame.after) throw Error("Replay differs at step " + (i + 1));
  }
  state = select(state, data.selection);
  if (sceneHash(state) !== data.sceneHash)
    throw Error("Scene changed outside recorded history. Export a snapshot instead.");
  return {
    kind: data.kind as "snapshot" | "history",
    state,
    frames,
    hash: hash as string,
    losses: data.losses as string[],
    sceneHash: sceneHash(state),
  };
}
