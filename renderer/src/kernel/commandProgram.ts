import { createLanguageSession, LanguageError, structuralHash } from "@math3d/core";
import { previewLanguageScene, sceneRevision, type SceneOwner } from "../geometry/scripting/languageScene";
import type { CommandOrigin } from "../geometry/scripting/languageTransaction";
export type Session = ReturnType<typeof createLanguageSession>;
export const completeProgram =
  'f=x^3-3*x+1; d=D[f,x]; w=d /. x->2;\nM3DSceneAdd["box1",M3DBox[{1,2,3}]];\nM3DSceneSet["box1","Width"->w]; M3DSelect["box1"];\nPlot[d,{x,-3,3}]';
export function immutable<T>(data: T): T {
  if (data && typeof data === "object") {
    for (const child of Object.values(data)) immutable(child);
    Object.freeze(data);
  }
  return data;
}
const span = { start: 0, end: 0, line: 1, column: 1 };
export function stageProgram(
  base: Session,
  source: string,
  owner?: SceneOwner,
  origin: CommandOrigin = "typed",
  options: { signal?: AbortSignal; deadline?: number } = {},
) {
  const check = () => {
    if (options.signal?.aborted || Date.now() > (options.deadline ?? Infinity))
      throw new LanguageError("LANG010", "Program cancelled or timed out", span);
  };
  check();
  const candidate = base.fork();
  const revision = owner && /M3D(Scene|Select)/.test(source) ? sceneRevision(owner) : undefined;
  const receipt = candidate.run(source, {
    expectedRevision: revision,
    currentRevision: revision,
    signal: options.signal,
  });
  if (receipt.effects.length && !owner) throw Error("Geometry is unavailable.");
  const preview =
    receipt.effects.length && owner
      ? previewLanguageScene(source, receipt.effects, owner, origin, options.signal)
      : undefined;
  // Serialize before touching the document. Provider calls and callbacks never enter a receipt.
  const snapshot = JSON.parse(JSON.stringify(receipt, (_, v) => (typeof v === "bigint" ? v.toString() : v)));
  const resultHash = structuralHash(
    JSON.parse(
      JSON.stringify(snapshot.value ?? null, (key, v) =>
        key === "source" || key === "span" ? undefined : v,
      ),
    ),
  );
  const body = {
    source,
    origin,
    resultHash,
    result: snapshot,
    scene: preview
      ? {
          beforeHash: preview.beforeHash,
          afterHash: preview.afterHash,
          mutationHash: preview.mutationHash,
          ids: [...new Set(receipt.effects.flatMap((e) => (e.kind === "clear" ? [] : [e.id])))],
          removedIds: preview.removedIds,
        }
      : null,
  };
  const record = immutable({ ...body, id: structuralHash(body) });
  check();
  let published = false;
  return {
    receipt,
    preview,
    commit(current: Session, geometry?: SceneOwner) {
      check();
      if (published || current !== base)
        throw new LanguageError("LANG008", "Session changed. Preview again.", span);
      if (preview) {
        if (!geometry) throw Error("Geometry is unavailable.");
        preview.apply(geometry);
      }
      published = true;
      return { session: candidate, bindings: receipt.bindings, record };
    },
  };
}
export type Program = ReturnType<typeof stageProgram>;
export type CommandRecord = ReturnType<Program["commit"]>["record"];

/** Project authority belongs to the host. A JSON command cannot grant itself access. */
export function commitProjectProgram(
  program: Program,
  session: Session,
  owner: SceneOwner,
  permission: { expectedRevision: string; allowCommit: boolean },
) {
  if (permission.allowCommit !== true)
    throw new LanguageError("LANG009", "Explicit commit permission required", span);
  if (permission.expectedRevision !== sceneRevision(owner))
    throw new LanguageError("LANG008", "Project changed. Preview again.", span);
  return program.commit(session, owner);
}
