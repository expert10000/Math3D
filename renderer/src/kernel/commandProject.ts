import { readTools } from "./projectTools";
import { structuralHash, validSceneId } from "@math3d/core";
import {
  createGeometryObject,
  GEOMETRY_OBJECT_REGISTRY,
  type GeometryObject,
} from "../geometry/proceduralObjects";
import { stageScene, type SceneOwner } from "../geometry/scripting/languageScene";
import { immutable, type CommandRecord } from "./commandProgram";
export const projectKey = "math3d.command-project.v1";
const fail = (): never => {
  throw Error("Invalid or unsupported command project.");
};
const bounded = (n: unknown, min: number, max: number) =>
  typeof n === "number" && Number.isFinite(n) && n >= min && n <= max;
function readBox(o: GeometryObject) {
  if (
    o.type !== "box" ||
    typeof o.id !== "string" ||
    !validSceneId(o.id) ||
    typeof o.name !== "string" ||
    typeof o.visible !== "boolean"
  )
    fail();
  const box = createGeometryObject("box", o.id);
  for (const p of GEOMETRY_OBJECT_REGISTRY.box.params) {
    const n = o.params[p.id];
    if (!bounded(n, p.min!, p.max!) || (p.id.endsWith("Segments") && !Number.isInteger(n))) fail();
    box.params[p.id] = n;
  }
  for (const field of ["position", "rotation", "scale"] as const)
    for (const axis of ["x", "y", "z"] as const) {
      const n = o.transform[field][axis];
      if (!bounded(n, -1e9, 1e9)) fail();
      box.transform[field][axis] = n;
    }
  for (const key of ["opacity", "color", "metalness", "roughness"] as const) {
    const n = o.material[key];
    if (n === undefined) delete box.material[key];
    else {
      if (!bounded(n, 0, key === "color" ? 0xffffff : 1) || (key === "color" && !Number.isInteger(n))) fail();
      box.material[key] = n;
    }
  }
  box.name = o.name;
  box.visible = o.visible;
  if (o.group === undefined) delete box.group;
  else if (typeof o.group === "string") box.group = o.group;
  else fail();
  if (typeof o.showLabel === "boolean") box.showLabel = o.showLabel;
  if (structuralHash(box) !== structuralHash(o)) fail();
  return box;
}
export function saveProject(source: string, records: readonly CommandRecord[], owner: SceneOwner) {
  // A command project owns referenced boxes only. Other workspaces remain independent.
  const ids = new Set(records.flatMap((r) => r.scene?.ids ?? []));
  if (owner.selectedObjectId) ids.add(owner.selectedObjectId);
  const shelf = owner.tools?.shelf;
  const tools = shelf ? [...shelf.panels, ...shelf.recordings] : undefined;
  for (const panel of shelf?.panels ?? []) if (panel.binding) ids.add(panel.binding.objectId);
  for (const record of shelf?.recordings ?? [])
    for (const action of record.actions)
      if (
        action.action !== "add" &&
        !record.actions.some((a) => a.action === "add" && a.objectId === action.objectId)
      )
        ids.add(action.objectId);
  const boxes = owner.objects.filter((o) => ids.has(o.id) && o.type === "box");
  const selectedObjectId = boxes.some((b) => b.id === owner.selectedObjectId) ? owner.selectedObjectId : null;
  const body = JSON.parse(
    JSON.stringify({
      version: 1,
      source,
      tools,
      scriptDraft: owner.scriptDraft,
      records,
      boxes,
      selectedObjectId,
    }),
  );
  const raw = JSON.stringify({ ...body, hash: structuralHash(body) });
  const { issues } = readProject(raw);
  if (issues.length) throw Error(issues.join(" "));
  return raw;
}
export function readProject(raw: string) {
  if (raw.length > 2000000) fail();
  const { hash, ...p } = JSON.parse(raw);
  if (
    p.version !== 1 ||
    (p.scriptDraft !== undefined && (typeof p.scriptDraft !== "string" || p.scriptDraft.length > 80000)) ||
    typeof p.source !== "string" ||
    p.source.length > 1024 ||
    !Array.isArray(p.boxes) ||
    p.boxes.length > 128 ||
    !Array.isArray(p.records) ||
    p.records.length > 24 ||
    structuralHash(p) !== hash
  )
    fail();
  const records: CommandRecord[] = p.records.map((r: CommandRecord) => {
    const { id, ...body } = r;
    if (
      typeof r.source !== "string" ||
      r.source.length > 1024 ||
      typeof r.origin !== "string" ||
      typeof r.resultHash !== "string" ||
      !r.result ||
      (r.scene &&
        (!Array.isArray(r.scene.ids) ||
          !r.scene.ids.every((id) => typeof id === "string" && validSceneId(id)))) ||
      structuralHash(body) !== id
    )
      fail();
    return immutable(r);
  });
  const boxes: GeometryObject[] = p.boxes.map(readBox);
  const ids = new Set(boxes.map((o) => o.id));
  if (ids.size !== boxes.length || (p.selectedObjectId !== null && !ids.has(p.selectedObjectId))) fail();
  return {
    ...readTools(p.tools, boxes),
    source: p.source as string,
    scriptDraft: p.scriptDraft as string | undefined,
    records,
    boxes,
    selectedObjectId: p.selectedObjectId as string | null,
  };
}
export function reopenProject(raw: string, owner: SceneOwner) {
  const project = readProject(raw);
  const byId = new Map(project.boxes.map((o) => [o.id, o]));
  const existing = new Map(owner.objects.map((o) => [o.id, o]));
  const createdObjectIds: string[] = [],
    updatedObjectIds: string[] = [];
  for (const id of byId.keys()) {
    if (
      owner.locked.has(id) ||
      owner.datasets.some((o) => o.id === id) ||
      (existing.has(id) && existing.get(id)?.type !== "box")
    )
      throw Error("Cannot restore box " + id);
    (existing.has(id) ? updatedObjectIds : createdObjectIds).push(id);
  }
  const objects = owner.objects
    .map((o) => byId.get(o.id) ?? o)
    .concat(createdObjectIds.map((id) => byId.get(id)!));
  const preview = stageScene(
    {
      ok: true,
      commands: [],
      diagnostics: [],
      objects,
      selectedObjectId: project.selectedObjectId,
      stats: { created: createdObjectIds.length, updated: updatedObjectIds.length, deleted: 0 },
      changes: { createdObjectIds, updatedObjectIds, deletedObjectIds: [] },
    },
    owner,
    "reopen",
    [],
  );
  return { project, preview };
}
