import { reviewMigration, type MigrationContext } from "../../renderer/src/kernel/migrationReview";
import { readFileSync, writeFileSync } from "node:fs";
import { createLanguageSession, planLanguage, createNativeRuntime } from "@math3d/core";
import { sceneRevision, type SceneOwner } from "../../renderer/src/geometry/scripting/languageScene";
import {
  stageProgram,
  completeProgram,
  commitProjectProgram,
  type CommandRecord,
} from "../../renderer/src/kernel/commandProgram";
import { readProject, saveProject } from "../../renderer/src/kernel/commandProject";

function main(args: string[]) {
  if (args[0] === "--api") {
    const invalid = {
      version: 1,
      profile: "native/1",
      status: "error",
      code: "LANG001",
      message: "Expected --api JSON|- with optional --cancel",
    };
    try {
      if (args.length !== 2 && !(args.length === 3 && args[2] === "--cancel")) throw Error();
      const text = args[1] === "-" ? readFileSync(0, "utf8") : args[1];
      if (text.length > 16384) throw Error();
      const reply = createNativeRuntime().execute(
        JSON.parse(text),
        args[2] ? AbortSignal.abort() : undefined,
      );
      process.exitCode =
        reply.status === "cancelled"
          ? 130
          : reply.status === "partial"
            ? 3
            : ["unsupported", "error", "mismatch"].includes(reply.status)
              ? 1
              : 0;
      return reply;
    } catch {
      process.exitCode = 1;
      return invalid;
    }
  }
  const owner: SceneOwner = {
    objects: [],
    datasets: [],
    selectedObjectId: null,
    locked: new Set(),
    apply: (r) => {
      owner.objects = r.objects;
      owner.selectedObjectId = r.selectedObjectId;
    },
  };
  let records: CommandRecord[] = [];
  if (args[0] === "--open" && args[1]) {
    const project = readProject(readFileSync(args[1], "utf8"));
    owner.objects = project.boxes;
    owner.scriptDraft = project.scriptDraft;
    const unavailable = () => {
      throw Error("Interactive tool editing requires a frontend.");
    };
    owner.tools = { shelf: project.shelf, save: unavailable, restore: unavailable };
    owner.dependencies = project.shelf.panels.flatMap((t) =>
      t.binding
        ? [{ objectId: t.binding.objectId, target: t.binding.id, relation: "parameter binding" }]
        : [],
    );
    owner.selectedObjectId = project.selectedObjectId;
    records = project.records;
    args = args.slice(2);
    if (!args.length) return { status: "opened", ...project };
    if (args.includes("--save") && project.issues.length)
      throw Error("Resolve unavailable tools before saving a project copy.");
  }
  const [mode, input, ...options] = args;
  if (mode === "--translate-scene" || mode === "--translate-journey") {
    if (
      !input ||
      (options.length &&
        !(options.length === 2 && options[0] === "--export" && options[1]) &&
        !(mode === "--translate-journey" && options.length === 1 && options[0] === "--check"))
    )
      throw Error(
        "Use --translate-scene|--translate-journey source-file|- [--export new-file] or --translate-journey source-file --check",
      );
    const bytes = readFileSync(input === "-" ? 0 : input);
    const source = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
    const context: MigrationContext =
      mode === "--translate-scene"
        ? { kind: "scene", owner }
        : { kind: "journey", blocked: false, options: {} };
    const review = reviewMigration(source, context);
    const { original, ...plan } = review.plan;
    if (options[0] === "--export") {
      const draft = review.strictExport(source, plan.draft, context);
      writeFileSync(options[1], draft, { flag: "wx" });
    }
    const checked =
      options[0] === "--check" ? review.checkJourney(source, plan.draft, context).outputs : undefined;
    return {
      status: checked ? "checked" : options.length ? "exported" : "preview",
      ...plan,
      errors: review.errors,
      originalHash: original.originalHash,
      checked,
    };
  }
  if (!["--plan", "--evaluate"].includes(mode) || !input)
    throw Error("Use [--open file] --plan|--evaluate 'source'|-|--example [--apply] [--save new-file]");
  const source =
    input === "-" ? readFileSync(0, "utf8").trimEnd() : input === "--example" ? completeProgram : input;
  const revision = sceneRevision(owner);
  const plan = planLanguage(source, {
    frontend: false,
    currentRevision: revision,
    expectedRevision: revision,
  });
  if (plan.status !== "ready") process.exitCode = 1;
  if (mode === "--plan" || plan.status !== "ready") {
    if (options.length) throw Error("Plan does not take execution flags.");
    return plan;
  }
  const apply = options[0] === "--apply";
  if (apply) options.shift();
  const file = options[0] === "--save" ? options[1] : undefined;
  if (options.length && (!file || options.length !== 2)) throw Error("Expected [--apply] [--save new-file].");
  const session = createLanguageSession(),
    program = stageProgram(session, source, owner, "cli");
  if (program.preview && !apply) {
    if (file) throw Error("Review and pass --apply before saving a mutation.");
    const { removedIds, blockers, diff, selectedObjectId, beforeHash, afterHash, mutationHash } =
      program.preview;
    return {
      status: "preview",
      removedIds,
      blockers,
      diff,
      selectedObjectId,
      beforeHash,
      afterHash,
      mutationHash,
    };
  }
  const { record } = program.preview
    ? commitProjectProgram(program, session, owner, { expectedRevision: revision, allowCommit: apply })
    : program.commit(session, owner);
  if (file)
    writeFileSync(file, saveProject(source, [record, ...records].slice(0, 24), owner), { flag: "wx" });
  return { status: record.scene ? "applied" : "evaluated", record, selectedObjectId: owner.selectedObjectId };
}
try {
  console.log(JSON.stringify(main(process.argv.slice(2))));
} catch (e) {
  process.exitCode = 1;
  console.log(JSON.stringify({ status: "error", message: String(e) }));
}
