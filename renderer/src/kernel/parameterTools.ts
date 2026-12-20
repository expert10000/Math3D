import {
  checkValues,
  describePanel,
  localValue,
  structuralHash,
  validSceneId,
  type PanelValues,
} from "@math3d/core";
import type { GeometryObject } from "../geometry/proceduralObjects";
import type { SceneState, CommandTransaction } from "../geometry/scripting/languageTransaction";
import { transaction } from "../geometry/scripting/languageTransaction";
import { executeSceneCommands } from "../geometry/scripting/sceneScriptExecutor";
import type { SceneOwner } from "../geometry/scripting/languageScene";

export const properties = ["effective width", "width", "height", "depth"] as const;
export type Property = (typeof properties)[number];
export type Binding = {
  version: 1;
  id: string;
  objectId: string;
  property: Property;
  unit: "scene";
  sourceId: string;
};
export type PanelTool = {
  version: 1;
  kind: "panel";
  id: string;
  title: string;
  workspace: "geometry";
  pinned: boolean;
  source: string;
  sourceId: string;
  values: PanelValues;
  binding?: Binding;
};
export type ControlEdit = {
  id: string;
  before: PanelValues;
  after: PanelValues;
  bindingId: string;
  beforeBinding?: Binding;
  afterBinding: Binding;
};
export function makePanel(source: string, values: PanelValues, title = "Local panel"): PanelTool {
  const panel = describePanel(source);
  checkValues(panel, values);
  return {
    version: 1,
    kind: "panel",
    id: crypto.randomUUID(),
    title,
    workspace: "geometry",
    pinned: false,
    source,
    sourceId: structuralHash({ source }),
    values: { ...values },
  };
}
export function attach(tool: PanelTool, objectId: string, property: Property): PanelTool {
  return {
    ...tool,
    binding: {
      version: 1,
      id: crypto.randomUUID(),
      sourceId: tool.sourceId,
      objectId,
      property,
      unit: "scene",
    },
  };
}
export function detach(tool: PanelTool): PanelTool {
  const { binding, ...rest } = tool;
  return rest;
}
type Edge = { from: string; to: string };
export function checkWriters(edges: Edge[]) {
  const writers = new Map<string, string>();
  for (const { from, to } of edges) {
    if (writers.has(to)) throw Error("Competing writers for " + to);
    writers.set(to, from);
  }
  for (const key of writers.keys()) {
    const seen = new Set<string>();
    let id: string | undefined = key;
    while (id !== undefined) {
      if (seen.has(id)) throw Error("Binding cycle at " + id);
      seen.add(id);
      id = writers.get(id);
    }
  }
  return edges;
}
export function bindingGraph(tools: PanelTool[]) {
  const edges: Edge[] = [];
  for (const tool of tools) {
    const b = tool.binding;
    if (!b) continue;
    const panel = describePanel(tool.source);
    if (
      !panel.output ||
      b.version !== 1 ||
      b.unit !== "scene" ||
      b.sourceId !== tool.sourceId ||
      !validSceneId(b.objectId) ||
      !properties.includes(b.property) ||
      typeof b.id !== "string" ||
      !b.id
    )
      throw Error("Invalid source, unit or property for binding.");
    const formula = "formula/" + tool.id + "/" + b.sourceId;
    edges.push(
      { from: "local/" + tool.id + "/" + panel.sliders[0].variable, to: formula },
      { from: formula, to: "binding/" + b.id },
    );
    // Effective width owns both inputs. A raw width writer could otherwise change the result.
    for (const field of b.property === "effective width" ? ["width", "sx"] : [b.property]) {
      edges.push({ from: "binding/" + b.id, to: "box/" + b.objectId + "/" + field });
    }
  }
  return checkWriters(edges);
}
export function boundValue(tool: PanelTool, objects: GeometryObject[]) {
  const b = tool.binding!;
  const box = objects.find((o) => o.id === b.objectId);
  if (!box || box.type !== "box") throw Error("Missing box " + b.objectId);
  const panel = describePanel(tool.source);
  checkValues(panel, tool.values);
  if (!panel.output) throw Error("A scalar Manipulate is required.");
  const value = localValue(panel.output, tool.values);
  const effective = b.property === "effective width";
  const width = Number(box.params.width);
  const axis = effective ? "sx" : b.property;
  if (typeof value !== "number" || value < 0.1 || value > (effective ? 10000 : 10))
    throw Error("Expected " + b.property + " in 0.1 … " + (effective ? 10000 : 10) + " scene units.");
  const raw = effective ? value / width : value;
  if (!Number.isFinite(raw) || raw < 0.001) throw Error("Invalid scale");
  const previous = effective ? width * box.transform.scale.x : Number(box.params[b.property]);
  return { axis, raw, previous, value, width };
}
export function guardBindings(
  tools: readonly PanelTool[],
  before: GeometryObject[],
  after: GeometryObject[],
) {
  for (const t of tools) {
    const b = t.binding;
    if (!b) continue;
    const a = before.find((o) => o.id === b.objectId),
      z = after.find((o) => o.id === b.objectId);
    const changed =
      b.property === "effective width"
        ? a?.params.width !== z?.params.width || a?.transform.scale.x !== z?.transform.scale.x
        : a?.params[b.property] !== z?.params[b.property];
    if (!z || a?.type !== z.type || changed)
      throw Error("Bound " + b.objectId + " · " + b.property + ". Edit or detach in Project tools.");
  }
}
export function moveControl(
  tool: PanelTool,
  next: PanelTool,
  others: PanelTool[],
  owner: Omit<SceneOwner, "apply">,
  snapshot = false,
) {
  const b = next.binding!;
  if (owner.locked.has(b.objectId) || owner.datasets.some((d) => d.id === b.objectId))
    throw Error("Locked or ambiguous target " + b.objectId);
  if (next.id !== tool.id || next.sourceId !== tool.sourceId) throw Error("Stale control");
  bindingGraph([...others, next]);
  const { axis, raw } = boundValue(next, owner.objects);
  const source = "set " + b.objectId + " " + axis + "=" + raw;
  const result = executeSceneCommands(
    {
      diagnostics: [],
      commands: [
        {
          kind: "set",
          line: 1,
          raw: source,
          id: b.objectId,
          assignments: [{ key: axis, value: String(raw) }],
        },
      ],
    },
    owner,
  );
  if (!result.ok) throw Error(result.error.message);
  guardBindings(others, owner.objects, result.objects);
  const edit = transaction(owner, result, [], "geometry", { source, commands: result.commands });
  edit.operation = {
    ...edit.operation,
    action: snapshot ? "Apply parameter snapshot" : "Adjust " + b.property,
    parameters: tool.source + " · " + b.id + " · " + source,
  };
  if (!snapshot)
    edit.control = {
      id: tool.id,
      before: tool.values,
      after: next.values,
      bindingId: b.id,
      beforeBinding: tool.binding,
      afterBinding: b,
    };
  return {
    state: { objects: result.objects, selectedObjectId: result.selectedObjectId } satisfies SceneState,
    edit,
  };
}
export function restoredTools(
  panels: PanelTool[],
  entry: CommandTransaction,
  side: "before" | "after",
  objects: GeometryObject[],
  target: GeometryObject[],
) {
  const step = entry.control;
  if (!step) {
    guardBindings(panels, objects, target);
    return panels;
  }
  const current = panels.find((t) => t.id === step.id);
  const expected = side === "before" ? "after" : "before";
  if (
    !current ||
    current.binding?.id !== (side === "before" ? step.afterBinding : step.beforeBinding)?.id ||
    structuralHash(current.values) !== structuralHash(step[expected])
  )
    throw Error("Control changed. Restore the matching tool first.");
  const changed = {
    ...current,
    values: step[side],
    binding: side === "before" ? step.beforeBinding : step.afterBinding,
  };
  const result = panels.map((t) => (t === current ? changed : t));
  bindingGraph(result);
  guardBindings(
    panels.filter((t) => t !== current),
    objects,
    target,
  );
  return result;
}
