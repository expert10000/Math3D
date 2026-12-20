import { structuralHash } from "@math3d/core";
import { migrateScene } from "../geometry/scripting/sceneMigration";
import { sceneRevision, type SceneOwner } from "../geometry/scripting/languageScene";
import { compileJourney, runJourneyPlan } from "./journeyMigration";

export type MigrationContext =
  | { kind: "scene"; owner: Omit<SceneOwner, "apply">; open?: (draft: string) => void }
  | { kind: "journey"; options: NonNullable<Parameters<typeof compileJourney>[1]>; blocked: boolean };
export function contextKey(context: MigrationContext) {
  if (context.kind === "scene") return sceneRevision(context.owner);
  const { inventory, revision, manifest } = context.options;
  return structuralHash(
    JSON.parse(JSON.stringify({ native: inventory?.native, revision, manifest, blocked: context.blocked })),
  );
}

export function reviewMigration(source: string, context: MigrationContext) {
  const key = contextKey(context);
  const plan =
    context.kind === "scene" ? migrateScene(source, context.owner) : compileJourney(source, context.options);
  const errors = [...plan.errors];
  if (context.kind === "journey" && context.blocked)
    errors.push("Apply runtime restrictions before translating this journey");
  if ("manifest" in plan && plan.ready && !plan.strict && plan.rows.every((r) => !r.issues.length))
    errors.push("Multiple or intermediate outputs require the Journey plan");
  function stale(text: string, current: MigrationContext) {
    return source !== text || context.kind !== current.kind || contextKey(current) !== key;
  }
  function guard(text: string, draft: string, current: MigrationContext) {
    if (stale(text, current)) throw Error("LANG008 · Source or scene changed. Refresh the translation.");
    if (draft !== plan.draft)
      throw Error("The generated commands have been edited. Refresh to restore the source map.");
  }
  function checkJourney(text: string, draft: string, current: MigrationContext) {
    guard(text, draft, current);
    if (current.kind !== "journey" || current.blocked) throw Error("Journey execution is unavailable");
    return runJourneyPlan(source, current.options);
  }
  function strictExport(text: string, draft: string, current: MigrationContext) {
    guard(text, draft, current);
    if (!plan.strict || errors.length) throw Error("Resolve all losses before strict export.");
    if (current.kind === "journey") checkJourney(text, draft, current);
    return draft;
  }
  return { plan, errors, stale, strictExport, checkJourney };
}
