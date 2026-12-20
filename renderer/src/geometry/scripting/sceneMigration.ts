import { createLanguageSession, validSceneId } from "@math3d/core";
import { migrationSource, lineMap, mapDraft, type MigrationRow } from "../../kernel/migrationMap";
import { parseSceneScript } from "./sceneScriptParser";
import { executeSceneCommands } from "./sceneScriptExecutor";
import type { SceneScriptCommand } from "./sceneScriptTypes";
import { previewLanguageScene, sceneRevision, type SceneOwner } from "./languageScene";
import { sceneHash } from "./languageTransaction";
import { removalImpact } from "./removalImpact";
import { boxProgram } from "./boxProgram";
import type { GeometryObject } from "../proceduralObjects";

type Row = MigrationRow & { effect: SceneScriptCommand | null; affected: string[] };
type Input = Omit<SceneOwner, "apply">;
function translate(c: SceneScriptCommand, id: string, object: GeometryObject | undefined, issues: string[]) {
  if (c.kind === "clear") return "M3DSceneClear[]";
  if (!validSceneId(id)) {
    issues.push("Unsupported object ID");
    return "";
  }
  const ref = JSON.stringify(id);
  if (c.kind === "select") return "M3DSelect[" + ref + "]";
  if (c.kind === "delete") return "M3DSceneDelete[" + ref + "]";
  if (c.kind === "setVisibility") return (c.visible ? "M3DSceneShow" : "M3DSceneHide") + "[" + ref + "]";
  const fields = new Set(c.assignments.map((a) => a.key.toLowerCase()));
  const allowed = new Set(["color", "opacity", "width", "height", "depth", "visible", "size"]);
  if (c.kind === "add") for (const k of ["x", "y", "z"]) allowed.add(k);
  for (const k of fields) if (!allowed.has(k)) issues.push("Property omitted · " + k);
  if (object?.type !== "box") {
    issues.push("No procedural mapping for " + (object?.type ?? id));
    return "";
  }
  if (c.kind === "add") {
    if (c.objectType.toLowerCase() === "cube") issues.push("Cube name becomes Box");
    return boxProgram(object, false).add;
  }
  const rules: string[] = [];
  for (const k of ["width", "height", "depth"])
    if (fields.has(k) || fields.has("size"))
      rules.push('"' + k[0].toUpperCase() + k.slice(1) + '"->' + object.params[k]);
  if (fields.has("opacity")) rules.push('"Opacity"->' + object.material.opacity);
  if (fields.has("color"))
    rules.push('"Color"->"#' + object.material.color!.toString(16).padStart(6, "0") + '"');
  const commands = rules.length ? ["M3DSceneSet[" + ref + "," + rules.join(",") + "]"] : [];
  if (fields.has("visible"))
    commands.push((object.visible ? "M3DSceneShow" : "M3DSceneHide") + "[" + ref + "]");
  return commands.join(";\n");
}

export function migrateScene(input: string | Uint8Array, scene: Input, metadata?: unknown) {
  const original = migrationSource(input, "scene-script", metadata);
  const owner: SceneOwner = { ...scene, apply: () => false };
  const revision = sceneRevision(owner),
    source = original.source;
  const parsed = parseSceneScript(source),
    ranges = lineMap(source);
  const datasetObjectIds = owner.datasets.map((d) => d.id);
  const seed = { objects: owner.objects, datasetObjectIds, selectedObjectId: owner.selectedObjectId };
  const errors: string[] = [],
    rows: Row[] = [];
  if (
    parsed.commands.length > 128 ||
    parsed.commands.length * (owner.objects.length + parsed.commands.length) > 65536
  )
    throw Error("Source too large for a bounded preview. Keep the original Scene Script.");
  let previous = owner.objects;
  const invalid = new Set<number>();
  for (const d of parsed.diagnostics) {
    invalid.add(d.line);
    rows.push({
      range: ranges[d.line - 1],
      label: d.code,
      effect: null,
      affected: [],
      issues: [d.message],
      status: "unsupported",
      code: "",
    });
  }
  const accepted: SceneScriptCommand[] = [];
  for (const c of parsed.commands) {
    if (invalid.has(c.line)) continue;
    const issues: string[] = [];
    // Each prefix starts from exactly the same owner snapshot. This retains
    // legacy auto-ID allocation, clamping, alias handling and selection order.
    const next = executeSceneCommands({ commands: [...accepted, c], diagnostics: [] }, seed);
    const id = c.kind === "clear" ? "" : (c.id ?? (next.ok ? next.objects.at(-1)?.id : "") ?? "");
    const affected = c.kind === "clear" ? previous.map((o) => o.id) : [id];
    const removing = c.kind === "clear" || c.kind === "delete";
    if (removing) issues.push(...removalImpact(affected, owner).blockers);
    else if (owner.locked.has(id) && c.kind !== "select") issues.push("Locked object " + id);
    if (datasetObjectIds.includes(id)) issues.push("Imported dataset remains attached · " + id);
    let code = "";
    if (!next.ok) issues.push(next.error.message);
    else {
      accepted.push(c);
      previous = next.objects;
      code = translate(
        c,
        id,
        previous.find((o) => o.id === id),
        issues,
      );
    }
    rows.push({
      range: ranges[c.line - 1],
      label: c.kind,
      effect: c,
      affected,
      code,
      issues,
      status: !code ? "unsupported" : issues.length ? "lossy" : "reversible",
    });
  }
  rows.sort((a, b) => a.range.start - b.range.start);
  const map = mapDraft(rows);
  const legacy = executeSceneCommands(parsed, seed);
  let afterHash: string | undefined;
  if (!legacy.ok) errors.push("Line " + legacy.error.line + " · " + legacy.error.message);
  else if (!map.draft) errors.push("No translated commands");
  else if (rows.every((r) => r.status === "reversible")) {
    try {
      const { effects } = createLanguageSession().run(map.draft, {
        expectedRevision: revision,
        currentRevision: revision,
      });
      const candidate = previewLanguageScene(map.draft, effects, owner);
      afterHash = candidate.afterHash;
      errors.push(...candidate.blockers);
      if (afterHash !== sceneHash(legacy)) errors.push("Scene or selection differs from the original");
    } catch (e) {
      errors.push(String(e));
    }
  }
  return {
    ...map,
    original,
    revision,
    datasetObjectIds,
    errors,
    afterHash,
    strict: !!afterHash && !errors.length,
  };
}
