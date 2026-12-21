import { checkValues, describePanel, structuralHash, type PanelValues } from "@math3d/core";
import { boundValue, bindingGraph, type PanelTool } from "./parameterTools";
import { resolveAction, type ActionTool } from "./actionTools";
import type { GeometryObject } from "../geometry/proceduralObjects";

export type Shelf = { panels: PanelTool[]; recordings: ActionTool[] };
export const emptyShelf = (): Shelf => ({ panels: [], recordings: [] });
export type ToolAccess = {
  shelf: Shelf;
  save: (source: string, values: PanelValues) => void;
  restore: (shelf: Shelf, issues: string[]) => void;
};
export function readTools(input: unknown, objects: GeometryObject[]) {
  const shelf = emptyShelf(),
    issues: string[] = [];
  if (input === undefined) return { shelf, issues };
  if (!Array.isArray(input) || input.length > 24)
    return { shelf, issues: ["Project tools unavailable · invalid list or more than 24 tools."] };
  const ids = new Set<string>();
  for (const t of input) {
    try {
      if (
        !t ||
        t.version !== 1 ||
        t.workspace !== "geometry" ||
        typeof t.id !== "string" ||
        !t.id ||
        ids.has(t.id) ||
        typeof t.title !== "string" ||
        t.title.length > 80 ||
        typeof t.pinned !== "boolean"
      )
        throw Error("Unknown version, duplicate ID or missing Geometry workspace");
      if (t.kind === "panel") {
        const panel = describePanel(t.source);
        checkValues(panel, t.values);
        if (t.sourceId !== structuralHash({ source: t.source })) throw Error("Source changed.");
        if (t.binding) {
          bindingGraph([...shelf.panels, t]);
          const r = boundValue(t, objects);
          if (!Number.isFinite(r.previous) || Math.abs(r.previous - r.value) > 1e-8)
            throw Error("Saved property does not match control.");
        }
        shelf.panels.push(t);
      } else if (t.kind === "actions") {
        if (
          !Array.isArray(t.actions) ||
          t.actions.length > 64 ||
          !t.actions.length ||
          new Set(t.actions.map((a: { id: string }) => a.id)).size !== t.actions.length
        )
          throw Error("Invalid recording");
        t.actions.forEach((a: Parameters<typeof resolveAction>[0], i: number) => resolveAction(a, i + 1));
        shelf.recordings.push(t);
      } else throw Error("Unsupported tool.");
      ids.add(t.id);
    } catch (e) {
      issues.push("Tool unavailable · " + String(e) + ". Open the original project to recover it.");
    }
  }
  return { shelf, issues };
}
