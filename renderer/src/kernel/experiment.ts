import {
  runLanguageCommand,
  structuralHash,
  type ringProfile,
  type rotationStudy,
  type cubicStudy,
} from "@math3d/core";
export const examples = {
  ring: "M3DRingProfile[3,1,32]",
  rotation: "M3DRotationStudy[2,1,64]",
  cubic: "M3DCubicStudy[-1,0,1,0]",
};
export type Study = ReturnType<
  typeof ringProfile | typeof rotationStudy | typeof cubicStudy
>;
export type Experiment = {
  command: string;
  source: string;
  data: Study;
  summary: string;
  hash: string;
  elapsed: number;
};
export function studyInput(input: string) {
  const match =
    /^(M3DRingProfile|M3DRotationStudy|M3DCubicStudy)\[([^\]]+)\]$/.exec(
      input.trim(),
    );
  if (!match || input.length > 256)
    throw Error("Choose one supported study command.");
  const args = match[2].split(",").map((s) => s.trim());
  if (
    args.length !== (match[1] === "M3DCubicStudy" ? 4 : 3) ||
    args.some((s) => !/^-?\d{1,5}(?:\.\d{1,8})?$/.test(s))
  )
    throw Error("Enter a bounded numeric parameter for each argument.");
  return {
    head: match[1],
    args,
    command: match[1] + "[" + args.join(",") + "]",
  };
}
export function experiment(
  input: string,
  source: string,
  signal?: AbortSignal,
): Experiment {
  const { command } = studyInput(input);
  signal?.throwIfAborted();
  const start = performance.now();
  const value = runLanguageCommand(command);
  if (!value || typeof value !== "object" || !("kind" in value) || value.kind !== "Scientific") throw Error("Expected scientific evidence.");
  const data = value.data as Study;
  signal?.throwIfAborted();
  return {
    source,
    data,
    command,
    summary: value.display,
    hash: structuralHash({ command, data, source }),
    elapsed: performance.now() - start,
  };
}
export type Saved = Pick<
  Experiment,
  "command" | "source" | "summary" | "hash"
> & { saved: number };
export function historyRows(raw: string): Saved[] {
  if (raw.length > 64000) throw Error("Experiment history exceeds limit");
  const rows = JSON.parse(raw);
  if (!Array.isArray(rows) || rows.length > 24) throw Error("Invalid notebook");
  for (const row of rows) {
    if (
      !row ||
      !Number.isSafeInteger(row.saved) ||
      !["source", "summary", "command", "hash"].every(
        (k) => typeof row[k] === "string" && row[k].length <= 512,
      )
    )
      throw Error("Invalid notebook cell");
    studyInput(row.command);
  }
  return rows;
}
export function saveExperiment(store: Pick<Storage, "getItem" | "setItem">, key: string, study: Experiment) {
  const { command, source, summary, hash } = study;
  const rows = historyRows(store.getItem(key) ?? "[]");
  const next = [
    { command, source, summary, hash, saved: Date.now() },
    ...rows,
  ].slice(0, 24);
  store.setItem(key, JSON.stringify(next));
  return next;
}
