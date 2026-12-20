import { readFileSync, writeFileSync } from "node:fs";
import { createLanguageSession, planLanguage } from "@math3d/core";
import { sceneRevision, type SceneOwner } from "../../renderer/src/geometry/scripting/languageScene";
import { stageProgram, completeProgram, type CommandRecord } from "../../renderer/src/kernel/commandProgram";
import { readProject, saveProject } from "../../renderer/src/kernel/commandProject";

function main(args: string[]) {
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
    owner.selectedObjectId = project.selectedObjectId;
    records = project.records;
    args = args.slice(2);
    if (!args.length) return { status: "opened", ...project };
  }
  const [mode, input, ...options] = args;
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
    const { diff, selectedObjectId, beforeHash, afterHash, mutationHash } = program.preview;
    return { status: "preview", diff, selectedObjectId, beforeHash, afterHash, mutationHash };
  }
  const { record } = program.commit(session, owner);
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
